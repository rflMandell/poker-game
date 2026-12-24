import { create } from 'zustand';
import {
  THEME_CATALOG,
  isThemeUnlocked as isCatalogThemeUnlocked,
} from '@economy/cosmeticsCatalog';
import {
  STARTING_BANKROLL,
  computeEmergencyBailout,
  computeHandXp,
  computeLevelProgress,
  computeTournamentXp,
  getDailyBonusStatus,
  getFreeReloadStatus,
  getRewardedAdStatus,
} from '@economy/walletRules';
import type {
  DailyBonusStatus,
  EmergencyBailoutStatus,
  FreeReloadStatus,
  RewardedAdStatus,
} from '@economy/types';
import type { HandCategoryLabel } from '@engine/types';
import { adsService, type RewardedAdUnavailableReason } from '@services/adsService';
import { audioService } from '@services/audioService';
import { hapticsService } from '@services/hapticsService';
import { generateGuestUsername, sanitizeUsername } from '@services/usernameGenerator';
import {
  MMKV_KEYS,
  getDefaultStorageContainer,
  type CosmeticInventoryRecord,
  type PlayerProfileRecord,
  type StorageContainer,
  type WalletTransactionRecord,
} from '@storage/index';
import type { ThemeId } from '@theme/themeTokens';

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

export interface RecordCompletedHandInput {
  won: boolean;
  sawFlop: boolean;
  potWonAmount: number;
  bigBlind: number;
  bestHandCategory: HandCategoryLabel | null;
  roomMultiplier: number;
  isTournament: boolean;
  tournamentPlacement?: number;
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
  lastFreeRefillAt: number | null;
  lastDailyBonusAt: number | null;
  dailyBonusStreak: number;
  rewardedAdsCount: number;
  rewardedAdsDateKey: string | null;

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
  refreshRecentTransactions: () => WalletTransactionRecord[];
}

const INITIAL_PLAYER_STATE = {
  bootstrapped: false,
  profile: null as PlayerProfileRecord | null,
  unlockedCosmetics: [] as CosmeticInventoryRecord[],
  recentTransactions: [] as WalletTransactionRecord[],
  lastFreeRefillAt: null as number | null,
  lastDailyBonusAt: null as number | null,
  dailyBonusStreak: 0,
  rewardedAdsCount: 0,
  rewardedAdsDateKey: null as string | null,
};

let activeStorage: StorageContainer | null = null;

function resolveStorage(): StorageContainer {
  if (activeStorage) {
    return activeStorage;
  }
  return getDefaultStorageContainer();
}

function unlockEligibleLevelThemes(
  storage: StorageContainer,
  level: number,
  existingUnlocked: readonly CosmeticInventoryRecord[],
): { unlocked: CosmeticInventoryRecord[]; newlyUnlockedThemes: ThemeId[] } {
  const existingIds = new Set(existingUnlocked.map((c) => c.cosmeticId));
  const newlyUnlockedThemes: ThemeId[] = [];

  for (const theme of THEME_CATALOG) {
    if (existingIds.has(theme.id)) {
      continue;
    }
    if (isCatalogThemeUnlocked(theme, level)) {
      storage.profileRepo.unlockCosmetic({
        cosmeticId: theme.id,
        category: 'theme',
        displayNameEn: theme.nameEn,
        unlockSource: theme.unlockSource === 'default' ? 'default' : 'level',
        isEquipped: theme.id === 'abyss' && !existingIds.has('abyss'),
      });
      existingIds.add(theme.id);
      newlyUnlockedThemes.push(theme.id);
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

export const usePlayerStore = create<PlayerStoreState>((set, get) => ({
  ...INITIAL_PLAYER_STATE,

  bootstrap: (storage) => {
    if (storage) {
      activeStorage = storage;
    }
    const container = resolveStorage();
    const profile = container.profileRepo.getOrCreateGuestProfile(
      generateGuestUsername(),
      STARTING_BANKROLL,
    );

    const existingCosmetics = container.profileRepo.listUnlockedCosmetics();
    const hasAbyss = existingCosmetics.some(
      (c) => c.cosmeticId === 'abyss' && c.category === 'theme',
    );
    if (!hasAbyss) {
      container.profileRepo.unlockCosmetic({
        cosmeticId: 'abyss',
        category: 'theme',
        displayNameEn: 'Abyss',
        unlockSource: 'default',
        isEquipped: true,
      });
    }

    const { unlocked } = unlockEligibleLevelThemes(
      container,
      profile.level,
      container.profileRepo.listUnlockedCosmetics(),
    );

    const lastFreeRefillAt = container.kv.getNumber(MMKV_KEYS.lastFreeRefillAt) ?? null;
    const lastDailyBonusAt = container.kv.getNumber(MMKV_KEYS.lastDailyBonusAt) ?? null;
    const dailyBonusStreak = container.kv.getNumber(MMKV_KEYS.dailyBonusStreak) ?? 0;
    const rewardedAdsCount = container.kv.getNumber(MMKV_KEYS.rewardedAdsCount) ?? 0;
    const rewardedAdsDateKey = container.kv.getString(MMKV_KEYS.rewardedAdsDateKey) ?? null;
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    set({
      bootstrapped: true,
      profile,
      unlockedCosmetics: unlocked,
      recentTransactions,
      lastFreeRefillAt,
      lastDailyBonusAt,
      dailyBonusStreak,
      rewardedAdsCount,
      rewardedAdsDateKey,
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
    const recentTransactions = container.ledgerRepo.listRecentTransactions(RECENT_TX_LIMIT);

    void audioService.play('reward');
    hapticsService.rewardClaim();

    set({
      profile,
      lastDailyBonusAt: now,
      dailyBonusStreak: status.nextStreakDay,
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

    const nextClaimsUsed = status.claimsUsed + 1;
    const { profile } = container.ledgerRepo.applyWalletTransaction({
      txType: 'rewarded_ad_bonus',
      amount: status.rewardAmount,
      referenceId: `ad_${status.dateKey}_${nextClaimsUsed}`,
      metadata: {
        provider: adResult.provider,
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
    const { unlocked, newlyUnlockedThemes } = unlockEligibleLevelThemes(
      container,
      updatedProfile.level,
      state.unlockedCosmetics,
    );

    set({
      profile: updatedProfile,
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
    return isCatalogThemeUnlocked(item, state.profile?.level ?? 0);
  },

  hasClaimableReward: (now = Date.now()) => {
    const state = get();
    const daily = getDailyBonusStatus(state.lastDailyBonusAt, state.dailyBonusStreak, now);
    if (daily.canClaim) {
      return true;
    }
    const freeReload = getFreeReloadStatus(state.lastFreeRefillAt, now);
    return freeReload.canClaim;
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
  usePlayerStore.setState({ ...INITIAL_PLAYER_STATE });
}
