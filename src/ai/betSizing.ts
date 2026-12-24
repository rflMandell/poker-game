/**
 * Pure bet-sizing utilities and strict LegalActionBounds clamping.
 * Ensures every command emitted by the AI is mathematically legal.
 */

import type { LegalActionBounds, PlayerActionCommand, RngProvider } from '@engine/types';
import type { AiDifficulty, BotObservationView } from './types';

function nextFloat(rng: RngProvider): number {
  return rng.nextInt(1_000_000) / 1_000_000;
}

export function roundToStep(value: number, step: number): number {
  const safeStep = Math.max(1, Math.round(step));
  const rounded = Math.round(value / safeStep) * safeStep;
  return Math.max(1, rounded);
}

/**
 * Strictly clamps any candidate PlayerActionCommand into LegalActionBounds.
 * Never returns an illegal action type or out-of-range integer amount.
 */
export function clampActionToBounds(
  cmd: PlayerActionCommand,
  bounds: LegalActionBounds,
): PlayerActionCommand {
  const seatIndex = bounds.seatIndex;

  switch (cmd.type) {
    case 'FOLD': {
      if (bounds.canFold) return { type: 'FOLD', seatIndex };
      if (bounds.canCheck) return { type: 'CHECK', seatIndex };
      if (bounds.canCall) return { type: 'CALL', seatIndex };
      if (bounds.canAllIn) return { type: 'ALL_IN', seatIndex };
      return { type: 'CHECK', seatIndex };
    }

    case 'CHECK': {
      if (bounds.canCheck) return { type: 'CHECK', seatIndex };
      if (bounds.canCall) return { type: 'CALL', seatIndex };
      if (bounds.canFold) return { type: 'FOLD', seatIndex };
      if (bounds.canAllIn) return { type: 'ALL_IN', seatIndex };
      return { type: 'FOLD', seatIndex };
    }

    case 'CALL': {
      if (bounds.canCall) return { type: 'CALL', seatIndex };
      if (bounds.canCheck) return { type: 'CHECK', seatIndex };
      if (bounds.canFold) return { type: 'FOLD', seatIndex };
      if (bounds.canAllIn) return { type: 'ALL_IN', seatIndex };
      return { type: 'CHECK', seatIndex };
    }

    case 'BET': {
      if (bounds.canBet) {
        const raw = cmd.amount ?? bounds.minBet;
        const clamped = Math.max(bounds.minBet, Math.min(bounds.maxBet, Math.round(raw)));
        return { type: 'BET', seatIndex, amount: clamped };
      }
      if (bounds.canRaise) {
        const raw = cmd.amount ?? bounds.minRaiseTo;
        const clamped = Math.max(bounds.minRaiseTo, Math.min(bounds.maxRaiseTo, Math.round(raw)));
        return { type: 'RAISE', seatIndex, amount: clamped };
      }
      if (bounds.canAllIn) return { type: 'ALL_IN', seatIndex };
      if (bounds.canCall) return { type: 'CALL', seatIndex };
      if (bounds.canCheck) return { type: 'CHECK', seatIndex };
      return { type: 'FOLD', seatIndex };
    }

    case 'RAISE': {
      if (bounds.canRaise) {
        const raw = cmd.amount ?? bounds.minRaiseTo;
        const clamped = Math.max(bounds.minRaiseTo, Math.min(bounds.maxRaiseTo, Math.round(raw)));
        return { type: 'RAISE', seatIndex, amount: clamped };
      }
      if (bounds.canBet) {
        const raw = cmd.amount ?? bounds.minBet;
        const clamped = Math.max(bounds.minBet, Math.min(bounds.maxBet, Math.round(raw)));
        return { type: 'BET', seatIndex, amount: clamped };
      }
      if (bounds.canAllIn) return { type: 'ALL_IN', seatIndex };
      if (bounds.canCall) return { type: 'CALL', seatIndex };
      if (bounds.canCheck) return { type: 'CHECK', seatIndex };
      return { type: 'FOLD', seatIndex };
    }

    case 'ALL_IN': {
      if (bounds.canAllIn) return { type: 'ALL_IN', seatIndex };
      if (bounds.canRaise) return { type: 'RAISE', seatIndex, amount: bounds.maxRaiseTo };
      if (bounds.canBet) return { type: 'BET', seatIndex, amount: bounds.maxBet };
      if (bounds.canCall) return { type: 'CALL', seatIndex };
      if (bounds.canCheck) return { type: 'CHECK', seatIndex };
      return { type: 'FOLD', seatIndex };
    }

    default: {
      if (bounds.canCheck) return { type: 'CHECK', seatIndex };
      if (bounds.canCall) return { type: 'CALL', seatIndex };
      return { type: 'FOLD', seatIndex };
    }
  }
}

export function buildOpenRaiseAction(
  obs: BotObservationView,
  posFactor: number,
  difficulty: AiDifficulty,
  rng: RngProvider,
): PlayerActionCommand {
  const bb = obs.bigBlind;
  const step = Math.max(1, obs.smallBlind);
  let mult: number;

  if (difficulty === 'Rookie' || difficulty === 'Casual') {
    mult = 3.0 + nextFloat(rng) * 1.0; // 3.0x..4.0x
  } else if (posFactor >= 0.4) {
    mult = 2.2 + nextFloat(rng) * 0.3; // 2.2x..2.5x in CO/BTN
  } else {
    mult = 2.5 + nextFloat(rng) * 0.5; // 2.5x..3.0x in EP/blinds
  }

  const target = roundToStep(bb * mult, step);
  return clampActionToBounds(
    { type: 'RAISE', seatIndex: obs.actingSeatIndex, amount: target },
    obs.bounds,
  );
}

export function buildIsoRaiseAction(
  obs: BotObservationView,
  numLimpers: number,
  difficulty: AiDifficulty,
  rng: RngProvider,
): PlayerActionCommand {
  const bb = obs.bigBlind;
  const step = Math.max(1, obs.smallBlind);
  const jitter = (nextFloat(rng) - 0.5) * 0.4;
  const base = difficulty === 'Rookie' || difficulty === 'Casual' ? 3.5 : 3.0;
  const target = roundToStep(bb * (base + numLimpers + jitter), step);
  return clampActionToBounds(
    { type: 'RAISE', seatIndex: obs.actingSeatIndex, amount: target },
    obs.bounds,
  );
}

export function buildThreeBetAction(
  obs: BotObservationView,
  inPosition: boolean,
  rng: RngProvider,
): PlayerActionCommand {
  const step = Math.max(1, obs.smallBlind);
  const mult = (inPosition ? 3.0 : 3.8) + (nextFloat(rng) - 0.5) * 0.3;
  const target = roundToStep(obs.currentBet * mult, step);
  return clampActionToBounds(
    { type: 'RAISE', seatIndex: obs.actingSeatIndex, amount: target },
    obs.bounds,
  );
}

export function buildFourBetOrShoveAction(
  obs: BotObservationView,
  rng: RngProvider,
): PlayerActionCommand {
  const bounds = obs.bounds;
  const target = roundToStep(
    obs.currentBet * (2.25 + nextFloat(rng) * 0.3),
    Math.max(1, obs.smallBlind),
  );
  if (bounds.canAllIn && bounds.maxRaiseTo > 0 && target >= bounds.maxRaiseTo * 0.55) {
    return clampActionToBounds({ type: 'ALL_IN', seatIndex: obs.actingSeatIndex }, bounds);
  }
  return clampActionToBounds(
    { type: 'RAISE', seatIndex: obs.actingSeatIndex, amount: target },
    bounds,
  );
}

export function buildPostflopBetAction(
  obs: BotObservationView,
  potFraction: number,
  rng: RngProvider,
): PlayerActionCommand {
  const step = Math.max(1, obs.smallBlind);
  const jitter = 0.92 + nextFloat(rng) * 0.16;
  const raw = Math.max(obs.bigBlind, obs.potTotal * potFraction * jitter);
  const target = roundToStep(raw, step);
  return clampActionToBounds(
    { type: 'BET', seatIndex: obs.actingSeatIndex, amount: target },
    obs.bounds,
  );
}

export function buildPostflopRaiseAction(
  obs: BotObservationView,
  multiplier: number,
  rng: RngProvider,
): PlayerActionCommand {
  const step = Math.max(1, obs.smallBlind);
  const jitter = 0.92 + nextFloat(rng) * 0.16;
  const raw = Math.max(
    obs.currentBet + obs.lastFullRaiseIncrement,
    obs.currentBet * multiplier * jitter,
  );
  const target = roundToStep(raw, step);
  return clampActionToBounds(
    { type: 'RAISE', seatIndex: obs.actingSeatIndex, amount: target },
    obs.bounds,
  );
}

export function buildRiverBetAction(
  obs: BotObservationView,
  isValue: boolean,
  isStrong: boolean,
  rng: RngProvider,
): PlayerActionCommand {
  const fraction = isValue ? (isStrong ? 0.72 : 0.45) : 0.65;
  return buildPostflopBetAction(obs, fraction, rng);
}
