import * as ExpoCrypto from 'expo-crypto';
import type { RngProvider } from '@engine/types';

const UINT32_RANGE = 0x1_0000_0000; // 2^32

function fillUint32(buffer: Uint32Array): void {
  try {
    ExpoCrypto.getRandomValues(buffer);
    return;
  } catch {
    // Fallback to global Web Crypto if available
  }

  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buffer);
    return;
  }

  throw new Error('No cryptographically secure random source available');
}

/**
 * Cryptographically strong RNG implementing @engine/types RngProvider
 * with unbiased rejection sampling to eliminate modulo bias.
 */
export class CryptoRng implements RngProvider {
  private readonly scratch = new Uint32Array(1);

  nextUint32(): number {
    fillUint32(this.scratch);
    return this.scratch[0] ?? 0;
  }

  /** Returns a uniform integer in [0, maxExclusive - 1]. */
  nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > UINT32_RANGE) {
      throw new RangeError(`maxExclusive must be an integer in [1, ${UINT32_RANGE}]`);
    }
    if (maxExclusive === 1) {
      return 0;
    }

    const limit = Math.floor(UINT32_RANGE / maxExclusive) * maxExclusive;
    while (true) {
      const value = this.nextUint32();
      if (value < limit) {
        return value % maxExclusive;
      }
    }
  }
}

/**
 * Generates a UUID v4 via expo-crypto with Web Crypto / RFC-4122 fallback.
 */
export function createCryptoUuid(): string {
  try {
    if (typeof ExpoCrypto.randomUUID === 'function') {
      return ExpoCrypto.randomUUID();
    }
  } catch {
    // Fallback below
  }

  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  try {
    ExpoCrypto.getRandomValues(bytes);
  } catch {
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i += 1) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
  }

  // RFC 4122 version 4 & variant bits
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
