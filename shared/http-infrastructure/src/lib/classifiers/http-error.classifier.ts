
import { HttpErrorResponse } from '@angular/common/http';

import type {
  ApplicationError,
  ApplicationErrorCategory,
} from '../contracts/application-error';

type ErrorDefinition = Readonly<{
  category: ApplicationErrorCategory;
  message: string;
  potentiallyTransient: boolean;
}>;

const ERROR_DEFINITIONS:
  Readonly<Partial<Record<number, ErrorDefinition>>> = {

  0: {
    category: 'NETWORK',
    message: 'Unable to connect to the service.',
    potentiallyTransient: true,
  },

  400: {
    category: 'BAD_REQUEST',
    message: 'The request could not be processed.',
    potentiallyTransient: false,
  },

  401: {
    category: 'UNAUTHENTICATED',
    message: 'Authentication is required.',
    potentiallyTransient: false,
  },

  403: {
    category: 'FORBIDDEN',
    message: 'You do not have permission to perform this action.',
    potentiallyTransient: false,
  },

  404: {
    category: 'NOT_FOUND',
    message: 'The requested resource was not found.',
    potentiallyTransient: false,
  },

  408: {
    category: 'TIMEOUT',
    message: 'The request timed out.',
    potentiallyTransient: true,
  },

  409: {
    category: 'CONFLICT',
    message: 'The request conflicts with the current resource state.',
    potentiallyTransient: false,
  },

  422: {
    category: 'VALIDATION',
    message: 'The submitted information could not be processed.',
    potentiallyTransient: false,
  },

  429: {
    category: 'RATE_LIMITED',
    message: 'Too many requests. Please try again later.',
    potentiallyTransient: true,
  },

  502: {
    category: 'SERVICE_UNAVAILABLE',
    message: 'The service is temporarily unavailable.',
    potentiallyTransient: true,
  },

  503: {
    category: 'SERVICE_UNAVAILABLE',
    message: 'The service is temporarily unavailable.',
    potentiallyTransient: true,
  },

  504: {
    category: 'TIMEOUT',
    message: 'The service did not respond in time.',
    potentiallyTransient: true,
  },
};

export function classifyHttpError(
  error: unknown
): ApplicationError {

  if (!(error instanceof HttpErrorResponse)) {
    return {
      category: 'UNKNOWN',
      status: null,
      message: 'An unexpected error occurred.',
      potentiallyTransient: false,
    };
  }

  const definition = ERROR_DEFINITIONS[error.status];

  if (definition) {
    return {
      ...definition,
      status: error.status,
    };
  }

  if (error.status >= 500 && error.status <= 599) {
    return {
      category: 'SERVER_ERROR',
      status: error.status,
      message: 'An internal service error occurred.',
      potentiallyTransient: false,
    };
  }

  return {
    category: 'UNKNOWN',
    status: error.status,
    message: 'An unexpected request error occurred.',
    potentiallyTransient: false,
  };
}
