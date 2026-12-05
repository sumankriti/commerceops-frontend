
import { InjectionToken } from '@angular/core';

import type { AuthStrategy } from '../contracts/auth-strategy';
import type { AuthConfig } from '../contracts/auth-config';

export const AUTH_STRATEGY =
  new InjectionToken<AuthStrategy>('AUTH_STRATEGY');

export const AUTH_CONFIG =
  new InjectionToken<AuthConfig>('AUTH_CONFIG');