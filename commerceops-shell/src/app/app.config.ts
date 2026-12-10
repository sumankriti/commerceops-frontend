import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideAppInitializer,
  inject,
} from '@angular/core';

import {
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  AuthNavigationCoordinator,
} from './core/auth/auth-navigation-coordinator/auth-navigation-coordinator';
import { provideRouter } from '@angular/router';

import { appRoutes } from './app.routes';

import {
  provideAuth,
  authInterceptor,
  TRUSTED_APIS,
   OidcAuthConfig,
   TrustedApi,
  authRecoveryInterceptor,
  tokenRenewalFailureInterceptor,
  ReturnUrlConfig,
  RETURN_URL_CONFIG,
} from '@org/authentication';
import { globalErrorInterceptor } from '@org/http-infrastructure';


const returnUrlConfig: ReturnUrlConfig = {
  allowedRoutes: Object.freeze([
    '/dashboard',
    '/products',
  ]),
  ttlMs: 10 * 60 * 1000,
};
// Local Keycloak configuration
const authConfig: OidcAuthConfig = {
  provider: 'OIDC',
  tenantId: 'commerceops',
  authority: 'http://localhost:8080/realms/commerceops',
  clientId: 'commerceops-shell',
  redirectUrl: 'http://localhost:4200/',
  postLogoutRedirectUri: 'http://localhost:4200/',
  scopes: ['openid', 'profile', 'email'],
};

// Trusted business API configuration
const trustedApis: readonly TrustedApi[] = [
  {
    origin: 'http://localhost:3000',
    pathPrefix: '/api',
  },
];

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),

    provideRouter(appRoutes),


    // Register the HTTP pipeline
    provideHttpClient(
      withInterceptors([
        globalErrorInterceptor,
        tokenRenewalFailureInterceptor,
        authInterceptor,
        authRecoveryInterceptor
      ])
    ),

    // Configure trusted business API destinations
    {
      provide: TRUSTED_APIS,
      useValue: trustedApis,
    },

    // Register authentication providers
    provideAuth(authConfig),
    {
      provide: RETURN_URL_CONFIG,
      useValue: returnUrlConfig,
    },

    // Initialize authentication during bootstrap
    provideAppInitializer(() => {
      const coordinator = inject(
        AuthNavigationCoordinator,
      );

      return coordinator.initialize();
    }),
  ],
};
