import { parseAuthCallback } from './auth-callback.parser';

describe('parseAuthCallback', () => {
  const redirectUrl = 'http://localhost:4200/';
  const state = 'a'.repeat(64);

  // TEST 1
  it('should detect a valid authorization callback', () => {
    expect(
      parseAuthCallback(
        `${redirectUrl}?code=test-code&state=${state}`,
        redirectUrl,
      ),
    ).toEqual({
      kind: 'AUTHORIZATION_CODE',
      transactionState: state,
    });
  });

  // TEST 2
  it('should ignore normal browser refresh', () => {
    expect(parseAuthCallback(redirectUrl, redirectUrl)).toEqual({
      kind: 'NONE',
    });
  });

  // TEST 3
  it('should ignore normal application routes', () => {
    expect(parseAuthCallback(`${redirectUrl}products`, redirectUrl)).toEqual({
      kind: 'NONE',
    });
  });

  // TEST 4
  it('should reject callback without state', () => {
    expect(
      parseAuthCallback(`${redirectUrl}?code=test-code`, redirectUrl),
    ).toEqual({ kind: 'INVALID' });
  });

  // TEST 5
  it('should reject invalid transaction state', () => {
    expect(
      parseAuthCallback(
        `${redirectUrl}?code=test-code&state=invalid`,
        redirectUrl,
      ),
    ).toEqual({ kind: 'INVALID' });
  });

  // TEST 6
  it('should reject duplicate state parameters', () => {
    expect(
      parseAuthCallback(
        `${redirectUrl}?code=test&state=${state}&state=${state}`,
        redirectUrl,
      ),
    ).toEqual({ kind: 'INVALID' });
  });

  // TEST 7
  it('should reject duplicate authorization codes', () => {
    expect(
      parseAuthCallback(
        `${redirectUrl}?code=one&code=two&state=${state}`,
        redirectUrl,
      ),
    ).toEqual({ kind: 'INVALID' });
  });

  // TEST 8
  it('should reject an empty authorization code', () => {
    expect(
      parseAuthCallback(`${redirectUrl}?code=&state=${state}`, redirectUrl),
    ).toEqual({ kind: 'INVALID' });
  });

  // TEST 9
  it('should detect an authentication error', () => {
    expect(
      parseAuthCallback(
        `${redirectUrl}?error=access_denied&state=${state}`,
        redirectUrl,
      ),
    ).toEqual({ kind: 'ERROR' });
  });

  // TEST 10
  it('should reject a callback containing code and error', () => {
    expect(
      parseAuthCallback(
        `${redirectUrl}?code=test&error=access_denied&state=${state}`,
        redirectUrl,
      ),
    ).toEqual({ kind: 'INVALID' });
  });

  // TEST 11
  it('should ignore a different origin', () => {
    expect(
      parseAuthCallback(
        `https://external.example/?code=test&state=${state}`,
        redirectUrl,
      ),
    ).toEqual({ kind: 'NONE' });
  });

  // TEST 12
  it('should reject a malformed URL', () => {
    expect(parseAuthCallback('invalid-url', redirectUrl)).toEqual({
      kind: 'INVALID',
    });
  });

  it('accepts encoded code and state values with Keycloak response metadata', () => {
    const query =
      `?code=test%2Bcode%26value%3F&state=%61${state.slice(1)}` +
      '&session_state=test-session&iss=https%3A%2F%2Fissuer.example';

    expect(parseAuthCallback(`${redirectUrl}${query}`, redirectUrl)).toEqual({
      kind: 'AUTHORIZATION_CODE',
      transactionState: state,
    });
  });

  it('accepts an error response with a form-encoded description', () => {
    const query = `?error=access_denied&error_description=User+cancelled&state=${state}`;

    expect(parseAuthCallback(`${redirectUrl}${query}`, redirectUrl)).toEqual({
      kind: 'ERROR',
    });
  });

  it('preserves a regular anchor on the redirect route', () => {
    expect(parseAuthCallback(`${redirectUrl}#overview`, redirectUrl)).toEqual({
      kind: 'NONE',
    });
  });

  it('rejects a callback when the SDK would read a field from the path', () => {
    const redirectWithPathParameter = `${redirectUrl}app&code=other`;

    expect(
      parseAuthCallback(
        `${redirectWithPathParameter}?code=test&state=${state}`,
        redirectWithPathParameter,
      ),
    ).toEqual({ kind: 'INVALID' });
  });

  it.each([
    ['fragment-only code and state', `#code=test&state=${state}`],
    [
      'fragment parameters alongside query parameters',
      `?code=test&state=${state}#code=other`,
    ],
    ['token-only callback parameters', '?id_token=opaque'],
    [
      'a token alongside a code',
      `?code=test&state=${state}&access_token=opaque`,
    ],
    ['encoded code parameter name', `?%63ode=test&state=${state}`],
    [
      'encoded duplicate state parameter',
      `?code=test&state=${state}&st%61te=${state}`,
    ],
    [
      'duplicate session metadata',
      `?code=test&state=${state}&session_state=one&session_state=two`,
    ],
    ['a code parameter nested behind a raw question mark', '?other=?code=test'],
    [
      'a nested code alongside the actual code',
      `?other=?code=other&code=test&state=${state}`,
    ],
    [
      'an ambiguously encoded plus sign in the code',
      `?code=test+value&state=${state}`,
    ],
    ['malformed percent encoding', `?code=test%ZZ&state=${state}`],
    ['non-UTF-8 percent encoding', `?code=test%FF&state=${state}`],
    ['a control character in a code', `?code=test%0A&state=${state}`],
    ['a blank error', `?error=%20&state=${state}`],
    [
      'error metadata alongside a code',
      `?code=test&state=${state}&error_description=Denied`,
    ],
  ])('rejects %s', (_scenario, suffix) => {
    expect(parseAuthCallback(`${redirectUrl}${suffix}`, redirectUrl)).toEqual({
      kind: 'INVALID',
    });
  });
});
