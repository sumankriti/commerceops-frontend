import { InjectionToken } from '@angular/core';

export interface ErrorNotificationConfig {
  readonly deduplicationWindowMs: number;
}

export const ERROR_NOTIFICATION_CONFIG =
  new InjectionToken<ErrorNotificationConfig>(
    'ERROR_NOTIFICATION_CONFIG',
    {
      providedIn: 'root',
      factory: () => Object.freeze({
        deduplicationWindowMs: 5000,
      }),
    }
  );
