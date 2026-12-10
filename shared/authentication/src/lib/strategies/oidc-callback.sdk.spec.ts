import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  AbstractLoggerService,
  AbstractSecurityStorage,
  OidcSecurityService,
} from 'angular-auth-oidc-client';
import { generateKeyPairSync, sign, webcrypto } from 'node:crypto';
import { filter, firstValueFrom, Subject } from 'rxjs';

import type { OidcAuthConfig } from '../contracts/auth-config';
import type { AuthStrategy } from '../contracts/auth-strategy';
import { AUTH_STRATEGY } from '../providers/auth.tokens';
import { provideAuth } from '../providers/provide-auth';

describe('OIDC callback with the installed SDK', () => {
  const config: OidcAuthConfig = {
    tenantId: 'callback-test',
    provider: 'OIDC',
    authority: 'https://idp.example.test/realms/commerceops',
    clientId: 'commerceops-shell',
    redirectUrl: `${window.location.origin}/auth/callback`,
    postLogoutRedirectUri: window.location.origin,
    scopes: ['openid', 'profile'],
  };
  const state = 'a'.repeat(64);
  const code = 'synthetic-authorization-code';
  const codeVerifier = 'v'.repeat(64);
  const nonce = 'synthetic-nonce';
  const oidcEndpoint = `${config.authority}/protocol/openid-connect`;
  const tokenEndpoint = `${oidcEndpoint}/token`;

  let strategy: AuthStrategy;
  let sdk: OidcSecurityService;
  let http: HttpTestingController;
  let originalUrl: string;
  let requestUrls: Subject<string>;

  beforeEach(async () => {
    originalUrl = window.location.href;
    const storage = new Map<string, string>();
    requestUrls = new Subject<string>();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(
          withInterceptors([
            (request, next) => {
              requestUrls.next(request.url);
              return next(request);
            },
          ]),
        ),
        provideHttpClientTesting(),
        provideAuth(config),
        {
          provide: AbstractSecurityStorage,
          useValue: {
            read: (key: string) => storage.get(key) ?? null,
            write: (key: string, value: string) => storage.set(key, value),
            remove: (key: string) => storage.delete(key),
          },
        },
      ],
    });

    strategy = TestBed.inject(AUTH_STRATEGY);
    http = TestBed.inject(HttpTestingController);
    sdk = TestBed.inject(OidcSecurityService);
    const sdkConfig = await firstValueFrom(sdk.getConfiguration());
    const discovery = firstValueFrom(sdk.preloadAuthWellKnownDocument());
    http
      .expectOne(`${config.authority}/.well-known/openid-configuration`)
      .flush({ issuer: config.authority });
    await discovery;

    // Simulate the PKCE verifier and nonce persisted by the SDK before redirecting to the IdP.
    const sdkConfigId = sdkConfig?.configId;
    if (!sdkConfigId) throw new Error('Missing OIDC SDK test configuration');
    const stored: Record<string, unknown> = JSON.parse(
      storage.get(sdkConfigId) ?? '{}',
    );
    storage.set(
      sdkConfigId,
      JSON.stringify({ ...stored, codeVerifier, authNonce: nonce }),
    );
    expect(await firstValueFrom(sdk.setState(state))).toBe(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    window.history.replaceState(null, '', originalUrl);
    http.verify();
  });

  it('sends a matching callback to the SDK token endpoint with PKCE and rejects a failed exchange', async () => {
    const logger = TestBed.inject(AbstractLoggerService);
    const logError = jest
      .spyOn(logger, 'logError')
      .mockImplementation(() => undefined);
    const logWarning = jest
      .spyOn(logger, 'logWarning')
      .mockImplementation(() => undefined);
    const logDebug = jest
      .spyOn(logger, 'logDebug')
      .mockImplementation(() => undefined);
    window.history.replaceState(
      null,
      '',
      `${config.redirectUrl}?code=${code}&state=${state}`,
    );

    const initialization = strategy.initialize();
    await Promise.resolve();

    const exchange = http.expectOne({ method: 'POST', url: tokenEndpoint });
    const body = new URLSearchParams(exchange.request.body);
    expect(body.get('grant_type')).toBe('authorization_code');
    expect(body.get('code')).toBe(code);
    expect(body.get('code_verifier')).toBe(codeVerifier);
    expect(body.get('redirect_uri')).toBe(config.redirectUrl);
    expect(body.get('client_id')).toBe(config.clientId);
    exchange.flush(
      {
        error: 'invalid_grant',
        error_description: `Rejected ${code} for ${state}`,
      },
      { status: 400, statusText: 'Bad Request' },
    );

    await expect(initialization).resolves.toEqual({
      status: 'ERROR',
      errorCode: 'OIDC_AUTHENTICATION_FAILED',
    });
    expect(strategy.hasValidatedCallback?.(state)).toBe(false);
    expect(logError).not.toHaveBeenCalled();
    expect(logWarning).not.toHaveBeenCalled();
    expect(logDebug).not.toHaveBeenCalled();
  });

  it('rejects a mismatched callback before the SDK sends a token request', async () => {
    const mismatchedState = 'b'.repeat(64);
    window.history.replaceState(
      null,
      '',
      `${config.redirectUrl}?code=${code}&state=${mismatchedState}`,
    );

    await expect(strategy.initialize()).resolves.toEqual({
      status: 'ERROR',
      errorCode: 'OIDC_AUTHENTICATION_FAILED',
    });
    http.expectNone(tokenEndpoint);
    expect(strategy.hasValidatedCallback?.(mismatchedState)).toBe(false);
  });

  it('publishes callback evidence after the SDK validates the exchanged tokens', async () => {
    jest
      .spyOn(window, 'crypto', 'get')
      .mockReturnValue(webcrypto as unknown as Crypto);
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const kid = 'callback-test-key';
    const now = Math.floor(Date.now() / 1000);
    const claims = {
      sub: 'synthetic-user',
      iss: config.authority,
      aud: config.clientId,
      iat: now,
      exp: now + 600,
      nonce,
    };
    const signingInput = [{ alg: 'RS256', kid }, claims]
      .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
      .join('.');
    const signature = sign(
      'sha256',
      Buffer.from(signingInput),
      privateKey,
    ).toString('base64url');
    const jwt = `${signingInput}.${signature}`;
    window.history.replaceState(
      null,
      '',
      `${config.redirectUrl}?code=${code}&state=${state}`,
    );
    const userInfoEndpoint = `${oidcEndpoint}/userinfo`;
    const userInfoRequested = firstValueFrom(
      requestUrls.pipe(filter((url) => url === userInfoEndpoint)),
    );

    const initialization = strategy.initialize();
    await Promise.resolve();

    http.expectOne({ method: 'POST', url: tokenEndpoint }).flush({
      id_token: jwt,
      access_token: jwt,
      expires_in: 600,
      token_type: 'Bearer',
    });
    http.expectOne({ method: 'GET', url: `${oidcEndpoint}/certs` }).flush({
      keys: [{ ...publicKey.export({ format: 'jwk' }), kid, use: 'sig' }],
    });
    await Promise.race([userInfoRequested, initialization]);
    http
      .expectOne({ method: 'GET', url: userInfoEndpoint })
      .flush({ sub: claims.sub });

    await expect(initialization).resolves.toMatchObject({
      status: 'AUTHENTICATED',
    });
    expect(
      (await firstValueFrom(sdk.getAuthenticationResult()))?.state === state,
    ).toBe(true);
    expect(strategy.hasValidatedCallback?.(state)).toBe(true);

    // The SDK cleaned the callback URL; the next check can only restore the cached session.
    await expect(strategy.initialize()).resolves.toMatchObject({
      status: 'AUTHENTICATED',
    });
    expect(strategy.hasValidatedCallback?.(state)).toBe(false);
  });
});
