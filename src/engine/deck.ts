/**
 * Standard 52-card deck utilities and deterministic Fisher-Yates shuffling.
 * Pure TypeScript — zero UI, React Native, Expo, or storage dependencies.
 */

import type { CardCode, CardId, Rank, RankChar, RngProvider, Suit, SuitChar } from './types';

export const RANK_CHARS = [
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'T',
  'J',
  'Q',
  'K',
  'A',
] as const satisfies readonly RankChar[];

export const SUIT_CHARS = ['c', 'd', 'h', 's'] as const satisfies readonly SuitChar[];

const DECK_SIZE = 52;
const NUM_RANKS = 13;
const NUM_SUITS = 4;

function assertValidCardId(card: CardId): void {
  if (!Number.isInteger(card) || card < 0 || card >= DECK_SIZE) {
    throw new RangeError(`CardId must be an integer in [0, ${DECK_SIZE - 1}], received ${card}`);
  }
}

export function createOrderedDeck(): Uint8Array {
  const deck = new Uint8Array(DECK_SIZE);
  for (let i = 0; i < DECK_SIZE; i++) {
    deck[i] = i;
  }
  return deck;
}

export function shuffleDeck(rng: RngProvider): Uint8Array {
  const deck = createOrderedDeck();
  for (let i = DECK_SIZE - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    const tmp = deck[i] ?? 0;
    deck[i] = deck[j] ?? 0;
    deck[j] = tmp;
  }
  return deck;
}

export function getCardRank(card: CardId): Rank {
  assertValidCardId(card);
  return (card % NUM_RANKS) as Rank;
}

export function getCardSuit(card: CardId): Suit {
  assertValidCardId(card);
  return ((card / NUM_RANKS) | 0) as Suit;
}

export function makeCard(rank: Rank, suit: Suit): CardId {
  if (!Number.isInteger(rank) || rank < 0 || rank >= NUM_RANKS) {
    throw new RangeError(`Rank must be an integer in [0, ${NUM_RANKS - 1}], received ${rank}`);
  }
  if (!Number.isInteger(suit) || suit < 0 || suit >= NUM_SUITS) {
    throw new RangeError(`Suit must be an integer in [0, ${NUM_SUITS - 1}], received ${suit}`);
  }
  return suit * NUM_RANKS + rank;
}

export function cardToCode(card: CardId): CardCode {
  assertValidCardId(card);
  const rankChar = RANK_CHARS[card % NUM_RANKS];
  const suitChar = SUIT_CHARS[(card / NUM_RANKS) | 0];
  if (rankChar === undefined || suitChar === undefined) {
    throw new RangeError(`Invalid card identifier: ${card}`);
  }
  return `${rankChar}${suitChar}` as CardCode;
}

export function codeToCard(code: CardCode): CardId {
  if (typeof code !== 'string' || code.length !== 2) {
    throw new RangeError(`CardCode must be a 2-character string, received ${String(code)}`);
  }
  const rankChar = code[0] as RankChar;
  const suitChar = code[1] as SuitChar;
  const rank = RANK_CHARS.indexOf(rankChar);
  const suit = SUIT_CHARS.indexOf(suitChar);
  if (rank < 0 || suit < 0) {
    throw new RangeError(`Invalid card code: "${code}"`);
  }
  return suit * NUM_RANKS + rank;
}
