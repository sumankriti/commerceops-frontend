
import type { AuthState } from '../contracts/auth-state';
import type { AuthUser } from '../contracts/auth-user';

import { toImmutableAuthState } from './immutable-auth-state';

describe('toImmutableAuthState', () => {
  let roles: string[];
  let permissions: string[];
  let user: AuthUser;

  beforeEach(() => {
    roles = ['VIEWER'];
    permissions = ['products:read'];

    user = {
      id: 'user-123',
      issuer: 'https://identity.commerceops.com',
      username: 'commerce-viewer',
      provider: 'OIDC',
      roles,
      permissions,
    };
  });

  const nonAuthenticatedStates = [
    { status: 'INITIALIZING' },
    { status: 'UNAUTHENTICATED' },
    { status: 'AUTHENTICATING' },
    { status: 'LOGGING_OUT' },
    { status: 'SESSION_EXPIRED' },
    {
      status: 'ERROR',
      errorCode: 'AUTH_INITIALIZATION_FAILED',
    },
  ] as const satisfies readonly AuthState[];

  // TESTS 1–6
  it.each(nonAuthenticatedStates)(
    'should create an immutable snapshot for $status',
    (state) => {
      const result = toImmutableAuthState(state);

      expect(result).toEqual(state);
      expect(result).not.toBe(state);
      expect(Object.isFrozen(result)).toBe(true);
      expect(Object.isFrozen(state)).toBe(false);
    },
  );

  // TEST 7
  it('should preserve authenticated state information', () => {
    const state: AuthState = {
      status: 'AUTHENTICATED',
      user,
    };

    const result = toImmutableAuthState(state);

    expect(result).toEqual(state);
    expect(result).not.toBe(state);
    expect(Object.isFrozen(result)).toBe(true);
  });

  // TEST 8
  it('should create an independent authenticated user', () => {
    const result = toImmutableAuthState({
      status: 'AUTHENTICATED',
      user,
    });

    if (result.status !== 'AUTHENTICATED') {
      throw new Error('Expected authenticated state');
    }

    expect(result.user).not.toBe(user);
    expect(Object.isFrozen(result.user)).toBe(true);
    expect(Object.isFrozen(result.user.roles)).toBe(true);
    expect(Object.isFrozen(result.user.permissions)).toBe(true);
  });

  // TEST 9
  it('should isolate state from external role mutations', () => {
    const result = toImmutableAuthState({
      status: 'AUTHENTICATED',
      user,
    });

    roles.push('ADMIN');

    if (result.status !== 'AUTHENTICATED') {
      throw new Error('Expected authenticated state');
    }

    expect(result.user.roles).toEqual(['VIEWER']);
  });

  // TEST 10
  it('should isolate state from external permission mutations', () => {
    const result = toImmutableAuthState({
      status: 'AUTHENTICATED',
      user,
    });

    permissions.push('products:delete');

    if (result.status !== 'AUTHENTICATED') {
      throw new Error('Expected authenticated state');
    }

    expect(result.user.permissions).toEqual([
      'products:read',
    ]);
  });

  // TEST 11
  it('should prevent runtime mutation of state status', () => {
    const result = toImmutableAuthState({
      status: 'UNAUTHENTICATED',
    });

    expect(
      Reflect.set(result, 'status', 'AUTHENTICATED'),
    ).toBe(false);

    expect(result.status).toBe('UNAUTHENTICATED');
  });

  // TEST 12
  it('should prevent runtime mutation of error code', () => {
    const result = toImmutableAuthState({
      status: 'ERROR',
      errorCode: 'AUTH_INITIALIZATION_FAILED',
    });

    expect(
      Reflect.set(result, 'errorCode', 'MODIFIED_ERROR'),
    ).toBe(false);

    expect(result).toEqual({
      status: 'ERROR',
      errorCode: 'AUTH_INITIALIZATION_FAILED',
    });
  });

  // TEST 13
  it('should not freeze caller-owned objects', () => {
    const state: AuthState = {
      status: 'AUTHENTICATED',
      user,
    };

    toImmutableAuthState(state);

    expect(Object.isFrozen(state)).toBe(false);
    expect(Object.isFrozen(user)).toBe(false);
    expect(Object.isFrozen(roles)).toBe(false);
    expect(Object.isFrozen(permissions)).toBe(false);
  });
});
