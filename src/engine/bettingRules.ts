/**
 * No-Limit Texas Hold'em betting legality rules and TDA Short All-In reopen logic.
 * Pure TypeScript — zero UI, React Native, Expo, or storage dependencies.
 */

import type { LegalActionBounds, PlayerActionCommand, TablePhase, TableState } from './types';

const BETTING_PHASES: ReadonlySet<TablePhase> = new Set<TablePhase>([
  'PREFLOP',
  'FLOP',
  'TURN',
  'RIVER',
]);

/**
 * Determines whether a bet/raise delta constitutes a full raise that reopens betting action.
 * - Opening post-flop bet: full iff `raiseDelta >= bigBlind`.
 * - Subsequent raise: full iff `raiseDelta >= lastFullRaiseIncrement`.
 */
export function isFullRaise(
  raiseDelta: number,
  lastFullRaiseIncrement: number,
  isOpeningBet: boolean,
  bigBlind: number,
): boolean {
  if (isOpeningBet) {
    return raiseDelta >= bigBlind;
  }
  return raiseDelta >= lastFullRaiseIncrement;
}

/**
 * Computes legal actions and exact bet/raise bounds for the specified seat.
 * Throws if `seatIndex` is not present in `state.seats`.
 */
export function getLegalActions(state: TableState, seatIndex: number): LegalActionBounds {
  const seat = state.seats.find((s) => s.seatIndex === seatIndex);
  if (!seat) {
    throw new Error(`Seat ${seatIndex} not found in table state`);
  }

  const isEligible = !seat.folded && !seat.allIn && seat.status === 'ACTIVE';
  const toCall = Math.max(0, state.currentBet - seat.streetCommitted);
  const canCheck = toCall === 0 && isEligible;
  const canFold = toCall > 0 && isEligible;
  const canCall = toCall > 0 && seat.stack > 0 && isEligible;
  const callAmount = Math.min(toCall, seat.stack);
  const totalCommitIfAllIn = seat.streetCommitted + seat.stack;

  let canBet = false;
  let minBet = 0;
  let maxBet = 0;
  let canRaise = false;
  let minRaiseTo = 0;
  let maxRaiseTo = 0;

  if (state.currentBet === 0) {
    // Opening post-flop bet.
    canBet = seat.stack > 0 && isEligible;
    minBet = canBet ? Math.min(state.config.bigBlind, seat.stack) : 0;
    maxBet = canBet ? seat.stack : 0;
    canRaise = false;
    minRaiseTo = 0;
    maxRaiseTo = 0;
  } else {
    // Facing a bet or blind.
    canBet = false;
    minBet = 0;
    maxBet = 0;

    // TDA Short All-In rule: player can raise iff they have not yet acted in the
    // current full-raise generation and can put in strictly more than currentBet.
    canRaise =
      isEligible &&
      seat.actedAtRaiseGeneration < state.fullRaiseGeneration &&
      totalCommitIfAllIn > state.currentBet;

    if (canRaise) {
      const minFullRaiseTo = state.currentBet + state.lastFullRaiseIncrement;
      maxRaiseTo = totalCommitIfAllIn;
      minRaiseTo = maxRaiseTo >= minFullRaiseTo ? minFullRaiseTo : maxRaiseTo;
    }
  }

  const canAllIn =
    seat.stack > 0 && isEligible && (canBet || canRaise || (toCall > 0 && seat.stack <= toCall));
  const allInAmount = totalCommitIfAllIn;

  return {
    seatIndex,
    toCall,
    canFold,
    canCheck,
    canCall,
    callAmount,
    canBet,
    minBet,
    maxBet,
    canRaise,
    minRaiseTo,
    maxRaiseTo,
    canAllIn,
    allInAmount,
  };
}

/**
 * Validates whether a player action command is legal in the current table state.
 */
export function validateAction(
  state: TableState,
  cmd: PlayerActionCommand,
): { valid: true } | { valid: false; reason: string } {
  if (!BETTING_PHASES.has(state.phase)) {
    return { valid: false, reason: `Cannot act during phase ${state.phase}` };
  }

  if (state.actionSeatIndex !== cmd.seatIndex) {
    return {
      valid: false,
      reason: `It is not seat ${cmd.seatIndex}'s turn to act (expected ${state.actionSeatIndex})`,
    };
  }

  const seat = state.seats.find((s) => s.seatIndex === cmd.seatIndex);
  if (!seat) {
    return { valid: false, reason: `Seat ${cmd.seatIndex} not found in table state` };
  }

  const bounds = getLegalActions(state, cmd.seatIndex);

  switch (cmd.type) {
    case 'FOLD':
      return bounds.canFold ? { valid: true } : { valid: false, reason: 'Fold is not legal' };

    case 'CHECK':
      return bounds.canCheck
        ? { valid: true }
        : { valid: false, reason: 'Cannot check when facing a bet' };

    case 'CALL':
      return bounds.canCall ? { valid: true } : { valid: false, reason: 'Call is not legal' };

    case 'BET': {
      if (!bounds.canBet) {
        return { valid: false, reason: 'Bet is not legal' };
      }
      if (cmd.amount === undefined || !Number.isInteger(cmd.amount)) {
        return { valid: false, reason: 'Bet amount must be an integer' };
      }
      if (cmd.amount < bounds.minBet || cmd.amount > bounds.maxBet) {
        return {
          valid: false,
          reason: `Bet amount ${cmd.amount} must be between ${bounds.minBet} and ${bounds.maxBet}`,
        };
      }
      return { valid: true };
    }

    case 'RAISE': {
      if (!bounds.canRaise) {
        return { valid: false, reason: 'Raise is not legal' };
      }
      if (cmd.amount === undefined || !Number.isInteger(cmd.amount)) {
        return { valid: false, reason: 'Raise amount must be an integer' };
      }
      if (cmd.amount < bounds.minRaiseTo || cmd.amount > bounds.maxRaiseTo) {
        return {
          valid: false,
          reason: `Raise amount ${cmd.amount} must be between ${bounds.minRaiseTo} and ${bounds.maxRaiseTo}`,
        };
      }
      return { valid: true };
    }

    case 'ALL_IN':
      return bounds.canAllIn ? { valid: true } : { valid: false, reason: 'All-in is not legal' };

    default:
      return { valid: false, reason: `Unknown action type: ${String(cmd.type)}` };
  }
}
