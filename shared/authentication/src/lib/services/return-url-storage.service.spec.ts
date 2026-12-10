
import { TestBed } from '@angular/core/testing';

import {
  RETURN_URL_CONFIG,
} from '../tokens/return-url-config.token';

import {
  RETURN_URL_STORAGE,
} from '../tokens/return-url-storage.token';

import {
  ReturnUrlStorageService,
} from './return-url-storage.service';

describe('ReturnUrlStorageService', () => {
  const STORAGE_KEY =
    'commerceops.auth.return-url.v1';

  const TTL_MS = 10 * 60 * 1000;

  const NOW = 1_800_000_000_000;

  let service: ReturnUrlStorageService;

  let records: Map<string, string>;

  let storage: {
    getItem: jest.Mock;
    setItem: jest.Mock;
    removeItem: jest.Mock;
  };

  let config: {
    allowedRoutes: string[];
    ttlMs: number;
  };

  let clock: jest.SpyInstance;

  beforeEach(() => {
    records = new Map<string, string>();

    config = {
      allowedRoutes: [
        '/products',
        '/dashboard',
      ],
      ttlMs: TTL_MS,
    };

    clock = jest
      .spyOn(Date, 'now')
      .mockReturnValue(NOW);

    storage = {
      getItem: jest.fn(
        (key: string) =>
          records.get(key) ?? null,
      ),

      setItem: jest.fn(
        (key: string, value: string) => {
          records.set(key, value);
        },
      ),

      removeItem: jest.fn(
        (key: string) => {
          records.delete(key);
        },
      ),
    };

    TestBed.configureTestingModule({
      providers: [
        {
          provide: RETURN_URL_STORAGE,
          useValue: storage,
        },
        {
          provide: RETURN_URL_CONFIG,
          useValue: config,
        },
      ],
    });

    service = TestBed.inject(
      ReturnUrlStorageService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function seed(value: unknown): void {
    records.set(
      STORAGE_KEY,
      JSON.stringify(value),
    );
  }

  // TEST 1
  it('should create the service', () => {
    expect(service).toBeTruthy();
  });

  // TEST 2
  it('should save a valid return URL', () => {
    expect(
      service.save('/products/123'),
    ).toBe(true);

    expect(
      JSON.parse(records.get(STORAGE_KEY) ?? 'null'),
    ).toEqual({
      url: '/products/123',
      createdAt: NOW,
    });
  });

  // TEST 3
  it('should reject an external return URL', () => {
    expect(
      service.save('https://evil.com'),
    ).toBe(false);

    expect(records.has(STORAGE_KEY))
      .toBe(false);
  });

  // TEST 4
  it('should reject a non-allowlisted route', () => {
    expect(service.save('/admin'))
      .toBe(false);
  });

  // TEST 5
  it('should consume a valid stored URL', () => {
    service.save('/products/123');

    expect(service.consume())
      .toBe('/products/123');
  });

  // TEST 6
  it('should consume a destination only once', () => {
    service.save('/products/123');

    expect(service.consume())
      .toBe('/products/123');

    expect(service.consume())
      .toBeNull();

    expect(records.has(STORAGE_KEY))
      .toBe(false);
  });

  // TEST 7
  it('should return null when no URL is stored', () => {
    expect(service.consume()).toBeNull();
  });

  // TEST 8
  it('should accept a destination before expiration', () => {
    service.save('/products');

    clock.mockReturnValue(
      NOW + TTL_MS - 1,
    );

    expect(service.consume())
      .toBe('/products');
  });

  // TEST 9
  it('should reject a destination at the TTL boundary', () => {
    service.save('/products');

    clock.mockReturnValue(
      NOW + TTL_MS,
    );

    expect(service.consume())
      .toBeNull();

    expect(records.has(STORAGE_KEY))
      .toBe(false);
  });

  // TEST 10
  it('should reject an expired destination', () => {
    service.save('/products');

    clock.mockReturnValue(
      NOW + TTL_MS + 1,
    );

    expect(service.consume())
      .toBeNull();
  });

  // TEST 11
  it('should reject future-dated records', () => {
    seed({
      url: '/products',
      createdAt: NOW + 1000,
    });

    expect(service.consume())
      .toBeNull();
  });

  // TEST 12
  it('should reject malformed JSON', () => {
    records.set(
      STORAGE_KEY,
      '{invalid-json',
    );

    expect(service.consume())
      .toBeNull();

    expect(records.has(STORAGE_KEY))
      .toBe(false);
  });

  // TEST 13
  it('should reject records with missing timestamps', () => {
    seed({
      url: '/products',
    });

    expect(service.consume())
      .toBeNull();
  });

  // TEST 14
  it('should reject records with invalid URL types', () => {
    seed({
      url: 123,
      createdAt: NOW,
    });

    expect(service.consume())
      .toBeNull();
  });

  // TEST 15
  it('should revalidate a tampered destination', () => {
    seed({
      url: '//evil.com',
      createdAt: NOW,
    });

    expect(service.consume())
      .toBeNull();

    expect(records.has(STORAGE_KEY))
      .toBe(false);
  });

  // TEST 16
  it('should preserve query parameters and fragments', () => {
    const url =
      '/products/123?tab=inventory#details';

    expect(service.save(url))
      .toBe(true);

    expect(service.consume())
      .toBe(url);
  });

  // TEST 17
  it('should replace an existing destination', () => {
    service.save('/products/123');
    service.save('/dashboard');

    expect(service.consume())
      .toBe('/dashboard');
  });

  // TEST 18
  it('should clear an old destination when a new URL is invalid', () => {
    service.save('/products');

    expect(
      service.save('https://evil.com'),
    ).toBe(false);

    expect(service.consume())
      .toBeNull();
  });

  // TEST 19
  it('should clear the stored destination', () => {
    service.save('/products');

    expect(service.clear())
      .toBe(true);

    expect(service.consume())
      .toBeNull();
  });

  // TEST 20
  it('should handle storage write failures', () => {
    storage.setItem.mockImplementation(() => {
      throw new Error('Quota exceeded');
    });

    expect(service.save('/products'))
      .toBe(false);
  });

  // TEST 21
  it('should handle storage read failures', () => {
    storage.getItem.mockImplementation(() => {
      throw new Error('Storage unavailable');
    });

    expect(service.consume())
      .toBeNull();
  });

  // TEST 22
  it('should reject consumption when removal fails', () => {
    service.save('/products');

    storage.removeItem.mockImplementation(() => {
      throw new Error('Removal failed');
    });

    expect(service.consume())
      .toBeNull();
  });

  // TEST 23
  it('should reject invalid TTL configuration', () => {
    config.ttlMs = 0;

    expect(service.save('/products'))
      .toBe(false);
  });

  // TEST 24
  it('should reject oversized stored records', () => {
    records.set(
      STORAGE_KEY,
      'a'.repeat(20_000),
    );

    expect(service.consume())
      .toBeNull();
  });

  // TEST 25
  it('should handle unavailable browser storage', () => {
    TestBed.resetTestingModule();

    TestBed.configureTestingModule({
      providers: [
        {
          provide: RETURN_URL_STORAGE,
          useValue: null,
        },
        {
          provide: RETURN_URL_CONFIG,
          useValue: config,
        },
      ],
    });

    const unavailableService =
      TestBed.inject(ReturnUrlStorageService);

    expect(
      unavailableService.save('/products'),
    ).toBe(false);

    expect(unavailableService.consume())
      .toBeNull();

    expect(unavailableService.clear())
      .toBe(false);
  });

  // TEST 26
  it('should reject a destination removed from the allowlist', () => {
    service.save('/products');

    config.allowedRoutes = ['/dashboard'];

    expect(service.consume())
      .toBeNull();
  });

  // TEST 27
  it('should reject invalid TTL during consumption', () => {
    service.save('/products');

    config.ttlMs = Number.NaN;

    expect(service.consume())
      .toBeNull();
  });

  // TEST 28
  it('should not write when clearing previous state fails', () => {
    storage.removeItem.mockImplementation(() => {
      throw new Error('Removal failed');
    });

    expect(service.save('/products'))
      .toBe(false);

    expect(storage.setItem)
      .not.toHaveBeenCalled();
  });

  describe('transaction correlation', () => {
    const transactionA = 'a'.repeat(64);
    const transactionB = 'b'.repeat(64);

    // TEST 1
    it('should bind a valid transaction', () => {
      service.save('/products');

      expect(
        service.bindTransaction(transactionA),
      ).toBe(true);
    });

    // TEST 2
    it('should consume a matching transaction', () => {
      service.save('/products');
      service.bindTransaction(transactionA);

      expect(
        service.consumeForTransaction(transactionA),
      ).toBe('/products');
    });

    // TEST 3
    it('should reject a mismatched transaction', () => {
      service.save('/products');
      service.bindTransaction(transactionA);

      expect(
        service.consumeForTransaction(transactionB),
      ).toBeNull();
    });

    // TEST 4
    it('should preserve the record after a mismatch', () => {
      service.save('/products');
      service.bindTransaction(transactionA);

      service.consumeForTransaction(transactionB);

      expect(
        service.consumeForTransaction(transactionA),
      ).toBe('/products');
    });

    // TEST 5
    it('should prevent duplicate consumption', () => {
      service.save('/products');
      service.bindTransaction(transactionA);

      expect(
        service.consumeForTransaction(transactionA),
      ).toBe('/products');

      expect(
        service.consumeForTransaction(transactionA),
      ).toBeNull();
    });

    // TEST 6
    it('should reject an unbound destination', () => {
      service.save('/products');

      expect(
        service.consumeForTransaction(transactionA),
      ).toBeNull();
    });

    // TEST 7
    it('should reject invalid transaction state', () => {
      service.save('/products');

      expect(
        service.bindTransaction('invalid'),
      ).toBe(false);
    });

    // TEST 8
    it('should reject binding without a destination', () => {
      service.clear();

      expect(
        service.bindTransaction(transactionA),
      ).toBe(false);
    });

    // TEST 9
    it('should prevent transaction reassignment', () => {
      service.save('/products');
      service.bindTransaction(transactionA);

      expect(
        service.bindTransaction(transactionB),
      ).toBe(false);

      expect(
        service.consumeForTransaction(transactionA),
      ).toBe('/products');
    });

    // TEST 10
    it('should support idempotent transaction binding', () => {
      service.save('/products');

      expect(
        service.bindTransaction(transactionA),
      ).toBe(true);

      expect(
        service.bindTransaction(transactionA),
      ).toBe(true);
    });

    // TEST 11
    it('should invalidate the transaction after cleanup', () => {
      service.save('/products');
      service.bindTransaction(transactionA);

      service.clear();

      expect(
        service.consumeForTransaction(transactionA),
      ).toBeNull();
    });

    // TEST 12
    it('should invalidate the old transaction after a new save', () => {
      service.save('/products');
      service.bindTransaction(transactionA);

      service.save('/dashboard');
      service.bindTransaction(transactionB);

      expect(
        service.consumeForTransaction(transactionA),
      ).toBeNull();

      expect(
        service.consumeForTransaction(transactionB),
      ).toBe('/dashboard');
    });
  });
});
