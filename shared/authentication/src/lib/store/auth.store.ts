
import { computed, Injectable, signal } from '@angular/core';

import type { AuthState } from '../contracts/auth-state';
import type { AuthUser } from '../contracts/auth-user';

import { INITIAL_AUTH_STATE } from '../constants/auth-state.constants';

import { canTransition } from
  '../validators/auth-transition.validator';

import { toImmutableAuthState } from
  '../utils/immutable-auth-state';

const EMPTY_AUTH_ATTRIBUTES: readonly string[] =
  Object.freeze([]);

@Injectable({
  providedIn: 'root',
})
export class AuthStore {
  // ==========================================
  // Private writable state
  // ==========================================

  private readonly _state =
    signal<AuthState>(INITIAL_AUTH_STATE);

  readonly state = this._state.asReadonly();

  // ==========================================
  // Lifecycle selectors
  // ==========================================

  readonly status = computed(
    () => this.state().status,
  );

  readonly isInitializing = computed(
    () => this.status() === 'INITIALIZING',
  );

  readonly isAuthenticated = computed(
    () => this.status() === 'AUTHENTICATED',
  );

  readonly isAuthenticating = computed(
    () => this.status() === 'AUTHENTICATING',
  );

  readonly isLoggingOut = computed(
    () => this.status() === 'LOGGING_OUT',
  );

  readonly isSessionExpired = computed(
    () => this.status() === 'SESSION_EXPIRED',
  );

  readonly isLoading = computed(
    () =>
      this.isInitializing() ||
      this.isAuthenticating() ||
      this.isLoggingOut(),
  );

  // ==========================================
  // User selectors
  // ==========================================

  readonly currentUser = computed<AuthUser | null>(() => {
    const state = this.state();

    return state.status === 'AUTHENTICATED'
      ? state.user
      : null;
  });

  readonly roles = computed<readonly string[]>(
    () =>
      this.currentUser()?.roles ??
      EMPTY_AUTH_ATTRIBUTES,
  );

  readonly permissions = computed<readonly string[]>(
    () =>
      this.currentUser()?.permissions ??
      EMPTY_AUTH_ATTRIBUTES,
  );

  // ==========================================
  // Error selectors
  // ==========================================

  readonly hasError = computed(
    () => this.status() === 'ERROR',
  );

  readonly errorCode = computed<string | null>(() => {
    const state = this.state();

    return state.status === 'ERROR'
      ? state.errorCode
      : null;
  });

  // ==========================================
  // Controlled mutation methods — NEW
  // ==========================================

  setInitializing(): boolean {
    return this.transition({
      status: 'INITIALIZING',
    });
  }

  setUnauthenticated(): boolean {
    return this.transition({
      status: 'UNAUTHENTICATED',
    });
  }

  setAuthenticating(): boolean {
    return this.transition({
      status: 'AUTHENTICATING',
    });
  }

  setAuthenticated(user: AuthUser): boolean {
    return this.transition({
      status: 'AUTHENTICATED',
      user,
    });
  }

  setLoggingOut(): boolean {
    return this.transition({
      status: 'LOGGING_OUT',
    });
  }

  setSessionExpired(): boolean {
    return this.transition({
      status: 'SESSION_EXPIRED',
    });
  }

  setError(errorCode: string): boolean {
    return this.transition({
      status: 'ERROR',
      errorCode,
    });
  }

  // ==========================================
  // Centralized transition enforcement — NEW
  // ==========================================

  private transition(nextState: AuthState): boolean {
    const currentState = this._state();

    // Handle repeated status-only commands.
    if (currentState.status === nextState.status) {
      return (
        nextState.status !== 'AUTHENTICATED' &&
        nextState.status !== 'ERROR'
      );
    }

    // Reject invalid lifecycle transitions.
    if (
      !canTransition(
        currentState.status,
        nextState.status,
      )
    ) {
      return false;
    }

    // Create an independent immutable snapshot.
    const immutableState =
      toImmutableAuthState(nextState);

    // Commit the complete state atomically.
    this._state.set(immutableState);

    return true;
  }
}
