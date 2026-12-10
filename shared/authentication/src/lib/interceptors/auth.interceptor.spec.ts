import { TestBed } from '@angular/core/testing';

import {
  HttpClient,
  HttpContext,
  HttpHeaders,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';

import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { firstValueFrom } from 'rxjs';

import { AuthFacade } from '../facade/auth.facade';
import { TRUSTED_APIS } from '../tokens/trusted-apis.token';
import { SKIP_AUTH } from '../tokens/skip-auth.token';

import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {

  let http: HttpClient;
  let httpTesting: HttpTestingController;

  let generation: number;
  let authenticated: boolean;

  const accessToken = 'mock-access-token';

  const trustedUrl =
    'https://api.commerceops.com/v1/products';

  const facadeMock = {

    get sessionGeneration(): number {
      return generation;
    },

    isAuthenticated: jest.fn(),

    getAccessToken: jest.fn(),

  };

  function deferred<T>() {

    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;

    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });

    return { promise, resolve, reject };

  }

  beforeEach(() => {

    jest.resetAllMocks();

    generation = 1;
    authenticated = true;

    facadeMock.isAuthenticated.mockImplementation(
      () => authenticated
    );

    facadeMock.getAccessToken.mockResolvedValue(
      accessToken
    );

    TestBed.configureTestingModule({

      providers: [

        provideHttpClient(
          withInterceptors([authInterceptor])
        ),

        provideHttpClientTesting(),

        {
          provide: AuthFacade,
          useValue: facadeMock,
        },

        {
          provide: TRUSTED_APIS,
          useValue: [
            {
              origin: 'https://api.commerceops.com',
              pathPrefix: '/v1',
            },
          ],
        },

      ],

    });

    http = TestBed.inject(HttpClient);

    httpTesting = TestBed.inject(
      HttpTestingController
    );

  });

  afterEach(() => {

    httpTesting.verify();

  });

  // TEST 1
  it('should attach Bearer token to trusted API requests',
    async () => {

      const response = firstValueFrom(
        http.get(trustedUrl)
      );

      await Promise.resolve();

      const request = httpTesting.expectOne(
        trustedUrl
      );

      expect(
        request.request.headers.get('Authorization')
      ).toBe(`Bearer ${accessToken}`);

      expect(
        facadeMock.getAccessToken
      ).toHaveBeenCalledTimes(1);

      request.flush({ success: true });

      await expect(response).resolves.toEqual({
        success: true,
      });

  });

  // TEST 2
  it('should not attach tokens to external APIs',
    async () => {

      const url = 'https://external.example.com/products';

      const response = firstValueFrom(
        http.get(url)
      );

      const request = httpTesting.expectOne(url);

      expect(
        request.request.headers.has('Authorization')
      ).toBe(false);

      expect(
        facadeMock.getAccessToken
      ).not.toHaveBeenCalled();

      request.flush({ success: true });

      await response;

  });

  // TEST 3
  it('should reject token attachment to lookalike domains',
    async () => {

      const url =
        'https://api.commerceops.com.evil.com/v1/products';

      const response = firstValueFrom(
        http.get(url)
      );

      const request = httpTesting.expectOne(url);

      expect(
        request.request.headers.has('Authorization')
      ).toBe(false);

      expect(
        facadeMock.getAccessToken
      ).not.toHaveBeenCalled();

      request.flush({});

      await response;

  });

  // TEST 4
  it('should not attach tokens to untrusted API paths',
    async () => {

      const url =
        'https://api.commerceops.com/v10/products';

      const response = firstValueFrom(
        http.get(url)
      );

      const request = httpTesting.expectOne(url);

      expect(
        request.request.headers.has('Authorization')
      ).toBe(false);

      expect(
        facadeMock.getAccessToken
      ).not.toHaveBeenCalled();

      request.flush({});

      await response;

  });

  // TEST 5
  it('should bypass authentication when SKIP_AUTH is enabled',
    async () => {

      const response = firstValueFrom(
        http.get(trustedUrl, {
          context: new HttpContext().set(
            SKIP_AUTH,
            true
          ),
        })
      );

      const request = httpTesting.expectOne(
        trustedUrl
      );

      expect(
        request.request.headers.has('Authorization')
      ).toBe(false);

      expect(
        facadeMock.getAccessToken
      ).not.toHaveBeenCalled();

      request.flush({});

      await response;

  });

  // TEST 6
  it('should preserve explicitly supplied Authorization headers',
    async () => {

      const response = firstValueFrom(
        http.get(trustedUrl, {
          headers: new HttpHeaders({
            Authorization: 'Bearer custom-token',
          }),
        })
      );

      const request = httpTesting.expectOne(
        trustedUrl
      );

      expect(
        request.request.headers.get('Authorization')
      ).toBe('Bearer custom-token');

      expect(
        facadeMock.getAccessToken
      ).not.toHaveBeenCalled();

      request.flush({});

      await response;

  });

  // TEST 7
  it('should forward requests without authorization when token is unavailable',
    async () => {

      facadeMock.getAccessToken.mockResolvedValueOnce(
        null
      );

      const response = firstValueFrom(
        http.get(trustedUrl)
      );

      await Promise.resolve();

      const request = httpTesting.expectOne(
        trustedUrl
      );

      expect(
        request.request.headers.has('Authorization')
      ).toBe(false);

      request.flush({});

      await response;

  });

  // TEST 8
  it('should propagate token retrieval errors without dispatching requests',
    async () => {

      const error = new Error('Token retrieval failed');

      facadeMock.getAccessToken.mockRejectedValueOnce(
        error
      );

      await expect(
        firstValueFrom(http.get(trustedUrl))
      ).rejects.toBe(error);

      httpTesting.expectNone(trustedUrl);

  });

  // TEST 9
  it('should preserve POST method and request body',
    async () => {

      const body = {
        name: 'Laptop',
        price: 50000,
      };

      const response = firstValueFrom(
        http.post(trustedUrl, body)
      );

      await Promise.resolve();

      const request = httpTesting.expectOne({
        method: 'POST',
        url: trustedUrl,
      });

      expect(request.request.body).toEqual(body);

      expect(
        request.request.headers.get('Authorization')
      ).toBe(`Bearer ${accessToken}`);

      request.flush({
        id: 'product-123',
      });

      await expect(response).resolves.toEqual({
        id: 'product-123',
      });

  });

  // TEST 10
  it('should wait for token retrieval before dispatching the request',
    async () => {

      const pending = deferred<string | null>();

      facadeMock.getAccessToken.mockReturnValueOnce(
        pending.promise
      );

      const response = firstValueFrom(
        http.get(trustedUrl)
      );

      httpTesting.expectNone(trustedUrl);

      pending.resolve(accessToken);

      await Promise.resolve();

      const request = httpTesting.expectOne(
        trustedUrl
      );

      expect(
        request.request.headers.get('Authorization')
      ).toBe(`Bearer ${accessToken}`);

      request.flush({});

      await response;

  });

  // TEST 11
  it('should reject requests when logout occurs during token retrieval',
    async () => {

      const pending = deferred<string | null>();

      facadeMock.getAccessToken.mockReturnValueOnce(
        pending.promise
      );

      const response = firstValueFrom(
        http.get(trustedUrl)
      );

      const assertion = expect(response).rejects.toThrow(
        'AUTH_SESSION_CHANGED'
      );

      authenticated = false;
      generation++;

      pending.resolve(null);

      await assertion;

      httpTesting.expectNone(trustedUrl);

  });

  // TEST 12
  it('should reject tokens belonging to an obsolete session generation',
    async () => {

      const pending = deferred<string | null>();

      facadeMock.getAccessToken.mockReturnValueOnce(
        pending.promise
      );

      const response = firstValueFrom(
        http.get(trustedUrl)
      );

      const assertion = expect(response).rejects.toThrow(
        'AUTH_SESSION_CHANGED'
      );

      generation++;
      authenticated = true;

      pending.resolve('obsolete-access-token');

      await assertion;

      httpTesting.expectNone(trustedUrl);

  });

  // TEST 13
  it('should reject tokens when authentication state becomes invalid',
    async () => {

      authenticated = false;

      await expect(
        firstValueFrom(http.get(trustedUrl))
      ).rejects.toThrow('AUTH_SESSION_INVALID');

      httpTesting.expectNone(trustedUrl);

  });

  // TEST 14
  it('should attach access tokens to concurrent normal requests',
    async () => {

      const urls = [
        'https://api.commerceops.com/v1/products',
        'https://api.commerceops.com/v1/orders',
        'https://api.commerceops.com/v1/inventory',
      ];

      const responses = urls.map(url =>
        firstValueFrom(http.get(url))
      );

      await Promise.resolve();

      urls.forEach(url => {

        const request = httpTesting.expectOne(url);

        expect(
          request.request.headers.get('Authorization')
        ).toBe(`Bearer ${accessToken}`);

        request.flush({ success: true });

      });

      await Promise.all(responses);

      expect(
        facadeMock.getAccessToken
      ).toHaveBeenCalledTimes(3);

  });

  // TEST 15
  it('should not dispatch requests after unsubscription during token retrieval',
    async () => {

      const pending = deferred<string | null>();

      facadeMock.getAccessToken.mockReturnValueOnce(
        pending.promise
      );

      const subscription = http.get(
        trustedUrl
      ).subscribe();

      httpTesting.expectNone(trustedUrl);

      subscription.unsubscribe();

      pending.resolve(accessToken);

      await Promise.resolve();

      httpTesting.expectNone(trustedUrl);

  });

});
