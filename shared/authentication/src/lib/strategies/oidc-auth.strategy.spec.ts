import { TestBed } from '@angular/core/testing';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import {
  of,
  throwError,
  NEVER,
  TimeoutError,
  Subject,
  Observable,
  finalize,
  EMPTY,
  EmptyError
} from 'rxjs';

import { OidcAuthStrategy } from './oidc-auth.strategy';
import { AUTH_CONFIG } from '../providers/auth.tokens';
import type { OidcAuthConfig } from '../contracts/auth-config';
import { AUTH_TIMEOUT } from '../constants/auth-timeout.constants';
// ADD THIS
import { AuthLogoutError } from '../errors/auth-logout.error';

describe('OidcAuthStrategy', () => {

  let strategy: OidcAuthStrategy;
  const config: OidcAuthConfig = {
    tenantId: 'customer-a',
    provider: 'OIDC',
    authority: 'http://localhost:8080/realms/commerceops',
    clientId: 'commerceops-shell',
    redirectUrl: 'http://localhost:4200/auth/callback',
    postLogoutRedirectUri: 'http://localhost:4200/',
    scopes: ['openid', 'profile', 'email']
  };

  // ==========================================
  // MOCK TOKEN CLAIMS
  // ==========================================

  const idClaims = {
    sub: 'user-123',
    iss: config.authority,
    preferred_username: 'product-manager',
    name: 'Product Manager',
    email: 'manager@commerceops.example'
  };

  const accessClaims = {
    sub: 'user-123',
    iss: config.authority,

    realm_access: {
      roles: ['PRODUCT_MANAGER']
    },

    resource_access: {
      'commerceops-shell': {
        roles: ['products::read::catalogue']
      }
    }
  };

  const loginResponse = {
    isAuthenticated: true,
    configId: 'test-config',
    userData: {},
    accessToken: 'mock-access-token',
    idToken: 'mock-id-token'
  };

  // ==========================================
  // MOCK OIDC SDK
  // ==========================================

  const oidcMock = {
    checkAuth: jest.fn(),
    getPayloadFromIdToken: jest.fn(),
    getPayloadFromAccessToken: jest.fn(),
    authorize: jest.fn(),
    logoff: jest.fn(),
    logoffLocal: jest.fn(),
    getAccessToken: jest.fn()
  };

  // ==========================================
  // COMMON TEST SETUP
  // ==========================================

  beforeEach(() => {

    jest.resetAllMocks();

    oidcMock.checkAuth.mockReturnValue(
      of(loginResponse)
    );

    oidcMock.getPayloadFromIdToken.mockReturnValue(
      of(idClaims)
    );

    oidcMock.getPayloadFromAccessToken.mockReturnValue(
      of(accessClaims)
    );

    oidcMock.logoff.mockReturnValue(
      of(undefined)
    );

    oidcMock.getAccessToken.mockReturnValue(
      of('mock-access-token')
    );

    TestBed.configureTestingModule({
      providers: [
        OidcAuthStrategy,

        {
          provide: AUTH_CONFIG,
          useValue: config
        },

        {
          provide: OidcSecurityService,
          useValue: oidcMock
        }
      ]
    });

    strategy = TestBed.inject(OidcAuthStrategy);

  });

  // ==========================================
  // SESSION INITIALIZATION
  // ==========================================

  describe('Session initialization', () => {

    // TEST 1
    it('should return authenticated state with canonical user',
      async () => {

        const result = await strategy.initialize();

        expect(result).toEqual({
          status: 'AUTHENTICATED',

          user: {
            id: 'user-123',
            issuer: config.authority,
            username: 'product-manager',
            displayName: 'Product Manager',
            email: 'manager@commerceops.example',
            provider: 'OIDC',
            roles: ['PRODUCT_MANAGER'],
            permissions: ['products::read::catalogue']
          }
        });

    });

    // TEST 2
    it('should return unauthenticated state when no session exists',
      async () => {

        oidcMock.checkAuth.mockReturnValue(
          of({
            ...loginResponse,
            isAuthenticated: false
          })
        );

        const result = await strategy.initialize();

        expect(result).toEqual({
          status: 'UNAUTHENTICATED'
        });

        expect(
          oidcMock.getPayloadFromIdToken
        ).not.toHaveBeenCalled();

        expect(
          oidcMock.getPayloadFromAccessToken
        ).not.toHaveBeenCalled();

    });

    // TEST 3
    it('should handle OIDC authentication errors',
      async () => {

        oidcMock.checkAuth.mockReturnValue(
          of({
            ...loginResponse,
            isAuthenticated: false,
            errorMessage: 'Authentication failed'
          })
        );

        const result = await strategy.initialize();

        expect(result).toEqual({
          status: 'ERROR',
          errorCode: 'OIDC_AUTHENTICATION_FAILED'
        });

    });

    // TEST 4
    it('should reject invalid ID token claims',
      async () => {

        oidcMock.getPayloadFromIdToken.mockReturnValue(
          of({
            ...idClaims,
            sub: 123
          })
        );

        const result = await strategy.initialize();

        expect(result).toEqual({
          status: 'ERROR',
          errorCode: 'INVALID_TOKEN_CLAIMS'
        });

    });

    // TEST 5
    it('should reject unexpected token issuer',
      async () => {

        oidcMock.getPayloadFromAccessToken.mockReturnValue(
          of({
            ...accessClaims,
            iss: 'https://unexpected-issuer.example.com'
          })
        );

        const result = await strategy.initialize();

        expect(result).toEqual({
          status: 'ERROR',
          errorCode: 'INVALID_TOKEN_ISSUER'
        });

    });

    // TEST 6
    it('should reject mismatched token subjects',
      async () => {

        oidcMock.getPayloadFromAccessToken.mockReturnValue(
          of({
            ...accessClaims,
            sub: 'different-user'
          })
        );

        const result = await strategy.initialize();

        expect(result).toEqual({
          status: 'ERROR',
          errorCode: 'TOKEN_SUBJECT_MISMATCH'
        });

    });

    // TEST 7
    it('should handle checkAuth failures',
      async () => {

        oidcMock.checkAuth.mockReturnValue(
          throwError(
            () => new Error('Keycloak unavailable')
          )
        );

        const result = await strategy.initialize();

        expect(result).toEqual({
          status: 'ERROR',
          errorCode: 'AUTH_INITIALIZATION_FAILED'
        });

    });

    // TEST 8
    it('should handle token extraction failures',
      async () => {

        oidcMock.getPayloadFromAccessToken.mockReturnValue(
          throwError(
            () => new Error('Token extraction failed')
          )
        );

        const result = await strategy.initialize();

        expect(result).toEqual({
          status: 'ERROR',
          errorCode: 'AUTH_INITIALIZATION_FAILED'
        });

    });

    // TEST 9
    it('should extract decoded claims using the correct config ID',
      async () => {

        await strategy.initialize();

        expect(
          oidcMock.getPayloadFromIdToken
        ).toHaveBeenCalledWith(
          false,
          'test-config'
        );

        expect(
          oidcMock.getPayloadFromAccessToken
        ).toHaveBeenCalledWith(
          false,
          'test-config'
        );

    });

  });

  // ==========================================
  // LOGIN
  // ==========================================

  describe('Login', () => {

    // TEST 10
    it('should delegate login to the OIDC SDK',
      async () => {

        await strategy.login();

        expect(
          oidcMock.authorize
        ).toHaveBeenCalledTimes(1);

    });

  });

  // ==========================================
  // LOGOUT
  // ==========================================

  describe('Logout', () => {

    // TEST 11
    it('should delegate logout to the OIDC SDK',
      async () => {

        await expect(
          strategy.logout()
        ).resolves.toBeUndefined();

        expect(
          oidcMock.logoff
        ).toHaveBeenCalledTimes(1);

    });

    // TEST 12
    it('should propagate logout failures',
      async () => {

        oidcMock.logoff.mockReturnValue(
          throwError(
            () => new Error('Logout failed')
          )
        );

        await expect(
          strategy.logout()
        ).rejects.toThrow('Logout failed');

    });

  });

  // ==========================================
  // ACCESS TOKEN RETRIEVAL
  // ==========================================

  describe('Access token retrieval', () => {

    // TEST 13
    it('should return the access token',
      async () => {

        // Establish authenticated session before token retrieval.
        const state = await strategy.initialize();
        expect(state.status).toBe('AUTHENTICATED');

        expect(
          await strategy.getAccessToken()
        ).toBe('mock-access-token');

        expect(
          oidcMock.getAccessToken
        ).toHaveBeenCalledTimes(1);

    });

    // TEST 14
    it('should return null when access token is empty',
      async () => {

        // Establish authenticated session before token retrieval.
        const state = await strategy.initialize();
        expect(state.status).toBe('AUTHENTICATED');

        oidcMock.getAccessToken.mockReturnValue(
          of('')
        );

        await expect(
          strategy.getAccessToken()
        ).resolves.toBeNull();

        expect(oidcMock.getAccessToken).toHaveBeenCalledTimes(1);

    });

    // TEST 15
    it('should propagate access token retrieval failures',
      async () => {

        // Establish authenticated session before token retrieval.
        const state = await strategy.initialize();
        expect(state.status).toBe('AUTHENTICATED');

        oidcMock.getAccessToken.mockReturnValue(
          throwError(
            () => new Error('Token retrieval failed')
          )
        );

        await expect(
          strategy.getAccessToken()
        ).rejects.toThrow('Token retrieval failed');

        expect(oidcMock.getAccessToken).toHaveBeenCalledTimes(1);

    });

  });

  // ==========================================
  // AUTHENTICATION TIMEOUT HANDLING
  // ==========================================

  describe('Authentication timeout handling', () => {

    // Fake timers apply ONLY to these five tests

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    // TEST 16
    it('should return an error when initialization times out',
      async () => {

        oidcMock.checkAuth.mockReturnValue(NEVER);

        const result = strategy.initialize();

        await jest.advanceTimersByTimeAsync(
          AUTH_TIMEOUT.INITIALIZATION
        );

        await expect(result).resolves.toEqual({
          status: 'ERROR',
          errorCode: 'AUTH_INITIALIZATION_TIMEOUT'
        });

    });

    // TEST 17
    it('should handle ID token extraction timeout',
      async () => {

        oidcMock.getPayloadFromIdToken.mockReturnValue(
          NEVER
        );

        const result = strategy.initialize();

        await jest.advanceTimersByTimeAsync(
          AUTH_TIMEOUT.TOKEN_EXTRACTION
        );

        await expect(result).resolves.toEqual({
          status: 'ERROR',
          errorCode: 'AUTH_INITIALIZATION_TIMEOUT'
        });

    });

    // TEST 18
    it('should handle access token extraction timeout',
      async () => {

        oidcMock.getPayloadFromAccessToken.mockReturnValue(
          NEVER
        );

        const result = strategy.initialize();

        await jest.advanceTimersByTimeAsync(
          AUTH_TIMEOUT.TOKEN_EXTRACTION
        );

        await expect(result).resolves.toEqual({
          status: 'ERROR',
          errorCode: 'AUTH_INITIALIZATION_TIMEOUT'
        });

    });

    // TEST 19
    it('should propagate logout timeout errors',
      async () => {

        oidcMock.logoff.mockReturnValue(NEVER);

        const result = strategy.logout();

        const assertion = expect(result)
          .rejects.toBeInstanceOf(TimeoutError);

        await jest.advanceTimersByTimeAsync(
          AUTH_TIMEOUT.LOGOUT
        );

        await assertion;

    });

    // TEST 20
    it('should propagate token retrieval timeout errors',
      async () => {

        // Establish authenticated session before token retrieval.
        const state = await strategy.initialize();
        expect(state.status).toBe('AUTHENTICATED');

        oidcMock.getAccessToken.mockReturnValue(NEVER);

        const result = strategy.getAccessToken();

        const assertion = expect(result)
          .rejects.toBeInstanceOf(TimeoutError);

        await jest.advanceTimersByTimeAsync(
          AUTH_TIMEOUT.TOKEN_RETRIEVAL
        );

        await assertion;

        expect(oidcMock.getAccessToken).toHaveBeenCalledTimes(1);

    });

  }); // END: Authentication timeout handling

  // ADD THIS
describe('Single-flight initialization', () => {

  it('should return the same Promise for concurrent initialization calls',
    async () => {

      const response$ = new Subject<typeof loginResponse>();

      oidcMock.checkAuth.mockReturnValue(response$);

      const p1 = strategy.initialize();
      const p2 = strategy.initialize();
      const p3 = strategy.initialize();

      expect(p1).toBe(p2);
      expect(p2).toBe(p3);

      response$.next(loginResponse);
      response$.complete();

      await Promise.all([p1, p2, p3]);

  });

  it('should invoke checkAuth only once for concurrent callers',
    async () => {

      const response$ = new Subject<typeof loginResponse>();

      oidcMock.checkAuth.mockReturnValue(response$);

      const promises = Array.from(
        { length: 10 },
        () => strategy.initialize()
      );

      expect(
        oidcMock.checkAuth
      ).toHaveBeenCalledTimes(1);

      response$.next(loginResponse);
      response$.complete();

      await Promise.all(promises);

      expect(
        oidcMock.checkAuth
      ).toHaveBeenCalledTimes(1);

  });

  it('should return the same authentication result to all callers',
    async () => {

      const response$ = new Subject<typeof loginResponse>();

      oidcMock.checkAuth.mockReturnValue(response$);

      const p1 = strategy.initialize();
      const p2 = strategy.initialize();
      const p3 = strategy.initialize();

      response$.next(loginResponse);
      response$.complete();

      const [result1, result2, result3] =
        await Promise.all([p1, p2, p3]);

      expect(result1.status).toBe('AUTHENTICATED');

      expect(result1).toBe(result2);
      expect(result2).toBe(result3);

  });

  it('should allow a new initialization after completion',
    async () => {

      const p1 = strategy.initialize();

      await p1;

      const p2 = strategy.initialize();

      expect(p1).not.toBe(p2);

      await p2;

      expect(
        oidcMock.checkAuth
      ).toHaveBeenCalledTimes(2);

  });

  it('should allow retry after initialization failure',
    async () => {

      oidcMock.checkAuth.mockReturnValueOnce(
        throwError(
          () => new Error('Keycloak unavailable')
        )
      );

      const firstResult = await strategy.initialize();

      expect(firstResult).toEqual({
        status: 'ERROR',
        errorCode: 'AUTH_INITIALIZATION_FAILED'
      });

      const secondResult = await strategy.initialize();

      expect(secondResult.status).toBe('AUTHENTICATED');

      expect(
        oidcMock.checkAuth
      ).toHaveBeenCalledTimes(2);

  });

  it('should allow retry after initialization timeout',
    async () => {

      jest.useFakeTimers();

      try {

        oidcMock.checkAuth.mockReturnValueOnce(NEVER);

        const firstAttempt = strategy.initialize();

        await jest.advanceTimersByTimeAsync(
          AUTH_TIMEOUT.INITIALIZATION
        );

        await expect(firstAttempt).resolves.toEqual({
          status: 'ERROR',
          errorCode: 'AUTH_INITIALIZATION_TIMEOUT'
        });

        const secondResult = await strategy.initialize();

        expect(secondResult.status).toBe('AUTHENTICATED');

        expect(
          oidcMock.checkAuth
        ).toHaveBeenCalledTimes(2);

      } finally {

        jest.useRealTimers();

      }

  });

});

// ADD THIS
describe('Authentication race conditions', () => {

  // TEST 27
  it('should accept initialization when generation is unchanged',
    async () => {

      const response$ = new Subject<typeof loginResponse>();

      oidcMock.checkAuth.mockReturnValue(response$);

      const initialization = strategy.initialize();

      response$.next(loginResponse);
      response$.complete();

      const result = await initialization;

      expect(result.status).toBe('AUTHENTICATED');

  });

  // TEST 28
  it('should discard initialization result after logout',
    async () => {

      const response$ = new Subject<typeof loginResponse>();

      oidcMock.checkAuth.mockReturnValue(response$);

      const initialization = strategy.initialize();

      await strategy.logout();

      response$.next(loginResponse);
      response$.complete();

      await expect(initialization).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

  });

  // TEST 29
  it('should discard initialization while logout is pending',
    async () => {

      const response$ = new Subject<typeof loginResponse>();
      const logout$ = new Subject<void>();

      oidcMock.checkAuth.mockReturnValue(response$);
      oidcMock.logoff.mockReturnValue(logout$);

      const initialization = strategy.initialize();

      const logout = strategy.logout();

      response$.next(loginResponse);
      response$.complete();

      await expect(initialization).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

      logout$.next(undefined);
      logout$.complete();

      await logout;

  });

  // TEST 30
  it('should discard stale initialization even when logout fails',
    async () => {

      const response$ = new Subject<typeof loginResponse>();

      oidcMock.checkAuth.mockReturnValue(response$);

      oidcMock.logoff.mockReturnValue(
        throwError(() => new Error('Logout failed'))
      );

      const initialization = strategy.initialize();

      await expect(
        strategy.logout()
      ).rejects.toThrow('Logout failed');

      response$.next(loginResponse);
      response$.complete();

      await expect(initialization).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

  });

  // TEST 31
  it('should discard stale results for all concurrent callers',
    async () => {

      const response$ = new Subject<typeof loginResponse>();

      oidcMock.checkAuth.mockReturnValue(response$);

      const p1 = strategy.initialize();
      const p2 = strategy.initialize();
      const p3 = strategy.initialize();

      await strategy.logout();

      response$.next(loginResponse);
      response$.complete();

      const results = await Promise.all([p1, p2, p3]);

      expect(results).toEqual([
        { status: 'UNAUTHENTICATED' },
        { status: 'UNAUTHENTICATED' },
        { status: 'UNAUTHENTICATED' }
      ]);

      expect(
        oidcMock.checkAuth
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 32
  it('should block automatic initialization after stale operation settles',
    async () => {

      const response$ = new Subject<typeof loginResponse>();

      oidcMock.checkAuth.mockReturnValueOnce(response$);

      const firstInitialization = strategy.initialize();

      await strategy.logout();

      response$.next(loginResponse);
      response$.complete();

      await expect(firstInitialization).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

      const secondInitialization =
        await strategy.initialize();

      expect(secondInitialization.status)
        .toBe('UNAUTHENTICATED');

      expect(
        oidcMock.checkAuth
      ).toHaveBeenCalledTimes(1);

  });

});

// ADD THIS
describe('Authentication cancellation', () => {

  // TEST 33
  it('should unsubscribe from checkAuth when logout starts',
    async () => {

      const teardown = jest.fn();

      oidcMock.checkAuth.mockReturnValue(
        new Observable(() => teardown)
      );

      const initialization = strategy.initialize();

      expect(teardown).not.toHaveBeenCalled();

      await strategy.logout();

      expect(teardown).toHaveBeenCalledTimes(1);

      await expect(initialization).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

  });

  // TEST 34
  it('should resolve cancelled initialization without waiting for timeout',
    async () => {

      jest.useFakeTimers();

      try {

        oidcMock.checkAuth.mockReturnValue(NEVER);

        const initialization = strategy.initialize();

        await strategy.logout();

        // No timer advancement required
        await expect(initialization).resolves.toEqual({
          status: 'UNAUTHENTICATED'
        });

      } finally {

        jest.useRealTimers();

      }

  });

  // TEST 35
  it('should cancel both token extraction subscriptions',
    async () => {

      const idTokenTeardown = jest.fn();
      const accessTokenTeardown = jest.fn();

      oidcMock.getPayloadFromIdToken.mockReturnValue(
        NEVER.pipe(
          finalize(idTokenTeardown)
        )
      );

      oidcMock.getPayloadFromAccessToken.mockReturnValue(
        NEVER.pipe(
          finalize(accessTokenTeardown)
        )
      );

      const initialization = strategy.initialize();

      // Allow checkAuth's resolved Promise to continue
      // into the token extraction stage.
      await Promise.resolve();

      expect(
        oidcMock.getPayloadFromIdToken
      ).toHaveBeenCalledTimes(1);

      expect(
        oidcMock.getPayloadFromAccessToken
      ).toHaveBeenCalledTimes(1);

      expect(idTokenTeardown).not.toHaveBeenCalled();
      expect(accessTokenTeardown).not.toHaveBeenCalled();

      await strategy.logout();

      expect(idTokenTeardown).toHaveBeenCalledTimes(1);
      expect(accessTokenTeardown).toHaveBeenCalledTimes(1);

      await expect(initialization).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

  });

  // TEST 36
  it('should cancel initialization for all concurrent callers',
    async () => {

      const teardown = jest.fn();

      oidcMock.checkAuth.mockReturnValue(
        NEVER.pipe(finalize(teardown))
      );

      const promises = Array.from(
        { length: 10 },
        () => strategy.initialize()
      );

      await strategy.logout();

      const results = await Promise.all(promises);

      expect(results).toEqual(
        Array.from(
          { length: 10 },
          () => ({
            status: 'UNAUTHENTICATED'
          })
        )
      );

      expect(teardown).toHaveBeenCalledTimes(1);

      expect(
        oidcMock.checkAuth
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 37
  it('should block automatic initialization after cancellation',
    async () => {

      oidcMock.checkAuth.mockReturnValueOnce(NEVER);

      const firstInitialization = strategy.initialize();

      await strategy.logout();

      await expect(firstInitialization).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

      const secondInitialization = strategy.initialize();

      expect(secondInitialization)
        .not.toBe(firstInitialization);

      const result = await secondInitialization;

      expect(result.status).toBe('UNAUTHENTICATED');

      expect(
        oidcMock.checkAuth
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 38
  it('should cancel initialization even when logout fails',
    async () => {

      const teardown = jest.fn();

      oidcMock.checkAuth.mockReturnValue(
        NEVER.pipe(finalize(teardown))
      );

      oidcMock.logoff.mockReturnValue(
        throwError(() => new Error('Logout failed'))
      );

      const initialization = strategy.initialize();

      await expect(
        strategy.logout()
      ).rejects.toThrow('Logout failed');

      expect(teardown).toHaveBeenCalledTimes(1);

      await expect(initialization).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

  });

});
// ADD THIS
describe('Authentication lifecycle coordination', () => {

  // TEST 39
  it('should return the same Promise for concurrent logout calls',
    async () => {

      const logout$ = new Subject<void>();

      oidcMock.logoff.mockReturnValue(logout$);

      const p1 = strategy.logout();
      const p2 = strategy.logout();
      const p3 = strategy.logout();

      expect(p1).toBe(p2);
      expect(p2).toBe(p3);

      // Allow deferred SDK execution
      await Promise.resolve();

      logout$.next(undefined);
      logout$.complete();

      await Promise.all([p1, p2, p3]);

  });

  // TEST 40
  it('should invoke SDK logout only once for concurrent callers',
    async () => {

      const logout$ = new Subject<void>();

      oidcMock.logoff.mockReturnValue(logout$);

      const promises = Array.from(
        { length: 10 },
        () => strategy.logout()
      );

      await Promise.resolve();

      expect(
        oidcMock.logoff
      ).toHaveBeenCalledTimes(1);

      logout$.next(undefined);
      logout$.complete();

      await Promise.all(promises);

      expect(
        oidcMock.logoff
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 41
  it('should block initialization while logout is pending',
    async () => {

      const logout$ = new Subject<void>();

      oidcMock.logoff.mockReturnValue(logout$);

      const logout = strategy.logout();

      await expect(strategy.initialize()).resolves.toEqual({
        status: 'LOGGING_OUT'
      });

      expect(
        oidcMock.checkAuth
      ).not.toHaveBeenCalled();

      logout$.next(undefined);
      logout$.complete();

      await logout;

  });

  // TEST 42
  it('should reject login while logout is pending',
    async () => {

      const logout$ = new Subject<void>();

      oidcMock.logoff.mockReturnValue(logout$);

      const logout = strategy.logout();

      await expect(
        strategy.login()
      ).rejects.toThrow('AUTH_LOGOUT_IN_PROGRESS');

      expect(
        oidcMock.authorize
      ).not.toHaveBeenCalled();

      logout$.next(undefined);
      logout$.complete();

      await logout;

  });

  // TEST 43
  it('should return null when retrieving a token during logout',
    async () => {

      const logout$ = new Subject<void>();

      oidcMock.logoff.mockReturnValue(logout$);

      const logout = strategy.logout();

      await expect(
        strategy.getAccessToken()
      ).resolves.toBeNull();

      expect(
        oidcMock.getAccessToken
      ).not.toHaveBeenCalled();

      logout$.next(undefined);
      logout$.complete();

      await logout;

  });

  // TEST 44
  it('should discard an access token retrieved after logout',
    async () => {

      // Establish authenticated session before token retrieval.
      const state = await strategy.initialize();
      expect(state.status).toBe('AUTHENTICATED');

      const token$ = new Subject<string>();

      oidcMock.getAccessToken.mockReturnValue(token$);

      const tokenPromise = strategy.getAccessToken();

      expect(oidcMock.getAccessToken).toHaveBeenCalledTimes(1);

      await strategy.logout();

      token$.next('stale-access-token');
      token$.complete();

      await expect(
        tokenPromise
      ).resolves.toBeNull();

  });

  // TEST 45
  it('should allow fresh operations after explicit login',
    async () => {

      await strategy.logout();

      await expect(strategy.initialize()).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

      await expect(
        strategy.getAccessToken()
      ).resolves.toBeNull();

      await strategy.login();

      expect(
        oidcMock.authorize
      ).toHaveBeenCalledTimes(1);

      const result = await strategy.initialize();

      expect(result.status).toBe('AUTHENTICATED');

      await expect(
        strategy.getAccessToken()
      ).resolves.toBe('mock-access-token');

  });

  // TEST 46
  it('should allow logout retry after a failed logout',
    async () => {

      oidcMock.logoff.mockReturnValueOnce(
        throwError(() => new Error('Logout failed'))
      );

      await expect(
        strategy.logout()
      ).rejects.toThrow('Logout failed');

      await expect(
        strategy.logout()
      ).resolves.toBeUndefined();

      expect(
        oidcMock.logoff
      ).toHaveBeenCalledTimes(2);

  });

});

// ADD THIS
describe('Fail-closed logout', () => {

  // TEST 47
  it('should clear local authentication after successful logout',
    async () => {

      await strategy.logout();

      expect(
        oidcMock.logoffLocal
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 48
  it('should clear local authentication when remote logout fails',
    async () => {

      oidcMock.logoff.mockReturnValue(
        throwError(() => new Error('Keycloak unavailable'))
      );

      await expect(
        strategy.logout()
      ).rejects.toThrow('Keycloak unavailable');

      expect(
        oidcMock.logoffLocal
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 49
  it('should clear local authentication when logout times out',
    async () => {

      jest.useFakeTimers();

      try {

        oidcMock.logoff.mockReturnValue(NEVER);

        const logout = strategy.logout();

        const assertion = expect(logout)
          .rejects.toBeInstanceOf(TimeoutError);

        await jest.advanceTimersByTimeAsync(
          AUTH_TIMEOUT.LOGOUT
        );

        await assertion;

        expect(
          oidcMock.logoffLocal
        ).toHaveBeenCalledTimes(1);

      } finally {

        jest.useRealTimers();

      }

  });

  // TEST 50
  it('should prevent automatic authentication after failed logout',
    async () => {

      oidcMock.logoff.mockReturnValue(
        throwError(() => new Error('Logout failed'))
      );

      await expect(
        strategy.logout()
      ).rejects.toThrow('Logout failed');

      await expect(
        strategy.initialize()
      ).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

      expect(
        oidcMock.checkAuth
      ).not.toHaveBeenCalled();

  });

  // TEST 51
  it('should prevent token retrieval after failed logout',
    async () => {

      oidcMock.logoff.mockReturnValue(
        throwError(() => new Error('Logout failed'))
      );

      await expect(
        strategy.logout()
      ).rejects.toThrow('Logout failed');

      await expect(
        strategy.getAccessToken()
      ).resolves.toBeNull();

      expect(
        oidcMock.getAccessToken
      ).not.toHaveBeenCalled();

  });

  // TEST 52
  it('should remain signed out even when local cleanup fails',
    async () => {

      oidcMock.logoffLocal.mockImplementation(() => {
        throw new Error('Local cleanup failed');
      });

      await expect(
        strategy.logout()
      ).rejects.toThrow('Local cleanup failed');

      await expect(
        strategy.initialize()
      ).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

      await expect(
        strategy.getAccessToken()
      ).resolves.toBeNull();

  });

  // TEST 53
  it('should remain signed out when explicit login fails',
    async () => {

      await strategy.logout();

      oidcMock.authorize.mockImplementation(() => {
        throw new Error('Login failed');
      });

      await expect(
        strategy.login()
      ).rejects.toThrow('Login failed');

      await expect(
        strategy.initialize()
      ).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

      await expect(
        strategy.getAccessToken()
      ).resolves.toBeNull();

  });

  // TEST 54
  it('should allow authentication after a successful explicit login attempt',
    async () => {

      await strategy.logout();

      await strategy.login();

      expect(
        oidcMock.authorize
      ).toHaveBeenCalledTimes(1);

      const result = await strategy.initialize();

      expect(result.status).toBe('AUTHENTICATED');

      await expect(
        strategy.getAccessToken()
      ).resolves.toBe('mock-access-token');

  });

});

// ADD THIS
describe('Structured logout error handling', () => {

  // TEST 55
  it('should preserve both remote and local logout errors',
    async () => {

      const remoteError = new Error('Keycloak unavailable');
      const localError = new Error('Storage cleanup failed');

      oidcMock.logoff.mockReturnValue(
        throwError(() => remoteError)
      );

      oidcMock.logoffLocal.mockImplementation(() => {
        throw localError;
      });

      await expect(strategy.logout()).rejects.toMatchObject({
        name: 'AuthLogoutError',
        code: 'AUTH_LOGOUT_FAILED',
        remoteError,
        localError,
        errors: [remoteError, localError]
      });

  });

  // TEST 56
  it('should preserve the original remote error instance',
    async () => {

      const remoteError = new Error('Remote logout failed');

      oidcMock.logoff.mockReturnValue(
        throwError(() => remoteError)
      );

      await expect(
        strategy.logout()
      ).rejects.toBe(remoteError);

      expect(
        oidcMock.logoffLocal
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 57
  it('should preserve the original local error instance',
    async () => {

      const localError = new Error('Local cleanup failed');

      oidcMock.logoffLocal.mockImplementation(() => {
        throw localError;
      });

      await expect(
        strategy.logout()
      ).rejects.toBe(localError);

  });

  // TEST 58
  it('should preserve timeout and local cleanup errors',
    async () => {

      jest.useFakeTimers();

      try {

        const localError = new Error('Local cleanup failed');

        oidcMock.logoff.mockReturnValue(NEVER);

        oidcMock.logoffLocal.mockImplementation(() => {
          throw localError;
        });

        const logout = strategy.logout();

        const assertion = expect(logout)
          .rejects.toMatchObject({
            name: 'AuthLogoutError',
            code: 'AUTH_LOGOUT_FAILED',
            remoteError: expect.any(TimeoutError),
            localError
          });

        await jest.advanceTimersByTimeAsync(
          AUTH_TIMEOUT.LOGOUT
        );

        await assertion;

      } finally {

        jest.useRealTimers();

      }

  });

  // TEST 59
  it('should preserve falsy thrown values',
    async () => {

      const localError = new Error('Local cleanup failed');

      oidcMock.logoff.mockReturnValue(
        throwError(() => undefined)
      );

      oidcMock.logoffLocal.mockImplementation(() => {
        throw localError;
      });

      await expect(strategy.logout()).rejects.toMatchObject({
        name: 'AuthLogoutError',
        remoteError: undefined,
        localError,
        errors: [undefined, localError]
      });

  });

  // TEST 60
  it('should remain signed out when both logout operations fail',
    async () => {

      oidcMock.logoff.mockReturnValue(
        throwError(() => new Error('Remote failure'))
      );

      oidcMock.logoffLocal.mockImplementation(() => {
        throw new Error('Local failure');
      });

      await expect(
        strategy.logout()
      ).rejects.toBeInstanceOf(AuthLogoutError);

      await expect(
        strategy.initialize()
      ).resolves.toEqual({
        status: 'UNAUTHENTICATED'
      });

      await expect(
        strategy.getAccessToken()
      ).resolves.toBeNull();

      expect(
        oidcMock.getAccessToken
      ).not.toHaveBeenCalled();

      expect(
        oidcMock.checkAuth
      ).not.toHaveBeenCalled();

  });

});

// ADD THIS
describe('Coordinated resource cleanup', () => {

  it('should unsubscribe access token extraction when ID token extraction fails',
    async () => {

      const idClaims$ = new Subject<unknown>();
      const accessTeardown = jest.fn();

      oidcMock.getPayloadFromIdToken
        .mockReturnValue(idClaims$);

      oidcMock.getPayloadFromAccessToken
        .mockReturnValue(
          NEVER.pipe(finalize(accessTeardown))
        );

      const initialization = strategy.initialize();

      await Promise.resolve();

      expect(accessTeardown).not.toHaveBeenCalled();

      expect(
        oidcMock.getPayloadFromAccessToken
      ).toHaveBeenCalledTimes(1);

      idClaims$.error(
        new Error('ID token extraction failed')
      );

      await expect(initialization).resolves.toEqual({
        status: 'ERROR',
        errorCode: 'AUTH_INITIALIZATION_FAILED'
      });

      expect(accessTeardown).toHaveBeenCalledTimes(1);

  });
    // ADD THIS
    it('should unsubscribe ID token extraction when access token extraction fails',
      async () => {

        const accessClaims$ = new Subject<unknown>();
        const idTeardown = jest.fn();

        oidcMock.getPayloadFromIdToken
          .mockReturnValue(
            NEVER.pipe(finalize(idTeardown))
          );

        oidcMock.getPayloadFromAccessToken
          .mockReturnValue(accessClaims$);

        const initialization = strategy.initialize();

        await Promise.resolve();

        expect(idTeardown).not.toHaveBeenCalled();

        accessClaims$.error(
          new Error('Access token extraction failed')
        );

        await expect(initialization).resolves.toEqual({
          status: 'ERROR',
          errorCode: 'AUTH_INITIALIZATION_FAILED'
        });

        expect(idTeardown).toHaveBeenCalledTimes(1);

    });
      // ADD THIS
  it('should clean up pending claims subscriptions on timeout',
    async () => {

      jest.useFakeTimers();

      try {

        const idTeardown = jest.fn();
        const accessTeardown = jest.fn();

        oidcMock.getPayloadFromIdToken
          .mockReturnValue(
            NEVER.pipe(finalize(idTeardown))
          );

        oidcMock.getPayloadFromAccessToken
          .mockReturnValue(
            NEVER.pipe(finalize(accessTeardown))
          );

        const initialization = strategy.initialize();

        await Promise.resolve();

        expect(idTeardown).not.toHaveBeenCalled();
        expect(accessTeardown).not.toHaveBeenCalled();

        await jest.advanceTimersByTimeAsync(
          AUTH_TIMEOUT.TOKEN_EXTRACTION
        );

        await expect(initialization).resolves.toEqual({
          status: 'ERROR',
          errorCode: 'AUTH_INITIALIZATION_TIMEOUT'
        });

        expect(idTeardown).toHaveBeenCalledTimes(1);
        expect(accessTeardown).toHaveBeenCalledTimes(1);

      } finally {

        jest.useRealTimers();

      }

  });
    // ADD THIS
    it('should not invoke claims extraction after initialization is cancelled',
      async () => {

        const checkAuth$ = new Subject<typeof loginResponse>();

        oidcMock.checkAuth.mockReturnValue(checkAuth$);

        const initialization = strategy.initialize();

        // Resolve the firstValueFrom promise
        checkAuth$.next(loginResponse);

        // Logout before the initialization continuation runs
        const logout = strategy.logout();

        await logout;

        await expect(initialization).resolves.toEqual({
          status: 'UNAUTHENTICATED'
        });

        expect(
          oidcMock.getPayloadFromIdToken
        ).not.toHaveBeenCalled();

        expect(
          oidcMock.getPayloadFromAccessToken
        ).not.toHaveBeenCalled();

    });
  // ADD THIS
  it('should fail safely when claims extraction completes without emitting',
    async () => {

      oidcMock.getPayloadFromIdToken
        .mockReturnValue(EMPTY);

      await expect(
        strategy.initialize()
      ).resolves.toEqual({
        status: 'ERROR',
        errorCode: 'AUTH_INITIALIZATION_FAILED'
      });

  });

  it('should complete initialization when claims emit but never complete', async () => {
    const idClaims$ = new Subject<unknown>();
    const accessClaims$ = new Subject<unknown>();
    const idTeardown = jest.fn();
    const accessTeardown = jest.fn();

    oidcMock.getPayloadFromIdToken.mockReturnValue(
      idClaims$.pipe(finalize(idTeardown))
    );
    oidcMock.getPayloadFromAccessToken.mockReturnValue(
      accessClaims$.pipe(finalize(accessTeardown))
    );

    const initialization = strategy.initialize();
    try {
      await Promise.resolve();
      expect(idClaims$.observed).toBe(true);
      expect(accessClaims$.observed).toBe(true);
      idClaims$.next(idClaims);
      accessClaims$.next(accessClaims);
      expect(idTeardown).toHaveBeenCalledTimes(1);
      expect(accessTeardown).toHaveBeenCalledTimes(1);
      expect(idClaims$.observed).toBe(false);
      expect(accessClaims$.observed).toBe(false);
      await expect(initialization).resolves.toMatchObject({
        status: 'AUTHENTICATED'
      });
    } finally {
      // Cleanup even when an assertion fails; never complete the sources
      // before verifying the production operators have unsubscribed.
      await strategy.logout();
      await initialization;
    }
  });

});


  // ADD THIS
  describe('Authentication gating', () => {

    // TEST 67
    it('should block token retrieval before initialization',
      async () => {

        await expect(
          strategy.getAccessToken()
        ).resolves.toBeNull();

        expect(
          oidcMock.getAccessToken
        ).not.toHaveBeenCalled();

    });

    // TEST 68
    it('should block token retrieval after login initiation',
      async () => {

        await strategy.login();

        expect(
          oidcMock.authorize
        ).toHaveBeenCalledTimes(1);

        await expect(
          strategy.getAccessToken()
        ).resolves.toBeNull();

        expect(
          oidcMock.getAccessToken
        ).not.toHaveBeenCalled();

    });

    // TEST 69
    it('should block token retrieval during initialization',
      async () => {

        const response$ =
          new Subject<typeof loginResponse>();

        oidcMock.checkAuth.mockReturnValue(response$);

        const initialization = strategy.initialize();

        try {

          expect(response$.observed).toBe(true);

          await expect(
            strategy.getAccessToken()
          ).resolves.toBeNull();

          expect(
            oidcMock.getAccessToken
          ).not.toHaveBeenCalled();

        } finally {

          response$.next(loginResponse);
          response$.complete();

          await initialization;

        }

        expect(
          (await initialization).status
        ).toBe('AUTHENTICATED');

    });

    // TEST 70
    it('should unlock token retrieval after successful initialization',
      async () => {

        const result = await strategy.initialize();

        expect(result.status).toBe('AUTHENTICATED');

        await expect(
          strategy.getAccessToken()
        ).resolves.toBe('mock-access-token');

        expect(
          oidcMock.getAccessToken
        ).toHaveBeenCalledTimes(1);

    });

    // TEST 71
it('should block token retrieval after unauthenticated initialization',
  async () => {

    oidcMock.checkAuth.mockReturnValue(
      of({
        ...loginResponse,
        isAuthenticated: false
      })
    );

    await expect(
      strategy.initialize()
    ).resolves.toEqual({
      status: 'UNAUTHENTICATED'
    });

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

    expect(
      oidcMock.getAccessToken
    ).not.toHaveBeenCalled();

});

// TEST 72
it('should block token retrieval when token claims are invalid',
  async () => {

    oidcMock.getPayloadFromIdToken.mockReturnValue(
      of({
        ...idClaims,
        sub: 123
      })
    );

    await expect(
      strategy.initialize()
    ).resolves.toEqual({
      status: 'ERROR',
      errorCode: 'INVALID_TOKEN_CLAIMS'
    });

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

    expect(
      oidcMock.getAccessToken
    ).not.toHaveBeenCalled();

});

// TEST 73
it('should block token retrieval after logout and login until initialization succeeds',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    await strategy.logout();

    await strategy.login();

    expect(
      oidcMock.authorize
    ).toHaveBeenCalledTimes(1);

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

    expect(
      oidcMock.getAccessToken
    ).not.toHaveBeenCalled();

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

});

// TEST 74
it('should block token retrieval after failed reinitialization',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    oidcMock.getAccessToken.mockClear();

    oidcMock.checkAuth.mockReturnValue(
      throwError(
        () => new Error('Keycloak unavailable')
      )
    );

    await expect(
      strategy.initialize()
    ).resolves.toEqual({
      status: 'ERROR',
      errorCode: 'AUTH_INITIALIZATION_FAILED'
    });

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

    expect(
      oidcMock.getAccessToken
    ).not.toHaveBeenCalled();

});

  });

  describe('Session generation hardening', () => {

    // TEST 75
it('should discard a pending token response after a new login',
  async () => {

    // Arrange: Establish the original session
    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const pendingToken$ = new Subject<string>();

    oidcMock.getAccessToken.mockReturnValueOnce(
      pendingToken$.asObservable()
    );

    // Start token retrieval under the original generation
    const pendingToken = strategy.getAccessToken();

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Act: Start a new login
    await strategy.login();

    // Establish a new authenticated context
    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    // Complete the obsolete token operation
    pendingToken$.next('stale-access-token');
    pendingToken$.complete();

    // Assert: Previous token must not escape
    await expect(
      pendingToken
    ).resolves.toBeNull();

    // Current session must remain usable
    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});
// TEST 76
it('should discard a pending token response after reinitialization',
  async () => {

    // Arrange: Establish the original session
    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const pendingToken$ = new Subject<string>();

    oidcMock.getAccessToken.mockReturnValueOnce(
      pendingToken$.asObservable()
    );

    // Capture the original authentication generation
    const pendingToken = strategy.getAccessToken();

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Act: Reinitialize without login or logout
    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    // Complete the previous token operation
    pendingToken$.next('stale-access-token');
    pendingToken$.complete();

    // Assert: Previous generation is invalid
    await expect(
      pendingToken
    ).resolves.toBeNull();

    // Verify the current generation remains functional
    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});

// TEST 77
it('should discard a pending token failure after a new login',
  async () => {

    // Arrange: Establish the original session
    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const pendingToken$ = new Subject<string>();

    oidcMock.getAccessToken.mockReturnValueOnce(
      pendingToken$.asObservable()
    );

    // Start token retrieval
    const pendingToken = strategy.getAccessToken();

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Establish a new authentication context
    await strategy.login();

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    // Fail the obsolete token operation
    pendingToken$.error(
      new Error('Previous session token retrieval failed')
    );

    // Obsolete failure must not propagate
    await expect(
      pendingToken
    ).resolves.toBeNull();

    // Current session must remain usable
    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});

// TEST 78
it('should discard a pending token failure after reinitialization',
  async () => {

    // Arrange: Establish the original session
    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const pendingToken$ = new Subject<string>();

    oidcMock.getAccessToken.mockReturnValueOnce(
      pendingToken$.asObservable()
    );

    // Start token retrieval
    const pendingToken = strategy.getAccessToken();

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Reinitialize without login or logout
    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    // Fail the obsolete token operation
    pendingToken$.error(
      new Error('Obsolete token retrieval failed')
    );

    // Obsolete failure must not propagate
    await expect(
      pendingToken
    ).resolves.toBeNull();

    // Current generation remains functional
    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});
// TEST 79
it('should discard a pending token response during logout',
  async () => {

    // Arrange: Establish authenticated session
    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const pendingToken$ = new Subject<string>();
    const pendingLogout$ = new Subject<null>();

    oidcMock.getAccessToken.mockReturnValueOnce(
      pendingToken$.asObservable()
    );

    oidcMock.logoff.mockReturnValueOnce(
      pendingLogout$.asObservable()
    );

    // Start token retrieval
    const pendingToken = strategy.getAccessToken();

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Start logout without waiting for completion
    const pendingLogout = strategy.logout();

    // Allow deferred logout execution to start
    await Promise.resolve();

    expect(
      oidcMock.logoff
    ).toHaveBeenCalledTimes(1);

    // Complete obsolete token retrieval
    pendingToken$.next('stale-access-token');
    pendingToken$.complete();

    // Token must be rejected during logout
    await expect(
      pendingToken
    ).resolves.toBeNull();

    // New token requests must also be blocked
    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Complete remote logout
    pendingLogout$.next(null);
    pendingLogout$.complete();

    await pendingLogout;

    // Token access remains blocked
    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

});

// TEST 80
it('should discard a pending token failure during logout',
  async () => {

    // Arrange: Establish authenticated session
    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const pendingToken$ = new Subject<string>();
    const pendingLogout$ = new Subject<null>();

    oidcMock.getAccessToken.mockReturnValueOnce(
      pendingToken$.asObservable()
    );

    oidcMock.logoff.mockReturnValueOnce(
      pendingLogout$.asObservable()
    );

    // Start token retrieval
    const pendingToken = strategy.getAccessToken();

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Start logout
    const pendingLogout = strategy.logout();

    await Promise.resolve();

    expect(
      oidcMock.logoff
    ).toHaveBeenCalledTimes(1);

    // Fail obsolete token retrieval
    pendingToken$.error(
      new Error('Obsolete token retrieval failed')
    );

    // Stale failure must not propagate
    await expect(
      pendingToken
    ).resolves.toBeNull();

    // New token requests remain blocked
    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Complete remote logout
    pendingLogout$.next(null);
    pendingLogout$.complete();

    await pendingLogout;

    // Token access remains blocked after logout
    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

});

// TEST 81
it('should preserve the original error from a current token operation',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const pendingToken$ = new Subject<string>();

    const originalError = new Error(
      'Current token retrieval failed'
    );

    oidcMock.getAccessToken.mockReturnValueOnce(
      pendingToken$.asObservable()
    );

    const pendingToken = strategy.getAccessToken();

    // Register rejection assertion before emitting error
    const assertion = expect(
      pendingToken
    ).rejects.toBe(originalError);

    pendingToken$.error(originalError);

    await assertion;

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Current session remains usable
    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});

// TEST 82
it('should discard a token when logout occurs before the promise continuation',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const pendingToken$ = new Subject<string>();

    oidcMock.getAccessToken.mockReturnValueOnce(
      pendingToken$.asObservable()
    );

    // Start token retrieval
    const pendingToken = strategy.getAccessToken();

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(1);

    // Resolve the SDK Promise
    pendingToken$.next('stale-access-token');

    // IMPORTANT:
    // Do not await anything between emission and logout

    const pendingLogout = strategy.logout();

    // The token continuation must reject the obsolete result
    await expect(
      pendingToken
    ).resolves.toBeNull();

    await pendingLogout;

    pendingToken$.complete();

    // Local token access remains blocked
    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

});
// TEST 83
it('should immediately release pending token subscriptions on logout',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const teardown = jest.fn();

    oidcMock.getAccessToken.mockReturnValueOnce(
      NEVER.pipe(finalize(teardown))
    );

    const pendingToken = strategy.getAccessToken();

    expect(teardown).not.toHaveBeenCalled();

    const logout = strategy.logout();

    // Verify synchronous subscription cleanup
    expect(teardown).toHaveBeenCalledTimes(1);

    await expect(
      pendingToken
    ).resolves.toBeNull();

    await logout;

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

});
// TEST 84
it('should immediately release pending token subscriptions on login',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const teardown = jest.fn();

    oidcMock.getAccessToken.mockReturnValueOnce(
      NEVER.pipe(finalize(teardown))
    );

    const pendingToken = strategy.getAccessToken();

    expect(teardown).not.toHaveBeenCalled();

    const login = strategy.login();

    expect(teardown).toHaveBeenCalledTimes(1);

    await login;

    await expect(
      pendingToken
    ).resolves.toBeNull();

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

});

// TEST 85
it('should immediately release pending token subscriptions on reinitialization',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const teardown = jest.fn();

    oidcMock.getAccessToken.mockReturnValueOnce(
      NEVER.pipe(finalize(teardown))
    );

    const pendingToken = strategy.getAccessToken();

    expect(teardown).not.toHaveBeenCalled();

    const initialization = strategy.initialize();

    expect(teardown).toHaveBeenCalledTimes(1);

    await expect(
      initialization
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    await expect(
      pendingToken
    ).resolves.toBeNull();

    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});

// TEST 86
it('should cancel all concurrent token operations on logout',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const teardown = jest.fn();

    const requestCount = 10;

    oidcMock.getAccessToken.mockReturnValue(
      NEVER.pipe(finalize(teardown))
    );

    const pendingTokens = Array.from(
      { length: requestCount },
      () => strategy.getAccessToken()
    );

    expect(
      oidcMock.getAccessToken
    ).toHaveBeenCalledTimes(requestCount);

    expect(teardown).not.toHaveBeenCalled();

    const logout = strategy.logout();

    expect(teardown).toHaveBeenCalledTimes(
      requestCount
    );

    await expect(
      Promise.all(pendingTokens)
    ).resolves.toEqual(
      Array(requestCount).fill(null)
    );

    await logout;

    expect(teardown).toHaveBeenCalledTimes(
      requestCount
    );

});

// TEST 87
it('should not cancel fresh token operations using a new session scope',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const oldTeardown = jest.fn();
    const newTeardown = jest.fn();

    oidcMock.getAccessToken.mockReturnValueOnce(
      NEVER.pipe(finalize(oldTeardown))
    );

    const oldToken = strategy.getAccessToken();

    await strategy.logout();

    await expect(oldToken).resolves.toBeNull();

    expect(oldTeardown).toHaveBeenCalledTimes(1);

    await strategy.login();

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const freshToken$ = new Subject<string>();

    oidcMock.getAccessToken.mockReturnValueOnce(
      freshToken$.pipe(finalize(newTeardown))
    );

    const freshToken = strategy.getAccessToken();

    // New subscription must remain active
    expect(newTeardown).not.toHaveBeenCalled();

    freshToken$.next('fresh-access-token');
    freshToken$.complete();

    await expect(
      freshToken
    ).resolves.toBe('fresh-access-token');

    expect(newTeardown).toHaveBeenCalledTimes(1);

    expect(oldTeardown).toHaveBeenCalledTimes(1);

});

// TEST 88
it('should propagate EmptyError for a current token operation',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    oidcMock.getAccessToken.mockReturnValueOnce(
      EMPTY
    );

    await expect(
      strategy.getAccessToken()
    ).rejects.toBeInstanceOf(EmptyError);

    // The current session remains usable
    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});
// TEST 89
it('should preserve single-flight logout during synchronous token teardown',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    let nestedLogout: Promise<void> | undefined;

    const teardown = jest.fn(() => {
      nestedLogout = strategy.logout();
    });

    oidcMock.getAccessToken.mockReturnValueOnce(
      NEVER.pipe(finalize(teardown))
    );

    const pendingToken = strategy.getAccessToken();

    expect(teardown).not.toHaveBeenCalled();

    const outerLogout = strategy.logout();

    expect(teardown).toHaveBeenCalledTimes(1);

    expect(nestedLogout).toBeDefined();

    await Promise.all([
      outerLogout,
      nestedLogout
    ]);

    await expect(pendingToken).resolves.toBeNull();

    expect(nestedLogout).toBe(outerLogout);

    expect(oidcMock.logoff).toHaveBeenCalledTimes(1);

});

// TEST 90
it('should preserve single-flight initialization during synchronous token teardown',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const initialCheckAuthCalls =
      oidcMock.checkAuth.mock.calls.length;

    let nestedInitialization:
      ReturnType<typeof strategy.initialize> | undefined;

    const teardown = jest.fn(() => {
      nestedInitialization = strategy.initialize();
    });

    oidcMock.getAccessToken.mockReturnValueOnce(
      NEVER.pipe(finalize(teardown))
    );

    const pendingToken = strategy.getAccessToken();

    expect(teardown).not.toHaveBeenCalled();

    const outerInitialization = strategy.initialize();

    expect(teardown).toHaveBeenCalledTimes(1);

    expect(nestedInitialization).toBeDefined();

    await Promise.all([
      outerInitialization,
      nestedInitialization
    ]);

    await expect(pendingToken).resolves.toBeNull();

    expect(nestedInitialization).toBe(
      outerInitialization
    );

    expect(
      oidcMock.checkAuth
    ).toHaveBeenCalledTimes(
      initialCheckAuthCalls + 1
    );

    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});


// TEST 91
it('should preserve single-flight initialization during synchronous SDK reentry',
  async () => {

    let nestedInitialization:
      ReturnType<typeof strategy.initialize> | undefined;

    const originalCheckAuth =
      oidcMock.checkAuth.getMockImplementation();

    if (!originalCheckAuth) {
      throw new Error(
        'Missing default checkAuth mock implementation'
      );
    }

    oidcMock.checkAuth.mockImplementationOnce(() => {

      nestedInitialization = strategy.initialize();

      return originalCheckAuth();

    });

    const outerInitialization = strategy.initialize();

    const results = await Promise.all([
      outerInitialization,
      nestedInitialization
    ]);

    expect(nestedInitialization).toBeDefined();

    expect(nestedInitialization).toBe(
      outerInitialization
    );

    expect(
      oidcMock.checkAuth
    ).toHaveBeenCalledTimes(1);

    expect(results[0]).toMatchObject({
      status: 'AUTHENTICATED'
    });

    expect(results[1]).toMatchObject({
      status: 'AUTHENTICATED'
    });

    // TEST 92


});
it('should prevent initialization from invoking the SDK when logout occurs during token teardown',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const initialCheckAuthCalls =
      oidcMock.checkAuth.mock.calls.length;

    let nestedLogout: Promise<void> | undefined;

    const teardown = jest.fn(() => {
      nestedLogout = strategy.logout();
    });

    oidcMock.getAccessToken.mockReturnValueOnce(
      NEVER.pipe(finalize(teardown))
    );

    const pendingToken = strategy.getAccessToken();

    expect(teardown).not.toHaveBeenCalled();

    const pendingInitialization =
      strategy.initialize();

    expect(teardown).toHaveBeenCalledTimes(1);

    expect(nestedLogout).toBeDefined();

    await expect(
      pendingInitialization
    ).resolves.toMatchObject({
      status: 'UNAUTHENTICATED'
    });

    await nestedLogout;

    await expect(
      pendingToken
    ).resolves.toBeNull();

    expect(
      oidcMock.checkAuth
    ).toHaveBeenCalledTimes(
      initialCheckAuthCalls
    );

    expect(
      oidcMock.logoff
    ).toHaveBeenCalledTimes(1);

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

});

// TEST 93
it('should prevent authorization when logout occurs during login token teardown',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    let nestedLogout: Promise<void> | undefined;

    const teardown = jest.fn(() => {
      nestedLogout = strategy.logout();
    });

    oidcMock.getAccessToken.mockReturnValueOnce(
      NEVER.pipe(finalize(teardown))
    );

    const pendingToken = strategy.getAccessToken();

    expect(teardown).not.toHaveBeenCalled();

    await strategy.login();

    expect(teardown).toHaveBeenCalledTimes(1);

    expect(nestedLogout).toBeDefined();

    await nestedLogout;

    await expect(pendingToken).resolves.toBeNull();

    expect(
      oidcMock.authorize
    ).not.toHaveBeenCalled();

    expect(
      oidcMock.logoff
    ).toHaveBeenCalledTimes(1);

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

});

// TEST 94
it('should not restore login intent when logout occurs during SDK authorization',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const initialCheckAuthCalls =
      oidcMock.checkAuth.mock.calls.length;

    let nestedLogout: Promise<void> | undefined;

    oidcMock.authorize.mockImplementationOnce(() => {
      nestedLogout = strategy.logout();
    });

    await strategy.login();

    expect(nestedLogout).toBeDefined();

    await nestedLogout;

    expect(
      oidcMock.authorize
    ).toHaveBeenCalledTimes(1);

    expect(
      oidcMock.logoff
    ).toHaveBeenCalledTimes(1);

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'UNAUTHENTICATED'
    });

    expect(
      oidcMock.checkAuth
    ).toHaveBeenCalledTimes(
      initialCheckAuthCalls
    );

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

});

// TEST 95
it('should prevent duplicate authorization during synchronous login reentry',
  async () => {

    let nestedLogin: Promise<void> | undefined;

    oidcMock.authorize.mockImplementationOnce(() => {
      nestedLogin = strategy.login();
    });

    const outerLogin = strategy.login();

    expect(nestedLogin).toBeDefined();

    await Promise.all([
      outerLogin,
      nestedLogin
    ]);

    expect(
      oidcMock.authorize
    ).toHaveBeenCalledTimes(1);

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});
  // TEST 96
it('should release login ownership when SDK authorization throws',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    const originalError = new Error(
      'SDK authorization failed'
    );

    oidcMock.authorize.mockImplementationOnce(() => {
      throw originalError;
    });

    // Preserve the original error contract
    await expect(
      strategy.login()
    ).rejects.toBe(originalError);

    expect(
      oidcMock.authorize
    ).toHaveBeenCalledTimes(1);

    // Failed login must not expose tokens
    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

    // Retry must not be blocked by stale ownership
    await expect(
      strategy.login()
    ).resolves.toBeUndefined();

    expect(
      oidcMock.authorize
    ).toHaveBeenCalledTimes(2);

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});
// TEST 97
it('should release login ownership when logout supersedes login',
  async () => {

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    let nestedLogout: Promise<void> | undefined;

    const teardown = jest.fn(() => {
      nestedLogout = strategy.logout();
    });

    oidcMock.getAccessToken.mockReturnValueOnce(
      NEVER.pipe(finalize(teardown))
    );

    const pendingToken = strategy.getAccessToken();

    // First login is superseded by logout
    await strategy.login();

    expect(teardown).toHaveBeenCalledTimes(1);

    expect(nestedLogout).toBeDefined();

    await nestedLogout;

    await expect(
      pendingToken
    ).resolves.toBeNull();

    expect(
      oidcMock.authorize
    ).not.toHaveBeenCalled();

    await expect(
      strategy.getAccessToken()
    ).resolves.toBeNull();

    // Second login is a legitimate new operation
    await expect(
      strategy.login()
    ).resolves.toBeUndefined();

    expect(
      oidcMock.authorize
    ).toHaveBeenCalledTimes(1);

    await expect(
      strategy.initialize()
    ).resolves.toMatchObject({
      status: 'AUTHENTICATED'
    });

    await expect(
      strategy.getAccessToken()
    ).resolves.toBe('mock-access-token');

});
  });



}); // END: OidcAuthStrategy