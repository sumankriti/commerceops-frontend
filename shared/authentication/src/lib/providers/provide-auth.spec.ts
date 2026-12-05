import { TestBed } from '@angular/core/testing';

import { provideAuth } from './provide-auth';
import { AUTH_CONFIG } from './auth.tokens';
// ADD THIS
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';

import { AUTH_STRATEGY } from './auth.tokens';
import { OidcAuthStrategy } from '../strategies/oidc-auth.strategy';

import type { LegacyAuthConfig } from '../contracts/auth-config';

import type {
  OidcAuthConfig
} from '../contracts/auth-config';

describe('provideAuth', () => {

  const config: OidcAuthConfig = {
    tenantId: 'customer-a',
    provider: 'OIDC',
    authority: 'http://localhost:8080/realms/commerceops',
    clientId: 'commerceops-shell',
    redirectUrl: 'http://localhost:4200/auth/callback',
    postLogoutRedirectUri: 'http://localhost:4200/',
    scopes: ['openid', 'profile', 'email']
  };

  it('should register authentication configuration', () => {

    TestBed.configureTestingModule({
      providers: [
        provideAuth(config)
      ]
    });

    const result = TestBed.inject(AUTH_CONFIG);

    expect(result).toEqual(config);
  });

  it('should preserve configuration object reference', () => {

    TestBed.configureTestingModule({
      providers: [
        provideAuth(config)
      ]
    });

    expect(TestBed.inject(AUTH_CONFIG)).toBe(config);
  });
  it('should resolve OIDC authentication strategy', () => {

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([]),
        provideAuth(config)
      ]
    });

    const strategy = TestBed.inject(AUTH_STRATEGY);

    expect(strategy).toBeInstanceOf(OidcAuthStrategy);
    expect(strategy.provider).toBe('OIDC');

  });
  // ADD THIS
it('should reuse strategy instance within the same injector', () => {

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([]),
        provideAuth(config)
      ]
    });

    const first = TestBed.inject(AUTH_STRATEGY);
    const second = TestBed.inject(AUTH_STRATEGY);

    expect(first).toBe(second);

  });

  // ADD THIS
it('should reject unsupported legacy authentication', () => {

    const legacyConfig: LegacyAuthConfig = {
      tenantId: 'customer-b',
      provider: 'LEGACY',
      apiBaseUrl: 'https://legacy.example.com/api/auth'
    };

    expect(() => provideAuth(legacyConfig))
      .toThrow('Legacy authentication is not implemented yet');

  });

});