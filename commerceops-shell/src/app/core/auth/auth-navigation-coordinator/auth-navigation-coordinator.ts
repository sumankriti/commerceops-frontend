import {
    inject,
    Injectable,
    DOCUMENT,
  } from '@angular/core';

  import {
    NavigationEnd,
    Router,
  } from '@angular/router';

  import {
    filter,
    firstValueFrom,
    take,
    timeout,
  } from 'rxjs';

  import {
    AUTH_CONFIG,
    AuthFacade,
    ReturnUrlStorageService,
    parseAuthCallback,
  } from '@org/authentication';

  interface PendingNavigation {
    readonly destination: string;
    readonly generation: number;
    readonly requiresAuthentication: boolean;
  }

  @Injectable({
    providedIn: 'root',
  })
  export class AuthNavigationCoordinator {

    private readonly document = inject(DOCUMENT);

    private readonly router = inject(Router);

    private readonly config = inject(AUTH_CONFIG);

    private readonly authFacade = inject(AuthFacade);

    private readonly returnUrlStorage =
      inject(ReturnUrlStorageService);

    private initializationPromise: Promise<void> | null = null;

    private pendingNavigation: PendingNavigation | null = null;

    private navigationStarted = false;

    initialize(): Promise<void> {

      if (this.initializationPromise) {
        return this.initializationPromise;
      }

      this.initializationPromise = Promise.resolve()
        .then(() => this.prepareNavigation());

      return this.initializationPromise;
    }

    private async prepareNavigation(): Promise<void> {

      const config = this.config;

      if (config.provider !== 'OIDC') {
        await this.authFacade.initialize();
        return;
      }

      // Capture callback before SDK history cleanup.
      const callback = parseAuthCallback(
        this.document.location.href,
        config.redirectUrl,
      );

      const initialization =
        this.authFacade.initialize();

      const generation =
        this.authFacade.sessionGeneration;

      const result = await initialization;

      // Reject obsolete initialization results.
      if (
        generation !== this.authFacade.sessionGeneration
      ) {
        return;
      }

      // Normal refresh: preserve current route.
      if (callback.kind === 'NONE') {
        return;
      }

      // Failed or malformed callback.
      if (
        callback.kind !== 'AUTHORIZATION_CODE' ||
        result.status !== 'AUTHENTICATED' ||
        !this.authFacade.hasValidatedCallback(callback.transactionState, generation)
      ) {
        this.returnUrlStorage.clear();

        this.pendingNavigation = {
          destination: '/auth-error',
          generation,
          requiresAuthentication: false,
        };

        return;
      }

      // Restore only a transaction-matched destination.
      const destination =
        this.returnUrlStorage.consumeForTransaction(
          callback.transactionState,
        ) ?? '/dashboard';

      this.pendingNavigation = {
        destination,
        generation,
        requiresAuthentication: true,
      };
    }

    async navigateAfterBootstrap(): Promise<void> {

      if (this.navigationStarted) {
        return;
      }

      this.navigationStarted = true;

      const pending = this.pendingNavigation;

      this.pendingNavigation = null;

      if (!pending) {
        return;
      }

      try {

        // Wait for initial Angular navigation.
        if (!this.router.navigated) {

          await firstValueFrom(
            this.router.events.pipe(
              filter(
                event => event instanceof NavigationEnd,
              ),
              take(1),
              timeout({ first: 15_000 }),
            ),
          );
        }

        // Revalidate session ownership.
        if (
          pending.generation !==
          this.authFacade.sessionGeneration
        ) {
          return;
        }

        if (
          pending.requiresAuthentication &&
          !this.authFacade.isAuthenticated()
        ) {
          return;
        }

        await this.router.navigateByUrl(
          pending.destination,
          {
            replaceUrl: true,
          },
        );

      } catch {
        // Do not expose callback details or retry
        // obsolete navigation automatically.
      }
    }
  }
