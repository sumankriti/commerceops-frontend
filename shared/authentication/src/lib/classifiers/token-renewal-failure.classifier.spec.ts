import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

import {
  classifyTokenRenewalFailure,
} from './token-renewal-failure.classifier';

describe('classifyTokenRenewalFailure', () => {

  const tokenEndpoint =
    'http://localhost:8080/realms/commerceops/protocol/openid-connect/token';

  function createError(
    status: number,
    error: unknown = null,
    url: string = tokenEndpoint,
  ): HttpErrorResponse {
    return new HttpErrorResponse({
      status,
      error,
      url,
    });
  }

  it.each([0, 408, 429, 500, 502, 503, 504, 599])(
    'should classify HTTP %s as transient',
    (status) => {
      expect(
        classifyTokenRenewalFailure(
          createError(status),
          tokenEndpoint,
        ),
      ).toBe('TRANSIENT');
    },
  );

  it('should classify timeout as transient', () => {
    expect(
      classifyTokenRenewalFailure(
        new TimeoutError(),
        tokenEndpoint,
      ),
    ).toBe('TRANSIENT');
  });

  it('should require reauthentication for confirmed invalid_grant', () => {
    expect(
      classifyTokenRenewalFailure(
        createError(400, {
          error: 'invalid_grant',
        }),
        tokenEndpoint,
      ),
    ).toBe('REAUTHENTICATION_REQUIRED');
  });

  it.each([401, 403, 404])(
    'should classify HTTP %s as unknown',
    (status) => {
      expect(
        classifyTokenRenewalFailure(
          createError(status),
          tokenEndpoint,
        ),
      ).toBe('UNKNOWN');
    },
  );

  it('should not trust invalid_grant from another endpoint', () => {
    expect(
      classifyTokenRenewalFailure(
        createError(
          400,
          { error: 'invalid_grant' },
          'https://untrusted.example/token',
        ),
        tokenEndpoint,
      ),
    ).toBe('UNKNOWN');
  });

  it('should not classify a generic error message as expiration', () => {
    expect(
      classifyTokenRenewalFailure(
        new Error('invalid_grant'),
        tokenEndpoint,
      ),
    ).toBe('UNKNOWN');
  });

  it('should handle a missing error body', () => {
    expect(
      classifyTokenRenewalFailure(
        createError(400),
        tokenEndpoint,
      ),
    ).toBe('UNKNOWN');
  });

  it('should handle an unrecognized OAuth error', () => {
    expect(
      classifyTokenRenewalFailure(
        createError(400, {
          error: 'invalid_client',
        }),
        tokenEndpoint,
      ),
    ).toBe('UNKNOWN');
  });

  it('should handle null errors', () => {
    expect(
      classifyTokenRenewalFailure(null, tokenEndpoint),
    ).toBe('UNKNOWN');
  });

  it('should handle undefined errors', () => {
    expect(
      classifyTokenRenewalFailure(undefined, tokenEndpoint),
    ).toBe('UNKNOWN');
  });

  it('should prioritize transient HTTP failures', () => {
    expect(
      classifyTokenRenewalFailure(
        createError(503, {
          error: 'invalid_grant',
        }),
        tokenEndpoint,
      ),
    ).toBe('TRANSIENT');
  });
});
