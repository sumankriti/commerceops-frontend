
import type { AuthState } from '../contracts/auth-state';

import { toImmutableAuthUser } from './immutable-auth-user';

export function toImmutableAuthState(
  state: AuthState,
): AuthState {
  if (state.status === 'AUTHENTICATED') {
    return Object.freeze({
      status: state.status,
      user: toImmutableAuthUser(state.user),
    });
  }

  return Object.freeze({
    ...state,
  });
}
