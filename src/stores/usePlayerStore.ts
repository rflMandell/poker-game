import { create } from 'zustand';
import {
  BACK_CATALOG,
  CHIP_CATALOG,
  FACE_CATALOG,
  THEME_CATALOG,
  isCosmeticItemUnlocked,
  isThemeUnlocked as isCatalogThemeUnlocked,
} from '@economy/cosmeticsCatalog';
import { ACHIEVEMENT_CATALOG } from '@economy/missionsCatalog';
import {
  getClaimableSeasonTiers,
  getSeasonTierReward,
} from '@economy/seasonCatalog';
import {
  MEMBERSHIP_XP_MULTIPLIER,
  STARTING_BANKROLL,
  computeEmergencyBailout,
  computeHandXp,
  computeLevelProgress,
  computeTournamentXp,
  getDailyBonusStatus,
  getFreeReloadStatus,
  getRewardedAdStatus,
} from '@economy/walletRules';
import { getWheelStatus, pickWheelSegment } from '@economy/wheelRules';
import type {
  CosmeticCategory,
  CosmeticItem,
  DailyBonusStatus,
  EmergencyBailoutStatus,
  FreeReloadStatus,
  MembershipPlanId,
  RewardedAdStatus,
  RoomId,
  WheelSegment,
} from '@economy/types';
import type { HandCategoryLabel } from '@engine/types';
import { adsService, type RewardedAdUnavailableReason } from '@services/adsService';
import { audioService } from '@services/audioService';
import {
  cloudSyncManager,
  signCloudPayload,
  type BalanceConflictInfo,
  type CloudSavePayload,
  type SyncRunResult,
  type SyncStatus,
} from '@services/cloudSync';
import { CryptoRng, createCryptoUuid } from '@services/cryptoRng';
import { hapticsService } from '@services/hapticsService';
import { membershipService } from '@services/membershipService';
import { generateGuestUsername, sanitizeUsername } from '@services/usernameGenerator';
import {
  MMKV_KEYS,
  getDefaultStorageContainer,
  type AchievementRecord,
  type CosmeticInventoryRecord,
  type MissionRecord,
  type PlayerProfileRecord,
  type SeasonProgressRecord,
  type StorageContainer,
  type WalletTransactionRecord,
} from '@storage/index';
import type { ThemeId } from '@theme/themeTokens';
import { useSettingsStore } from './useSettingsStore';
import { useUiStore } from './useUiStore';

const RECENT_TX_LIMIT = 30;

export type TableBuyInTxType = 'cash_buy_in' | 'cash_top_up' | 'tournament_buy_in';

export interface ClaimFreeReloadResult {
  claimed: boolean;
  amount: number;
  status: FreeReloadStatus;
  reason?: 'cooldown';
}

export interface ClaimDailyBonusResult {
  claimed: boolean;
  amount: number;
  streakDay: number;
  status: DailyBonusStatus;
  reason?: 'already_claimed';
}

export interface ClaimRewardedAdResult {
  claimed: boolean;
  amount: number;
  status: RewardedAdStatus;
  reason?: 'daily_limit' | 'dismissed' | 'unavailable';
  unavailableReason?: RewardedAdUnavailableReason;
}

export interface ClaimEmergencyBailoutResult {
  claimed: boolean;
  amount: number;
  bailout: EmergencyBailoutStatus;
}

export interface ClaimSeasonTierResult {
  claimed: boolean;
  tier: number;
  chips: number;
  unlockedCosmetics: string[];
}

export interface ClaimMissionResult {
  claimed: boolean;
  missionId: string;
  chips: number;
  xpEarned: number;
  leveledUp: boolean;
}

export interface ClaimAchievementResult {
  claimed: boolean;
  achievementCode: string;
  chips: number;
  xpEarned: number;
  unlockedCosmeticId: string | null;
}

export interface SpinWheelResult {
  spun: boolean;
  segment: WheelSegment | null;
  segmentIndex: number;
  chips: number;
  unlockedCosmeticId: string | null;
  reason?: 'cooldown' | 'daily_limit' | 'dismissed' | 'unavailable';
  unavailableReason?: RewardedAdUnavailableReason;
}

export interface MembershipActionResult {
  success: boolean;
  active: boolean;
  planId: MembershipPlanId | null;
  expiresAt: number | null;
  error?: string;
}

export interface RecordCompletedHandInput {
  won: boolean;
  sawFlop: boolean;
  potWonAmount: number;
  bigBlind: number;
  bestHandCategory: HandCategoryLabel | null;
  roomMultiplier: number;
  isTournament: boolean;
  tournamentPlacement?: number;
  roomId?: RoomId;
  maxSeats?: number;
  wentToShowdown?: boolean;
  wonAllIn?: boolean;
  wonWithoutShowdown?: boolean;
}

export interface RecordCompletedHandResult {
  xpEarned: number;
  leveledUp: boolean;
  newLevel: number;
  newlyUnlockedThemes: ThemeId[];
}

export interface PlayerStoreState {
  bootstrapped: boolean;
  profile: PlayerProfileRecord | null;
  unlockedCosmetics: CosmeticInventoryRecord[];
  recentTransactions: WalletTransactionRecord[];
  seasonProgress: SeasonProgressRecord | null;
  missions: MissionRecord[];
  achievements: AchievementRecord[];
  lastFreeRefillAt: number | null;
  lastDailyBonusAt: number | null;
  dailyBonusStreak: number;
  rewardedAdsCount: number;
  rewardedAdsDateKey: string | null;
  lastWheelSpinAt: number | null;
  wheelBonusSpinsUsed: number;
  wheelBonusSpinDateKey: string | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  pendingSyncConflict: BalanceConflictInfo | null;

  bootstrap: (storage?: StorageContainer) => PlayerProfileRecord;
  setUsername: (rawName: string) => string;
  claimFreeReload: (now?: number) => ClaimFreeReloadResult;
  claimDailyBonus: (now?: number) => ClaimDailyBonusResult;
  claimRewardedAd: (now?: number) => Promise<ClaimRewardedAdResult>;
  claimEmergencyBailout: (
    activeTableChips: number,
    adAvailable: boolean,
    now?: number,
  ) => ClaimEmergencyBailoutResult;
  claimSeasonTier: (tier: number, now?: number) => ClaimSeasonTierResult;
  claimMission: (missionId: string, now?: number) => ClaimMissionResult;
  claimAchievement: (achievementCode: string, now?: number) => ClaimAchievementResult;
  spinDailyWheel: (useBonusSpin: boolean, now?: number) => Promise<SpinWheelResult>;
  activateMembership: (planId: MembershipPlanId, now?: number) => Promise<MembershipActionResult>;
  restoreMembership: (now?: number) => Promise<MembershipActionResult>;
  isCosmeticUnlocked: (category: CosmeticCategory, cosmeticId: string) => boolean;
  equipCosmetic: (category: CosmeticCategory, cosmeticId: string) => boolean;
  recordTournamentCompleted: (
    roomId: RoomId,
    tableSize: number,
    placement: number,
    now?: number,
  ) => void;
  linkCloudSync: () => Promise<SyncRunResult>;
  runCloudSync: () => Promise<SyncRunResult>;
  resolveSyncConflictChoice: (choice: 'local' | 'remote') => Promise<SyncRunResult>;
  unlinkCloudSync: () => void;
  debitTableBuyIn: (
    txType: TableBuyInTxType,
    amount: number,
    referenceId: string,
    metadata?: Record<string, unknown>,
  ) => { profile: PlayerProfileRecord; transaction: WalletTransactionRecord };
  creditTableCashOut: (
    amount: number,
    referenceId: string,
    metadata?: Record<string, unknown>,
  ) => { profile: PlayerProfileRecord; transaction: WalletTransactionRecord | null };
  creditTournamentPayout: (
    amount: number,
    referenceId: string,
    metadata?: Record<string, unknown>,
  ) => { profile: PlayerProfileRecord; transaction: WalletTransactionRecord | null };
  recordCompletedHand: (input: RecordCompletedHandInput) => RecordCompletedHandResult;
  isThemeUnlocked: (themeId: ThemeId) => boolean;
  hasClaimableReward: (now?: number) => boolean;
  hasClaimableWheelSpin: (now?: number) => boolean;
  getUnclaimedProgressionCount: () => number;
  refreshRecentTransactions: () => WalletTransactionRecord[];
}

const INITIAL_PLAYER_STATE = {
  bootstrapped: false,
  profile: null as PlayerProfileRecord | null,
  unlockedCosmetics: [] as CosmeticInventoryRecord[],
  recentTransactions: [] as WalletTransactionRecord[],
  seasonProgress: null as SeasonProgressRecord | null,
  missions: [] as MissionRecord[],
  achievements: [] as AchievementRecord[],
  lastFreeRefillAt: null as number | null,
  lastDailyBonusAt: null as number | null,
  dailyBonusStreak: 0,
  rewardedAdsCount: 0,
  rewardedAdsDateKey: null as string | null,
  lastWheelSpinAt: null as number | null,
  wheelBonusSpinsUsed: 0,
  wheelBonusSpinDateKey: null as string | null,
  syncStatus: 'unlinked' as SyncStatus,
  syncError: null as string | null,
  pendingSyncConflict: null as BalanceConflictInfo | null,
};

const ALL_COSMETIC_CATALOGS: Readonly<Record<CosmeticCategory, readonly CosmeticItem[]>> = {
  theme: THEME_CATALOG,
  face: FACE_CATALOG,
  back: BACK_CATALOG,
  chip: CHIP_CATALOG,
};

const DEFAULT_COSMETIC_SEEDS: ReadonlyArray<{
  cosmeticId: string;
  category: CosmeticCategory;
  displayNameEn: string;
}> = [
  { cosmeticId: 'abyss', category: 'theme', displayNameEn: 'Abyss' },
  { cosmeticId: 'classic_minimal', category: 'face', displayNameEn: 'Classic Minimal' },
  { cosmeticId: 'diagonal_stripes', category: 'back', displayNameEn: 'Diagonal Stripes' },
  { cosmeticId: 'minimal_flat', category: 'chip', displayNameEn: 'Minimal Flat' },
];

let activeStorage: StorageContainer | null = null;
let lastMergedCloudPayload: CloudSavePayload | null = null;

function resolveStorage(): StorageContainer {
  if (activeStorage) {
    return activeStorage;
  }
  return getDefaultStorageContainer();
}

function getOrCreateSyncDeviceId(storage: StorageContainer): string {
  const existing = storage.kv.getString(MMKV_KEYS.syncDeviceId);
  if (existing) {
    return existing;
  }
  const generated = createCryptoUuid();
  storage.kv.setString(MMKV_KEYS.syncDeviceId, generated);
  return generated;
}

function ensureDefaultCosmetics(storage: StorageContainer): void {
  const existing = storage.profileRepo.listUnlockedCosmetics();
  const keys = new Set(existing.map((c) => `${c.category}:${c.cosmeticId}`));

  for (const seed of DEFAULT_COSMETIC_SEEDS) {
    if (!keys.has(`${seed.category}:${seed.cosmeticId}`)) {
      storage.profileRepo.unlockCosmetic({
        cosmeticId: seed.cosmeticId,
        category: seed.category,
        displayNameEn: seed.displayNameEn,
        unlockSource: 'default',
        isEquipped: true,
      });
    }
  }
}

function unlockEligibleCosmetics(
  storage: StorageContainer,
  level: number,
  membershipActive: boolean,
  existingUnlocked: readonly CosmeticInventoryRecord[],
): { unlocked: CosmeticInventoryRecord[]; newlyUnlockedThemes: ThemeId[] } {
  const existingKeys = new Set(existingUnlocked.map((c) => `${c.category}:${c.cosmeticId}`));
  const newlyUnlockedThemes: ThemeId[] = [];

  for (const [category, items] of Object.entries(ALL_COSMETIC_CATALOGS) as Array<
    [CosmeticCategory, readonly CosmeticItem[]]
  >) {
    for (const item of items) {
      const key = `${category}:${item.id}`;
      if (existingKeys.has(key)) {
        continue;
      }
      const eligible =
        item.unlockSource === 'default' ||
        (item.unlockSource === 'level' &&
          item.unlockLevel !== undefined &&
          level >= item.unlockLevel) ||
        (item.unlockSource === 'membership' && membershipActive);

      if (eligible) {
        storage.profileRepo.unlockCosmetic({
          cosmeticId: item.id,
          category,
          displayNameEn: item.nameEn,
          unlockSource: item.unlockSource,
          isEquipped: item.id === 'abyss' && category === 'theme',
        });
        existingKeys.add(key);
        if (category === 'theme') {
          newlyUnlockedThemes.push(item.id as ThemeId);
        }
      }
    }
  }

  return {
    unlocked: storage.profileRepo.listUnlockedCosmetics(),
    newlyUnlockedThemes,
  };
}

function ensureProfile(
  storage: StorageContainer,
  current: PlayerProfileRecord | null,
): PlayerProfileRecord {
  if (current) {
    return current;
  }
  return storage.profileRepo.getOrCreateGuestProfile(generateGuestUsername(), STARTING_BANKROLL);
}

function buildLocalCloudPayload(
  storage: StorageContainer,
  state: PlayerStoreState,
): CloudSavePayload {
  const profile = ensureProfile(storage, state.profile);
  const season = state.seasonProgress ?? storage.seasonRepo.getOrCreateCurrentSeason();
  const achievements =
    state.achievements.length > 0
      ? state.achievements
      : storage.achievementsRepo.ensureSeededAchievements();
  const unlockedCosmetics = storage.profileRepo.listUnlockedCosmetics();
  const deviceId = getOrCreateSyncDeviceId(storage);

  return signCloudPayload({
    schemaVersion: 1,
    playerId: profile.id,
    username: profile.username,
    cloudProvider: profile.cloudProvider ?? 'apple_icloud',
    sourceDeviceId: deviceId,
    syncCounter: profile.syncCounter,
    updatedAt: profile.updatedAt,
    profile: {
      chipBalance: profile.chipBalance,
      xp: profile.xp,
      level: profile.level,
      handsPlayed: profile.handsPlayed,
      handsWon: profile.handsWon,
      biggestPot: profile.biggestPot,
      bestHandCategory: profile.bestHandCategory,
      bestHandCards: profile.bestHandCards,
      tournamentsWon: profile.tournamentsWon,
      currentWinStreak: profile.currentWinStreak,
      bestWinStreak: profile.bestWinStreak,
      membershipActive: profile.membershipActive,
      membershipExpiresAt: profile.membershipExpiresAt,
    },
    progression: {
      seasonId: season.seasonId,
      seasonXp: season.seasonXp,
      currentTier: season.currentTier,
      claimedSeasonTiers: season.claimedFreeTiers,
      unlockedCosmeticIds: unlockedCosmetics.map((c) => `${c.category}:${c.cosmeticId}`),
      unlockedAchievementCodes: achievements
        .filter((a) => a.unlockedAt !== null)
        .map((a) => a.achievementCode),
      claimedAchievementCodes: achievements
        .filter((a) => a.claimedAt !== null)
        .map((a) => a.achievementCode),
    },
    economyMarkers: {
      lastFreeRefillAt: state.lastFreeRefillAt,
      lastDailyBonusAt: state.lastDailyBonusAt,
      dailyBonusStreak: state.dailyBonusStreak,
      lastWheelSpinAt: state.lastWheelSpinAt,
    },
  });
}

function applyMergedCloudPayloadToLocal(
  storage: StorageContainer,
  payload: CloudSavePayload,
  adjustmentChips: number,
): {
  profile: PlayerProfileRecord;
  unlockedCosmetics: CosmeticInventoryRecord[];
  seasonProgress: SeasonProgressRecord;
  achievements: AchievementRecord[];
  recentTransactions: WalletTransactionRecord[];
} {
  const now = Date.now();
  const current = storage.profileRepo.getOrCreateGuestProfile(
    payload.username,
    STARTING_BANKROLL,
  );

  const delta = payload.profile.chipBalance - current.chipBalance;
  if (delta !== 0) {
    storage.ledgerRepo.applyWalletTransaction({
      txType: 'cloud_merge_adjustment',
      amount: delta,
      referenceId: `sync_${payload.syncCounter}`,
      metadata: {
        sourceDeviceId: payload.sourceDeviceId,
        exclusiveRewardAdjustment: adjustmentChips,
      },
      createdAt: now,
    });
  }

  storage.profileRepo.updateUsername(payload.username);
  if (payload.profile.xp > current.xp || payload.profile.level > current.level) {
    const xpDiff = Math.max(0, payload.profile.xp - current.xp);
    storage.profileRepo.addXpAndUpdateLevel(xpDiff, Math.max(current.level, payload.profile.level));
  }
  storage.profileRepo.updateMembership(
    payload.profile.membershipActive,
    payload.profile.membershipExpiresAt,
    now,
  );

  const profileAfterStats = storage.profileRepo.getOrCreateGuestProfile(
    payload.username,
    STARTING_BANKROLL,
  );
  const handsDelta = Math.max(0, payload.profile.handsPlayed - profileAfterStats.handsPlayed);
  const winsDelta = Math.max(0, payload.profile.handsWon - profileAfterStats.handsWon);
  const toursDelta = Math.max(0, payload.profile.tournamentsWon - profileAfterStats.tournamentsWon);
  if (handsDelta > 0 || winsDelta > 0 || toursDelta > 0 || payload.profile.biggestPot > profileAfterStats.biggestPot) {
    storage.profileRepo.recordHandStats({
      handsPlayed: handsDelta,
      handsWon: winsDelta,
      potWon: payload.profile.biggestPot,
      bestHandCategory: payload.profile.bestHandCategory,
      bestHandCards: payload.profile.bestHandCards,
      tournamentsWon: toursDelta,
    });
  }

  const updatedProfile = storage.profileRepo.updateCloudSyncState(
    {
      cloudProvider: payload.cloudProvider,
      syncCounter: payload.syncCounter,
      lastSyncedAt: now,
    },
    now,
  );

  // Merge cosmetics (union)
  for (const compositeId of payload.progression.unlockedCosmeticIds) {
    const [rawCategory, rawCosmeticId] = compositeId.includes(':')
      ? (compositeId.split(':') as [CosmeticCategory, string])
      : (['theme', compositeId] as [CosmeticCategory, string]);
    const catalog = ALL_COSMETIC_CATALOGS[rawCategory];
    const entry = catalog?.find((c) => c.id === rawCosmeticId);
    if (entry) {
      storage.profileRepo.unlockCosmetic({
        cosmeticId: entry.id,
        category: rawCategory,
        displayNameEn: entry.nameEn,
        unlockSource: entry.unlockSource,
      });
    }
  }

  // Merge season progress
  const currentSeason = storage.seasonRepo.getOrCreateCurrentSeason(now);
  const mergedSeason: SeasonProgressRecord =
    payload.progression.seasonId === currentSeason.seasonId
      ? storage.seasonRepo.upsertSeasonProgress({
          ...currentSeason,
          seasonXp: Math.max(currentSeason.seasonXp, payload.progression.seasonXp),
          currentTier: Math.max(currentSeason.currentTier, payload.progression.currentTier),
          claimedFreeTiers: Array.from(
            new Set([...currentSeason.claimedFreeTiers, ...payload.progression.claimedSeasonTiers]),
          ).sort((a, b) => a - b),
          updatedAt: now,
        })
      : currentSeason;

  // Merge achievements (union)
  const seededAchievements = storage.achievementsRepo.ensureSeededAchievements(now);
  for (const achievement of seededAchievements) {
    const isUnlocked = payload.progression.unlockedAchievementCodes.includes(
      achievement.achievementCode,
    );
    const isClaimed = payload.progression.claimedAchievementCodes.includes(
      achievement.achievementCode,
    );
    if ((isUnlocked && achievement.unlockedAt === null) || (isClaimed && achievement.claimedAt === null)) {
      storage.achievementsRepo.updateProgress(
        achievement.achievementCode,
        achievement.targetValue,
        now,
      );
      if (isClaimed && achievement.claimedAt === null) {
        storage.achievementsRepo.claimAchievement(achievement.achievementCode, now);
      }
    }
  }

  // Merge economy markers (max)
  if (payload.economyMarkers.lastFreeRefillAt !== null) {
    const prev = storage.kv.getNumber(MMKV_KEYS.lastFreeRefillAt) ?? 0;
    storage.kv.setNumber(
      MMKV_KEYS.lastFreeRefillAt,
      Math.max(prev, payload.economyMarkers.lastFreeRefillAt),
    );
  }
  if (payload.economyMarkers.lastDailyBonusAt !== null) {
    const prev = storage.kv.getNumber(MMKV_KEYS.lastDailyBonusAt) ?? 0;
    storage.kv.setNumber(
      MMKV_KEYS.lastDailyBonusAt,
      Math.max(prev, payload.economyMarkers.lastDailyBonusAt),
    );
  }
  if (payload.economyMarkers.dailyBonusStreak > 0) {
    const prev = storage.kv.getNumber(MMKV_KEYS.dailyBonusStreak) ?? 0;
    storage.kv.setNumber(
      MMKV_KEYS.dailyBonusStreak,
      Math.max(prev, payload.economyMarkers.dailyBonusStreak),
    );
  }
  if (payload.economyMarkers.lastWheelSpinAt !== null) {
    const prev = storage.kv.getNumber(MMKV_KEYS.lastWheelSpinAt) ?? 0;
    storage.kv.setNumber(
      MMKV_KEYS.lastWheelSpinAt,
      Math.max(prev, payload.economyMarkers.lastWheelSpinAt),
    );
  }
  storage.kv.setNumber(MMKV_KEYS.lastSyncedAt, now);

  return {
    profile: updatedProfile,
    unlockedCosmetics: storage.profileRepo.listUnlockedCosmetics(),
    seasonProgress: mergedSeason,
    achievements: storage.achievementsRepo.listAchievements(),
    recentTransactions: storage.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT),
  };
}

function findCosmeticItem(
  category: CosmeticCategory,
  cosmeticId: string,
): CosmeticItem | undefined {
  return ALL_COSMETIC_CATALOGS[category].find((item) => item.id === cosmeticId);
}

export const usePlayerStore = create<PlayerStoreState>((set, get) => ({
  ...INITIAL_PLAYER_STATE,

  bootstrap: (storage) => {
    if (storage) {
      activeStorage = storage;
    }
    const container = resolveStorage();
    const now = Date.now();
    const profile = container.profileRepo.getOrCreateGuestProfile(
      generateGuestUsername(),
      STARTING_BANKROLL,
    );

    ensureDefaultCosmetics(container);
    const { unlocked } = unlockEligibleCosmetics(
      container,
      profile.level,
      profile.membershipActive,
      container.profileRepo.listUnlockedCosmetics(),
    );

    const seasonProgress = container.seasonRepo.getOrCreateCurrentSeason(now);
    const missions = container.missionsRepo.ensureActiveMissions(now);
    const achievements = container.achievementsRepo.ensureSeededAchievements(now);

    const lastFreeRefillAt = container.kv.getNumber(MMKV_KEYS.lastFreeRefillAt) ?? null;
    const lastDailyBonusAt = container.kv.getNumber(MMKV_KEYS.lastDailyBonusAt) ?? null;
    const dailyBonusStreak = container.kv.getNumber(MMKV_KEYS.dailyBonusStreak) ?? 0;
    const rewardedAdsCount = container.kv.getNumber(MMKV_KEYS.rewardedAdsCount) ?? 0;
    const rewardedAdsDateKey = container.kv.getString(MMKV_KEYS.rewardedAdsDateKey) ?? null;
    const lastWheelSpinAt = container.kv.getNumber(MMKV_KEYS.lastWheelSpinAt) ?? null;
    const wheelBonusSpinsUsed = container.kv.getNumber(MMKV_KEYS.wheelBonusSpinsUsed) ?? 0;
    const wheelBonusSpinDateKey = container.kv.getString(MMKV_KEYS.wheelBonusSpinDateKey) ?? null;
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);
    const syncStatus: SyncStatus = profile.cloudProvider ? 'idle' : 'unlinked';

    set({
      bootstrapped: true,
      profile,
      unlockedCosmetics: unlocked,
      recentTransactions,
      seasonProgress,
      missions,
      achievements,
      lastFreeRefillAt,
      lastDailyBonusAt,
      dailyBonusStreak,
      rewardedAdsCount,
      rewardedAdsDateKey,
      lastWheelSpinAt,
      wheelBonusSpinsUsed,
      wheelBonusSpinDateKey,
      syncStatus,
      syncError: null,
      pendingSyncConflict: null,
    });

    return profile;
  },

  setUsername: (rawName) => {
    const container = resolveStorage();
    ensureProfile(container, get().profile);
    const sanitized = sanitizeUsername(rawName);
    const updated = container.profileRepo.updateUsername(sanitized);
    set({ profile: updated });
    return sanitized;
  },

  claimFreeReload: (now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    ensureProfile(container, state.profile);

    const status = getFreeReloadStatus(state.lastFreeRefillAt, now);
    if (!status.canClaim) {
      return { claimed: false, amount: 0, status, reason: 'cooldown' };
    }

    const { profile } = container.ledgerRepo.applyWalletTransaction({
      txType: 'free_refill',
      amount: status.amount,
      referenceId: 'free_reload',
      metadata: { cooldownAppliedAt: now },
      createdAt: now,
    });

    container.kv.setNumber(MMKV_KEYS.lastFreeRefillAt, now);
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile,
      lastFreeRefillAt: now,
      recentTransactions,
    });

    return {
      claimed: true,
      amount: status.amount,
      status: getFreeReloadStatus(now, now),
    };
  },

  claimDailyBonus: (now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    ensureProfile(container, state.profile);

    const status = getDailyBonusStatus(state.lastDailyBonusAt, state.dailyBonusStreak, now);
    if (!status.canClaim) {
      return {
        claimed: false,
        amount: 0,
        streakDay: state.dailyBonusStreak,
        status,
        reason: 'already_claimed',
      };
    }

    const { profile } = container.ledgerRepo.applyWalletTransaction({
      txType: 'daily_bonus',
      amount: status.rewardAmount,
      referenceId: `daily_day_${status.displayDay}`,
      metadata: {
        streakDay: status.nextStreakDay,
        displayDay: status.displayDay,
        streakReset: status.streakReset,
      },
      createdAt: now,
    });

    container.kv.setNumber(MMKV_KEYS.lastDailyBonusAt, now);
    container.kv.setNumber(MMKV_KEYS.dailyBonusStreak, status.nextStreakDay);

    container.achievementsRepo.applyAchievementEvent(
      { type: 'daily_bonus_claimed', streakDay: status.nextStreakDay },
      now,
    );
    const achievements = container.achievementsRepo.listAchievements();
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile,
      lastDailyBonusAt: now,
      dailyBonusStreak: status.nextStreakDay,
      achievements,
      recentTransactions,
    });

    return {
      claimed: true,
      amount: status.rewardAmount,
      streakDay: status.nextStreakDay,
      status: getDailyBonusStatus(now, status.nextStreakDay, now),
    };
  },

  claimRewardedAd: async (now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    const currentProfile = ensureProfile(container, state.profile);

    const status = getRewardedAdStatus(
      state.rewardedAdsCount,
      state.rewardedAdsDateKey,
      currentProfile.level,
      now,
    );
    if (!status.canClaim) {
      return { claimed: false, amount: 0, status, reason: 'daily_limit' };
    }

    let providerName = 'membership_ad_free';
    if (!currentProfile.membershipActive) {
      const adResult = await adsService.showRewardedAd();
      if (adResult.status === 'unavailable') {
        return {
          claimed: false,
          amount: 0,
          status,
          reason: 'unavailable',
          unavailableReason: adResult.reason,
        };
      }
      if (adResult.status === 'dismissed') {
        return {
          claimed: false,
          amount: 0,
          status,
          reason: 'dismissed',
        };
      }
      providerName = adResult.provider;
    }

    const nextClaimsUsed = status.claimsUsed + 1;
    const { profile } = container.ledgerRepo.applyWalletTransaction({
      txType: 'rewarded_ad_bonus',
      amount: status.rewardAmount,
      referenceId: `ad_${status.dateKey}_${nextClaimsUsed}`,
      metadata: {
        provider: providerName,
        dateKey: status.dateKey,
        claimNumber: nextClaimsUsed,
      },
      createdAt: now,
    });

    container.kv.setNumber(MMKV_KEYS.rewardedAdsCount, nextClaimsUsed);
    container.kv.setString(MMKV_KEYS.rewardedAdsDateKey, status.dateKey);
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile,
      rewardedAdsCount: nextClaimsUsed,
      rewardedAdsDateKey: status.dateKey,
      recentTransactions,
    });

    return {
      claimed: true,
      amount: status.rewardAmount,
      status: getRewardedAdStatus(nextClaimsUsed, status.dateKey, profile.level, now),
    };
  },

  claimEmergencyBailout: (activeTableChips, adAvailable, now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    const currentProfile = ensureProfile(container, state.profile);
    const freeReloadStatus = getFreeReloadStatus(state.lastFreeRefillAt, now);

    const bailout = computeEmergencyBailout(
      currentProfile.chipBalance,
      activeTableChips,
      freeReloadStatus.canClaim,
      adAvailable,
    );

    if (!bailout.eligible || bailout.topUpAmount <= 0) {
      return { claimed: false, amount: 0, bailout };
    }

    const { profile } = container.ledgerRepo.applyWalletTransaction({
      txType: 'emergency_bailout',
      amount: bailout.topUpAmount,
      referenceId: 'emergency_bailout',
      metadata: {
        previousBalance: currentProfile.chipBalance,
        targetBalance: bailout.targetBalance,
      },
      createdAt: now,
    });

    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile,
      recentTransactions,
    });

    return {
      claimed: true,
      amount: bailout.topUpAmount,
      bailout,
    };
  },

  claimSeasonTier: (tier, now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    const currentProfile = ensureProfile(container, state.profile);
    const season = container.seasonRepo.getOrCreateCurrentSeason(now);

    if (currentProfile.level < tier || season.claimedFreeTiers.includes(tier)) {
      return { claimed: false, tier, chips: 0, unlockedCosmetics: [] };
    }

    const reward = getSeasonTierReward(tier);
    if (!reward) {
      return { claimed: false, tier, chips: 0, unlockedCosmetics: [] };
    }

    let nextProfile = currentProfile;
    if (reward.chips > 0) {
      const tx = container.ledgerRepo.applyWalletTransaction({
        txType: 'season_claim',
        amount: reward.chips,
        referenceId: `${season.seasonId}_tier_${tier}`,
        metadata: { seasonId: season.seasonId, tier },
        createdAt: now,
      });
      nextProfile = tx.profile;
    }

    const unlockedCosmeticIds: string[] = [];
    for (const cosmetic of reward.cosmetics) {
      container.profileRepo.unlockCosmetic({
        cosmeticId: cosmetic.cosmeticId,
        category: cosmetic.category,
        displayNameEn: cosmetic.displayNameEn,
        unlockSource: 'season',
      });
      unlockedCosmeticIds.push(cosmetic.cosmeticId);
    }

    const updatedSeason = container.seasonRepo.claimTier(season.seasonId, tier, false, now);
    const unlockedCosmetics = container.profileRepo.listUnlockedCosmetics();
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile: nextProfile,
      seasonProgress: updatedSeason,
      unlockedCosmetics,
      recentTransactions,
    });

    return {
      claimed: true,
      tier,
      chips: reward.chips,
      unlockedCosmetics: unlockedCosmeticIds,
    };
  },

  claimMission: (missionId, now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    const currentProfile = ensureProfile(container, state.profile);
    const target = state.missions.find((m) => m.missionId === missionId);

    if (!target || target.status !== 'completed') {
      return { claimed: false, missionId, chips: 0, xpEarned: 0, leveledUp: false };
    }

    const claimed = container.missionsRepo.claimMission(missionId, now);
    const { profile: profileAfterChips } = container.ledgerRepo.applyWalletTransaction({
      txType: 'mission_claim',
      amount: claimed.rewardChips,
      referenceId: claimed.missionId,
      metadata: { templateCode: claimed.templateCode, cadence: claimed.cadence },
      createdAt: now,
    });

    const xpEarned = Math.round(
      claimed.rewardSeasonXp * (currentProfile.membershipActive ? MEMBERSHIP_XP_MULTIPLIER : 1),
    );
    const previousLevel = profileAfterChips.level;
    const progress = computeLevelProgress(profileAfterChips.xp + xpEarned);
    const updatedProfile = container.profileRepo.addXpAndUpdateLevel(xpEarned, progress.level);
    const updatedSeason = container.seasonRepo.addSeasonXp(xpEarned, updatedProfile.level, now);
    const { unlocked } = unlockEligibleCosmetics(
      container,
      updatedProfile.level,
      updatedProfile.membershipActive,
      state.unlockedCosmetics,
    );
    const missions = container.missionsRepo.listActiveMissions(now);
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile: updatedProfile,
      seasonProgress: updatedSeason,
      missions,
      unlockedCosmetics: unlocked,
      recentTransactions,
    });

    return {
      claimed: true,
      missionId,
      chips: claimed.rewardChips,
      xpEarned,
      leveledUp: updatedProfile.level > previousLevel,
    };
  },

  claimAchievement: (achievementCode, now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    const currentProfile = ensureProfile(container, state.profile);
    const target = state.achievements.find((a) => a.achievementCode === achievementCode);

    if (!target || target.unlockedAt === null || target.claimedAt !== null) {
      return {
        claimed: false,
        achievementCode,
        chips: 0,
        xpEarned: 0,
        unlockedCosmeticId: null,
      };
    }

    const claimed = container.achievementsRepo.claimAchievement(achievementCode, now);
    const template = ACHIEVEMENT_CATALOG.find((a) => a.achievementCode === achievementCode);
    const { profile: profileAfterChips } = container.ledgerRepo.applyWalletTransaction({
      txType: 'achievement_claim',
      amount: claimed.rewardChips,
      referenceId: claimed.achievementCode,
      metadata: { title: claimed.titleEn },
      createdAt: now,
    });

    const baseXp = template?.rewardSeasonXp ?? 0;
    const xpEarned = Math.round(
      baseXp * (currentProfile.membershipActive ? MEMBERSHIP_XP_MULTIPLIER : 1),
    );
    const progress = computeLevelProgress(profileAfterChips.xp + xpEarned);
    const updatedProfile = container.profileRepo.addXpAndUpdateLevel(xpEarned, progress.level);
    const updatedSeason = container.seasonRepo.addSeasonXp(xpEarned, updatedProfile.level, now);

    let unlockedCosmeticId: string | null = null;
    if (claimed.rewardCosmeticId && template?.rewardCosmeticCategory) {
      const cosmeticMeta = findCosmeticItem(
        template.rewardCosmeticCategory,
        claimed.rewardCosmeticId,
      );
      container.profileRepo.unlockCosmetic({
        cosmeticId: claimed.rewardCosmeticId,
        category: template.rewardCosmeticCategory,
        displayNameEn: cosmeticMeta?.nameEn ?? claimed.rewardCosmeticId,
        unlockSource: 'achievement',
      });
      unlockedCosmeticId = claimed.rewardCosmeticId;
    }

    const { unlocked } = unlockEligibleCosmetics(
      container,
      updatedProfile.level,
      updatedProfile.membershipActive,
      container.profileRepo.listUnlockedCosmetics(),
    );
    const achievements = container.achievementsRepo.listAchievements();
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile: updatedProfile,
      seasonProgress: updatedSeason,
      achievements,
      unlockedCosmetics: unlocked,
      recentTransactions,
    });

    return {
      claimed: true,
      achievementCode,
      chips: claimed.rewardChips,
      xpEarned,
      unlockedCosmeticId,
    };
  },

  spinDailyWheel: async (useBonusSpin, now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    const currentProfile = ensureProfile(container, state.profile);
    const status = getWheelStatus(
      state.lastWheelSpinAt,
      state.wheelBonusSpinsUsed,
      state.wheelBonusSpinDateKey,
      currentProfile.membershipActive,
      now,
    );

    if (!useBonusSpin && !status.canFreeSpin) {
      return {
        spun: false,
        segment: null,
        segmentIndex: -1,
        chips: 0,
        unlockedCosmeticId: null,
        reason: 'cooldown',
      };
    }

    if (useBonusSpin) {
      if (!status.canBonusSpin) {
        return {
          spun: false,
          segment: null,
          segmentIndex: -1,
          chips: 0,
          unlockedCosmeticId: null,
          reason: 'daily_limit',
        };
      }
      if (status.bonusSpinRequiresAd) {
        const adResult = await adsService.showRewardedAd();
        if (adResult.status === 'unavailable') {
          return {
            spun: false,
            segment: null,
            segmentIndex: -1,
            chips: 0,
            unlockedCosmeticId: null,
            reason: 'unavailable',
            unavailableReason: adResult.reason,
          };
        }
        if (adResult.status === 'dismissed') {
          return {
            spun: false,
            segment: null,
            segmentIndex: -1,
            chips: 0,
            unlockedCosmeticId: null,
            reason: 'dismissed',
          };
        }
      }
    }

    const rng = new CryptoRng();
    const { segment, segmentIndex } = pickWheelSegment(rng.nextUint32() / 0x1_0000_0000);

    const { profile } = container.ledgerRepo.applyWalletTransaction({
      txType: 'wheel_spin',
      amount: segment.chips,
      referenceId: `${useBonusSpin ? 'bonus' : 'free'}_${status.dateKey}_${segment.id}`,
      metadata: {
        useBonusSpin,
        segmentId: segment.id,
        weightPercent: segment.weightPercent,
      },
      createdAt: now,
    });

    let nextLastWheelSpinAt = state.lastWheelSpinAt;
    let nextBonusUsed = status.bonusSpinsUsed;
    const nextBonusDateKey = status.dateKey;

    if (!useBonusSpin) {
      nextLastWheelSpinAt = now;
      container.kv.setNumber(MMKV_KEYS.lastWheelSpinAt, now);
    } else {
      nextBonusUsed = status.bonusSpinsUsed + 1;
      container.kv.setNumber(MMKV_KEYS.wheelBonusSpinsUsed, nextBonusUsed);
      container.kv.setString(MMKV_KEYS.wheelBonusSpinDateKey, status.dateKey);
    }

    // Unlock exclusive Carbon Fiber back on first wheel spin if not already owned
    let unlockedCosmeticId: string | null = null;
    const alreadyHasCarbon = state.unlockedCosmetics.some(
      (c) => c.category === 'back' && c.cosmeticId === 'carbon_fiber',
    );
    if (!alreadyHasCarbon) {
      container.profileRepo.unlockCosmetic({
        cosmeticId: 'carbon_fiber',
        category: 'back',
        displayNameEn: 'Carbon Fiber',
        unlockSource: 'wheel',
      });
      unlockedCosmeticId = 'carbon_fiber';
    }

    const unlockedCosmetics = container.profileRepo.listUnlockedCosmetics();
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile,
      lastWheelSpinAt: nextLastWheelSpinAt,
      wheelBonusSpinsUsed: nextBonusUsed,
      wheelBonusSpinDateKey: nextBonusDateKey,
      unlockedCosmetics,
      recentTransactions,
    });

    return {
      spun: true,
      segment,
      segmentIndex,
      chips: segment.chips,
      unlockedCosmeticId,
    };
  },

  activateMembership: async (planId, now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    ensureProfile(container, state.profile);

    const result = await membershipService.purchase(planId, now);
    if (!result.ok || !result.entitlement.active) {
      return {
        success: false,
        active: false,
        planId: null,
        expiresAt: null,
        error: result.error,
      };
    }

    const updatedProfile = container.profileRepo.updateMembership(
      true,
      result.entitlement.expiresAt,
      now,
    );
    const { unlocked } = unlockEligibleCosmetics(
      container,
      updatedProfile.level,
      true,
      state.unlockedCosmetics,
    );

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile: updatedProfile,
      unlockedCosmetics: unlocked,
    });

    return {
      success: true,
      active: true,
      planId: result.entitlement.planId,
      expiresAt: result.entitlement.expiresAt,
    };
  },

  restoreMembership: async (now = Date.now()) => {
    const container = resolveStorage();
    const state = get();
    ensureProfile(container, state.profile);

    const restoreResult = await membershipService.restorePurchases(now);
    const entitlement = restoreResult.entitlement;
    const updatedProfile = container.profileRepo.updateMembership(
      entitlement.active,
      entitlement.expiresAt,
      now,
    );
    const { unlocked } = entitlement.active
      ? unlockEligibleCosmetics(container, updatedProfile.level, true, state.unlockedCosmetics)
      : { unlocked: state.unlockedCosmetics };

    set({
      profile: updatedProfile,
      unlockedCosmetics: unlocked,
    });

    return {
      success: restoreResult.ok,
      active: entitlement.active,
      planId: entitlement.planId,
      expiresAt: entitlement.expiresAt,
      error: restoreResult.error,
    };
  },

  isCosmeticUnlocked: (category, cosmeticId) => {
    const state = get();
    const item = findCosmeticItem(category, cosmeticId);
    if (!item) {
      return false;
    }
    const unlockedIds = new Set(
      state.unlockedCosmetics
        .filter((c) => c.category === category)
        .map((c) => c.cosmeticId),
    );
    return isCosmeticItemUnlocked(item, {
      level: state.profile?.level ?? 0,
      membershipActive: state.profile?.membershipActive ?? false,
      unlockedIds,
    });
  },

  equipCosmetic: (category, cosmeticId) => {
    const state = get();
    if (!state.isCosmeticUnlocked(category, cosmeticId)) {
      return false;
    }
    const container = resolveStorage();
    const item = findCosmeticItem(category, cosmeticId);
    if (item) {
      container.profileRepo.unlockCosmetic({
        cosmeticId: item.id,
        category,
        displayNameEn: item.nameEn,
        unlockSource: item.unlockSource,
      });
    }
    container.profileRepo.equipCosmetic(category, cosmeticId);

    const settings = useSettingsStore.getState();
    if (category === 'theme') settings.setActiveThemeId(cosmeticId as ThemeId);
    if (category === 'face') settings.setEquippedFaceId(cosmeticId);
    if (category === 'back') settings.setEquippedBackId(cosmeticId);
    if (category === 'chip') settings.setEquippedChipId(cosmeticId);

    hapticsService.checkTap();
    set({ unlockedCosmetics: container.profileRepo.listUnlockedCosmetics() });
    return true;
  },

  recordTournamentCompleted: (roomId, tableSize, placement, now = Date.now()) => {
    const container = resolveStorage();
    container.missionsRepo.applyMissionEvent(
      { type: 'tournament_completed', roomId, tableSize, placement },
      now,
    );
    container.achievementsRepo.applyAchievementEvent(
      { type: 'tournament_completed', roomId, placement },
      now,
    );
    set({
      missions: container.missionsRepo.listActiveMissions(now),
      achievements: container.achievementsRepo.listAchievements(),
    });
  },

  linkCloudSync: async () => {
    const container = resolveStorage();
    set({ syncStatus: 'syncing', syncError: null });

    const linkResult = await cloudSyncManager.linkAccount();
    if (!linkResult.ok || !linkResult.provider) {
      set({
        syncStatus: 'error',
        syncError: linkResult.error ?? 'Cloud sync is unavailable on this device.',
      });
      return {
        status: 'error',
        error: linkResult.error ?? 'Cloud sync is unavailable on this device.',
      };
    }

    container.profileRepo.updateCloudSyncState({
      cloudProvider: linkResult.provider,
      cloudPlayerId: linkResult.playerId ?? null,
    });
    useSettingsStore.getState().setCloudSyncEnabled(true);

    return get().runCloudSync();
  },

  runCloudSync: async () => {
    const container = resolveStorage();
    const state = get();
    set({ syncStatus: 'syncing', syncError: null });

    const localPayload = buildLocalCloudPayload(container, state);
    const result = await cloudSyncManager.syncNow(localPayload, { localDirty: true });

    if (result.status === 'conflict' && result.resolution?.pendingBalanceConflict && result.mergedPayload) {
      lastMergedCloudPayload = result.mergedPayload;
      set({
        syncStatus: 'conflict',
        pendingSyncConflict: result.resolution.pendingBalanceConflict,
      });
      useUiStore.getState().openModal('syncConflict');
      return result;
    }

    if (result.status === 'synced' && result.mergedPayload) {
      const applied = applyMergedCloudPayloadToLocal(
        container,
        result.mergedPayload,
        result.resolution?.cloudMergeAdjustment ?? 0,
      );
      set({
        ...applied,
        lastFreeRefillAt: container.kv.getNumber(MMKV_KEYS.lastFreeRefillAt) ?? null,
        lastDailyBonusAt: container.kv.getNumber(MMKV_KEYS.lastDailyBonusAt) ?? null,
        dailyBonusStreak: container.kv.getNumber(MMKV_KEYS.dailyBonusStreak) ?? 0,
        lastWheelSpinAt: container.kv.getNumber(MMKV_KEYS.lastWheelSpinAt) ?? null,
        syncStatus: 'synced',
        syncError: null,
        pendingSyncConflict: null,
      });
      return result;
    }

    set({
      syncStatus: result.status,
      syncError: result.error ?? null,
    });
    return result;
  },

  resolveSyncConflictChoice: async (choice) => {
    const container = resolveStorage();
    const state = get();
    if (!state.pendingSyncConflict || !lastMergedCloudPayload) {
      set({ pendingSyncConflict: null, syncStatus: 'idle' });
      useUiStore.getState().closeModal();
      return { status: 'idle' };
    }

    const syncResult = await cloudSyncManager.resolveBalanceConflict(
      choice,
      state.pendingSyncConflict,
      lastMergedCloudPayload,
    );
    const chosenPayload = syncResult.mergedPayload;
    if (!chosenPayload) {
      set({
        syncStatus: syncResult.status,
        syncError: syncResult.error ?? null,
      });
      return syncResult;
    }

    const applied = applyMergedCloudPayloadToLocal(container, chosenPayload, 0);
    lastMergedCloudPayload = null;

    set({
      ...applied,
      lastFreeRefillAt: container.kv.getNumber(MMKV_KEYS.lastFreeRefillAt) ?? null,
      lastDailyBonusAt: container.kv.getNumber(MMKV_KEYS.lastDailyBonusAt) ?? null,
      dailyBonusStreak: container.kv.getNumber(MMKV_KEYS.dailyBonusStreak) ?? 0,
      lastWheelSpinAt: container.kv.getNumber(MMKV_KEYS.lastWheelSpinAt) ?? null,
      syncStatus: syncResult.status,
      syncError: syncResult.error ?? null,
      pendingSyncConflict: null,
    });
    useUiStore.getState().closeModal();
    return syncResult;
  },

  unlinkCloudSync: () => {
    const container = resolveStorage();
    cloudSyncManager.unlinkAccount();
    useSettingsStore.getState().setCloudSyncEnabled(false);
    const updated = container.profileRepo.updateCloudSyncState({
      cloudProvider: null,
      cloudPlayerId: null,
    });
    lastMergedCloudPayload = null;
    set({
      profile: updated,
      syncStatus: 'unlinked',
      syncError: null,
      pendingSyncConflict: null,
    });
  },

  debitTableBuyIn: (txType, amount, referenceId, metadata) => {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new Error(`Buy-in amount must be a positive integer, received ${amount}`);
    }
    const container = resolveStorage();
    ensureProfile(container, get().profile);

    const result = container.ledgerRepo.applyWalletTransaction({
      txType,
      amount: -amount,
      referenceId,
      metadata: metadata ?? null,
    });
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    set({
      profile: result.profile,
      recentTransactions,
    });

    return result;
  },

  creditTableCashOut: (amount, referenceId, metadata) => {
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error(`Cash-out amount must be a non-negative integer, received ${amount}`);
    }
    const container = resolveStorage();
    const currentProfile = ensureProfile(container, get().profile);

    if (amount === 0) {
      return { profile: currentProfile, transaction: null };
    }

    const result = container.ledgerRepo.applyWalletTransaction({
      txType: 'cash_cash_out',
      amount,
      referenceId,
      metadata: metadata ?? null,
    });
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    set({
      profile: result.profile,
      recentTransactions,
    });

    return result;
  },

  creditTournamentPayout: (amount, referenceId, metadata) => {
    if (!Number.isInteger(amount) || amount < 0) {
      throw new Error(`Tournament payout must be a non-negative integer, received ${amount}`);
    }
    const container = resolveStorage();
    const currentProfile = ensureProfile(container, get().profile);

    if (amount === 0) {
      return { profile: currentProfile, transaction: null };
    }

    const result = container.ledgerRepo.applyWalletTransaction({
      txType: 'tournament_payout',
      amount,
      referenceId,
      metadata: metadata ?? null,
    });
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    set({
      profile: result.profile,
      recentTransactions,
    });

    return result;
  },

  recordCompletedHand: (input) => {
    const container = resolveStorage();
    const state = get();
    const now = Date.now();
    const currentProfile = ensureProfile(container, state.profile);

    const handXp = computeHandXp({
      sawFlop: input.sawFlop,
      wonHand: input.won,
      potWonAmount: input.potWonAmount,
      bigBlind: input.bigBlind,
      roomMultiplier: input.roomMultiplier,
      membershipActive: currentProfile.membershipActive,
    });

    const tournamentXp =
      input.isTournament && input.tournamentPlacement !== undefined
        ? computeTournamentXp({
            placement: input.tournamentPlacement,
            roomMultiplier: input.roomMultiplier,
            membershipActive: currentProfile.membershipActive,
          })
        : 0;

    const totalXpDelta = Math.max(0, handXp + tournamentXp);
    const wonTournament = input.isTournament && input.tournamentPlacement === 1;

    container.profileRepo.recordHandStats({
      handsPlayed: 1,
      handsWon: input.won ? 1 : 0,
      potWon: input.won ? input.potWonAmount : 0,
      bestHandCategory: input.bestHandCategory,
      tournamentsWon: wonTournament ? 1 : 0,
      wonHand: input.won,
    });

    const progress = computeLevelProgress(currentProfile.xp + totalXpDelta);
    const previousLevel = currentProfile.level;
    const updatedProfile = container.profileRepo.addXpAndUpdateLevel(totalXpDelta, progress.level);
    const seasonProgress = container.seasonRepo.addSeasonXp(totalXpDelta, updatedProfile.level, now);

    const roomId: RoomId = input.roomId ?? 'kitchen_table';
    container.missionsRepo.applyMissionEvent(
      {
        type: 'hand_completed',
        mode: input.isTournament ? 'tournament' : 'cash',
        roomId,
        tableSize: input.maxSeats ?? 6,
        sawFlop: input.sawFlop,
        wonHand: input.won,
        wentToShowdown: Boolean(input.wentToShowdown),
        potWonAmount: input.won ? input.potWonAmount : 0,
        bigBlind: input.bigBlind,
        bestHandCategory: input.bestHandCategory,
        wonByAggression: Boolean(input.wonWithoutShowdown),
        wasAllIn: Boolean(input.wonAllIn),
        survivedAllIn: Boolean(input.wonAllIn),
      },
      now,
    );
    container.achievementsRepo.applyAchievementEvent(
      {
        type: 'hand_completed',
        roomId,
        wonHand: input.won,
        wentToShowdown: Boolean(input.wentToShowdown),
        bestHandCategory: input.bestHandCategory,
      },
      now,
    );

    const { unlocked, newlyUnlockedThemes } = unlockEligibleCosmetics(
      container,
      updatedProfile.level,
      updatedProfile.membershipActive,
      state.unlockedCosmetics,
    );

    set({
      profile: updatedProfile,
      seasonProgress,
      missions: container.missionsRepo.listActiveMissions(now),
      achievements: container.achievementsRepo.listAchievements(),
      unlockedCosmetics: unlocked,
    });

    return {
      xpEarned: totalXpDelta,
      leveledUp: updatedProfile.level > previousLevel,
      newLevel: updatedProfile.level,
      newlyUnlockedThemes,
    };
  },

  isThemeUnlocked: (themeId) => {
    const state = get();
    if (state.unlockedCosmetics.some((c) => c.cosmeticId === themeId && c.category === 'theme')) {
      return true;
    }
    const item = THEME_CATALOG.find((t) => t.id === themeId);
    if (!item) {
      return false;
    }
    return isCatalogThemeUnlocked(
      item,
      state.profile?.level ?? 0,
      state.profile?.membershipActive ?? false,
    );
  },

  hasClaimableWheelSpin: (now = Date.now()) => {
    const state = get();
    return getWheelStatus(
      state.lastWheelSpinAt,
      state.wheelBonusSpinsUsed,
      state.wheelBonusSpinDateKey,
      state.profile?.membershipActive ?? false,
      now,
    ).canFreeSpin;
  },

  getUnclaimedProgressionCount: () => {
    const state = get();
    const level = state.profile?.level ?? 0;
    const claimedTiers = state.seasonProgress?.claimedFreeTiers ?? [];
    const claimableSeasons = getClaimableSeasonTiers(level, claimedTiers).length;
    const claimableMissions = state.missions.filter((m) => m.status === 'completed').length;
    const claimableAchievements = state.achievements.filter(
      (a) => a.unlockedAt !== null && a.claimedAt === null,
    ).length;
    return claimableSeasons + claimableMissions + claimableAchievements;
  },

  hasClaimableReward: (now = Date.now()) => {
    const state = get();
    const daily = getDailyBonusStatus(state.lastDailyBonusAt, state.dailyBonusStreak, now);
    if (daily.canClaim) {
      return true;
    }
    const freeReload = getFreeReloadStatus(state.lastFreeRefillAt, now);
    if (freeReload.canClaim) {
      return true;
    }
    if (state.hasClaimableWheelSpin(now)) {
      return true;
    }
    return state.getUnclaimedProgressionCount() > 0;
  },

  refreshRecentTransactions: () => {
    const container = resolveStorage();
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);
    set({ recentTransactions });
    return recentTransactions;
  },
}));

export function setPlayerStorageForTest(storage: StorageContainer | null): void {
  activeStorage = storage;
}

export function resetPlayerStoreForTest(): void {
  activeStorage = null;
  lastMergedCloudPayload = null;
  usePlayerStore.setState({ ...INITIAL_PLAYER_STATE });
}
