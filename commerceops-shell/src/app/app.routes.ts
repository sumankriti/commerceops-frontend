import { loadRemoteModule } from '@angular-architects/native-federation';
import { inject, type Type } from '@angular/core';
import { Router, type Route } from '@angular/router';
import { AuthFacade, AuthorizationService, PERMISSIONS, authGuard, permissionCanActivateGuard, permissionCanMatchGuard } from '@org/authentication';

async function loadProductsPage(): Promise<Type<unknown>> {

  const authFacade = inject(AuthFacade);

  const authorizationService =
    inject(AuthorizationService);

  const navigation =
    inject(Router).currentNavigation();

  const generation =
    authFacade.sessionGeneration;

  const canLoadProducts = (): boolean => (
    authFacade.isAuthenticated() &&
    generation === authFacade.sessionGeneration &&
    authorizationService.hasPermission(
      PERMISSIONS.PRODUCT_VIEW
    )
  );

  // Validate before starting remote loading.
  if (!canLoadProducts()) {

    navigation?.abort();

    throw new Error(
      'AUTH_PRODUCTS_NAVIGATION_CANCELLED'
    );
  }

  try {

    const { ProductsPage } =
      await loadRemoteModule<{
        ProductsPage?: Type<unknown>
      }>(
        'commerceops-products',
        './ProductsPage',
      );

    if (!ProductsPage) {
      throw new Error(
        'ProductsPage export is missing'
      );
    }

    return ProductsPage;

  } catch (error) {

    // Do not treat authorization cancellation
    // as a remote infrastructure failure.
    if (!canLoadProducts()) {

      navigation?.abort();

      throw new Error(
        'AUTH_PRODUCTS_NAVIGATION_CANCELLED'
      );
    }

    // eslint-disable-next-line no-console
    console.error('Products MFE failed:', error);

    const { RemoteUnavailable } =
      await import('./pages/remote-unavailable');

    return RemoteUnavailable;

  } finally {

    // Revalidate after asynchronous loading.
    if (!canLoadProducts()) {
      navigation?.abort();
    }
  }
}

export const appRoutes: Route[] = [
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/login/login')
        .then(m => m.Login),
  },
  {
    path: 'auth-error',
    loadComponent: () =>
      import('./pages/auth-error/auth-error')
        .then(m => m.AuthError),
  },
  {
    path: '',
    canActivateChild: [authGuard],
    loadComponent: () =>
      import('./core/layout/shell-layout').then((m) => m.ShellLayout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',

        data: {
          requiredPermission: PERMISSIONS.DASHBOARD_VIEW,
        },

        canActivate: [
          permissionCanActivateGuard(
            PERMISSIONS.DASHBOARD_VIEW
          ),
        ],

        runGuardsAndResolvers: 'always',

        loadComponent: () =>
          import('./pages/dashboard')
            .then(m => m.Dashboard),
      },
      {
        path: 'products',

        data: {
          requiredPermission: PERMISSIONS.PRODUCT_VIEW,
        },

        canMatch: [
          permissionCanMatchGuard(
            PERMISSIONS.PRODUCT_VIEW
          ),
        ],

        canActivate: [
          permissionCanActivateGuard(
            PERMISSIONS.PRODUCT_VIEW
          ),
        ],

        runGuardsAndResolvers: 'always',

        loadComponent: loadProductsPage,
      },
      {
        path: 'access-denied',
        runGuardsAndResolvers: 'always',
        loadComponent: () =>
          import('./pages/access-denied/access-denied')
            .then(m => m.AccessDenied),
      },
      {
        path: '**',
        redirectTo: 'dashboard',
      },
    ],
  },
];
