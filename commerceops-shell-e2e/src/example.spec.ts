import { expect, test, type BrowserContext } from '@playwright/test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';

async function routeTestIdentityProvider(
  context: BrowserContext,
): Promise<void> {
  const issuer = 'http://localhost:8080/realms/commerceops';
  const endpoint = `${issuer}/protocol/openid-connect`;
  const redirectUri = 'http://localhost:4200/';
  const clientId = 'commerceops-shell';
  const code = 'playwright-authorization-code';
  const kid = 'playwright-signing-key';
  const subject = 'playwright-viewer';
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  let transaction: { nonce: string; challenge: string } | undefined;

  const headers = {
    'access-control-allow-origin': new URL(redirectUri).origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type',
  };

  // Exercise the browser's real redirect and exchange with this test-only provider.
  await context.route(`${issuer}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const { searchParams } = url;
    const respond = (json: unknown, status = 200) =>
      route.fulfill({ headers, json, status });

    if (request.method() === 'OPTIONS') {
      return route.fulfill({ headers, status: 204 });
    }

    switch (`${url.origin}${url.pathname}`) {
      case `${issuer}/.well-known/openid-configuration`:
        return respond({
          issuer,
          authorization_endpoint: `${endpoint}/auth`,
          token_endpoint: `${endpoint}/token`,
          jwks_uri: `${endpoint}/certs`,
          userinfo_endpoint: `${endpoint}/userinfo`,
        });
      case `${endpoint}/auth`: {
        const state = searchParams.get('state');
        const nonce = searchParams.get('nonce');
        const challenge = searchParams.get('code_challenge');
        if (
          !state ||
          !nonce ||
          !challenge ||
          searchParams.get('code_challenge_method') !== 'S256' ||
          searchParams.get('client_id') !== clientId ||
          searchParams.get('redirect_uri') !== redirectUri
        ) {
          return respond({ error: 'invalid_request' }, 400);
        }

        transaction = { nonce, challenge };
        const callback = new URL(redirectUri);
        callback.search = new URLSearchParams({ code, state }).toString();
        // WebKit cannot fulfill an intercepted request with a 302 response.
        return route.fulfill({
          contentType: 'text/html',
          body: `<meta http-equiv="refresh" content="0;url=${callback.href.replaceAll('&', '&amp;')}">`,
        });
      }
      case `${endpoint}/token`: {
        const params = new URLSearchParams(request.postData() ?? '');
        const verifier = params.get('code_verifier') ?? '';
        if (
          request.method() !== 'POST' ||
          !transaction ||
          params.get('code') !== code ||
          params.get('grant_type') !== 'authorization_code' ||
          params.get('client_id') !== clientId ||
          params.get('redirect_uri') !== redirectUri ||
          createHash('sha256').update(verifier).digest('base64url') !==
            transaction.challenge
        ) {
          return respond({ error: 'invalid_grant' }, 400);
        }

        const now = Math.floor(Date.now() / 1000);
        const claims = {
          sub: subject,
          iss: issuer,
          aud: clientId,
          iat: now,
          exp: now + 600,
          nonce: transaction.nonce,
          resource_access: {
            [clientId]: { roles: ['dashboard:view', 'product:view'] },
          },
        };
        transaction = undefined;
        const signingInput = [{ alg: 'RS256', kid }, claims]
          .map((part) =>
            Buffer.from(JSON.stringify(part)).toString('base64url'),
          )
          .join('.');
        const signature = sign(
          'sha256',
          Buffer.from(signingInput),
          privateKey,
        ).toString('base64url');
        const token = `${signingInput}.${signature}`;
        return respond({
          id_token: token,
          access_token: token,
          token_type: 'Bearer',
          expires_in: 600,
        });
      }
      case `${endpoint}/certs`:
        return respond({
          keys: [{ ...publicKey.export({ format: 'jwk' }), kid, use: 'sig' }],
        });
      case `${endpoint}/userinfo`:
        return respond({ sub: subject });
      default:
        return respond({ error: 'not_found' }, 404);
    }
  });
}

test.describe('CommerceOps Shell Navigation', () => {
  test('should navigate from Dashboard to Products MFE', async ({
    page,
    context,
  }) => {
    await routeTestIdentityProvider(context);
    // The CI shell build should also exercise the local, real products remote.
    await context.route('**/federation.manifest.prod.json', (route) =>
      route.fulfill({
        json: {
          'commerceops-products': 'http://localhost:4201/remoteEntry.json',
        },
      }),
    );

    // Navigate to the dashboard
    await page.goto('/dashboard');
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === '/login' &&
        url.searchParams.get('returnUrl') === '/dashboard',
    );
    await page.getByRole('button', { name: 'Sign in securely' }).click();

    // Verify dashboard is accessible
    await expect(page).toHaveURL(/\/dashboard/);

    // Navigate to the Products remote
    await page.goto('/products');

    // Verify the remote route loaded
    await expect(page).toHaveURL(/\/products/);

    // Verify the Products MFE rendered
    await expect(page.locator('app-products-page')).toBeVisible();

    // Ensure the remote-unavailable fallback is not displayed
    await expect(page.locator('co-remote-unavailable')).toHaveCount(0);
  });
});
