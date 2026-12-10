import type { AuthState } from '../contracts/auth-state';

export const INITIAL_AUTH_STATE = Object.freeze({
  status: 'INITIALIZING',
} as const satisfies AuthState);
