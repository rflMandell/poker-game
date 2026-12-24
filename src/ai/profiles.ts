/**
 * Difficulty tiers, personality archetypes, table-size scaling, and canonical bot personas.
 * All baseline parameters follow docs/03-ia-bots-e-progressao.md.
 */

import type { RngProvider } from '@engine/types';
import type {
  AiDifficulty,
  ArchetypeDelta,
  BotArchetype,
  BotDifficultyParams,
  BotPersona,
  EffectiveBotParams,
  TableSizeMultiplier,
} from './types';

export const AI_DIFFICULTY_ORDER: readonly AiDifficulty[] = [
  'Rookie',
  'Casual',
  'Regular',
  'Shark',
  'Pro',
  'Master',
];

export const DIFFICULTY_PARAMS: Readonly<Record<AiDifficulty, BotDifficultyParams>> = {
  Rookie: {
    vpip: 0.42,
    pfr: 0.09,
    threeBet: 0.025,
    cbetFlop: 0.35,
    bluffRate: 0.05,
    positionAwareness: 0.1,
    equityUsage: 0.15,
    trapRate: 0.05,
    errorRate: 0.28,
    icmAwareness: 0.0,
  },
  Casual: {
    vpip: 0.34,
    pfr: 0.15,
    threeBet: 0.045,
    cbetFlop: 0.48,
    bluffRate: 0.12,
    positionAwareness: 0.35,
    equityUsage: 0.4,
    trapRate: 0.08,
    errorRate: 0.16,
    icmAwareness: 0.25,
  },
  Regular: {
    vpip: 0.25,
    pfr: 0.19,
    threeBet: 0.07,
    cbetFlop: 0.62,
    bluffRate: 0.2,
    positionAwareness: 0.65,
    equityUsage: 0.7,
    trapRate: 0.12,
    errorRate: 0.07,
    icmAwareness: 0.55,
  },
  Shark: {
    vpip: 0.24,
    pfr: 0.2,
    threeBet: 0.09,
    cbetFlop: 0.65,
    bluffRate: 0.27,
    positionAwareness: 0.85,
    equityUsage: 0.9,
    trapRate: 0.16,
    errorRate: 0.03,
    icmAwareness: 0.75,
  },
  Pro: {
    vpip: 0.24,
    pfr: 0.21,
    threeBet: 0.105,
    cbetFlop: 0.6,
    bluffRate: 0.32,
    positionAwareness: 0.95,
    equityUsage: 0.96,
    trapRate: 0.18,
    errorRate: 0.01,
    icmAwareness: 0.9,
  },
  Master: {
    vpip: 0.25,
    pfr: 0.22,
    threeBet: 0.115,
    cbetFlop: 0.58,
    bluffRate: 0.35,
    positionAwareness: 1.0,
    equityUsage: 1.0,
    trapRate: 0.2,
    errorRate: 0.005,
    icmAwareness: 1.0,
  },
};

export const ARCHETYPE_DELTAS: Readonly<Record<BotArchetype, ArchetypeDelta>> = {
  'Tight-Passive': { vpip: -0.07, pfr: -0.05, bluff: -0.1, call: -0.12 },
  'Loose-Passive': { vpip: 0.14, pfr: -0.06, bluff: -0.08, call: 0.22 },
  'Tight-Aggressive': { vpip: -0.02, pfr: 0.02, bluff: 0.0, call: -0.04 },
  'Loose-Aggressive': { vpip: 0.07, pfr: 0.07, bluff: 0.1, call: 0.03 },
  Maniac: { vpip: 0.18, pfr: 0.14, bluff: 0.2, call: 0.08 },
  Balanced: { vpip: 0.0, pfr: 0.01, bluff: 0.03, call: 0.0 },
};

export const TIER_ARCHETYPE_WEIGHTS: Readonly<
  Record<AiDifficulty, Readonly<Record<BotArchetype, number>>>
> = {
  Rookie: {
    'Loose-Passive': 0.45,
    'Tight-Passive': 0.3,
    'Tight-Aggressive': 0.1,
    'Loose-Aggressive': 0.05,
    Maniac: 0.1,
    Balanced: 0.0,
  },
  Casual: {
    'Loose-Passive': 0.3,
    'Tight-Passive': 0.25,
    'Tight-Aggressive': 0.25,
    'Loose-Aggressive': 0.1,
    Maniac: 0.1,
    Balanced: 0.0,
  },
  Regular: {
    'Loose-Passive': 0.1,
    'Tight-Passive': 0.15,
    'Tight-Aggressive': 0.4,
    'Loose-Aggressive': 0.2,
    Maniac: 0.05,
    Balanced: 0.1,
  },
  Shark: {
    'Loose-Passive': 0.0,
    'Tight-Passive': 0.1,
    'Tight-Aggressive': 0.35,
    'Loose-Aggressive': 0.3,
    Maniac: 0.05,
    Balanced: 0.2,
  },
  Pro: {
    'Loose-Passive': 0.0,
    'Tight-Passive': 0.05,
    'Tight-Aggressive': 0.25,
    'Loose-Aggressive': 0.3,
    Maniac: 0.05,
    Balanced: 0.35,
  },
  Master: {
    'Loose-Passive': 0.0,
    'Tight-Passive': 0.0,
    'Tight-Aggressive': 0.2,
    'Loose-Aggressive': 0.3,
    Maniac: 0.0,
    Balanced: 0.5,
  },
};

export const TABLE_SIZE_MULTIPLIERS: Readonly<Record<number, TableSizeMultiplier>> = {
  6: { vpip: 1.0, pfr: 1.0 },
  5: { vpip: 1.12, pfr: 1.12 },
  4: { vpip: 1.28, pfr: 1.25 },
  3: { vpip: 1.55, pfr: 1.5 },
  2: { vpip: 2.35, pfr: 2.2 },
};

const MAX_SCALED_VPIP = 0.78;
const MAX_SCALED_PFR = 0.62;

export const CANONICAL_BOTS: readonly BotPersona[] = [
  {
    id: 'bot_01',
    displayName: 'sunny_jack',
    initials: 'SJ',
    archetype: 'Loose-Passive',
    accentColor: '#D4A359',
    minTierIndex: 0,
    maxTierIndex: 1,
  },
  {
    id: 'bot_02',
    displayName: 'quiet_clover',
    initials: 'QC',
    archetype: 'Tight-Passive',
    accentColor: '#6E9E7A',
    minTierIndex: 0,
    maxTierIndex: 2,
  },
  {
    id: 'bot_03',
    displayName: 'dusty_penny',
    initials: 'DP',
    archetype: 'Loose-Passive',
    accentColor: '#B88462',
    minTierIndex: 0,
    maxTierIndex: 1,
  },
  {
    id: 'bot_04',
    displayName: 'amber_spark',
    initials: 'AS',
    archetype: 'Maniac',
    accentColor: '#D97B48',
    minTierIndex: 0,
    maxTierIndex: 3,
  },
  {
    id: 'bot_05',
    displayName: 'mellow_ace',
    initials: 'MA',
    archetype: 'Tight-Passive',
    accentColor: '#8B9AA8',
    minTierIndex: 1,
    maxTierIndex: 2,
  },
  {
    id: 'bot_06',
    displayName: 'brisk_otter',
    initials: 'BO',
    archetype: 'Tight-Aggressive',
    accentColor: '#5E8FA8',
    minTierIndex: 1,
    maxTierIndex: 3,
  },
  {
    id: 'bot_07',
    displayName: 'calm_river',
    initials: 'CR',
    archetype: 'Balanced',
    accentColor: '#5D8AA8',
    minTierIndex: 2,
    maxTierIndex: 5,
  },
  {
    id: 'bot_08',
    displayName: 'velvet_fox',
    initials: 'VF',
    archetype: 'Loose-Aggressive',
    accentColor: '#A96E88',
    minTierIndex: 2,
    maxTierIndex: 5,
  },
  {
    id: 'bot_09',
    displayName: 'cobalt_king',
    initials: 'CK',
    archetype: 'Tight-Aggressive',
    accentColor: '#5278B8',
    minTierIndex: 2,
    maxTierIndex: 4,
  },
  {
    id: 'bot_10',
    displayName: 'lunar_drift',
    initials: 'LD',
    archetype: 'Balanced',
    accentColor: '#7C86A6',
    minTierIndex: 3,
    maxTierIndex: 5,
  },
  {
    id: 'bot_11',
    displayName: 'sharp_queen',
    initials: 'SQ',
    archetype: 'Loose-Aggressive',
    accentColor: '#B55D6D',
    minTierIndex: 3,
    maxTierIndex: 5,
  },
  {
    id: 'bot_12',
    displayName: 'onyx_pulse',
    initials: 'OP',
    archetype: 'Balanced',
    accentColor: '#787F8C',
    minTierIndex: 4,
    maxTierIndex: 5,
  },
  {
    id: 'bot_13',
    displayName: 'silver_tide',
    initials: 'ST',
    archetype: 'Tight-Aggressive',
    accentColor: '#9AA8B5',
    minTierIndex: 4,
    maxTierIndex: 5,
  },
  {
    id: 'bot_14',
    displayName: 'crimson_mint',
    initials: 'CM',
    archetype: 'Loose-Aggressive',
    accentColor: '#8F5B68',
    minTierIndex: 4,
    maxTierIndex: 5,
  },
  {
    id: 'bot_15',
    displayName: 'ivory_knight',
    initials: 'IK',
    archetype: 'Balanced',
    accentColor: '#C8C2B4',
    minTierIndex: 5,
    maxTierIndex: 5,
  },
  {
    id: 'bot_16',
    displayName: 'midnight_ace',
    initials: 'MA',
    archetype: 'Balanced',
    accentColor: '#66759C',
    minTierIndex: 5,
    maxTierIndex: 5,
  },
];

const ARCHETYPE_ORDER: readonly BotArchetype[] = [
  'Loose-Passive',
  'Tight-Passive',
  'Tight-Aggressive',
  'Loose-Aggressive',
  'Maniac',
  'Balanced',
];

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function nextFloat(rng: RngProvider): number {
  return rng.nextInt(1_000_000) / 1_000_000;
}

export function getEffectiveBotParams(
  difficulty: AiDifficulty,
  archetype: BotArchetype,
  activePlayers: number,
): EffectiveBotParams {
  const base = DIFFICULTY_PARAMS[difficulty];
  const delta = ARCHETYPE_DELTAS[archetype];
  const clampedSeats = Math.max(2, Math.min(6, Math.round(activePlayers)));
  const mult = TABLE_SIZE_MULTIPLIERS[clampedSeats] ?? { vpip: 1.0, pfr: 1.0 };

  const rawVpip = (base.vpip + delta.vpip) * mult.vpip;
  const rawPfr = (base.pfr + delta.pfr) * mult.pfr;
  const vpip = Math.max(0.08, Math.min(MAX_SCALED_VPIP, rawVpip));
  const pfr = Math.max(0.04, Math.min(MAX_SCALED_PFR, Math.min(vpip, rawPfr)));
  const threeBetScale = mult.pfr;

  return {
    vpip,
    pfr,
    threeBet: Math.max(
      0.01,
      Math.min(0.28, (base.threeBet + Math.max(0, delta.pfr * 0.3)) * threeBetScale),
    ),
    cbetFlop: clamp01(base.cbetFlop + delta.bluff * 0.25),
    bluffRate: clamp01(base.bluffRate + delta.bluff),
    positionAwareness: base.positionAwareness,
    equityUsage: base.equityUsage,
    trapRate: base.trapRate,
    errorRate: base.errorRate,
    icmAwareness: base.icmAwareness,
    callTendency: delta.call,
  };
}

function sampleArchetype(
  weights: Readonly<Record<BotArchetype, number>>,
  allowManiac: boolean,
  rng: RngProvider,
): BotArchetype {
  let total = 0;
  for (let i = 0; i < ARCHETYPE_ORDER.length; i++) {
    const arch = ARCHETYPE_ORDER[i];
    if (!arch || (!allowManiac && arch === 'Maniac')) continue;
    total += weights[arch];
  }
  if (total <= 0) {
    return 'Tight-Aggressive';
  }

  const roll = nextFloat(rng) * total;
  let cumulative = 0;
  for (let i = 0; i < ARCHETYPE_ORDER.length; i++) {
    const arch = ARCHETYPE_ORDER[i];
    if (!arch || (!allowManiac && arch === 'Maniac')) continue;
    cumulative += weights[arch];
    if (roll <= cumulative) {
      return arch;
    }
  }
  return 'Tight-Aggressive';
}

/**
 * Selects `count` (1..5) unique canonical bots for a room difficulty tier,
 * weighted by TIER_ARCHETYPE_WEIGHTS and guaranteeing at most 1 Maniac per table.
 */
export function selectBotsForRoom(
  difficulty: AiDifficulty,
  count: number,
  rng: RngProvider,
): BotPersona[] {
  if (!Number.isInteger(count) || count < 1 || count > 5) {
    throw new RangeError(`selectBotsForRoom count must be an integer in [1, 5], received ${count}`);
  }

  const tierIndex = AI_DIFFICULTY_ORDER.indexOf(difficulty);
  const weights = TIER_ARCHETYPE_WEIGHTS[difficulty];
  const usedIds = new Set<string>();
  const selected: BotPersona[] = [];
  let hasManiac = false;

  for (let slot = 0; slot < count; slot++) {
    const desiredArchetype = sampleArchetype(weights, !hasManiac, rng);

    const eligibleOfArchetype = CANONICAL_BOTS.filter(
      (b) =>
        !usedIds.has(b.id) &&
        b.archetype === desiredArchetype &&
        tierIndex >= b.minTierIndex &&
        tierIndex <= b.maxTierIndex,
    );

    let pool: BotPersona[] = eligibleOfArchetype;

    if (pool.length === 0) {
      pool = CANONICAL_BOTS.filter((b) => !usedIds.has(b.id) && b.archetype === desiredArchetype);
    }

    if (pool.length === 0) {
      pool = CANONICAL_BOTS.filter(
        (b) =>
          !usedIds.has(b.id) &&
          (b.archetype !== 'Maniac' || !hasManiac) &&
          tierIndex >= b.minTierIndex &&
          tierIndex <= b.maxTierIndex,
      );
    }

    if (pool.length === 0) {
      pool = CANONICAL_BOTS.filter(
        (b) => !usedIds.has(b.id) && (b.archetype !== 'Maniac' || !hasManiac),
      );
    }

    const picked = pool[rng.nextInt(pool.length)];
    if (!picked) {
      throw new Error(`Unable to select bot for difficulty ${difficulty} slot ${slot}`);
    }

    usedIds.add(picked.id);
    if (picked.archetype === 'Maniac') {
      hasManiac = true;
    }
    selected.push(picked);
  }

  return selected;
}
