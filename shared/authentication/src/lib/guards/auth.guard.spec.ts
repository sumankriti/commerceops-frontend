
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';

import type { Observable } from 'rxjs';
import type { AuthStatus } from '../contracts/auth-state';

import { AuthFacade } from '../facade/auth.facade';
import { RETURN_URL_CONFIG } from '../tokens/return-url-config.token';
import { authGuard } from './auth.guard';

describe('authGuard', () => {
  let router: Router;
  let generation: number;

  const status = signal<AuthStatus>('INITIALIZING');

  const mockAuthFacade = {
    status: status.asReadonly(),
    get sessionGeneration() {
      return generation;
    },
    login: jest.fn(),
    initialize: jest.fn(),
  };

  beforeEach(() => {
    jest.useFakeTimers();

    generation = 0;
    status.set('INITIALIZING');
    jest.clearAllMocks();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthFacade,
          useValue: mockAuthFacade,
        },
        {
          provide: RETURN_URL_CONFIG,
          useValue: { allowedRoutes: ['/dashboard', '/products'], ttlMs: 600_000 },
        },
      ],
    });

    router = TestBed.inject(Router);
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  function executeGuard(
    url = '/products/123',
  ): Observable<boolean | UrlTree> {
    return TestBed.runInInjectionContext(() =>
      authGuard(
        {} as ActivatedRouteSnapshot,
        { url } as RouterStateSnapshot,
      ),
    ) as Observable<boolean | UrlTree>;
  }

  function flushSignals(): void {
    TestBed.tick();
  }

  // TEST 1
  it('should allow authenticated navigation', () => {
    status.set('AUTHENTICATED');

    const result = jest.fn();

    executeGuard().subscribe(result);
    flushSignals();

    expect(result).toHaveBeenCalledWith(true);
  });

  // TEST 2
  it('should redirect unauthenticated users to login', () => {
    status.set('UNAUTHENTICATED');

    const result = jest.fn();

    executeGuard().subscribe(result);
    flushSignals();

    const tree = result.mock.calls[0][0] as UrlTree;

    expect(router.serializeUrl(tree))
      .toBe('/login?returnUrl=%2Fproducts%2F123');
  });

  // TEST 3
  it('should wait during initialization', () => {
    const result = jest.fn();

    const subscription =
      executeGuard().subscribe(result);

    flushSignals();

    expect(result).not.toHaveBeenCalled();

    subscription.unsubscribe();
  });

  // TEST 4
  it('should allow navigation after initialization succeeds', () => {
    const result = jest.fn();

    executeGuard().subscribe(result);
    flushSignals();

    expect(result).not.toHaveBeenCalled();

    status.set('AUTHENTICATED');
    flushSignals();

    expect(result).toHaveBeenCalledWith(true);
  });

  // TEST 5
  it('should redirect when initialization finds no session', () => {
    const result = jest.fn();

    executeGuard().subscribe(result);
    flushSignals();

    status.set('UNAUTHENTICATED');
    flushSignals();

    const tree = result.mock.calls[0][0] as UrlTree;

    expect(tree.queryParams['returnUrl'])
      .toBe('/products/123');
  });

  // TEST 6
  it('should redirect expired sessions to login', () => {
    status.set('SESSION_EXPIRED');

    const result = jest.fn();

    executeGuard().subscribe(result);
    flushSignals();

    const tree = result.mock.calls[0][0] as UrlTree;

    expect(router.serializeUrl(tree))
      .toBe('/login?returnUrl=%2Fproducts%2F123');
  });

  // TEST 7
  it('should reject navigation during authentication', () => {
    status.set('AUTHENTICATING');

    const result = jest.fn();

    executeGuard().subscribe(result);
    flushSignals();

    expect(result).toHaveBeenCalledWith(false);
  });

  // TEST 8
  it('should reject navigation during logout', () => {
    status.set('LOGGING_OUT');

    const result = jest.fn();

    executeGuard().subscribe(result);
    flushSignals();

    expect(result).toHaveBeenCalledWith(false);
  });

  // TEST 9
  it('should redirect authentication errors to recovery', () => {
    status.set('ERROR');

    const result = jest.fn();

    executeGuard().subscribe(result);
    flushSignals();

    const tree = result.mock.calls[0][0] as UrlTree;

    expect(router.serializeUrl(tree))
      .toBe('/auth-error');
  });

  // TEST 10
  it('should fail closed when initialization times out', () => {
    const result = jest.fn();

    executeGuard().subscribe(result);
    flushSignals();

    jest.advanceTimersByTime(15_000);

    const tree = result.mock.calls[0][0] as UrlTree;

    expect(router.serializeUrl(tree))
      .toBe('/auth-error');
  });

  // TEST 11
  it('should preserve query parameters and fragments', () => {
    status.set('UNAUTHENTICATED');

    const requestedUrl =
      '/products/123?tab=inventory#details';

    const result = jest.fn();

    executeGuard(requestedUrl).subscribe(result);
    flushSignals();

    const tree = result.mock.calls[0][0] as UrlTree;

    expect(tree.queryParams['returnUrl'])
      .toBe(requestedUrl);
  });

  // TEST 12
  it('should emit only one navigation decision', () => {
    status.set('AUTHENTICATED');

    const result = jest.fn();
    const complete = jest.fn();

    executeGuard().subscribe({
      next: result,
      complete,
    });

    flushSignals();

    status.set('UNAUTHENTICATED');
    flushSignals();

    expect(result).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  // TEST 13
  it('should not initiate login or initialization', () => {
    status.set('UNAUTHENTICATED');

    executeGuard().subscribe();
    flushSignals();

    expect(mockAuthFacade.login)
      .not.toHaveBeenCalled();

    expect(mockAuthFacade.initialize)
      .not.toHaveBeenCalled();
  });

  // TEST 14
  it('should cancel waiting when navigation is cancelled', () => {
    const result = jest.fn();

    const subscription =
      executeGuard().subscribe(result);

    flushSignals();

    subscription.unsubscribe();

    status.set('AUTHENTICATED');
    flushSignals();

    jest.advanceTimersByTime(15_000);

    expect(result).not.toHaveBeenCalled();
  });

  it.each([
    '/login?returnUrl=/products',
    '/products/../login',
    '//example.test/products',
    '/auth-integration',
  ])('omits an unsafe or ineligible return destination %s', destination => {
    status.set('UNAUTHENTICATED');
    const result = jest.fn();

    executeGuard(destination).subscribe(result);

    const tree = result.mock.calls[0][0] as UrlTree;
    expect(router.serializeUrl(tree)).toBe('/login');
  });

  it('rejects a pending navigation when a newer session authenticates', () => {
    const result = jest.fn();
    executeGuard().subscribe(result);
    flushSignals();

    generation++;
    status.set('AUTHENTICATED');
    flushSignals();

    expect(result).toHaveBeenCalledWith(false);
  });
});
