/**
 * Pure Play Money wallet rules, cooldowns, daily streak, rewarded ads,
 * offline zero-lockout bailout, XP / level progression, and formatting helpers.
 */

import type {
  DailyBonusStatus,
  EmergencyBailoutStatus,
  FreeReloadStatus,
  HandXpInput,
  LevelProgress,
  RewardedAdStatus,
  TournamentXpInput,
} from './types';

export const STARTING_BANKROLL = 1_000;
export const LOW_BALANCE_THRESHOLD = 200;
export const FREE_RELOAD_AMOUNT = 500;
export const FREE_RELOAD_COOLDOWN_MS = 2 * 60 * 60 * 1000;

export const DAILY_BONUS_SCHEDULE = [500, 750, 1_000, 1_500, 2_000, 3_000, 5_000] as const;

export const REWARDED_AD_BASE = 1_000;
export const REWARDED_AD_PER_LEVEL = 100;
export const REWARDED_AD_CAP = 6_000;
export const REWARDED_AD_DAILY_LIMIT = 5;

export const EMERGENCY_BAILOUT_FLOOR = 200;
export const SNG_STARTING_STACK = 1_500;

export const MEMBERSHIP_XP_MULTIPLIER = 1.25;
export const PRESTIGE_LEVEL_START = 50;
export const PRESTIGE_XP_PER_LEVEL = 2_500;

const MS_PER_UTC_DAY = 24 * 60 * 60 * 1000;

/**
 * Cumulative XP required to reach levels 0..50, matching docs/06 §6.2 milestones:
 * L0=0, L1=100, L5=900, L10=2,600, L15=5,100, L20=8,400, L25=12,600,
 * L30=17,800, L35=24,000, L40=31,200, L45=39,500, L50=49,000.
 */
const LEVEL_XP_THRESHOLDS: readonly number[] = [
  0, // L0
  100, // L1
  250, // L2
  435, // L3
  650, // L4
  900, // L5
  1_180, // L6
  1_490, // L7
  1_830, // L8
  2_200, // L9
  2_600, // L10
  3_040, // L11
  3_510, // L12
  4_010, // L13
  4_540, // L14
  5_100, // L15
  5_700, // L16
  6_330, // L17
  6_990, // L18
  7_680, // L19
  8_400, // L20
  9_160, // L21
  9_960, // L22
  10_800, // L23
  11_680, // L24
  12_600, // L25
  13_560, // L26
  14_560, // L27
  15_600, // L28
  16_680, // L29
  17_800, // L30
  18_960, // L31
  20_160, // L32
  21_400, // L33
  22_680, // L34
  24_000, // L35
  25_360, // L36
  26_760, // L37
  28_200, // L38
  29_680, // L39
  31_200, // L40
  32_760, // L41
  34_370, // L42
  36_030, // L43
  37_740, // L44
  39_500, // L45
  41_300, // L46
  43_150, // L47
  45_050, // L48
  47_000, // L49
  49_000, // L50
];

const LEVEL_50_TOTAL_XP = 49_000;

function getUtcDayIndex(epochMs: number): number {
  const date = new Date(epochMs);
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / MS_PER_UTC_DAY,
  );
}

function getDailyRewardForDay(day: number): number {
  const index = Math.min(DAILY_BONUS_SCHEDULE.length - 1, Math.max(0, day - 1));
  return DAILY_BONUS_SCHEDULE[index] ?? DAILY_BONUS_SCHEDULE[0];
}

export function getUtcDateKey(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

export function getFreeReloadStatus(lastRefillAt: number | null, now: number): FreeReloadStatus {
  if (lastRefillAt === null) {
    return {
      canClaim: true,
      amount: FREE_RELOAD_AMOUNT,
      remainingMs: 0,
      nextAvailableAt: null,
    };
  }

  const nextAvailableAt = lastRefillAt + FREE_RELOAD_COOLDOWN_MS;
  const remainingMs = Math.max(0, nextAvailableAt - now);
  const canClaim = remainingMs === 0;

  return {
    canClaim,
    amount: FREE_RELOAD_AMOUNT,
    remainingMs,
    nextAvailableAt: canClaim ? null : nextAvailableAt,
  };
}

export function getDailyBonusStatus(
  lastClaimAt: number | null,
  currentStreak: number,
  now: number,
): DailyBonusStatus {
  const safeStreak = Math.max(0, Math.floor(currentStreak));

  if (lastClaimAt === null) {
    return {
      canClaim: true,
      nextStreakDay: 1,
      displayDay: 1,
      rewardAmount: getDailyRewardForDay(1),
      streakReset: false,
    };
  }

  const dayDiff = getUtcDayIndex(now) - getUtcDayIndex(lastClaimAt);

  if (dayDiff <= 0) {
    const clampedDay = Math.min(DAILY_BONUS_SCHEDULE.length, Math.max(1, safeStreak));
    return {
      canClaim: false,
      nextStreakDay: Math.max(1, safeStreak),
      displayDay: clampedDay,
      rewardAmount: getDailyRewardForDay(clampedDay),
      streakReset: false,
    };
  }

  if (dayDiff === 1) {
    const nextStreakDay = safeStreak + 1;
    const displayDay = Math.min(DAILY_BONUS_SCHEDULE.length, nextStreakDay);
    return {
      canClaim: true,
      nextStreakDay,
      displayDay,
      rewardAmount: getDailyRewardForDay(displayDay),
      streakReset: false,
    };
  }

  return {
    canClaim: true,
    nextStreakDay: 1,
    displayDay: 1,
    rewardAmount: getDailyRewardForDay(1),
    streakReset: true,
  };
}

export function computeRewardedAdReward(level: number): number {
  const safeLevel = Math.max(0, Math.floor(level));
  return Math.min(REWARDED_AD_CAP, REWARDED_AD_BASE + safeLevel * REWARDED_AD_PER_LEVEL);
}

export function getRewardedAdStatus(
  claimsToday: number,
  lastDateKey: string | null,
  level: number,
  now: number,
): RewardedAdStatus {
  const dateKey = getUtcDateKey(now);
  const claimsUsed = lastDateKey === dateKey ? Math.max(0, Math.floor(claimsToday)) : 0;
  const claimsRemaining = Math.max(0, REWARDED_AD_DAILY_LIMIT - claimsUsed);

  return {
    canClaim: claimsRemaining > 0,
    rewardAmount: computeRewardedAdReward(level),
    claimsUsed,
    claimsRemaining,
    dailyLimit: REWARDED_AD_DAILY_LIMIT,
    dateKey,
  };
}

/**
 * Offline zero-lockout bailout: eligible only when bankroll is below 200,
 * no chips are currently committed to an active table, Free Reload is on
 * cooldown, and no Rewarded Ad is available.
 */
export function computeEmergencyBailout(
  bankroll: number,
  activeTableChips: number,
  freeReloadReady: boolean,
  adAvailable: boolean,
): EmergencyBailoutStatus {
  const safeBankroll = Math.max(0, Math.floor(bankroll));
  const eligible =
    safeBankroll < EMERGENCY_BAILOUT_FLOOR &&
    activeTableChips <= 0 &&
    !freeReloadReady &&
    !adAvailable;

  return {
    eligible,
    topUpAmount: eligible ? EMERGENCY_BAILOUT_FLOOR - safeBankroll : 0,
    targetBalance: EMERGENCY_BAILOUT_FLOOR,
  };
}

export function computeHandXp(input: HandXpInput): number {
  const baseXp = input.sawFlop ? 12 : 5;
  const winBonus = input.wonHand ? 15 : 0;

  let potBonus = 0;
  if (input.wonHand && input.bigBlind > 0) {
    const potInBigBlinds = input.potWonAmount / input.bigBlind;
    if (potInBigBlinds >= 50) {
      potBonus = 40;
    } else if (potInBigBlinds >= 20) {
      potBonus = 20;
    }
  }

  const membershipMultiplier = input.membershipActive ? MEMBERSHIP_XP_MULTIPLIER : 1.0;
  return Math.round((baseXp + winBonus + potBonus) * input.roomMultiplier * membershipMultiplier);
}

/**
 * Tournament XP tiers before room and membership multipliers:
 * 1st = 180 XP, 2nd = 100 XP, all other completed placements = 50 XP.
 */
export function computeTournamentXp(input: TournamentXpInput): number {
  let baseXp = 50;
  if (input.placement === 1) {
    baseXp = 180;
  } else if (input.placement === 2) {
    baseXp = 100;
  }

  const membershipMultiplier = input.membershipActive ? MEMBERSHIP_XP_MULTIPLIER : 1.0;
  return Math.round(baseXp * input.roomMultiplier * membershipMultiplier);
}

export function computeLevelProgress(totalXp: number): LevelProgress {
  const safeXp = Math.max(0, Math.floor(totalXp));

  if (safeXp >= LEVEL_50_TOTAL_XP) {
    const prestigeXp = safeXp - LEVEL_50_TOTAL_XP;
    const prestigeLevels = Math.floor(prestigeXp / PRESTIGE_XP_PER_LEVEL);
    const xpIntoLevel = prestigeXp % PRESTIGE_XP_PER_LEVEL;

    return {
      level: PRESTIGE_LEVEL_START + prestigeLevels,
      totalXp: safeXp,
      xpIntoLevel,
      xpForNextLevel: PRESTIGE_XP_PER_LEVEL,
      progressRatio: xpIntoLevel / PRESTIGE_XP_PER_LEVEL,
      isPrestige: true,
    };
  }

  let level = 0;
  for (let i = 1; i < LEVEL_XP_THRESHOLDS.length; i += 1) {
    const threshold = LEVEL_XP_THRESHOLDS[i] ?? LEVEL_50_TOTAL_XP;
    if (safeXp >= threshold) {
      level = i;
    } else {
      break;
    }
  }

  const currentFloor = LEVEL_XP_THRESHOLDS[level] ?? 0;
  const nextThreshold = LEVEL_XP_THRESHOLDS[level + 1] ?? LEVEL_50_TOTAL_XP;
  const xpIntoLevel = safeXp - currentFloor;
  const xpForNextLevel = nextThreshold - currentFloor;

  return {
    level,
    totalXp: safeXp,
    xpIntoLevel,
    xpForNextLevel,
    progressRatio: xpForNextLevel > 0 ? xpIntoLevel / xpForNextLevel : 1,
    isPrestige: false,
  };
}

function formatCompactValue(abs: number, divisor: number, suffix: string): string {
  const value = abs / divisor;
  return `${value.toFixed(1).replace(/\.0$/, '')}${suffix}`;
}

export function formatChips(amount: number, compact = false): string {
  const truncated = Math.trunc(amount);
  const sign = truncated < 0 ? '-' : '';
  const abs = Math.abs(truncated);

  if (compact) {
    if (abs >= 1_000_000_000) {
      return `${sign}${formatCompactValue(abs, 1_000_000_000, 'B')}`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${formatCompactValue(abs, 1_000_000, 'M')}`;
    }
    if (abs >= 1_000) {
      return `${sign}${formatCompactValue(abs, 1_000, 'K')}`;
    }
  }

  return `${sign}${abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export function formatCooldown(ms: number): string {
  if (ms <= 0) {
    return 'Ready';
  }

  const totalSeconds = Math.ceil(ms / 1000);
  if (totalSeconds >= 3600) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
