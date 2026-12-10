import { inject } from '@angular/core';

import {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';

import {
  catchError,
  defer,
  switchMap,
  throwError,
} from 'rxjs';

import {
  AuthFacade,
} from '../facade/auth.facade';

import {
  TokenRenewalCoordinator,
} from '../services/token-renewal-coordinator';

import {
  TRUSTED_APIS,
} from '../tokens/trusted-apis.token';

import {
  AUTH_SESSION_GENERATION,
} from '../tokens/auth-session-generation.token';

import {
  isTrustedApiUrl,
} from '../validators/trusted-api-url.validator';

import {
  isAuthRetryAllowed,
} from '../policies/auth-retry.policy';

export const authRecoveryInterceptor: HttpInterceptorFn =
  (request, next) => {

    const trustedApis = inject(TRUSTED_APIS);

    if (
      !isTrustedApiUrl(
        request.url,
        trustedApis
      ) ||
      !isAuthRetryAllowed(request)
    ) {
      return next(request);
    }

    const generation = request.context.get(
      AUTH_SESSION_GENERATION
    );

    const authorization =
      request.headers.get('Authorization');

    if (
      generation === null ||
      !authorization?.startsWith('Bearer ')
    ) {
      return next(request);
    }

    const rejectedToken =
      authorization.substring('Bearer '.length);

    if (!rejectedToken) {
      return next(request);
    }

    const authFacade = inject(AuthFacade);

    const renewalCoordinator =
      inject(TokenRenewalCoordinator);

    const isCurrentSession = (): boolean =>
      authFacade.sessionGeneration === generation &&
      authFacade.isAuthenticated();

    return defer(() => {

      if (!isCurrentSession()) {
        return throwError(
          () => new Error('AUTH_SESSION_CHANGED')
        );
      }

      return next(request).pipe(

        catchError((error: unknown) => {

          if (
            !(error instanceof HttpErrorResponse) ||
            error.status !== 401
          ) {
            return throwError(() => error);
          }

          if (!isCurrentSession()) {
            return throwError(
              () => new Error('AUTH_SESSION_CHANGED')
            );
          }

          return defer(
            () => authFacade.getAccessToken()
          ).pipe(

            switchMap((currentToken) => {

              if (!isCurrentSession()) {
                return throwError(
                  () => new Error(
                    'AUTH_SESSION_CHANGED'
                  )
                );
              }

              // A previous request may have
              // already renewed the token.
              if (
                currentToken &&
                currentToken !== rejectedToken
              ) {
                return Promise.resolve(currentToken);
              }

              // Reuse an existing pending renewal
              // or initiate a new one.
              return renewalCoordinator
                .refreshAccessToken();
            }),

            switchMap((renewedToken) => {

              if (!isCurrentSession()) {
                return throwError(
                  () => new Error(
                    'AUTH_SESSION_CHANGED'
                  )
                );
              }

              if (
                !renewedToken ||
                renewedToken === rejectedToken
              ) {
                return throwError(() => error);
              }

              const retryRequest = request.clone({
                setHeaders: {
                  Authorization:
                    `Bearer ${renewedToken}`,
                },
              });

              // Retry through the remaining
              // interceptor chain only.
              return next(retryRequest);
            })
          );
        })
      );
    });
  };
