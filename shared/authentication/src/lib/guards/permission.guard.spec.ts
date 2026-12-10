import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import {
  Router,
  provideRouter,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
  type Route,
  type CanMatchFn,
  type UrlTree,
} from '@angular/router';

import {
  firstValueFrom,
  of,
  Subject,
  type Observable,
} from 'rxjs';

import {
  PERMISSIONS,
  type Permission,
} from '../authorization/authorization.permissions';

import {
  AuthorizationService,
} from '../authorization/authorization.service';
import { AuthFacade } from '../facade/auth.facade';

import {
  authGuard,
  authCanMatchGuard,
} from './auth.guard';

import {
  permissionCanActivateGuard,
  permissionCanMatchGuard,
} from './permission.guard';

jest.mock('./auth.guard', () => ({
  authGuard: jest.fn(),
  authCanMatchGuard: jest.fn(),
}));

describe('Permission Guards', () => {

  let router: Router;

  const mockAuthorizationService = {
    hasPermission: jest.fn(),
  };

  const mockAuthGuard = jest.mocked(authGuard);

  const mockAuthCanMatchGuard =
    jest.mocked(authCanMatchGuard);

  const route = {} as ActivatedRouteSnapshot;

  const state = {
    url: '/products',
  } as RouterStateSnapshot;

  const matchRoute: Route = {
    path: 'products',
  };

  beforeEach(() => {
    jest.resetAllMocks();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthFacade,
          useValue: {
            isAuthenticated: signal(true),
            sessionGeneration: 0,
          } satisfies Pick<AuthFacade, 'isAuthenticated' | 'sessionGeneration'>,
        },
        {
          provide: AuthorizationService,
          useValue: mockAuthorizationService,
        },
      ],
    });

    router = TestBed.inject(Router);

    mockAuthGuard.mockReturnValue(of(true));

    mockAuthCanMatchGuard.mockReturnValue(of(true));

    mockAuthorizationService.hasPermission
      .mockReturnValue(false);
  });

  function runCanActivate(
    permission: Permission = PERMISSIONS.PRODUCT_VIEW,
  ): Observable<boolean | UrlTree> {

    return TestBed.runInInjectionContext(() =>
      permissionCanActivateGuard(permission)(
        route,
        state,
      )
    ) as Observable<boolean | UrlTree>;
  }

  function runCanMatch(
    permission: Permission = PERMISSIONS.PRODUCT_VIEW,
  ): Observable<boolean | UrlTree> {

    return TestBed.runInInjectionContext(() =>
      permissionCanMatchGuard(permission)(
        matchRoute,
        [],
        {} as Parameters<CanMatchFn>[2],
      )
    ) as Observable<boolean | UrlTree>;
  }

  // ==========================================
  // CAN ACTIVATE GUARD
  // ==========================================

  // TEST 1
  it('should allow activation when permission is granted', async () => {

    mockAuthorizationService.hasPermission
      .mockReturnValue(true);

    const result = await firstValueFrom(
      runCanActivate()
    );

    expect(result).toBe(true);

    expect(
      mockAuthorizationService.hasPermission
    ).toHaveBeenCalledWith(
      PERMISSIONS.PRODUCT_VIEW
    );
  });

  // TEST 2
  it('should redirect to access denied when permission is missing', async () => {

    const result = await firstValueFrom(
      runCanActivate()
    );

    expect(result).toEqual(
      router.createUrlTree(['/access-denied'])
    );
  });

  // TEST 3
  it('should preserve login redirect from authentication guard', async () => {

    const loginUrl = router.createUrlTree(
      ['/login'],
      {
        queryParams: {
          returnUrl: '/products',
        },
      },
    );

    mockAuthGuard.mockReturnValue(of(loginUrl));

    const result = await firstValueFrom(
      runCanActivate()
    );

    expect(result).toBe(loginUrl);

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // TEST 4
  it('should preserve authentication error redirect', async () => {

    const errorUrl = router.createUrlTree(
      ['/auth-error']
    );

    mockAuthGuard.mockReturnValue(of(errorUrl));

    const result = await firstValueFrom(
      runCanActivate()
    );

    expect(result).toBe(errorUrl);

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // TEST 5
  it('should preserve authentication navigation cancellation', async () => {

    mockAuthGuard.mockReturnValue(of(false));

    const result = await firstValueFrom(
      runCanActivate()
    );

    expect(result).toBe(false);

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // TEST 6
  it('should reject an unknown permission configuration', async () => {

    mockAuthorizationService.hasPermission
      .mockReturnValue(true);

    const result = await firstValueFrom(
      runCanActivate(
        'unknown:permission' as Permission
      )
    );

    expect(result).toEqual(
      router.createUrlTree(['/access-denied'])
    );

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // TEST 7
  it('should wait for authentication before evaluating permissions', async () => {

    const authDecision$ =
      new Subject<boolean | UrlTree>();

    mockAuthGuard.mockReturnValue(authDecision$);

    mockAuthorizationService.hasPermission
      .mockReturnValue(true);

    const resultPromise = firstValueFrom(
      runCanActivate()
    );

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();

    authDecision$.next(true);

    expect(await resultPromise).toBe(true);

    expect(
      mockAuthorizationService.hasPermission
    ).toHaveBeenCalledTimes(1);
  });

  // TEST 8
  it('should deny access when permission is removed while waiting for authentication', async () => {

    const authDecision$ =
      new Subject<boolean | UrlTree>();

    mockAuthGuard.mockReturnValue(authDecision$);

    mockAuthorizationService.hasPermission
      .mockReturnValue(true);

    const resultPromise = firstValueFrom(
      runCanActivate()
    );

    mockAuthorizationService.hasPermission
      .mockReturnValue(false);

    authDecision$.next(true);

    expect(await resultPromise).toEqual(
      router.createUrlTree(['/access-denied'])
    );
  });

  // ==========================================
  // CAN MATCH GUARD
  // ==========================================

  // TEST 9
  it('should allow route matching when permission is granted', async () => {

    mockAuthorizationService.hasPermission
      .mockReturnValue(true);

    const result = await firstValueFrom(
      runCanMatch()
    );

    expect(result).toBe(true);
  });

  // TEST 10
  it('should redirect unauthorized route matching to access denied', async () => {

    const result = await firstValueFrom(
      runCanMatch()
    );

    expect(result).toEqual(
      router.createUrlTree(['/access-denied'])
    );
  });

  // TEST 11
  it('should preserve login redirect during route matching', async () => {

    const loginUrl = router.createUrlTree(
      ['/login'],
      {
        queryParams: {
          returnUrl: '/products',
        },
      },
    );

    mockAuthCanMatchGuard
      .mockReturnValue(of(loginUrl));

    const result = await firstValueFrom(
      runCanMatch()
    );

    expect(result).toBe(loginUrl);

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // TEST 12
  it('should preserve authentication error during route matching', async () => {

    const errorUrl = router.createUrlTree(
      ['/auth-error']
    );

    mockAuthCanMatchGuard
      .mockReturnValue(of(errorUrl));

    const result = await firstValueFrom(
      runCanMatch()
    );

    expect(result).toBe(errorUrl);

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // TEST 13
  it('should preserve route matching cancellation', async () => {

    mockAuthCanMatchGuard
      .mockReturnValue(of(false));

    const result = await firstValueFrom(
      runCanMatch()
    );

    expect(result).toBe(false);

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // TEST 14
  it('should reject unknown permissions during route matching', async () => {

    mockAuthorizationService.hasPermission
      .mockReturnValue(true);

    const result = await firstValueFrom(
      runCanMatch(
        'unknown:permission' as Permission
      )
    );

    expect(result).toEqual(
      router.createUrlTree(['/access-denied'])
    );

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // TEST 15
  it('should wait for authentication before matching a protected route', async () => {

    const authDecision$ =
      new Subject<boolean | UrlTree>();

    mockAuthCanMatchGuard
      .mockReturnValue(authDecision$);

    mockAuthorizationService.hasPermission
      .mockReturnValue(true);

    const resultPromise = firstValueFrom(
      runCanMatch()
    );

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();

    authDecision$.next(true);

    expect(await resultPromise).toBe(true);

    expect(
      mockAuthorizationService.hasPermission
    ).toHaveBeenCalledTimes(1);
  });

  // TEST 16
  it('should not evaluate permissions when pending authentication is cancelled', async () => {

    const authDecision$ =
      new Subject<boolean | UrlTree>();

    mockAuthCanMatchGuard
      .mockReturnValue(authDecision$);

    const resultPromise = firstValueFrom(
      runCanMatch()
    );

    authDecision$.next(false);

    expect(await resultPromise).toBe(false);

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // ==========================================
  // SECURITY AND NAVIGATION RACES
  // ==========================================

  // TEST 17
  it('should recheck permission between route matching and activation', async () => {

    mockAuthorizationService.hasPermission
      .mockReturnValue(true);

    expect(
      await firstValueFrom(runCanMatch())
    ).toBe(true);

    // Permission revoked before route activation.

    mockAuthorizationService.hasPermission
      .mockReturnValue(false);

    expect(
      await firstValueFrom(runCanActivate())
    ).toEqual(
      router.createUrlTree(['/access-denied'])
    );
  });

  // TEST 18
  it('should unsubscribe from pending authentication when navigation is cancelled', () => {

    const authDecision$ =
      new Subject<boolean | UrlTree>();

    mockAuthCanMatchGuard
      .mockReturnValue(authDecision$);

    const subscriber = jest.fn();

    const subscription =
      runCanMatch().subscribe(subscriber);

    expect(authDecision$.observed).toBe(true);

    subscription.unsubscribe();

    expect(authDecision$.observed).toBe(false);

    authDecision$.next(true);

    expect(subscriber).not.toHaveBeenCalled();

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });

  // TEST 19
  it('should evaluate the permission configured for each route', async () => {

    mockAuthorizationService.hasPermission
      .mockImplementation(
        permission =>
          permission === PERMISSIONS.DASHBOARD_VIEW
      );

    expect(
      await firstValueFrom(
        runCanActivate(PERMISSIONS.DASHBOARD_VIEW)
      )
    ).toBe(true);

    expect(
      await firstValueFrom(
        runCanActivate(PERMISSIONS.PRODUCT_VIEW)
      )
    ).toEqual(
      router.createUrlTree(['/access-denied'])
    );
  });

  // TEST 20
  it('should preserve session-generation cancellation before checking permissions', async () => {

    mockAuthCanMatchGuard
      .mockReturnValue(of(false));

    mockAuthorizationService.hasPermission
      .mockReturnValue(true);

    expect(
      await firstValueFrom(runCanMatch())
    ).toBe(false);

    expect(
      mockAuthorizationService.hasPermission
    ).not.toHaveBeenCalled();
  });
});
