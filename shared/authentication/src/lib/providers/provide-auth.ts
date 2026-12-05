import { makeEnvironmentProviders } from '@angular/core';
import type { EnvironmentProviders } from '@angular/core';

// ADD THIS
import {
  provideAuth as provideOidcAuth
} from 'angular-auth-oidc-client';

import type { AuthConfig } from '../contracts/auth-config';

// CHANGE HERE
import {
  AUTH_CONFIG,
  AUTH_STRATEGY
} from './auth.tokens';

// ADD THIS
import { mapOidcConfig } from '../mappers/oidc-config.mapper';
import { OidcAuthStrategy } from '../strategies/oidc-auth.strategy';

// EnvironmentProviders is an Angular type that wraps a collection of dependency injection providers intended for an environment injector, such as an application-level or route-level injector.

// It prevents those providers from accidentally being registered at the component level.
export function provideAuth(
  config: AuthConfig
): EnvironmentProviders {

  // ADD THIS
  switch (config.provider) {

    case 'OIDC':
      return makeEnvironmentProviders([
        {
          provide: AUTH_CONFIG,
          useValue: config
        },

        provideOidcAuth({
          config: mapOidcConfig(config)
        }),

        {
          provide: AUTH_STRATEGY,
          useClass: OidcAuthStrategy
        }
      ]);

    case 'LEGACY':
      throw new Error(
        'Legacy authentication is not implemented yet'
      );

    default:
      throw new Error(
        'Unsupported authentication provider'
      );
  }
}