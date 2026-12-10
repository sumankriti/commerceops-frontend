
import { validateReturnUrl } from './return-url.validator';

describe('validateReturnUrl', () => {
  const allowedRoutes = [
    '/products',
    '/dashboard',
  ] as const;

  // TESTS 1–6: Valid internal destinations.
  it.each([
    '/products',
    '/products/123',
    '/products/123/details',
    '/products?tab=inventory',
    '/products/123#details',
    '/products/123?tab=inventory#details',
  ])('should accept valid internal URL: %s', url => {
    expect(validateReturnUrl(url, allowedRoutes))
      .toBe(url);
  });

  // TESTS 7–12: Invalid input types.
  it.each([
    null,
    undefined,
    123,
    {},
    [],
    '',
  ])('should reject invalid input: %p', value => {
    expect(validateReturnUrl(value, allowedRoutes))
      .toBeNull();
  });

  // TESTS 13–18: External destinations.
  it.each([
    'https://evil.com',
    'http://evil.com',
    '//evil.com',
    '///evil.com',
    'javascript:alert(1)',
    'data:text/html,malicious',
  ])('should reject external destination: %s', url => {
    expect(validateReturnUrl(url, allowedRoutes))
      .toBeNull();
  });

  // TESTS 19–24: Ambiguous URL encodings.
  it.each([
    '/\\evil.com',
    '/%2Fevil.com',
    '/%5Cevil.com',
    '/%252Fevil.com',
    '/products/%2e%2e/login',
    '/products//details',
  ])('should reject ambiguous URL: %s', url => {
    expect(validateReturnUrl(url, allowedRoutes))
      .toBeNull();
  });

  // TESTS 25–29: Authentication redirect loops.
  it.each([
    '/login',
    '/login?returnUrl=/products',
    '/logout',
    '/auth-error',
    '/auth/callback',
  ])('should reject authentication route: %s', url => {
    expect(
      validateReturnUrl(url, [
        ...allowedRoutes,
        '/login',
        '/logout',
        '/auth-error',
        '/auth',
      ]),
    ).toBeNull();
  });

  // TESTS 30–33: Route allowlist boundaries.
  it.each([
    '/admin',
    '/products-malicious',
    '/dashboard-evil',
    '/unknown',
  ])('should reject non-allowlisted route: %s', url => {
    expect(validateReturnUrl(url, allowedRoutes))
      .toBeNull();
  });

  // TESTS 34–37: Whitespace and control characters.
  it.each([
    ' /products',
    '/products ',
    '/products\n',
    '/products\t',
  ])('should reject whitespace or control characters: %p', url => {
    expect(validateReturnUrl(url, allowedRoutes))
      .toBeNull();
  });

  // TEST 38
  it('should reject oversized URLs', () => {
    const url = `/products/${'a'.repeat(2048)}`;

    expect(validateReturnUrl(url, allowedRoutes))
      .toBeNull();
  });

  // TEST 39
  it('should reject path traversal', () => {
    expect(
      validateReturnUrl(
        '/products/../dashboard',
        allowedRoutes,
      ),
    ).toBeNull();
  });

  // TEST 40
  it('should reject current-directory segments', () => {
    expect(
      validateReturnUrl(
        '/products/./details',
        allowedRoutes,
      ),
    ).toBeNull();
  });

  // TEST 41
  it('should reject matrix parameters', () => {
    expect(
      validateReturnUrl(
        '/products;redirect=evil',
        allowedRoutes,
      ),
    ).toBeNull();
  });

  // TEST 42
  it('should reject auxiliary router outlets', () => {
    expect(
      validateReturnUrl(
        '/products(aux:login)',
        allowedRoutes,
      ),
    ).toBeNull();
  });

  // TEST 43
  it('should reject navigation when allowlist is empty', () => {
    expect(validateReturnUrl('/products', []))
      .toBeNull();
  });

  // TEST 44
  it('should preserve encoded query parameter values', () => {
    const url = '/products?search=mobile%20phone';

    expect(validateReturnUrl(url, allowedRoutes))
      .toBe(url);
  });

  // TEST 45
  it('should accept dashboard navigation', () => {
    expect(validateReturnUrl('/dashboard', allowedRoutes))
      .toBe('/dashboard');
  });
});
