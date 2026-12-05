import { inject, Injectable } from '@angular/core';

import {
  firstValueFrom,
  timeout,
  TimeoutError,
  ReplaySubject,
  takeUntil,
  forkJoin,
  take,
  defer
} from 'rxjs';

import { OidcSecurityService } from 'angular-auth-oidc-client';

import type { AuthStrategy } from '../contracts/auth-strategy';
import type { AuthState } from '../contracts/auth-state';
import type { KeycloakClaims } from '../models/keycloak-claims';

import { AUTH_CONFIG } from '../providers/auth.tokens';
import { isKeycloakClaims } from '../validators/keycloak-claims.validator';
import { mapKeycloakUser } from '../mappers/keycloak-user.mapper';
import { AUTH_TIMEOUT } from '../constants/auth-timeout.constants';
import { AuthLogoutError } from '../errors/auth-logout.error';

@Injectable()
export class OidcAuthStrategy implements AuthStrategy {
  readonly provider = 'OIDC' as const;

  private readonly oidcService = inject(OidcSecurityService);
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

  // --------------------------------------------------
  // PUBLIC: Initialize authentication
  // --------------------------------------------------
  initialize(): Promise<AuthState> {

    // KEEP EXISTING
    if (this.logoutPromise) {
      return Promise.resolve({
        status: 'LOGGING_OUT'
      });
    }

    // KEEP EXISTING
    if (this.locallySignedOut && !this.loginRequested) {
      return Promise.resolve({
        status: 'UNAUTHENTICATED'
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
    let resolveInitialization!: (
      state: AuthState
    ) => void;

    let rejectInitialization!: (
      error: unknown
    ) => void;

    // ADD THIS
    const operation = new Promise<AuthState>(
      (resolve, reject) => {

        resolveInitialization = resolve;
        rejectInitialization = reject;

      }
    );

    // CHANGE HERE
    // Publish ownership before executing callbacks.
    this.initializationCancel$ = cancel$;

    const initializationPromise = operation.finally(() => {

      cancel$.complete();

      // Only the owning operation may clear its references.
      if (
        this.initializationPromise === initializationPromise
      ) {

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
    if (
      generation !== this.sessionGeneration ||
      this.logoutPromise
    ) {

      resolveInitialization({
        status: 'UNAUTHENTICATED'
      });

      return initializationPromise;

    }

    // CHANGE HERE
    this.performInitialization(cancel$)
      .then((state): AuthState => {

        // KEEP EXISTING
        if (generation !== this.sessionGeneration) {
          return {
            status: 'UNAUTHENTICATED'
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
      .then(
        resolveInitialization,
        rejectInitialization
      );

    return initializationPromise;

  }
  // --------------------------------------------------
  // PRIVATE: Execute authentication initialization
  // --------------------------------------------------

  private async performInitialization(
    cancel$: ReplaySubject<void>,
  ): Promise<AuthState> {
    const config = this.config;

    if (config.provider !== 'OIDC') {
      return {
        status: 'ERROR',
        errorCode: 'INVALID_AUTH_CONFIGURATION',
      };
    }

    try {
      // Step 1: Check the existing authentication session

      const response = await firstValueFrom(
        this.oidcService.checkAuth().pipe(
          timeout({
            first: AUTH_TIMEOUT.INITIALIZATION,
          }),

          // ADD THIS
          takeUntil(cancel$),
        ),
      );

      // Step 2: Handle SDK authentication errors

      if (response.errorMessage) {
        return {
          status: 'ERROR',
          errorCode: 'OIDC_AUTHENTICATION_FAILED',
        };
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
            this.oidcService.getPayloadFromIdToken(false, response.configId)
          ).pipe(take(1), timeout({ first: AUTH_TIMEOUT.TOKEN_EXTRACTION })),
          accessClaims: defer(() =>
            this.oidcService.getPayloadFromAccessToken(false, response.configId)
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

  async login(): Promise<void> {

    // KEEP EXISTING — Error contracts
    if (this.logoutPromise) {
      throw new Error('AUTH_LOGOUT_IN_PROGRESS');
    }

    if (this.initializationPromise) {
      throw new Error('AUTH_INITIALIZATION_IN_PROGRESS');
    }

    // ADD THIS — Suppress synchronous login reentry
    if (this.loginInProgress) {
      return;
    }

    // ADD THIS — Acquire operation ownership
    this.loginInProgress = true;

    try {

      // KEEP EXISTING — Capture expected generation
      const generation = this.sessionGeneration + 1;

      // KEEP EXISTING — Clear previous login intent
      this.loginRequested = false;

      // KEEP EXISTING — Invalidate session
      this.invalidateSessionGeneration();

      // KEEP EXISTING — Checkpoint 1
      if (
        generation !== this.sessionGeneration ||
        this.logoutPromise
      ) {
        return;
      }

      // KEEP EXISTING — Initiate authorization
      this.oidcService.authorize();

      // KEEP EXISTING — Checkpoint 2
      if (
        generation !== this.sessionGeneration ||
        this.logoutPromise
      ) {
        return;
      }

      // KEEP EXISTING — Commit login intent
      this.loginRequested = true;

    } finally {

      // ADD THIS — Always release operation ownership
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

  // --------------------------------------------------
  // PUBLIC: Retrieve access token
  // --------------------------------------------------

  private invalidateSessionGeneration(): void {
    this.tokenAccessAllowed = false;
    this.sessionGeneration++;

    const previousCancel$ = this.tokenOperationCancel$;
    this.tokenOperationCancel$ = new ReplaySubject<void>(1);

    previousCancel$.next();
    previousCancel$.complete();
  }

  private isTokenAccessAllowed(generation: number): boolean {
    return !this.logoutPromise &&
      !this.locallySignedOut &&
      this.tokenAccessAllowed &&
      generation === this.sessionGeneration;
  }

  async getAccessToken(): Promise<string | null> {
    const generation = this.sessionGeneration;

    if (!this.isTokenAccessAllowed(generation)) {
      return null;
    }

    const cancel$ = this.tokenOperationCancel$;

    try {
      const token = await firstValueFrom(
        this.oidcService.getAccessToken().pipe(
          timeout({ first: AUTH_TIMEOUT.TOKEN_RETRIEVAL }),takeUntil(cancel$)
        )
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
}
