import { mapOidcConfig } from './oidc-config.mapper';

import type {
  OidcAuthConfig
} from '../contracts/auth-config';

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

  it('should map internal configuration to SDK configuration', () => {

    expect(mapOidcConfig(config)).toEqual({
      authority: config.authority,
      clientId: config.clientId,
      redirectUrl: config.redirectUrl,
      postLogoutRedirectUri: config.postLogoutRedirectUri,
      scope: 'openid profile email',
      responseType: 'code',
      silentRenew: false,
      useRefreshToken: false
    });

  });

  it('should convert scopes into a space-separated string', () => {

    const result = mapOidcConfig(config);

    expect(result.scope).toBe('openid profile email');

  });

  it('should not expose internal configuration properties', () => {

    const result = mapOidcConfig(config);

    expect(result).not.toHaveProperty('tenantId');
    expect(result).not.toHaveProperty('provider');
    expect(result).not.toHaveProperty('scopes');

  });

  it('should not mutate the original configuration', () => {

    // CHANGE HERE
  const original = {
    ...config,
    scopes: [...config.scopes]
  };

    mapOidcConfig(config);

    expect(config).toEqual(original);

  });

  it('should return a new configuration object', () => {

    const first = mapOidcConfig(config);
    const second = mapOidcConfig(config);

    expect(first).toEqual(second);
    expect(first).not.toBe(second);

  });

});