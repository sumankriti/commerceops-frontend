export type AuthProvider = 'OIDC' | 'LEGACY';

export interface AuthUser {
  readonly id: string;
  readonly issuer: string;
  readonly username: string;
  readonly displayName?: string;
  readonly email?: string;
  readonly provider: AuthProvider;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}
