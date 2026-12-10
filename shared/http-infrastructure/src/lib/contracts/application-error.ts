
export type ApplicationErrorCategory =
  | 'NETWORK'
  | 'BAD_REQUEST'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'TIMEOUT'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'RATE_LIMITED'
  | 'SERVER_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'UNKNOWN';

export interface ApplicationError {
  readonly category: ApplicationErrorCategory;
  readonly status: number | null;
  readonly message: string;
  readonly potentiallyTransient: boolean;
}
