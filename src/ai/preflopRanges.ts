/**
 * Pre-flop 169-hand canonical strength table (0..100), positional advantage factor,
 * action-context detection, and Nash-lite Push/Fold evaluator (<= 12 BB).
 */

import type { CardId } from '@engine/types';
import type { BotObservationView, PreflopContext } from './types';

// Exact canonical anchors required by docs/03 Section 4.2.
// Keys use highRank-lowRank-suitedFlag (ranks 0='2' .. 12='A').
const ANCHOR_OVERRIDES: Readonly<Record<string, number>> = {
  // Pocket pairs
  '12-12-0': 100, // AA
  '11-11-0': 96, // KK
  '10-10-0': 92, // QQ
  '9-9-0': 86, // JJ
  '8-8-0': 80, // TT
  '7-7-0': 74, // 99
  '6-6-0': 68, // 88
  '5-5-0': 62, // 77
  '4-4-0': 56, // 66
  '3-3-0': 52, // 55
  '2-2-0': 48, // 44
  '1-1-0': 45, // 33
  '0-0-0': 42, // 22
  // Broadways & Suited Aces
  '12-11-1': 91, // AKs
  '12-11-0': 85, // AKo
  '12-10-1': 84, // AQs
  '11-10-1': 79, // KQs
  '12-9-1': 78, // AJs
  '12-3-1': 66, // A5s
  // Suited connectors
  '9-8-1': 72, // JTs
  '8-7-1': 67, // T9s
  '7-6-1': 63, // 98s
  '6-5-1': 59, // 87s
  '5-4-1': 55, // 76s
  // Trash hands
  '5-0-0': 4, // 72o
  '6-1-0': 6, // 83o
  '7-0-0': 8, // 92o
};

// Base Chen-like score for a canonical (highRank, lowRank, suited) tuple mapped to 0..100.
const CHEN_BASE: readonly number[] = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10];

function computeHandStrength(rHigh: number, rLow: number, suited: boolean): number {
  const key = `${rHigh}-${rLow}-${suited ? 1 : 0}`;
  const override = ANCHOR_OVERRIDES[key];
  if (override !== undefined) {
    return override;
  }

  let chen = (CHEN_BASE[rHigh] ?? 1) * (rHigh === rLow ? 2 : 1);
  if (rHigh === rLow) {
    if (chen < 5) chen = 5;
  } else {
    if (suited) chen += 2;
    const gap = rHigh - rLow - 1;
    if (gap === 0) {
      // connected
    } else if (gap === 1) {
      chen -= 1;
    } else if (gap === 2) {
      chen -= 2;
    } else if (gap === 3) {
      chen -= 4;
    } else {
      chen -= 5;
    }
    if (gap <= 1 && rHigh < 10) {
      chen += 1;
    }
    // Slight wheel-ace bonus for A2s-A4s playability.
    if (suited && rHigh === 12 && rLow <= 3) {
      chen += 1.5;
    }
  }

  const normalized = Math.round(((chen + 4) / 24) * 100);
  if (normalized < 1) return 1;
  if (normalized > 99) return 99;
  return normalized;
}

// Pre-computed flat table indexed by: highRank * 26 + lowRank * 2 + (suited ? 1 : 0).
const STRENGTH_TABLE = new Uint8Array(13 * 13 * 2);
for (let hi = 0; hi < 13; hi++) {
  for (let lo = 0; lo <= hi; lo++) {
    STRENGTH_TABLE[hi * 26 + lo * 2] = computeHandStrength(hi, lo, false);
    if (hi !== lo) {
      STRENGTH_TABLE[hi * 26 + lo * 2 + 1] = computeHandStrength(hi, lo, true);
    }
  }
}

/**
 * Evaluates a two-card Hold'em starting hand into a canonical strength score in [0, 100].
 * Uses an O(1) pre-computed 169-hand lookup table.
 */
export function getPreflopHandStrength(c1: CardId, c2: CardId): number {
  const r1 = c1 % 13;
  const r2 = c2 % 13;
  const suited = ((c1 / 13) | 0) === ((c2 / 13) | 0) && r1 !== r2 ? 1 : 0;
  const hi = r1 >= r2 ? r1 : r2;
  const lo = r1 >= r2 ? r2 : r1;
  return STRENGTH_TABLE[hi * 26 + lo * 2 + suited] ?? 0;
}

/**
 * Computes positional advantage in [-1.0, +1.0] for the acting bot.
 * - Heads-Up (2 active): BTN/SB is +0.90 preflop / +1.00 postflop; BB is -0.45 preflop / -1.00 postflop.
 * - 3..6 active: linear scale from earliest position (-1.0) to Button (+1.0),
 *   with blinds slightly negative post-flop and discounted pre-flop.
 */
export function getPositionFactor(obs: BotObservationView): number {
  const activeSeats: number[] = [];
  const maxSeats = obs.maxSeats;

  // Order active seats clockwise starting immediately AFTER the button (SB first).
  for (let offset = 1; offset <= maxSeats; offset++) {
    const idx = (obs.buttonSeatIndex + offset) % maxSeats;
    const seat = obs.seats.find((s) => s.seatIndex === idx);
    if (seat && seat.status === 'ACTIVE' && (!seat.folded || idx === obs.actingSeatIndex)) {
      activeSeats.push(idx);
    }
  }

  const count = activeSeats.length;
  if (count <= 1) return 0;

  if (count === 2) {
    const isButton = obs.actingSeatIndex === obs.buttonSeatIndex;
    if (obs.phase === 'PREFLOP') {
      return isButton ? 0.9 : -0.45;
    }
    return isButton ? 1.0 : -1.0;
  }

  const relIdx = activeSeats.indexOf(obs.actingSeatIndex);
  if (relIdx < 0) return 0;

  if (obs.phase === 'PREFLOP') {
    // Clockwise from button: [SB=0, BB=1, UTG=2, ..., BTN=count-1]
    if (obs.actingSeatIndex === obs.buttonSeatIndex) return 1.0;
    if (obs.actingSeatIndex === obs.sbSeatIndex) return -0.55;
    if (obs.actingSeatIndex === obs.bbSeatIndex) return -0.35;

    const earlyToLateCount = count - 2; // includes UTG..BTN
    const posFromUtg = relIdx - 2; // 0 = UTG, count-3 = BTN
    if (earlyToLateCount <= 1) return 0.5;
    return -1.0 + (posFromUtg / (earlyToLateCount - 1)) * 2.0;
  }

  // Post-flop: index 0 acts first (worst), index count-1 is Button (best).
  return -1.0 + (relIdx / (count - 1)) * 2.0;
}

/**
 * Classifies the pre-flop betting context facing the acting bot.
 */
export function detectPreflopContext(obs: BotObservationView): PreflopContext {
  if (obs.preflopRaiseCount >= 2) {
    return 'THREE_BET_PLUS';
  }
  if (obs.preflopRaiseCount === 1 || obs.currentBet > obs.bigBlind) {
    return 'SINGLE_RAISE';
  }

  for (let i = 0; i < obs.seats.length; i++) {
    const seat = obs.seats[i];
    if (!seat || seat.folded || seat.seatIndex === obs.actingSeatIndex) continue;
    if (seat.seatIndex === obs.bbSeatIndex) continue;
    if (seat.hasActedThisStreet && seat.streetCommitted >= obs.bigBlind) {
      return 'LIMPERS';
    }
  }

  return 'UNOPENED';
}

/**
 * Nash-lite Push/Fold threshold evaluator for short stacks (<= 12 BB).
 * Returns true when the bot should shove all-in with the given hand.
 */
export function evaluatePushFoldShove(
  handStrength: number,
  stackBB: number,
  posFactor: number,
  icmAwareness: number,
): boolean {
  const clampedStack = Math.max(0.5, Math.min(12, stackBB));
  // Deeper stacks require tighter shove thresholds; shorter stacks shove wider.
  // 12 BB neutral ~ 66, 8 BB ~ 57, 5 BB ~ 48, 2 BB ~ 35.
  let threshold = 30 + clampedStack * 3.0;

  // Late position widens shove range; early position tightens.
  threshold -= posFactor * 14;

  // Mild ICM discipline avoids punting marginal hands near thresholds at higher skill tiers.
  threshold += icmAwareness * 3.5;

  if (threshold < 18) threshold = 18;
  if (threshold > 84) threshold = 84;

  return handStrength >= threshold;
}
