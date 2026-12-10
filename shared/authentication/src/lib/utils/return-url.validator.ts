
const MAX_RETURN_URL_LENGTH = 2048;

const VALIDATION_ORIGIN = 'https://commerceops.invalid';

const BLOCKED_ROUTES = [
  '/login',
  '/logout',
  '/auth-error',
  '/auth/callback',
] as const;

export function validateReturnUrl(
  value: unknown,
  allowedRoutes: readonly string[],
): string | null {
  // Reject invalid input types.
  if (typeof value !== 'string') {
    return null;
  }

  // Reject empty, oversized or whitespace-padded URLs.
  if (
    value.length === 0 ||
    value.length > MAX_RETURN_URL_LENGTH ||
    value !== value.trim()
  ) {
    return null;
  }

  // Only root-relative internal URLs are accepted.
  if (!value.startsWith('/') || value.startsWith('//')) {
    return null;
  }

  // Reject backslashes, whitespace and control characters.
 // Reject backslashes and whitespace.
if (/[\s\\]/u.test(value)) {
    return null;
  }

  // Reject ASCII control characters, including DEL.
  for (let index = 0; index < value.length; index++) {
    const charCode = value.charCodeAt(index);

    if (charCode <= 31 || charCode === 127) {
      return null;
    }
  }

  const rawPath = value.split(/[?#]/u, 1)[0];

  // Reject ambiguous encodings, matrix parameters,
  // auxiliary outlets and duplicate path separators.
  if (
    /[%\\;()]/u.test(rawPath) ||
    rawPath.includes('//')
  ) {
    return null;
  }

  // Reject path traversal.
  const segments = rawPath.split('/');

  if (
    segments.some(
      segment => segment === '.' || segment === '..',
    )
  ) {
    return null;
  }

  try {
    const parsedUrl = new URL(value, VALIDATION_ORIGIN);

    if (parsedUrl.origin !== VALIDATION_ORIGIN) {
      return null;
    }

    const pathname = parsedUrl.pathname;

    const matchesRoute = (route: string): boolean =>
      pathname === route ||
      pathname.startsWith(`${route}/`);

    // Prevent authentication redirect loops.
    if (BLOCKED_ROUTES.some(matchesRoute)) {
      return null;
    }

    // Only explicitly permitted application routes.
    if (!allowedRoutes.some(matchesRoute)) {
      return null;
    }

    // Preserve query parameters and fragment.
    return value;
  } catch {
    return null;
  }
}
