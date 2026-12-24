/**
 * The 6 canonical Suited Poker rooms, hybrid unlock checks, and entry cost helpers.
 */

import type { GameMode } from '@engine/types';
import type { RoomConfig, RoomId } from './types';

export const ROOMS: Record<RoomId, RoomConfig> = {
  kitchen_table: {
    id: 'kitchen_table',
    tier: 1,
    nameEn: 'Kitchen Table',
    smallBlind: 5,
    bigBlind: 10,
    minBuyIn: 200,
    maxBuyIn: 1_000,
    sngBuyIn: 250,
    sngFee: 0,
    aiDifficulty: 'Rookie',
    unlockLevel: 0,
    unlockBankroll: 0,
    xpMultiplier: 1.0,
  },
  neighborhood_game: {
    id: 'neighborhood_game',
    tier: 2,
    nameEn: 'Neighborhood Game',
    smallBlind: 25,
    bigBlind: 50,
    minBuyIn: 1_000,
    maxBuyIn: 5_000,
    sngBuyIn: 1_000,
    sngFee: 0,
    aiDifficulty: 'Casual',
    unlockLevel: 3,
    unlockBankroll: 2_500,
    xpMultiplier: 1.15,
  },
  downtown_cardroom: {
    id: 'downtown_cardroom',
    tier: 3,
    nameEn: 'Downtown Cardroom',
    smallBlind: 100,
    bigBlind: 200,
    minBuyIn: 5_000,
    maxBuyIn: 20_000,
    sngBuyIn: 5_000,
    sngFee: 250,
    aiDifficulty: 'Regular',
    unlockLevel: 8,
    unlockBankroll: 15_000,
    xpMultiplier: 1.3,
  },
  velvet_lounge: {
    id: 'velvet_lounge',
    tier: 4,
    nameEn: 'Velvet Lounge',
    smallBlind: 500,
    bigBlind: 1_000,
    minBuyIn: 25_000,
    maxBuyIn: 100_000,
    sngBuyIn: 25_000,
    sngFee: 1_500,
    aiDifficulty: 'Shark',
    unlockLevel: 16,
    unlockBankroll: 75_000,
    xpMultiplier: 1.5,
  },
  high_roller_suite: {
    id: 'high_roller_suite',
    tier: 5,
    nameEn: 'High Roller Suite',
    smallBlind: 2_500,
    bigBlind: 5_000,
    minBuyIn: 150_000,
    maxBuyIn: 500_000,
    sngBuyIn: 150_000,
    sngFee: 12_000,
    aiDifficulty: 'Pro',
    unlockLevel: 26,
    unlockBankroll: 400_000,
    xpMultiplier: 1.75,
  },
  monte_carlo_private: {
    id: 'monte_carlo_private',
    tier: 6,
    nameEn: 'Monte Carlo Private',
    smallBlind: 25_000,
    bigBlind: 50_000,
    minBuyIn: 1_500_000,
    maxBuyIn: 5_000_000,
    sngBuyIn: 1_000_000,
    sngFee: 100_000,
    aiDifficulty: 'Master',
    unlockLevel: 38,
    unlockBankroll: 3_000_000,
    xpMultiplier: 2.0,
  },
};

export const ROOM_LIST: readonly RoomConfig[] = [
  ROOMS.kitchen_table,
  ROOMS.neighborhood_game,
  ROOMS.downtown_cardroom,
  ROOMS.velvet_lounge,
  ROOMS.high_roller_suite,
  ROOMS.monte_carlo_private,
];

export function getRoomById(id: RoomId): RoomConfig {
  return ROOMS[id];
}

/** Hybrid OR unlock: open if starting room, or Season level / bankroll threshold is met. */
export function isRoomUnlocked(room: RoomConfig, level: number, bankroll: number): boolean {
  if (room.unlockLevel <= 0 && room.unlockBankroll <= 0) {
    return true;
  }
  return level >= room.unlockLevel || bankroll >= room.unlockBankroll;
}

export function getRoomEntryCost(room: RoomConfig, mode: GameMode): number {
  return mode === 'cash' ? room.minBuyIn : room.sngBuyIn + room.sngFee;
}

export function canEnterRoom(
  room: RoomConfig,
  mode: GameMode,
  level: number,
  bankroll: number,
): boolean {
  return isRoomUnlocked(room, level, bankroll) && bankroll >= getRoomEntryCost(room, mode);
}
