import { describe, expect, it } from 'vitest';
import { validateAction } from '@engine/bettingRules';
import { SeededRng } from '@engine/prng';
import {
  applyAction,
  assertChipConservation,
  createTableState,
  rebuySeat,
  startHand,
} from '@engine/tableStateMachine';
import type { MaxSeats, TableState } from '@engine/types';
import {
  AI_DIFFICULTY_ORDER,
  buildBotObservation,
  decideBotAction,
  selectBotsForRoom,
} from '../index';
import type { AiDifficulty, BotPersona } from '../types';

const BETTING_PHASES = new Set(['PREFLOP', 'FLOP', 'TURN', 'RIVER']);
const TABLE_SIZES: readonly MaxSeats[] = [2, 3, 4, 5, 6];

function runSimulatedHand(
  state: TableState,
  botsBySeat: readonly BotPersona[],
  difficulty: AiDifficulty,
  rng: SeededRng,
  handSeed: number,
): TableState {
  let current = startHand(state, rng, handSeed);
  let preflopAggressorSeat: number | null = null;
  let preflopRaiseCount = 0;
  let safetyCounter = 0;

  while (BETTING_PHASES.has(current.phase)) {
    safetyCounter++;
    if (safetyCounter > 200) {
      throw new Error(`Deadlock detected on hand ${current.handNumber} phase ${current.phase}`);
    }

    const seatIdx = current.actionSeatIndex;
    if (seatIdx === null) {
      throw new Error(`Null actionSeatIndex during betting phase ${current.phase}`);
    }

    const persona = botsBySeat[seatIdx];
    if (!persona) {
      throw new Error(`Missing bot persona for seat ${seatIdx}`);
    }

    const obs = buildBotObservation(current, seatIdx, persona, {
      isPreflopAggressor: preflopAggressorSeat === seatIdx,
      preflopRaiseCount,
      speedSetting: 'instant',
    });

    const decision = decideBotAction(obs, difficulty, rng);
    const check = validateAction(current, decision.command);
    if (!check.valid) {
      throw new Error(
        `Illegal AI action (${difficulty} ${persona.archetype}): ${JSON.stringify(decision.command)} — ${check.reason}`,
      );
    }

    if (
      current.phase === 'PREFLOP' &&
      (decision.command.type === 'RAISE' || decision.command.type === 'ALL_IN')
    ) {
      const seat = current.seats.find((s) => s.seatIndex === seatIdx);
      if (seat && seat.streetCommitted + seat.stack > current.currentBet) {
        preflopAggressorSeat = seatIdx;
        preflopRaiseCount++;
      }
    }

    current = applyAction(current, decision.command);
  }

  try {
    assertChipConservation(current);
  } catch (err) {
    const seats = current.seats
      .map(
        (s) =>
          `s${s.seatIndex}:stack=${s.stack},folded=${s.folded},allIn=${s.allIn},status=${s.status}`,
      )
      .join(' ');
    throw new Error(
      `${(err as Error).message} [handSeed=${handSeed}, diff=${difficulty}, mode=${current.config.mode}, maxSeats=${current.config.maxSeats}, phase=${current.phase}, ${seats}]`,
    );
  }
  return current;
}

describe('100,000-hand headless AI stress simulation', () => {
  it(
    'plays 50,000 Cash + 50,000 Sit & Go hands across all 6 tiers & 2..6-max with zero errors',
    { timeout: 60_000 },
    () => {
      const startMs = Date.now();
      const rng = new SeededRng(20261224);

      const totalCashHands = 50_000;
      const totalSngHands = 50_000;
      let cashPlayed = 0;
      let sngPlayed = 0;
      let sngFinished = 0;

      // 1) 50,000 Cash hands distributed evenly across all 6 tiers and 2..6-max.
      const cashConfigs = AI_DIFFICULTY_ORDER.length * TABLE_SIZES.length;
      const handsPerCashConfig = Math.floor(totalCashHands / cashConfigs);
      let remainingCash = totalCashHands;

      for (let d = 0; d < AI_DIFFICULTY_ORDER.length; d++) {
        const diff = AI_DIFFICULTY_ORDER[d]!;
        for (let t = 0; t < TABLE_SIZES.length; t++) {
          const maxSeats = TABLE_SIZES[t]!;
          const targetHands =
            d === AI_DIFFICULTY_ORDER.length - 1 && t === TABLE_SIZES.length - 1
              ? remainingCash
              : handsPerCashConfig;
          remainingCash -= targetHands;

          const bots = [
            ...selectBotsForRoom(diff, 1, rng),
            ...selectBotsForRoom(diff, maxSeats - 1, rng),
          ];
          const players = Array.from({ length: maxSeats }, (_, seatIndex) => ({
            seatIndex,
            playerId: bots[seatIndex]!.id,
            stack: 1000,
          }));
          let state = createTableState(
            { mode: 'cash', maxSeats, smallBlind: 5, bigBlind: 10 },
            players,
          );

          for (let h = 0; h < targetHands; h++) {
            // Rebuy busted or low seats before starting next hand.
            for (let s = 0; s < state.seats.length; s++) {
              const seat = state.seats[s]!;
              if (seat.stack < 100) {
                state = rebuySeat(state, seat.seatIndex, 1000 - seat.stack);
              }
            }
            state = runSimulatedHand(state, bots, diff, rng, cashPlayed + 1);
            cashPlayed++;
          }
        }
      }

      // 2) 50,000 Sit & Go hands distributed evenly across all 6 tiers and 2..6-max.
      const sngConfigs = AI_DIFFICULTY_ORDER.length * TABLE_SIZES.length;
      const handsPerSngConfig = Math.floor(totalSngHands / sngConfigs);
      let remainingSng = totalSngHands;

      for (let d = 0; d < AI_DIFFICULTY_ORDER.length; d++) {
        const diff = AI_DIFFICULTY_ORDER[d]!;
        for (let t = 0; t < TABLE_SIZES.length; t++) {
          const maxSeats = TABLE_SIZES[t]!;
          const targetHands =
            d === AI_DIFFICULTY_ORDER.length - 1 && t === TABLE_SIZES.length - 1
              ? remainingSng
              : handsPerSngConfig;
          remainingSng -= targetHands;

          const makeFreshSng = (): { state: TableState; bots: BotPersona[] } => {
            const bots = [
              ...selectBotsForRoom(diff, 1, rng),
              ...selectBotsForRoom(diff, maxSeats - 1, rng),
            ];
            const players = Array.from({ length: maxSeats }, (_, seatIndex) => ({
              seatIndex,
              playerId: bots[seatIndex]!.id,
              stack: 1500,
            }));
            return {
              bots,
              state: createTableState(
                {
                  mode: 'tournament',
                  maxSeats,
                  smallBlind: 25,
                  bigBlind: 50,
                  handsPerBlindLevel: 10,
                },
                players,
              ),
            };
          };

          let { state, bots } = makeFreshSng();

          for (let h = 0; h < targetHands; h++) {
            if (state.phase === 'TOURNAMENT_END') {
              sngFinished++;
              ({ state, bots } = makeFreshSng());
            }
            state = runSimulatedHand(state, bots, diff, rng, 1_000_000 + sngPlayed + 1);
            sngPlayed++;
          }
        }
      }

      const elapsedMs = Date.now() - startMs;
      expect(cashPlayed).toBe(50_000);
      expect(sngPlayed).toBe(50_000);
      expect(sngFinished).toBeGreaterThan(0);

      console.log(
        `[AI Simulation] Completed ${cashPlayed + sngPlayed} hands (${cashPlayed} Cash, ${sngPlayed} SNG, ${sngFinished} tournaments ended) in ${elapsedMs}ms (${((elapsedMs / (cashPlayed + sngPlayed)) * 1000).toFixed(2)} us/hand)`,
      );
    },
  );
});
