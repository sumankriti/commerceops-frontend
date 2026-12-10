const STATE_BYTE_LENGTH = 32;

export function createAuthTransactionState(): string {
  const bytes = new Uint8Array(STATE_BYTE_LENGTH);

  globalThis.crypto.getRandomValues(bytes);

  return Array.from(
    bytes,
    byte => byte.toString(16).padStart(2, '0'),
  ).join('');
}
