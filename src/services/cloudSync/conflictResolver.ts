import type { HandCategoryLabel } from '@engine/types';
import { computeIntegrityHash } from '@storage/repositories/snapshotRepo';
import type {
  BalanceConflictInfo,
  CloudSavePayload,
  CloudSavePayloadUnsigned,
  MergeResolutionResult,
  ResolveConflictOptions,
} from './types';

export const DEFAULT_BALANCE_CONFLICT_THRESHOLD = 500;
export const FRESH_INSTALL_STARTING_BALANCE = 1000;

export const HAND_CATEGORY_RANK: Readonly<Record<HandCategoryLabel, number>> = {
  'High Card': 0,
  'One Pair': 1,
  'Two Pair': 2,
  'Three of a Kind': 3,
  Straight: 4,
  Flush: 5,
  'Full House': 6,
  'Four of a Kind': 7,
  'Straight Flush': 8,
  'Royal Flush': 9,
};

function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : canonicalizeValue(item)));
  }

  const record = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    const entry = record[key];
    if (entry !== undefined) {
      sorted[key] = canonicalizeValue(entry);
    }
  }
  return sorted;
}

function stableStringify(value: unknown): string {
  return JSON.stringify(canonicalizeValue(value));
}

export function computePayloadChecksum(payloadWithoutChecksum: CloudSavePayloadUnsigned): string {
  return computeIntegrityHash(stableStringify(payloadWithoutChecksum));
}

export function signCloudPayload(payloadWithoutChecksum: CloudSavePayloadUnsigned): CloudSavePayload {
  return {
    ...payloadWithoutChecksum,
    payloadChecksum: computePayloadChecksum(payloadWithoutChecksum),
  };
}

export function verifyPayloadChecksum(payload: CloudSavePayload): boolean {
  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.payloadChecksum !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(payload.payloadChecksum)
  ) {
    return false;
  }

  const { payloadChecksum, ...unsigned } = payload;
  const expected = computePayloadChecksum(unsigned);
  return payloadChecksum.toLowerCase() === expected.toLowerCase();
}

function unionSortedStrings(a: readonly string[], b: readonly string[]): string[] {
  return Array.from(new Set([...a, ...b])).sort();
}

function unionSortedNumbers(a: readonly number[], b: readonly number[]): number[] {
  return Array.from(new Set([...a, ...b])).sort((x, y) => x - y);
}

function maxNullableNumber(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}

function mergeBestHand(
  localCategory: HandCategoryLabel | null,
  localCards: string[] | null,
  remoteCategory: HandCategoryLabel | null,
  remoteCards: string[] | null,
): { bestHandCategory: HandCategoryLabel | null; bestHandCards: string[] | null } {
  if (localCategory === null && remoteCategory === null) {
    return { bestHandCategory: null, bestHandCards: null };
  }
  if (localCategory === null) {
    return {
      bestHandCategory: remoteCategory,
      bestHandCards: remoteCards ? [...remoteCards] : null,
    };
  }
  if (remoteCategory === null) {
    return {
      bestHandCategory: localCategory,
      bestHandCards: localCards ? [...localCards] : null,
    };
  }

  const localRank = HAND_CATEGORY_RANK[localCategory];
  const remoteRank = HAND_CATEGORY_RANK[remoteCategory];

  if (remoteRank > localRank) {
    return {
      bestHandCategory: remoteCategory,
      bestHandCards: remoteCards ? [...remoteCards] : null,
    };
  }
  if (localRank > remoteRank) {
    return {
      bestHandCategory: localCategory,
      bestHandCards: localCards ? [...localCards] : null,
    };
  }

  const cards = localCards ?? remoteCards;
  return {
    bestHandCategory: localCategory,
    bestHandCards: cards ? [...cards] : null,
  };
}

function mergeMonotonicCounter(
  localValue: number,
  remoteValue: number,
  local: CloudSavePayload,
  remote: CloudSavePayload,
  isLinearOrFresh: boolean,
  baseSyncCounter?: number,
): number {
  if (isLinearOrFresh || local.sourceDeviceId === remote.sourceDeviceId) {
    return Math.max(localValue, remoteValue);
  }
  if (localValue === 0 || remoteValue === 0) {
    return Math.max(localValue, remoteValue);
  }
  // When both devices have zero shared sync history (baseSyncCounter === 0),
  // their offline counts are strictly disjoint so sum avoids losing progress.
  if (baseSyncCounter === 0) {
    return localValue + remoteValue;
  }
  // Without per-field base snapshots after a shared sync, max avoids double-counting.
  return Math.max(localValue, remoteValue);
}

export function resolveCloudConflict(
  local: CloudSavePayload,
  remote: CloudSavePayload,
  options?: ResolveConflictOptions,
): MergeResolutionResult {
  const localDirty = options?.localDirty ?? true;
  const baseSyncCounter = options?.baseSyncCounter;
  const conflictThreshold = options?.conflictThreshold ?? DEFAULT_BALANCE_CONFLICT_THRESHOLD;
  const exclusiveRewardAdjustment = Math.trunc(options?.exclusiveRewardAdjustment ?? 0);

  const isFreshInstall =
    local.profile.handsPlayed === 0 &&
    local.profile.chipBalance === FRESH_INSTALL_STARTING_BALANCE &&
    remote.profile.handsPlayed > 0;

  const isLinearAdvance = !localDirty && remote.syncCounter >= local.syncCounter;
  const isLinearOrFresh = isFreshInstall || isLinearAdvance;

  const localCosmeticSet = new Set(local.progression.unlockedCosmeticIds);
  const localAchievementSet = new Set(local.progression.unlockedAchievementCodes);

  const unlockedCosmeticIds = unionSortedStrings(
    local.progression.unlockedCosmeticIds,
    remote.progression.unlockedCosmeticIds,
  );
  const unlockedAchievementCodes = unionSortedStrings(
    local.progression.unlockedAchievementCodes,
    remote.progression.unlockedAchievementCodes,
  );
  const claimedAchievementCodes = unionSortedStrings(
    local.progression.claimedAchievementCodes,
    remote.progression.claimedAchievementCodes,
  );
  const claimedSeasonTiers = unionSortedNumbers(
    local.progression.claimedSeasonTiers,
    remote.progression.claimedSeasonTiers,
  );

  const addedCosmeticIds = unlockedCosmeticIds.filter((id) => !localCosmeticSet.has(id));
  const addedAchievementCodes = unlockedAchievementCodes.filter(
    (code) => !localAchievementSet.has(code),
  );

  const bestHand = mergeBestHand(
    local.profile.bestHandCategory,
    local.profile.bestHandCards,
    remote.profile.bestHandCategory,
    remote.profile.bestHandCards,
  );

  const handsPlayed = mergeMonotonicCounter(
    local.profile.handsPlayed,
    remote.profile.handsPlayed,
    local,
    remote,
    isLinearOrFresh,
    baseSyncCounter,
  );
  const handsWon = Math.min(
    handsPlayed,
    mergeMonotonicCounter(
      local.profile.handsWon,
      remote.profile.handsWon,
      local,
      remote,
      isLinearOrFresh,
      baseSyncCounter,
    ),
  );
  const tournamentsWon = mergeMonotonicCounter(
    local.profile.tournamentsWon,
    remote.profile.tournamentsWon,
    local,
    remote,
    isLinearOrFresh,
    baseSyncCounter,
  );

  let chipBalance: number;
  let winner: 'local' | 'remote' | 'merged';
  let cloudMergeAdjustment = 0;
  let pendingBalanceConflict: BalanceConflictInfo | null = null;
  let winningSide: 'local' | 'remote';

  if (isFreshInstall || isLinearAdvance) {
    chipBalance = remote.profile.chipBalance;
    winner = 'remote';
    winningSide = 'remote';
    cloudMergeAdjustment = 0;
    pendingBalanceConflict = null;
  } else {
    if (remote.syncCounter > local.syncCounter) {
      winningSide = 'remote';
    } else if (local.syncCounter > remote.syncCounter) {
      winningSide = 'local';
    } else {
      winningSide = remote.updatedAt > local.updatedAt ? 'remote' : 'local';
    }

    const baseBalance =
      winningSide === 'local' ? local.profile.chipBalance : remote.profile.chipBalance;
    cloudMergeAdjustment = exclusiveRewardAdjustment;
    chipBalance = Math.max(0, baseBalance + exclusiveRewardAdjustment);

    const balanceDiff = Math.abs(local.profile.chipBalance - remote.profile.chipBalance);
    if (balanceDiff >= conflictThreshold) {
      pendingBalanceConflict = {
        localBalance: local.profile.chipBalance,
        remoteBalance: remote.profile.chipBalance,
        localUpdatedAt: local.updatedAt,
        remoteUpdatedAt: remote.updatedAt,
        recommendedChoice: winningSide,
        delta: balanceDiff,
      };
    }

    const remoteContributed =
      addedCosmeticIds.length > 0 ||
      addedAchievementCodes.length > 0 ||
      remote.profile.xp > local.profile.xp ||
      remote.profile.biggestPot > local.profile.biggestPot ||
      remote.progression.seasonXp > local.progression.seasonXp;
    const localContributed =
      unlockedCosmeticIds.length > remote.progression.unlockedCosmeticIds.length ||
      unlockedAchievementCodes.length > remote.progression.unlockedAchievementCodes.length ||
      local.profile.xp > remote.profile.xp ||
      local.profile.biggestPot > remote.profile.biggestPot ||
      local.progression.seasonXp > remote.progression.seasonXp;

    if ((remoteContributed && localContributed) || exclusiveRewardAdjustment !== 0) {
      winner = 'merged';
    } else {
      winner = winningSide;
    }
  }

  const winningPayload = winningSide === 'remote' ? remote : local;
  const mergedExpiresAt = maxNullableNumber(
    local.profile.membershipExpiresAt,
    remote.profile.membershipExpiresAt,
  );
  const membershipActive = local.profile.membershipActive || remote.profile.membershipActive;

  const unsignedMerged: CloudSavePayloadUnsigned = {
    schemaVersion: 1,
    playerId: isLinearOrFresh ? remote.playerId || local.playerId : local.playerId,
    username: winningPayload.username || local.username || remote.username,
    cloudProvider: local.cloudProvider ?? remote.cloudProvider,
    sourceDeviceId: local.sourceDeviceId,
    syncCounter: Math.max(local.syncCounter, remote.syncCounter) + (isLinearOrFresh ? 0 : 1),
    updatedAt: options?.now ?? Math.max(local.updatedAt, remote.updatedAt),
    profile: {
      chipBalance,
      xp: Math.max(local.profile.xp, remote.profile.xp),
      level: Math.max(local.profile.level, remote.profile.level),
      handsPlayed,
      handsWon,
      biggestPot: Math.max(local.profile.biggestPot, remote.profile.biggestPot),
      bestHandCategory: bestHand.bestHandCategory,
      bestHandCards: bestHand.bestHandCards,
      tournamentsWon,
      currentWinStreak: winningPayload.profile.currentWinStreak,
      bestWinStreak: Math.max(local.profile.bestWinStreak, remote.profile.bestWinStreak),
      membershipActive,
      membershipExpiresAt: mergedExpiresAt,
    },
    progression: {
      seasonId: winningPayload.progression.seasonId,
      seasonXp: Math.max(local.progression.seasonXp, remote.progression.seasonXp),
      currentTier: Math.max(local.progression.currentTier, remote.progression.currentTier),
      claimedSeasonTiers,
      unlockedCosmeticIds,
      unlockedAchievementCodes,
      claimedAchievementCodes,
    },
    economyMarkers: {
      lastFreeRefillAt: maxNullableNumber(
        local.economyMarkers.lastFreeRefillAt,
        remote.economyMarkers.lastFreeRefillAt,
      ),
      lastDailyBonusAt: maxNullableNumber(
        local.economyMarkers.lastDailyBonusAt,
        remote.economyMarkers.lastDailyBonusAt,
      ),
      dailyBonusStreak: Math.max(
        local.economyMarkers.dailyBonusStreak,
        remote.economyMarkers.dailyBonusStreak,
      ),
      lastWheelSpinAt: maxNullableNumber(
        local.economyMarkers.lastWheelSpinAt,
        remote.economyMarkers.lastWheelSpinAt,
      ),
    },
  };

  return {
    merged: signCloudPayload(unsignedMerged),
    winner,
    cloudMergeAdjustment,
    pendingBalanceConflict,
    addedCosmeticIds,
    addedAchievementCodes,
  };
}
