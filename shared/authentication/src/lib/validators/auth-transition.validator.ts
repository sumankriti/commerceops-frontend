
import type { AuthStatus } from '../contracts/auth-state';

import { AUTH_STATE_TRANSITIONS } from
  '../constants/auth-transitions.constants';

export function canTransition(
  current: AuthStatus,
  next: AuthStatus,
): boolean {
  const allowedTransitions: readonly AuthStatus[] =
    AUTH_STATE_TRANSITIONS[current];

  return allowedTransitions.includes(next);
}
