
import { loadRemoteModule } from '@angular-architects/native-federation';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GuardsCheckEnd, GuardsCheckStart, NavigationStart, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AUTH_STRATEGY,
  AuthFacade,
  AuthorizationService,
  Permission,
  PERMISSIONS,
  RETURN_URL_CONFIG,
  ReturnUrlStorageService,
  type AuthStrategy,
} from '@org/authentication';
import { EMPTY, filter, firstValueFrom } from 'rxjs';

import { appRoutes } from './app.routes';
import { ShellLayout } from './core/layout/shell-layout';
import { AuthError } from './pages/auth-error/auth-error';
import { Login } from './pages/login/login';
import { RemoteUnavailable } from './pages/remote-unavailable';


@Component({
  selector: 'co-mock-products-page',
  template: '',
})
class MockProductsPage {}

jest.mock('@angular-architects/native-federation', () => ({
  loadRemoteModule: jest.fn(),
}));

const mockedLoadRemoteModule = jest.mocked(loadRemoteModule);


describe('Products MFE routing', () => {
  const getProductsLoader = () => {
    const shellRoute = appRoutes.find(route => route.path === '');
    const productsRoute = shellRoute?.children?.find(
      route => route.path === 'products'
    );

    if (!productsRoute?.loadComponent) {
      throw new Error('Products route loader not found');
    }

    return productsRoute.loadComponent;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthFacade,
          useValue: {
            isAuthenticated: () => true,
            sessionGeneration: 1,
            permissions: signal([PERMISSIONS.PRODUCT_VIEW]),
          },
        },
      ],
    });
  });

  it('loads ProductsPage when remote succeeds', async () => {
    mockedLoadRemoteModule.mockResolvedValue({
      ProductsPage: MockProductsPage,
    });

    const component = await TestBed.runInInjectionContext(getProductsLoader());

    expect(mockedLoadRemoteModule).toHaveBeenCalledWith(
      'commerceops-products',
      './ProductsPage'
    );
    expect(component).toBe(MockProductsPage);
  });

  it('loads fallback when remote fails', async () => {
    const error = new Error('Remote unavailable');
    const consoleSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    try {
      mockedLoadRemoteModule.mockRejectedValue(error);

      const component = await TestBed.runInInjectionContext(getProductsLoader());

      expect(component).toBe(RemoteUnavailable);
      expect(consoleSpy).toHaveBeenCalledWith(
        'Products MFE failed:',
        error
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('loads fallback when ProductsPage export is missing', async () => {
    const consoleSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    try {
      mockedLoadRemoteModule.mockResolvedValue({});

      const component = await TestBed.runInInjectionContext(getProductsLoader());

      expect(component).toBe(RemoteUnavailable);
      expect(consoleSpy).toHaveBeenCalledWith(
        'Products MFE failed:',
        expect.objectContaining({
          message: 'ProductsPage export is missing',
        })
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  // ADD THIS — Verify shell lazy loading
it('should lazy-load ShellLayout', async () => {
  const shellRoute = appRoutes.find(
    route => route.path === ''
  );

  expect(shellRoute?.loadComponent).toBeDefined();

  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const component = await shellRoute!.loadComponent!();

  const { ShellLayout } = await import(
    './core/layout/shell-layout'
  );

  expect(component).toBe(ShellLayout);
});

// ADD THIS — Verify dashboard lazy loading
it('should lazy-load Dashboard', async () => {
  const shellRoute = appRoutes.find(
    route => route.path === ''
  );

  const dashboardRoute = shellRoute?.children?.find(
    route => route.path === 'dashboard'
  );

  expect(dashboardRoute?.loadComponent).toBeDefined();

  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const component = await dashboardRoute!.loadComponent!();

  const { Dashboard } = await import('./pages/dashboard');

  expect(component).toBe(Dashboard);
});
});

describe('authentication in the actual shell router', () => {
  type AuthState = Awaited<ReturnType<AuthStrategy['initialize']>>;

  const authenticated: AuthState = {
    status: 'AUTHENTICATED',
    user: {
      id: 'viewer',
      issuer: 'https://identity.example.test',
      username: 'viewer',
      displayName: 'Commerce Viewer',
      email: 'viewer@example.test',
      provider: 'OIDC',
      roles: ['VIEWER'],
      permissions: [PERMISSIONS.DASHBOARD_VIEW, PERMISSIONS.PRODUCT_VIEW],
    },
  };

  let strategy: jest.Mocked<AuthStrategy>;
  let facade: AuthFacade;
  let router: Router;
  let harness: RouterTestingHarness;
  let returnUrlStorage: ReturnUrlStorageService;

  beforeEach(async () => {
    mockedLoadRemoteModule.mockReset().mockResolvedValue({ ProductsPage: MockProductsPage });
    strategy = {
      provider: 'OIDC',
      lifecycleEvents$: EMPTY,
      initialize: jest.fn().mockResolvedValue({ status: 'UNAUTHENTICATED' }),
      login: jest.fn().mockResolvedValue(undefined),
      logout: jest.fn().mockResolvedValue(undefined),
      getAccessToken: jest.fn().mockResolvedValue(null),
      refreshAccessToken: jest.fn().mockResolvedValue(null),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes),
        { provide: AUTH_STRATEGY, useValue: strategy },
        { provide: RETURN_URL_CONFIG, useValue: { allowedRoutes: ['/dashboard', '/products'], ttlMs: 60_000 } },
      ],
    });

    facade = TestBed.inject(AuthFacade);
    router = TestBed.inject(Router);
    returnUrlStorage = TestBed.inject(ReturnUrlStorageService);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    returnUrlStorage.clear();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  function returnUrlFromLogin(): string | undefined {
    return router.parseUrl(router.url).queryParams['returnUrl'];
  }

  async function authenticate(
    permissions: readonly Permission[] = [
      PERMISSIONS.DASHBOARD_VIEW,
      PERMISSIONS.PRODUCT_VIEW,
    ],
  ): Promise<void> {

    if (authenticated.status !== 'AUTHENTICATED') {
      throw new Error(
        'Invalid authenticated test fixture'
      );
    }

    strategy.initialize.mockResolvedValue({
      ...authenticated,
      user: {
        ...authenticated.user,
        permissions: [...permissions],
      },
    });

    await facade.initialize();
  }

  function defer<T>(): { resolve: (value: T) => void; promise: Promise<T> } {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(complete => { resolve = complete; });
    return { resolve, promise };
  }

  it('keeps login public during initialization', async () => {
    await harness.navigateByUrl('/login', Login);

    expect(facade.status()).toBe('INITIALIZING');
    expect(router.url).toBe('/login');
    expect(strategy.initialize).not.toHaveBeenCalled();
  });

  it('keeps auth-error public during initialization', async () => {
    await harness.navigateByUrl('/auth-error', AuthError);

    expect(facade.status()).toBe('INITIALIZING');
    expect(router.url).toBe('/auth-error');
    expect(strategy.initialize).not.toHaveBeenCalled();
  });

  it.each(['/dashboard', '/products'])('redirects unauthenticated navigation to %s to login', async destination => {
    await facade.initialize();

    await harness.navigateByUrl(destination, Login);

    expect(returnUrlFromLogin()).toBe(destination);
    expect(harness.routeNativeElement?.querySelector('co-shell-layout')).toBeNull();
    expect(mockedLoadRemoteModule).not.toHaveBeenCalled();
  });

  it('renders dashboard and products for an authenticated user', async () => {
    await authenticate();

    await harness.navigateByUrl('/dashboard', ShellLayout);
    expect(harness.routeNativeElement?.querySelector('co-dashboard')).not.toBeNull();
    expect(mockedLoadRemoteModule).not.toHaveBeenCalled();

    await harness.navigateByUrl('/products', ShellLayout);
    expect(harness.routeNativeElement?.querySelector('co-mock-products-page')).not.toBeNull();
    expect(mockedLoadRemoteModule).toHaveBeenCalledTimes(1);
  });

  it('waits for initialization before loading products', async () => {
    const session = defer<AuthState>();
    strategy.initialize.mockReturnValue(session.promise);
    const initialization = facade.initialize();
    const started = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationStart)));
    const navigation = harness.navigateByUrl('/products', ShellLayout);
    await started;
    await new Promise<void>(resolve => setTimeout(resolve, 0));

    expect(facade.status()).toBe('INITIALIZING');
    expect(router.currentNavigation()?.initialUrl.toString()).toBe('/products');
    expect(mockedLoadRemoteModule).not.toHaveBeenCalled();

    session.resolve(authenticated);
    await initialization;
    await navigation;

    expect(router.url).toBe('/products');
    expect(mockedLoadRemoteModule).toHaveBeenCalledTimes(1);
  });

  it('redirects a protected navigation to auth-error at the initialization timeout', async () => {
    jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'requestAnimationFrame'] });
    const started = firstValueFrom(router.events.pipe(filter(event => event instanceof GuardsCheckStart)));
    const navigation = harness.navigateByUrl('/dashboard', AuthError);
    await started;

    await jest.advanceTimersByTimeAsync(14_999);
    expect(router.url).toBe('/');

    await jest.advanceTimersByTimeAsync(1);
    await navigation;

    expect(router.url).toBe('/auth-error');
    expect(mockedLoadRemoteModule).not.toHaveBeenCalled();
  });

  it('denies navigation between shell children after session expiry', async () => {
    await authenticate();
    await harness.navigateByUrl('/products', ShellLayout);
    expect(facade.expireSession(facade.sessionGeneration)).toBe(true);

    await harness.navigateByUrl('/dashboard', Login);

    expect(returnUrlFromLogin()).toBe('/dashboard');
    expect(mockedLoadRemoteModule).toHaveBeenCalledTimes(1);
  });

  it('rechecks authentication on a query and fragment change within the dashboard', async () => {
    await authenticate();
    await harness.navigateByUrl('/dashboard?view=first', ShellLayout);
    expect(facade.expireSession(facade.sessionGeneration)).toBe(true);

    await harness.navigateByUrl('/dashboard?view=second#summary', Login);

    expect(returnUrlFromLogin()).toBe('/dashboard?view=second#summary');
  });

  it('redirects an authentication error to the public error page before loading the remote', async () => {
    strategy.initialize.mockResolvedValue({ status: 'ERROR', errorCode: 'AUTH_INITIALIZATION_FAILED' });
    await facade.initialize();

    await harness.navigateByUrl('/products', AuthError);

    expect(router.url).toBe('/auth-error');
    expect(mockedLoadRemoteModule).not.toHaveBeenCalled();
  });

  it('preserves a products deep link through the login router and transaction-bound storage', async () => {
    await facade.initialize();
    const destination = '/products?search=red%20shoes&tag=sale&tag=in-stock#inventory';

    await harness.navigateByUrl(destination, Login);

    expect(returnUrlFromLogin()).toBe(destination);
    const signIn = harness.routeNativeElement?.querySelector('button');
    expect(signIn).toBeInstanceOf(HTMLButtonElement);
    signIn?.click();
    await harness.fixture.whenStable();

    const transactionState = 'a'.repeat(64);
    expect(strategy.login).toHaveBeenCalledTimes(1);
    expect(returnUrlStorage.bindTransaction(transactionState)).toBe(true);
    expect(returnUrlStorage.consumeForTransaction(transactionState)).toBe(destination);
    expect(mockedLoadRemoteModule).not.toHaveBeenCalled();
  });

  it.each(['/login?returnUrl=%2Fdashboard', '/auth-error', 'https://outside.example.test'])('discards %s as an unsafe return destination', async destination => {
    await facade.initialize();
    const url = router.serializeUrl(router.createUrlTree(['/login'], { queryParams: { returnUrl: destination } }));
    await harness.navigateByUrl(url, Login);

    const signIn = harness.routeNativeElement?.querySelector('button');
    expect(signIn).toBeInstanceOf(HTMLButtonElement);
    signIn?.click();
    await harness.fixture.whenStable();

    expect(strategy.login).toHaveBeenCalledTimes(1);
    expect(returnUrlStorage.bindTransaction('a'.repeat(64))).toBe(false);
    expect(router.url).toBe(url);
  });

  it('follows the wildcard redirect to login once', async () => {
    await facade.initialize();
    const urls: string[] = [];
    const subscription = router.events.pipe(filter(event => event instanceof NavigationStart))
      .subscribe(event => urls.push(event.url));
    try {
      await harness.navigateByUrl('/not-a-shell-route', Login);

      expect(urls).toEqual(['/not-a-shell-route', '/login?returnUrl=%2Fdashboard']);
      expect(mockedLoadRemoteModule).not.toHaveBeenCalled();
    } finally {
      subscription.unsubscribe();
    }
  });

  it('renders the remote-unavailable fallback for an authenticated user', async () => {
    await authenticate();
    const error = new Error('Remote unavailable');
    mockedLoadRemoteModule.mockRejectedValue(error);
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await harness.navigateByUrl('/products', ShellLayout);

    expect(router.url).toBe('/products');
    expect(harness.routeNativeElement?.querySelector('co-remote-unavailable')).not.toBeNull();
    expect(consoleSpy).toHaveBeenCalledWith('Products MFE failed:', error);
  });

  it('cancels a pending products navigation when logout supersedes initialization', async () => {
    const session = defer<AuthState>();
    const logout = defer<void>();
    strategy.initialize.mockReturnValue(session.promise);
    strategy.logout.mockReturnValue(logout.promise);
    const initialization = facade.initialize();
    const started = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationStart)));
    const navigation = router.navigateByUrl('/products');
    await started;
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    expect(router.currentNavigation()?.initialUrl.toString()).toBe('/products');

    const signingOut = facade.logout();
    session.resolve(authenticated);
    await initialization;

    expect(facade.status()).toBe('LOGGING_OUT');
    expect(await navigation).toBe(false);
    expect(router.url).toBe('/');
    expect(mockedLoadRemoteModule).not.toHaveBeenCalled();

    logout.resolve(undefined);
    await signingOut;
    expect(facade.status()).toBe('UNAUTHENTICATED');
  });

  it('checks for logout after guards pass and before calling the products loader', async () => {
    await authenticate();
    let signingOut: Promise<void> | undefined;
    const subscription = router.events.pipe(filter(event => event instanceof GuardsCheckEnd))
      .subscribe(event => {
        if (event.shouldActivate && event.urlAfterRedirects === '/products') {
          signingOut = facade.logout();
        }
      });
    try {
      expect(await router.navigateByUrl('/products')).toBe(false);
      expect(signingOut).toBeDefined();
      await signingOut;

      expect(router.url).toBe('/');
      expect(mockedLoadRemoteModule).not.toHaveBeenCalled();
    } finally {
      subscription.unsubscribe();
    }
  });

  it('cancels protected dashboard navigation while its lazy component is pending at logout', async () => {
    await authenticate();
    const { Dashboard } = await import('./pages/dashboard');
    const loaded = defer<typeof Dashboard>();
    const started = defer<void>();
    const dashboard = router.config.find(route => route.path === '')?.children
      ?.find(route => route.path === 'dashboard');
    if (!dashboard) throw new Error('Dashboard route not found');
    dashboard.loadComponent = () => {
      started.resolve(undefined);
      return loaded.promise;
    };

    const navigation = router.navigateByUrl('/dashboard');
    await started.promise;
    await facade.logout();

    try {
      expect(await navigation).toBe(false);
      expect(router.url).toBe('/');
    } finally {
      loaded.resolve(Dashboard);
    }
  });

  it('cancels activation when logout occurs during a pending products load', async () => {
    await authenticate();
    const response = defer<{ ProductsPage: typeof MockProductsPage }>();
    const started = defer<void>();
    mockedLoadRemoteModule.mockImplementationOnce(() => {
      started.resolve(undefined);
      return response.promise;
    });

    const navigation = router.navigateByUrl('/products');
    await started.promise;
    await facade.logout();
    response.resolve({ ProductsPage: MockProductsPage });

    expect(await navigation).toBe(false);
    expect(router.url).toBe('/');
    expect(harness.routeNativeElement).toBeNull();

    await authenticate();
    await harness.navigateByUrl('/products', ShellLayout);
    expect(harness.routeNativeElement?.querySelector('co-mock-products-page')).not.toBeNull();
  });
  describe('authentication in the actual shell router', () => {

    it('denies dashboard access without dashboard:view permission', async () => {

      await authenticate([
        PERMISSIONS.PRODUCT_VIEW,
      ]);

      await harness.navigateByUrl(
        '/dashboard',
        ShellLayout,
      );

      expect(router.url).toBe('/access-denied');

      expect(
        harness.routeNativeElement?.querySelector(
          'co-access-denied'
        )
      ).not.toBeNull();

      expect(
        harness.routeNativeElement?.querySelector(
          'co-dashboard'
        )
      ).toBeNull();

      expect(facade.isAuthenticated()).toBe(true);
    });

    it('denies products access without invoking the remote loader', async () => {

      await authenticate([
        PERMISSIONS.DASHBOARD_VIEW,
      ]);

      await harness.navigateByUrl(
        '/products',
        ShellLayout,
      );

      expect(router.url).toBe('/access-denied');

      expect(
        mockedLoadRemoteModule
      ).not.toHaveBeenCalled();

      expect(
        harness.routeNativeElement?.querySelector(
          'co-mock-products-page'
        )
      ).toBeNull();

      expect(facade.isAuthenticated()).toBe(true);
    });

    it('denies an unauthorized products deep link before remote loading', async () => {

      await authenticate([
        PERMISSIONS.DASHBOARD_VIEW,
      ]);

      await harness.navigateByUrl(
        '/products?category=electronics#details',
        ShellLayout,
      );

      expect(router.url).toBe('/access-denied');

      expect(
        mockedLoadRemoteModule
      ).not.toHaveBeenCalled();
    });

    it('allows products access without dashboard permission', async () => {

      await authenticate([
        PERMISSIONS.PRODUCT_VIEW,
      ]);

      await harness.navigateByUrl(
        '/products',
        ShellLayout,
      );

      expect(router.url).toBe('/products');

      expect(
        harness.routeNativeElement?.querySelector(
          'co-mock-products-page'
        )
      ).not.toBeNull();

      expect(
        mockedLoadRemoteModule
      ).toHaveBeenCalledTimes(1);
    });

    it('allows authenticated users without permissions to access the access denied page', async () => {

      await authenticate([]);

      await harness.navigateByUrl(
        '/access-denied',
        ShellLayout,
      );

      expect(router.url).toBe('/access-denied');

      expect(
        harness.routeNativeElement?.querySelector(
          'co-access-denied'
        )
      ).not.toBeNull();

      expect(facade.isAuthenticated()).toBe(true);

      expect(
        mockedLoadRemoteModule
      ).not.toHaveBeenCalled();
    });

    it('redirects unauthenticated access denied navigation to login', async () => {

      await facade.initialize();

      await harness.navigateByUrl(
        '/access-denied',
        Login,
      );

      expect(router.url).toBe('/login');

      expect(
        mockedLoadRemoteModule
      ).not.toHaveBeenCalled();
    });
    it('redirects a user without permissions to access denied exactly once', async () => {

      await authenticate([]);

      const urls: string[] = [];

      const subscription = router.events.pipe(
        filter(
          event => event instanceof NavigationStart
        )
      ).subscribe(event => urls.push(event.url));

      try {

        await harness.navigateByUrl(
          '/dashboard',
          ShellLayout,
        );

        expect(urls).toEqual([
          '/dashboard',
          '/access-denied',
        ]);

        expect(router.url).toBe('/access-denied');

        expect(facade.isAuthenticated()).toBe(true);

      } finally {
        subscription.unsubscribe();
      }
    });

    it('prevents remote loading when permission is revoked after guards pass', async () => {

      await authenticate();

      const authorizationService =
        TestBed.inject(AuthorizationService);

      const productAllowed = signal(true);

      const originalHasPermission =
        authorizationService.hasPermission.bind(
          authorizationService
        );

      jest.spyOn(
        authorizationService,
        'hasPermission',
      ).mockImplementation(permission => {

        if (permission === PERMISSIONS.PRODUCT_VIEW) {
          return productAllowed();
        }

        return originalHasPermission(permission);
      });

      const subscription = router.events.pipe(
        filter(
          event => event instanceof GuardsCheckEnd
        )
      ).subscribe(event => {

        if (
          event.shouldActivate &&
          event.urlAfterRedirects === '/products'
        ) {
          productAllowed.set(false);
        }
      });

      try {

        expect(
          await router.navigateByUrl('/products')
        ).toBe(false);

        expect(router.url).toBe('/');

        expect(
          mockedLoadRemoteModule
        ).not.toHaveBeenCalled();

        expect(facade.isAuthenticated()).toBe(true);

      } finally {
        subscription.unsubscribe();
      }
    });

    it('cancels products activation when permission is revoked during remote loading', async () => {

      await authenticate();

      const authorizationService =
        TestBed.inject(AuthorizationService);

      const productAllowed = signal(true);

      const originalHasPermission =
        authorizationService.hasPermission.bind(
          authorizationService
        );

      jest.spyOn(
        authorizationService,
        'hasPermission',
      ).mockImplementation(permission => {

        if (permission === PERMISSIONS.PRODUCT_VIEW) {
          return productAllowed();
        }

        return originalHasPermission(permission);
      });

      const response = defer<{
        ProductsPage: typeof MockProductsPage;
      }>();

      const started = defer<void>();

      mockedLoadRemoteModule.mockImplementationOnce(
        () => {
          started.resolve(undefined);
          return response.promise;
        }
      );

      const generation = facade.sessionGeneration;

      const navigation =
        router.navigateByUrl('/products');

      await started.promise;

      productAllowed.set(false);

      response.resolve({
        ProductsPage: MockProductsPage,
      });

      expect(await navigation).toBe(false);

      expect(router.url).toBe('/');

      expect(harness.routeNativeElement).toBeNull();

      expect(facade.isAuthenticated()).toBe(true);

      expect(facade.sessionGeneration).toBe(
        generation
      );

      expect(
        mockedLoadRemoteModule
      ).toHaveBeenCalledTimes(1);
    });

    it('denies subsequent navigation to a cached products component after permission revocation', async () => {

      await authenticate();

      await harness.navigateByUrl(
        '/products',
        ShellLayout,
      );

      expect(
        mockedLoadRemoteModule
      ).toHaveBeenCalledTimes(1);

      await harness.navigateByUrl(
        '/dashboard',
        ShellLayout,
      );

      const authorizationService =
        TestBed.inject(AuthorizationService);

      const originalHasPermission =
        authorizationService.hasPermission.bind(
          authorizationService
        );

      jest.spyOn(
        authorizationService,
        'hasPermission',
      ).mockImplementation(permission => {

        if (permission === PERMISSIONS.PRODUCT_VIEW) {
          return false;
        }

        return originalHasPermission(permission);
      });

      await harness.navigateByUrl(
        '/products',
        ShellLayout,
      );

      expect(router.url).toBe('/access-denied');

      expect(
        harness.routeNativeElement?.querySelector(
          'co-mock-products-page'
        )
      ).toBeNull();

      expect(
        mockedLoadRemoteModule
      ).toHaveBeenCalledTimes(1);

      expect(facade.isAuthenticated()).toBe(true);
    });
  });
});
