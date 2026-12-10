import {
    shouldNotifyError,
  } from './error-notification.policy';

  describe('shouldNotifyError', () => {

    it.each([
      'NETWORK',
      'FORBIDDEN',
      'TIMEOUT',
      'RATE_LIMITED',
      'SERVER_ERROR',
      'SERVICE_UNAVAILABLE',
      'UNKNOWN',
    ] as const)(
      'should notify for %s',
      category => {
        expect(
          shouldNotifyError(category)
        ).toBe(true);
      }
    );

    it.each([
      'BAD_REQUEST',
      'UNAUTHENTICATED',
      'NOT_FOUND',
      'CONFLICT',
      'VALIDATION',
    ] as const)(
      'should not notify for %s',
      category => {
        expect(
          shouldNotifyError(category)
        ).toBe(false);
      }
    );

  });
