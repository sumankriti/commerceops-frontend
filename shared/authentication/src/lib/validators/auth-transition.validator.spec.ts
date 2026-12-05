
import type { AuthStatus } from '../contracts/auth-state';

import { canTransition } from './auth-transition.validator';

describe('canTransition', () => {
  const statuses = [
    'INITIALIZING',
    'UNAUTHENTICATED',
    'AUTHENTICATING',
    'AUTHENTICATED',
    'LOGGING_OUT',
    'SESSION_EXPIRED',
    'ERROR',
  ] as const satisfies readonly AuthStatus[];

  // Independent expected business policy.
  // Column order must match the statuses array.
  const expectedTransitions = {
    INITIALIZING: [
      false, true, false, true, true, false, true,
    ],

    UNAUTHENTICATED: [
      true, false, true, false, true, false, false,
    ],

    AUTHENTICATING: [
      true, true, false, true, true, false, true,
    ],

    AUTHENTICATED: [
      true, false, true, false, true, true, false,
    ],

    LOGGING_OUT: [
      false, true, false, false, false, false, false,
    ],

    SESSION_EXPIRED: [
      true, false, true, false, true, false, false,
    ],

    ERROR: [
      true, false, true, false, true, false, false,
    ],
  } as const satisfies Record<
    AuthStatus,
    readonly [
      boolean,
      boolean,
      boolean,
      boolean,
      boolean,
      boolean,
      boolean,
    ]
  >;

  const testCases = statuses.flatMap((current) =>
    statuses.map((next, index) => ({
      current,
      next,
      expected: expectedTransitions[current][index],
    })),
  );

  it.each(testCases)(
    '$current → $next should return $expected',
    ({ current, next, expected }) => {
      expect(canTransition(current, next)).toBe(expected);
    },
  );
});
