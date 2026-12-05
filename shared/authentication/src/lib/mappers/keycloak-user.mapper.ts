// ADD THIS

import type { AuthUser } from '../contracts/auth-user';
import type { KeycloakClaims } from '../models/keycloak-claims';

export function mapKeycloakUser(
  claims: KeycloakClaims,
  clientId: string
): AuthUser {

  return {
    id: claims.sub,

    issuer: claims.iss,

    username: claims.preferred_username?.trim()
      || claims.sub,

    displayName: claims.name,

    email: claims.email,

    provider: 'OIDC',

    roles: [
      ...new Set(claims.realm_access?.roles ?? [])
    ],

    permissions: [
      ...new Set(
        claims.resource_access?.[clientId]?.roles ?? []
      )
    ]
  };

}