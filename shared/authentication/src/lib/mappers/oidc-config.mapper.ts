import {
  LogLevel,
  type OpenIdConfiguration
} from 'angular-auth-oidc-client';

import type {
  OidcAuthConfig
} from '../contracts/auth-config';

export function mapOidcConfig(
  config: OidcAuthConfig
): OpenIdConfiguration {

  const authority = config.authority.replace(/\/+$/, '');

  const oidcEndpoint =
    `${authority}/protocol/openid-connect`;

  return {
    // KEEP EXISTING
    authority: config.authority,
    clientId: config.clientId,
    redirectUrl: config.redirectUrl,
    postLogoutRedirectUri: config.postLogoutRedirectUri,

    scope: config.scopes.join(' '),

    responseType: 'code',
    checkRedirectUrlWhenCheckingIfIsCallback: true,
    // SDK logs can include callback URLs, transport errors, and token responses.
    logLevel: LogLevel.None,

    silentRenew: true,
    useRefreshToken: true,
    triggerAuthorizationResultEvent: true,
    renewTimeBeforeTokenExpiresInSeconds: 30,

    // ADD THIS: Trusted Keycloak endpoints
    authWellknownEndpoints: {
      authorizationEndpoint: `${oidcEndpoint}/auth`,

      tokenEndpoint: `${oidcEndpoint}/token`,

      jwksUri: `${oidcEndpoint}/certs`,

      userInfoEndpoint: `${oidcEndpoint}/userinfo`,

      endSessionEndpoint: `${oidcEndpoint}/logout`,

      revocationEndpoint: `${oidcEndpoint}/revoke`,
    },

    // ADD THIS: Explicit issuer validation
    issValidationOff: false,

    strictIssuerValidationOnWellKnownRetrievalOff: false,
  };
}
