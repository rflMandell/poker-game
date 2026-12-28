/**
 * Pure Missions (Daily & Weekly) and permanent Achievements catalog + evaluators
 * matching docs/06 §7.
 */

import type { HandCategoryLabel } from '@engine/types';
import type {
  AchievementProgressEvent,
  AchievementTemplate,
  MissionProgressEvent,
  MissionTemplate,
  RoomId,
} from './types';

const MS_PER_UTC_DAY = 24 * 60 * 60 * 1000;

export const DAILY_MISSIONS_PER_DAY = 3;

const HAND_CATEGORY_ORDER: Record<HandCategoryLabel, number> = {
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

const DOWNTOWN_OR_HIGHER_ROOMS = new Set<RoomId>([
  'downtown_cardroom',
  'velvet_lounge',
  'high_roller_suite',
  'monte_carlo_private',
]);

function hasHandAtLeast(
  category: HandCategoryLabel | null,
  minimum: HandCategoryLabel,
): boolean {
  if (!category) {
    return false;
  }
  return HAND_CATEGORY_ORDER[category] >= HAND_CATEGORY_ORDER[minimum];
}

/**
 * 10 canonical Daily Missions (docs/06 §7.1).
 */
export const DAILY_MISSION_POOL: readonly MissionTemplate[] = [
  {
    templateCode: 'warm_up_session',
    cadence: 'daily',
    titleEn: 'Warm-Up Session',
    descriptionEn: 'Play 15 hands in any Cash Game room.',
    targetValue: 15,
    rewardChips: 500,
    rewardSeasonXp: 150,
  },
  {
    templateCode: 'flop_explorer',
    cadence: 'daily',
    titleEn: 'Flop Explorer',
    descriptionEn: 'See the flop in 10 different hands.',
    targetValue: 10,
    rewardChips: 500,
    rewardSeasonXp: 150,
  },
  {
    templateCode: 'first_blood',
    cadence: 'daily',
    titleEn: 'First Blood',
    descriptionEn: 'Win 5 hands today.',
    targetValue: 5,
    rewardChips: 750,
    rewardSeasonXp: 200,
  },
  {
    templateCode: 'showdown_winner',
    cadence: 'daily',
    titleEn: 'Showdown Winner',
    descriptionEn: 'Win 3 hands reaching showdown.',
    targetValue: 3,
    rewardChips: 1_000,
    rewardSeasonXp: 250,
  },
  {
    templateCode: 'pocket_rockets',
    cadence: 'daily',
    titleEn: 'Pocket Rockets',
    descriptionEn: 'Finish a hand with One Pair or better.',
    targetValue: 1,
    rewardChips: 600,
    rewardSeasonXp: 180,
  },
  {
    templateCode: 'heads_up_duel',
    cadence: 'daily',
    titleEn: 'Heads-Up Duel',
    descriptionEn: 'Play 10 hands at a 2-max table.',
    targetValue: 10,
    rewardChips: 800,
    rewardSeasonXp: 200,
  },
  {
    templateCode: 'full_ring_focus',
    cadence: 'daily',
    titleEn: 'Full Ring Focus',
    descriptionEn: 'Play 12 hands at a 6-max table.',
    targetValue: 12,
    rewardChips: 900,
    rewardSeasonXp: 220,
  },
  {
    templateCode: 'pot_builder',
    cadence: 'daily',
    titleEn: 'Pot Builder',
    descriptionEn: 'Win a pot of at least 20 Big Blinds.',
    targetValue: 1,
    rewardChips: 1_200,
    rewardSeasonXp: 250,
  },
  {
    templateCode: 'quick_sit_and_go',
    cadence: 'daily',
    titleEn: 'Quick Sit & Go',
    descriptionEn: 'Complete 1 Sit & Go tournament in any place.',
    targetValue: 1,
    rewardChips: 1_500,
    rewardSeasonXp: 300,
  },
  {
    templateCode: 'calculated_aggression',
    cadence: 'daily',
    titleEn: 'Calculated Aggression',
    descriptionEn: 'Win 3 hands without showdown by betting or raising.',
    targetValue: 3,
    rewardChips: 1_000,
    rewardSeasonXp: 250,
  },
];

/**
 * 6 canonical Weekly Missions (docs/06 §7.2).
 */
export const WEEKLY_MISSION_POOL: readonly MissionTemplate[] = [
  {
    templateCode: 'weekly_grinder',
    cadence: 'weekly',
    titleEn: 'Weekly Grinder',
    descriptionEn: 'Play 150 hands during the week.',
    targetValue: 150,
    rewardChips: 5_000,
    rewardSeasonXp: 1_000,
  },
  {
    templateCode: 'table_dominant',
    cadence: 'weekly',
    titleEn: 'Table Dominant',
    descriptionEn: 'Win 45 hands in Cash Games or Tournaments.',
    targetValue: 45,
    rewardChips: 6_500,
    rewardSeasonXp: 1_200,
  },
  {
    templateCode: 'tournament_contender',
    cadence: 'weekly',
    titleEn: 'Tournament Contender',
    descriptionEn: 'Finish 1st or 2nd in 3 Sit & Go tournaments.',
    targetValue: 3,
    rewardChips: 8_000,
    rewardSeasonXp: 1_500,
  },
  {
    templateCode: 'monster_hand',
    cadence: 'weekly',
    titleEn: 'Monster Hand',
    descriptionEn: 'Make a Full House or better 2 times.',
    targetValue: 2,
    rewardChips: 7_500,
    rewardSeasonXp: 1_400,
  },
  {
    templateCode: 'climbing_the_stakes',
    cadence: 'weekly',
    titleEn: 'Climbing the Stakes',
    descriptionEn: 'Win 15 hands in Downtown Cardroom or higher.',
    targetValue: 15,
    rewardChips: 10_000,
    rewardSeasonXp: 1_600,
  },
  {
    templateCode: 'all_in_survivor',
    cadence: 'weekly',
    titleEn: 'All-In Survivor',
    descriptionEn: 'Win 5 all-in hands without being eliminated.',
    targetValue: 5,
    rewardChips: 7_000,
    rewardSeasonXp: 1_300,
  },
];

/**
 * 12 canonical permanent Achievements (docs/06 §7.3).
 * Cosmetic reward IDs match cosmeticsCatalog.ts.
 */
export const ACHIEVEMENT_CATALOG: readonly AchievementTemplate[] = [
  {
    achievementCode: 'first_hand_dealt',
    titleEn: 'First Hand Dealt',
    descriptionEn: 'Complete your first hand in Suited Poker.',
    targetValue: 1,
    rewardChips: 500,
    rewardSeasonXp: 100,
    rewardCosmeticId: null,
  },
  {
    achievementCode: 'kitchen_graduate',
    titleEn: 'Kitchen Graduate',
    descriptionEn: 'Win 25 hands in Kitchen Table.',
    targetValue: 25,
    rewardChips: 1_500,
    rewardSeasonXp: 300,
    rewardCosmeticId: null,
  },
  {
    achievementCode: 'neighborhood_regular',
    titleEn: 'Neighborhood Regular',
    descriptionEn: 'Win 50 hands in Neighborhood Game.',
    targetValue: 50,
    rewardChips: 3_000,
    rewardSeasonXp: 500,
    rewardCosmeticId: null,
  },
  {
    achievementCode: 'downtown_hustler',
    titleEn: 'Downtown Hustler',
    descriptionEn: 'Win 50 hands in Downtown Cardroom.',
    targetValue: 50,
    rewardChips: 6_000,
    rewardSeasonXp: 800,
    rewardCosmeticId: null,
  },
  {
    achievementCode: 'velvet_shark',
    titleEn: 'Velvet Shark',
    descriptionEn: 'Win 50 hands in Velvet Lounge.',
    targetValue: 50,
    rewardChips: 12_000,
    rewardSeasonXp: 1_200,
    rewardCosmeticId: null,
  },
  {
    achievementCode: 'high_roller_club',
    titleEn: 'High Roller Club',
    descriptionEn: 'Win 50 hands in High Roller Suite.',
    targetValue: 50,
    rewardChips: 25_000,
    rewardSeasonXp: 1_800,
    rewardCosmeticId: null,
  },
  {
    achievementCode: 'monte_carlo_legend',
    titleEn: 'Monte Carlo Legend',
    descriptionEn: 'Win 25 hands in Monte Carlo Private against Master AI.',
    targetValue: 25,
    rewardChips: 50_000,
    rewardSeasonXp: 3_000,
    rewardCosmeticId: 'royal_crown',
    rewardCosmeticCategory: 'back',
  },
  {
    achievementCode: 'sng_champion',
    titleEn: 'Sit & Go Champion',
    descriptionEn: 'Win 10 Sit & Go tournaments (1st place).',
    targetValue: 10,
    rewardChips: 15_000,
    rewardSeasonXp: 1_500,
    rewardCosmeticId: 'royal_crown',
    rewardCosmeticCategory: 'chip',
  },
  {
    achievementCode: 'royal_blood',
    titleEn: 'Royal Blood',
    descriptionEn: 'Make a Royal Flush in a valid hand.',
    targetValue: 1,
    rewardChips: 25_000,
    rewardSeasonXp: 5_000,
    rewardCosmeticId: 'monochrome',
    rewardCosmeticCategory: 'face',
  },
  {
    achievementCode: 'four_of_a_kind',
    titleEn: 'Four of a Kind',
    descriptionEn: 'Make Four of a Kind at showdown.',
    targetValue: 1,
    rewardChips: 8_000,
    rewardSeasonXp: 1_000,
    rewardCosmeticId: null,
  },
  {
    achievementCode: 'seven_day_habit',
    titleEn: 'Seven-Day Habit',
    descriptionEn: 'Complete a full 7-day Daily Bonus streak.',
    targetValue: 7,
    rewardChips: 5_000,
    rewardSeasonXp: 1_000,
    rewardCosmeticId: null,
  },
  {
    achievementCode: 'veteran_of_the_felt',
    titleEn: 'Veteran of the Felt',
    descriptionEn: 'Play 1,000 hands in total.',
    targetValue: 1_000,
    rewardChips: 20_000,
    rewardSeasonXp: 2_500,
    rewardCosmeticId: null,
  },
];

function hashStringFnv1a(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Deterministically picks 3 distinct Daily Missions for the given UTC date key (`YYYY-MM-DD`).
 */
export function drawDailyMissions(
  utcDateKey: string,
  count = DAILY_MISSIONS_PER_DAY,
): MissionTemplate[] {
  const pool = [...DAILY_MISSION_POOL];
  const targetCount = Math.max(0, Math.min(pool.length, Math.floor(count)));
  const rng = createMulberry32(hashStringFnv1a(`daily_missions:${utcDateKey}`));

  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const current = pool[i];
    const swap = pool[j];
    if (current && swap) {
      pool[i] = swap;
      pool[j] = current;
    }
  }

  return pool.slice(0, targetCount);
}

/**
 * Returns the UTC epoch ms for the next midnight after `now`.
 */
export function getDailyMissionExpiry(now = Date.now()): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 0, 0);
}

/**
 * Returns the ISO-8601 week key in UTC (e.g. `2026-W52`).
 */
export function getIsoWeekKey(now = Date.now()): string {
  const date = new Date(now);
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const isoDay = utc.getUTCDay() || 7; // Monday = 1 .. Sunday = 7
  utc.setUTCDate(utc.getUTCDate() + 4 - isoDay); // Move to Thursday of current ISO week
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil(((utc.getTime() - yearStart.getTime()) / MS_PER_UTC_DAY + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNumber).padStart(2, '0')}`;
}

/**
 * Returns the UTC epoch ms for the next Monday 00:00:00.000 UTC after `now`.
 */
export function getWeeklyMissionExpiry(now = Date.now()): number {
  const date = new Date(now);
  const isoDay = date.getUTCDay() || 7; // Monday = 1 .. Sunday = 7
  const daysUntilNextMonday = 8 - isoDay;
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + daysUntilNextMonday,
    0,
    0,
    0,
    0,
  );
}

type HandMissionEvent = Extract<MissionProgressEvent, { type: 'hand_completed' }>;
type TournamentMissionEvent = Extract<MissionProgressEvent, { type: 'tournament_completed' }>;

export function computeMissionDeltaForHand(templateCode: string, event: HandMissionEvent): number {
  switch (templateCode) {
    // Daily missions
    case 'warm_up_session':
      return event.mode === 'cash' ? 1 : 0;
    case 'flop_explorer':
      return event.sawFlop ? 1 : 0;
    case 'first_blood':
      return event.wonHand ? 1 : 0;
    case 'showdown_winner':
      return event.wonHand && event.wentToShowdown ? 1 : 0;
    case 'pocket_rockets':
      return hasHandAtLeast(event.bestHandCategory, 'One Pair') ? 1 : 0;
    case 'heads_up_duel':
      return event.tableSize === 2 ? 1 : 0;
    case 'full_ring_focus':
      return event.tableSize === 6 ? 1 : 0;
    case 'pot_builder':
      return event.wonHand && event.bigBlind > 0 && event.potWonAmount >= event.bigBlind * 20
        ? 1
        : 0;
    case 'calculated_aggression':
      if (!event.wonHand || event.wentToShowdown) {
        return 0;
      }
      return event.wonByAggression === false ? 0 : 1;

    // Weekly missions
    case 'weekly_grinder':
      return 1;
    case 'table_dominant':
      return event.wonHand ? 1 : 0;
    case 'monster_hand':
      return hasHandAtLeast(event.bestHandCategory, 'Full House') ? 1 : 0;
    case 'climbing_the_stakes':
      return event.wonHand && DOWNTOWN_OR_HIGHER_ROOMS.has(event.roomId) ? 1 : 0;
    case 'all_in_survivor':
      return event.wonHand && event.wasAllIn && event.survivedAllIn !== false ? 1 : 0;

    default:
      return 0;
  }
}

export function computeMissionDeltaForTournament(
  templateCode: string,
  event: TournamentMissionEvent,
): number {
  switch (templateCode) {
    case 'quick_sit_and_go':
      return 1;
    case 'tournament_contender':
      return event.placement === 1 || event.placement === 2 ? 1 : 0;
    default:
      return 0;
  }
}

export function computeAchievementDeltaForEvent(
  code: string,
  event: AchievementProgressEvent,
): number {
  if (event.type === 'hand_completed') {
    switch (code) {
      case 'first_hand_dealt':
      case 'veteran_of_the_felt':
        return 1;
      case 'kitchen_graduate':
        return event.wonHand && event.roomId === 'kitchen_table' ? 1 : 0;
      case 'neighborhood_regular':
        return event.wonHand && event.roomId === 'neighborhood_game' ? 1 : 0;
      case 'downtown_hustler':
        return event.wonHand && event.roomId === 'downtown_cardroom' ? 1 : 0;
      case 'velvet_shark':
        return event.wonHand && event.roomId === 'velvet_lounge' ? 1 : 0;
      case 'high_roller_club':
        return event.wonHand && event.roomId === 'high_roller_suite' ? 1 : 0;
      case 'monte_carlo_legend':
        return event.wonHand && event.roomId === 'monte_carlo_private' ? 1 : 0;
      case 'royal_blood':
        return event.bestHandCategory === 'Royal Flush' ? 1 : 0;
      case 'four_of_a_kind':
        return event.wentToShowdown && event.bestHandCategory === 'Four of a Kind' ? 1 : 0;
      default:
        return 0;
    }
  }

  if (event.type === 'tournament_completed') {
    if (code === 'sng_champion') {
      return event.placement === 1 ? 1 : 0;
    }
    return 0;
  }

  if (event.type === 'daily_bonus_claimed') {
    if (code === 'seven_day_habit') {
      return event.streakDay >= 7 ? 7 : event.streakDay > 0 ? 1 : 0;
    }
    return 0;
  }

  return 0;
}
