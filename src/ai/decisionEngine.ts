/**
 * Core offline decision engine for Suited Poker bots.
 * Enforces strict information isolation via deeply frozen BotObservationView.
 */

import { getLegalActions } from '@engine/bettingRules';
import type {
  CardId,
  PlayerActionCommand,
  RngProvider,
  StreetName,
  TableState,
} from '@engine/types';
import {
  buildFourBetOrShoveAction,
  buildIsoRaiseAction,
  buildOpenRaiseAction,
  buildPostflopBetAction,
  buildPostflopRaiseAction,
  buildRiverBetAction,
  buildThreeBetAction,
  clampActionToBounds,
} from './betSizing';
import { computeThinkTimeMs } from './humanizer';
import {
  evaluateBoardTexture,
  evaluateDrawProfile,
  evaluateMadeHandTier,
  estimatePostflopEquity,
} from './postflopEvaluator';
import {
  detectPreflopContext,
  evaluatePushFoldShove,
  getPositionFactor,
  getPreflopHandStrength,
} from './preflopRanges';
import { getEffectiveBotParams } from './profiles';
import type {
  AiDifficulty,
  BotDecisionResult,
  BotObservationContext,
  BotObservationView,
  BotPersona,
  DecisionComplexity,
  EffectiveBotParams,
  PublicSeatObservation,
} from './types';

function nextFloat(rng: RngProvider): number {
  return rng.nextInt(1_000_000) / 1_000_000;
}

function getActingSeat(obs: BotObservationView): PublicSeatObservation | undefined {
  for (let i = 0; i < obs.seats.length; i++) {
    const s = obs.seats[i];
    if (s && s.seatIndex === obs.actingSeatIndex) return s;
  }
  return undefined;
}

function countActiveInHand(obs: BotObservationView): number {
  let count = 0;
  for (let i = 0; i < obs.seats.length; i++) {
    const s = obs.seats[i];
    if (s && s.status === 'ACTIVE' && !s.folded) count++;
  }
  return count;
}

function countActiveAtTable(obs: BotObservationView): number {
  let count = 0;
  for (let i = 0; i < obs.seats.length; i++) {
    const s = obs.seats[i];
    if (s && s.status === 'ACTIVE') count++;
  }
  return count;
}

function countLimpers(obs: BotObservationView): number {
  let count = 0;
  for (let i = 0; i < obs.seats.length; i++) {
    const s = obs.seats[i];
    if (!s || s.folded || s.seatIndex === obs.actingSeatIndex) continue;
    if (s.seatIndex === obs.bbSeatIndex) continue;
    if (s.hasActedThisStreet && s.streetCommitted >= obs.bigBlind) {
      count++;
    }
  }
  return count;
}

/**
 * Projects a strictly sanitized, deeply frozen BotObservationView for the acting bot.
 * Opponents' holeCards, deck order, and engine internals are mathematically excluded.
 */
export function buildBotObservation(
  state: TableState,
  seatIndex: number,
  persona: BotPersona,
  context: BotObservationContext,
): BotObservationView {
  const actingSeat = state.seats.find((s) => s.seatIndex === seatIndex);
  if (!actingSeat) {
    throw new Error(`Seat ${seatIndex} not found in table state`);
  }
  if (!actingSeat.holeCards) {
    throw new Error(`Seat ${seatIndex} has no hole cards to observe`);
  }

  let potTotal = 0;
  let aliveTournamentPlayers = 0;
  const publicSeats: PublicSeatObservation[] = new Array(state.seats.length);

  for (let i = 0; i < state.seats.length; i++) {
    const s = state.seats[i]!;
    potTotal += s.totalCommitted;
    if (s.status === 'ACTIVE') aliveTournamentPlayers++;
    const pub: PublicSeatObservation = {
      seatIndex: s.seatIndex,
      playerId: s.playerId,
      stack: s.stack,
      startingHandStack: s.startingHandStack,
      status: s.status,
      streetCommitted: s.streetCommitted,
      totalCommitted: s.totalCommitted,
      folded: s.folded,
      allIn: s.allIn,
      hasActedThisStreet: s.hasActedThisStreet,
    };
    publicSeats[i] = Object.freeze(pub);
  }

  const bounds = Object.freeze(getLegalActions(state, seatIndex));
  const communityCards = Object.freeze([...state.communityCards]);
  const holeCards = Object.freeze([actingSeat.holeCards[0], actingSeat.holeCards[1]]) as readonly [
    CardId,
    CardId,
  ];
  const frozenPersona = Object.freeze({ ...persona });

  const view: BotObservationView = {
    mode: state.config.mode,
    maxSeats: state.config.maxSeats,
    phase: state.phase,
    handNumber: state.handNumber,
    smallBlind: state.config.smallBlind,
    bigBlind: state.config.bigBlind,
    buttonSeatIndex: state.buttonSeatIndex,
    sbSeatIndex: state.sbSeatIndex,
    bbSeatIndex: state.bbSeatIndex,
    actingSeatIndex: seatIndex,
    communityCards,
    potTotal,
    currentBet: state.currentBet,
    lastFullRaiseIncrement: state.lastFullRaiseIncrement,
    seats: Object.freeze(publicSeats),
    holeCards,
    bounds,
    isPreflopAggressor: context.isPreflopAggressor,
    preflopRaiseCount: context.preflopRaiseCount,
    aliveTournamentPlayers,
    speedSetting: context.speedSetting,
    botPersona: frozenPersona,
  };

  return Object.freeze(view);
}

interface RawDecision {
  command: PlayerActionCommand;
  complexity: DecisionComplexity;
}

function decideBubbleFactor(obs: BotObservationView, icmAwareness: number): number {
  if (obs.mode !== 'tournament' || obs.aliveTournamentPlayers !== 3 || icmAwareness <= 0) {
    return 1.0;
  }

  const acting = getActingSeat(obs);
  if (!acting) return 1.0;

  let maxOpponentStack = 0;
  for (let i = 0; i < obs.seats.length; i++) {
    const s = obs.seats[i];
    if (!s || s.status !== 'ACTIVE' || s.seatIndex === obs.actingSeatIndex) continue;
    if (s.stack > maxOpponentStack) maxOpponentStack = s.stack;
  }

  if (acting.stack >= maxOpponentStack) {
    // Chip leader applies pressure (-15% restriction at full awareness).
    return 1.0 - 0.15 * icmAwareness;
  }
  // Short/medium stack on the bubble plays tighter (1.25..1.45 scaled by icmAwareness).
  const stackRatio = maxOpponentStack > 0 ? acting.stack / maxOpponentStack : 1;
  const rawBubble = stackRatio <= 0.45 ? 1.45 : 1.28;
  return 1.0 + (rawBubble - 1.0) * icmAwareness;
}

function decidePreflop(
  obs: BotObservationView,
  params: EffectiveBotParams,
  difficulty: AiDifficulty,
  bubbleFactor: number,
  rng: RngProvider,
): RawDecision {
  const seat = obs.actingSeatIndex;
  const bounds = obs.bounds;
  const strength = getPreflopHandStrength(obs.holeCards[0], obs.holeCards[1]);
  const posFactor = getPositionFactor(obs);
  const context = detectPreflopContext(obs);
  const actingSeat = getActingSeat(obs);
  const stackBB = actingSeat ? actingSeat.stack / Math.max(1, obs.bigBlind) : 20;
  const inPosition = posFactor >= 0.15;

  // Map VPIP/PFR targets into hand-strength thresholds (0..100).
  const vpipThreshold = 100 - params.vpip * 92;
  const pfrThreshold = 100 - params.pfr * 88;
  const posShift = posFactor * 16 * params.positionAwareness;
  const bubbleShift = (bubbleFactor - 1.0) * 24;

  // Stage 0: SNG Push/Fold zone (<= 12 BB).
  if (obs.mode === 'tournament' && stackBB <= 12 && difficulty !== 'Rookie') {
    const facingAllIn =
      context === 'THREE_BET_PLUS' || bounds.toCall >= (actingSeat?.stack ?? 0) * 0.6;
    const adjustedHandStrength = strength - bubbleShift;
    const shove = evaluatePushFoldShove(
      adjustedHandStrength,
      stackBB,
      posFactor,
      params.icmAwareness,
    );
    if (shove && bounds.canAllIn) {
      return {
        command: { type: 'ALL_IN', seatIndex: seat },
        complexity: facingAllIn ? 'complex' : 'standard',
      };
    }
    if (bounds.canCheck) {
      return { command: { type: 'CHECK', seatIndex: seat }, complexity: 'routine' };
    }
    if (bounds.canFold) {
      return { command: { type: 'FOLD', seatIndex: seat }, complexity: 'trivial' };
    }
  }

  const openThreshold = pfrThreshold - posShift + bubbleShift;
  const limpThreshold = vpipThreshold - posShift * 0.6 + bubbleShift;

  if (context === 'UNOPENED') {
    if (bounds.canCheck) {
      // BB option with no raise.
      if (strength >= openThreshold + 6 && bounds.canRaise) {
        return {
          command: buildOpenRaiseAction(obs, posFactor, difficulty, rng),
          complexity: 'standard',
        };
      }
      return { command: { type: 'CHECK', seatIndex: seat }, complexity: 'routine' };
    }

    if (strength >= openThreshold && bounds.canRaise) {
      return {
        command: buildOpenRaiseAction(obs, posFactor, difficulty, rng),
        complexity: 'standard',
      };
    }
    if (strength >= limpThreshold && bounds.canCall) {
      // Rookies/Casuals limp frequently; higher tiers mostly raise or fold.
      const limpProb = difficulty === 'Rookie' ? 0.85 : difficulty === 'Casual' ? 0.65 : 0.28;
      if (nextFloat(rng) < limpProb + Math.max(0, params.callTendency * 0.5)) {
        return { command: { type: 'CALL', seatIndex: seat }, complexity: 'routine' };
      }
    }
    return {
      command: bounds.canFold
        ? { type: 'FOLD', seatIndex: seat }
        : { type: 'CHECK', seatIndex: seat },
      complexity: 'trivial',
    };
  }

  if (context === 'LIMPERS') {
    const limpers = countLimpers(obs);
    if (strength >= openThreshold - 2 && bounds.canRaise) {
      return {
        command: buildIsoRaiseAction(obs, limpers, difficulty, rng),
        complexity: 'standard',
      };
    }
    if (bounds.canCheck) {
      return { command: { type: 'CHECK', seatIndex: seat }, complexity: 'routine' };
    }
    if (strength >= limpThreshold - 4 && bounds.canCall) {
      return { command: { type: 'CALL', seatIndex: seat }, complexity: 'routine' };
    }
    return {
      command: bounds.canFold
        ? { type: 'FOLD', seatIndex: seat }
        : { type: 'CHECK', seatIndex: seat },
      complexity: 'trivial',
    };
  }

  if (context === 'SINGLE_RAISE') {
    const threeBetThreshold = 100 - params.threeBet * 180 + bubbleShift - posShift * 0.35;
    const isBB = seat === obs.bbSeatIndex;
    const potOdds = bounds.toCall / Math.max(1, obs.potTotal + bounds.toCall);
    const callDiscount =
      (isBB ? 10 : 0) + (1 - potOdds) * 8 * params.equityUsage + params.callTendency * 28;
    const callThreshold = Math.max(
      32,
      vpipThreshold + 4 - callDiscount - posShift * 0.4 + bubbleShift,
    );

    if (strength >= threeBetThreshold && bounds.canRaise) {
      // Occasional slow-call trap with premiums at higher tiers.
      if (strength >= 94 && nextFloat(rng) < params.trapRate * 0.5 && bounds.canCall) {
        return { command: { type: 'CALL', seatIndex: seat }, complexity: 'complex' };
      }
      return {
        command: buildThreeBetAction(obs, inPosition, rng),
        complexity: 'standard',
      };
    }
    if (strength >= callThreshold && bounds.canCall) {
      return { command: { type: 'CALL', seatIndex: seat }, complexity: 'routine' };
    }
    return {
      command: bounds.canFold
        ? { type: 'FOLD', seatIndex: seat }
        : { type: 'CHECK', seatIndex: seat },
      complexity: strength >= callThreshold - 10 ? 'routine' : 'trivial',
    };
  }

  // THREE_BET_PLUS
  const fourBetThreshold = 86 + bubbleShift * 0.5;
  const continueCallThreshold = Math.max(66, 79 - params.callTendency * 18 + bubbleShift * 0.8);
  if (strength >= fourBetThreshold && (bounds.canRaise || bounds.canAllIn)) {
    if (strength >= 96 && nextFloat(rng) < params.trapRate * 0.4 && bounds.canCall) {
      return { command: { type: 'CALL', seatIndex: seat }, complexity: 'complex' };
    }
    return {
      command: buildFourBetOrShoveAction(obs, rng),
      complexity: 'complex',
    };
  }
  if (strength >= continueCallThreshold && bounds.canCall) {
    return { command: { type: 'CALL', seatIndex: seat }, complexity: 'complex' };
  }
  return {
    command: bounds.canFold
      ? { type: 'FOLD', seatIndex: seat }
      : { type: 'CHECK', seatIndex: seat },
    complexity: bounds.toCall > obs.bigBlind * 6 ? 'complex' : 'trivial',
  };
}

function decidePostflop(
  obs: BotObservationView,
  params: EffectiveBotParams,
  bubbleFactor: number,
  rng: RngProvider,
): RawDecision {
  const seat = obs.actingSeatIndex;
  const bounds = obs.bounds;
  const street = obs.phase as StreetName;
  const numOpponents = Math.max(1, countActiveInHand(obs) - 1);
  const texture = evaluateBoardTexture(obs.communityCards);
  const madeTier = evaluateMadeHandTier(obs.holeCards, obs.communityCards, texture);
  const drawProfile = evaluateDrawProfile(
    obs.holeCards,
    obs.communityCards,
    street,
    numOpponents,
    params.equityUsage,
  );
  const estEquity = estimatePostflopEquity(madeTier, drawProfile, texture, params.equityUsage);
  const potTotal = Math.max(obs.bigBlind, obs.potTotal);

  if (bounds.toCall > 0) {
    const potOdds = bounds.toCall / Math.max(1, potTotal + bounds.toCall);
    const impliedBonus =
      (drawProfile.cleanOuts >= 8 ? 0.08 : drawProfile.cleanOuts >= 4 ? 0.04 : 0) +
      Math.max(0, params.callTendency * 0.25);
    const bubblePenalty = (bubbleFactor - 1.0) * 0.16;
    const isBigBet = bounds.toCall >= potTotal * 0.65;
    const complexity: DecisionComplexity = isBigBet || madeTier >= 4 ? 'complex' : 'standard';

    // Raise / check-raise strong made hands or combo draws aggressively.
    const raiseStrong = madeTier >= 4 && nextFloat(rng) > params.trapRate;
    const raiseCombo =
      drawProfile.isComboDraw &&
      street !== 'RIVER' &&
      nextFloat(rng) < 0.35 + params.bluffRate * 0.5;

    if ((raiseStrong || raiseCombo) && bounds.canRaise) {
      const mult = texture.isWet ? 3.1 : 2.7;
      return {
        command: buildPostflopRaiseAction(obs, mult, rng),
        complexity: 'complex',
      };
    }

    // Call threshold compares equity vs pot odds (+ implied odds, - bubble penalty).
    const requiredEquity = potOdds - impliedBonus * params.equityUsage + bubblePenalty;
    if (estEquity >= requiredEquity && bounds.canCall) {
      return {
        command: { type: 'CALL', seatIndex: seat },
        complexity: madeTier >= 2 ? 'routine' : complexity,
      };
    }

    // Loose-passive calling stations occasionally peel with weak pairs/draws.
    if (
      madeTier >= 1 &&
      params.callTendency > 0.1 &&
      nextFloat(rng) < params.callTendency * 0.6 &&
      bounds.canCall
    ) {
      return { command: { type: 'CALL', seatIndex: seat }, complexity: 'routine' };
    }

    return {
      command: bounds.canFold
        ? { type: 'FOLD', seatIndex: seat }
        : { type: 'CHECK', seatIndex: seat },
      complexity: isBigBet ? 'complex' : 'trivial',
    };
  }

  // Facing check / first to act (toCall === 0).
  // Slowplay / trap monster hands on dry boards.
  if (madeTier >= 4 && texture.isDry && nextFloat(rng) < params.trapRate && bounds.canCheck) {
    return { command: { type: 'CHECK', seatIndex: seat }, complexity: 'standard' };
  }

  if (street === 'FLOP') {
    const cbetBase = params.cbetFlop + (texture.isDry ? 0.12 : texture.isWet ? -0.06 : 0);
    const shouldCbet =
      obs.isPreflopAggressor &&
      (madeTier >= 3 || drawProfile.cleanOuts >= 4 || nextFloat(rng) < cbetBase);

    const shouldLead =
      !obs.isPreflopAggressor &&
      (madeTier >= 3 || (drawProfile.isComboDraw && nextFloat(rng) < 0.45 + params.bluffRate));

    if ((shouldCbet || shouldLead) && bounds.canBet) {
      const sizing = texture.isDry ? 0.35 : texture.isWet ? 0.7 : 0.52;
      return {
        command: buildPostflopBetAction(obs, sizing, rng),
        complexity: 'standard',
      };
    }

    return { command: { type: 'CHECK', seatIndex: seat }, complexity: 'routine' };
  }

  if (street === 'TURN') {
    const shouldBarrel =
      madeTier >= 3 ||
      (drawProfile.isComboDraw && nextFloat(rng) < 0.6 + params.bluffRate * 0.4) ||
      (obs.isPreflopAggressor &&
        madeTier === 0 &&
        drawProfile.cleanOuts >= 4 &&
        nextFloat(rng) < params.bluffRate);

    if (shouldBarrel && bounds.canBet) {
      const sizing = texture.isWet ? 0.68 : 0.55;
      return {
        command: buildPostflopBetAction(obs, sizing, rng),
        complexity: 'standard',
      };
    }
    return { command: { type: 'CHECK', seatIndex: seat }, complexity: 'routine' };
  }

  // RIVER: polarize value (Tier >= 3 strong / Tier >= 4) and bluffs (air/missed draws), check Tier 1-2.
  if (madeTier >= 4 && bounds.canBet) {
    return {
      command: buildRiverBetAction(obs, true, true, rng),
      complexity: 'complex',
    };
  }
  if (madeTier === 3 && bounds.canBet && nextFloat(rng) < 0.72) {
    return {
      command: buildRiverBetAction(obs, true, false, rng),
      complexity: 'standard',
    };
  }
  if (madeTier === 0 && bounds.canBet && nextFloat(rng) < params.bluffRate * 0.65) {
    return {
      command: buildRiverBetAction(obs, false, false, rng),
      complexity: 'complex',
    };
  }

  return { command: { type: 'CHECK', seatIndex: seat }, complexity: 'routine' };
}

function applyErrorLayer(
  raw: RawDecision,
  obs: BotObservationView,
  errorRate: number,
  rng: RngProvider,
): RawDecision {
  if (errorRate <= 0 || nextFloat(rng) >= errorRate) {
    return raw;
  }

  const bounds = obs.bounds;
  const seat = obs.actingSeatIndex;
  const roll = nextFloat(rng);

  if (bounds.canCall && raw.command.type === 'FOLD' && roll < 0.6) {
    return { command: { type: 'CALL', seatIndex: seat }, complexity: 'routine' };
  }
  if (bounds.canCheck && raw.command.type === 'BET' && roll < 0.7) {
    return { command: { type: 'CHECK', seatIndex: seat }, complexity: 'routine' };
  }
  if (bounds.canRaise && raw.command.type === 'CALL' && roll < 0.35) {
    return {
      command: {
        type: 'RAISE',
        seatIndex: seat,
        amount: bounds.minRaiseTo,
      },
      complexity: 'standard',
    };
  }
  if (bounds.canBet && raw.command.type === 'CHECK' && roll < 0.35) {
    return {
      command: {
        type: 'BET',
        seatIndex: seat,
        amount: Math.min(bounds.maxBet, Math.max(bounds.minBet, obs.bigBlind)),
      },
      complexity: 'standard',
    };
  }

  return raw;
}

/**
 * Pure, deterministic bot decision function.
 * Never accesses TableState, deck, or opponent hole cards.
 */
export function decideBotAction(
  obs: BotObservationView,
  difficulty: AiDifficulty,
  rng: RngProvider,
): BotDecisionResult {
  const activeAtTable = countActiveAtTable(obs);
  const params = getEffectiveBotParams(difficulty, obs.botPersona.archetype, activeAtTable);
  const bubbleFactor = decideBubbleFactor(obs, params.icmAwareness);

  const baseDecision =
    obs.phase === 'PREFLOP'
      ? decidePreflop(obs, params, difficulty, bubbleFactor, rng)
      : decidePostflop(obs, params, bubbleFactor, rng);

  const withError = applyErrorLayer(baseDecision, obs, params.errorRate, rng);
  const clampedCommand = clampActionToBounds(withError.command, obs.bounds);
  const thinkTimeMs = computeThinkTimeMs(withError.complexity, obs.speedSetting, rng);

  return {
    command: clampedCommand,
    thinkTimeMs,
    complexity: withError.complexity,
  };
}
