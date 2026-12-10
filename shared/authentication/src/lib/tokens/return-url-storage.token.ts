import { InjectionToken } from '@angular/core';

export const RETURN_URL_STORAGE =
  new InjectionToken<Storage | null>(
    'RETURN_URL_STORAGE',
    {
      providedIn: 'root',
      factory: () => {
        try {
          return typeof window !== 'undefined'
            ? window.sessionStorage
            : null;
        } catch {
          return null;
        }
      },
    },
  );
