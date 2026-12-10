import type {
    ApplicationError,
  } from './application-error';

  export interface HttpErrorEvent {
    readonly error: ApplicationError;
    readonly method: string;
    readonly timestamp: number;
  }
