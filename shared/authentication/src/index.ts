// ======================================================
// Authentication contracts
// ======================================================

export type {
  AuthConfig,
  BaseAuthConfig,
  OidcAuthConfig,
  LegacyAuthConfig,
} from './lib/contracts/auth-config';

export type {
  AuthUser,
  AuthProvider,
} from './lib/contracts/auth-user';
export type {
  AuthStatus,
} from './lib/contracts/auth-state';

export type {
  AuthStrategy,
} from './lib/contracts/auth-strategy';

// ======================================================
// Authentication providers
// ======================================================

export {
  provideAuth,
} from './lib/providers/provide-auth';

export {
  AUTH_CONFIG,
  AUTH_STRATEGY,
} from './lib/providers/auth.tokens';

// ======================================================
// Authentication facade
// ======================================================

export {
  AuthFacade,
} from './lib/facade/auth.facade';

// ======================================================
// HTTP authentication interceptors
// ======================================================

export {
  authInterceptor,
} from './lib/interceptors/auth.interceptor';

export {
  authRecoveryInterceptor,
} from './lib/interceptors/auth-recovery.interceptor';

// ======================================================
// Trusted API configuration
// ======================================================

export {
  TRUSTED_APIS,
} from './lib/tokens/trusted-apis.token';

export type {
  TrustedApi,
} from './lib/contracts/trusted-api';

// ======================================================
// Request-level authentication configuration
// ======================================================

export {
  SKIP_AUTH,
} from './lib/tokens/skip-auth.token';

export {
  SKIP_AUTH_RETRY,
} from './lib/tokens/skip-auth-retry.token';

export {
  tokenRenewalFailureInterceptor,
} from './lib/interceptors/token-renewal-failure.interceptor';
// ======================================================
// Authentication navigation
// ======================================================

export {
  authCanMatchGuard,
  authGuard,
} from './lib/guards/auth.guard';

export {
  ReturnUrlStorageService,
} from './lib/services/return-url-storage.service';

export {
  RETURN_URL_CONFIG,
} from './lib/tokens/return-url-config.token';

export type {
  ReturnUrlConfig,
} from './lib/tokens/return-url-config.token';
// ======================================================
// Authentication callback parsing
// ======================================================

export {
  parseAuthCallback,
} from './lib/utils/auth-callback.parser';

export type {
  AuthCallback,
} from './lib/utils/auth-callback.parser';

export {
  PERMISSIONS,
  isKnownPermission,
} from './lib/authorization/authorization.permissions';

export type {
  Permission,
} from './lib/authorization/authorization.permissions';

export {
  AuthorizationService,
} from './lib/authorization/authorization.service';

export {
  permissionCanActivateGuard,
  permissionCanMatchGuard,
} from './lib/guards/permission.guard';
