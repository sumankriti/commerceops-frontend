import type { TrustedApi } from '../contracts/trusted-api';

export function isTrustedApiUrl(
  requestUrl: string,
  trustedApis: readonly TrustedApi[],
): boolean {

  try {

    const url = new URL(requestUrl);

    // Reject unsupported protocols.
    if (
      url.protocol !== 'https:' &&
      url.protocol !== 'http:'
    ) {
      return false;
    }

    // Reject embedded URL credentials.
    if (url.username || url.password) {
      return false;
    }

    return trustedApis.some(api => {

      // Exact protocol, hostname and port matching.
      if (url.origin !== api.origin) {
        return false;
      }

      // Reject invalid path configuration.
      if (
        !api.pathPrefix.startsWith('/') ||
        api.pathPrefix.includes('?') ||
        api.pathPrefix.includes('#')
      ) {
        return false;
      }

      const prefix = api.pathPrefix.replace(/\/+$/, '');

      // Prevent ambiguous encoded path separators.
      if (/%(?:2f|5c|25)/i.test(url.pathname)) {
        return false;
      }

      // Allow the configured path and its descendants.
      return (
        url.pathname === prefix ||
        url.pathname.startsWith(`${prefix}/`)
      );

    });

  } catch {

    // Invalid or unsupported URL.
    return false;

  }

}
