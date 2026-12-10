
import { inject, Injectable } from '@angular/core';

import {
  RETURN_URL_CONFIG,
} from '../tokens/return-url-config.token';

import {
  RETURN_URL_STORAGE,
} from '../tokens/return-url-storage.token';

import {
  validateReturnUrl,
} from '../utils/return-url.validator';

const STORAGE_KEY = 'commerceops.auth.return-url.v1';

const MAX_STORED_VALUE_LENGTH = 16_384;

const TRANSACTION_STATE_PATTERN = /^[a-f0-9]{64}$/u;

interface StoredReturnUrl {
  readonly url: string;
  readonly createdAt: number;
  readonly transactionState?: string;
}

@Injectable({
  providedIn: 'root',
})
export class ReturnUrlStorageService {
  private readonly storage = inject(RETURN_URL_STORAGE);

  private readonly config = inject(RETURN_URL_CONFIG);

  save(value: unknown): boolean {
    // Remove any previously stored destination.
    if (!this.clear()) {
      return false;
    }

    if (!this.storage || !this.isValidTtl()) {
      return false;
    }

    const url = validateReturnUrl(
      value,
      this.config.allowedRoutes,
    );

    if (url === null) {
      return false;
    }

    const record: StoredReturnUrl = {
      url,
      createdAt: Date.now(),
    };

    try {
      this.storage.setItem(
        STORAGE_KEY,
        JSON.stringify(record),
      );

      return true;
    } catch {
      return false;
    }
  }

  consume(): string | null {
    if (!this.storage) {
      return null;
    }

    try {
      const rawValue =
        this.storage.getItem(STORAGE_KEY);

      // Remove before returning the destination.
      // If removal fails, do not consume it.
      if (!this.clear()) {
        return null;
      }

      if (
        rawValue === null ||
        rawValue.length > MAX_STORED_VALUE_LENGTH ||
        !this.isValidTtl()
      ) {
        return null;
      }

      const record: unknown = JSON.parse(rawValue);

      if (!this.isStoredReturnUrl(record)) {
        return null;
      }

      const age = Date.now() - record.createdAt;

      // Reject expired and future-dated records.
      if (
        age < 0 ||
        age >= this.config.ttlMs
      ) {
        return null;
      }

      // Browser storage is an untrusted input.
      return validateReturnUrl(
        record.url,
        this.config.allowedRoutes,
      );
    } catch {
      this.clear();

      return null;
    }
  }

  clear(): boolean {
    if (!this.storage) {
      return false;
    }

    try {
      this.storage.removeItem(STORAGE_KEY);

      return true;
    } catch {
      return false;
    }
  }

  private isValidTtl(): boolean {
    return (
      Number.isFinite(this.config.ttlMs) &&
      this.config.ttlMs > 0
    );
  }
  private isStoredReturnUrl(
    value: unknown,
  ): value is StoredReturnUrl {
    if (
      typeof value !== 'object' ||
      value === null
    ) {
      return false;
    }

    const record = value as Partial<StoredReturnUrl>;

    return (
      typeof record.url === 'string' &&
      typeof record.createdAt === 'number' &&
      Number.isSafeInteger(record.createdAt) &&
      record.createdAt >= 0 &&
      (
        record.transactionState === undefined ||
        this.isValidTransactionState(
          record.transactionState,
        )
      )
    );
  }

  private isValidTransactionState(
    value: unknown,
  ): value is string {
    return (
      typeof value === 'string' &&
      TRANSACTION_STATE_PATTERN.test(value)
    );
  }

  private readValidRecord(): StoredReturnUrl | null {
    if (!this.storage || !this.isValidTtl()) {
      return null;
    }

    try {
      const rawValue =
        this.storage.getItem(STORAGE_KEY);

      if (
        rawValue === null ||
        rawValue.length > MAX_STORED_VALUE_LENGTH
      ) {
        return null;
      }

      const record: unknown = JSON.parse(rawValue);

      if (!this.isStoredReturnUrl(record)) {
        return null;
      }

      const age = Date.now() - record.createdAt;

      if (
        age < 0 ||
        age >= this.config.ttlMs
      ) {
        return null;
      }

      const url = validateReturnUrl(
        record.url,
        this.config.allowedRoutes,
      );

      if (url === null) {
        return null;
      }

      return {
        ...record,
        url,
      };

    } catch {
      return null;
    }
  }

  bindTransaction(
    transactionState: string,
  ): boolean {
    if (
      !this.storage ||
      !this.isValidTransactionState(transactionState)
    ) {
      return false;
    }

    const record = this.readValidRecord();

    if (record === null) {
      this.clear();
      return false;
    }

    // Never transfer an existing destination
    // to a different authentication transaction.
    if (record.transactionState !== undefined) {
      return record.transactionState === transactionState;
    }

    const updatedRecord: StoredReturnUrl = {
      ...record,
      transactionState,
    };

    try {
      this.storage.setItem(
        STORAGE_KEY,
        JSON.stringify(updatedRecord),
      );

      return true;

    } catch {
      this.clear();
      return false;
    }
  }

  consumeForTransaction(
    transactionState: string,
  ): string | null {
    if (
      !this.isValidTransactionState(transactionState)
    ) {
      return null;
    }

    const record = this.readValidRecord();

    if (record === null) {
      this.clear();
      return null;
    }

    if (
      record.transactionState !== transactionState
    ) {
      return null;
    }

    // Remove before returning to enforce
    // single-use consumption.
    if (!this.clear()) {
      return null;
    }

    return record.url;
  }
}
