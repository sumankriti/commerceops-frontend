import {
    HttpContext,
    HttpRequest,
  } from '@angular/common/http';

  import {
    isAuthRetryAllowed,
  } from './auth-retry.policy';

  import {
    SKIP_AUTH,
  } from '../tokens/skip-auth.token';

  import {
    SKIP_AUTH_RETRY,
  } from '../tokens/skip-auth-retry.token';

  describe('isAuthRetryAllowed', () => {

    const url =
      'https://api.commerceops.com/api/products';

    // TEST 1–2
    it.each(['GET', 'HEAD'])(
      'should allow retry for %s requests',
      (method) => {
        const request =
          new HttpRequest(method, url, null);

        expect(
          isAuthRetryAllowed(request)
        ).toBe(true);
      }
    );

    // TEST 3–8
    it.each([
      'POST',
      'PUT',
      'PATCH',
      'DELETE',
      'OPTIONS',
      'TRACE',
    ])(
      'should prevent retry for %s requests',
      (method) => {
        const request =
          new HttpRequest(method, url, null);

        expect(
          isAuthRetryAllowed(request)
        ).toBe(false);
      }
    );

    // TEST 9
    it('should prevent retry when SKIP_AUTH is enabled', () => {

      const request = new HttpRequest(
        'GET',
        url,
        {
          context: new HttpContext().set(
            SKIP_AUTH,
            true
          ),
        }
      );

      expect(
        isAuthRetryAllowed(request)
      ).toBe(false);
    });

    // TEST 10
    it('should prevent retry when SKIP_AUTH_RETRY is enabled', () => {

      const request = new HttpRequest(
        'GET',
        url,
        {
          context: new HttpContext().set(
            SKIP_AUTH_RETRY,
            true
          ),
        }
      );

      expect(
        isAuthRetryAllowed(request)
      ).toBe(false);
    });

    // TEST 11
    it('should allow retry when both context flags are false', () => {

      const request = new HttpRequest(
        'GET',
        url,
        {
          context: new HttpContext()
            .set(SKIP_AUTH, false)
            .set(SKIP_AUTH_RETRY, false),
        }
      );

      expect(
        isAuthRetryAllowed(request)
      ).toBe(true);
    });

  });
