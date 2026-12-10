import { InjectionToken } from '@angular/core';

export interface ReturnUrlConfig {
  readonly allowedRoutes: readonly string[];
  readonly ttlMs: number;
}

export const RETURN_URL_CONFIG =
  new InjectionToken<ReturnUrlConfig>(
    'RETURN_URL_CONFIG',
    {
      providedIn: 'root',
      factory: () => ({
        allowedRoutes: [],
        ttlMs: 10 * 60 * 1000,
      }),
    },
  );
