import { LogLevel } from 'angular-auth-oidc-client';
import { mapOidcConfig } from './oidc-config.mapper';

import type { OidcAuthConfig } from '../contracts/auth-config';

describe('mapOidcConfig', () => {
  const config: OidcAuthConfig = {
    tenantId: 'customer-a',
    provider: 'OIDC',
    authority: 'http://localhost:8080/realms/commerceops',
    clientId: 'commerceops-shell',
    redirectUrl: 'http://localhost:4200/auth/callback',
    postLogoutRedirectUri: 'http://localhost:4200/',
    scopes: ['openid', 'profile', 'email']
  };

// TEST 1 — CHANGE HERE

it('should map internal configuration to SDK configuration', () => {
  expect(mapOidcConfig(config)).toEqual({
    authority: config.authority,
    clientId: config.clientId,
    redirectUrl: config.redirectUrl,
    postLogoutRedirectUri: config.postLogoutRedirectUri,

    scope: 'openid profile email',

    responseType: 'code',
    checkRedirectUrlWhenCheckingIfIsCallback: true,
    logLevel: LogLevel.None,

    silentRenew: true,
    useRefreshToken: true,
    triggerAuthorizationResultEvent: true,
    renewTimeBeforeTokenExpiresInSeconds: 30,

    authWellknownEndpoints: {
      authorizationEndpoint:
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/auth',

      tokenEndpoint:
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/token',

      jwksUri:
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/certs',

      userInfoEndpoint:
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/userinfo',

      endSessionEndpoint:
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/logout',

      revocationEndpoint:
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/revoke',
    },

    issValidationOff: false,

    strictIssuerValidationOnWellKnownRetrievalOff: false,
  });
});

  // TEST 2 — KEEP EXISTING
  it('should convert scopes into a space-separated string', () => {
    const result = mapOidcConfig(config);

    expect(result.scope).toBe('openid profile email');
  });

  // TEST 3 — KEEP EXISTING
  it('should not expose internal configuration properties', () => {
    const result = mapOidcConfig(config);

    expect(result).not.toHaveProperty('tenantId');
    expect(result).not.toHaveProperty('provider');
    expect(result).not.toHaveProperty('scopes');
  });

  // TEST 4 — KEEP EXISTING
  it('should not mutate the original configuration', () => {
    const original = {
      ...config,
      scopes: [...config.scopes]
    };

    mapOidcConfig(config);

    expect(config).toEqual(original);
  });

  // TEST 5 — KEEP EXISTING
  it('should return a new configuration object', () => {
    const first = mapOidcConfig(config);
    const second = mapOidcConfig(config);

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });

  // TEST 6 — ADD THIS
  it('should enable automatic token renewal', () => {
    const result = mapOidcConfig(config);

    expect(result.silentRenew).toBe(true);
  });

  // TEST 7 — ADD THIS
  it('should use refresh tokens for automatic renewal', () => {
    const result = mapOidcConfig(config);

    expect(result.useRefreshToken).toBe(true);
  });

  // TEST 8 — ADD THIS
  it('should configure token renewal 30 seconds before expiration', () => {
    const result = mapOidcConfig(config);

    expect(
      result.renewTimeBeforeTokenExpiresInSeconds
    ).toBe(30);
  });

  it('should pin the token endpoint to the configured authority', () => {
    const result = mapOidcConfig(config);

    expect(result.authWellknownEndpoints?.tokenEndpoint)
      .toBe(
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/token'
      );
  });

  it('should pin the authorization endpoint', () => {
    const result = mapOidcConfig(config);

    expect(result.authWellknownEndpoints?.authorizationEndpoint)
      .toBe(
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/auth'
      );
  });

  it('should derive endpoints from the production authority', () => {
    const productionConfig = {
      ...config,
      authority:
        'https://identity.commerceops.com/realms/commerceops',
    };

    const result = mapOidcConfig(productionConfig);

    expect(result.authWellknownEndpoints).toEqual({
      authorizationEndpoint:
        'https://identity.commerceops.com/realms/commerceops/protocol/openid-connect/auth',

      tokenEndpoint:
        'https://identity.commerceops.com/realms/commerceops/protocol/openid-connect/token',

      jwksUri:
        'https://identity.commerceops.com/realms/commerceops/protocol/openid-connect/certs',

      userInfoEndpoint:
        'https://identity.commerceops.com/realms/commerceops/protocol/openid-connect/userinfo',

      endSessionEndpoint:
        'https://identity.commerceops.com/realms/commerceops/protocol/openid-connect/logout',

      revocationEndpoint:
        'https://identity.commerceops.com/realms/commerceops/protocol/openid-connect/revoke',
    });
  });

  it('should normalize a trailing slash when generating endpoints', () => {
    const trailingSlashConfig = {
      ...config,
      authority: `${config.authority}/`,
    };

    const result = mapOidcConfig(trailingSlashConfig);

    expect(result.authWellknownEndpoints?.tokenEndpoint)
      .toBe(
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/token'
      );
  });

  it('should normalize multiple trailing slashes when generating endpoints', () => {
    const trailingSlashConfig = {
      ...config,
      authority: `${config.authority}///`,
    };

    const result = mapOidcConfig(trailingSlashConfig);

    expect(result.authWellknownEndpoints?.tokenEndpoint)
      .toBe(
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/token'
      );
  });

  it('should explicitly enable ID token issuer validation', () => {
    const result = mapOidcConfig(config);

    expect(result.issValidationOff).toBe(false);
  });

  it('should explicitly enable discovery issuer validation', () => {
    const result = mapOidcConfig(config);

    expect(
      result.strictIssuerValidationOnWellKnownRetrievalOff
    ).toBe(false);
  });

  it('should not override the discovered issuer', () => {
    const result = mapOidcConfig(config);

    expect(result.authWellknownEndpoints).toBeDefined();

    expect(result.authWellknownEndpoints)
      .not.toHaveProperty('issuer');
  });

  it('should create independent endpoint configuration objects', () => {
    const first = mapOidcConfig(config);
    const second = mapOidcConfig(config);

    expect(first.authWellknownEndpoints)
      .toBeDefined();

    expect(second.authWellknownEndpoints)
      .toBeDefined();

    expect(first.authWellknownEndpoints)
      .not.toBe(second.authWellknownEndpoints);

    expect(first.authWellknownEndpoints)
      .toEqual(second.authWellknownEndpoints);
  });

  it('should generate independent endpoints for different realms', () => {
    const first = mapOidcConfig(config);

    const second = mapOidcConfig({
      ...config,
      authority:
        'http://localhost:8080/realms/another-realm',
    });

    expect(first.authWellknownEndpoints?.tokenEndpoint)
      .toBe(
        'http://localhost:8080/realms/commerceops/protocol/openid-connect/token'
      );

    expect(second.authWellknownEndpoints?.tokenEndpoint)
      .toBe(
        'http://localhost:8080/realms/another-realm/protocol/openid-connect/token'
      );
  });


});
