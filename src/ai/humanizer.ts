/**
 * Think-time humanization using smooth triangular distribution (u1 + u2) / 2.
 * Ranges follow docs/03-ia-bots-e-progressao.md Section 5.1.
 */

import type { RngProvider } from '@engine/types';
import type { BotSpeedSetting, DecisionComplexity } from './types';

interface ThinkRange {
  readonly minMs: number;
  readonly maxMs: number;
}

const NORMAL_THINK_RANGES: Readonly<Record<DecisionComplexity, ThinkRange>> = {
  trivial: { minMs: 350, maxMs: 600 },
  routine: { minMs: 550, maxMs: 950 },
  standard: { minMs: 700, maxMs: 1200 },
  complex: { minMs: 1100, maxMs: 1850 },
};

const FAST_FLOOR_MS = 200;
const INSTANT_RANGE: ThinkRange = { minMs: 40, maxMs: 80 };

function sampleTriangular(minMs: number, maxMs: number, rng: RngProvider): number {
  const u1 = rng.nextInt(1_000_000) / 1_000_000;
  const u2 = rng.nextInt(1_000_000) / 1_000_000;
  const t = (u1 + u2) * 0.5;
  return Math.round(minMs + t * (maxMs - minMs));
}

export function computeThinkTimeMs(
  complexity: DecisionComplexity,
  speedSetting: BotSpeedSetting,
  rng: RngProvider,
): number {
  if (speedSetting === 'instant') {
    return sampleTriangular(INSTANT_RANGE.minMs, INSTANT_RANGE.maxMs, rng);
  }

  const range = NORMAL_THINK_RANGES[complexity];
  const normalMs = sampleTriangular(range.minMs, range.maxMs, rng);

  if (speedSetting === 'fast') {
    return Math.max(FAST_FLOOR_MS, Math.round(normalMs * 0.5));
  }

  return normalMs;
}
