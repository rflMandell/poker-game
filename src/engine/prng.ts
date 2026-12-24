/**
 * Deterministic and cryptographic random number generators.
 * Pure TypeScript — zero UI, React Native, Expo, or storage dependencies.
 */

import type { RngProvider } from './types';

const UINT32_RANGE = 0x100000000;

function assertValidMaxExclusive(maxExclusive: number): void {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > UINT32_RANGE) {
    throw new RangeError(
      `maxExclusive must be an integer in [1, ${UINT32_RANGE}], received ${maxExclusive}`,
    );
  }
}

function sampleUniformInt(maxExclusive: number, nextUint32: () => number): number {
  assertValidMaxExclusive(maxExclusive);
  if (maxExclusive === 1) {
    return 0;
  }

  // Rejection sampling removes modulo bias over the full 32-bit unsigned range.
  const limit = UINT32_RANGE - (UINT32_RANGE % maxExclusive);
  for (;;) {
    const value = nextUint32();
    if (value < limit) {
      return value % maxExclusive;
    }
  }
}

/**
 * Deterministic PRNG backed by Mulberry32.
 */
export class SeededRng implements RngProvider {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  nextUint32(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  nextInt(maxExclusive: number): number {
    return sampleUniformInt(maxExclusive, () => this.nextUint32());
  }
}

/**
 * Cryptographic RNG backed by globalThis.crypto.getRandomValues.
 * Never falls back to Math.random().
 */
export class CryptoRng implements RngProvider {
  private readonly buffer = new Uint32Array(1);

  private nextUint32(): number {
    const cryptoApi = globalThis.crypto;
    if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
      throw new Error('Cryptographic RNG unavailable: globalThis.crypto.getRandomValues missing.');
    }
    cryptoApi.getRandomValues(this.buffer);
    return (this.buffer[0] ?? 0) >>> 0;
  }

  nextInt(maxExclusive: number): number {
    return sampleUniformInt(maxExclusive, () => this.nextUint32());
  }
}
