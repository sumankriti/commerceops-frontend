import { DestroyRef, effect, inject, Injector, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  Router,
  type CanActivateFn,
  type CanMatchFn,
  type Navigation,
  type UrlTree,
} from '@angular/router';

import {
  catchError,
  filter,
  map,
  Observable,
  of,
  take,
  tap,
  timeout,
} from 'rxjs';

import type { AuthStatus } from '../contracts/auth-state';
import { AuthFacade } from '../facade/auth.facade';
import { RETURN_URL_CONFIG } from '../tokens/return-url-config.token';
import { validateReturnUrl } from '../utils/return-url.validator';

const AUTH_GUARD_TIMEOUT_MS = 15_000;

export const authGuard = (
  _route: Parameters<CanActivateFn>[0],
  state: Parameters<CanActivateFn>[1],
): Observable<boolean | UrlTree> => {
  const router = inject(Router);
  return authorizeNavigation(router, state.url, router.currentNavigation());
};

export const authCanMatchGuard: (
  ...args: Parameters<CanMatchFn>
) => Observable<boolean | UrlTree> = () => {
  const router = inject(Router);
  const navigation = router.currentNavigation();
  const destination = navigation
    ? router.serializeUrl(navigation.extractedUrl)
    : null;

  return authorizeNavigation(router, destination).pipe(
    tap((decision) => {
      // A false CanMatch result would otherwise let the wildcard redirect take over.
      if (
        decision === false &&
        navigation &&
        router.currentNavigation()?.id === navigation.id
      ) {
        navigation.abort();
      }
    }),
  );
};

function authorizeNavigation(
  router: Router,
  destination: string | null,
  activation?: Navigation | null,
): Observable<boolean | UrlTree> {
  const authFacade = inject(AuthFacade);
  const injector = inject(Injector);
  const { allowedRoutes } = inject(RETURN_URL_CONFIG);
  const generation = authFacade.sessionGeneration;

  const status$ = new Observable<AuthStatus>((subscriber) => {
    const status = authFacade.status();
    if (status !== 'INITIALIZING') {
      subscriber.next(status);
      return;
    }

    // End the signal subscription when the router cancels or decides this navigation.
    const watcher = effect(
      () => {
        let currentStatus: AuthStatus;
        try {
          currentStatus = authFacade.status();
        } catch (error) {
          untracked(() => subscriber.error(error));
          return;
        }
        untracked(() => subscriber.next(currentStatus));
      },
      { injector },
    );
    return () => watcher.destroy();
  });

  return status$.pipe(
    filter((status) => status !== 'INITIALIZING'),
    take(1),
    timeout({ first: AUTH_GUARD_TIMEOUT_MS }),
    map((status) => {
      switch (status) {
        case 'AUTHENTICATED':
          // A newer session cannot satisfy a guard waiting under the previous one.
          if (generation !== authFacade.sessionGeneration) return false;

          if (activation && router.currentNavigation()?.id === activation.id) {
            abortOnSessionChange(
              router,
              activation,
              authFacade,
              generation,
              injector,
            );
          }

          return true;
        case 'UNAUTHENTICATED':
        case 'SESSION_EXPIRED': {
          const returnUrl = validateReturnUrl(destination, allowedRoutes);
          return router.createUrlTree(
            ['/login'],
            returnUrl === null
              ? {}
              : {
                  queryParams: { returnUrl },
                },
          );
        }
        case 'AUTHENTICATING':
        case 'LOGGING_OUT':
          return false;
        case 'ERROR':
        default:
          return router.createUrlTree(['/auth-error']);
      }
    }),
    catchError(() => of(router.createUrlTree(['/auth-error']))),
  );
}

function abortOnSessionChange(
  router: Router,
  navigation: Navigation,
  authFacade: AuthFacade,
  generation: number,
  injector: Injector,
): void {
  const untilNavigationEnds = router.events
    .pipe(
      filter(
        (event) =>
          (event instanceof NavigationEnd ||
            event instanceof NavigationCancel ||
            event instanceof NavigationError ||
            event instanceof NavigationSkipped) &&
          event.id === navigation.id,
      ),
      take(1),
      takeUntilDestroyed(injector.get(DestroyRef)),
    )
    .subscribe();

  // Keep checking the authorized session while the router resolves and loads the page.
  const watcher = effect(
    () => {
      if (router.currentNavigation()?.id !== navigation.id) {
        untracked(() => untilNavigationEnds.unsubscribe());
        return;
      }

      if (
        authFacade.status() !== 'AUTHENTICATED' ||
        authFacade.sessionGeneration !== generation
      ) {
        untracked(() => navigation.abort());
      }
    },
    { injector },
  );
  untilNavigationEnds.add(() => watcher.destroy());
}
