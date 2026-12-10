
import { HttpErrorResponse } from '@angular/common/http';

import { classifyHttpError } from './http-error.classifier';

describe('classifyHttpError', () => {

  it.each([
    [0, 'NETWORK', true],
    [400, 'BAD_REQUEST', false],
    [401, 'UNAUTHENTICATED', false],
    [403, 'FORBIDDEN', false],
    [404, 'NOT_FOUND', false],
    [408, 'TIMEOUT', true],
    [409, 'CONFLICT', false],
    [422, 'VALIDATION', false],
    [429, 'RATE_LIMITED', true],
    [500, 'SERVER_ERROR', false],
    [501, 'SERVER_ERROR', false],
    [502, 'SERVICE_UNAVAILABLE', true],
    [503, 'SERVICE_UNAVAILABLE', true],
    [504, 'TIMEOUT', true],
    [505, 'SERVER_ERROR', false],
    [599, 'SERVER_ERROR', false],
    [418, 'UNKNOWN', false],
    [200, 'UNKNOWN', false],
  ] as const)(
    'should classify HTTP %i as %s',
    (status, category, potentiallyTransient) => {

      const error = new HttpErrorResponse({
        status,
      });

      const result = classifyHttpError(error);

      expect(result.category).toBe(category);
      expect(result.status).toBe(status);
      expect(result.potentiallyTransient)
        .toBe(potentiallyTransient);
      expect(result.message.length).toBeGreaterThan(0);
    }
  );

  it.each([
    new Error('Unexpected error'),
    new TypeError('Unexpected type'),
    null,
    undefined,
    'Unexpected string',
    123,
    {},
    { status: 401 },
  ])(
    'should safely classify non-HTTP errors: %p',
    (error) => {

      expect(classifyHttpError(error)).toEqual({
        category: 'UNKNOWN',
        status: null,
        message: 'An unexpected error occurred.',
        potentiallyTransient: false,
      });
    }
  );

  it('should not expose sensitive backend response data', () => {

    const error = new HttpErrorResponse({
      status: 500,
      error: {
        message: 'Database connection failed',
        password: 'sensitive-password',
        stack: 'Internal server stack trace',
      },
    });

    const result = classifyHttpError(error);
    const serialized = JSON.stringify(result);

    expect(serialized)
      .not.toContain('sensitive-password');

    expect(serialized)
      .not.toContain('Database connection failed');

    expect(serialized)
      .not.toContain('Internal server stack trace');
  });

  it('should not expose sensitive request URLs', () => {

    const error = new HttpErrorResponse({
      status: 400,
      url: 'https://api.example.com?token=secret-token',
    });

    expect(JSON.stringify(classifyHttpError(error)))
      .not.toContain('secret-token');
  });

  it('should not expose sensitive status text', () => {

    const error = new HttpErrorResponse({
      status: 500,
      statusText: 'Internal infrastructure details',
    });

    expect(JSON.stringify(classifyHttpError(error)))
      .not.toContain('Internal infrastructure details');
  });

  it('should return independent error objects', () => {

    const error = new HttpErrorResponse({
      status: 401,
    });

    const first = classifyHttpError(error);
    const second = classifyHttpError(error);

    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });

  it('should classify the same error consistently', () => {

    const error = new HttpErrorResponse({
      status: 503,
    });

    const expected = classifyHttpError(error);

    for (let index = 0; index < 100; index++) {
      expect(classifyHttpError(error))
        .toEqual(expected);
    }
  });

  it('should preserve the original HTTP error', () => {

    const error = new HttpErrorResponse({
      status: 403,
      error: {
        message: 'Original backend response',
      },
    });

    classifyHttpError(error);

    expect(error.status).toBe(403);

    expect(error.error).toEqual({
      message: 'Original backend response',
    });
  });

});
