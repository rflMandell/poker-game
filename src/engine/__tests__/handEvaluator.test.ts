import { describe, expect, it } from 'vitest';
import { codeToCard, getCardRank, shuffleDeck } from '../deck';
import {
  evaluate7Cards,
  evaluateHand,
  extractBest5Cards,
  getHandCategoryLabel,
  getScoreCategory,
} from '../handEvaluator';
import { SeededRng } from '../prng';
import type { CardCode, CardId } from '../types';

function cards(...codes: CardCode[]): CardId[] {
  return codes.map(codeToCard);
}

describe('handEvaluator categories and ordering', () => {
  const orderedSamples: Array<{ label: string; category: number; hand: CardId[] }> = [
    {
      label: 'High Card',
      category: 0,
      hand: cards('As', 'Kd', 'Jc', '9h', '7s', '4d', '2c'),
    },
    {
      label: 'One Pair',
      category: 1,
      hand: cards('Ah', 'Ad', 'Kc', 'Qs', '9d', '5c', '2h'),
    },
    {
      label: 'Two Pair',
      category: 2,
      hand: cards('As', 'Ad', 'Kh', 'Kc', 'Qd', '7s', '3c'),
    },
    {
      label: 'Three of a Kind',
      category: 3,
      hand: cards('As', 'Ad', 'Ah', 'Kc', 'Qd', '8s', '3c'),
    },
    {
      label: 'Straight',
      category: 4,
      hand: cards('As', 'Kd', 'Qh', 'Jc', 'Td', '4s', '2c'),
    },
    {
      label: 'Flush',
      category: 5,
      hand: cards('As', 'Ks', 'Qs', '9s', '5s', 'Jd', '2c'),
    },
    {
      label: 'Full House',
      category: 6,
      hand: cards('As', 'Ad', 'Ah', 'Kc', 'Kd', '7s', '2c'),
    },
    {
      label: 'Four of a Kind',
      category: 7,
      hand: cards('As', 'Ad', 'Ah', 'Ac', 'Kd', '7s', '2c'),
    },
    {
      label: 'Straight Flush',
      category: 8,
      hand: cards('Ks', 'Qs', 'Js', 'Ts', '9s', '2d', '3c'),
    },
    {
      label: 'Royal Flush',
      category: 8,
      hand: cards('As', 'Ks', 'Qs', 'Js', 'Ts', '2d', '3c'),
    },
  ];

  it('recognizes all 10 labels and preserves strict ordering', () => {
    let previousScore = -1;
    for (const sample of orderedSamples) {
      const result = evaluateHand(sample.hand);
      expect(result.category).toBe(sample.category);
      expect(result.label).toBe(sample.label);
      expect(getScoreCategory(result.score)).toBe(sample.category);
      expect(getHandCategoryLabel(result.score)).toBe(sample.label);
      expect(result.score).toBeGreaterThan(previousScore);
      expect(result.best5Cards).toHaveLength(5);
      expect(new Set(result.best5Cards).size).toBe(5);
      previousScore = result.score;
    }
  });

  it('handles wheel straights and wheel straight flushes properly', () => {
    const wheelStraight = evaluate7Cards(cards('As', '2d', '3h', '4c', '5d', '9s', 'Kc'));
    const sixHighStraight = evaluate7Cards(cards('6s', '5d', '4h', '3c', '2d', '9s', 'Kc'));
    expect(getHandCategoryLabel(wheelStraight)).toBe('Straight');
    expect(getHandCategoryLabel(sixHighStraight)).toBe('Straight');
    expect(sixHighStraight).toBeGreaterThan(wheelStraight);

    const wheelSF = evaluate7Cards(cards('Ah', '2h', '3h', '4h', '5h', 'Kd', 'Qc'));
    const sixHighSF = evaluate7Cards(cards('6h', '5h', '4h', '3h', '2h', 'Kd', 'Qc'));
    expect(getHandCategoryLabel(wheelSF)).toBe('Straight Flush');
    expect(getHandCategoryLabel(sixHighSF)).toBe('Straight Flush');
    expect(sixHighSF).toBeGreaterThan(wheelSF);
  });

  it('breaks Four of a Kind kicker ties (including trips/pair kickers)', () => {
    const quadsWithAce = evaluate7Cards(cards('7s', '7d', '7h', '7c', 'As', 'Ad', 'Ah'));
    const quadsWithKing = evaluate7Cards(cards('7s', '7d', '7h', '7c', 'Ks', 'Kd', '2h'));
    expect(getScoreCategory(quadsWithAce)).toBe(7);
    expect(quadsWithAce).toBeGreaterThan(quadsWithKing);
  });

  it('handles Full House edge cases: two trips (3+3+1) and trips + two pairs (3+2+2)', () => {
    const twoTripsHigh = evaluate7Cards(cards('Qs', 'Qd', 'Qh', '9s', '9d', '9h', '2c'));
    const twoTripsLow = evaluate7Cards(cards('Qs', 'Qd', 'Qh', '8s', '8d', '8h', 'Ac'));
    expect(getScoreCategory(twoTripsHigh)).toBe(6);
    expect(getScoreCategory(twoTripsLow)).toBe(6);
    expect(twoTripsHigh).toBeGreaterThan(twoTripsLow);

    const tripsTwoPairs = evaluate7Cards(cards('Js', 'Jd', 'Jh', 'Ts', 'Td', '4s', '4d'));
    const tripsLowerPair = evaluate7Cards(cards('Js', 'Jd', 'Jh', '9s', '9d', 'As', 'Kd'));
    expect(getScoreCategory(tripsTwoPairs)).toBe(6);
    expect(tripsTwoPairs).toBeGreaterThan(tripsLowerPair);
  });

  it('handles Two Pair with 3 pairs where the 3rd pair beats the single kicker', () => {
    const threePairs = evaluate7Cards(cards('As', 'Ad', 'Ks', 'Kd', 'Qs', 'Qd', '3c'));
    const twoPairsJackKicker = evaluate7Cards(cards('As', 'Ad', 'Ks', 'Kd', 'Js', '4d', '3c'));
    expect(getScoreCategory(threePairs)).toBe(2);
    expect(threePairs).toBeGreaterThan(twoPairsJackKicker);

    const lowThirdPairHighSingle = evaluate7Cards(cards('As', 'Ad', '5s', '5d', '2s', '2d', 'Kc'));
    const sameTwoPairQueen = evaluate7Cards(cards('As', 'Ad', '5s', '5d', 'Qs', '4d', '3c'));
    expect(lowThirdPairHighSingle).toBeGreaterThan(sameTwoPairQueen);
  });

  it('breaks One Pair, High Card, and Flush 5-card kickers accurately', () => {
    const pairA = evaluate7Cards(cards('Ts', 'Td', 'As', 'Kd', 'Jc', '4h', '2s'));
    const pairB = evaluate7Cards(cards('Ts', 'Td', 'As', 'Kd', '9c', '4h', '2s'));
    expect(pairA).toBeGreaterThan(pairB);

    const highA = evaluate7Cards(cards('As', 'Kd', 'Qh', 'Jc', '9s', '3d', '2c'));
    const highB = evaluate7Cards(cards('As', 'Kd', 'Qh', 'Jc', '8s', '4d', '2c'));
    expect(highA).toBeGreaterThan(highB);

    const flushA = evaluate7Cards(cards('As', 'Ks', 'Qs', 'Js', '8s', '2d', '3c'));
    const flushB = evaluate7Cards(cards('Ad', 'Kd', 'Qd', 'Jd', '7d', '2s', '3c'));
    expect(flushA).toBeGreaterThan(flushB);
  });

  it('returns identical scores for exact split-pot ties across different suits', () => {
    const handA = evaluate7Cards(cards('As', 'Kh', 'Qd', 'Jc', '9s', '2h', '3d'));
    const handB = evaluate7Cards(cards('Ac', 'Kd', 'Qs', 'Jh', '9c', '2s', '3h'));
    expect(handA).toBe(handB);

    const straightA = evaluate7Cards(cards('Td', '9c', '8h', '7s', '6d', '2c', '2h'));
    const straightB = evaluate7Cards(cards('Ts', '9d', '8c', '7h', '6s', 'Ac', 'Ah'));
    expect(straightA).toBe(straightB);
  });

  it('supports 5-card and 6-card evaluation and rejects invalid lengths', () => {
    const fiveCard = evaluateHand(cards('As', 'Ks', 'Qs', 'Js', 'Ts'));
    expect(fiveCard.label).toBe('Royal Flush');

    const sixCard = evaluateHand(cards('9h', '9d', '9c', '4s', '4d', '2h'));
    expect(sixCard.label).toBe('Full House');

    expect(() => evaluate7Cards(cards('As', 'Ks', 'Qs', 'Js'))).toThrow(RangeError);
    expect(() => evaluate7Cards(cards('As', 'Ks', 'Qs', 'Js', 'Ts', '9s', '8s', '7s'))).toThrow(
      RangeError,
    );
  });
});

describe('extractBest5Cards', () => {
  it('prefers hole cards when breaking rank ties', () => {
    const hole = cards('Ah', 'Kd');
    const board = cards('As', 'Ks', 'Qd', 'Jh', 'Ts');
    const all = [...hole, ...board];
    const score = evaluate7Cards(all);
    expect(getHandCategoryLabel(score)).toBe('Straight');

    const best5 = extractBest5Cards(all, score, hole);
    expect(best5).toHaveLength(5);
    expect(new Set(best5).size).toBe(5);
    expect(best5).toContain(hole[0]);
    expect(best5).toContain(hole[1]);
  });

  it('extracts wheel straight flush in 5-4-3-2-A order', () => {
    const all = cards('2h', 'Ah', '5h', '3h', '4h', 'Kd', 'Qc');
    const score = evaluate7Cards(all);
    const best5 = extractBest5Cards(all, score);
    expect(best5.map(getCardRank)).toEqual([3, 2, 1, 0, 12]);
  });
});

describe('performance benchmark', () => {
  it('evaluates 500,000 7-card hands at > 500,000 hands/sec', () => {
    const rng = new SeededRng(20261224);
    const uniqueHands = 5000;
    const hands: CardId[][] = new Array(uniqueHands);
    for (let i = 0; i < uniqueHands; i++) {
      const deck = shuffleDeck(rng);
      hands[i] = [
        deck[0] ?? 0,
        deck[1] ?? 1,
        deck[2] ?? 2,
        deck[3] ?? 3,
        deck[4] ?? 4,
        deck[5] ?? 5,
        deck[6] ?? 6,
      ];
    }

    const totalIterations = 500_000;
    let checksum = 0;
    const startMs = performance.now();
    for (let i = 0; i < totalIterations; i++) {
      checksum ^= evaluate7Cards(hands[i % uniqueHands] ?? []);
    }
    const elapsedSec = (performance.now() - startMs) / 1000;
    const handsPerSec = totalIterations / elapsedSec;

    expect(checksum).not.toBeNaN();
    expect(handsPerSec).toBeGreaterThan(500_000);
  });
});
