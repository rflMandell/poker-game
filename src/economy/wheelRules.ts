/**
 * Pure Daily Wheel cooldown, bonus spin limit, and weighted segment picker (docs/06 §8.1).
 */

import { WHEEL_SEGMENTS } from './cosmeticsCatalog';
import type { WheelSegment, WheelSpinResult, WheelStatus } from './types';
import { getUtcDateKey } from './walletRules';

export const WHEEL_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const WHEEL_DAILY_BONUS_SPIN_LIMIT = 1;

export function getWheelStatus(
  lastFreeSpinAt: number | null,
  bonusSpinsUsed: number,
  bonusSpinDateKey: string | null,
  membershipActive: boolean,
  now = Date.now(),
): WheelStatus {
  const dateKey = getUtcDateKey(now);
  const freeSpinRemainingMs =
    lastFreeSpinAt === null ? 0 : Math.max(0, lastFreeSpinAt + WHEEL_COOLDOWN_MS - now);
  const canFreeSpin = freeSpinRemainingMs === 0;

  const effectiveBonusSpinsUsed =
    bonusSpinDateKey === dateKey ? Math.max(0, Math.floor(bonusSpinsUsed)) : 0;
  const canBonusSpin = effectiveBonusSpinsUsed < WHEEL_DAILY_BONUS_SPIN_LIMIT;

  return {
    canFreeSpin,
    freeSpinRemainingMs,
    canBonusSpin,
    bonusSpinRequiresAd: !membershipActive,
    dateKey,
    bonusSpinsUsed: effectiveBonusSpinsUsed,
    dailyBonusSpinLimit: WHEEL_DAILY_BONUS_SPIN_LIMIT,
  };
}

/**
 * Picks a wheel segment using exact cumulative weights (default sums to 100%).
 * Clamps invalid or boundary floats cleanly into [0, 1).
 */
export function pickWheelSegment(
  randomUnitFloat: number,
  segments: readonly WheelSegment[] = WHEEL_SEGMENTS,
): WheelSpinResult {
  if (segments.length === 0) {
    throw new Error('Cannot pick wheel segment from an empty segment list');
  }

  const totalWeight = segments.reduce((sum, segment) => sum + segment.weightPercent, 0);
  if (totalWeight <= 0) {
    throw new Error('Wheel segment weights must sum to a positive number');
  }

  const safeUnit = Number.isFinite(randomUnitFloat)
    ? Math.max(0, Math.min(1 - Number.EPSILON, randomUnitFloat))
    : 0;
  const target = safeUnit * totalWeight;

  let cumulative = 0;
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i]!;
    cumulative += segment.weightPercent;
    if (target < cumulative) {
      return { segment, segmentIndex: i };
    }
  }

  const lastIndex = segments.length - 1;
  return { segment: segments[lastIndex]!, segmentIndex: lastIndex };
}
