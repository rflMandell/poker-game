/**
 * Fast bitmask/lookup-table 5/6/7-card Texas Hold'em hand evaluator.
 * Pure TypeScript — zero UI, React Native, Expo, or storage dependencies.
 */

import type { CardId, HandCategory, HandCategoryLabel, HandEvaluation, HandScore } from './types';

const MASK_COUNT = 1 << 13; // 8192 possible 13-bit rank masks
const WHEEL_MASK = (1 << 12) | 0b1111; // A-5-4-3-2

const POPCOUNT_13 = new Uint8Array(MASK_COUNT);
const STRAIGHT_HIGH = new Int8Array(MASK_COUNT);
const TOP5_SCORE = new Int32Array(MASK_COUNT);

// Pre-computed lookup tables initialized once at module load.
for (let mask = 0; mask < MASK_COUNT; mask++) {
  let pop = 0;
  let m = mask;
  while (m !== 0) {
    m &= m - 1;
    pop++;
  }
  POPCOUNT_13[mask] = pop;

  let straight = -1;
  for (let high = 12; high >= 4; high--) {
    const window = 0b11111 << (high - 4);
    if ((mask & window) === window) {
      straight = high;
      break;
    }
  }
  if (straight < 0 && (mask & WHEEL_MASK) === WHEEL_MASK) {
    straight = 3;
  }
  STRAIGHT_HIGH[mask] = straight;

  let top5 = 0;
  let picked = 0;
  for (let rank = 12; rank >= 0 && picked < 5; rank--) {
    if ((mask & (1 << rank)) !== 0) {
      top5 |= rank << ((4 - picked) << 2);
      picked++;
    }
  }
  TOP5_SCORE[mask] = top5;
}

const CATEGORY_LABELS: readonly HandCategoryLabel[] = [
  'High Card',
  'One Pair',
  'Two Pair',
  'Three of a Kind',
  'Straight',
  'Flush',
  'Full House',
  'Four of a Kind',
  'Straight Flush',
];

// Pre-allocated scratch buffers cleared on every evaluate7Cards call for zero-allocation hot path.
const suitMasks = new Int32Array(4);
const rankCounts = new Uint8Array(13);

/**
 * Evaluates a 5-, 6-, or 7-card hand into a comparable 24-bit integer score:
 * (category << 20) | (r1 << 16) | (r2 << 12) | (r3 << 8) | (r4 << 4) | r5
 */
export function evaluate7Cards(cards: readonly CardId[]): HandScore {
  const len = cards.length;
  if (len < 5 || len > 7) {
    throw new RangeError(`evaluate7Cards expects 5 to 7 cards, received ${len}`);
  }

  suitMasks[0] = 0;
  suitMasks[1] = 0;
  suitMasks[2] = 0;
  suitMasks[3] = 0;
  rankCounts.fill(0);

  let allRanksMask = 0;
  for (let i = 0; i < len; i++) {
    const card = cards[i];
    if (card === undefined || card < 0 || card > 51) {
      throw new RangeError(`Invalid card id at index ${i}: ${String(card)}`);
    }
    const rank = card % 13;
    const suit = (card / 13) | 0;
    const rankBit = 1 << rank;
    allRanksMask |= rankBit;
    suitMasks[suit] = (suitMasks[suit] ?? 0) | rankBit;
    rankCounts[rank] = (rankCounts[rank] ?? 0) + 1;
  }

  // In a single 52-card deck with <= 7 cards, a flush cannot coexist with quads or a full house.
  for (let suit = 0; suit < 4; suit++) {
    const sm = suitMasks[suit] ?? 0;
    if ((POPCOUNT_13[sm] ?? 0) >= 5) {
      const sfHigh = STRAIGHT_HIGH[sm] ?? -1;
      if (sfHigh >= 0) {
        return (8 << 20) | (sfHigh << 16);
      }
      return (5 << 20) | (TOP5_SCORE[sm] ?? 0);
    }
  }

  let quad = -1;
  let trips1 = -1;
  let trips2 = -1;
  let pair1 = -1;
  let pair2 = -1;

  for (let r = 12; r >= 0; r--) {
    const count = rankCounts[r] ?? 0;
    if (count === 4) {
      quad = r;
    } else if (count === 3) {
      if (trips1 < 0) {
        trips1 = r;
      } else {
        trips2 = r;
      }
    } else if (count === 2) {
      if (pair1 < 0) {
        pair1 = r;
      } else if (pair2 < 0) {
        pair2 = r;
      }
    }
  }

  if (quad >= 0) {
    let kicker = 0;
    for (let r = 12; r >= 0; r--) {
      if (r !== quad && (rankCounts[r] ?? 0) > 0) {
        kicker = r;
        break;
      }
    }
    return (7 << 20) | (quad << 16) | (kicker << 12);
  }

  if (trips1 >= 0 && (trips2 >= 0 || pair1 >= 0)) {
    const fullHousePair = trips2 > pair1 ? trips2 : pair1;
    return (6 << 20) | (trips1 << 16) | (fullHousePair << 12);
  }

  const straightHigh = STRAIGHT_HIGH[allRanksMask] ?? -1;
  if (straightHigh >= 0) {
    return (4 << 20) | (straightHigh << 16);
  }

  if (trips1 >= 0) {
    let k1 = 0;
    let k2 = 0;
    let found = 0;
    for (let r = 12; r >= 0; r--) {
      if (r !== trips1 && (rankCounts[r] ?? 0) > 0) {
        if (found === 0) {
          k1 = r;
          found = 1;
        } else {
          k2 = r;
          break;
        }
      }
    }
    return (3 << 20) | (trips1 << 16) | (k1 << 12) | (k2 << 8);
  }

  if (pair2 >= 0) {
    let kicker = 0;
    for (let r = 12; r >= 0; r--) {
      if (r !== pair1 && r !== pair2 && (rankCounts[r] ?? 0) > 0) {
        kicker = r;
        break;
      }
    }
    return (2 << 20) | (pair1 << 16) | (pair2 << 12) | (kicker << 8);
  }

  if (pair1 >= 0) {
    let k1 = 0;
    let k2 = 0;
    let k3 = 0;
    let found = 0;
    for (let r = 12; r >= 0; r--) {
      if (r !== pair1 && (rankCounts[r] ?? 0) > 0) {
        if (found === 0) {
          k1 = r;
        } else if (found === 1) {
          k2 = r;
        } else {
          k3 = r;
          break;
        }
        found++;
      }
    }
    return (1 << 20) | (pair1 << 16) | (k1 << 12) | (k2 << 8) | (k3 << 4);
  }

  return TOP5_SCORE[allRanksMask] ?? 0;
}

export function getScoreCategory(score: HandScore): HandCategory {
  return ((score >> 20) & 0xf) as HandCategory;
}

export function getHandCategoryLabel(score: HandScore): HandCategoryLabel {
  const category = getScoreCategory(score);
  if (category === 8 && ((score >> 16) & 0xf) === 12) {
    return 'Royal Flush';
  }
  return CATEGORY_LABELS[category] ?? 'High Card';
}

function getStraightRanks(highRank: number): [number, number, number, number, number] {
  if (highRank === 3) {
    return [3, 2, 1, 0, 12];
  }
  return [highRank, highRank - 1, highRank - 2, highRank - 3, highRank - 4];
}

function findFlushSuit(cards: readonly CardId[]): number {
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    if (card === undefined) {
      continue;
    }
    const suit = (card / 13) | 0;
    counts[suit] = (counts[suit] ?? 0) + 1;
  }
  for (let suit = 0; suit < 4; suit++) {
    if ((counts[suit] ?? 0) >= 5) {
      return suit;
    }
  }
  return -1;
}

/**
 * Extracts the exact 5 cards forming the evaluated hand.
 * When holeCards is provided, prefers hole cards over board cards on rank ties.
 */
export function extractBest5Cards(
  cards: readonly CardId[],
  score: HandScore,
  holeCards?: readonly CardId[],
): [CardId, CardId, CardId, CardId, CardId] {
  const orderedCards: CardId[] = [];
  if (holeCards && holeCards.length > 0) {
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (card !== undefined && holeCards.includes(card)) {
        orderedCards.push(card);
      }
    }
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (card !== undefined && !holeCards.includes(card)) {
        orderedCards.push(card);
      }
    }
  } else {
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (card !== undefined) {
        orderedCards.push(card);
      }
    }
  }

  const picked: CardId[] = [];
  const used = new Set<CardId>();

  const pickByRank = (targetRank: number, count: number, targetSuit = -1): void => {
    let remaining = count;
    for (let i = 0; i < orderedCards.length && remaining > 0; i++) {
      const card = orderedCards[i];
      if (card === undefined || used.has(card)) {
        continue;
      }
      if (card % 13 === targetRank && (targetSuit < 0 || ((card / 13) | 0) === targetSuit)) {
        picked.push(card);
        used.add(card);
        remaining--;
      }
    }
  };

  const category = getScoreCategory(score);
  const r1 = (score >> 16) & 0xf;
  const r2 = (score >> 12) & 0xf;
  const r3 = (score >> 8) & 0xf;
  const r4 = (score >> 4) & 0xf;
  const r5 = score & 0xf;

  switch (category) {
    case 8: {
      const flushSuit = findFlushSuit(orderedCards);
      const ranks = getStraightRanks(r1);
      for (const rank of ranks) {
        pickByRank(rank, 1, flushSuit);
      }
      break;
    }
    case 7:
      pickByRank(r1, 4);
      pickByRank(r2, 1);
      break;
    case 6:
      pickByRank(r1, 3);
      pickByRank(r2, 2);
      break;
    case 5: {
      const flushSuit = findFlushSuit(orderedCards);
      pickByRank(r1, 1, flushSuit);
      pickByRank(r2, 1, flushSuit);
      pickByRank(r3, 1, flushSuit);
      pickByRank(r4, 1, flushSuit);
      pickByRank(r5, 1, flushSuit);
      break;
    }
    case 4: {
      const ranks = getStraightRanks(r1);
      for (const rank of ranks) {
        pickByRank(rank, 1);
      }
      break;
    }
    case 3:
      pickByRank(r1, 3);
      pickByRank(r2, 1);
      pickByRank(r3, 1);
      break;
    case 2:
      pickByRank(r1, 2);
      pickByRank(r2, 2);
      pickByRank(r3, 1);
      break;
    case 1:
      pickByRank(r1, 2);
      pickByRank(r2, 1);
      pickByRank(r3, 1);
      pickByRank(r4, 1);
      break;
    case 0:
      pickByRank(r1, 1);
      pickByRank(r2, 1);
      pickByRank(r3, 1);
      pickByRank(r4, 1);
      pickByRank(r5, 1);
      break;
  }

  const [c0, c1, c2, c3, c4] = picked;
  if (
    picked.length !== 5 ||
    c0 === undefined ||
    c1 === undefined ||
    c2 === undefined ||
    c3 === undefined ||
    c4 === undefined
  ) {
    throw new Error(`Failed to extract 5 cards for score ${score} (extracted ${picked.length})`);
  }

  return [c0, c1, c2, c3, c4];
}

export function evaluateHand(
  cards: readonly CardId[],
  holeCards?: readonly CardId[],
): HandEvaluation {
  const score = evaluate7Cards(cards);
  return {
    score,
    category: getScoreCategory(score),
    label: getHandCategoryLabel(score),
    best5Cards: extractBest5Cards(cards, score, holeCards),
  };
}
