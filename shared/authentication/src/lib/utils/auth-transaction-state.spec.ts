import {
    createAuthTransactionState,
  } from './auth-transaction-state';

  describe('createAuthTransactionState', () => {
    // TEST 1
    it('should generate a 64-character state', () => {
      const state = createAuthTransactionState();

      expect(state).toHaveLength(64);
    });

    // TEST 2
    it('should generate hexadecimal characters only', () => {
      const state = createAuthTransactionState();

      expect(state).toMatch(/^[a-f0-9]{64}$/u);
    });

    // TEST 3
    it('should generate different states for consecutive calls', () => {
      const first = createAuthTransactionState();
      const second = createAuthTransactionState();

      expect(first).not.toBe(second);
    });

    // TEST 4
    it('should preserve leading zero bytes', () => {
      const spy = jest
        .spyOn(globalThis.crypto, 'getRandomValues')
        .mockImplementation(array => {
          if (array instanceof Uint8Array) {
            array.fill(0);
          }

          return array;
        });

      try {
        expect(createAuthTransactionState())
          .toBe('00'.repeat(32));
      } finally {
        spy.mockRestore();
      }
    });

    // TEST 5
    it('should fail when secure randomness is unavailable', () => {
      const spy = jest
        .spyOn(globalThis.crypto, 'getRandomValues')
        .mockImplementation(() => {
          throw new Error('Secure randomness unavailable');
        });

      try {
        expect(() => createAuthTransactionState())
          .toThrow('Secure randomness unavailable');
      } finally {
        spy.mockRestore();
      }
    });
  });
