import { describe, expect, it } from 'vitest';
import {
  applyAction,
  assertChipConservation,
  createTableState,
  getLegalActions,
  rebuySeat,
  SeededRng,
  startHand,
} from '../index';
import type { MaxSeats, PlayerActionCommand, TableState } from '../types';

const TOTAL_FUZZ_HANDS = 100_000;
const MAX_ACTIONS_PER_HAND = 500;
const BETTING_PHASES = new Set(['PREFLOP', 'FLOP', 'TURN', 'RIVER']);

function pickRandomLegalAction(state: TableState, rng: SeededRng): PlayerActionCommand {
  const seatIndex = state.actionSeatIndex;
  if (seatIndex === null) {
    throw new Error(`Expected active actionSeatIndex in phase ${state.phase}`);
  }

  const bounds = getLegalActions(state, seatIndex);
  const candidates: PlayerActionCommand[] = [];

  if (bounds.canFold) {
    candidates.push({ type: 'FOLD', seatIndex });
  }
  if (bounds.canCheck) {
    candidates.push({ type: 'CHECK', seatIndex });
  }
  if (bounds.canCall) {
    candidates.push({ type: 'CALL', seatIndex });
  }
  if (bounds.canBet) {
    candidates.push({ type: 'BET', seatIndex, amount: bounds.minBet });
    if (bounds.maxBet > bounds.minBet) {
      const mid = bounds.minBet + rng.nextInt(Math.max(1, bounds.maxBet - bounds.minBet + 1));
      candidates.push({ type: 'BET', seatIndex, amount: mid });
    }
  }
  if (bounds.canRaise) {
    candidates.push({ type: 'RAISE', seatIndex, amount: bounds.minRaiseTo });
    if (bounds.maxRaiseTo > bounds.minRaiseTo) {
      const span = bounds.maxRaiseTo - bounds.minRaiseTo;
      // Bias toward a mix of small raises (to exercise min-raise/re-raises) and big raises
      const raiseOffset =
        rng.nextInt(2) === 0 ? rng.nextInt(Math.min(span, 200) + 1) : rng.nextInt(span + 1);
      candidates.push({ type: 'RAISE', seatIndex, amount: bounds.minRaiseTo + raiseOffset });
    }
  }
  if (bounds.canAllIn) {
    candidates.push({ type: 'ALL_IN', seatIndex });
  }

  if (candidates.length === 0) {
    throw new Error(
      `No legal actions available for seat ${seatIndex} in phase ${state.phase} (hand ${state.handNumber})`,
    );
  }

  const chosen = candidates[rng.nextInt(candidates.length)];
  if (!chosen) {
    throw new Error('Failed to select legal action');
  }
  return chosen;
}

function playSingleHand(state: TableState, rng: SeededRng, seed: number): TableState {
  let current = startHand(state, rng, seed);
  assertChipConservation(current);

  let steps = 0;
  while (BETTING_PHASES.has(current.phase)) {
    if (steps >= MAX_ACTIONS_PER_HAND) {
      throw new Error(
        `Possible turn deadlock detected at hand ${current.handNumber}, phase ${current.phase}`,
      );
    }
    const cmd = pickRandomLegalAction(current, rng);
    current = applyAction(current, cmd);
    assertChipConservation(current);
    steps += 1;
  }

  if (current.phase !== 'HAND_OVER' && current.phase !== 'TOURNAMENT_END') {
    throw new Error(`Unexpected terminal phase ${current.phase} at hand ${current.handNumber}`);
  }

  return current;
}

function createPlayers(count: MaxSeats, stackFn: (seatIndex: number) => number) {
  return Array.from({ length: count }, (_, seatIndex) => ({
    seatIndex,
    playerId: `bot_${seatIndex}`,
    stack: stackFn(seatIndex),
  }));
}

describe('Deterministic 100,000-hand fuzz suite (F0-06)', () => {
  it(
    'simulates 100,000 hands across 2-max to 6-max (Cash + Sit & Go) with zero errors and exact chip conservation',
    { timeout: 60_000 },
    () => {
      const masterRng = new SeededRng(0x5eed_100c);
      const seatCounts: readonly MaxSeats[] = [2, 3, 4, 5, 6];

      let handsPlayed = 0;
      let cashHands = 0;
      let tournamentHands = 0;
      let tournamentsCompleted = 0;

      // 50,000 Cash hands with varied stacks (triggers short all-ins, multi-way side pots, rebuys)
      let cashState: TableState | null = null;
      while (handsPlayed < TOTAL_FUZZ_HANDS / 2) {
        if (!cashState || handsPlayed % 500 === 0) {
          const maxSeats = seatCounts[(handsPlayed / 500) % seatCounts.length] ?? 6;
          cashState = createTableState(
            { mode: 'cash', maxSeats, smallBlind: 25, bigBlind: 50 },
            createPlayers(maxSeats, () => 25 + masterRng.nextInt(3000)),
          );
        }

        // Rebuy busted seats with varied stack sizes (including short stacks < BB)
        for (const seat of cashState.seats) {
          if (seat.stack === 0) {
            const rebuyAmount =
              masterRng.nextInt(10) === 0
                ? 10 + masterRng.nextInt(40)
                : 200 + masterRng.nextInt(2000);
            cashState = rebuySeat(cashState, seat.seatIndex, rebuyAmount);
          }
        }

        const handSeed = masterRng.nextUint32();
        cashState = playSingleHand(cashState, new SeededRng(handSeed), handSeed);
        expect(cashState.lastHandResult).not.toBeNull();
        handsPlayed += 1;
        cashHands += 1;
      }

      // 50,000 Sit & Go Tournament hands until natural TOURNAMENT_END (exercises blind increases, dead button, 3->2 HU)
      let sngIdx = 0;
      while (handsPlayed < TOTAL_FUZZ_HANDS) {
        const maxSeats = seatCounts[sngIdx % seatCounts.length] ?? 6;
        sngIdx += 1;

        let sngState = createTableState(
          {
            mode: 'tournament',
            maxSeats,
            smallBlind: 10,
            bigBlind: 20,
            handsPerBlindLevel: 6,
          },
          createPlayers(maxSeats, () => 1500),
        );

        while (sngState.phase !== 'TOURNAMENT_END' && handsPlayed < TOTAL_FUZZ_HANDS) {
          const handSeed = masterRng.nextUint32();
          sngState = playSingleHand(sngState, new SeededRng(handSeed), handSeed);
          handsPlayed += 1;
          tournamentHands += 1;
        }

        if (sngState.phase === 'TOURNAMENT_END') {
          tournamentsCompleted += 1;
          assertChipConservation(sngState);
          const winners = sngState.seats.filter((s) => s.stack > 0);
          expect(winners.length).toBe(1);
          expect(winners[0]?.stack).toBe(sngState.totalChipsOnTable);
        }
      }

      expect(handsPlayed).toBe(TOTAL_FUZZ_HANDS);
      expect(cashHands).toBe(TOTAL_FUZZ_HANDS / 2);
      expect(tournamentHands).toBe(TOTAL_FUZZ_HANDS / 2);
      expect(tournamentsCompleted).toBeGreaterThan(0);
    },
  );

  it('produces identical state and hand results when replayed with the same seed', () => {
    const runSequence = (seed: number) => {
      const rng = new SeededRng(seed);
      let state = createTableState(
        { mode: 'tournament', maxSeats: 6, smallBlind: 10, bigBlind: 20, handsPerBlindLevel: 6 },
        createPlayers(6, () => 1500),
      );

      for (let i = 0; i < 40 && state.phase !== 'TOURNAMENT_END'; i += 1) {
        const handSeed = rng.nextUint32();
        state = playSingleHand(state, new SeededRng(handSeed), handSeed);
      }

      return state;
    };

    const runA = runSequence(123456789);
    const runB = runSequence(123456789);

    expect(runA).toEqual(runB);
  });
});
