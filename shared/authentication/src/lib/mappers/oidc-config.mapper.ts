// ADD THIS

import type {
    OpenIdConfiguration
  } from 'angular-auth-oidc-client';

  import type {
    OidcAuthConfig
  } from '../contracts/auth-config';

  export function mapOidcConfig(
    config: OidcAuthConfig
  ): OpenIdConfiguration {

    return {
      authority: config.authority,
      clientId: config.clientId,
      redirectUrl: config.redirectUrl,
      postLogoutRedirectUri: config.postLogoutRedirectUri,

      scope: config.scopes.join(' '),

      responseType: 'code',

      silentRenew: false,
      useRefreshToken: false
    };

  }