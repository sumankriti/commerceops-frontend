import { inject, Injector } from '@angular/core';

import {
  HttpParams,
  HttpInterceptorFn,
} from '@angular/common/http';

import {
  catchError,
  defer,
  throwError,
} from 'rxjs';

import { AUTH_CONFIG } from '../providers/auth.tokens';

import { AuthFacade } from '../facade/auth.facade';

import {
  classifyTokenRenewalFailure,
} from '../classifiers/token-renewal-failure.classifier';

function isRefreshTokenRequest(body: unknown): boolean {

  if (body instanceof HttpParams) {
    const grantTypes = body.getAll('grant_type');

    return grantTypes?.length === 1 &&
      grantTypes[0] === 'refresh_token';
  }

  if (typeof body === 'string') {
    const params = new URLSearchParams(body);
    const grantTypes = params.getAll('grant_type');

    return grantTypes.length === 1 &&
      grantTypes[0] === 'refresh_token';
  }

  return false;
}

export const tokenRenewalFailureInterceptor:
  HttpInterceptorFn = (request, next) => {

    const config = inject(AUTH_CONFIG);
    const injector = inject(Injector);

    // Ignore unsupported authentication providers.
    if (config.provider !== 'OIDC') {
      return next(request);
    }

    const authority =
      config.authority.replace(/\/+$/, '');

    const tokenEndpoint =
      `${authority}/protocol/openid-connect/token`;

    // Only observe refresh-token requests.
    if (
      request.method !== 'POST' ||
      request.urlWithParams !== tokenEndpoint ||
      !isRefreshTokenRequest(request.body)
    ) {
      return next(request);
    }

    return defer(() => {

      // Resolve AuthFacade only for relevant requests.
      const facade = injector.get(AuthFacade);

      // Capture ownership before HTTP execution.
      const generation = facade.sessionGeneration;

      const wasAuthenticated =
        facade.isAuthenticated();

      return next(request).pipe(

        catchError((error: unknown) => {

          const failure =
            classifyTokenRenewalFailure(
              error,
              tokenEndpoint,
            );

          if (
            wasAuthenticated &&
            failure === 'REAUTHENTICATION_REQUIRED'
          ) {
            facade.expireSession(generation);
          }

          // Preserve the original HTTP error.
          return throwError(() => error);
        }),
      );
    });
};
