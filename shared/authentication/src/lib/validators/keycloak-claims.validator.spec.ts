import { isKeycloakClaims } from './keycloak-claims.validator';

describe('isKeycloakClaims', () => {
  const validClaims = {
    sub: 'user-123',
    iss: 'http://localhost:8080/realms/commerceops',
    preferred_username: 'product-manager',
    name: 'Product Manager',
    email: 'manager@commerceops.example',
    realm_access: {
      roles: ['PRODUCT_MANAGER'],
    },
    resource_access: {
      'commerceops-shell': {
        roles: ['products::read::catalogue'],
      },
    },
  };

  it('should accept valid Keycloak claims', () => {
    expect(isKeycloakClaims(validClaims)).toBe(true);
  });

  it('should accept claims without optional properties', () => {
    expect(
      isKeycloakClaims({
        sub: 'user-123',
        iss: validClaims.iss,
      }),
    ).toBe(true);
  });

  it('should accept empty roles and permissions', () => {
    expect(
      isKeycloakClaims({
        ...validClaims,
        realm_access: {
          roles: [],
        },
        resource_access: {
          'commerceops-shell': {
            roles: [],
          },
        },
      }),
    ).toBe(true);
  });

  it.each([null, undefined, 123, 'invalid', []])(
    'should reject invalid input: %p',
    (input) => {
      expect(isKeycloakClaims(input)).toBe(false);
    },
  );

  it.each([
    { sub: undefined },
    { sub: 123 },
    { sub: '' },
    { sub: '   ' },
    { iss: undefined },
    { iss: null },
    { iss: '' },
    { iss: '   ' },
    { email: 123 },
    { name: null },
    { preferred_username: false },
    { realm_access: null },
    { realm_access: { roles: 'ADMIN' } },
    { realm_access: { roles: [123] } },
    { resource_access: [] },
    { resource_access: null },
    {
      resource_access: {
        'commerceops-shell': null,
      },
    },
    {
      resource_access: {
        'commerceops-shell': {
          roles: ['read', 123],
        },
      },
    },
  ])('should reject malformed claims: %p', (overrides) => {
    expect(
      isKeycloakClaims({
        ...validClaims,
        ...overrides,
      }),
    ).toBe(false);
  });
});
