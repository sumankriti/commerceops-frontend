import { inject } from '@angular/core';

import {
    HttpContext,
  HttpInterceptorFn,
} from '@angular/common/http';

import {
  defer,
  switchMap,
  throwError,
} from 'rxjs';

import { AuthFacade } from '../facade/auth.facade';

import { TRUSTED_APIS } from '../tokens/trusted-apis.token';

import { SKIP_AUTH } from '../tokens/skip-auth.token';

import {
  isTrustedApiUrl,
} from '../validators/trusted-api-url.validator';
import { AUTH_SESSION_GENERATION } from '../tokens/auth-session-generation.token';

export const authInterceptor: HttpInterceptorFn = (
  request,
  next,
) => {

  const trustedApis = inject(TRUSTED_APIS);

  // 1. Explicitly excluded requests
  if (request.context.get(SKIP_AUTH)) {
    return next(request);
  }

  // 2. Untrusted destinations
  if (!isTrustedApiUrl(request.url, trustedApis)) {
    return next(request);
  }

  // 3. Preserve explicitly supplied authorization
  if (request.headers.has('Authorization')) {
    return next(request);
  }

  const authFacade = inject(AuthFacade);

  return defer(() => {

    // Capture ownership at subscription time
    const generation = authFacade.sessionGeneration;

    return defer(() => authFacade.getAccessToken()).pipe(

      switchMap(token => {

        // 4. Prevent obsolete session requests
        if (
          generation !== authFacade.sessionGeneration
        ) {
          return throwError(
            () => new Error('AUTH_SESSION_CHANGED')
          );
        }

        // 5. No available access token
        if (!token) {
          return next(request);
        }

        // 6. Reject tokens from invalidated sessions
        if (!authFacade.isAuthenticated()) {
          return throwError(
            () => new Error('AUTH_SESSION_INVALID')
          );
        }

        // 7. Attach the access token
        const context = new HttpContext();

        for (const key of request.context.keys()) {
          context.set(
            key,
            request.context.get(key)
          );
        }

        context.set(
          AUTH_SESSION_GENERATION,
          generation
        );

        const authenticatedRequest = request.clone({
          context,
          setHeaders: {
            Authorization: `Bearer ${token}`,
          },
        });
        return next(authenticatedRequest);

      }),

    );

  });

};
