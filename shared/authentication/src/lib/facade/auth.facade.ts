import { inject, Injectable } from '@angular/core';
import type { AuthState } from '../contracts/auth-state';
import { AuthStore } from '../store/auth.store';
import { AUTH_STRATEGY } from '../providers/auth.tokens';

@Injectable({
  providedIn: 'root',
})
export class AuthFacade {
  private readonly store = inject(AuthStore);
  private readonly strategy = inject(AUTH_STRATEGY);

  // this two are orchestration data
  private operationGeneration = 0;
  //These fields are internal orchestration metadata.
  private initializationPromise: Promise<AuthState> | null = null

  private loginPromise: Promise<void> | null = null;

  private logoutPromise: Promise<void> | null = null;

  get provider() {
    return this.strategy.provider;
  }

  readonly state = this.store.state;

  readonly status = this.store.status;

  readonly isInitializing = this.store.isInitializing;

  readonly isAuthenticated = this.store.isAuthenticated;

  readonly isAuthenticating = this.store.isAuthenticating;

  readonly isLoggingOut = this.store.isLoggingOut;

  readonly isSessionExpired = this.store.isSessionExpired;

  readonly isLoading = this.store.isLoading;

  readonly currentUser = this.store.currentUser;

  readonly roles = this.store.roles;

  readonly permissions = this.store.permissions;

  readonly hasError = this.store.hasError;

  readonly errorCode = this.store.errorCode;

  initialize(): Promise<AuthState> {
    // 1. Do not initialize if logout is in progress.
    if (this.logoutPromise || this.isLoggingOut()) {
        return Promise.resolve(this.state());
      }
    // 2. Reuse an existing initialization operation.
    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    // 3. Establish operation ownership.
    const generation = ++this.operationGeneration;

    // 4. Schedule initialization.
    const operation = Promise.resolve()
      .then(() => this.performInitialization(generation))
      .finally(() => {
        // Only the owning operation can clear its reference.
        if (this.initializationPromise === operation) {
          this.initializationPromise = null;
        }
      });

    // 5. Register ownership before executing external code.
    this.initializationPromise = operation;

    return operation;
  }


login(): Promise<void> {
    // 1. Prevent login during logout.
    if (this.isLoggingOut()) {
      return Promise.reject(
        new Error('AUTH_LOGOUT_IN_PROGRESS'),
      );
    }

    // 2. Prevent login during initialization.
    if (this.initializationPromise || this.isInitializing()) {
      return Promise.reject(
        new Error('AUTH_INITIALIZATION_IN_PROGRESS'),
      );
    }

    // 3. Reuse an existing login operation.
    if (this.loginPromise) {
      return this.loginPromise;
    }

    // 4. Prevent duplicate authentication initiation.
    if (this.isAuthenticating()) {
      return Promise.resolve();
    }

    // 5. Establish operation ownership.
    const generation = ++this.operationGeneration;

    const operation = Promise.resolve()
      .then(() => this.performLogin(generation))
      .finally(() => {
        if (this.loginPromise === operation) {
          this.loginPromise = null;
        }
      });

    // 6. Register ownership before invoking external code.
    this.loginPromise = operation;

    return operation;
  }


logout(): Promise<void> {
    // 1. Reuse an existing logout operation.
    if (this.logoutPromise) {
      return this.logoutPromise;
    }

    // 2. Invalidate previous operation ownership.
    const generation = ++this.operationGeneration;

    // 3. Detach obsolete operations.
    this.initializationPromise = null;
    this.loginPromise = null;

    // 4. Schedule provider logout.
    const operation = Promise.resolve()
      .then(() => this.performLogout(generation))
      .finally(() => {
        if (this.logoutPromise === operation) {
          this.logoutPromise = null;
        }
      });

    // 5. Register ownership before external execution.
    this.logoutPromise = operation;

    // 6. Immediately remove authenticated application state.
    this.store.setLoggingOut();

    return operation;
  }


async getAccessToken(): Promise<string | null> {
    // 1. Capture current operation ownership.
    const generation = this.operationGeneration;

    // 2. Validate authentication before requesting a token.
    if (!this.isTokenAccessAllowed(generation)) {
      return null;
    }

    try {
      // 3. Retrieve the token from the authentication provider.
      const token = await this.strategy.getAccessToken();

      // 4. Revalidate authentication after asynchronous execution.
      if (!this.isTokenAccessAllowed(generation)) {
        return null;
      }

      return token;
    } catch (error) {
      // 5. Ignore failures from obsolete operations.
      if (!this.isTokenAccessAllowed(generation)) {
        return null;
      }

      // 6. Preserve current operation failures.
      throw error;
    }
  }
  get sessionGeneration(): number {
    return this.operationGeneration;
  }

  hasValidatedCallback(transactionState: string, expectedGeneration: number): boolean {
    return this.isTokenAccessAllowed(expectedGeneration) &&
      this.strategy.hasValidatedCallback?.(transactionState) === true &&
      this.isTokenAccessAllowed(expectedGeneration);
  }

  expireSession(expectedGeneration: number): boolean {

    // Reject stale or inactive authentication operations.
    if (!this.isTokenAccessAllowed(expectedGeneration)) {
      return false;
    }

    // Commit the session expiration state.
    if (!this.store.setSessionExpired()) {
      return false;
    }

    // Invalidate outstanding facade operations.
    this.operationGeneration++;

    return true;
  }

  async refreshAccessToken(): Promise<string | null> {

    const generation = this.operationGeneration;

    // Validate current authentication context
    if (!this.isTokenAccessAllowed(generation)) {
      return null;
    }

    try {

      const token =
        await this.strategy.refreshAccessToken();

      // Validate again after asynchronous renewal
      if (!this.isTokenAccessAllowed(generation)) {
        return null;
      }

      return token;

    } catch (error) {

      // Ignore errors belonging to obsolete sessions
      if (!this.isTokenAccessAllowed(generation)) {
        return null;
      }

      // Preserve errors belonging to the current session
      throw error;

    }

  }
private isTokenAccessAllowed(
    generation: number,
  ): boolean {
    return (
      this.isCurrentOperation(generation) &&
      this.isAuthenticated() &&
      !this.initializationPromise &&
      !this.loginPromise &&
      !this.logoutPromise
    );
  }


  private async performInitialization(
    generation: number,
  ): Promise<AuthState> {
    // 1. Check operation ownership.
    if (!this.isCurrentOperation(generation)) {
      return this.state();
    }

    // 2. Transition to INITIALIZING.
    if (!this.store.setInitializing()) {
      return this.state();
    }

    try {
      // 3. Initialize the authentication provider.
      const result = await this.strategy.initialize();

      // 4. Ignore obsolete authentication responses.
      if (!this.isCurrentOperation(generation)) {
        return this.state();
      }

      // 5. Update the authentication state.
      switch (result.status) {
        case 'AUTHENTICATED':
          this.store.setAuthenticated(result.user);
          break;

        case 'UNAUTHENTICATED':
          this.store.setUnauthenticated();
          break;

        case 'ERROR':
          this.store.setError(result.errorCode);
          break;

        default:
          this.store.setError(
            'AUTH_UNEXPECTED_INITIALIZATION_STATE',
          );
      }
    } catch {
      // 6. Only the current operation can update errors.
      if (this.isCurrentOperation(generation)) {
        this.store.setError('AUTH_INITIALIZATION_FAILED');
      }
    }

    // 7. Return the accepted application state.
    return this.state();
  }

  private isCurrentOperation(
    generation: number,
  ): boolean {
    return generation === this.operationGeneration;
  }


private async performLogin(
    generation: number,
  ): Promise<void> {
    // 1. Validate operation ownership.
    if (!this.isCurrentOperation(generation)) {
      return;
    }

    // 2. Transition to AUTHENTICATING.
    if (!this.store.setAuthenticating()) {
      throw new Error('AUTH_INVALID_LOGIN_TRANSITION');
    }

    try {
      // 3. Initiate provider-specific authentication.
      await this.strategy.login();

      // 4. Ignore obsolete operation completion.
      if (!this.isCurrentOperation(generation)) {
        return;
      }

      // Do not set AUTHENTICATED here.
      // Authentication must be validated by initialize().
    } catch (error) {
      // 5. Ignore obsolete operation failures.
      if (!this.isCurrentOperation(generation)) {
        return;
      }

      this.store.setError('AUTH_LOGIN_FAILED');

      // 6. Preserve the original error for the caller.
      throw error;
    }
  }

private async performLogout(
    generation: number,
  ): Promise<void> {
    if (!this.isCurrentOperation(generation)) {
      return;
    }

    try {
      // Execute provider-specific logout.
      await this.strategy.logout();
    } finally {
      // Only the current operation may update AuthStore.
      if (this.isCurrentOperation(generation)) {
        this.store.setUnauthenticated();
      }
    }
  }


}
