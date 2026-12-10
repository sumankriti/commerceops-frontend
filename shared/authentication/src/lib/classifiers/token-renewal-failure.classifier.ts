import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

export type TokenRenewalFailure =
  | 'TRANSIENT'
  | 'REAUTHENTICATION_REQUIRED'
  | 'UNKNOWN';

export function classifyTokenRenewalFailure(
  error: unknown,
  trustedTokenEndpoint: string,
): TokenRenewalFailure {

  if (error instanceof TimeoutError) {
    return 'TRANSIENT';
  }

  if (!(error instanceof HttpErrorResponse)) {
    return 'UNKNOWN';
  }

  const status = error.status;

  if (
    status === 0 ||
    status === 408 ||
    status === 429 ||
    (status >= 500 && status <= 599)
  ) {
    return 'TRANSIENT';
  }

  if (
    status === 400 &&
    error.url === trustedTokenEndpoint &&
    error.error !== null &&
    typeof error.error === 'object' &&
    error.error.error === 'invalid_grant'
  ) {
    return 'REAUTHENTICATION_REQUIRED';
  }

  return 'UNKNOWN';
}
