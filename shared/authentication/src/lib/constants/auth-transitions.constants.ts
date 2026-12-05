
import type { AuthStatus } from '../contracts/auth-state';

export const AUTH_STATE_TRANSITIONS = Object.freeze({
  INITIALIZING: Object.freeze([
    'UNAUTHENTICATED',
    'AUTHENTICATED',
    'LOGGING_OUT',
    'ERROR',
  ] as const),

  UNAUTHENTICATED: Object.freeze([
    'INITIALIZING',
    'AUTHENTICATING',
    'LOGGING_OUT',
  ] as const),

  AUTHENTICATING: Object.freeze([
    'INITIALIZING',
    'UNAUTHENTICATED',
    'AUTHENTICATED',
    'LOGGING_OUT',
    'ERROR',
  ] as const),

  AUTHENTICATED: Object.freeze([
    'INITIALIZING',
    'AUTHENTICATING',
    'LOGGING_OUT',
    'SESSION_EXPIRED',
  ] as const),

  LOGGING_OUT: Object.freeze([
    'UNAUTHENTICATED',
  ] as const),

  SESSION_EXPIRED: Object.freeze([
    'INITIALIZING',
    'AUTHENTICATING',
    'LOGGING_OUT',
  ] as const),

  ERROR: Object.freeze([
    'INITIALIZING',
    'AUTHENTICATING',
    'LOGGING_OUT',
  ] as const),
} satisfies Readonly<
  Record<AuthStatus, readonly AuthStatus[]>
>);
