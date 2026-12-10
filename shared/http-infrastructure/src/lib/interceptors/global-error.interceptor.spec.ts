
import { TestBed } from '@angular/core/testing';

import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';

import type {
  HttpInterceptorFn,
} from '@angular/common/http';

import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import {
  catchError,
  throwError,
} from 'rxjs';

import {
  globalErrorInterceptor,
} from './global-error.interceptor';

import {
  HttpErrorEventService,
} from '../services/http-error-event.service';

import {
  SKIP_GLOBAL_ERROR,
} from '../tokens/skip-global-error.token';

describe('globalErrorInterceptor', () => {

  const URL = 'https://api.commerceops.com/api/products';

  let http: HttpClient;
  let testing: HttpTestingController;
  let eventService: HttpErrorEventService;
  let publishSpy: jest.SpyInstance;

  function configure(
    downstream: HttpInterceptorFn[] = []
  ): void {

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([
            globalErrorInterceptor,
            ...downstream,
          ])
        ),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);

    testing =
      TestBed.inject(HttpTestingController);

    eventService =
      TestBed.inject(HttpErrorEventService);

    publishSpy =
      jest.spyOn(eventService, 'publish');
  }

  afterEach(() => {
    testing?.verify();
    jest.restoreAllMocks();
  });

  it('1: should not publish successful responses', () => {
    configure();

    const listener = jest.fn();

    http.get(URL).subscribe(listener);

    testing.expectOne(URL).flush({
      id: 1,
    });

    expect(listener).toHaveBeenCalledWith({
      id: 1,
    });

    expect(publishSpy).not.toHaveBeenCalled();
  });

  it.each([
    [400, 'BAD_REQUEST'],
    [401, 'UNAUTHENTICATED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [408, 'TIMEOUT'],
    [409, 'CONFLICT'],
    [422, 'VALIDATION'],
    [429, 'RATE_LIMITED'],
    [500, 'SERVER_ERROR'],
    [503, 'SERVICE_UNAVAILABLE'],
  ] as const)(
    'should publish HTTP %i as %s',
    (status, category) => {
      configure();

      const errorListener = jest.fn();

      http.get(URL).subscribe({
        error: errorListener,
      });

      testing.expectOne(URL).flush(
        { message: 'Backend error' },
        {
          status,
          statusText: 'Request failed',
        }
      );

      expect(publishSpy).toHaveBeenCalledTimes(1);

      expect(publishSpy).toHaveBeenCalledWith({
        error: expect.objectContaining({
          category,
          status,
        }),
        method: 'GET',
        timestamp: expect.any(Number),
      });

      expect(errorListener)
        .toHaveBeenCalledWith(
          expect.any(HttpErrorResponse)
        );
    }
  );

  it('12: should handle network failures', () => {
    configure();

    http.get(URL).subscribe({
      error: jest.fn(),
    });

    testing.expectOne(URL).error(
      new ProgressEvent('error')
    );

    expect(publishSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          category: 'NETWORK',
          status: 0,
        }),
      })
    );
  });

  it('13: should preserve original error identity', () => {

    const originalError =
      new HttpErrorResponse({
        status: 403,
      });

    const failingInterceptor:
      HttpInterceptorFn = () =>
        throwError(() => originalError);

    configure([failingInterceptor]);

    const listener = jest.fn();

    http.get(URL).subscribe({
      error: listener,
    });

    expect(listener)
      .toHaveBeenCalledWith(originalError);

    expect(listener.mock.calls[0][0])
      .toBe(originalError);

    testing.expectNone(URL);
  });

  it('14: should classify non-HTTP exceptions', () => {

    const originalError =
      new Error('Unexpected internal error');

    const failingInterceptor:
      HttpInterceptorFn = () =>
        throwError(() => originalError);

    configure([failingInterceptor]);

    const listener = jest.fn();

    http.get(URL).subscribe({
      error: listener,
    });

    expect(publishSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          category: 'UNKNOWN',
          status: null,
        }),
      })
    );

    expect(listener)
      .toHaveBeenCalledWith(originalError);
  });

  it('15: should handle synchronous downstream errors', () => {

    const originalError =
      new Error('Synchronous failure');

    const failingInterceptor:
      HttpInterceptorFn = () => {
        throw originalError;
      };

    configure([failingInterceptor]);

    const listener = jest.fn();

    http.get(URL).subscribe({
      error: listener,
    });

    expect(publishSpy).toHaveBeenCalledTimes(1);

    expect(listener)
      .toHaveBeenCalledWith(originalError);
  });

  it('16: should respect SKIP_GLOBAL_ERROR', () => {
    configure();

    const listener = jest.fn();

    http.get(URL, {
      context: new HttpContext().set(
        SKIP_GLOBAL_ERROR,
        true
      ),
    }).subscribe({
      error: listener,
    });

    testing.expectOne(URL).flush(null, {
      status: 409,
      statusText: 'Conflict',
    });

    expect(publishSpy).not.toHaveBeenCalled();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('17: should preserve request method', () => {
    configure();

    http.post(URL, {
      name: 'Product',
    }).subscribe({
      error: jest.fn(),
    });

    const request = testing.expectOne(URL);

    expect(request.request.method).toBe('POST');

    request.flush(null, {
      status: 500,
      statusText: 'Server error',
    });

    expect(publishSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
      })
    );
  });

  it('18: should not publish sensitive request data', () => {
    configure();

    const sensitiveUrl =
      `${URL}?token=secret-query`;

    http.get(sensitiveUrl, {
      headers: {
        Authorization: 'Bearer secret-token',
      },
    }).subscribe({
      error: jest.fn(),
    });

    testing.expectOne(sensitiveUrl).flush({
      password: 'secret-password',
    }, {
      status: 500,
      statusText: 'Internal error',
    });

    const published = JSON.stringify(
      publishSpy.mock.calls[0][0]
    );

    expect(published).not.toContain('secret-query');
    expect(published).not.toContain('secret-token');
    expect(published).not.toContain('secret-password');
  });

  it('19: should publish nothing for recovered 401', () => {

    const recoveryInterceptor:
      HttpInterceptorFn = (request, next) =>
        next(request).pipe(
          catchError(error => {
            if (error.status === 401) {
              return next(request);
            }

            return throwError(() => error);
          })
        );

    configure([recoveryInterceptor]);

    const listener = jest.fn();

    http.get(URL).subscribe(listener);

    testing.expectOne(URL).flush(null, {
      status: 401,
      statusText: 'Unauthorized',
    });

    testing.expectOne(URL).flush({
      id: 1,
    });

    expect(listener).toHaveBeenCalledWith({
      id: 1,
    });

    expect(publishSpy).not.toHaveBeenCalled();
  });

  it('20: should publish only the final recovery error', () => {

    const recoveryInterceptor:
      HttpInterceptorFn = (request, next) =>
        next(request).pipe(
          catchError(error => {
            if (error.status === 401) {
              return next(request);
            }

            return throwError(() => error);
          })
        );

    configure([recoveryInterceptor]);

    http.get(URL).subscribe({
      error: jest.fn(),
    });

    testing.expectOne(URL).flush(null, {
      status: 401,
      statusText: 'Unauthorized',
    });

    expect(publishSpy).not.toHaveBeenCalled();

    testing.expectOne(URL).flush(null, {
      status: 503,
      statusText: 'Service unavailable',
    });

    expect(publishSpy).toHaveBeenCalledTimes(1);

    expect(publishSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          status: 503,
          category: 'SERVICE_UNAVAILABLE',
        }),
      })
    );
  });

  it('21: should publish nothing for cancelled requests', () => {
    configure();

    const subscription =
      http.get(URL).subscribe();

    const request = testing.expectOne(URL);

    subscription.unsubscribe();

    expect(request.cancelled).toBe(true);
    expect(publishSpy).not.toHaveBeenCalled();
  });

  it('22: should publish independent concurrent failures', () => {
    configure();

    for (let index = 0; index < 100; index++) {
      http.get(`${URL}/${index}`).subscribe({
        error: jest.fn(),
      });
    }

    const requests = testing.match(
      request => request.url.startsWith(URL)
    );

    expect(requests).toHaveLength(100);

    requests.forEach(request => {
      request.flush(null, {
        status: 503,
        statusText: 'Service unavailable',
      });
    });

    expect(publishSpy).toHaveBeenCalledTimes(100);
  });

});
