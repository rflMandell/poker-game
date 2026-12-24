import { describe, expect, it } from 'vitest';

import { getLegalActions } from '../bettingRules';
import { SeededRng } from '../prng';
import {
  applyAction,
  assertChipConservation,
  createTableState,
  rebuySeat,
  startHand,
} from '../tableStateMachine';
import { getBlindLevel } from '../tournamentClock';
import type { TableConfig, TableState } from '../types';

function makeDeckPlayers(
  count: number,
  stack = 1000,
): Array<{ seatIndex: number; playerId: string; stack: number }> {
  return Array.from({ length: count }, (_, seatIndex) => ({
    seatIndex,
    playerId: `p${seatIndex}`,
    stack,
  }));
}

function getSeat(state: TableState, seatIndex: number) {
  const seat = state.seats.find((s) => s.seatIndex === seatIndex);
  if (!seat) {
    throw new Error(`Missing seat ${seatIndex}`);
  }
  return seat;
}

describe('tableStateMachine', () => {
  it('validates createTableState inputs and initializes defaults', () => {
    const config: TableConfig = { mode: 'cash', maxSeats: 6, smallBlind: 5, bigBlind: 10 };
    const state = createTableState(config, makeDeckPlayers(6, 500));

    expect(state.phase).toBe('IDLE');
    expect(state.handNumber).toBe(0);
    expect(state.totalChipsOnTable).toBe(3000);
    expect(state.buttonSeatIndex).toBe(-1);
    expect(state.bbSeatIndex).toBe(-1);
    expect(state.sbSeatIndex).toBeNull();
    expect(state.events).toEqual([]);
    assertChipConservation(state);

    expect(() => createTableState(config, makeDeckPlayers(1))).toThrow();
    expect(() => createTableState(config, makeDeckPlayers(7))).toThrow();
    expect(() =>
      createTableState(config, [
        { seatIndex: 0, playerId: 'a', stack: 100 },
        { seatIndex: 0, playerId: 'b', stack: 100 },
      ]),
    ).toThrow();
    expect(() =>
      createTableState(config, [
        { seatIndex: 0, playerId: 'a', stack: -1 },
        { seatIndex: 1, playerId: 'b', stack: 100 },
      ]),
    ).toThrow();
    expect(() =>
      createTableState({ mode: 'cash', maxSeats: 2, smallBlind: 20, bigBlind: 10 }, [
        { seatIndex: 0, playerId: 'a', stack: 100 },
        { seatIndex: 1, playerId: 'b', stack: 100 },
      ]),
    ).toThrow();
  });

  it('plays a full 6-max hand to showdown with exact burn cards and chip conservation', () => {
    const rng = new SeededRng(42);
    const initial = createTableState(
      { mode: 'cash', maxSeats: 6, smallBlind: 5, bigBlind: 10 },
      makeDeckPlayers(6, 1000),
    );
    const initialSnapshot = JSON.stringify(initial);

    let state = startHand(initial, rng, 42);
    // Original state must remain untouched (immutability).
    expect(JSON.stringify(initial)).toBe(initialSnapshot);
    expect(initial.phase).toBe('IDLE');
    expect(initial.handNumber).toBe(0);
    expect(initial.events).toEqual([]);

    expect(state.phase).toBe('PREFLOP');
    expect(state.buttonSeatIndex).toBe(0);
    expect(state.sbSeatIndex).toBe(1);
    expect(state.bbSeatIndex).toBe(2);
    expect(state.actionSeatIndex).toBe(3); // UTG
    expect(state.deck.cursor).toBe(12); // 6 * 2 hole cards
    assertChipConservation(state);

    // Pre-Flop: everyone calls, BB checks.
    for (let i = 0; i < 5; i++) {
      const actor = state.actionSeatIndex;
      if (actor === null) throw new Error('Expected action seat');
      state = applyAction(state, { type: 'CALL', seatIndex: actor });
      assertChipConservation(state);
    }
    expect(state.phase).toBe('PREFLOP');
    expect(state.actionSeatIndex).toBe(2); // BB option
    state = applyAction(state, { type: 'CHECK', seatIndex: 2 });
    assertChipConservation(state);

    // Flop: 1 burn + 3 cards => cursor = 16.
    expect(state.phase).toBe('FLOP');
    expect(state.communityCards).toHaveLength(3);
    expect(state.deck.cursor).toBe(16);
    expect(state.actionSeatIndex).toBe(1); // SB first post-flop

    for (let i = 0; i < 6; i++) {
      state = applyAction(state, { type: 'CHECK', seatIndex: state.actionSeatIndex! });
      assertChipConservation(state);
    }

    // Turn: 1 burn + 1 card => cursor = 18.
    expect(state.phase).toBe('TURN');
    expect(state.communityCards).toHaveLength(4);
    expect(state.deck.cursor).toBe(18);
    expect(state.actionSeatIndex).toBe(1);

    for (let i = 0; i < 6; i++) {
      state = applyAction(state, { type: 'CHECK', seatIndex: state.actionSeatIndex! });
      assertChipConservation(state);
    }

    // River: 1 burn + 1 card => cursor = 20.
    expect(state.phase).toBe('RIVER');
    expect(state.communityCards).toHaveLength(5);
    expect(state.deck.cursor).toBe(20);
    expect(state.actionSeatIndex).toBe(1);

    for (let i = 0; i < 6; i++) {
      state = applyAction(state, { type: 'CHECK', seatIndex: state.actionSeatIndex! });
      assertChipConservation(state);
    }

    expect(state.phase).toBe('HAND_OVER');
    expect(state.lastHandResult?.wentToShowdown).toBe(true);
    expect(state.events.some((e) => e.type === 'SHOWDOWN_EVALUATED')).toBe(true);
    expect(state.events.some((e) => e.type === 'POT_AWARDED')).toBe(true);
    expect(state.events.some((e) => e.type === 'HAND_COMPLETED')).toBe(true);
    assertChipConservation(state);
  });

  it('enforces Heads-Up (2-max) BTN=SB, deal order (BB then BTN/SB), and action order', () => {
    const rng = new SeededRng(101);
    let state = createTableState(
      { mode: 'cash', maxSeats: 2, smallBlind: 10, bigBlind: 20 },
      makeDeckPlayers(2, 500),
    );
    state = startHand(state, rng, 101);

    expect(state.buttonSeatIndex).toBe(0);
    expect(state.sbSeatIndex).toBe(0);
    expect(state.bbSeatIndex).toBe(1);
    // Pre-flop: BTN/SB acts first.
    expect(state.actionSeatIndex).toBe(0);

    // Deal order: BB gets card[0], BTN gets card[1], BB gets card[2], BTN gets card[3].
    const order = state.deck.shuffledOrder;
    expect(getSeat(state, 1).holeCards).toEqual([order[0], order[2]]);
    expect(getSeat(state, 0).holeCards).toEqual([order[1], order[3]]);

    state = applyAction(state, { type: 'CALL', seatIndex: 0 });
    expect(state.actionSeatIndex).toBe(1); // BB option
    state = applyAction(state, { type: 'CHECK', seatIndex: 1 });

    // Post-flop: BB acts first, BTN/SB acts last.
    expect(state.phase).toBe('FLOP');
    expect(state.actionSeatIndex).toBe(1);
    state = applyAction(state, { type: 'CHECK', seatIndex: 1 });
    expect(state.actionSeatIndex).toBe(0);
    state = applyAction(state, { type: 'CHECK', seatIndex: 0 });
    expect(state.phase).toBe('TURN');
    expect(state.actionSeatIndex).toBe(1);
    assertChipConservation(state);

    // Hand 2 rotates button and BB.
    state = applyAction(state, { type: 'BET', seatIndex: 1, amount: 20 });
    state = applyAction(state, { type: 'FOLD', seatIndex: 0 });
    expect(state.phase).toBe('HAND_OVER');

    state = startHand(state, rng, 102);
    expect(state.buttonSeatIndex).toBe(1);
    expect(state.sbSeatIndex).toBe(1);
    expect(state.bbSeatIndex).toBe(0);
    expect(state.actionSeatIndex).toBe(1);
  });

  it('respects the Big Blind Option when limped around and BB raises', () => {
    let state = createTableState(
      { mode: 'cash', maxSeats: 3, smallBlind: 10, bigBlind: 20 },
      makeDeckPlayers(3, 500),
    );
    state = startHand(state, new SeededRng(7), 7);
    // BTN=0, SB=1, BB=2, action starts at 0.
    state = applyAction(state, { type: 'CALL', seatIndex: 0 });
    state = applyAction(state, { type: 'CALL', seatIndex: 1 });

    // Action must stop at BB with free check and raise option.
    expect(state.phase).toBe('PREFLOP');
    expect(state.actionSeatIndex).toBe(2);
    const bounds = getLegalActions(state, 2);
    expect(bounds.canCheck).toBe(true);
    expect(bounds.canRaise).toBe(true);

    state = applyAction(state, { type: 'RAISE', seatIndex: 2, amount: 60 });
    expect(state.phase).toBe('PREFLOP');
    expect(state.actionSeatIndex).toBe(0);
    assertChipConservation(state);
  });

  it('handles pre-flop walk and post-flop fold win with uncalled bet refund', () => {
    // Pre-flop walk.
    let state = createTableState(
      { mode: 'cash', maxSeats: 2, smallBlind: 10, bigBlind: 20 },
      makeDeckPlayers(2, 200),
    );
    state = startHand(state, new SeededRng(11), 11);
    state = applyAction(state, { type: 'FOLD', seatIndex: 0 });

    expect(state.phase).toBe('HAND_OVER');
    expect(state.lastHandResult?.wentToShowdown).toBe(false);
    expect(getSeat(state, 0).stack).toBe(190);
    expect(getSeat(state, 1).stack).toBe(210);
    expect(state.lastHandResult?.uncalledRefunds[1]).toBe(10);
    expect(state.events.some((e) => e.type === 'UNCALLED_BET_REFUNDED' && e.amount === 10)).toBe(
      true,
    );
    expect(state.events.some((e) => e.type === 'POT_AWARDED' && e.payout.amount === 20)).toBe(true);
    assertChipConservation(state);

    // Post-flop fold win with uncalled bet refund.
    let post = createTableState(
      { mode: 'cash', maxSeats: 2, smallBlind: 10, bigBlind: 20 },
      makeDeckPlayers(2, 500),
    );
    post = startHand(post, new SeededRng(12), 12);
    post = applyAction(post, { type: 'CALL', seatIndex: 0 });
    post = applyAction(post, { type: 'CHECK', seatIndex: 1 });
    post = applyAction(post, { type: 'BET', seatIndex: 1, amount: 100 });
    post = applyAction(post, { type: 'FOLD', seatIndex: 0 });

    expect(post.phase).toBe('HAND_OVER');
    expect(getSeat(post, 0).stack).toBe(480);
    expect(getSeat(post, 1).stack).toBe(520);
    expect(post.lastHandResult?.uncalledRefunds[1]).toBe(100);
    expect(post.events.some((e) => e.type === 'POT_AWARDED' && e.payout.amount === 40)).toBe(true);
    assertChipConservation(post);
  });

  it('applies forward-moving Dead Button after SB elimination and handles 3 -> 2 transition', () => {
    let state = createTableState(
      { mode: 'tournament', maxSeats: 4, smallBlind: 10, bigBlind: 20 },
      [
        { seatIndex: 0, playerId: 'p0', stack: 500 },
        { seatIndex: 1, playerId: 'p1', stack: 500 },
        { seatIndex: 2, playerId: 'p2', stack: 500 },
        { seatIndex: 3, playerId: 'p3', stack: 500 },
      ],
    );
    // Hand 1: BTN=0, SB=1, BB=2. Eliminate SB (seat 1).
    state = startHand(state, new SeededRng(1), 1);
    expect(state.buttonSeatIndex).toBe(0);
    expect(state.sbSeatIndex).toBe(1);
    expect(state.bbSeatIndex).toBe(2);

    // Seat 3 folds, Seat 0 calls, Seat 1 goes all-in, Seat 2 folds, Seat 0 calls.
    state = applyAction(state, { type: 'FOLD', seatIndex: 3 });
    state = applyAction(state, { type: 'RAISE', seatIndex: 0, amount: 500 });
    state = applyAction(state, { type: 'CALL', seatIndex: 1 });
    state = applyAction(state, { type: 'FOLD', seatIndex: 2 });

    // Only test dead button cleanly by directly checking seat 1 busted or forcing elimination state.
    const bustedSeat1State: TableState = {
      ...state,
      phase: 'HAND_OVER',
      seats: state.seats.map((s) =>
        s.seatIndex === 1
          ? { ...s, stack: 0, status: 'BUSTED', streetCommitted: 0, totalCommitted: 0 }
          : { ...s, stack: s.seatIndex === 0 ? 1000 : 500, streetCommitted: 0, totalCommitted: 0 },
      ),
      pots: [],
      buttonSeatIndex: 0,
      sbSeatIndex: 1,
      bbSeatIndex: 2,
    };

    const hand2 = startHand(bustedSeat1State, new SeededRng(2), 2);
    // Forward-moving dead button: BB advances to 3, SB is 2 (prev BB), BTN stays dead at 1 (prev SB).
    expect(hand2.bbSeatIndex).toBe(3);
    expect(hand2.sbSeatIndex).toBe(2);
    expect(hand2.buttonSeatIndex).toBe(1);

    // 3 -> 2 transition: eliminate seat 2 (current SB). Remaining seats: 0 and 3.
    const bustedSeat2State: TableState = {
      ...hand2,
      phase: 'HAND_OVER',
      seats: hand2.seats.map((s) =>
        s.seatIndex === 2
          ? { ...s, stack: 0, status: 'BUSTED', streetCommitted: 0, totalCommitted: 0 }
          : { ...s, streetCommitted: 0, totalCommitted: 0 },
      ),
      pots: [],
    };
    const hand3 = startHand(bustedSeat2State, new SeededRng(3), 3);
    // HU: next eligible after prev BB (3) is 0 -> new BB=0, new BTN/SB=3.
    expect(hand3.bbSeatIndex).toBe(0);
    expect(hand3.buttonSeatIndex).toBe(3);
    expect(hand3.sbSeatIndex).toBe(3);
  });

  it('preserves currentBet = bigBlind when BB posts all-in for less than bigBlind', () => {
    let state = createTableState({ mode: 'cash', maxSeats: 3, smallBlind: 10, bigBlind: 20 }, [
      { seatIndex: 0, playerId: 'btn', stack: 500 },
      { seatIndex: 1, playerId: 'sb', stack: 500 },
      { seatIndex: 2, playerId: 'bb', stack: 7 },
    ]);
    state = startHand(state, new SeededRng(55), 55);

    expect(state.phase).toBe('PREFLOP');
    expect(getSeat(state, 2).allIn).toBe(true);
    expect(getSeat(state, 2).streetCommitted).toBe(7);
    expect(state.currentBet).toBe(20);
    expect(state.lastFullRaiseIncrement).toBe(20);
    expect(state.fullRaiseGeneration).toBe(1);
    expect(getLegalActions(state, 0).toCall).toBe(20);
    expect(getLegalActions(state, 0).minRaiseTo).toBe(40);
    assertChipConservation(state);
  });

  it('does not reopen raising on a short all-in for players who already acted', () => {
    let state = createTableState({ mode: 'cash', maxSeats: 4, smallBlind: 50, bigBlind: 100 }, [
      { seatIndex: 0, playerId: 'd', stack: 1000 }, // BTN (acts last post-flop, hasn't acted yet)
      { seatIndex: 1, playerId: 'a', stack: 1000 }, // SB (acts 1st)
      { seatIndex: 2, playerId: 'b', stack: 1000 }, // BB (acts 2nd)
      { seatIndex: 3, playerId: 'c', stack: 380 }, // CO (acts 3rd, 280 behind on flop)
    ]);
    state = startHand(state, new SeededRng(99), 99);
    // Pre-flop: limp to flop so CO(380) has 280 behind.
    state = applyAction(state, { type: 'CALL', seatIndex: 3 });
    state = applyAction(state, { type: 'CALL', seatIndex: 0 });
    state = applyAction(state, { type: 'CALL', seatIndex: 1 });
    state = applyAction(state, { type: 'CHECK', seatIndex: 2 });

    expect(state.phase).toBe('FLOP');
    state = applyAction(state, { type: 'BET', seatIndex: 1, amount: 200 }); // A bets 200
    state = applyAction(state, { type: 'CALL', seatIndex: 2 }); // B calls 200
    state = applyAction(state, { type: 'ALL_IN', seatIndex: 3 }); // C short all-in to 280 (+80 < 200)

    expect(state.currentBet).toBe(280);
    expect(state.lastFullRaiseIncrement).toBe(200);

    // D (seat 0) has NOT acted since A's bet -> D CAN still raise to >= 480.
    expect(state.actionSeatIndex).toBe(0);
    const dBounds = getLegalActions(state, 0);
    expect(dBounds.canRaise).toBe(true);
    expect(dBounds.minRaiseTo).toBe(480);

    state = applyAction(state, { type: 'CALL', seatIndex: 0 }); // D calls 280

    // Action returns to A (seat 1) who already acted in this generation -> CANNOT raise!
    expect(state.actionSeatIndex).toBe(1);
    const aBounds = getLegalActions(state, 1);
    expect(aBounds.toCall).toBe(80);
    expect(aBounds.canCall).toBe(true);
    expect(aBounds.canRaise).toBe(false);

    state = applyAction(state, { type: 'CALL', seatIndex: 1 });
    // Action returns to B (seat 2) -> also CANNOT raise!
    expect(state.actionSeatIndex).toBe(2);
    const bBounds = getLegalActions(state, 2);
    expect(bBounds.toCall).toBe(80);
    expect(bBounds.canRaise).toBe(false);
    assertChipConservation(state);
  });

  it('runs out pre-flop and flop all-ins with burn cards and settles showdown', () => {
    // Pre-flop all-in runout.
    let pre = createTableState(
      { mode: 'cash', maxSeats: 2, smallBlind: 10, bigBlind: 20 },
      makeDeckPlayers(2, 500),
    );
    pre = startHand(pre, new SeededRng(33), 33);
    pre = applyAction(pre, { type: 'ALL_IN', seatIndex: 0 });
    pre = applyAction(pre, { type: 'CALL', seatIndex: 1 });

    expect(pre.phase).toBe('HAND_OVER');
    expect(pre.communityCards).toHaveLength(5);
    expect(pre.deck.cursor).toBe(12); // 4 hole + 3 burn + 5 board = 12
    expect(
      pre.events.some((e) => e.type === 'ALL_IN_RUNOUT_STARTED' && e.fromStreet === 'PREFLOP'),
    ).toBe(true);
    expect(pre.lastHandResult?.wentToShowdown).toBe(true);
    assertChipConservation(pre);

    // Flop all-in runout.
    let flop = createTableState(
      { mode: 'cash', maxSeats: 2, smallBlind: 10, bigBlind: 20 },
      makeDeckPlayers(2, 500),
    );
    flop = startHand(flop, new SeededRng(34), 34);
    flop = applyAction(flop, { type: 'CALL', seatIndex: 0 });
    flop = applyAction(flop, { type: 'CHECK', seatIndex: 1 });
    expect(flop.phase).toBe('FLOP');

    flop = applyAction(flop, { type: 'ALL_IN', seatIndex: 1 });
    flop = applyAction(flop, { type: 'CALL', seatIndex: 0 });

    expect(flop.phase).toBe('HAND_OVER');
    expect(flop.communityCards).toHaveLength(5);
    expect(flop.deck.cursor).toBe(12);
    expect(
      flop.events.some((e) => e.type === 'ALL_IN_RUNOUT_STARTED' && e.fromStreet === 'FLOP'),
    ).toBe(true);
    assertChipConservation(flop);
  });

  it('plays a full Sit & Go tournament to TOURNAMENT_END with blind level increases every 6 hands', () => {
    const rng = new SeededRng(2026);
    let state = createTableState(
      { mode: 'tournament', maxSeats: 4, smallBlind: 10, bigBlind: 20, handsPerBlindLevel: 6 },
      makeDeckPlayers(4, 150),
    );

    let sawBlindLevelUp = false;
    let handCount = 0;

    while (state.phase !== 'TOURNAMENT_END' && handCount < 200) {
      state = startHand(state, rng, handCount + 1);
      handCount += 1;
      assertChipConservation(state);

      if (state.events.some((e) => e.type === 'BLINDS_LEVEL_UP')) {
        sawBlindLevelUp = true;
        const expected = getBlindLevel(state.blindLevelIndex);
        expect(state.config.smallBlind).toBe(expected.smallBlind);
        expect(state.config.bigBlind).toBe(expected.bigBlind);
      }

      while (state.phase !== 'HAND_OVER' && state.phase !== 'TOURNAMENT_END') {
        const seatIndex = state.actionSeatIndex;
        if (seatIndex === null) {
          throw new Error(`Expected action seat during phase ${state.phase}`);
        }
        const bounds = getLegalActions(state, seatIndex);
        const choice = rng.nextInt(10);
        if (bounds.canAllIn && choice === 0) {
          state = applyAction(state, { type: 'ALL_IN', seatIndex });
        } else if (bounds.canCall) {
          state = applyAction(state, { type: 'CALL', seatIndex });
        } else if (bounds.canCheck) {
          state = applyAction(state, { type: 'CHECK', seatIndex });
        } else {
          state = applyAction(state, { type: 'FOLD', seatIndex });
        }
        assertChipConservation(state);
      }
    }

    expect(state.phase).toBe('TOURNAMENT_END');
    expect(sawBlindLevelUp || state.handNumber <= 6).toBe(true);
    const finished = state.events.find((e) => e.type === 'TOURNAMENT_FINISHED');
    expect(finished).toBeDefined();
    if (finished && finished.type === 'TOURNAMENT_FINISHED') {
      expect(finished.placements).toHaveLength(4);
      expect(new Set(finished.placements).size).toBe(4);
      const winnerSeat = finished.placements[0];
      expect(winnerSeat).toBeDefined();
      expect(getSeat(state, winnerSeat!).stack).toBe(600);
    }
    assertChipConservation(state);
  });

  it('breaks simultaneous elimination ties by startingHandStack ascending', () => {
    // Craft a deterministic showdown where two short stacks bust simultaneously against the chip leader.
    let found = false;
    for (let seed = 1; seed < 500 && !found; seed++) {
      let state = createTableState(
        { mode: 'tournament', maxSeats: 3, smallBlind: 10, bigBlind: 20 },
        [
          { seatIndex: 0, playerId: 'leader', stack: 1000 },
          { seatIndex: 1, playerId: 'shortHigh', stack: 120 },
          { seatIndex: 2, playerId: 'shortLow', stack: 60 },
        ],
      );
      state = startHand(state, new SeededRng(seed), seed);
      // Everyone goes all-in pre-flop.
      while (state.phase === 'PREFLOP') {
        const seatIndex = state.actionSeatIndex;
        if (seatIndex === null) break;
        const bounds = getLegalActions(state, seatIndex);
        if (bounds.canAllIn) {
          state = applyAction(state, { type: 'ALL_IN', seatIndex });
        } else if (bounds.canCall) {
          state = applyAction(state, { type: 'CALL', seatIndex });
        } else {
          state = applyAction(state, { type: 'CHECK', seatIndex });
        }
      }

      if (state.lastHandResult?.eliminatedSeats.length === 2) {
        // Seat 2 started with 60 (< 120), so seat 2 is eliminated FIRST (3rd place),
        // and seat 1 (2nd place) is eliminated SECOND.
        expect(state.lastHandResult.eliminatedSeats).toEqual([2, 1]);
        expect(state.eliminationsOrder).toEqual([2, 1]);
        expect(state.phase).toBe('TOURNAMENT_END');
        const finished = state.events.find((e) => e.type === 'TOURNAMENT_FINISHED');
        expect(finished).toEqual({ type: 'TOURNAMENT_FINISHED', placements: [0, 1, 2] });
        assertChipConservation(state);
        found = true;
      }
    }
    expect(found).toBe(true);
  });

  it('supports cash game rebuySeat between hands and updates totalChipsOnTable', () => {
    let state = createTableState({ mode: 'cash', maxSeats: 2, smallBlind: 10, bigBlind: 20 }, [
      { seatIndex: 0, playerId: 'p0', stack: 500 },
      { seatIndex: 1, playerId: 'p1', stack: 0 },
    ]);
    expect(getSeat(state, 1).status).toBe('BUSTED');
    state = rebuySeat(state, 1, 500);
    expect(getSeat(state, 1).status).toBe('ACTIVE');
    expect(getSeat(state, 1).stack).toBe(500);
    expect(state.totalChipsOnTable).toBe(1000);
    assertChipConservation(state);

    expect(() => rebuySeat(state, 1, 0)).toThrow();
    expect(() => rebuySeat(state, 1, 10.5)).toThrow();
  });
});
