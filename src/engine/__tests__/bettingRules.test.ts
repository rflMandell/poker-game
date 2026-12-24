import { describe, expect, it } from 'vitest';
import { getLegalActions, isFullRaise, validateAction } from '../bettingRules';
import {
  computeTournamentPayouts,
  DEFAULT_HANDS_PER_BLIND_LEVEL,
  getBlindLevel,
  SNG_BLIND_SCHEDULE,
} from '../tournamentClock';
import type { SeatState, TableState } from '../types';

function makeSeat(overrides: Partial<SeatState> & { seatIndex: number }): SeatState {
  return {
    playerId: `p${overrides.seatIndex}`,
    stack: 1000,
    startingHandStack: 1000,
    status: 'ACTIVE',
    holeCards: null,
    streetCommitted: 0,
    totalCommitted: 0,
    folded: false,
    allIn: false,
    hasActedThisStreet: false,
    actedAtRaiseGeneration: 0,
    ...overrides,
  };
}

function makeTableState(overrides: Partial<TableState> = {}): TableState {
  return {
    schemaVersion: 1,
    config: {
      mode: 'tournament',
      maxSeats: 6,
      smallBlind: 10,
      bigBlind: 20,
      handsPerBlindLevel: 6,
    },
    phase: 'PREFLOP',
    handNumber: 1,
    totalChipsOnTable: 3000,
    seats: [
      makeSeat({ seatIndex: 0, streetCommitted: 0 }),
      makeSeat({ seatIndex: 1, streetCommitted: 10, totalCommitted: 10 }),
      makeSeat({ seatIndex: 2, streetCommitted: 20, totalCommitted: 20 }),
    ],
    buttonSeatIndex: 0,
    sbSeatIndex: 1,
    bbSeatIndex: 2,
    actionSeatIndex: 0,
    deck: { seed: 42, shuffledOrder: [], cursor: 0 },
    communityCards: [],
    pots: [],
    currentBet: 20,
    lastFullRaiseIncrement: 20,
    fullRaiseGeneration: 1,
    blindLevelIndex: 0,
    handsPlayedAtBlindLevel: 0,
    eliminationsOrder: [],
    lastHandResult: null,
    events: [],
    ...overrides,
  };
}

describe('isFullRaise', () => {
  it('checks opening post-flop bets against bigBlind', () => {
    expect(isFullRaise(20, 20, true, 20)).toBe(true);
    expect(isFullRaise(50, 20, true, 20)).toBe(true);
    expect(isFullRaise(19, 20, true, 20)).toBe(false);
  });

  it('checks subsequent raises against lastFullRaiseIncrement', () => {
    expect(isFullRaise(60, 60, false, 20)).toBe(true);
    expect(isFullRaise(100, 60, false, 20)).toBe(true);
    expect(isFullRaise(59, 60, false, 20)).toBe(false);
  });
});

describe('getLegalActions', () => {
  it('computes opening post-flop bet bounds when currentBet is 0', () => {
    const state = makeTableState({
      phase: 'FLOP',
      currentBet: 0,
      lastFullRaiseIncrement: 20,
      seats: [makeSeat({ seatIndex: 0, stack: 500 }), makeSeat({ seatIndex: 1, stack: 15 })],
    });

    const fullBounds = getLegalActions(state, 0);
    expect(fullBounds).toEqual({
      seatIndex: 0,
      toCall: 0,
      canFold: false,
      canCheck: true,
      canCall: false,
      callAmount: 0,
      canBet: true,
      minBet: 20,
      maxBet: 500,
      canRaise: false,
      minRaiseTo: 0,
      maxRaiseTo: 0,
      canAllIn: true,
      allInAmount: 500,
    });

    const shortBounds = getLegalActions(state, 1);
    expect(shortBounds.canBet).toBe(true);
    expect(shortBounds.minBet).toBe(15);
    expect(shortBounds.maxBet).toBe(15);
    expect(shortBounds.allInAmount).toBe(15);
  });

  it('computes min-raise and re-raise bounds correctly', () => {
    // Player 0 raised to 100 (increment 80 over BB 20)
    const state = makeTableState({
      currentBet: 100,
      lastFullRaiseIncrement: 80,
      fullRaiseGeneration: 2,
      actionSeatIndex: 1,
      seats: [
        makeSeat({
          seatIndex: 0,
          stack: 900,
          streetCommitted: 100,
          hasActedThisStreet: true,
          actedAtRaiseGeneration: 2,
        }),
        makeSeat({
          seatIndex: 1,
          stack: 990,
          streetCommitted: 10,
          actedAtRaiseGeneration: 1,
        }),
      ],
    });

    const bounds = getLegalActions(state, 1);
    expect(bounds.toCall).toBe(90);
    expect(bounds.canFold).toBe(true);
    expect(bounds.canCheck).toBe(false);
    expect(bounds.canCall).toBe(true);
    expect(bounds.callAmount).toBe(90);
    expect(bounds.canRaise).toBe(true);
    expect(bounds.minRaiseTo).toBe(180);
    expect(bounds.maxRaiseTo).toBe(1000);
    expect(bounds.allInAmount).toBe(1000);
  });

  it('enforces TDA Short All-In rule: does not reopen for acted player, allows unacted player', () => {
    // Seat 0 bet 100 (gen 1, inc 100). Seat 1 shoved all-in to 140 (short raise +40 < 100).
    // fullRaiseGeneration stays 1. Seat 2 has NOT acted at gen 1 (actedAtRaiseGeneration = 0).
    const state = makeTableState({
      phase: 'FLOP',
      currentBet: 140,
      lastFullRaiseIncrement: 100,
      fullRaiseGeneration: 1,
      seats: [
        makeSeat({
          seatIndex: 0,
          stack: 900,
          streetCommitted: 100,
          hasActedThisStreet: true,
          actedAtRaiseGeneration: 1,
        }),
        makeSeat({
          seatIndex: 1,
          stack: 0,
          streetCommitted: 140,
          allIn: true,
          hasActedThisStreet: true,
          actedAtRaiseGeneration: 1,
        }),
        makeSeat({
          seatIndex: 2,
          stack: 1000,
          streetCommitted: 0,
          hasActedThisStreet: false,
          actedAtRaiseGeneration: 0,
        }),
        makeSeat({
          seatIndex: 3,
          stack: 200,
          streetCommitted: 0,
          hasActedThisStreet: false,
          actedAtRaiseGeneration: 0,
        }),
      ],
    });

    // Seat 0 already acted at fullRaiseGeneration 1 -> cannot raise, can only fold/call
    const actedBounds = getLegalActions(state, 0);
    expect(actedBounds.canRaise).toBe(false);
    expect(actedBounds.minRaiseTo).toBe(0);
    expect(actedBounds.maxRaiseTo).toBe(0);
    expect(actedBounds.canCall).toBe(true);
    expect(actedBounds.callAmount).toBe(40);
    expect(actedBounds.canFold).toBe(true);

    // Seat 2 has not acted at fullRaiseGeneration 1 -> can raise to 140 + 100 = 240
    const unactedBounds = getLegalActions(state, 2);
    expect(unactedBounds.canRaise).toBe(true);
    expect(unactedBounds.minRaiseTo).toBe(240);
    expect(unactedBounds.maxRaiseTo).toBe(1000);

    // Seat 3 has not acted, maxRaiseTo = 200 < 240 -> short all-in raise only (minRaiseTo === maxRaiseTo)
    const unactedShortBounds = getLegalActions(state, 3);
    expect(unactedShortBounds.canRaise).toBe(true);
    expect(unactedShortBounds.minRaiseTo).toBe(200);
    expect(unactedShortBounds.maxRaiseTo).toBe(200);
  });

  it('preserves currentBet = bigBlind when BB posts all-in for less than bigBlind', () => {
    const state = makeTableState({
      phase: 'PREFLOP',
      currentBet: 20,
      lastFullRaiseIncrement: 20,
      fullRaiseGeneration: 1,
      seats: [
        makeSeat({ seatIndex: 0, stack: 500, streetCommitted: 0, actedAtRaiseGeneration: 0 }),
        makeSeat({
          seatIndex: 1,
          stack: 0,
          streetCommitted: 12,
          allIn: true,
          actedAtRaiseGeneration: 0,
        }),
      ],
    });

    const bounds = getLegalActions(state, 0);
    expect(bounds.toCall).toBe(20);
    expect(bounds.callAmount).toBe(20);
    expect(bounds.minRaiseTo).toBe(40);
    expect(bounds.maxRaiseTo).toBe(500);
  });

  it('disables actions for folded, all-in, and non-active seats', () => {
    const state = makeTableState({
      seats: [
        makeSeat({ seatIndex: 0, folded: true }),
        makeSeat({ seatIndex: 1, allIn: true, stack: 0 }),
        makeSeat({ seatIndex: 2, status: 'SITTING_OUT' }),
      ],
    });

    for (const idx of [0, 1, 2]) {
      const b = getLegalActions(state, idx);
      expect(b.canFold).toBe(false);
      expect(b.canCheck).toBe(false);
      expect(b.canCall).toBe(false);
      expect(b.canBet).toBe(false);
      expect(b.canRaise).toBe(false);
      expect(b.canAllIn).toBe(false);
    }
  });

  it('throws a clear error for a missing seat', () => {
    const state = makeTableState();
    expect(() => getLegalActions(state, 99)).toThrow(/seat 99/i);
  });
});

describe('validateAction', () => {
  it('rejects actions outside betting streets or out of turn', () => {
    const showdownState = makeTableState({ phase: 'SHOWDOWN', actionSeatIndex: 0 });
    expect(validateAction(showdownState, { type: 'CHECK', seatIndex: 0 }).valid).toBe(false);

    const wrongTurnState = makeTableState({ phase: 'PREFLOP', actionSeatIndex: 1 });
    expect(validateAction(wrongTurnState, { type: 'CALL', seatIndex: 0 }).valid).toBe(false);
  });

  it('validates BET and RAISE amounts as integers within legal bounds', () => {
    const flopState = makeTableState({
      phase: 'FLOP',
      currentBet: 0,
      lastFullRaiseIncrement: 20,
      actionSeatIndex: 0,
      seats: [makeSeat({ seatIndex: 0, stack: 200 })],
    });

    expect(validateAction(flopState, { type: 'CHECK', seatIndex: 0 })).toEqual({ valid: true });
    expect(validateAction(flopState, { type: 'FOLD', seatIndex: 0 }).valid).toBe(false);
    expect(validateAction(flopState, { type: 'BET', seatIndex: 0, amount: 20 })).toEqual({
      valid: true,
    });
    expect(validateAction(flopState, { type: 'BET', seatIndex: 0, amount: 19 }).valid).toBe(false);
    expect(validateAction(flopState, { type: 'BET', seatIndex: 0, amount: 201 }).valid).toBe(false);
    expect(validateAction(flopState, { type: 'BET', seatIndex: 0, amount: 25.5 }).valid).toBe(
      false,
    );
    expect(validateAction(flopState, { type: 'BET', seatIndex: 0, amount: Number.NaN }).valid).toBe(
      false,
    );
    expect(validateAction(flopState, { type: 'BET', seatIndex: 0 }).valid).toBe(false);

    const facingBetState = makeTableState({
      phase: 'FLOP',
      currentBet: 60,
      lastFullRaiseIncrement: 40,
      fullRaiseGeneration: 1,
      actionSeatIndex: 0,
      seats: [
        makeSeat({ seatIndex: 0, stack: 300, streetCommitted: 20, actedAtRaiseGeneration: 0 }),
      ],
    });

    expect(validateAction(facingBetState, { type: 'RAISE', seatIndex: 0, amount: 100 })).toEqual({
      valid: true,
    });
    expect(validateAction(facingBetState, { type: 'RAISE', seatIndex: 0, amount: 99 }).valid).toBe(
      false,
    );
    expect(validateAction(facingBetState, { type: 'RAISE', seatIndex: 0, amount: 321 }).valid).toBe(
      false,
    );
    expect(
      validateAction(facingBetState, { type: 'RAISE', seatIndex: 0, amount: 100.25 }).valid,
    ).toBe(false);
    expect(validateAction(facingBetState, { type: 'CHECK', seatIndex: 0 }).valid).toBe(false);
    expect(validateAction(facingBetState, { type: 'CALL', seatIndex: 0 })).toEqual({ valid: true });
    expect(validateAction(facingBetState, { type: 'FOLD', seatIndex: 0 })).toEqual({ valid: true });
    expect(validateAction(facingBetState, { type: 'ALL_IN', seatIndex: 0 })).toEqual({
      valid: true,
    });
  });

  it('rejects RAISE when short all-in did not reopen action', () => {
    const state = makeTableState({
      phase: 'FLOP',
      currentBet: 140,
      lastFullRaiseIncrement: 100,
      fullRaiseGeneration: 1,
      actionSeatIndex: 0,
      seats: [
        makeSeat({
          seatIndex: 0,
          stack: 900,
          streetCommitted: 100,
          actedAtRaiseGeneration: 1,
        }),
      ],
    });

    expect(validateAction(state, { type: 'RAISE', seatIndex: 0, amount: 240 }).valid).toBe(false);
    expect(validateAction(state, { type: 'CALL', seatIndex: 0 })).toEqual({ valid: true });
  });
});

describe('tournamentClock', () => {
  it('exposes the default hands per level and SNG blind schedule verbatim', () => {
    expect(DEFAULT_HANDS_PER_BLIND_LEVEL).toBe(6);
    expect(SNG_BLIND_SCHEDULE).toEqual([
      { level: 1, smallBlind: 10, bigBlind: 20 },
      { level: 2, smallBlind: 15, bigBlind: 30 },
      { level: 3, smallBlind: 25, bigBlind: 50 },
      { level: 4, smallBlind: 50, bigBlind: 100 },
      { level: 5, smallBlind: 75, bigBlind: 150 },
      { level: 6, smallBlind: 100, bigBlind: 200 },
      { level: 7, smallBlind: 150, bigBlind: 300 },
      { level: 8, smallBlind: 200, bigBlind: 400 },
      { level: 9, smallBlind: 300, bigBlind: 600 },
    ]);
  });

  it('returns scheduled levels and doubles from 500/1000 starting at index 9', () => {
    expect(getBlindLevel(0)).toEqual({ level: 1, smallBlind: 10, bigBlind: 20 });
    expect(getBlindLevel(8)).toEqual({ level: 9, smallBlind: 300, bigBlind: 600 });
    expect(getBlindLevel(9)).toEqual({ level: 10, smallBlind: 500, bigBlind: 1000 });
    expect(getBlindLevel(10)).toEqual({ level: 11, smallBlind: 1000, bigBlind: 2000 });
    expect(getBlindLevel(11)).toEqual({ level: 12, smallBlind: 2000, bigBlind: 4000 });
  });

  it('computes SNG payouts with exact prize pool conservation', () => {
    expect(computeTournamentPayouts(1000, 2)).toEqual([1000]);
    expect(computeTournamentPayouts(1000, 3)).toEqual([700, 300]);
    expect(computeTournamentPayouts(1001, 4)).toEqual([701, 300]);
    expect(computeTournamentPayouts(1000, 5)).toEqual([650, 350]);
    expect(computeTournamentPayouts(1001, 6)).toEqual([651, 350]);

    for (const players of [2, 3, 4, 5, 6] as const) {
      for (const pool of [100, 333, 1000, 1501]) {
        const payouts = computeTournamentPayouts(pool, players);
        expect(payouts.reduce((a, b) => a + b, 0)).toBe(pool);
      }
    }
  });
});
