// ADD THIS

import type { KeycloakClaims } from '../models/keycloak-claims';

function isRecord(
  value: unknown
): value is Record<string, unknown> {

  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );

}

function isStringArray(
  value: unknown
): value is string[] {

  return (
    Array.isArray(value) &&
    value.every(item => typeof item === 'string')
  );

}

export function isKeycloakClaims(
  value: unknown
): value is KeycloakClaims {

  if (!isRecord(value)) {
    return false;
  }

  // Validate mandatory identity claims
  if (
    typeof value['sub'] !== 'string' ||
    !value['sub'].trim() ||
    typeof value['iss'] !== 'string' ||
    !value['iss'].trim()
  ) {
    return false;
  }

  // Validate optional profile claims
  for (const key of [
    'preferred_username',
    'name',
    'email'
  ]) {

    if (
      value[key] !== undefined &&
      typeof value[key] !== 'string'
    ) {
      return false;
    }

  }

  // Validate realm roles
  const realmAccess = value['realm_access'];

  if (realmAccess !== undefined) {

    if (!isRecord(realmAccess)) {
      return false;
    }

    const roles = realmAccess['roles'];

    if (
      roles !== undefined &&
      !isStringArray(roles)
    ) {
      return false;
    }

  }

  // Validate client roles
  const resourceAccess = value['resource_access'];

  if (resourceAccess !== undefined) {

    if (!isRecord(resourceAccess)) {
      return false;
    }

    for (const client of Object.values(resourceAccess)) {

      if (!isRecord(client)) {
        return false;
      }

      const roles = client['roles'];

      if (
        roles !== undefined &&
        !isStringArray(roles)
      ) {
        return false;
      }

    }

  }

  return true;

}