/**
 * Pure calendar-month Season engine (docs/06 §6).
 * Deterministic UTC month boundaries keep rollover and tests consistent across timezones.
 */

import type { SeasonInfo, SeasonProgressSummary, SeasonTierReward } from './types';
import { PRESTIGE_LEVEL_START, computeLevelProgress } from './walletRules';

export const PRESTIGE_BONUS_CHIPS = 15_000;

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SEASON_ANCHOR_YEAR = 2026;

/**
 * Milestone reward track for levels 1..50.
 * Every cosmetic ID matches an entry in cosmeticsCatalog.ts (THEME/FACE/BACK/CHIP_CATALOG).
 */
export const SEASON_REWARD_TRACK: readonly SeasonTierReward[] = [
  {
    tier: 1,
    chips: 500,
    cosmetics: [],
    labelEn: '500 Chips',
  },
  {
    tier: 5,
    chips: 1_000,
    cosmetics: [
      {
        category: 'face',
        cosmeticId: 'bold_index',
        displayNameEn: 'Bold Index',
      },
    ],
    labelEn: '1,000 Chips + Bold Index',
  },
  {
    tier: 10,
    chips: 2_500,
    cosmetics: [
      {
        category: 'theme',
        cosmeticId: 'black',
        displayNameEn: 'Black',
      },
    ],
    labelEn: '2,500 Chips + Black Theme',
  },
  {
    tier: 15,
    chips: 5_000,
    cosmetics: [
      {
        category: 'back',
        cosmeticId: 'geometric_grid',
        displayNameEn: 'Geometric Grid',
      },
    ],
    labelEn: '5,000 Chips + Geometric Grid',
  },
  {
    tier: 20,
    chips: 0,
    cosmetics: [
      {
        category: 'theme',
        cosmeticId: 'horizon',
        displayNameEn: 'Horizon',
      },
      {
        category: 'chip',
        cosmeticId: 'ceramic_ring',
        displayNameEn: 'Ceramic Ring',
      },
    ],
    labelEn: 'Horizon Theme + Ceramic Ring',
  },
  {
    tier: 25,
    chips: 10_000,
    cosmetics: [
      {
        category: 'back',
        cosmeticId: 'dot_matrix',
        displayNameEn: 'Dot Matrix',
      },
    ],
    labelEn: '10,000 Chips + Dot Matrix',
  },
  {
    tier: 30,
    chips: 0,
    cosmetics: [
      {
        category: 'theme',
        cosmeticId: 'haze',
        displayNameEn: 'Haze',
      },
    ],
    labelEn: 'Haze Theme',
  },
  {
    tier: 35,
    chips: 20_000,
    cosmetics: [
      {
        category: 'theme',
        cosmeticId: 'smolder',
        displayNameEn: 'Smolder',
      },
    ],
    labelEn: '20,000 Chips + Smolder Theme',
  },
  {
    tier: 40,
    chips: 35_000,
    cosmetics: [
      {
        category: 'chip',
        cosmeticId: 'obsidian_matte',
        displayNameEn: 'Obsidian Matte',
      },
    ],
    labelEn: '35,000 Chips + Obsidian Matte',
  },
  {
    tier: 45,
    chips: 50_000,
    cosmetics: [],
    labelEn: '50,000 Chips',
  },
  {
    tier: 50,
    chips: 100_000,
    cosmetics: [
      {
        category: 'theme',
        cosmeticId: 'smoke',
        displayNameEn: 'Smoke',
      },
    ],
    labelEn: '100,000 Chips + Smoke Theme',
  },
];

function formatSeasonCountdown(remainingMs: number): string {
  if (remainingMs <= 0) {
    return '0d 0h left';
  }
  const days = Math.floor(remainingMs / MS_PER_DAY);
  const hours = Math.floor((remainingMs % MS_PER_DAY) / MS_PER_HOUR);
  return `${days}d ${hours}h left`;
}

export function getCurrentSeasonInfo(now = Date.now()): SeasonInfo {
  const date = new Date(now);
  const year = date.getUTCFullYear();
  const monthIndex = date.getUTCMonth(); // 0..11
  const monthNumber = monthIndex + 1;
  const seasonId = `season_${year}_${String(monthNumber).padStart(2, '0')}`;
  const seasonNumber = Math.max(1, (year - SEASON_ANCHOR_YEAR) * 12 + monthNumber);
  const monthLabel = MONTH_SHORT_NAMES[monthIndex] ?? 'Jan';
  const titleEn = `Season ${seasonNumber} · ${monthLabel} ${year}`;

  const startsAt = Date.UTC(year, monthIndex, 1, 0, 0, 0, 0);
  const endsAt = Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0);
  const remainingMs = Math.max(0, endsAt - now);

  return {
    seasonId,
    seasonNumber,
    titleEn,
    startsAt,
    endsAt,
    remainingMs,
    countdownLabel: formatSeasonCountdown(remainingMs),
  };
}

export function getSeasonTierReward(tier: number): SeasonTierReward | null {
  if (!Number.isInteger(tier) || tier < 1) {
    return null;
  }
  if (tier > PRESTIGE_LEVEL_START) {
    return {
      tier,
      chips: PRESTIGE_BONUS_CHIPS,
      cosmetics: [],
      labelEn: `Prestige Bonus (${PRESTIGE_BONUS_CHIPS.toLocaleString('en-US')} Chips)`,
      isPrestige: true,
    };
  }
  return SEASON_REWARD_TRACK.find((entry) => entry.tier === tier) ?? null;
}

export function getClaimableSeasonTiers(
  level: number,
  claimedTiers: readonly number[],
): number[] {
  const safeLevel = Math.max(0, Math.floor(level));
  const claimedSet = new Set(claimedTiers);
  const claimable: number[] = [];

  for (const milestone of SEASON_REWARD_TRACK) {
    if (milestone.tier <= safeLevel && !claimedSet.has(milestone.tier)) {
      claimable.push(milestone.tier);
    }
  }

  for (let prestigeTier = PRESTIGE_LEVEL_START + 1; prestigeTier <= safeLevel; prestigeTier += 1) {
    if (!claimedSet.has(prestigeTier)) {
      claimable.push(prestigeTier);
    }
  }

  return claimable;
}

export function shouldRolloverSeason(
  record: { readonly seasonId: string; readonly endsAt: number },
  now = Date.now(),
): boolean {
  const current = getCurrentSeasonInfo(now);
  return record.seasonId !== current.seasonId || now >= record.endsAt;
}

export function getSeasonProgressSummary(
  seasonXp: number,
  claimedTiers: readonly number[],
  now = Date.now(),
): SeasonProgressSummary {
  const season = getCurrentSeasonInfo(now);
  const levelProgress = computeLevelProgress(seasonXp);
  const claimableTiers = getClaimableSeasonTiers(levelProgress.level, claimedTiers);
  const nextMilestone =
    SEASON_REWARD_TRACK.find((milestone) => milestone.tier > levelProgress.level) ??
    getSeasonTierReward(levelProgress.level + 1);

  return {
    season,
    levelProgress,
    claimableTiers,
    nextMilestone,
  };
}
