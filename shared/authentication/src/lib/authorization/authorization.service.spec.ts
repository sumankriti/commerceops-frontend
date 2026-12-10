import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AuthFacade } from '../facade/auth.facade';

import { AuthorizationService } from './authorization.service';

import {
  PERMISSIONS,
  type Permission,
} from './authorization.permissions';

describe('AuthorizationService', () => {
  let service: AuthorizationService;

  const isAuthenticated = signal(false);

  const roles = signal<readonly string[]>([]);

  const permissions = signal<readonly string[]>([]);

  const mockAuthFacade = {
    isAuthenticated: isAuthenticated.asReadonly(),
    roles: roles.asReadonly(),
    permissions: permissions.asReadonly(),
  };

  beforeEach(() => {
    isAuthenticated.set(false);
    roles.set([]);
    permissions.set([]);

    TestBed.configureTestingModule({
      providers: [
        AuthorizationService,
        {
          provide: AuthFacade,
          useValue: mockAuthFacade,
        },
      ],
    });

    service = TestBed.inject(AuthorizationService);
  });

  // ==========================================
  // SERVICE INITIALIZATION
  // ==========================================

  // TEST 1
  it('should create the authorization service', () => {
    expect(service).toBeTruthy();
  });

  // ==========================================
  // ROLE VALIDATION
  // ==========================================

  // TEST 2
  it('should grant an assigned role', () => {
    isAuthenticated.set(true);
    roles.set(['ADMIN']);

    expect(service.hasRole('ADMIN')).toBe(true);
  });

  // TEST 3
  it('should deny an unassigned role', () => {
    isAuthenticated.set(true);
    roles.set(['VIEWER']);

    expect(service.hasRole('ADMIN')).toBe(false);
  });

  // TEST 4
  it('should deny roles for unauthenticated users', () => {
    roles.set(['ADMIN']);

    expect(service.hasRole('ADMIN')).toBe(false);
  });

  // TEST 5
  it('should perform case-sensitive role validation', () => {
    isAuthenticated.set(true);
    roles.set(['ADMIN']);

    expect(service.hasRole('admin')).toBe(false);
    expect(service.hasRole('ADMIN')).toBe(true);
  });

  // ==========================================
  // PERMISSION VALIDATION
  // ==========================================

  // TEST 6
  it('should grant an assigned permission', () => {
    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_VIEW)
    ).toBe(true);
  });

  // TEST 7
  it('should deny an unassigned permission', () => {
    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_DELETE)
    ).toBe(false);
  });

  // TEST 8
  it('should deny permissions for unauthenticated users', () => {
    permissions.set([
      PERMISSIONS.PRODUCT_DELETE,
    ]);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_DELETE)
    ).toBe(false);
  });

  // TEST 9
  it('should deny unknown application permissions', () => {
    isAuthenticated.set(true);

    permissions.set([
      'system:unknown',
    ]);

    expect(
      service.hasPermission(
        'system:unknown' as Permission
      )
    ).toBe(false);
  });

  // TEST 10
  it('should deny permissions when no permissions exist', () => {
    isAuthenticated.set(true);
    permissions.set([]);

    expect(
      service.hasPermission(PERMISSIONS.DASHBOARD_VIEW)
    ).toBe(false);
  });

  // ==========================================
  // ANY PERMISSION VALIDATION
  // ==========================================

  // TEST 11
  it('should grant access when at least one permission exists', () => {
    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    expect(
      service.hasAnyPermission([
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.PRODUCT_DELETE,
      ])
    ).toBe(true);
  });

  // TEST 12
  it('should deny access when none of the permissions exist', () => {
    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    expect(
      service.hasAnyPermission([
        PERMISSIONS.PRODUCT_CREATE,
        PERMISSIONS.PRODUCT_DELETE,
      ])
    ).toBe(false);
  });

  // TEST 13
  it('should deny any-permission checks for an empty array', () => {
    isAuthenticated.set(true);

    expect(
      service.hasAnyPermission([])
    ).toBe(false);
  });

  // TEST 14
  it('should deny any-permission checks for unauthenticated users', () => {
    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    expect(
      service.hasAnyPermission([
        PERMISSIONS.PRODUCT_VIEW,
      ])
    ).toBe(false);
  });

  // ==========================================
  // ALL PERMISSIONS VALIDATION
  // ==========================================

  // TEST 15
  it('should grant access when all permissions exist', () => {
    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
      PERMISSIONS.PRODUCT_UPDATE,
    ]);

    expect(
      service.hasAllPermissions([
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.PRODUCT_UPDATE,
      ])
    ).toBe(true);
  });

  // TEST 16
  it('should deny access when one required permission is missing', () => {
    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    expect(
      service.hasAllPermissions([
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.PRODUCT_DELETE,
      ])
    ).toBe(false);
  });

  // TEST 17
  it('should deny all-permissions checks for an empty array', () => {
    isAuthenticated.set(true);

    expect(
      service.hasAllPermissions([])
    ).toBe(false);
  });

  // TEST 18
  it('should deny all-permissions checks for unauthenticated users', () => {
    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
      PERMISSIONS.PRODUCT_UPDATE,
    ]);

    expect(
      service.hasAllPermissions([
        PERMISSIONS.PRODUCT_VIEW,
        PERMISSIONS.PRODUCT_UPDATE,
      ])
    ).toBe(false);
  });

  // ==========================================
  // REACTIVE AUTHORIZATION
  // ==========================================

  // TEST 19
  it('should grant permissions when authentication becomes active', () => {
    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_VIEW)
    ).toBe(false);

    isAuthenticated.set(true);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_VIEW)
    ).toBe(true);
  });

  // TEST 20
  it('should deny permissions immediately when authentication becomes inactive', () => {
    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_DELETE,
    ]);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_DELETE)
    ).toBe(true);

    isAuthenticated.set(false);

    // Deliberately retain stale permissions.

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_DELETE)
    ).toBe(false);
  });

  // TEST 21
  it('should react to newly assigned permissions', () => {
    isAuthenticated.set(true);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_CREATE)
    ).toBe(false);

    permissions.set([
      PERMISSIONS.PRODUCT_CREATE,
    ]);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_CREATE)
    ).toBe(true);
  });

  // TEST 22
  it('should react to removed permissions', () => {
    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_DELETE,
    ]);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_DELETE)
    ).toBe(true);

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_DELETE)
    ).toBe(false);
  });

  // TEST 23
  it('should react to role changes', () => {
    isAuthenticated.set(true);

    roles.set(['ADMIN']);

    expect(service.hasRole('ADMIN')).toBe(true);

    roles.set(['VIEWER']);

    expect(service.hasRole('ADMIN')).toBe(false);
    expect(service.hasRole('VIEWER')).toBe(true);
  });

  // ==========================================
  // SECURITY AND EDGE CASES
  // ==========================================

  // TEST 24
  it('should not automatically grant permissions to ADMIN', () => {
    isAuthenticated.set(true);

    roles.set(['ADMIN']);
    permissions.set([]);

    expect(service.hasRole('ADMIN')).toBe(true);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_DELETE)
    ).toBe(false);
  });

  // TEST 25
  it('should handle duplicate roles and permissions', () => {
    isAuthenticated.set(true);

    roles.set([
      'VIEWER',
      'VIEWER',
    ]);

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    expect(service.hasRole('VIEWER')).toBe(true);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_VIEW)
    ).toBe(true);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_DELETE)
    ).toBe(false);
  });

  // TEST 26
  it('should ignore unknown permissions while preserving valid permissions', () => {
    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
      'unknown:permission',
      'system:admin',
    ]);

    expect(
      service.hasPermission(PERMISSIONS.PRODUCT_VIEW)
    ).toBe(true);

    expect(
      service.hasPermission(
        'unknown:permission' as Permission
      )
    ).toBe(false);

    expect(
      service.hasPermission(
        'system:admin' as Permission
      )
    ).toBe(false);
  });

  // TEST 27
  it('should support reactive computed authorization consumers', () => {
    const canDeleteProduct = computed(() =>
      service.hasPermission(
        PERMISSIONS.PRODUCT_DELETE
      )
    );

    expect(canDeleteProduct()).toBe(false);

    isAuthenticated.set(true);

    permissions.set([
      PERMISSIONS.PRODUCT_DELETE,
    ]);

    expect(canDeleteProduct()).toBe(true);

    permissions.set([]);

    expect(canDeleteProduct()).toBe(false);

    permissions.set([
      PERMISSIONS.PRODUCT_DELETE,
    ]);

    expect(canDeleteProduct()).toBe(true);

    isAuthenticated.set(false);

    expect(canDeleteProduct()).toBe(false);
  });
});
