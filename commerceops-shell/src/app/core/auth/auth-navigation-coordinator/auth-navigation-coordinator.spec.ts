import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/core';

import {
  NavigationEnd,
  Router,
} from '@angular/router';

import { Subject } from 'rxjs';

import {
  AUTH_CONFIG,
  AuthFacade,
  ReturnUrlStorageService,
} from '@org/authentication';

import {
  AuthNavigationCoordinator,
} from './auth-navigation-coordinator';

describe('AuthNavigationCoordinator', () => {

  const STATE = 'a'.repeat(64);

  const CALLBACK_URL =
    `http://localhost:4200/?code=test-code&state=${STATE}`;

  let service: AuthNavigationCoordinator;

  let documentMock: {
    location: { href: string };
  };

  let routerEvents$: Subject<NavigationEnd>;

  let routerMock: {
    navigated: boolean;
    events: Subject<NavigationEnd>;
    navigateByUrl: jest.Mock;
  };

  let facadeMock: {
    initialize: jest.Mock;
    isAuthenticated: jest.Mock;
    hasValidatedCallback: jest.Mock;
    sessionGeneration: number;
  };

  let storageMock: {
    consumeForTransaction: jest.Mock;
    clear: jest.Mock;
  };

  let configMock: {
    provider: string;
    redirectUrl: string;
  };

  beforeEach(() => {

    documentMock = {
      location: {
        href: CALLBACK_URL,
      },
    };

    routerEvents$ = new Subject<NavigationEnd>();

    routerMock = {
      navigated: true,
      events: routerEvents$,
      navigateByUrl: jest.fn().mockResolvedValue(true),
    };

    facadeMock = {
      initialize: jest.fn().mockResolvedValue({
        status: 'AUTHENTICATED',
      }),
      isAuthenticated: jest.fn().mockReturnValue(true),
      hasValidatedCallback: jest.fn().mockReturnValue(true),
      sessionGeneration: 1,
    };

    storageMock = {
      consumeForTransaction: jest.fn()
        .mockReturnValue('/products'),

      clear: jest.fn().mockReturnValue(true),
    };

    configMock = {
      provider: 'OIDC',
      redirectUrl: 'http://localhost:4200/',
    };

    TestBed.configureTestingModule({
      providers: [
        {
          provide: DOCUMENT,
          useValue: documentMock,
        },
        {
          provide: Router,
          useValue: routerMock,
        },
        {
          provide: AuthFacade,
          useValue: facadeMock,
        },
        {
          provide: AUTH_CONFIG,
          useValue: configMock,
        },
        {
          provide: ReturnUrlStorageService,
          useValue: storageMock,
        },
      ],
    });

    service = TestBed.inject(
      AuthNavigationCoordinator,
    );
  });

  afterEach(() => {
    routerEvents$.complete();
  });

  // TEST 1
  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  // TEST 2
  it('should preserve the route during normal refresh', async () => {

    documentMock.location.href =
      'http://localhost:4200/products';

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(facadeMock.initialize)
      .toHaveBeenCalledTimes(1);

    expect(storageMock.consumeForTransaction)
      .not.toHaveBeenCalled();

    expect(routerMock.navigateByUrl)
      .not.toHaveBeenCalled();
  });

  // TEST 3
  it('should restore the transaction-matched return URL', async () => {

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(facadeMock.hasValidatedCallback)
      .toHaveBeenCalledWith(STATE, facadeMock.sessionGeneration);

    expect(storageMock.consumeForTransaction)
      .toHaveBeenCalledWith(STATE);

    expect(routerMock.navigateByUrl)
      .toHaveBeenCalledWith('/products', {
        replaceUrl: true,
      });
  });

  it('rejects an authenticated callback without validation evidence', async () => {
    facadeMock.hasValidatedCallback.mockReturnValue(false);

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(storageMock.clear).toHaveBeenCalledTimes(1);
    expect(storageMock.consumeForTransaction).not.toHaveBeenCalled();
    expect(routerMock.navigateByUrl).toHaveBeenCalledWith('/auth-error', {
      replaceUrl: true,
    });
  });

  it('rejects evidence that belongs to a different callback transaction', async () => {
    const otherState = 'b'.repeat(64);
    facadeMock.hasValidatedCallback.mockImplementation(
      (transactionState: string) => transactionState === otherState,
    );

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(facadeMock.hasValidatedCallback).toHaveBeenCalledWith(
      STATE,
      facadeMock.sessionGeneration,
    );
    expect(storageMock.consumeForTransaction).not.toHaveBeenCalled();
    expect(routerMock.navigateByUrl).toHaveBeenCalledWith('/auth-error', {
      replaceUrl: true,
    });
  });

  it('uses the captured callback transaction after SDK URL cleanup', async () => {
    facadeMock.initialize.mockImplementation(() => {
      documentMock.location.href = 'http://localhost:4200/';
      return Promise.resolve({ status: 'AUTHENTICATED' });
    });

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(facadeMock.hasValidatedCallback).toHaveBeenCalledWith(
      STATE,
      facadeMock.sessionGeneration,
    );
    expect(storageMock.consumeForTransaction).toHaveBeenCalledWith(STATE);
    expect(routerMock.navigateByUrl).toHaveBeenCalledWith('/products', {
      replaceUrl: true,
    });
  });

  // TEST 4
  it('should navigate to dashboard when return URL is unavailable', async () => {

    storageMock.consumeForTransaction
      .mockReturnValue(null);

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(routerMock.navigateByUrl)
      .toHaveBeenCalledWith('/dashboard', {
        replaceUrl: true,
      });
  });

  // TEST 5
  it('should reject an unauthenticated callback', async () => {

    facadeMock.initialize.mockResolvedValue({
      status: 'UNAUTHENTICATED',
    });

    facadeMock.isAuthenticated.mockReturnValue(false);

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(storageMock.clear).toHaveBeenCalled();

    expect(storageMock.consumeForTransaction)
      .not.toHaveBeenCalled();

    expect(routerMock.navigateByUrl)
      .toHaveBeenCalledWith('/auth-error', {
        replaceUrl: true,
      });
  });

  // TEST 6
  it('should reject a malformed callback', async () => {

    documentMock.location.href =
      'http://localhost:4200/?code=test-code';

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(storageMock.clear).toHaveBeenCalled();

    expect(storageMock.consumeForTransaction)
      .not.toHaveBeenCalled();

    expect(routerMock.navigateByUrl)
      .toHaveBeenCalledWith('/auth-error', {
        replaceUrl: true,
      });
  });

  // TEST 7
  it('should handle Keycloak error callbacks', async () => {

    documentMock.location.href =
      `http://localhost:4200/?error=access_denied&state=${STATE}`;

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(storageMock.clear).toHaveBeenCalled();

    expect(routerMock.navigateByUrl)
      .toHaveBeenCalledWith('/auth-error', {
        replaceUrl: true,
      });
  });

  // TEST 8
  it('should preserve single-flight initialization', async () => {

    const first = service.initialize();
    const second = service.initialize();

    expect(first).toBe(second);

    await Promise.all([first, second]);

    expect(facadeMock.initialize)
      .toHaveBeenCalledTimes(1);

    expect(storageMock.consumeForTransaction)
      .toHaveBeenCalledTimes(1);
  });

  // TEST 9
  it('should prevent duplicate navigation', async () => {

    await service.initialize();

    await Promise.all([
      service.navigateAfterBootstrap(),
      service.navigateAfterBootstrap(),
    ]);

    expect(routerMock.navigateByUrl)
      .toHaveBeenCalledTimes(1);
  });

  // TEST 10
  it('should wait for initial Angular navigation', async () => {

    routerMock.navigated = false;

    await service.initialize();

    const navigation =
      service.navigateAfterBootstrap();

    expect(routerMock.navigateByUrl)
      .not.toHaveBeenCalled();

    routerEvents$.next(
      new NavigationEnd(1, '/', '/dashboard'),
    );

    await navigation;

    expect(routerMock.navigateByUrl)
      .toHaveBeenCalledWith('/products', {
        replaceUrl: true,
      });
  });

  // TEST 11
  it('should ignore obsolete initialization results', async () => {

    facadeMock.initialize.mockImplementation(
      () => Promise.resolve().then(() => {

        facadeMock.sessionGeneration++;

        return {
          status: 'AUTHENTICATED',
        };
      }),
    );

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(storageMock.consumeForTransaction)
      .not.toHaveBeenCalled();

    expect(routerMock.navigateByUrl)
      .not.toHaveBeenCalled();
  });

  // TEST 12
  it('should prevent navigation after session invalidation', async () => {

    await service.initialize();

    facadeMock.sessionGeneration++;

    await service.navigateAfterBootstrap();

    expect(routerMock.navigateByUrl)
      .not.toHaveBeenCalled();
  });

  it('discards an accepted destination if the session changes while waiting for the router', async () => {
    routerMock.navigated = false;
    await service.initialize();

    const navigation = service.navigateAfterBootstrap();
    facadeMock.sessionGeneration++;
    routerEvents$.next(new NavigationEnd(1, '/', '/dashboard'));
    await navigation;

    expect(storageMock.consumeForTransaction).toHaveBeenCalledTimes(1);
    expect(routerMock.navigateByUrl).not.toHaveBeenCalled();
  });

  // TEST 13
  it('should prevent protected navigation when authentication is lost', async () => {

    await service.initialize();

    facadeMock.isAuthenticated.mockReturnValue(false);

    await service.navigateAfterBootstrap();

    expect(routerMock.navigateByUrl)
      .not.toHaveBeenCalled();
  });

  // TEST 14
  it('should handle router navigation failures safely', async () => {

    routerMock.navigateByUrl.mockRejectedValue(
      new Error('Navigation failed'),
    );

    await service.initialize();

    await expect(
      service.navigateAfterBootstrap(),
    ).resolves.toBeUndefined();

    expect(routerMock.navigateByUrl)
      .toHaveBeenCalledTimes(1);
  });

  // TEST 15
  it('should initialize legacy authentication without callback navigation', async () => {

    configMock.provider = 'LEGACY';

    await service.initialize();
    await service.navigateAfterBootstrap();

    expect(facadeMock.initialize)
      .toHaveBeenCalledTimes(1);

    expect(storageMock.consumeForTransaction)
      .not.toHaveBeenCalled();

    expect(routerMock.navigateByUrl)
      .not.toHaveBeenCalled();
  });
});
