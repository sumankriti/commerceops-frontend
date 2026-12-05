import { mapKeycloakUser } from './keycloak-user.mapper';
import type { KeycloakClaims } from '../models/keycloak-claims';

describe('mapKeycloakUser', () => {

  const clientId = 'commerceops-shell';

  const claims: KeycloakClaims = {
    sub: 'user-123',
    iss: 'http://localhost:8080/realms/commerceops',
    preferred_username: 'product-manager',
    name: 'Product Manager',
    email: 'manager@commerceops.example',

    realm_access: {
      roles: ['PRODUCT_MANAGER']
    },

    resource_access: {
      'commerceops-shell': {
        roles: [
          'products::read::catalogue',
          'products::create::catalogue'
        ]
      },

      'another-application': {
        roles: ['products::delete::catalogue']
      }
    }
  };

  it('should map Keycloak claims into AuthUser', () => {

    expect(mapKeycloakUser(claims, clientId)).toEqual({
      id: 'user-123',
      issuer: claims.iss,
      username: 'product-manager',
      displayName: 'Product Manager',
      email: 'manager@commerceops.example',
      provider: 'OIDC',
      roles: ['PRODUCT_MANAGER'],
      permissions: [
        'products::read::catalogue',
        'products::create::catalogue'
      ]
    });

  });

  it.each([
    undefined,
    '',
    '   '
  ])('should fallback to subject for username: %p', (username) => {

    const user = mapKeycloakUser({
      ...claims,
      preferred_username: username
    }, clientId);

    expect(user.username).toBe(claims.sub);

  });

  it('should trim the username', () => {

    const user = mapKeycloakUser({
      ...claims,
      preferred_username: '  product-manager  '
    }, clientId);

    expect(user.username).toBe('product-manager');

  });

  it('should handle missing optional profile claims', () => {

    const user = mapKeycloakUser({
      sub: claims.sub,
      iss: claims.iss
    }, clientId);

    expect(user.displayName).toBeUndefined();
    expect(user.email).toBeUndefined();

  });

  it('should return empty roles and permissions when absent', () => {

    const user = mapKeycloakUser({
      sub: claims.sub,
      iss: claims.iss
    }, clientId);

    expect(user.roles).toEqual([]);
    expect(user.permissions).toEqual([]);

  });

  it('should remove duplicate realm roles', () => {

    const user = mapKeycloakUser({
      ...claims,
      realm_access: {
        roles: [
          'ADMIN',
          'VIEWER',
          'ADMIN'
        ]
      }
    }, clientId);

    expect(user.roles).toEqual([
      'ADMIN',
      'VIEWER'
    ]);

  });

  it('should remove duplicate permissions', () => {

    const user = mapKeycloakUser({
      ...claims,
      resource_access: {
        [clientId]: {
          roles: [
            'products::read::catalogue',
            'products::read::catalogue'
          ]
        }
      }
    }, clientId);

    expect(user.permissions).toEqual([
      'products::read::catalogue'
    ]);

  });

  it('should not include permissions from another client', () => {

    const user = mapKeycloakUser(claims, clientId);

    expect(user.permissions).not.toContain(
      'products::delete::catalogue'
    );

  });

  it('should return empty permissions for an unknown client', () => {

    const user = mapKeycloakUser(
      claims,
      'unknown-client'
    );

    expect(user.permissions).toEqual([]);

  });

  it('should create independent role and permission arrays', () => {

    const user = mapKeycloakUser(claims, clientId);

    expect(user.roles).not.toBe(
      claims.realm_access?.roles
    );

    expect(user.permissions).not.toBe(
      claims.resource_access?.[clientId]?.roles
    );

  });

  it('should not mutate the original claims', () => {

    const original = JSON.stringify(claims);

    mapKeycloakUser(claims, clientId);

    expect(JSON.stringify(claims)).toBe(original);

  });

});