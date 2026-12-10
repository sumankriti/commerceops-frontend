import type { TrustedApi } from '../contracts/trusted-api';
import { isTrustedApiUrl } from './trusted-api-url.validator';

describe('isTrustedApiUrl', () => {

  const trustedApis: readonly TrustedApi[] = [
    {
      origin: 'https://api.commerceops.com',
      pathPrefix: '/v1',
    },
  ];

  describe('Valid API URLs', () => {

    it.each([
      'https://api.commerceops.com/v1',
      'https://api.commerceops.com/v1/',
      'https://api.commerceops.com/v1/products',
      'https://api.commerceops.com/v1/products/123',
      'https://api.commerceops.com/v1/products?page=1',
      'https://api.commerceops.com/v1/orders?status=pending',
    ])('should trust %s', url => {

      expect(
        isTrustedApiUrl(url, trustedApis)
      ).toBe(true);

    });

  });

  describe('Origin and protocol validation', () => {

    it.each([
      'https://evil.com/v1/products',
      'https://api.commerceops.com.evil.com/v1/products',
      'https://fake-api.commerceops.com/v1/products',
      'https://commerceops.com/v1/products',
      'http://api.commerceops.com/v1/products',
      'https://api.commerceops.com:9090/v1/products',
      'ftp://api.commerceops.com/v1/products',
      'https://inventory.commerceops.com/v1/products',
    ])('should reject untrusted origin %s', url => {

      expect(
        isTrustedApiUrl(url, trustedApis)
      ).toBe(false);

    });

  });

  describe('Path boundary validation', () => {

    it.each([
      'https://api.commerceops.com/v10/products',
      'https://api.commerceops.com/v1-malicious/products',
      'https://api.commerceops.com/v1admin/users',
      'https://api.commerceops.com/admin',
    ])('should reject untrusted path %s', url => {

      expect(
        isTrustedApiUrl(url, trustedApis)
      ).toBe(false);

    });

  });

  describe('Malicious URL patterns', () => {

    it.each([
      'https://api.commerceops.com@evil.com/v1',
      'https://user:password@api.commerceops.com/v1',
      'https://api.commerceops.com/v1/%2fadmin',
      'https://api.commerceops.com/v1/%5cadmin',
      'https://api.commerceops.com/v1/%252fadmin',
      'https://api.commerceops.com/v1/../admin',
    ])('should reject malicious URL %s', url => {

      expect(
        isTrustedApiUrl(url, trustedApis)
      ).toBe(false);

    });

  });

  describe('Configuration and edge cases', () => {

    // TEST 25
    it('should reject malformed URLs', () => {

      expect(
        isTrustedApiUrl('invalid-url', trustedApis)
      ).toBe(false);

    });

    // TEST 26
    it('should reject relative URLs', () => {

      expect(
        isTrustedApiUrl('/v1/products', trustedApis)
      ).toBe(false);

    });

    // TEST 27
    it('should reject requests when allowlist is empty', () => {

      expect(
        isTrustedApiUrl(
          'https://api.commerceops.com/v1/products',
          []
        )
      ).toBe(false);

    });

    // TEST 28
    it('should support backends without API versioning', () => {

      const config: readonly TrustedApi[] = [
        {
          origin: 'https://api.commerceops.com',
          pathPrefix: '/',
        },
      ];

      expect(
        isTrustedApiUrl(
          'https://api.commerceops.com/products',
          config
        )
      ).toBe(true);

    });

    // TEST 29
    it('should support explicitly trusted local development APIs', () => {

      const config: readonly TrustedApi[] = [
        {
          origin: 'http://localhost:3000',
          pathPrefix: '/api',
        },
      ];

      expect(
        isTrustedApiUrl(
          'http://localhost:3000/api/products',
          config
        )
      ).toBe(true);

    });

    // TEST 30
    it('should support multiple trusted API origins', () => {

      const config: readonly TrustedApi[] = [
        {
          origin: 'https://products.commerceops.com',
          pathPrefix: '/',
        },
        {
          origin: 'https://orders.commerceops.com',
          pathPrefix: '/',
        },
      ];

      expect(
        isTrustedApiUrl(
          'https://products.commerceops.com/products',
          config
        )
      ).toBe(true);

      expect(
        isTrustedApiUrl(
          'https://orders.commerceops.com/orders',
          config
        )
      ).toBe(true);

      expect(
        isTrustedApiUrl(
          'https://inventory.commerceops.com/inventory',
          config
        )
      ).toBe(false);

    });

  });

});
