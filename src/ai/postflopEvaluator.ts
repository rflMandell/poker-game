/**
 * Fast post-flop board texture analyzer, relative made-hand tier classifier,
 * draw-outs detector (Rule of 2 and 4), and equity estimator.
 * Pure TypeScript — reusable scratch arrays minimize GC pressure during simulations.
 */

import { evaluate7Cards, getScoreCategory } from '@engine/handEvaluator';
import type { CardId, StreetName } from '@engine/types';

export type MadeHandTier = 0 | 1 | 2 | 3 | 4 | 5;

export interface BoardTexture {
  readonly wetnessScore: number;
  readonly isDry: boolean;
  readonly isWet: boolean;
  readonly isPaired: boolean;
  readonly isMonotone: boolean;
  readonly isTwoTone: boolean;
  readonly isFourFlush: boolean;
  readonly isFourStraight: boolean;
}

export interface DrawProfile {
  readonly flushDraw: boolean;
  readonly oesd: boolean;
  readonly gutshot: boolean;
  readonly overcards: number;
  readonly cleanOuts: number;
  readonly drawEquity: number;
  readonly isComboDraw: boolean;
}

// Reusable scratch buffers (safe in synchronous single-threaded JS evaluation).
const boardSuitCounts = new Uint8Array(4);
const boardRankCounts = new Uint8Array(13);
const allSuitCounts = new Uint8Array(4);
const allRankCounts = new Uint8Array(13);

const WHEEL_BIT_MASK = (1 << 12) | 0b1111;

function popcount13(mask: number): number {
  let count = 0;
  let m = mask & 0x1fff;
  while (m !== 0) {
    m &= m - 1;
    count++;
  }
  return count;
}

function hasFourToStraight(rankMask: number): boolean {
  for (let low = 0; low <= 8; low++) {
    const window = 0b11111 << low;
    if (popcount13(rankMask & window) >= 4) {
      return true;
    }
  }
  return popcount13(rankMask & WHEEL_BIT_MASK) >= 4;
}

function maxConnectedInWindow(rankMask: number, windowSize: number): number {
  const fullWindow = (1 << windowSize) - 1;
  const maxLow = 13 - windowSize;
  let best = 0;
  for (let low = 0; low <= maxLow; low++) {
    const window = fullWindow << low;
    const c = popcount13(rankMask & window);
    if (c > best) best = c;
  }
  const wheelMask = (1 << 12) | ((1 << (windowSize - 1)) - 1);
  const wheelCount = popcount13(rankMask & wheelMask);
  return wheelCount > best ? wheelCount : best;
}

export function evaluateBoardTexture(board: readonly CardId[]): BoardTexture {
  if (board.length === 0) {
    return {
      wetnessScore: 0,
      isDry: true,
      isWet: false,
      isPaired: false,
      isMonotone: false,
      isTwoTone: false,
      isFourFlush: false,
      isFourStraight: false,
    };
  }

  boardSuitCounts[0] = 0;
  boardSuitCounts[1] = 0;
  boardSuitCounts[2] = 0;
  boardSuitCounts[3] = 0;
  boardRankCounts.fill(0);

  let boardRankMask = 0;
  let maxSuitCount = 0;
  let isPaired = false;

  for (let i = 0; i < board.length; i++) {
    const card = board[i];
    if (card === undefined) continue;
    const rank = card % 13;
    const suit = (card / 13) | 0;
    const sc = (boardSuitCounts[suit] ?? 0) + 1;
    boardSuitCounts[suit] = sc;
    if (sc > maxSuitCount) maxSuitCount = sc;

    const rc = (boardRankCounts[rank] ?? 0) + 1;
    boardRankCounts[rank] = rc;
    if (rc >= 2) isPaired = true;

    boardRankMask |= 1 << rank;
  }

  const isFourFlush = maxSuitCount >= 4;
  const isMonotone =
    maxSuitCount >= 3 && board.length === 3
      ? true
      : maxSuitCount >= 3 && maxSuitCount === board.length;
  const isTwoTone = maxSuitCount === 2 && board.length >= 3;
  const isFourStraight = board.length >= 4 && hasFourToStraight(boardRankMask);

  let wetness = 0.0;
  if (isFourFlush) {
    wetness += 0.5;
  } else if (isMonotone || maxSuitCount >= 3) {
    wetness += 0.4;
  } else if (isTwoTone) {
    wetness += 0.25;
  }

  const connected5 = maxConnectedInWindow(boardRankMask, 5);
  const connected4 = maxConnectedInWindow(boardRankMask, 4);
  if (connected5 >= 4) {
    wetness += 0.45;
  } else if (connected4 >= 3) {
    wetness += 0.4;
  } else if (connected5 === 3) {
    wetness += 0.3;
  } else if (connected5 === 2 && board.length >= 3) {
    // Check if there's an adjacent pair of ranks (0-gap connectedness).
    for (let r = 0; r < 12; r++) {
      if ((boardRankMask & (1 << r)) !== 0 && (boardRankMask & (1 << (r + 1))) !== 0) {
        wetness += 0.1;
        break;
      }
    }
  }

  if (isPaired) {
    wetness -= 0.2;
  }

  if (wetness < 0) wetness = 0;
  if (wetness > 1) wetness = 1;

  return {
    wetnessScore: wetness,
    isDry: wetness < 0.35,
    isWet: wetness >= 0.65,
    isPaired,
    isMonotone:
      maxSuitCount >= 3 &&
      (board.length === 3 ? true : maxSuitCount === board.length || isFourFlush),
    isTwoTone,
    isFourFlush,
    isFourStraight,
  };
}

/**
 * Classifies the bot's made hand relative to the community board (0=AIR .. 5=MONSTER),
 * applying contextual degradation when 4-flush or 4-straight boards endanger non-nuts.
 */
export function evaluateMadeHandTier(
  holeCards: readonly [CardId, CardId],
  board: readonly CardId[],
  texture: BoardTexture,
): MadeHandTier {
  const c0 = holeCards[0];
  const c1 = holeCards[1];
  const hRank0 = c0 % 13;
  const hRank1 = c1 % 13;
  const hSuit0 = (c0 / 13) | 0;
  const hSuit1 = (c1 / 13) | 0;

  const combinedLen = 2 + board.length;
  if (combinedLen < 5) {
    return 0;
  }

  // Build combined array once for evaluate7Cards.
  const combined: CardId[] = [c0, c1];
  let boardHighRank = -1;
  let boardSecondRank = -1;
  boardRankCounts.fill(0);
  boardSuitCounts[0] = 0;
  boardSuitCounts[1] = 0;
  boardSuitCounts[2] = 0;
  boardSuitCounts[3] = 0;

  for (let i = 0; i < board.length; i++) {
    const bc = board[i];
    if (bc === undefined) continue;
    combined.push(bc);
    const br = bc % 13;
    const bs = (bc / 13) | 0;
    boardRankCounts[br] = (boardRankCounts[br] ?? 0) + 1;
    boardSuitCounts[bs] = (boardSuitCounts[bs] ?? 0) + 1;
    if (br > boardHighRank) {
      boardSecondRank = boardHighRank;
      boardHighRank = br;
    } else if (br < boardHighRank && br > boardSecondRank) {
      boardSecondRank = br;
    }
  }

  const score = evaluate7Cards(combined);
  const category = getScoreCategory(score);

  let tier: MadeHandTier;
  if (category >= 4) {
    // Straight, Flush, Full House, Quads, Straight Flush
    tier = 5;
  } else if (category === 3) {
    // Three of a Kind: check if pocket pair / hole card participates
    const tripsRank = (score >> 16) & 0xf;
    if (hRank0 === tripsRank || hRank1 === tripsRank) {
      tier = 4;
    } else {
      // Board trips only
      tier = Math.max(hRank0, hRank1) >= 11 ? 2 : 1;
    }
  } else if (category === 2) {
    const p1 = (score >> 16) & 0xf;
    const p2 = (score >> 12) & 0xf;
    const usesHole0 = hRank0 === p1 || hRank0 === p2;
    const usesHole1 = hRank1 === p1 || hRank1 === p2;
    if (usesHole0 && usesHole1) {
      tier = 4;
    } else if (usesHole0 || usesHole1) {
      // Paired board + one hole card pair (or pocket pair + board pair)
      const heroPairRank = usesHole0 ? hRank0 : hRank1;
      if (heroPairRank === boardHighRank || (hRank0 === hRank1 && hRank0 > boardHighRank)) {
        tier = 4;
      } else {
        tier = 3;
      }
    } else {
      // Two pair strictly on the board
      tier = 1;
    }
  } else if (category === 1) {
    const pairRank = (score >> 16) & 0xf;
    const isPocketPair = hRank0 === hRank1 && hRank0 === pairRank;
    const hitsHole0 = hRank0 === pairRank;
    const hitsHole1 = hRank1 === pairRank;

    if (!hitsHole0 && !hitsHole1) {
      // Board pair only (no real pair in hand)
      tier = 0;
    } else if (isPocketPair) {
      if (pairRank > boardHighRank) {
        tier = 3; // Overpair
      } else if (pairRank > boardSecondRank) {
        tier = 2; // Medium pocket pair
      } else {
        tier = 1; // Underpair
      }
    } else {
      const kicker = hitsHole0 ? hRank1 : hRank0;
      if (pairRank === boardHighRank) {
        // Top pair: good kicker (T+ or Ace) -> strong top pair
        tier = kicker >= 8 || (pairRank === 12 && kicker >= 7) ? 3 : 2;
      } else if (pairRank === boardSecondRank) {
        tier = 2; // Middle pair
      } else {
        tier = 1; // Bottom pair
      }
    }
  } else {
    tier = 0;
  }

  // Contextual degradation on 4-flush or 4-straight boards when bot lacks the flush/straight card.
  if (tier >= 3 && tier < 5) {
    if (texture.isFourFlush) {
      let fourFlushSuit = -1;
      for (let s = 0; s < 4; s++) {
        if ((boardSuitCounts[s] ?? 0) >= 4) {
          fourFlushSuit = s;
          break;
        }
      }
      if (fourFlushSuit >= 0 && hSuit0 !== fourFlushSuit && hSuit1 !== fourFlushSuit) {
        tier = (tier - 2 < 1 ? 1 : tier - 2) as MadeHandTier;
      }
    } else if (texture.isFourStraight) {
      tier = (tier - 1 < 1 ? 1 : tier - 1) as MadeHandTier;
    }
  }

  return tier;
}

/**
 * Counts clean draw outs on Flop and Turn using the Rule of 2 and 4.
 * On the River, draw outs and draw equity are always 0.
 */
export function evaluateDrawProfile(
  holeCards: readonly [CardId, CardId],
  board: readonly CardId[],
  street: StreetName,
  numOpponents: number,
  equityUsage: number,
): DrawProfile {
  if (street === 'RIVER' || street === 'PREFLOP' || board.length < 3) {
    return {
      flushDraw: false,
      oesd: false,
      gutshot: false,
      overcards: 0,
      cleanOuts: 0,
      drawEquity: 0,
      isComboDraw: false,
    };
  }

  allSuitCounts[0] = 0;
  allSuitCounts[1] = 0;
  allSuitCounts[2] = 0;
  allSuitCounts[3] = 0;
  allRankCounts.fill(0);
  boardSuitCounts[0] = 0;
  boardSuitCounts[1] = 0;
  boardSuitCounts[2] = 0;
  boardSuitCounts[3] = 0;

  let allRankMask = 0;
  let boardRankMask = 0;
  let boardHighRank = -1;

  for (let i = 0; i < board.length; i++) {
    const bc = board[i];
    if (bc === undefined) continue;
    const r = bc % 13;
    const s = (bc / 13) | 0;
    allSuitCounts[s] = (allSuitCounts[s] ?? 0) + 1;
    boardSuitCounts[s] = (boardSuitCounts[s] ?? 0) + 1;
    allRankCounts[r] = (allRankCounts[r] ?? 0) + 1;
    allRankMask |= 1 << r;
    boardRankMask |= 1 << r;
    if (r > boardHighRank) boardHighRank = r;
  }

  for (let i = 0; i < 2; i++) {
    const hc = holeCards[i];
    if (hc === undefined) continue;
    const r = hc % 13;
    const s = (hc / 13) | 0;
    allSuitCounts[s] = (allSuitCounts[s] ?? 0) + 1;
    allRankCounts[r] = (allRankCounts[r] ?? 0) + 1;
    allRankMask |= 1 << r;
  }

  // Already have a flush or straight -> no draw needed.
  let hasMadeFlush = false;
  let flushDraw = false;
  for (let s = 0; s < 4; s++) {
    const total = allSuitCounts[s] ?? 0;
    const onBoard = boardSuitCounts[s] ?? 0;
    if (total >= 5) {
      hasMadeFlush = true;
    } else if (total === 4 && total > onBoard) {
      flushDraw = true;
    }
  }

  let hasMadeStraight = false;
  for (let low = 0; low <= 8; low++) {
    const window = 0b11111 << low;
    if ((allRankMask & window) === window) {
      hasMadeStraight = true;
      break;
    }
  }
  if (!hasMadeStraight && (allRankMask & WHEEL_BIT_MASK) === WHEEL_BIT_MASK) {
    hasMadeStraight = true;
  }

  let oesd = false;
  let gutshot = false;
  if (!hasMadeStraight) {
    // Count how many distinct missing ranks complete a straight using at least one hole card.
    let straightOutRanks = 0;
    for (let missing = 0; missing < 13; missing++) {
      const bit = 1 << missing;
      if ((allRankMask & bit) !== 0) continue;
      const testMask = allRankMask | bit;
      let completes = false;
      for (let low = 0; low <= 8; low++) {
        const window = 0b11111 << low;
        if ((testMask & window) === window && (boardRankMask & window) !== (allRankMask & window)) {
          completes = true;
          break;
        }
      }
      if (
        !completes &&
        (testMask & WHEEL_BIT_MASK) === WHEEL_BIT_MASK &&
        (boardRankMask & WHEEL_BIT_MASK) !== (allRankMask & WHEEL_BIT_MASK)
      ) {
        completes = true;
      }
      if (completes) straightOutRanks++;
    }
    if (straightOutRanks >= 2) {
      oesd = true;
    } else if (straightOutRanks === 1) {
      gutshot = true;
    }
  }

  if (hasMadeFlush) flushDraw = false;

  const hRank0 = holeCards[0] % 13;
  const hRank1 = holeCards[1] % 13;
  let overcards = 0;
  if (hRank0 > boardHighRank) overcards++;
  if (hRank1 > boardHighRank && hRank1 !== hRank0) overcards++;

  let cleanOuts = 0;
  if (flushDraw) cleanOuts += 9;
  if (oesd) {
    cleanOuts += flushDraw ? 6 : 8; // avoid double-counting straight-flush overlap outs
  } else if (gutshot) {
    cleanOuts += flushDraw ? 3 : 4;
  }

  const overcardWeight = equityUsage >= 0.5 ? 2.5 : 1.5;
  if (!hasMadeFlush && !hasMadeStraight && overcards > 0) {
    cleanOuts += overcards * overcardWeight;
  }

  // Multiway discount against dominated draws.
  if (numOpponents >= 2) {
    cleanOuts *= 0.85;
  }

  cleanOuts = Math.round(cleanOuts * 10) / 10;

  let drawEquity = 0;
  if (street === 'FLOP') {
    drawEquity = Math.min(0.6, cleanOuts * 0.04);
  } else if (street === 'TURN') {
    drawEquity = Math.min(0.42, cleanOuts * 0.022);
  }

  const isComboDraw = (flushDraw && (oesd || gutshot)) || cleanOuts >= 12;

  return {
    flushDraw,
    oesd,
    gutshot,
    overcards,
    cleanOuts,
    drawEquity,
    isComboDraw,
  };
}

const BASE_TIER_EQUITY: readonly number[] = [0.16, 0.34, 0.5, 0.68, 0.84, 0.94];

/**
 * Combines made-hand tier baseline equity with draw equity and board wetness adjustments.
 */
export function estimatePostflopEquity(
  madeTier: MadeHandTier,
  drawProfile: DrawProfile,
  texture: BoardTexture,
  equityUsage: number,
): number {
  let eq = BASE_TIER_EQUITY[madeTier] ?? 0.2;

  // On wet boards, middling hands lose some static equity vs draws/made hands.
  if (texture.isWet && (madeTier === 2 || madeTier === 3)) {
    eq -= 0.05;
  }

  // Blend in draw equity scaled slightly by skill tier's equity usage.
  const drawScale = 0.55 + 0.45 * equityUsage;
  const combined = eq + drawProfile.drawEquity * (madeTier <= 1 ? 0.9 : 0.45) * drawScale;

  if (combined < 0.02) return 0.02;
  if (combined > 0.98) return 0.98;
  return combined;
}
