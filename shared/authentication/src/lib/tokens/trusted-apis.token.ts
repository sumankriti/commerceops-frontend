import { InjectionToken } from '@angular/core';

import type { TrustedApi } from '../contracts/trusted-api';

export const TRUSTED_APIS =
  new InjectionToken<readonly TrustedApi[]>(
    'TRUSTED_APIS',
    {
      providedIn: 'root',
      factory: () => Object.freeze([]),
    },
  );
