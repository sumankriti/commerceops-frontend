import {
    DestroyRef,
    effect,
    inject,
    Injector,
    untracked,
  } from '@angular/core';

  import {
    takeUntilDestroyed,
  } from '@angular/core/rxjs-interop';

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
    filter,
    map,
    take,
  } from 'rxjs';

  import {
    isKnownPermission,
    type Permission,
  } from '../authorization/authorization.permissions';

  import {
    AuthorizationService,
  } from '../authorization/authorization.service';

  import { AuthFacade } from '../facade/auth.facade';

  import {
    authGuard,
    authCanMatchGuard,
  } from './auth.guard';


  function evaluatePermission(
    decision: boolean | UrlTree,
    permission: Permission,
    authorizationService: AuthorizationService,
    router: Router,
  ): boolean | UrlTree {

    if (decision !== true) {
      return decision;
    }

    if (
      !isKnownPermission(permission) ||
      !authorizationService.hasPermission(permission)
    ) {
      return router.createUrlTree(['/access-denied']);
    }

    return true;
  }


  function abortOnPermissionChange(
    router: Router,
    navigation: Navigation,
    authorizationService: AuthorizationService,
    authFacade: AuthFacade,
    permission: Permission,
    injector: Injector,
  ): void {

    const generation = authFacade.sessionGeneration;

    const untilNavigationEnds = router.events.pipe(

      filter(event =>
        (
          event instanceof NavigationEnd ||
          event instanceof NavigationCancel ||
          event instanceof NavigationError ||
          event instanceof NavigationSkipped
        ) &&
        event.id === navigation.id
      ),

      take(1),

      takeUntilDestroyed(
        injector.get(DestroyRef)
      ),

    ).subscribe();

    const watcher = effect(() => {

      if (
        router.currentNavigation()?.id !== navigation.id
      ) {
        untracked(() =>
          untilNavigationEnds.unsubscribe()
        );

        return;
      }

      const authorized =
        authFacade.isAuthenticated() &&
        authFacade.sessionGeneration === generation &&
        authorizationService.hasPermission(permission);

      if (!authorized) {
        untracked(() => navigation.abort());
      }

    }, { injector });

    untilNavigationEnds.add(() => watcher.destroy());
  }


  export function permissionCanActivateGuard(
    permission: Permission,
  ): CanActivateFn {

    return (route, state) => {

      const router = inject(Router);

      const injector = inject(Injector);

      const authFacade = inject(AuthFacade);

      const authorizationService =
        inject(AuthorizationService);

      const navigation = router.currentNavigation();

      return authGuard(route, state).pipe(

        map(decision => {

          const result = evaluatePermission(
            decision,
            permission,
            authorizationService,
            router,
          );

          if (
            result === true &&
            navigation &&
            router.currentNavigation()?.id === navigation.id
          ) {
            abortOnPermissionChange(
              router,
              navigation,
              authorizationService,
              authFacade,
              permission,
              injector,
            );
          }

          return result;
        }),

      );
    };
  }


  export function permissionCanMatchGuard(
    permission: Permission,
  ): CanMatchFn {

    return (route, segments, snapshot) => {

      const router = inject(Router);

      const authorizationService =
        inject(AuthorizationService);

      return authCanMatchGuard(
        route,
        segments,
        snapshot,
      ).pipe(

        map(decision =>
          evaluatePermission(
            decision,
            permission,
            authorizationService,
            router,
          )
        ),

      );
    };
  }
