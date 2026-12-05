import type { AuthUser } from '../contracts/auth-user';

export function toImmutableAuthUser(
  user: AuthUser,
): AuthUser {
  return Object.freeze({
    ...user,
    roles: Object.freeze([...user.roles]),
    permissions: Object.freeze([...user.permissions]),
  });
}