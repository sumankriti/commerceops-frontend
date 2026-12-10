import { createAuthTransactionState } from '../utils/auth-transaction-state';
import { parseAuthCallback } from '../utils/auth-callback.parser';
import { DestroyRef, DOCUMENT, inject, Injectable } from '@angular/core';

import {
  firstValueFrom,
  timeout,
  TimeoutError,
  ReplaySubject,
  Subject,
  takeUntil,
  forkJoin,
  take,
  defer,
  finalize,
  map,
} from 'rxjs';
import type { Observable } from 'rxjs';

import {
  EventTypes,
  OidcSecurityService,
  PublicEventsService,
  ValidationResult,
} from 'angular-auth-oidc-client';
import type { AuthStateResult } from 'angular-auth-oidc-client';

import type { AuthStrategy } from '../contracts/auth-strategy';
import type { AuthState } from '../contracts/auth-state';
import type { KeycloakClaims } from '../models/keycloak-claims';

import { AUTH_CONFIG } from '../providers/auth.tokens';
import { isKeycloakClaims } from '../validators/keycloak-claims.validator';
import { mapKeycloakUser } from '../mappers/keycloak-user.mapper';
import { AUTH_TIMEOUT } from '../constants/auth-timeout.constants';
import { AuthLogoutError } from '../errors/auth-logout.error';
import { AuthLifecycleEvent } from '../contracts/auth-lifecycle-event';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReturnUrlStorageService } from '../services/return-url-storage.service';

@Injectable()
export class OidcAuthStrategy implements AuthStrategy {
  readonly provider = 'OIDC' as const;

  private readonly lifecycleEventSubject = new Subject<AuthLifecycleEvent>();

  readonly lifecycleEvents$ = this.lifecycleEventSubject.asObservable();

  private readonly oidcService = inject(OidcSecurityService);

  private readonly publicEventsService = inject(PublicEventsService);

  private readonly destroyRef = inject(DestroyRef);

  private readonly config = inject(AUTH_CONFIG);

  // Single-flight initialization
  private initializationPromise: Promise<AuthState> | null = null;

  // Session generation tracking
  private sessionGeneration = 0;

  private tokenOperationCancel$ = new ReplaySubject<void>(1);

  // ADD THIS: Operation-specific cancellation notifier
  private initializationCancel$: ReplaySubject<void> | null = null;

  private logoutPromise: Promise<void> | null = null;

  private locallySignedOut = false;

  private loginRequested = false;

  private loginInProgress = false;

  private tokenAccessAllowed = false;

  private readonly returnUrlStorage = inject(ReturnUrlStorageService);

  private readonly document = inject(DOCUMENT);

  private validatedCallback: {
    readonly transactionState: string;
    readonly generation: number;
  } | null = null;

  constructor() {
    this.subscribeToSdkEvents();
  }
  // --------------------------------------------------
  // PUBLIC: Initialize authentication
  // --------------------------------------------------
  initialize(): Promise<AuthState> {
    // KEEP EXISTING
    if (this.logoutPromise) {
      return Promise.resolve({
        status: 'LOGGING_OUT',
      });
    }

    // KEEP EXISTING
    if (this.locallySignedOut && !this.loginRequested) {
      return Promise.resolve({
        status: 'UNAUTHENTICATED',
      });
    }

    // KEEP EXISTING
    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    // ADD THIS
    // Capture the generation that this operation will own.
    const generation = this.sessionGeneration + 1;

    const cancel$ = new ReplaySubject<void>(1);

    // ADD THIS
    let resolveInitialization!: (state: AuthState) => void;

    let rejectInitialization!: (error: unknown) => void;

    // ADD THIS
    const operation = new Promise<AuthState>((resolve, reject) => {
      resolveInitialization = resolve;
      rejectInitialization = reject;
    });

    // CHANGE HERE
    // Publish ownership before executing callbacks.
    this.initializationCancel$ = cancel$;

    const initializationPromise = operation.finally(() => {
      cancel$.complete();

      // Only the owning operation may clear its references.
      if (this.initializationPromise === initializationPromise) {
        this.initializationCancel$ = null;
        this.initializationPromise = null;
      }
    });

    this.initializationPromise = initializationPromise;

    // MOVED HERE
    // Cancellation callbacks can now safely reenter initialize().
    this.invalidateSessionGeneration();

    // ADD THIS
    // A synchronous callback may have initiated logout.
    if (generation !== this.sessionGeneration || this.logoutPromise) {
      resolveInitialization({
        status: 'UNAUTHENTICATED',
      });

      return initializationPromise;
    }

    // CHANGE HERE
    this.performInitialization(cancel$, generation)
      .then((state): AuthState => {
        // KEEP EXISTING
        if (generation !== this.sessionGeneration) {
          return {
            status: 'UNAUTHENTICATED',
          };
        }

        // KEEP EXISTING
        if (state.status === 'AUTHENTICATED') {
          this.locallySignedOut = false;
          this.tokenAccessAllowed = true;
        } else {
          this.tokenAccessAllowed = false;
        }

        this.loginRequested = false;

        return state;
      })
      .then(resolveInitialization, rejectInitialization);

    return initializationPromise;
  }
  // --------------------------------------------------
  // PRIVATE: Execute authentication initialization
  // --------------------------------------------------

  private async performInitialization(
    cancel$: ReplaySubject<void>,
    generation: number,
  ): Promise<AuthState> {
    const config = this.config;

    if (config.provider !== 'OIDC') {
      return {
        status: 'ERROR',
        errorCode: 'INVALID_AUTH_CONFIGURATION',
      };
    }

    try {
      const url = this.document.location.href;
      const callback = parseAuthCallback(url, config.redirectUrl);
      const callbackFailure = {
        status: 'ERROR',
        errorCode: 'OIDC_AUTHENTICATION_FAILED',
      } as const;

      if (callback.kind === 'INVALID' || callback.kind === 'ERROR') {
        return callbackFailure;
      }

      const transactionState =
        callback.kind === 'AUTHORIZATION_CODE'
          ? callback.transactionState
          : null;

      if (transactionState !== null) {
        const registeredState = await this.awaitInitializationStep(
          defer(() => this.oidcService.getState()),
          cancel$,
        );

        if (
          generation !== this.sessionGeneration ||
          registeredState !== transactionState
        ) {
          return callbackFailure;
        }
      }

      const validatedConfigs = new Set<string>();
      let sdkCompletedCallback = false;
      const response = await this.awaitInitializationStep(
        defer(() => {
          if (transactionState === null) {
            // The SDK would otherwise inspect the browser URL for callback parameters.
            return this.oidcService.checkAuth(new URL('/', url).href);
          }

          let checkingCallback = false;
          // PublicEventsService replays its most recent event at subscription time.
          const validationSubscription = this.publicEventsService
            .registerForEvents()
            .subscribe((event) => {
              if (
                !checkingCallback ||
                sdkCompletedCallback ||
                event.type !== EventTypes.NewAuthenticationResult
              )
                return;

              const result: AuthStateResult | undefined = event.value;
              if (result?.isRenewProcess !== false || !result.configId) return;

              if (
                result.isAuthenticated === true &&
                result.validationResult === ValidationResult.Ok
              ) {
                validatedConfigs.add(result.configId);
              } else {
                validatedConfigs.delete(result.configId);
              }
            });

          validationSubscription.add(
            this.oidcService.stsCallback$.subscribe(() => {
              if (checkingCallback) sdkCompletedCallback = true;
            }),
          );

          checkingCallback = true;
          return defer(() => this.oidcService.checkAuth(url)).pipe(
            finalize(() => validationSubscription.unsubscribe()),
          );
        }),
        cancel$,
      );

      if (generation !== this.sessionGeneration) {
        return { status: 'UNAUTHENTICATED' };
      }

      // Step 2: Handle SDK authentication errors

      if (response.errorMessage) {
        return callbackFailure;
      }

      if (transactionState !== null) {
        const { configId } = response;

        if (
          !response.isAuthenticated ||
          !sdkCompletedCallback ||
          !configId ||
          !validatedConfigs.has(configId)
        ) {
          return callbackFailure;
        }

        // The SDK records the callback state alongside the exchanged tokens for this configuration.
        const matchesTransaction = await this.awaitInitializationStep(
          defer(() => this.oidcService.getAuthenticationResult(configId)).pipe(
            map(
              (result: unknown) =>
                typeof result === 'object' &&
                result !== null &&
                'state' in result &&
                result.state === transactionState,
            ),
          ),
          cancel$,
        );

        if (generation !== this.sessionGeneration) {
          return { status: 'UNAUTHENTICATED' };
        }

        if (!matchesTransaction) {
          return callbackFailure;
        }
      }

      // Step 3: Handle unauthenticated users

      if (!response.isAuthenticated) {
        return {
          status: 'UNAUTHENTICATED',
        };
      }

      // Step 4: Extract ID and access token claims concurrently

      const { idClaims, accessClaims } = await firstValueFrom(
        forkJoin({
          idClaims: defer(() =>
            this.oidcService.getPayloadFromIdToken(false, response.configId),
          ).pipe(take(1), timeout({ first: AUTH_TIMEOUT.TOKEN_EXTRACTION })),
          accessClaims: defer(() =>
            this.oidcService.getPayloadFromAccessToken(
              false,
              response.configId,
            ),
          ).pipe(take(1), timeout({ first: AUTH_TIMEOUT.TOKEN_EXTRACTION })),
        }).pipe(takeUntil(cancel$)),
      );

      // Step 5: Validate token claims at runtime

      if (!isKeycloakClaims(idClaims) || !isKeycloakClaims(accessClaims)) {
        return {
          status: 'ERROR',
          errorCode: 'INVALID_TOKEN_CLAIMS',
        };
      }

      // Step 6: Validate token issuer consistency

      if (
        idClaims.iss !== config.authority ||
        accessClaims.iss !== config.authority
      ) {
        return {
          status: 'ERROR',
          errorCode: 'INVALID_TOKEN_ISSUER',
        };
      }

      // Step 7: Validate token subject consistency

      if (idClaims.sub !== accessClaims.sub) {
        return {
          status: 'ERROR',
          errorCode: 'TOKEN_SUBJECT_MISMATCH',
        };
      }

      // Step 8: Combine identity and authorization claims

      const claims: KeycloakClaims = {
        sub: idClaims.sub,
        iss: idClaims.iss,

        preferred_username: idClaims.preferred_username,
        name: idClaims.name,
        email: idClaims.email,

        realm_access: accessClaims.realm_access,
        resource_access: accessClaims.resource_access,
      };

      // Step 9: Map provider-specific claims to canonical user

      const user = mapKeycloakUser(claims, config.clientId);

      if (generation !== this.sessionGeneration) {
        return { status: 'UNAUTHENTICATED' };
      }

      if (transactionState !== null) {
        this.validatedCallback = { transactionState, generation };
      }

      // Step 10: Return authenticated state

      return {
        status: 'AUTHENTICATED',
        user,
      };
    } catch (error: unknown) {
      // Handle authentication timeout

      if (error instanceof TimeoutError) {
        return {
          status: 'ERROR',
          errorCode: 'AUTH_INITIALIZATION_TIMEOUT',
        };
      }

      // Handle other initialization failures.
      // Cancellation also reaches this block through EmptyError.
      // The public initialize() generation check discards
      // the outdated result.

      return {
        status: 'ERROR',
        errorCode: 'AUTH_INITIALIZATION_FAILED',
      };
    }
  }

  private awaitInitializationStep<T>(
    source$: Observable<T>,
    cancel$: ReplaySubject<void>,
  ): Promise<T> {
    return firstValueFrom(
      source$.pipe(
        timeout({ first: AUTH_TIMEOUT.INITIALIZATION }),
        takeUntil(cancel$),
      ),
    );
  }

  async login(): Promise<void> {
    // KEEP EXISTING
    if (this.logoutPromise) {
      throw new Error('AUTH_LOGOUT_IN_PROGRESS');
    }

    // KEEP EXISTING
    if (this.initializationPromise) {
      throw new Error('AUTH_INITIALIZATION_IN_PROGRESS');
    }

    // KEEP EXISTING
    if (this.loginInProgress) {
      return;
    }

    this.loginInProgress = true;

    const generation = this.sessionGeneration + 1;

    try {
      this.loginRequested = false;

      this.invalidateSessionGeneration();

      // CHECKPOINT 1
      if (!this.isLoginOperationCurrent(generation)) {
        return;
      }

      // ADD THIS
      const transactionState = createAuthTransactionState();

      const cancel$ = this.tokenOperationCancel$;

      // ADD THIS
      const registered = await firstValueFrom(
        defer(() => this.oidcService.setState(transactionState)).pipe(
          take(1),
          timeout({
            first: AUTH_TIMEOUT.INITIALIZATION,
          }),
          takeUntil(cancel$),
        ),
      );

      // CHECKPOINT 2
      if (!this.isLoginOperationCurrent(generation)) {
        return;
      }

      if (registered !== true) {
        throw new Error('AUTH_TRANSACTION_REGISTRATION_FAILED');
      }

      // ADD THIS
      const destinationBound =
        this.returnUrlStorage.bindTransaction(transactionState);

      if (!destinationBound) {
        this.returnUrlStorage.clear();
      }

      // CHECKPOINT 3
      if (!this.isLoginOperationCurrent(generation)) {
        return;
      }

      // KEEP EXISTING
      this.oidcService.authorize();

      // CHECKPOINT 4
      if (!this.isLoginOperationCurrent(generation)) {
        return;
      }

      this.loginRequested = true;
    } catch (error: unknown) {
      // Ignore cancellation of an obsolete operation.
      if (!this.isLoginOperationCurrent(generation)) {
        return;
      }

      this.returnUrlStorage.clear();

      throw error;
    } finally {
      this.loginInProgress = false;
    }
  }

  logout(): Promise<void> {
    // KEEP EXISTING
    if (this.logoutPromise) {
      return this.logoutPromise;
    }

    // KEEP EXISTING
    this.locallySignedOut = true;
    this.loginRequested = false;

    // CHANGE HERE
    // Establish single-flight ownership before
    // invoking synchronous cancellation callbacks.
    this.logoutPromise = Promise.resolve()
      .then(() => this.performLogout())
      .finally(() => {
        this.logoutPromise = null;
      });

    // MOVED HERE
    this.invalidateSessionGeneration();

    // KEEP EXISTING
    this.initializationCancel$?.next();

    this.returnUrlStorage.clear();

    return this.logoutPromise;
  }

  // CHANGE HERE
  private async performLogout(): Promise<void> {
    let remoteFailed = false;
    let localFailed = false;

    let remoteError: unknown;
    let localError: unknown;

    // Step 1: Attempt remote logout

    try {
      await firstValueFrom(
        this.oidcService.logoff().pipe(
          timeout({
            first: AUTH_TIMEOUT.LOGOUT,
          }),
        ),
      );
    } catch (error: unknown) {
      remoteFailed = true;
      remoteError = error;
    }

    // Step 2: Attempt local cleanup independently

    try {
      this.oidcService.logoffLocal();
    } catch (error: unknown) {
      localFailed = true;
      localError = error;
    }

    // Step 3: Preserve both errors

    if (remoteFailed && localFailed) {
      throw new AuthLogoutError(remoteError, localError);
    }

    // Step 4: Preserve the original remote error

    if (remoteFailed) {
      throw remoteError;
    }

    // Step 5: Preserve the original local error

    if (localFailed) {
      throw localError;
    }
  }

  hasValidatedCallback(transactionState: string): boolean {
    const evidence = this.validatedCallback;

    return (
      evidence !== null &&
      evidence.transactionState === transactionState &&
      this.initializationPromise === null &&
      this.isTokenAccessAllowed(evidence.generation)
    );
  }

  // --------------------------------------------------
  // PUBLIC: Retrieve access token
  // --------------------------------------------------

  private invalidateSessionGeneration(): void {
    // ADD THIS
    this.validatedCallback = null;

    // KEEP EXISTING
    this.tokenAccessAllowed = false;
    this.sessionGeneration++;

    const previousCancel$ = this.tokenOperationCancel$;

    this.tokenOperationCancel$ = new ReplaySubject<void>(1);

    previousCancel$.next();
    previousCancel$.complete();
  }
  private isTokenAccessAllowed(generation: number): boolean {
    return (
      !this.logoutPromise &&
      !this.locallySignedOut &&
      this.tokenAccessAllowed &&
      generation === this.sessionGeneration
    );
  }

  async getAccessToken(): Promise<string | null> {
    const generation = this.sessionGeneration;

    if (!this.isTokenAccessAllowed(generation)) {
      return null;
    }

    const cancel$ = this.tokenOperationCancel$;

    try {
      const token = await firstValueFrom(
        this.oidcService
          .getAccessToken()
          .pipe(
            timeout({ first: AUTH_TIMEOUT.TOKEN_RETRIEVAL }),
            takeUntil(cancel$),
          ),
      );

      if (!this.isTokenAccessAllowed(generation)) {
        return null;
      }

      return token || null;
    } catch (error: unknown) {
      if (!this.isTokenAccessAllowed(generation)) {
        return null;
      }

      throw error;
    }
  }

  async refreshAccessToken(): Promise<string | null> {
    const generation = this.sessionGeneration;

    if (!this.isTokenAccessAllowed(generation)) {
      return null;
    }

    const cancel$ = this.tokenOperationCancel$;

    try {
      const response = await firstValueFrom(
        defer(() => this.oidcService.forceRefreshSession()).pipe(
          take(1),
          timeout({
            first: AUTH_TIMEOUT.TOKEN_RENEWAL,
          }),
          takeUntil(cancel$),
        ),
      );

      if (!this.isTokenAccessAllowed(generation)) {
        return null;
      }

      if (
        !response?.isAuthenticated ||
        response.errorMessage ||
        !response.accessToken
      ) {
        return null;
      }

      return response.accessToken;
    } catch (error) {
      if (!this.isTokenAccessAllowed(generation)) {
        return null;
      }

      throw error;
    }
  }

  private subscribeToSdkEvents(): void {
    this.publicEventsService
      .registerForEvents()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (event) => {
          this.handleSdkEvent(event.type, event.value);
        },
      });
  }
  private handleSdkEvent(eventType: EventTypes, eventValue?: unknown): void {
    switch (eventType) {
      case EventTypes.SilentRenewStarted:
        this.lifecycleEventSubject.next({
          type: 'TOKEN_RENEWAL_STARTED',
        });
        break;

      case EventTypes.SilentRenewFailed:
        this.lifecycleEventSubject.next({
          type: 'TOKEN_RENEWAL_FAILED',
        });
        break;

      case EventTypes.TokenExpired:
        this.lifecycleEventSubject.next({
          type: 'ACCESS_TOKEN_EXPIRED',
        });
        break;

      case EventTypes.NewAuthenticationResult:
        this.handleAuthenticationResult(eventValue);
        break;

      default:
        break;
    }
  }
  private handleAuthenticationResult(result: unknown): void {
    if (typeof result !== 'object' || result === null) {
      return;
    }

    if (!('isRenewProcess' in result) || result.isRenewProcess !== true) {
      return;
    }

    if (!('configId' in result) || typeof result.configId !== 'string') {
      return;
    }

    // Renewal notification identified.
    // Successful renewal and session ownership
    // must be validated before publishing TOKEN_RENEWED.
  }

  private isLoginOperationCurrent(generation: number): boolean {
    return (
      this.loginInProgress &&
      generation === this.sessionGeneration &&
      this.logoutPromise === null
    );
  }
}
