import type { AuthUser } from './auth-user';

export type AuthState =
  | { readonly status: 'INITIALIZING' }
  | { readonly status: 'UNAUTHENTICATED' }
  | { readonly status: 'AUTHENTICATING' }
  | {
      readonly status: 'AUTHENTICATED';
      readonly user: AuthUser;
    }
  |
  {
    readonly status: 'LOGGING_OUT';
  }
  |
  { readonly status: 'SESSION_EXPIRED' }
  | {
      readonly status: 'ERROR';
      readonly errorCode: string;
    };

    export type AuthStatus = AuthState['status'];