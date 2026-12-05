
import type { AuthUser } from '../contracts/auth-user';
import { toImmutableAuthUser } from './immutable-auth-user';

describe('toImmutableAuthUser', () => {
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
      displayName: 'Commerce Viewer',
      email: 'viewer@commerceops.com',
      provider: 'OIDC',
      roles,
      permissions,
    };
  });

  // TEST 1
  it('should preserve all user information', () => {
    const result = toImmutableAuthUser(user);

    expect(result).toEqual(user);
  });

  // TEST 2
  it('should create an independent user reference', () => {
    const result = toImmutableAuthUser(user);

    expect(result).not.toBe(user);
  });

  // TEST 3
  it('should create an independent roles reference', () => {
    const result = toImmutableAuthUser(user);

    expect(result.roles).not.toBe(user.roles);
  });

  // TEST 4
  it('should create an independent permissions reference', () => {
    const result = toImmutableAuthUser(user);

    expect(result.permissions).not.toBe(user.permissions);
  });

  // TEST 5
  it('should protect against external roles mutation', () => {
    const result = toImmutableAuthUser(user);

    roles.push('ADMIN');

    expect(result.roles).toEqual(['VIEWER']);
    expect(roles).toEqual(['VIEWER', 'ADMIN']);
  });

  // TEST 6
  it('should protect against external permissions mutation', () => {
    const result = toImmutableAuthUser(user);

    permissions.push('products:delete');

    expect(result.permissions).toEqual(['products:read']);

    expect(permissions).toEqual([
      'products:read',
      'products:delete',
    ]);
  });

  // TEST 7
  it('should freeze the user and nested arrays', () => {
    const result = toImmutableAuthUser(user);

    expect(Object.isFrozen(result)).toBe(true);
    expect(Object.isFrozen(result.roles)).toBe(true);
    expect(Object.isFrozen(result.permissions)).toBe(true);
  });

  // TEST 8
  it('should not freeze the original user or arrays', () => {
    toImmutableAuthUser(user);

    expect(Object.isFrozen(user)).toBe(false);
    expect(Object.isFrozen(roles)).toBe(false);
    expect(Object.isFrozen(permissions)).toBe(false);
  });

  // TEST 9
  it('should reject runtime mutation of user properties', () => {
    const result = toImmutableAuthUser(user);

    const mutated = Reflect.set(
      result,
      'username',
      'admin',
    );

    expect(mutated).toBe(false);
    expect(result.username).toBe('commerce-viewer');
  });

  // TEST 10
  it('should reject runtime mutation of roles', () => {
    const result = toImmutableAuthUser(user);

    const mutated = Reflect.set(
      result.roles,
      0,
      'ADMIN',
    );

    expect(mutated).toBe(false);
    expect(result.roles).toEqual(['VIEWER']);
  });

  // TEST 11
  it('should reject runtime mutation of permissions', () => {
    const result = toImmutableAuthUser(user);

    const mutated = Reflect.set(
      result.permissions,
      0,
      'products:delete',
    );

    expect(mutated).toBe(false);

    expect(result.permissions).toEqual([
      'products:read',
    ]);
  });

  // TEST 12
  it('should support empty roles and permissions', () => {
    const result = toImmutableAuthUser({
      ...user,
      roles: [],
      permissions: [],
    });

    expect(result.roles).toEqual([]);
    expect(result.permissions).toEqual([]);

    expect(Object.isFrozen(result.roles)).toBe(true);
    expect(Object.isFrozen(result.permissions)).toBe(true);
  });
});
