import { TestBed } from '@angular/core/testing';

import { AuthFacade } from '../facade/auth.facade';
import { TokenRenewalCoordinator } from './token-renewal-coordinator';

describe('TokenRenewalCoordinator', () => {

  let coordinator: TokenRenewalCoordinator;
  let generation: number;
  let authenticated: boolean;

  const refreshedToken = 'mock-refreshed-access-token';

  const facadeMock = {
    get sessionGeneration(): number {
      return generation;
    },

    isAuthenticated: jest.fn(),

    refreshAccessToken: jest.fn(),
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

    facadeMock.refreshAccessToken.mockResolvedValue(
      refreshedToken
    );

    TestBed.configureTestingModule({
      providers: [
        TokenRenewalCoordinator,
        {
          provide: AuthFacade,
          useValue: facadeMock,
        },
      ],
    });

    coordinator = TestBed.inject(
      TokenRenewalCoordinator
    );

  });

  // TEST 1
  it('should create the coordinator', () => {

    expect(coordinator).toBeTruthy();

  });

  // TEST 2
  it('should block renewal for unauthenticated users',
    async () => {

      authenticated = false;

      await expect(
        coordinator.refreshAccessToken()
      ).resolves.toBeNull();

      expect(
        facadeMock.refreshAccessToken
      ).not.toHaveBeenCalled();

  });

  // TEST 3
  it('should return the renewed access token',
    async () => {

      await expect(
        coordinator.refreshAccessToken()
      ).resolves.toBe(refreshedToken);

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 4
  it('should return the same Promise to concurrent callers',
    async () => {

      const p1 = coordinator.refreshAccessToken();
      const p2 = coordinator.refreshAccessToken();
      const p3 = coordinator.refreshAccessToken();

      expect(p1).toBe(p2);
      expect(p2).toBe(p3);

      await Promise.all([p1, p2, p3]);

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 5
  it('should perform only one renewal for 100 concurrent callers',
    async () => {

      const pending = deferred<string | null>();

      facadeMock.refreshAccessToken.mockReturnValueOnce(
        pending.promise
      );

      const requests = Array.from(
        { length: 100 },
        () => coordinator.refreshAccessToken()
      );

      await Promise.resolve();

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(1);

      pending.resolve(refreshedToken);

      const results = await Promise.all(requests);

      expect(results).toEqual(
        Array(100).fill(refreshedToken)
      );

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 6
  it('should release renewal ownership after success',
    async () => {

      const first = coordinator.refreshAccessToken();

      await first;

      const second = coordinator.refreshAccessToken();

      expect(second).not.toBe(first);

      await second;

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(2);

  });

  // TEST 7
  it('should allow another renewal after a null response',
    async () => {

      facadeMock.refreshAccessToken.mockResolvedValueOnce(
        null
      );

      await expect(
        coordinator.refreshAccessToken()
      ).resolves.toBeNull();

      await expect(
        coordinator.refreshAccessToken()
      ).resolves.toBe(refreshedToken);

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(2);

  });

  // TEST 8
  it('should preserve renewal errors and allow retry',
    async () => {

      const error = new Error('Renewal failed');

      facadeMock.refreshAccessToken.mockRejectedValueOnce(
        error
      );

      await expect(
        coordinator.refreshAccessToken()
      ).rejects.toBe(error);

      await expect(
        coordinator.refreshAccessToken()
      ).resolves.toBe(refreshedToken);

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(2);

  });

  // TEST 9
  it('should propagate the same renewal error to all concurrent callers',
    async () => {

      const pending = deferred<string | null>();
      const error = new Error('Keycloak unavailable');

      facadeMock.refreshAccessToken.mockReturnValueOnce(
        pending.promise
      );

      const requests = Array.from(
        { length: 10 },
        () => coordinator.refreshAccessToken()
      );

      const assertions = Promise.allSettled(requests);

      await Promise.resolve();

      pending.reject(error);

      const results = await assertions;

      expect(results).toEqual(
        Array.from(
          { length: 10 },
          () => ({
            status: 'rejected',
            reason: error,
          })
        )
      );

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 10
  it('should preserve single-flight during synchronous reentry',
    async () => {

      let nestedRenewal:
        Promise<string | null> | undefined;

      facadeMock.refreshAccessToken.mockImplementationOnce(
        () => {

          nestedRenewal =
            coordinator.refreshAccessToken();

          return Promise.resolve(refreshedToken);

        }
      );

      const outerRenewal =
        coordinator.refreshAccessToken();

      await expect(
        outerRenewal
      ).resolves.toBe(refreshedToken);

      expect(nestedRenewal).toBe(outerRenewal);

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(1);

  });

  // TEST 11
  it('should prevent renewal when logout occurs before deferred execution',
    async () => {

      const renewal =
        coordinator.refreshAccessToken();

      // Invalidate session before the microtask executes.
      authenticated = false;
      generation++;

      await expect(renewal).resolves.toBeNull();

      expect(
        facadeMock.refreshAccessToken
      ).not.toHaveBeenCalled();

  });

  // TEST 12
  it('should discard renewal results after logout',
    async () => {

      const pending = deferred<string | null>();

      facadeMock.refreshAccessToken.mockReturnValueOnce(
        pending.promise
      );

      const renewal =
        coordinator.refreshAccessToken();

      await Promise.resolve();

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(1);

      authenticated = false;
      generation++;

      pending.resolve('obsolete-access-token');

      await expect(renewal).resolves.toBeNull();

  });

  // TEST 13
  it('should discard obsolete renewal errors',
    async () => {

      const pending = deferred<string | null>();

      facadeMock.refreshAccessToken.mockReturnValueOnce(
        pending.promise
      );

      const renewal =
        coordinator.refreshAccessToken();

      await Promise.resolve();

      authenticated = false;
      generation++;

      pending.reject(
        new Error('Obsolete renewal failed')
      );

      await expect(renewal).resolves.toBeNull();

  });

  // TEST 14
  it('should create an independent renewal for a new session',
    async () => {

      const oldPending = deferred<string | null>();
      const newPending = deferred<string | null>();

      facadeMock.refreshAccessToken
        .mockReturnValueOnce(oldPending.promise)
        .mockReturnValueOnce(newPending.promise);

      const oldRenewal =
        coordinator.refreshAccessToken();

      await Promise.resolve();

      // Establish a new authenticated generation.
      generation++;
      authenticated = true;

      const newRenewal =
        coordinator.refreshAccessToken();

      expect(newRenewal).not.toBe(oldRenewal);

      await Promise.resolve();

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(2);

      oldPending.resolve('obsolete-access-token');
      newPending.resolve('fresh-access-token');

      await expect(oldRenewal).resolves.toBeNull();

      await expect(newRenewal).resolves.toBe(
        'fresh-access-token'
      );

  });

  // TEST 15
  it('should prevent obsolete renewal cleanup from clearing current ownership',
    async () => {

      const oldPending = deferred<string | null>();
      const newPending = deferred<string | null>();

      facadeMock.refreshAccessToken
        .mockReturnValueOnce(oldPending.promise)
        .mockReturnValueOnce(newPending.promise);

      const oldRenewal =
        coordinator.refreshAccessToken();

      await Promise.resolve();

      generation++;

      const newRenewal =
        coordinator.refreshAccessToken();

      await Promise.resolve();

      // Old operation finishes while the new one is pending.
      oldPending.resolve('obsolete-access-token');

      await expect(oldRenewal).resolves.toBeNull();

      // A third caller must join the new operation.
      const concurrentRenewal =
        coordinator.refreshAccessToken();

      expect(concurrentRenewal).toBe(newRenewal);

      expect(
        facadeMock.refreshAccessToken
      ).toHaveBeenCalledTimes(2);

      newPending.resolve('fresh-access-token');

      await expect(newRenewal).resolves.toBe(
        'fresh-access-token'
      );

      await expect(concurrentRenewal).resolves.toBe(
        'fresh-access-token'
      );

  });

});
