
import { TestBed } from '@angular/core/testing';
import { EMPTY } from 'rxjs';
import { AuthFacade } from './auth.facade';
import { AuthStore } from '../store/auth.store';
import { AUTH_STRATEGY } from '../providers/auth.tokens';

import type { AuthStrategy } from '../contracts/auth-strategy';
import type { AuthState } from '../contracts/auth-state';
import type { AuthUser } from '../contracts/auth-user';

describe('AuthFacade', () => {
  let facade: AuthFacade;
  let store: AuthStore;
  let strategy: jest.Mocked<AuthStrategy>;

  const mockUser: AuthUser = {
    id: 'user-123',
    issuer: 'https://identity.commerceops.com',
    username: 'commerce-viewer',
    displayName: 'Commerce Viewer',
    email: 'viewer@commerceops.com',
    provider: 'OIDC',
    roles: ['VIEWER'],
    permissions: ['products:read'],
  };

  const authenticatedState: AuthState = {
    status: 'AUTHENTICATED',
    user: mockUser,
  };

  beforeEach(() => {
    strategy = {
      provider: 'OIDC',
      lifecycleEvents$: EMPTY,
      initialize: jest.fn().mockResolvedValue({
        status: 'UNAUTHENTICATED',
      }),
      login: jest.fn().mockResolvedValue(undefined),
      hasValidatedCallback: jest.fn().mockReturnValue(false),
      logout: jest.fn().mockResolvedValue(undefined),
      getAccessToken: jest.fn().mockResolvedValue(
        'mock-access-token',
      ),
      refreshAccessToken: jest.fn()
    .mockResolvedValue('mock-refreshed-access-token'),
    };

    TestBed.configureTestingModule({
      providers: [
        AuthFacade,
        AuthStore,
        {
          provide: AUTH_STRATEGY,
          useValue: strategy,
        },
      ],
    });

    facade = TestBed.inject(AuthFacade);
    store = TestBed.inject(AuthStore);
  });

  // ==========================================
  // Dependency injection and selectors
  // ==========================================

  it('1. should create AuthFacade', () => {
    expect(facade).toBeTruthy();
  });

  it('2. should expose the authentication provider', () => {
    expect(facade.provider).toBe('OIDC');
  });

  it('3. should expose the initial authentication state', () => {
    expect(facade.state()).toEqual({
      status: 'INITIALIZING',
    });

    expect(facade.isInitializing()).toBe(true);
    expect(facade.isAuthenticated()).toBe(false);
    expect(facade.isLoading()).toBe(true);
    expect(facade.currentUser()).toBeNull();
  });

  it('4. should expose the original store signal references', () => {
    expect(facade.state).toBe(store.state);
    expect(facade.status).toBe(store.status);
    expect(facade.isAuthenticated).toBe(
      store.isAuthenticated,
    );
    expect(facade.currentUser).toBe(store.currentUser);
    expect(facade.roles).toBe(store.roles);
    expect(facade.permissions).toBe(store.permissions);
  });

  it('5. should initialize an unauthenticated session', async () => {
    const result = await facade.initialize();

    expect(strategy.initialize).toHaveBeenCalledTimes(1);

    expect(result).toEqual({
      status: 'UNAUTHENTICATED',
    });

    expect(facade.status()).toBe('UNAUTHENTICATED');
    expect(facade.isLoading()).toBe(false);
    expect(facade.currentUser()).toBeNull();
  });

  it('rejects obsolete callback evidence even after authentication is restored', async () => {
    const state = 'a'.repeat(64);
    strategy.initialize.mockResolvedValue(authenticatedState);
    strategy.hasValidatedCallback?.mockReturnValue(true);

    await facade.initialize();
    const generation = facade.sessionGeneration;
    expect(facade.hasValidatedCallback(state, generation)).toBe(true);

    await facade.initialize();
    expect(facade.isAuthenticated()).toBe(true);
    expect(facade.hasValidatedCallback(state, generation)).toBe(false);
    expect(strategy.hasValidatedCallback).toHaveBeenCalledTimes(1);
  });

  it('invalidates accepted callback evidence when the facade expires the session', async () => {
    const state = 'a'.repeat(64);
    strategy.initialize.mockResolvedValue(authenticatedState);
    strategy.hasValidatedCallback?.mockReturnValue(true);

    await facade.initialize();
    const generation = facade.sessionGeneration;
    expect(facade.hasValidatedCallback(state, generation)).toBe(true);

    expect(facade.expireSession(generation)).toBe(true);
    expect(facade.hasValidatedCallback(state, generation)).toBe(false);
    expect(facade.hasValidatedCallback(state, facade.sessionGeneration)).toBe(false);
    expect(strategy.hasValidatedCallback).toHaveBeenCalledTimes(1);
  });

  it('6. should initialize an authenticated session', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    const result = await facade.initialize();

    expect(result).toEqual(authenticatedState);
    expect(facade.isAuthenticated()).toBe(true);
    expect(facade.currentUser()).toEqual(mockUser);
    expect(facade.roles()).toEqual(['VIEWER']);
    expect(facade.permissions()).toEqual([
      'products:read',
    ]);
  });

  it('7. should preserve a controlled initialization error', async () => {
    strategy.initialize.mockResolvedValueOnce({
      status: 'ERROR',
      errorCode: 'AUTH_INITIALIZATION_TIMEOUT',
    });

    const result = await facade.initialize();

    expect(result).toEqual({
      status: 'ERROR',
      errorCode: 'AUTH_INITIALIZATION_TIMEOUT',
    });

    expect(facade.hasError()).toBe(true);
    expect(facade.errorCode()).toBe(
      'AUTH_INITIALIZATION_TIMEOUT',
    );
    expect(facade.isAuthenticated()).toBe(false);
  });

  it('8. should handle rejected initialization', async () => {
    strategy.initialize.mockRejectedValueOnce(
      new Error('Provider unavailable'),
    );

    const result = await facade.initialize();

    expect(result).toEqual({
      status: 'ERROR',
      errorCode: 'AUTH_INITIALIZATION_FAILED',
    });

    expect(facade.hasError()).toBe(true);
    expect(facade.currentUser()).toBeNull();
  });

  it('9. should reject unexpected initialization states', async () => {
    strategy.initialize.mockResolvedValueOnce({
      status: 'AUTHENTICATING',
    });

    const result = await facade.initialize();

    expect(result).toEqual({
      status: 'ERROR',
      errorCode: 'AUTH_UNEXPECTED_INITIALIZATION_STATE',
    });
  });

  it('10. should share concurrent initialization promises', async () => {
    const first = facade.initialize();
    const second = facade.initialize();
    const third = facade.initialize();

    expect(first).toBe(second);
    expect(second).toBe(third);

    await Promise.all([first, second, third]);

    expect(strategy.initialize).toHaveBeenCalledTimes(1);
  });

  it('11. should allow initialization retry after failure', async () => {
    strategy.initialize
      .mockRejectedValueOnce(
        new Error('Temporary provider failure'),
      )
      .mockResolvedValueOnce(authenticatedState);

    await facade.initialize();

    expect(facade.hasError()).toBe(true);

    await facade.initialize();

    expect(strategy.initialize).toHaveBeenCalledTimes(2);
    expect(facade.isAuthenticated()).toBe(true);
    expect(facade.hasError()).toBe(false);
    expect(facade.errorCode()).toBeNull();
  });

  it('12. should allow a new initialization after completion', async () => {
    const first = facade.initialize();

    await first;

    const second = facade.initialize();

    expect(second).not.toBe(first);

    await second;

    expect(strategy.initialize).toHaveBeenCalledTimes(2);
  });

  // ==========================================
  // Access token retrieval
  // ==========================================

  it('25. should retrieve an access token for an authenticated user', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const token = await facade.getAccessToken();

    expect(token).toBe('mock-access-token');
    expect(strategy.getAccessToken).toHaveBeenCalledTimes(1);
  });

  it('26. should block token retrieval for an unauthenticated user', async () => {
    await facade.initialize();

    const token = await facade.getAccessToken();

    expect(token).toBeNull();
    expect(strategy.getAccessToken).not.toHaveBeenCalled();
  });

  it('27. should return null when the provider has no access token', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    strategy.getAccessToken.mockResolvedValueOnce(null);

    const token = await facade.getAccessToken();

    expect(token).toBeNull();
    expect(strategy.getAccessToken).toHaveBeenCalledTimes(1);
  });


  // ==========================================
  // Authentication gating
  // ==========================================

  it('28. should block token retrieval during initialization', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const initialization = facade.initialize();

    // The provider operation is scheduled but has
    // not yet transitioned the store to INITIALIZING.
    expect(facade.isAuthenticated()).toBe(true);

    expect(await facade.getAccessToken()).toBeNull();

    expect(strategy.getAccessToken).not.toHaveBeenCalled();

    await initialization;
  });

  it('29. should block token retrieval during login', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const login = facade.login();

    // Verify gating before the login microtask executes.
    expect(facade.isAuthenticated()).toBe(true);

    expect(await facade.getAccessToken()).toBeNull();

    expect(strategy.getAccessToken).not.toHaveBeenCalled();

    await login;

    expect(facade.isAuthenticating()).toBe(true);
  });

  it('30. should block token retrieval during logout', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const logout = facade.logout();

    expect(facade.isLoggingOut()).toBe(true);

    expect(await facade.getAccessToken()).toBeNull();

    expect(strategy.getAccessToken).not.toHaveBeenCalled();

    await logout;
  });

  it('31. should block token retrieval when the session has expired', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    expect(store.setSessionExpired()).toBe(true);

    expect(facade.isSessionExpired()).toBe(true);

    expect(await facade.getAccessToken()).toBeNull();

    expect(strategy.getAccessToken).not.toHaveBeenCalled();
  });


  // ==========================================
  // Stale token protection
  // ==========================================

  it('32. should discard a token received after logout', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    let resolveToken!: (token: string | null) => void;

    const pendingToken = new Promise<string | null>(
      (resolve) => {
        resolveToken = resolve;
      },
    );

    strategy.getAccessToken.mockReturnValueOnce(
      pendingToken,
    );

    const tokenRequest = facade.getAccessToken();

    expect(strategy.getAccessToken).toHaveBeenCalledTimes(1);

    await facade.logout();

    resolveToken('obsolete-access-token');

    await expect(tokenRequest).resolves.toBeNull();

    expect(facade.isAuthenticated()).toBe(false);
  });

  it('33. should discard a token received after reinitialization', async () => {
    strategy.initialize.mockResolvedValue(
      authenticatedState,
    );

    await facade.initialize();

    let resolveToken!: (token: string | null) => void;

    strategy.getAccessToken.mockReturnValueOnce(
      new Promise<string | null>((resolve) => {
        resolveToken = resolve;
      }),
    );

    const tokenRequest = facade.getAccessToken();

    await facade.initialize();

    expect(facade.isAuthenticated()).toBe(true);

    resolveToken('previous-session-token');

    await expect(tokenRequest).resolves.toBeNull();
  });

  it('34. should ignore obsolete token retrieval failures after logout', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    let rejectToken!: (error: Error) => void;

    strategy.getAccessToken.mockReturnValueOnce(
      new Promise<string | null>((_, reject) => {
        rejectToken = reject;
      }),
    );

    const tokenRequest = facade.getAccessToken();

    await facade.logout();

    rejectToken(new Error('Obsolete token failure'));

    await expect(tokenRequest).resolves.toBeNull();

    expect(facade.status()).toBe('UNAUTHENTICATED');
    expect(facade.hasError()).toBe(false);
  });

  // ==========================================
  // Error handling and session isolation
  // ==========================================

  it('35. should preserve current token retrieval failures', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const error = new Error('Token retrieval failed');

    strategy.getAccessToken.mockRejectedValueOnce(error);

    await expect(facade.getAccessToken()).rejects.toBe(error);

    expect(facade.isAuthenticated()).toBe(true);
  });

  it('36. should isolate obsolete tokens from a new authenticated session', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    let resolveOldToken!: (token: string | null) => void;

    strategy.getAccessToken.mockReturnValueOnce(
      new Promise<string | null>((resolve) => {
        resolveOldToken = resolve;
      }),
    );

    const oldTokenRequest = facade.getAccessToken();

    await facade.logout();

    await facade.login();

    strategy.initialize.mockResolvedValueOnce({
      status: 'AUTHENTICATED',
      user: {
        ...mockUser,
        id: 'user-456',
        username: 'inventory-manager',
        roles: ['INVENTORY_MANAGER'],
        permissions: ['inventory:write'],
      },
    });

    await facade.initialize();

    strategy.getAccessToken.mockResolvedValueOnce(
      'new-session-token',
    );

    const newToken = await facade.getAccessToken();

    resolveOldToken('old-session-token');

    await expect(oldTokenRequest).resolves.toBeNull();

    expect(newToken).toBe('new-session-token');

    expect(facade.currentUser()?.id).toBe('user-456');

    expect(facade.roles()).toEqual([
      'INVENTORY_MANAGER',
    ]);

    expect(facade.permissions()).toEqual([
      'inventory:write',
    ]);
  });

  // ==========================================
  // Login lifecycle and concurrency
  // ==========================================

  it('13. should initiate login from an unauthenticated state', async () => {
    await facade.initialize();

    await facade.login();

    expect(strategy.login).toHaveBeenCalledTimes(1);
    expect(facade.status()).toBe('AUTHENTICATING');
    expect(facade.isAuthenticating()).toBe(true);
    expect(facade.isAuthenticated()).toBe(false);
    expect(facade.currentUser()).toBeNull();
  });

  it('14. should share concurrent login promises', async () => {
    await facade.initialize();

    const first = facade.login();
    const second = facade.login();
    const third = facade.login();

    expect(first).toBe(second);
    expect(second).toBe(third);

    await Promise.all([first, second, third]);

    expect(strategy.login).toHaveBeenCalledTimes(1);
  });

  it('15. should prevent duplicate login after initiation completes', async () => {
    await facade.initialize();

    await facade.login();
    await facade.login();

    expect(strategy.login).toHaveBeenCalledTimes(1);
    expect(facade.isAuthenticating()).toBe(true);
  });

  it('16. should reject login during initialization', async () => {
    const initialization = facade.initialize();

    await expect(facade.login()).rejects.toThrow(
      'AUTH_INITIALIZATION_IN_PROGRESS',
    );

    await initialization;

    expect(strategy.login).not.toHaveBeenCalled();
  });

  it('17. should handle login failure and preserve the original error', async () => {
    await facade.initialize();

    const error = new Error('Login initiation failed');

    strategy.login.mockRejectedValueOnce(error);

    await expect(facade.login()).rejects.toBe(error);

    expect(facade.status()).toBe('ERROR');
    expect(facade.errorCode()).toBe('AUTH_LOGIN_FAILED');
    expect(facade.isAuthenticated()).toBe(false);
  });

  it('18. should allow login retry after failure', async () => {
    await facade.initialize();

    strategy.login.mockRejectedValueOnce(
      new Error('Temporary login failure'),
    );

    await expect(facade.login()).rejects.toThrow(
      'Temporary login failure',
    );

    expect(facade.hasError()).toBe(true);

    await facade.login();

    expect(strategy.login).toHaveBeenCalledTimes(2);
    expect(facade.isAuthenticating()).toBe(true);
    expect(facade.hasError()).toBe(false);
    expect(facade.errorCode()).toBeNull();
  });

  // ==========================================
  // Logout lifecycle and concurrency
  // ==========================================

  it('19. should immediately clear authenticated state during logout', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    expect(facade.isAuthenticated()).toBe(true);

    const logout = facade.logout();

    // Verify synchronous state cleanup.
    expect(facade.status()).toBe('LOGGING_OUT');
    expect(facade.isAuthenticated()).toBe(false);
    expect(facade.currentUser()).toBeNull();
    expect(facade.roles()).toEqual([]);
    expect(facade.permissions()).toEqual([]);

    await logout;

    expect(strategy.logout).toHaveBeenCalledTimes(1);
    expect(facade.status()).toBe('UNAUTHENTICATED');
    expect(facade.isLoading()).toBe(false);
  });

  it('20. should share concurrent logout promises', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const first = facade.logout();
    const second = facade.logout();
    const third = facade.logout();

    expect(first).toBe(second);
    expect(second).toBe(third);

    await Promise.all([first, second, third]);

    expect(strategy.logout).toHaveBeenCalledTimes(1);
    expect(facade.status()).toBe('UNAUTHENTICATED');
  });

  it('21. should remain locally unauthenticated when provider logout fails', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const error = new Error('Remote logout failed');

    strategy.logout.mockRejectedValueOnce(error);

    await expect(facade.logout()).rejects.toBe(error);

    expect(facade.status()).toBe('UNAUTHENTICATED');
    expect(facade.isAuthenticated()).toBe(false);
    expect(facade.currentUser()).toBeNull();
    expect(facade.roles()).toEqual([]);
    expect(facade.permissions()).toEqual([]);
  });


  it('22. should block login and initialization during logout', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    // Create a manually controlled logout operation.
    let resolveLogout!: () => void;

    const pendingLogout = new Promise<void>((resolve) => {
      resolveLogout = resolve;
    });

    strategy.logout.mockReturnValueOnce(pendingLogout);

    // Start logout without allowing it to complete.
    const logout = facade.logout();

    expect(facade.isLoggingOut()).toBe(true);

    try {
      await expect(facade.login()).rejects.toThrow(
        'AUTH_LOGOUT_IN_PROGRESS',
      );

      // Logout must still be pending.
      expect(facade.isLoggingOut()).toBe(true);

      const result = await facade.initialize();

      expect(result.status).toBe('LOGGING_OUT');

      expect(strategy.login).not.toHaveBeenCalled();

      expect(strategy.initialize).toHaveBeenCalledTimes(1);

      expect(strategy.logout).toHaveBeenCalledTimes(1);
    } finally {
      // Always release the pending operation,
      // even if an assertion fails.
      resolveLogout();

      await logout;
    }

    expect(facade.status()).toBe('UNAUTHENTICATED');
    expect(facade.isAuthenticated()).toBe(false);
    expect(facade.isLoading()).toBe(false);
  });


  // ==========================================
  // Stale operation protection
  // ==========================================

  it('23. should discard an initialization result received after logout', async () => {
    let resolveInitialization!: (state: AuthState) => void;

    const pendingInitialization = new Promise<AuthState>(
      (resolve) => {
        resolveInitialization = resolve;
      },
    );

    strategy.initialize.mockReturnValueOnce(
      pendingInitialization,
    );

    const initialization = facade.initialize();

    // Allow the scheduled initialization to start.
    await Promise.resolve();

    expect(strategy.initialize).toHaveBeenCalledTimes(1);

    // Logout supersedes the pending initialization.
    await facade.logout();

    expect(facade.status()).toBe('UNAUTHENTICATED');

    // Simulate an obsolete authenticated response.
    resolveInitialization(authenticatedState);

    const result = await initialization;

    expect(result.status).toBe('UNAUTHENTICATED');
    expect(facade.isAuthenticated()).toBe(false);
    expect(facade.currentUser()).toBeNull();
  });

  it('24. should ignore a stale login failure received after logout', async () => {
    await facade.initialize();

    let rejectLogin!: (error: Error) => void;

    const pendingLogin = new Promise<void>(
      (_, reject) => {
        rejectLogin = reject;
      },
    );

    strategy.login.mockReturnValueOnce(pendingLogin);

    const login = facade.login();

    // Allow the scheduled login to start.
    await Promise.resolve();

    expect(strategy.login).toHaveBeenCalledTimes(1);
    expect(facade.isAuthenticating()).toBe(true);

    // Logout supersedes the pending login.
    await facade.logout();

    expect(facade.status()).toBe('UNAUTHENTICATED');

    // Simulate an obsolete provider failure.
    rejectLogin(new Error('Obsolete login failure'));

    await expect(login).resolves.toBeUndefined();

    expect(facade.status()).toBe('UNAUTHENTICATED');
    expect(facade.hasError()).toBe(false);
    expect(facade.errorCode()).toBeNull();
  });

  // ==========================================
  // Access token retrieval
  // ==========================================

  it('25. should retrieve an access token for an authenticated user', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const token = await facade.getAccessToken();

    expect(token).toBe('mock-access-token');
    expect(strategy.getAccessToken).toHaveBeenCalledTimes(1);
  });

  it('26. should block token retrieval for an unauthenticated user', async () => {
    await facade.initialize();

    const token = await facade.getAccessToken();

    expect(token).toBeNull();
    expect(strategy.getAccessToken).not.toHaveBeenCalled();
  });

  it('27. should return null when the provider has no access token', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    strategy.getAccessToken.mockResolvedValueOnce(null);

    const token = await facade.getAccessToken();

    expect(token).toBeNull();
    expect(strategy.getAccessToken).toHaveBeenCalledTimes(1);
  });

  // ==========================================
  // Authentication gating
  // ==========================================

  it('28. should block token retrieval during initialization', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const initialization = facade.initialize();

    // The provider operation is scheduled but has
    // not yet transitioned the store to INITIALIZING.
    expect(facade.isAuthenticated()).toBe(true);

    expect(await facade.getAccessToken()).toBeNull();

    expect(strategy.getAccessToken).not.toHaveBeenCalled();

    await initialization;
  });

  it('29. should block token retrieval during login', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const login = facade.login();

    // Verify gating before the login microtask executes.
    expect(facade.isAuthenticated()).toBe(true);

    expect(await facade.getAccessToken()).toBeNull();

    expect(strategy.getAccessToken).not.toHaveBeenCalled();

    await login;

    expect(facade.isAuthenticating()).toBe(true);
  });

  it('30. should block token retrieval during logout', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const logout = facade.logout();

    expect(facade.isLoggingOut()).toBe(true);

    expect(await facade.getAccessToken()).toBeNull();

    expect(strategy.getAccessToken).not.toHaveBeenCalled();

    await logout;
  });

  it('31. should block token retrieval when the session has expired', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    expect(store.setSessionExpired()).toBe(true);

    expect(facade.isSessionExpired()).toBe(true);

    expect(await facade.getAccessToken()).toBeNull();

    expect(strategy.getAccessToken).not.toHaveBeenCalled();
  });

  // ==========================================
  // Stale token protection
  // ==========================================

  it('32. should discard a token received after logout', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    let resolveToken!: (token: string | null) => void;

    const pendingToken = new Promise<string | null>(
      (resolve) => {
        resolveToken = resolve;
      },
    );

    strategy.getAccessToken.mockReturnValueOnce(
      pendingToken,
    );

    const tokenRequest = facade.getAccessToken();

    expect(strategy.getAccessToken).toHaveBeenCalledTimes(1);

    await facade.logout();

    resolveToken('obsolete-access-token');

    await expect(tokenRequest).resolves.toBeNull();

    expect(facade.isAuthenticated()).toBe(false);
  });

  it('33. should discard a token received after reinitialization', async () => {
    strategy.initialize.mockResolvedValue(
      authenticatedState,
    );

    await facade.initialize();

    let resolveToken!: (token: string | null) => void;

    strategy.getAccessToken.mockReturnValueOnce(
      new Promise<string | null>((resolve) => {
        resolveToken = resolve;
      }),
    );

    const tokenRequest = facade.getAccessToken();

    await facade.initialize();

    expect(facade.isAuthenticated()).toBe(true);

    resolveToken('previous-session-token');

    await expect(tokenRequest).resolves.toBeNull();
  });

  it('34. should ignore obsolete token retrieval failures after logout', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    let rejectToken!: (error: Error) => void;

    strategy.getAccessToken.mockReturnValueOnce(
      new Promise<string | null>((_, reject) => {
        rejectToken = reject;
      }),
    );

    const tokenRequest = facade.getAccessToken();

    await facade.logout();

    rejectToken(new Error('Obsolete token failure'));

    await expect(tokenRequest).resolves.toBeNull();

    expect(facade.status()).toBe('UNAUTHENTICATED');
    expect(facade.hasError()).toBe(false);
  });

  // ==========================================
  // Error handling and session isolation
  // ==========================================

  it('35. should preserve current token retrieval failures', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    const error = new Error('Token retrieval failed');

    strategy.getAccessToken.mockRejectedValueOnce(error);

    await expect(facade.getAccessToken()).rejects.toBe(error);

    expect(facade.isAuthenticated()).toBe(true);
  });

  it('36. should isolate obsolete tokens from a new authenticated session', async () => {
    strategy.initialize.mockResolvedValueOnce(
      authenticatedState,
    );

    await facade.initialize();

    let resolveOldToken!: (token: string | null) => void;

    strategy.getAccessToken.mockReturnValueOnce(
      new Promise<string | null>((resolve) => {
        resolveOldToken = resolve;
      }),
    );

    const oldTokenRequest = facade.getAccessToken();

    await facade.logout();

    await facade.login();

    strategy.initialize.mockResolvedValueOnce({
      status: 'AUTHENTICATED',
      user: {
        ...mockUser,
        id: 'user-456',
        username: 'inventory-manager',
        roles: ['INVENTORY_MANAGER'],
        permissions: ['inventory:write'],
      },
    });

    await facade.initialize();

    strategy.getAccessToken.mockResolvedValueOnce(
      'new-session-token',
    );

    const newToken = await facade.getAccessToken();

    resolveOldToken('old-session-token');

    await expect(oldTokenRequest).resolves.toBeNull();

    expect(newToken).toBe('new-session-token');

    expect(facade.currentUser()?.id).toBe('user-456');

    expect(facade.roles()).toEqual([
      'INVENTORY_MANAGER',
    ]);

    expect(facade.permissions()).toEqual([
      'inventory:write',
    ]);
  });

  describe('Access token renewal', () => {

    const refreshedToken = 'mock-refreshed-access-token';

    async function authenticate(): Promise<void> {

      strategy.initialize.mockResolvedValue(
        authenticatedState
      );

      await facade.initialize();

      expect(facade.isAuthenticated()).toBe(true);

    }


    // TEST 1
    it('should block token renewal before initialization',
      async () => {

        await expect(
          facade.refreshAccessToken()
        ).resolves.toBeNull();

        expect(
          strategy.refreshAccessToken
        ).not.toHaveBeenCalled();

    });

    // TEST 2
    it('should delegate token renewal to the strategy',
      async () => {

        await authenticate();

        await expect(
          facade.refreshAccessToken()
        ).resolves.toBe(refreshedToken);

        expect(
          strategy.refreshAccessToken
        ).toHaveBeenCalledTimes(1);

    });

    // TEST 3
    it('should block renewal for unauthenticated sessions',
      async () => {

        strategy.initialize.mockResolvedValue({
          status: 'UNAUTHENTICATED'
        });

        await facade.initialize();

        await expect(
          facade.refreshAccessToken()
        ).resolves.toBeNull();

        expect(
          strategy.refreshAccessToken
        ).not.toHaveBeenCalled();

    });

    // TEST 4
    it('should return null when strategy cannot renew token',
      async () => {

        await authenticate();

        strategy.refreshAccessToken.mockResolvedValueOnce(
          null
        );

        await expect(
          facade.refreshAccessToken()
        ).resolves.toBeNull();

    });

    // TEST 5
    it('should preserve current session renewal errors',
      async () => {

        await authenticate();

        const error = new Error('Token renewal failed');

        strategy.refreshAccessToken.mockRejectedValueOnce(
          error
        );

        await expect(
          facade.refreshAccessToken()
        ).rejects.toBe(error);

    });

    // TEST 6
    it('should block renewal during initialization',
      async () => {

        let resolveInitialization!:
          (state: AuthState) => void;

          strategy.initialize.mockReturnValueOnce(
          new Promise<AuthState>(resolve => {
            resolveInitialization = resolve;
          })
        );

        const initialization = facade.initialize();

        try {

          await expect(
            facade.refreshAccessToken()
          ).resolves.toBeNull();

          expect(
            strategy.refreshAccessToken
          ).not.toHaveBeenCalled();

        } finally {

          resolveInitialization({
            status: 'AUTHENTICATED',
            user: mockUser
          });

          await initialization;

        }

    });

    // TEST 7
    it('should block renewal during login',
      async () => {

        await authenticate();

        let resolveLogin!: () => void;

        strategy.login.mockReturnValueOnce(
          new Promise<void>(resolve => {
            resolveLogin = resolve;
          })
        );

        const login = facade.login();

        try {

          await expect(
            facade.refreshAccessToken()
          ).resolves.toBeNull();

          expect(
            strategy.refreshAccessToken
          ).not.toHaveBeenCalled();

        } finally {

          resolveLogin();

          await login;

        }

    });

    // TEST 8
    it('should block renewal during logout',
      async () => {

        await authenticate();

        let resolveLogout!: () => void;

        strategy.logout.mockReturnValueOnce(
          new Promise<void>(resolve => {
            resolveLogout = resolve;
          })
        );

        const logout = facade.logout();

        try {

          await expect(
            facade.refreshAccessToken()
          ).resolves.toBeNull();

          expect(
            strategy.refreshAccessToken
          ).not.toHaveBeenCalled();

        } finally {

          resolveLogout();

          await logout;

        }

    });

    // TEST 9
    it('should discard a pending renewal result after logout',
      async () => {

        await authenticate();

        let resolveRefresh!:
          (token: string | null) => void;

          strategy.refreshAccessToken.mockReturnValueOnce(
          new Promise<string | null>(resolve => {
            resolveRefresh = resolve;
          })
        );

        const renewal = facade.refreshAccessToken();

        await facade.logout();

        resolveRefresh('stale-access-token');

        await expect(renewal).resolves.toBeNull();

        expect(facade.isAuthenticated()).toBe(false);

    });

    // TEST 10
    it('should discard a pending renewal error after logout',
      async () => {

        await authenticate();

        let rejectRefresh!:
          (reason: unknown) => void;

          strategy.refreshAccessToken.mockReturnValueOnce(
          new Promise<string | null>((_, reject) => {
            rejectRefresh = reject;
          })
        );

        const renewal = facade.refreshAccessToken();

        await facade.logout();

        rejectRefresh(
          new Error('Obsolete renewal failed')
        );

        await expect(renewal).resolves.toBeNull();

    });

    // TEST 11
    it('should discard renewal from an obsolete session generation',
      async () => {

        await authenticate();

        let resolveRefresh!:
          (token: string | null) => void;

          strategy.refreshAccessToken.mockReturnValueOnce(
          new Promise<string | null>(resolve => {
            resolveRefresh = resolve;
          })
        );

        const renewal = facade.refreshAccessToken();

        await authenticate();

        resolveRefresh('obsolete-access-token');

        await expect(renewal).resolves.toBeNull();

        expect(facade.isAuthenticated()).toBe(true);

    });

    // TEST 12
    it('should allow renewal for a newly authenticated session',
      async () => {

        await authenticate();

        let resolveRefresh!:
          (token: string | null) => void;

          strategy.refreshAccessToken.mockReturnValueOnce(
          new Promise<string | null>(resolve => {
            resolveRefresh = resolve;
          })
        );

        const oldRenewal = facade.refreshAccessToken();

        await authenticate();

        resolveRefresh('obsolete-access-token');

        await expect(oldRenewal).resolves.toBeNull();

        await expect(
          facade.refreshAccessToken()
        ).resolves.toBe(refreshedToken);

        expect(
          strategy.refreshAccessToken
        ).toHaveBeenCalledTimes(2);

    });

  });
  describe('Session expiration', () => {

    async function authenticate(): Promise<void> {
      strategy.initialize.mockResolvedValue(
        authenticatedState,
      );

      await facade.initialize();
    }

    it('should expire the current authenticated session',
      async () => {

        await authenticate();

        expect(
          facade.expireSession(facade.sessionGeneration),
        ).toBe(true);

        expect(facade.status()).toBe('SESSION_EXPIRED');
        expect(facade.isSessionExpired()).toBe(true);
        expect(facade.isAuthenticated()).toBe(false);
      });

    it('should increment session generation',
      async () => {

        await authenticate();

        const generation = facade.sessionGeneration;

        facade.expireSession(generation);

        expect(facade.sessionGeneration)
          .toBe(generation + 1);
      });

    it('should reject stale session expiration',
      async () => {

        await authenticate();

        const generation = facade.sessionGeneration;

        await authenticate();

        expect(facade.expireSession(generation))
          .toBe(false);

        expect(facade.isAuthenticated()).toBe(true);
      });

    it('should reject expiration when unauthenticated',
      async () => {

        await facade.initialize();

        expect(
          facade.expireSession(facade.sessionGeneration),
        ).toBe(false);
      });

    it('should reject duplicate expiration',
      async () => {

        await authenticate();

        const generation = facade.sessionGeneration;

        expect(facade.expireSession(generation))
          .toBe(true);

        expect(facade.expireSession(generation))
          .toBe(false);

        expect(facade.sessionGeneration)
          .toBe(generation + 1);
      });

    it('should reject expiration during logout',
      async () => {

        await authenticate();

        const logout = facade.logout();

        expect(
          facade.expireSession(facade.sessionGeneration),
        ).toBe(false);

        await logout;
      });

    it('should reject expiration during initialization',
      async () => {

        await authenticate();

        const initialization = facade.initialize();

        expect(
          facade.expireSession(facade.sessionGeneration),
        ).toBe(false);

        await initialization;
      });

    it('should reject expiration during login',
      async () => {

        await authenticate();

        const login = facade.login();

        expect(
          facade.expireSession(facade.sessionGeneration),
        ).toBe(false);

        await login;
      });

    it('should block token retrieval after expiration',
      async () => {

        await authenticate();

        facade.expireSession(facade.sessionGeneration);

        await expect(facade.getAccessToken())
          .resolves.toBeNull();

        expect(strategy.getAccessToken)
          .not.toHaveBeenCalled();
      });

    it('should block token renewal after expiration',
      async () => {

        await authenticate();

        facade.expireSession(facade.sessionGeneration);

        await expect(facade.refreshAccessToken())
          .resolves.toBeNull();

        expect(strategy.refreshAccessToken)
          .not.toHaveBeenCalled();
      });

    it('should discard pending access token results',
      async () => {

        await authenticate();

        let resolveToken!: (token: string) => void;

        strategy.getAccessToken.mockReturnValueOnce(
          new Promise<string>(resolve => {
            resolveToken = resolve;
          }),
        );

        const pendingToken = facade.getAccessToken();

        facade.expireSession(facade.sessionGeneration);

        resolveToken('obsolete-token');

        await expect(pendingToken).resolves.toBeNull();
      });

    it('should discard pending renewal results',
      async () => {

        await authenticate();

        let resolveToken!: (token: string) => void;

        strategy.refreshAccessToken.mockReturnValueOnce(
          new Promise<string>(resolve => {
            resolveToken = resolve;
          }),
        );

        const pendingRenewal =
          facade.refreshAccessToken();

        facade.expireSession(facade.sessionGeneration);

        resolveToken('obsolete-renewed-token');

        await expect(pendingRenewal).resolves.toBeNull();
      });

    it('should clear user roles and permissions',
      async () => {

        await authenticate();

        facade.expireSession(facade.sessionGeneration);

        expect(facade.currentUser()).toBeNull();
        expect(facade.roles()).toEqual([]);
        expect(facade.permissions()).toEqual([]);
      });

    it('should allow login after session expiration',
      async () => {

        await authenticate();

        facade.expireSession(facade.sessionGeneration);

        await facade.login();

        expect(strategy.login).toHaveBeenCalledTimes(1);

        expect(facade.status()).toBe('AUTHENTICATING');
      });
  });
});
