const TRANSACTION_STATE_PATTERN = /^[a-f0-9]{64}$/u;
const PRINTABLE_ASCII_PATTERN = /^[ -~]+$/u;

const SDK_QUERY_PARAMETERS = ['code', 'state', 'session_state'];
const TOKEN_PARAMETERS = ['access_token', 'id_token', 'refresh_token', 'token'];
const CALLBACK_MARKERS = ['code', 'state', 'error', ...TOKEN_PARAMETERS];
const RESPONSE_PARAMETERS = [
  ...CALLBACK_MARKERS,
  'session_state',
  'iss',
  'error_description',
  'error_uri',
];

export type AuthCallback =
  | {
      readonly kind: 'NONE';
    }
  | {
      readonly kind: 'INVALID';
    }
  | {
      readonly kind: 'ERROR';
    }
  | {
      readonly kind: 'AUTHORIZATION_CODE';
      readonly transactionState: string;
    };

export function parseAuthCallback(
  currentUrl: string,
  redirectUrl: string,
): AuthCallback {
  try {
    const url = new URL(currentUrl);
    const redirect = new URL(redirectUrl);

    if (url.origin !== redirect.origin || url.pathname !== redirect.pathname) {
      return { kind: 'NONE' };
    }

    const query = url.search.slice(1);
    const callbackMarkers = new URLSearchParams(
      `${query}&${url.hash.slice(1)}`.replace(/[?#]/gu, '&'),
    );

    if (!CALLBACK_MARKERS.some((name) => callbackMarkers.has(name))) {
      return { kind: 'NONE' };
    }

    const params = url.searchParams;
    if (
      url.hash ||
      query.includes('?') ||
      TOKEN_PARAMETERS.some((name) => params.has(name)) ||
      RESPONSE_PARAMETERS.some((name) => params.getAll(name).length > 1)
    ) {
      return { kind: 'INVALID' };
    }

    // URLSearchParams accepts malformed escapes. Check the raw encoding before
    // giving the URL to an SDK that decodes values with decodeURIComponent.
    decodeURIComponent(query);

    // The SDK looks for literal field names anywhere in the original URL.
    // Require its decoded values to match our query-only interpretation.
    const matchesSdkDecoding = SDK_QUERY_PARAMETERS.every((name) => {
      const value = params.get(name);
      const rawValue = new RegExp(`[?&#]${name}=([^&#]*)`, 'u').exec(
        currentUrl,
      )?.[1];
      return rawValue === undefined
        ? value === null
        : decodeURIComponent(rawValue) === value;
    });

    const state = params.get('state');
    if (
      !matchesSdkDecoding ||
      !state ||
      !TRANSACTION_STATE_PATTERN.test(state)
    ) {
      return { kind: 'INVALID' };
    }

    const code = params.get('code');
    const error = params.get('error');
    if (error !== null) {
      if (
        code !== null ||
        !error.trim() ||
        !PRINTABLE_ASCII_PATTERN.test(error)
      ) {
        return { kind: 'INVALID' };
      }

      return { kind: 'ERROR' };
    }

    if (
      !code?.trim() ||
      !PRINTABLE_ASCII_PATTERN.test(code) ||
      params.has('error_description') ||
      params.has('error_uri')
    ) {
      return { kind: 'INVALID' };
    }

    return {
      kind: 'AUTHORIZATION_CODE',
      transactionState: state,
    };
  } catch {
    return { kind: 'INVALID' };
  }
}
