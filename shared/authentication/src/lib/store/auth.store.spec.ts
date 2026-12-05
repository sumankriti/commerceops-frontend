
import type { AuthUser } from '../contracts/auth-user';

import { AuthStore } from './auth.store';

describe('AuthStore', () => {
  let store: AuthStore;
  let user: AuthUser;
  let roles: string[];
  let permissions: string[];

  beforeEach(() => {
    store = new AuthStore();

    roles = ['VIEWER'];
    permissions = ['products:read'];

    user = {
      id: 'user-123',
      issuer: 'https://identity.commerceops.com',
      username: 'commerce-viewer',
      displayName: 'Commerce Viewer',
      email: 'viewer@commerceops.com',
      provider: 'OIDC',
      roles,
      permissions,
    };
  });

  // ==========================================
  // Initial state — TESTS 1–5
  // ==========================================

  describe('Initial state', () => {
    it('should initialize with INITIALIZING status', () => {
      expect(store.state()).toEqual({
        status: 'INITIALIZING',
      });
    });

    it('should expose no authenticated user initially', () => {
      expect(store.currentUser()).toBeNull();
      expect(store.isAuthenticated()).toBe(false);
    });

    it('should expose empty roles and permissions initially', () => {
      expect(store.roles()).toEqual([]);
      expect(store.permissions()).toEqual([]);
    });

    it('should expose no authentication error initially', () => {
      expect(store.hasError()).toBe(false);
      expect(store.errorCode()).toBeNull();
    });

    it('should expose an immutable initial state', () => {
      expect(Object.isFrozen(store.state())).toBe(true);
    });
  });

  // ==========================================
  // Lifecycle selectors — TESTS 6–12
  // ==========================================

  describe('Lifecycle selectors', () => {
    it('should expose initializing and loading status', () => {
      expect(store.status()).toBe('INITIALIZING');
      expect(store.isInitializing()).toBe(true);
      expect(store.isLoading()).toBe(true);
    });

    it('should expose unauthenticated status', () => {
      expect(store.setUnauthenticated()).toBe(true);

      expect(store.status()).toBe('UNAUTHENTICATED');
      expect(store.isAuthenticated()).toBe(false);
      expect(store.isLoading()).toBe(false);
      expect(store.isInitializing()).toBe(false);
    });

    it('should expose authenticating and loading status', () => {
      store.setUnauthenticated();

      expect(store.setAuthenticating()).toBe(true);

      expect(store.isAuthenticating()).toBe(true);
      expect(store.isLoading()).toBe(true);
    });

    it('should expose authenticated status', () => {
      expect(store.setAuthenticated(user)).toBe(true);

      expect(store.isAuthenticated()).toBe(true);
      expect(store.isInitializing()).toBe(false);
      expect(store.isAuthenticating()).toBe(false);
      expect(store.isLoading()).toBe(false);
    });

    it('should expose logging out and loading status', () => {
      store.setAuthenticated(user);

      expect(store.setLoggingOut()).toBe(true);

      expect(store.isLoggingOut()).toBe(true);
      expect(store.isLoading()).toBe(true);
      expect(store.isAuthenticated()).toBe(false);
    });

    it('should expose session expired status', () => {
      store.setAuthenticated(user);

      expect(store.setSessionExpired()).toBe(true);

      expect(store.isSessionExpired()).toBe(true);
      expect(store.isAuthenticated()).toBe(false);
      expect(store.isLoading()).toBe(false);
    });

    it('should expose authentication error status', () => {
      expect(
        store.setError('AUTH_INITIALIZATION_FAILED'),
      ).toBe(true);

      expect(store.status()).toBe('ERROR');
      expect(store.hasError()).toBe(true);
      expect(store.errorCode()).toBe(
        'AUTH_INITIALIZATION_FAILED',
      );
      expect(store.isLoading()).toBe(false);
    });
  });

  // ==========================================
  // User selectors — TESTS 13–17
  // ==========================================

  describe('User and permission selectors', () => {
    it('should expose authenticated user information', () => {
      store.setAuthenticated(user);

      expect(store.currentUser()).toEqual(user);
    });

    it('should expose authenticated user roles', () => {
      store.setAuthenticated(user);

      expect(store.roles()).toEqual(['VIEWER']);
    });

    it('should expose authenticated user permissions', () => {
      store.setAuthenticated(user);

      expect(store.permissions()).toEqual([
        'products:read',
      ]);
    });

    it('should clear user attributes during reinitialization', () => {
      store.setAuthenticated(user);

      expect(store.setInitializing()).toBe(true);

      expect(store.currentUser()).toBeNull();
      expect(store.roles()).toEqual([]);
      expect(store.permissions()).toEqual([]);
    });

    it('should clear previous error when retrying initialization', () => {
      store.setError('AUTH_INITIALIZATION_FAILED');

      expect(store.setInitializing()).toBe(true);

      expect(store.hasError()).toBe(false);
      expect(store.errorCode()).toBeNull();
    });
  });

  // ==========================================
  // Valid transitions — TESTS 18–23
  // ==========================================

  describe('Valid lifecycle transitions', () => {
    it('should complete authenticated initialization', () => {
      expect(store.setAuthenticated(user)).toBe(true);
      expect(store.status()).toBe('AUTHENTICATED');
    });

    it('should complete unauthenticated initialization', () => {
      expect(store.setUnauthenticated()).toBe(true);
      expect(store.status()).toBe('UNAUTHENTICATED');
    });

    it('should complete a successful login lifecycle', () => {
      expect(store.setUnauthenticated()).toBe(true);
      expect(store.setAuthenticating()).toBe(true);
      expect(store.setAuthenticated(user)).toBe(true);

      expect(store.isAuthenticated()).toBe(true);
    });

    it('should complete a successful logout lifecycle', () => {
      expect(store.setAuthenticated(user)).toBe(true);
      expect(store.setLoggingOut()).toBe(true);
      expect(store.setUnauthenticated()).toBe(true);

      expect(store.status()).toBe('UNAUTHENTICATED');
    });

    it('should support reauthentication after session expiration', () => {
      expect(store.setAuthenticated(user)).toBe(true);
      expect(store.setSessionExpired()).toBe(true);
      expect(store.setAuthenticating()).toBe(true);
      expect(store.setAuthenticated(user)).toBe(true);

      expect(store.isAuthenticated()).toBe(true);
    });

    it('should recover from initialization failure', () => {
      expect(
        store.setError('AUTH_INITIALIZATION_FAILED'),
      ).toBe(true);

      expect(store.setInitializing()).toBe(true);
      expect(store.setAuthenticated(user)).toBe(true);

      expect(store.isAuthenticated()).toBe(true);
      expect(store.hasError()).toBe(false);
    });
  });

  // ==========================================
  // Invalid transitions — TESTS 24–28
  // ==========================================

  describe('Invalid lifecycle transitions', () => {
    it('should reject direct authentication from unauthenticated state', () => {
      store.setUnauthenticated();

      expect(store.setAuthenticated(user)).toBe(false);
      expect(store.status()).toBe('UNAUTHENTICATED');
    });

    it('should reject authentication during logout', () => {
      store.setAuthenticated(user);
      store.setLoggingOut();

      expect(store.setAuthenticated(user)).toBe(false);
      expect(store.status()).toBe('LOGGING_OUT');
    });

    it('should reject session expiration during initialization', () => {
      expect(store.setSessionExpired()).toBe(false);
      expect(store.status()).toBe('INITIALIZING');
    });

    it('should reject error state during logout', () => {
      store.setAuthenticated(user);
      store.setLoggingOut();

      expect(store.setError('AUTH_LOGOUT_FAILED')).toBe(false);
      expect(store.status()).toBe('LOGGING_OUT');
    });

    it('should preserve the existing state reference after rejection', () => {
      store.setUnauthenticated();

      const previousState = store.state();

      expect(store.setAuthenticated(user)).toBe(false);
      expect(store.state()).toBe(previousState);
    });
  });

  // ==========================================
  // Idempotency — TESTS 29–32
  // ==========================================

  describe('Idempotency and reference stability', () => {
    it('should accept repeated status-only commands without replacing state', () => {
      const previousState = store.state();

      expect(store.setInitializing()).toBe(true);
      expect(store.state()).toBe(previousState);
    });

    it('should reject repeated authenticated payload updates', () => {
      store.setAuthenticated(user);

      const previousState = store.state();

      expect(
        store.setAuthenticated({
          ...user,
          username: 'another-user',
        }),
      ).toBe(false);

      expect(store.state()).toBe(previousState);
      expect(store.currentUser()?.username).toBe(
        'commerce-viewer',
      );
    });

    it('should reject repeated error payload updates', () => {
      store.setError('FIRST_ERROR');

      const previousState = store.state();

      expect(store.setError('SECOND_ERROR')).toBe(false);
      expect(store.state()).toBe(previousState);
      expect(store.errorCode()).toBe('FIRST_ERROR');
    });

    it('should preserve empty attribute references across non-authenticated states', () => {
      const initialRoles = store.roles();
      const initialPermissions = store.permissions();

      store.setUnauthenticated();

      expect(store.roles()).toBe(initialRoles);
      expect(store.permissions()).toBe(initialPermissions);

      store.setAuthenticating();

      expect(store.roles()).toBe(initialRoles);
      expect(store.permissions()).toBe(initialPermissions);

      expect(Object.isFrozen(initialRoles)).toBe(true);
      expect(Object.isFrozen(initialPermissions)).toBe(true);
    });
  });

  // ==========================================
  // Immutability — TESTS 33–36
  // ==========================================

  describe('State immutability', () => {
    it('should commit an immutable authenticated snapshot', () => {
      store.setAuthenticated(user);

      expect(Object.isFrozen(store.state())).toBe(true);
      expect(Object.isFrozen(store.currentUser())).toBe(true);
      expect(Object.isFrozen(store.roles())).toBe(true);
      expect(Object.isFrozen(store.permissions())).toBe(true);
    });

    it('should isolate stored user information from caller mutations', () => {
      store.setAuthenticated(user);

      expect(store.currentUser()).not.toBe(user);

      Reflect.set(user, 'username', 'modified-user');

      expect(store.currentUser()?.username).toBe(
        'commerce-viewer',
      );
    });

    it('should isolate stored roles and permissions from caller mutations', () => {
      store.setAuthenticated(user);

      roles.push('ADMIN');
      permissions.push('products:delete');

      expect(store.roles()).toEqual(['VIEWER']);
      expect(store.permissions()).toEqual([
        'products:read',
      ]);
    });

    it('should prevent runtime mutation of committed state', () => {
      store.setAuthenticated(user);

      expect(
        Reflect.set(store.state(), 'status', 'ERROR'),
      ).toBe(false);

      expect(
        Reflect.set(store.roles(), 0, 'ADMIN'),
      ).toBe(false);

      expect(store.status()).toBe('AUTHENTICATED');
      expect(store.roles()).toEqual(['VIEWER']);
    });
  });

  // ==========================================
  // Session cleanup — TESTS 37–40
  // ==========================================

  describe('Logout and session cleanup', () => {
    it('should immediately clear user information when logout starts', () => {
      store.setAuthenticated(user);
      store.setLoggingOut();

      expect(store.currentUser()).toBeNull();
      expect(store.roles()).toEqual([]);
      expect(store.permissions()).toEqual([]);
      expect(store.isAuthenticated()).toBe(false);
    });

    it('should remain unauthenticated after logout completes', () => {
      store.setAuthenticated(user);
      store.setLoggingOut();
      store.setUnauthenticated();

      expect(store.currentUser()).toBeNull();
      expect(store.isAuthenticated()).toBe(false);
      expect(store.isLoggingOut()).toBe(false);
      expect(store.isLoading()).toBe(false);
    });

    it('should clear user attributes when the session expires', () => {
      store.setAuthenticated(user);
      store.setSessionExpired();

      expect(store.currentUser()).toBeNull();
      expect(store.roles()).toEqual([]);
      expect(store.permissions()).toEqual([]);
      expect(store.isSessionExpired()).toBe(true);
    });

    it('should not expose previous user attributes after a new login', () => {
      store.setAuthenticated(user);
      store.setLoggingOut();
      store.setUnauthenticated();
      store.setAuthenticating();

      const newUser: AuthUser = {
        ...user,
        id: 'user-456',
        username: 'inventory-manager',
        roles: ['INVENTORY_MANAGER'],
        permissions: ['inventory:write'],
      };

      expect(store.setAuthenticated(newUser)).toBe(true);

      expect(store.currentUser()?.id).toBe('user-456');
      expect(store.roles()).toEqual(['INVENTORY_MANAGER']);
      expect(store.permissions()).toEqual([
        'inventory:write',
      ]);
    });
  });
});
