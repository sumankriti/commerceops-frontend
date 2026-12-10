export * from './lib/http-infrastructure/http-infrastructure';

export type {
    ApplicationError,
    ApplicationErrorCategory,
  } from './lib/contracts/application-error';

  export {
    classifyHttpError,
  } from './lib/classifiers/http-error.classifier';

  export type {
    HttpErrorEvent,
  } from './lib/contracts/http-error-event';

  export {
    HttpErrorEventService,
  } from './lib/services/http-error-event.service';

  export {
    SKIP_GLOBAL_ERROR,
  } from './lib/tokens/skip-global-error.token';

  export {
    globalErrorInterceptor,
  } from './lib/interceptors/global-error.interceptor';
  export {
    ErrorNotificationService,
  } from './lib/services/error-notification.service';

  export {
    ERROR_NOTIFICATION_CONFIG,
  } from './lib/tokens/error-notification-config.token';

  export type {
    ErrorNotificationConfig,
  } from './lib/tokens/error-notification-config.token';
