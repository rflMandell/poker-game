/**
 * Sit & Go tournament blind schedule and payout distribution.
 * Pure TypeScript — zero UI, React Native, Expo, or storage dependencies.
 */

import type { BlindLevel, MaxSeats } from './types';

export const DEFAULT_HANDS_PER_BLIND_LEVEL = 6;

export const SNG_BLIND_SCHEDULE: readonly BlindLevel[] = [
  { level: 1, smallBlind: 10, bigBlind: 20 },
  { level: 2, smallBlind: 15, bigBlind: 30 },
  { level: 3, smallBlind: 25, bigBlind: 50 },
  { level: 4, smallBlind: 50, bigBlind: 100 },
  { level: 5, smallBlind: 75, bigBlind: 150 },
  { level: 6, smallBlind: 100, bigBlind: 200 },
  { level: 7, smallBlind: 150, bigBlind: 300 },
  { level: 8, smallBlind: 200, bigBlind: 400 },
  { level: 9, smallBlind: 300, bigBlind: 600 },
];

/**
 * Returns the blind level for a 0-based level index.
 * Indices 0..8 map to `SNG_BLIND_SCHEDULE`; index >= 9 doubles starting from 500/1000
 * (index 9 = level 10 = 500/1000, index 10 = level 11 = 1000/2000, etc.).
 */
export function getBlindLevel(levelIndex: number): BlindLevel {
  const normalized = Math.max(0, Math.floor(levelIndex));
  if (normalized < SNG_BLIND_SCHEDULE.length) {
    const scheduled = SNG_BLIND_SCHEDULE[normalized];
    if (scheduled) {
      return { ...scheduled };
    }
  }

  const stepsBeyond = normalized - SNG_BLIND_SCHEDULE.length;
  const multiplier = 2 ** stepsBeyond;
  return {
    level: normalized + 1,
    smallBlind: 500 * multiplier,
    bigBlind: 1000 * multiplier,
  };
}

/**
 * Computes Sit & Go tournament payouts from 1st place onward:
 * - 2-max: 100% to 1st
 * - 3-4-max: ceil(70%) / remainder
 * - 5-6-max: ceil(65%) / remainder
 */
export function computeTournamentPayouts(prizePool: number, initialPlayers: MaxSeats): number[] {
  switch (initialPlayers) {
    case 2:
      return [prizePool];
    case 3:
    case 4: {
      const first = Math.ceil(prizePool * 0.7);
      return [first, prizePool - first];
    }
    case 5:
    case 6: {
      const first = Math.ceil(prizePool * 0.65);
      return [first, prizePool - first];
    }
  }
}
