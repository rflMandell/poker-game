import { describe, expect, it } from 'vitest';
import {
  RANK_CHARS,
  SUIT_CHARS,
  cardToCode,
  codeToCard,
  createOrderedDeck,
  getCardRank,
  getCardSuit,
  makeCard,
  shuffleDeck,
} from '../deck';
import { CryptoRng, SeededRng } from '../prng';
import type { CardCode } from '../types';

describe('SeededRng', () => {
  it('produces identical sequences for identical seeds', () => {
    const rngA = new SeededRng(42);
    const rngB = new SeededRng(42);

    const uintsA = Array.from({ length: 20 }, () => rngA.nextUint32());
    const uintsB = Array.from({ length: 20 }, () => rngB.nextUint32());
    expect(uintsA).toEqual(uintsB);

    const intsA = Array.from({ length: 50 }, () => rngA.nextInt(52));
    const intsB = Array.from({ length: 50 }, () => rngB.nextInt(52));
    expect(intsA).toEqual(intsB);
  });

  it('coerces negative and floating-point seeds with >>> 0', () => {
    const rngNeg = new SeededRng(-1);
    const rngUintMax = new SeededRng(0xffffffff);
    expect(rngNeg.nextUint32()).toBe(rngUintMax.nextUint32());
  });

  it('returns integers strictly inside [0, maxExclusive - 1]', () => {
    const rng = new SeededRng(123456);
    expect(rng.nextInt(1)).toBe(0);

    for (const bound of [2, 3, 7, 13, 52, 1000]) {
      for (let i = 0; i < 200; i++) {
        const value = rng.nextInt(bound);
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(bound);
      }
    }
  });

  it('rejects non-positive or non-integer maxExclusive values', () => {
    const rng = new SeededRng(1);
    expect(() => rng.nextInt(0)).toThrow(RangeError);
    expect(() => rng.nextInt(-5)).toThrow(RangeError);
    expect(() => rng.nextInt(2.5)).toThrow(RangeError);
  });
});

describe('CryptoRng', () => {
  it('returns valid integers within [0, maxExclusive - 1]', () => {
    const rng = new CryptoRng();
    expect(rng.nextInt(1)).toBe(0);

    for (let i = 0; i < 100; i++) {
      const value = rng.nextInt(52);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(52);
    }
  });
});

describe('deck utilities', () => {
  it('creates an ordered 52-card deck from 0..51', () => {
    const deck = createOrderedDeck();
    expect(deck.length).toBe(52);
    for (let i = 0; i < 52; i++) {
      expect(deck[i]).toBe(i);
    }
  });

  it('shuffles into a deterministic permutation of 52 unique cards', () => {
    const deckA = shuffleDeck(new SeededRng(9999));
    const deckB = shuffleDeck(new SeededRng(9999));
    expect(Array.from(deckA)).toEqual(Array.from(deckB));

    const unique = new Set(deckA);
    expect(unique.size).toBe(52);
    for (const card of unique) {
      expect(card).toBeGreaterThanOrEqual(0);
      expect(card).toBeLessThan(52);
    }

    expect(Array.from(deckA)).not.toEqual(Array.from(createOrderedDeck()));
  });

  it('round-trips every card through cardToCode/codeToCard and rank/suit helpers', () => {
    for (let suit = 0; suit < SUIT_CHARS.length; suit++) {
      for (let rank = 0; rank < RANK_CHARS.length; rank++) {
        const card = makeCard(rank as 0, suit as 0);
        expect(getCardRank(card)).toBe(rank);
        expect(getCardSuit(card)).toBe(suit);

        const code = cardToCode(card);
        expect(code).toBe(`${RANK_CHARS[rank]}${SUIT_CHARS[suit]}`);
        expect(codeToCard(code)).toBe(card);
      }
    }
  });

  it('throws on invalid card ids and codes', () => {
    expect(() => cardToCode(-1)).toThrow(RangeError);
    expect(() => cardToCode(52)).toThrow(RangeError);
    expect(() => codeToCard('1s' as CardCode)).toThrow(RangeError);
    expect(() => codeToCard('Ax' as CardCode)).toThrow(RangeError);
    expect(() => codeToCard('A' as CardCode)).toThrow(RangeError);
  });
});
