import { TestBed } from '@angular/core/testing';

import {
  HttpClient,
  HttpParams,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';

import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { firstValueFrom } from 'rxjs';

import { AuthFacade } from '../facade/auth.facade';
import { AUTH_CONFIG } from '../providers/auth.tokens';

import {
  tokenRenewalFailureInterceptor,
} from './token-renewal-failure.interceptor';

describe('tokenRenewalFailureInterceptor', () => {

  let http: HttpClient;
  let httpMock: HttpTestingController;

  let generation: number;

  const authority =
    'http://localhost:8080/realms/commerceops';

  const endpoint =
    `${authority}/protocol/openid-connect/token`;

  const facade = {
    get sessionGeneration() {
      return generation;
    },

    isAuthenticated: jest.fn(),

    expireSession: jest.fn(),
  };

  beforeEach(() => {

    generation = 7;

    facade.isAuthenticated
      .mockReset()
      .mockReturnValue(true);

    facade.expireSession
      .mockReset()
      .mockImplementation(
        (expectedGeneration: number) =>
          expectedGeneration === generation,
      );

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([
            tokenRenewalFailureInterceptor,
          ]),
        ),

        provideHttpClientTesting(),

        {
          provide: AUTH_CONFIG,
          useValue: {
            provider: 'OIDC',
            authority,
          },
        },

        {
          provide: AuthFacade,
          useValue: facade,
        },
      ],
    });

    http = TestBed.inject(HttpClient);

    httpMock =
      TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function refreshBody(): HttpParams {
    return new HttpParams()
      .set('grant_type', 'refresh_token')
      .set('refresh_token', 'mock-refresh-token');
  }

  it('should expire session for invalid_grant',
    async () => {

      const result = firstValueFrom(
        http.post(endpoint, refreshBody()),
      );

      const request = httpMock.expectOne(endpoint);

      request.flush(
        { error: 'invalid_grant' },
        {
          status: 400,
          statusText: 'Bad Request',
        },
      );

      await expect(result).rejects.toMatchObject({
        status: 400,
      });

      expect(facade.expireSession)
        .toHaveBeenCalledTimes(1);

      expect(facade.expireSession)
        .toHaveBeenCalledWith(7);
    });

  it('should support URL-encoded string bodies',
    async () => {

      const result = firstValueFrom(
        http.post(
          endpoint,
          'grant_type=refresh_token&refresh_token=mock',
        ),
      );

      httpMock.expectOne(endpoint).flush(
        { error: 'invalid_grant' },
        {
          status: 400,
          statusText: 'Bad Request',
        },
      );

      await expect(result).rejects.toMatchObject({
        status: 400,
      });

      expect(facade.expireSession)
        .toHaveBeenCalledWith(7);
    });

  it.each([408, 429, 500, 502, 503, 504])(
    'should not expire session for HTTP %s',
    async (status) => {

      const result = firstValueFrom(
        http.post(endpoint, refreshBody()),
      );

      httpMock.expectOne(endpoint).flush(
        { error: 'temporarily_unavailable' },
        {
          status,
          statusText: 'Temporary Failure',
        },
      );

      await expect(result).rejects.toMatchObject({
        status,
      });

      expect(facade.expireSession)
        .not.toHaveBeenCalled();
    },
  );

  it('should not expire session on network failure',
    async () => {

      const result = firstValueFrom(
        http.post(endpoint, refreshBody()),
      );

      httpMock.expectOne(endpoint).error(
        new ProgressEvent('error'),
      );

      await expect(result).rejects.toMatchObject({
        status: 0,
      });

      expect(facade.expireSession)
        .not.toHaveBeenCalled();
    });

  it('should ignore authorization-code exchange',
    async () => {

      const body = new HttpParams()
        .set('grant_type', 'authorization_code');

      const result = firstValueFrom(
        http.post(endpoint, body),
      );

      httpMock.expectOne(endpoint).flush(
        { error: 'invalid_grant' },
        {
          status: 400,
          statusText: 'Bad Request',
        },
      );

      await expect(result).rejects.toMatchObject({
        status: 400,
      });

      expect(facade.expireSession)
        .not.toHaveBeenCalled();
    });

  it('should ignore untrusted endpoints',
    async () => {

      const url = 'https://untrusted.example/token';

      const result = firstValueFrom(
        http.post(url, refreshBody()),
      );

      httpMock.expectOne(url).flush(
        { error: 'invalid_grant' },
        {
          status: 400,
          statusText: 'Bad Request',
        },
      );

      await expect(result).rejects.toMatchObject({
        status: 400,
      });

      expect(facade.expireSession)
        .not.toHaveBeenCalled();
    });

  it('should preserve the original session generation',
    async () => {

      const result = firstValueFrom(
        http.post(endpoint, refreshBody()),
      );

      const request = httpMock.expectOne(endpoint);

      // Simulate a new authenticated session.
      generation = 8;

      request.flush(
        { error: 'invalid_grant' },
        {
          status: 400,
          statusText: 'Bad Request',
        },
      );

      await expect(result).rejects.toMatchObject({
        status: 400,
      });

      expect(facade.expireSession)
        .toHaveBeenCalledWith(7);

      expect(facade.expireSession.mock.results[0].value)
        .toBe(false);
    });

  it('should not expire an unauthenticated session',
    async () => {

      facade.isAuthenticated.mockReturnValue(false);

      const result = firstValueFrom(
        http.post(endpoint, refreshBody()),
      );

      httpMock.expectOne(endpoint).flush(
        { error: 'invalid_grant' },
        {
          status: 400,
          statusText: 'Bad Request',
        },
      );

      await expect(result).rejects.toMatchObject({
        status: 400,
      });

      expect(facade.expireSession)
        .not.toHaveBeenCalled();
    });

  it('should preserve successful renewal responses',
    async () => {

      const response = {
        access_token: 'new-access-token',
      };

      const result = firstValueFrom(
        http.post(endpoint, refreshBody()),
      );

      httpMock.expectOne(endpoint).flush(response);

      await expect(result).resolves.toEqual(response);

      expect(facade.expireSession)
        .not.toHaveBeenCalled();
    });
});
