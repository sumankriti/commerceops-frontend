
import { inject } from '@angular/core';

import type {
  HttpInterceptorFn,
} from '@angular/common/http';

import {
  catchError,
  defer,
  throwError,
} from 'rxjs';

import {
  classifyHttpError,
} from '../classifiers/http-error.classifier';

import {
  HttpErrorEventService,
} from '../services/http-error-event.service';

import {
  SKIP_GLOBAL_ERROR,
} from '../tokens/skip-global-error.token';

export const globalErrorInterceptor:
  HttpInterceptorFn = (request, next) => {

  if (request.context.get(SKIP_GLOBAL_ERROR)) {
    return next(request);
  }

  const errorEventService =
    inject(HttpErrorEventService);

  return defer(() => next(request)).pipe(

    catchError((error: unknown) => {

      const applicationError =
        classifyHttpError(error);

      errorEventService.publish({
        error: applicationError,
        method: request.method,
        timestamp: Date.now(),
      });

      return throwError(() => error);
    })

  );
};
