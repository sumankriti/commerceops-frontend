import { TestBed } from '@angular/core/testing';
import {
  HttpClient,
  HttpContext,
  HttpContextToken,
  HttpHeaders,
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
import { TokenRenewalCoordinator } from '../services/token-renewal-coordinator';
import { TRUSTED_APIS } from '../tokens/trusted-apis.token';
import { SKIP_AUTH } from '../tokens/skip-auth.token';
import { SKIP_AUTH_RETRY } from '../tokens/skip-auth-retry.token';
import { AUTH_SESSION_GENERATION } from '../tokens/auth-session-generation.token';
import { authInterceptor } from './auth.interceptor';
import { authRecoveryInterceptor } from './auth-recovery.interceptor';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('authentication and recovery interceptor chain', () => {
  const URL = 'https://api.commerceops.com/api/products';
  const OLD = 'old-access-token';
  const NEW = 'new-access-token';
  let http: HttpClient;
  let testing: HttpTestingController;
  let generation: number;
  let authenticated: boolean;
  let token: string | null;
  const facade = {
    get sessionGeneration() {
      return generation;
    },
    isAuthenticated: jest.fn(),
    getAccessToken: jest.fn(),
    refreshAccessToken: jest.fn(),
  };

  beforeEach(() => {
    jest.resetAllMocks();
    generation = 1;
    authenticated = true;
    token = OLD;
    facade.isAuthenticated.mockImplementation(() => authenticated);
    facade.getAccessToken.mockImplementation(async () => token);
    facade.refreshAccessToken.mockImplementation(async () => {
      token = NEW;
      return NEW;
    });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(
          withInterceptors([authInterceptor, authRecoveryInterceptor]),
        ),
        provideHttpClientTesting(),
        TokenRenewalCoordinator,
        { provide: AuthFacade, useValue: facade },
        {
          provide: TRUSTED_APIS,
          useValue: [
            { origin: 'https://api.commerceops.com', pathPrefix: '/api' },
          ],
        },
      ],
    });
    http = TestBed.inject(HttpClient);
    testing = TestBed.inject(HttpTestingController);
  });
  afterEach(() => testing.verify());

  async function settle() {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  }
  function unauthorized(url = URL) {
    testing
      .expectOne(url)
      .flush(
        { message: 'Unauthorized' },
        { status: 401, statusText: 'Unauthorized' },
      );
  }
  function retrySuccess(url = URL, expected = NEW) {
    const req = testing.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${expected}`);
    req.flush({ ok: true });
  }
  function logout() {
    generation++;
    authenticated = false;
    token = null;
  }

  it('1: does not renew successful requests', async () => {
    const result = firstValueFrom(http.get(URL));
    await settle();
    retrySuccess(URL, OLD);
    await expect(result).resolves.toEqual({ ok: true });
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('2: renews and retries a trusted GET', async () => {
    const result = firstValueFrom(http.get(URL));
    await settle();
    unauthorized();
    await settle();
    retrySuccess();
    await expect(result).resolves.toEqual({ ok: true });
    expect(facade.refreshAccessToken).toHaveBeenCalledTimes(1);
  });
  it('3: reuses a newer token', async () => {
    const result = firstValueFrom(http.get(URL));
    await settle();
    token = NEW;
    unauthorized();
    await settle();
    retrySuccess();
    await result;
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('4: stops after a second 401', async () => {
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toMatchObject({ status: 401 });
    await settle();
    unauthorized();
    await settle();
    unauthorized();
    await assertion;
    testing.expectNone(URL);
    expect(facade.refreshAccessToken).toHaveBeenCalledTimes(1);
  });
  it.each([403, 500])('5–6: does not renew HTTP %s', async (status) => {
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toMatchObject({ status });
    await settle();
    testing.expectOne(URL).flush(null, { status, statusText: 'Failure' });
    await assertion;
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('7: excludes external origins', async () => {
    const url = 'https://external.example.com/products';
    const result = firstValueFrom(http.get(url));
    const assertion = expect(result).rejects.toMatchObject({ status: 401 });
    await settle();
    const req = testing.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    await assertion;
    expect(facade.getAccessToken).not.toHaveBeenCalled();
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('8: does not replay POST', async () => {
    const result = firstValueFrom(http.post(URL, { quantity: 1 }));
    const assertion = expect(result).rejects.toMatchObject({ status: 401 });
    await settle();
    const req = testing.expectOne(URL);
    expect(req.request.body).toEqual({ quantity: 1 });
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${OLD}`);
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    await assertion;
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
    testing.expectNone(URL);
  });
  it('9: honors SKIP_AUTH', async () => {
    const result = firstValueFrom(
      http.get(URL, { context: new HttpContext().set(SKIP_AUTH, true) }),
    );
    const assertion = expect(result).rejects.toMatchObject({ status: 401 });
    await settle();
    const req = testing.expectOne(URL);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    await assertion;
    expect(facade.getAccessToken).not.toHaveBeenCalled();
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('10: honors SKIP_AUTH_RETRY while attaching token', async () => {
    const result = firstValueFrom(
      http.get(URL, { context: new HttpContext().set(SKIP_AUTH_RETRY, true) }),
    );
    const assertion = expect(result).rejects.toMatchObject({ status: 401 });
    await settle();
    const req = testing.expectOne(URL);
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${OLD}`);
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    await assertion;
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('11: preserves manually supplied credentials', async () => {
    const result = firstValueFrom(
      http.get(URL, {
        headers: new HttpHeaders({ Authorization: 'Bearer custom' }),
      }),
    );
    const assertion = expect(result).rejects.toMatchObject({ status: 401 });
    await settle();
    const req = testing.expectOne(URL);
    expect(req.request.headers.get('Authorization')).toBe('Bearer custom');
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    await assertion;
    expect(facade.getAccessToken).not.toHaveBeenCalled();
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it.each([null, OLD])(
    '12–13: rejects unusable renewal result %s',
    async (value) => {
      facade.refreshAccessToken.mockResolvedValue(value);
      const result = firstValueFrom(http.get(URL));
      const assertion = expect(result).rejects.toMatchObject({
        status: 401,
        error: { message: 'Unauthorized' },
      });
      await settle();
      unauthorized();
      await assertion;
      testing.expectNone(URL);
      expect(facade.refreshAccessToken).toHaveBeenCalledTimes(1);
    },
  );
  it('14: propagates renewal failure', async () => {
    const error = new Error('TOKEN_RENEWAL_FAILED');
    facade.refreshAccessToken.mockRejectedValue(error);
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toBe(error);
    await settle();
    unauthorized();
    await assertion;
    testing.expectNone(URL);
  });
  it('15: does not renew unauthenticated requests', async () => {
    logout();
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toMatchObject({ status: 401 });
    await settle();
    const req = testing.expectOne(URL);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    await assertion;
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('16: rejects a 401 arriving after logout', async () => {
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toThrow('AUTH_SESSION_CHANGED');
    await settle();
    logout();
    unauthorized();
    await assertion;
    testing.expectNone(URL);
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('17: rejects logout during current token lookup', async () => {
    const pending = deferred<string | null>();
    facade.getAccessToken
      .mockResolvedValueOnce(OLD)
      .mockReturnValueOnce(pending.promise);
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toThrow('AUTH_SESSION_CHANGED');
    await settle();
    unauthorized();
    await settle();
    expect(facade.getAccessToken).toHaveBeenCalledTimes(2);
    logout();
    pending.resolve(NEW);
    await assertion;
    testing.expectNone(URL);
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('18: rejects logout during renewal', async () => {
    const pending = deferred<string | null>();
    facade.refreshAccessToken.mockReturnValue(pending.promise);
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toThrow('AUTH_SESSION_CHANGED');
    await settle();
    unauthorized();
    await settle();
    expect(facade.refreshAccessToken).toHaveBeenCalledTimes(1);
    logout();
    pending.resolve(NEW);
    await assertion;
    testing.expectNone(URL);
  });
  it('19: never replays an old request under a new user', async () => {
    const pending = deferred<string | null>();
    facade.refreshAccessToken.mockReturnValue(pending.promise);
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toThrow('AUTH_SESSION_CHANGED');
    await settle();
    unauthorized();
    await settle();
    logout();
    generation++;
    authenticated = true;
    token = 'user-b-token';
    pending.resolve(NEW);
    await assertion;
    testing.expectNone(URL);
  });
  it.each([2, 100])(
    '20–21: shares one renewal across %s overlapping 401s',
    async (count) => {
      const pending = deferred<string | null>();
      facade.refreshAccessToken.mockReturnValue(pending.promise);
      const results = Array.from({ length: count }, () =>
        firstValueFrom(http.get(URL)),
      );
      const all = Promise.all(results);
      await settle();
      const requests = testing.match(URL);
      expect(requests).toHaveLength(count);
      for (const req of requests) {
        expect(req.request.headers.get('Authorization')).toBe(`Bearer ${OLD}`);
        req.flush(null, { status: 401, statusText: 'Unauthorized' });
      }
      await settle();
      expect(facade.refreshAccessToken).toHaveBeenCalledTimes(1);
      testing.expectNone(URL);
      token = NEW;
      pending.resolve(NEW);
      await settle();
      const retries = testing.match(URL);
      expect(retries).toHaveLength(count);
      for (const req of retries) {
        expect(req.request.headers.get('Authorization')).toBe(`Bearer ${NEW}`);
        req.flush({ ok: true });
      }
      await expect(all).resolves.toEqual(
        Array.from({ length: count }, () => ({ ok: true })),
      );
      expect(facade.refreshAccessToken).toHaveBeenCalledTimes(1);
    },
  );
  it('22: reuses token for a delayed 401 after renewal completes', async () => {
    const a = firstValueFrom(http.get(`${URL}/a`));
    const b = firstValueFrom(http.get(`${URL}/b`));
    await settle();
    unauthorized(`${URL}/a`);
    await settle();
    retrySuccess(`${URL}/a`);
    await a;
    unauthorized(`${URL}/b`);
    await settle();
    retrySuccess(`${URL}/b`);
    await b;
    expect(facade.refreshAccessToken).toHaveBeenCalledTimes(1);
  });
  it('23: does not retry an unsubscribed request during renewal', async () => {
    const pending = deferred<string | null>();
    facade.refreshAccessToken.mockReturnValue(pending.promise);
    const next = jest.fn();
    const error = jest.fn();
    const sub = http.get(URL).subscribe({ next, error });
    await settle();
    unauthorized();
    await settle();
    expect(facade.refreshAccessToken).toHaveBeenCalledTimes(1);
    sub.unsubscribe();
    pending.resolve(NEW);
    await settle();
    testing.expectNone(URL);
    expect(next).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
  it('24: preserves query parameters and custom headers', async () => {
    const result = firstValueFrom(
      http.get(URL, {
        params: new HttpParams().set('page', '2'),
        headers: new HttpHeaders({ 'X-Request-Id': 'request-1' }),
      }),
    );
    await settle();
    unauthorized(`${URL}?page=2`);
    await settle();
    const retry = testing.expectOne(`${URL}?page=2`);
    expect(retry.request.params.get('page')).toBe('2');
    expect(retry.request.headers.get('X-Request-Id')).toBe('request-1');
    expect(retry.request.headers.get('Authorization')).toBe(`Bearer ${NEW}`);
    retry.flush({ ok: true });
    await result;
  });
  it('25: preserves context without mutating original session metadata', async () => {
    const CUSTOM = new HttpContextToken(() => 'default');
    const context = new HttpContext().set(CUSTOM, 'custom');
    const result = firstValueFrom(http.get(URL, { context }));
    await settle();
    const req = testing.expectOne(URL);
    expect(req.request.context.get(CUSTOM)).toBe('custom');
    expect(req.request.context.get(AUTH_SESSION_GENERATION)).toBe(1);
    expect(context.get(AUTH_SESSION_GENERATION)).toBeNull();
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    await settle();
    const retry = testing.expectOne(URL);
    expect(retry.request.context.get(CUSTOM)).toBe('custom');
    expect(retry.request.context.get(AUTH_SESSION_GENERATION)).toBe(1);
    retry.flush({ ok: true });
    await result;
  });
  it('26: does not renew on network failure', async () => {
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toMatchObject({ status: 0 });
    await settle();
    testing.expectOne(URL).error(new ProgressEvent('error'));
    await assertion;
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('27: excludes untrusted paths on trusted origin', async () => {
    const url = 'https://api.commerceops.com/api-malicious/products';
    const result = firstValueFrom(http.get(url));
    const assertion = expect(result).rejects.toMatchObject({ status: 401 });
    await settle();
    const req = testing.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
    await assertion;
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it.each(['PUT', 'PATCH', 'DELETE'])(
    '28–30: does not replay %s',
    async (method) => {
      const result = firstValueFrom(http.request(method, URL));
      const assertion = expect(result).rejects.toMatchObject({ status: 401 });
      await settle();
      unauthorized();
      await assertion;
      testing.expectNone(URL);
      expect(facade.refreshAccessToken).not.toHaveBeenCalled();
    },
  );
  it('31: allows HEAD recovery', async () => {
    const result = firstValueFrom(http.head(URL));
    await settle();
    unauthorized();
    await settle();
    const req = testing.expectOne(URL);
    expect(req.request.method).toBe('HEAD');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${NEW}`);
    req.flush(null);
    await result;
    expect(facade.refreshAccessToken).toHaveBeenCalledTimes(1);
  });
  it('32: cancellation during current token lookup prevents renewal', async () => {
    const pending = deferred<string | null>();
    facade.getAccessToken
      .mockResolvedValueOnce(OLD)
      .mockReturnValueOnce(pending.promise);
    const sub = http.get(URL).subscribe();
    await settle();
    unauthorized();
    await settle();
    sub.unsubscribe();
    pending.resolve(OLD);
    await settle();
    testing.expectNone(URL);
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
  it('33: propagates current token lookup errors', async () => {
    const error = new Error('TOKEN_LOOKUP_FAILED');
    facade.getAccessToken
      .mockResolvedValueOnce(OLD)
      .mockRejectedValueOnce(error);
    const result = firstValueFrom(http.get(URL));
    const assertion = expect(result).rejects.toBe(error);
    await settle();
    unauthorized();
    await assertion;
    testing.expectNone(URL);
    expect(facade.refreshAccessToken).not.toHaveBeenCalled();
  });
});
