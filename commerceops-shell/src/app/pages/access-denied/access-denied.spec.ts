import { signal } from '@angular/core';

import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';

import {
  provideRouter,
  Router,
} from '@angular/router';

import {
  AuthFacade,
  AuthorizationService,
  PERMISSIONS,
  type Permission,
} from '@org/authentication';

import { AccessDenied } from './access-denied';

describe('AccessDenied', () => {

  let fixture: ComponentFixture<AccessDenied>;

  let component: AccessDenied;

  const permissions =
    signal<readonly Permission[]>([]);

  const isAuthenticated = signal(true);

  const mockAuthFacade = {
    isAuthenticated,
    logout: jest.fn(),
  };

  const mockAuthorizationService = {
    hasPermission: (permission: Permission) =>
      permissions().includes(permission),
  };

  beforeEach(async () => {

    jest.resetAllMocks();

    permissions.set([]);
    isAuthenticated.set(true);

    mockAuthFacade.logout.mockImplementation(
      async () => {
        isAuthenticated.set(false);
      }
    );

    await TestBed.configureTestingModule({
      imports: [AccessDenied],
      providers: [
        provideRouter([]),
        {
          provide: AuthFacade,
          useValue: mockAuthFacade,
        },
        {
          provide: AuthorizationService,
          useValue: mockAuthorizationService,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AccessDenied);

    component = fixture.componentInstance;

    jest.spyOn(
      TestBed.inject(Router),
      'navigate',
    ).mockResolvedValue(true);

    fixture.detectChanges();
  });

  // TEST 1
  it('should create the access denied page', () => {
    expect(component).toBeTruthy();
  });

  // TEST 2
  it('should display the access denied message', () => {
    expect(fixture.nativeElement.textContent)
      .toContain('Access Denied');
  });

  // TEST 3
  it('should hide dashboard navigation without permission', () => {
    expect(
      fixture.nativeElement.querySelector(
        'a[href="/dashboard"]'
      )
    ).toBeNull();
  });

  // TEST 4
  it('should display dashboard navigation with permission', () => {

    permissions.set([
      PERMISSIONS.DASHBOARD_VIEW,
    ]);

    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector(
        'a[href="/dashboard"]'
      )
    ).not.toBeNull();
  });

  // TEST 5
  it('should display products navigation with permission', () => {

    permissions.set([
      PERMISSIONS.PRODUCT_VIEW,
    ]);

    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector(
        'a[href="/products"]'
      )
    ).not.toBeNull();
  });

  // TEST 6
  it('should hide dashboard navigation when permission is revoked', () => {

    permissions.set([
      PERMISSIONS.DASHBOARD_VIEW,
    ]);

    fixture.detectChanges();

    expect(component.canViewDashboard()).toBe(true);

    permissions.set([]);

    fixture.detectChanges();

    expect(component.canViewDashboard()).toBe(false);

    expect(
      fixture.nativeElement.querySelector(
        'a[href="/dashboard"]'
      )
    ).toBeNull();
  });

  // TEST 7
  it('should allow users without permissions to sign out', () => {

    expect(
      fixture.nativeElement.querySelector('button')
    ).not.toBeNull();

    expect(component.canViewDashboard()).toBe(false);

    expect(component.canViewProducts()).toBe(false);
  });

  // TEST 8
  it('should invoke logout and navigate to login', async () => {

    await component.signOut();

    expect(
      mockAuthFacade.logout
    ).toHaveBeenCalledTimes(1);

    expect(
      TestBed.inject(Router).navigate
    ).toHaveBeenCalledWith(
      ['/login'],
      { replaceUrl: true },
    );

    expect(component.signingOut()).toBe(false);
  });

  // TEST 9
  it('should prevent duplicate logout requests', async () => {

    let completeLogout!: () => void;

    mockAuthFacade.logout.mockReturnValue(
      new Promise<void>(resolve => {
        completeLogout = () => {
          isAuthenticated.set(false);
          resolve();
        };
      })
    );

    const firstLogout = component.signOut();

    expect(component.signingOut()).toBe(true);

    await component.signOut();

    expect(
      mockAuthFacade.logout
    ).toHaveBeenCalledTimes(1);

    completeLogout();

    await firstLogout;

    expect(component.signingOut()).toBe(false);
  });

  // TEST 10
  it('should display a safe message when logout fails', async () => {

    mockAuthFacade.logout.mockRejectedValue(
      new Error('Internal provider failure')
    );

    await component.signOut();

    fixture.detectChanges();

    expect(component.logoutFailed()).toBe(true);

    expect(component.signingOut()).toBe(false);

    expect(
      fixture.nativeElement.querySelector(
        '[role="alert"]'
      )?.textContent
    ).toContain('Unable to complete sign out');

    expect(
      fixture.nativeElement.textContent
    ).not.toContain('Internal provider failure');

    expect(
      TestBed.inject(Router).navigate
    ).not.toHaveBeenCalled();
  });

  // TEST 11
  it('should not navigate to login if logout leaves the user authenticated', async () => {

    mockAuthFacade.logout.mockResolvedValue(undefined);

    await component.signOut();

    expect(component.logoutFailed()).toBe(true);

    expect(
      TestBed.inject(Router).navigate
    ).not.toHaveBeenCalled();
  });
});
