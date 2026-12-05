export interface BaseAuthConfig {
    readonly tenantId: string;
  }

  export interface OidcAuthConfig extends BaseAuthConfig {
    readonly provider: 'OIDC';
    readonly authority: string;
    readonly clientId: string;
    readonly redirectUrl: string;
    readonly postLogoutRedirectUri: string;
    readonly scopes: readonly string[];
  }

  export interface LegacyAuthConfig extends BaseAuthConfig {
    readonly provider: 'LEGACY';
    readonly apiBaseUrl: string;
  }

  export type AuthConfig =
    | OidcAuthConfig
    | LegacyAuthConfig;