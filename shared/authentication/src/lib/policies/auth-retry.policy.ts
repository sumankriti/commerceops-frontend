import type {
    HttpRequest,
  } from '@angular/common/http';

  import {
    SKIP_AUTH,
  } from '../tokens/skip-auth.token';

  import {
    SKIP_AUTH_RETRY,
  } from '../tokens/skip-auth-retry.token';

  export function isAuthRetryAllowed(
    request: HttpRequest<unknown>
  ): boolean {

    if (request.context.get(SKIP_AUTH)) {
      return false;
    }

    if (request.context.get(SKIP_AUTH_RETRY)) {
      return false;
    }

    return (
      request.method === 'GET' ||
      request.method === 'HEAD'
    );
  }
