import type {
    ApplicationErrorCategory,
  } from '../contracts/application-error';

  const NOTIFIABLE_CATEGORIES:
    ReadonlySet<ApplicationErrorCategory> = new Set([
      'NETWORK',
      'FORBIDDEN',
      'TIMEOUT',
      'RATE_LIMITED',
      'SERVER_ERROR',
      'SERVICE_UNAVAILABLE',
      'UNKNOWN',
    ]);

  export function shouldNotifyError(
    category: ApplicationErrorCategory
  ): boolean {
    return NOTIFIABLE_CATEGORIES.has(category);
  }
