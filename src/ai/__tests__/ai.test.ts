import { describe, expect, it } from 'vitest';
import { getLegalActions, validateAction } from '@engine/bettingRules';
import { codeToCard } from '@engine/deck';
import { SeededRng } from '@engine/prng';
import { applyAction, createTableState, startHand } from '@engine/tableStateMachine';
import type { LegalActionBounds, TableState } from '@engine/types';
import {
  AI_DIFFICULTY_ORDER,
  CANONICAL_BOTS,
  DIFFICULTY_PARAMS,
  TABLE_SIZE_MULTIPLIERS,
  buildBotObservation,
  clampActionToBounds,
  computeThinkTimeMs,
  decideBotAction,
  detectPreflopContext,
  evaluateBoardTexture,
  evaluateDrawProfile,
  evaluateMadeHandTier,
  evaluatePushFoldShove,
  getEffectiveBotParams,
  getPositionFactor,
  getPreflopHandStrength,
  selectBotsForRoom,
} from '../index';
import type { BotPersona } from '../types';

function makeCashTable(maxSeats: 2 | 3 | 4 | 5 | 6, stack = 1000, sb = 5, bb = 10): TableState {
  const players = Array.from({ length: maxSeats }, (_, seatIndex) => ({
    seatIndex,
    playerId: `p_${seatIndex}`,
    stack,
  }));
  return createTableState({ mode: 'cash', maxSeats, smallBlind: sb, bigBlind: bb }, players);
}

function makeTournamentTable(
  maxSeats: 2 | 3 | 4 | 5 | 6,
  stacks: number[],
  sb = 25,
  bb = 50,
): TableState {
  const players = stacks.map((stack, seatIndex) => ({
    seatIndex,
    playerId: `p_${seatIndex}`,
    stack,
  }));
  return createTableState({ mode: 'tournament', maxSeats, smallBlind: sb, bigBlind: bb }, players);
}

function cards(...codes: Array<Parameters<typeof codeToCard>[0]>): number[] {
  return codes.map((c) => codeToCard(c));
}

describe('Bot profiles & room selection', () => {
  it('exposes exact 6 difficulty tiers and exact 16 canonical bots', () => {
    expect(AI_DIFFICULTY_ORDER).toEqual(['Rookie', 'Casual', 'Regular', 'Shark', 'Pro', 'Master']);
    expect(CANONICAL_BOTS).toHaveLength(16);

    const ids = new Set(CANONICAL_BOTS.map((b) => b.id));
    expect(ids.size).toBe(16);
    for (const bot of CANONICAL_BOTS) {
      expect(bot.initials).toMatch(/^[A-Z]{2}$/);
      expect(bot.accentColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(bot.minTierIndex).toBeGreaterThanOrEqual(0);
      expect(bot.maxTierIndex).toBeLessThanOrEqual(5);
      expect(bot.minTierIndex).toBeLessThanOrEqual(bot.maxTierIndex);
    }

    expect(DIFFICULTY_PARAMS.Rookie.vpip).toBe(0.42);
    expect(DIFFICULTY_PARAMS.Master.errorRate).toBe(0.005);
    expect(TABLE_SIZE_MULTIPLIERS[2]?.vpip).toBe(2.35);
    expect(TABLE_SIZE_MULTIPLIERS[6]?.pfr).toBe(1.0);
  });

  it('caps scaled VPIP at 0.78 and PFR at 0.62 in Heads-Up', () => {
    const params = getEffectiveBotParams('Rookie', 'Maniac', 2);
    expect(params.vpip).toBeLessThanOrEqual(0.78);
    expect(params.pfr).toBeLessThanOrEqual(0.62);
    expect(params.pfr).toBeLessThanOrEqual(params.vpip);
  });

  it('selects unique bots and guarantees at most 1 Maniac per table across many seeds', () => {
    for (const diff of AI_DIFFICULTY_ORDER) {
      for (let seed = 1; seed <= 50; seed++) {
        const rng = new SeededRng(seed * 997);
        const bots = selectBotsForRoom(diff, 5, rng);
        expect(bots).toHaveLength(5);
        expect(new Set(bots.map((b) => b.id)).size).toBe(5);
        const maniacCount = bots.filter((b) => b.archetype === 'Maniac').length;
        expect(maniacCount).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('Strict Bot Honesty (frozen BotObservationView)', () => {
  it('excludes deck, opponent holeCards, and deeply freezes all nested structures', () => {
    const rng = new SeededRng(42);
    const state = startHand(makeCashTable(6), rng, 42);
    const acting = state.actionSeatIndex!;
    const persona = CANONICAL_BOTS[0]!;

    const obs = buildBotObservation(state, acting, persona, {
      isPreflopAggressor: false,
      preflopRaiseCount: 0,
      speedSetting: 'normal',
    });

    // No forbidden fields anywhere in observation.
    expect('deck' in obs).toBe(false);
    expect('events' in obs).toBe(false);
    expect('eliminationsOrder' in obs).toBe(false);
    for (const seat of obs.seats) {
      expect('holeCards' in seat).toBe(false);
      expect(Object.isFrozen(seat)).toBe(true);
    }

    expect(Object.isFrozen(obs)).toBe(true);
    expect(Object.isFrozen(obs.seats)).toBe(true);
    expect(Object.isFrozen(obs.communityCards)).toBe(true);
    expect(Object.isFrozen(obs.holeCards)).toBe(true);
    expect(Object.isFrozen(obs.bounds)).toBe(true);
    expect(Object.isFrozen(obs.botPersona)).toBe(true);

    // Runtime mutation attempts throw in strict mode.
    expect(() => {
      (obs as { potTotal: number }).potTotal = 999999;
    }).toThrow(TypeError);
    expect(() => {
      (obs.holeCards as unknown as number[])[0] = 0;
    }).toThrow(TypeError);
    expect(() => {
      (obs.seats as unknown[]).push({});
    }).toThrow(TypeError);

    // Acting bot sees its own exact hole cards.
    const rawSeat = state.seats.find((s) => s.seatIndex === acting)!;
    expect(obs.holeCards).toEqual(rawSeat.holeCards);
  });
});

describe('Pre-flop strength anchors, position & context', () => {
  it('matches all canonical anchor scores exactly', () => {
    expect(getPreflopHandStrength(codeToCard('As'), codeToCard('Ah'))).toBe(100);
    expect(getPreflopHandStrength(codeToCard('Ks'), codeToCard('Kh'))).toBe(96);
    expect(getPreflopHandStrength(codeToCard('Qs'), codeToCard('Qh'))).toBe(92);
    expect(getPreflopHandStrength(codeToCard('Js'), codeToCard('Jh'))).toBe(86);
    expect(getPreflopHandStrength(codeToCard('Ts'), codeToCard('Th'))).toBe(80);
    expect(getPreflopHandStrength(codeToCard('2s'), codeToCard('2h'))).toBe(42);

    expect(getPreflopHandStrength(codeToCard('As'), codeToCard('Ks'))).toBe(91);
    expect(getPreflopHandStrength(codeToCard('As'), codeToCard('Kh'))).toBe(85);
    expect(getPreflopHandStrength(codeToCard('As'), codeToCard('Qs'))).toBe(84);
    expect(getPreflopHandStrength(codeToCard('Ks'), codeToCard('Qs'))).toBe(79);
    expect(getPreflopHandStrength(codeToCard('As'), codeToCard('Js'))).toBe(78);
    expect(getPreflopHandStrength(codeToCard('As'), codeToCard('5s'))).toBe(66);

    expect(getPreflopHandStrength(codeToCard('Js'), codeToCard('Ts'))).toBe(72);
    expect(getPreflopHandStrength(codeToCard('Ts'), codeToCard('9s'))).toBe(67);
    expect(getPreflopHandStrength(codeToCard('9s'), codeToCard('8s'))).toBe(63);
    expect(getPreflopHandStrength(codeToCard('8s'), codeToCard('7s'))).toBe(59);
    expect(getPreflopHandStrength(codeToCard('7s'), codeToCard('6s'))).toBe(55);

    expect(getPreflopHandStrength(codeToCard('7c'), codeToCard('2d'))).toBe(4);
    expect(getPreflopHandStrength(codeToCard('8c'), codeToCard('3d'))).toBe(6);
    expect(getPreflopHandStrength(codeToCard('9c'), codeToCard('2d'))).toBe(8);
  });

  it('computes position factor for HU and 6-max and detects preflop context', () => {
    const rng = new SeededRng(100);
    const huState = startHand(makeCashTable(2), rng, 100);
    const huAct = huState.actionSeatIndex!;
    const huObs = buildBotObservation(huState, huAct, CANONICAL_BOTS[0]!, {
      isPreflopAggressor: false,
      preflopRaiseCount: 0,
      speedSetting: 'normal',
    });
    expect(getPositionFactor(huObs)).toBeGreaterThan(0.5);
    expect(detectPreflopContext(huObs)).toBe('UNOPENED');

    // First actor limps -> next player (BB) sees LIMPERS.
    const limped = applyAction(huState, { type: 'CALL', seatIndex: huAct });
    const bbObs = buildBotObservation(limped, limped.actionSeatIndex!, CANONICAL_BOTS[0]!, {
      isPreflopAggressor: false,
      preflopRaiseCount: 0,
      speedSetting: 'normal',
    });
    expect(detectPreflopContext(bbObs)).toBe('LIMPERS');
  });

  it('evaluates Nash-lite Push/Fold shove ranges properly', () => {
    expect(evaluatePushFoldShove(85, 10, 0.0, 0.8)).toBe(true); // AKo 10BB
    expect(evaluatePushFoldShove(20, 10, -0.5, 0.8)).toBe(false); // trash EP 10BB
    // Late position widens shove range vs early position.
    expect(evaluatePushFoldShove(50, 8, 1.0, 0.5)).toBe(true);
    expect(evaluatePushFoldShove(50, 8, -1.0, 0.5)).toBe(false);
  });
});

describe('Post-flop board texture, made hand tier & draws', () => {
  it('classifies dry vs wet vs 4-flush vs 4-straight boards accurately', () => {
    const dry = evaluateBoardTexture(cards('Kd', '7c', '2s'));
    expect(dry.isDry).toBe(true);
    expect(dry.isWet).toBe(false);
    expect(dry.isPaired).toBe(false);

    const wet = evaluateBoardTexture(cards('Jh', 'Th', '8d'));
    expect(wet.isWet).toBe(true);
    expect(wet.isTwoTone).toBe(true);

    const fourFlush = evaluateBoardTexture(cards('As', 'Ts', '7s', '3s'));
    expect(fourFlush.isFourFlush).toBe(true);

    const fourStraight = evaluateBoardTexture(cards('9d', '8c', '7h', '6s'));
    expect(fourStraight.isFourStraight).toBe(true);

    const paired = evaluateBoardTexture(cards('Kd', 'Kc', '4s'));
    expect(paired.isPaired).toBe(true);
  });

  it('degrades non-flush strong hands on 4-flush boards', () => {
    const board = cards('As', 'Ts', '7s', '3s');
    const tex = evaluateBoardTexture(board);
    const setNoSpade = evaluateMadeHandTier([codeToCard('7c'), codeToCard('7d')], board, tex);
    expect(setNoSpade).toBeLessThanOrEqual(2);

    const withFlush = evaluateMadeHandTier([codeToCard('Ks'), codeToCard('2d')], board, tex);
    expect(withFlush).toBe(5);
  });

  it('detects flush draw, OESD, gutshot, and combo draw', () => {
    const comboBoard = cards('9h', 'Th', '2c');
    const combo = evaluateDrawProfile(
      [codeToCard('7h'), codeToCard('8h')],
      comboBoard,
      'FLOP',
      1,
      0.9,
    );
    expect(combo.flushDraw).toBe(true);
    expect(combo.oesd).toBe(true);
    expect(combo.isComboDraw).toBe(true);
    expect(combo.cleanOuts).toBeGreaterThanOrEqual(15);

    const gutshot = evaluateDrawProfile(
      [codeToCard('8d'), codeToCard('6c')],
      cards('9h', 'Ts', '2c'),
      'FLOP',
      1,
      0.5,
    );
    expect(gutshot.gutshot).toBe(true);
    expect(gutshot.oesd).toBe(false);
    expect(gutshot.flushDraw).toBe(false);

    const riverDraw = evaluateDrawProfile(
      [codeToCard('7h'), codeToCard('8h')],
      cards('9h', 'Th', '2c', 'Kd', '3s'),
      'RIVER',
      1,
      1.0,
    );
    expect(riverDraw.cleanOuts).toBe(0);
    expect(riverDraw.drawEquity).toBe(0);
  });
});

describe('Humanizer think times', () => {
  it('stays strictly within documented Normal, Fast, and Instant ranges', () => {
    const rng = new SeededRng(12345);
    const normalRanges = {
      trivial: [350, 600],
      routine: [550, 950],
      standard: [700, 1200],
      complex: [1100, 1850],
    } as const;

    for (const [complexity, [min, max]] of Object.entries(normalRanges)) {
      const c = complexity as keyof typeof normalRanges;
      for (let i = 0; i < 100; i++) {
        const normalMs = computeThinkTimeMs(c, 'normal', rng);
        expect(normalMs).toBeGreaterThanOrEqual(min);
        expect(normalMs).toBeLessThanOrEqual(max);

        const fastMs = computeThinkTimeMs(c, 'fast', rng);
        expect(fastMs).toBeGreaterThanOrEqual(200);
        expect(fastMs).toBeLessThanOrEqual(Math.round(max * 0.5));

        const instantMs = computeThinkTimeMs(c, 'instant', rng);
        expect(instantMs).toBeGreaterThanOrEqual(40);
        expect(instantMs).toBeLessThanOrEqual(80);
      }
    }
  });
});

describe('ICM bubble tightening & legality clamping edge cases', () => {
  it('Master tightens marginal hands on 3-handed SNG bubble relative to Rookie', () => {
    // 3-handed SNG: seat 0 short stack (500), seat 1 big stack (3500), seat 2 medium (1000).
    const baseState = startHand(
      makeTournamentTable(3, [500, 3500, 1000], 25, 50),
      new SeededRng(7),
      7,
    );
    const acting = baseState.actionSeatIndex!;
    const botPersona: BotPersona = {
      id: 'test',
      displayName: 'test_bot',
      initials: 'TB',
      archetype: 'Tight-Aggressive',
      accentColor: '#667788',
      minTierIndex: 0,
      maxTierIndex: 5,
    };

    // Inject marginal hand T8o into acting bot's own observation view for controlled comparison.
    const rawObs = buildBotObservation(baseState, acting, botPersona, {
      isPreflopAggressor: false,
      preflopRaiseCount: 0,
      speedSetting: 'instant',
    });

    const marginalObs = Object.freeze({
      ...rawObs,
      actingSeatIndex: 0,
      holeCards: Object.freeze([codeToCard('Tc'), codeToCard('8d')]) as readonly [number, number],
      bounds: Object.freeze(getLegalActions(baseState, 0)),
    });

    let masterFolds = 0;
    let rookieFolds = 0;
    for (let i = 0; i < 60; i++) {
      if (decideBotAction(marginalObs, 'Master', new SeededRng(1000 + i)).command.type === 'FOLD') {
        masterFolds++;
      }
      if (decideBotAction(marginalObs, 'Rookie', new SeededRng(1000 + i)).command.type === 'FOLD') {
        rookieFolds++;
      }
    }
    expect(masterFolds).toBeGreaterThanOrEqual(rookieFolds);
  });

  it('clampActionToBounds handles BB option, short all-in, and illegal BET/RAISE conversions', () => {
    const bbOption: LegalActionBounds = {
      seatIndex: 1,
      toCall: 0,
      canFold: false,
      canCheck: true,
      canCall: false,
      callAmount: 0,
      canBet: false,
      minBet: 0,
      maxBet: 0,
      canRaise: true,
      minRaiseTo: 20,
      maxRaiseTo: 500,
      canAllIn: true,
      allInAmount: 500,
    };
    expect(clampActionToBounds({ type: 'FOLD', seatIndex: 1 }, bbOption)).toEqual({
      type: 'CHECK',
      seatIndex: 1,
    });
    expect(clampActionToBounds({ type: 'RAISE', seatIndex: 1, amount: 5 }, bbOption)).toEqual({
      type: 'RAISE',
      seatIndex: 1,
      amount: 20,
    });
    expect(clampActionToBounds({ type: 'RAISE', seatIndex: 1, amount: 9999 }, bbOption)).toEqual({
      type: 'RAISE',
      seatIndex: 1,
      amount: 500,
    });

    // Short all-in facing a bet (cannot raise, only fold/call/all-in).
    const shortFacing: LegalActionBounds = {
      seatIndex: 2,
      toCall: 100,
      canFold: true,
      canCheck: false,
      canCall: true,
      callAmount: 40,
      canBet: false,
      minBet: 0,
      maxBet: 0,
      canRaise: false,
      minRaiseTo: 0,
      maxRaiseTo: 0,
      canAllIn: true,
      allInAmount: 40,
    };
    expect(clampActionToBounds({ type: 'RAISE', seatIndex: 2, amount: 200 }, shortFacing)).toEqual({
      type: 'ALL_IN',
      seatIndex: 2,
    });
    expect(clampActionToBounds({ type: 'CHECK', seatIndex: 2 }, shortFacing)).toEqual({
      type: 'CALL',
      seatIndex: 2,
    });

    // Real engine state validation check across HU, BB option, and raise.
    const rng = new SeededRng(33);
    const state = startHand(makeCashTable(2), rng, 33);
    const obs = buildBotObservation(state, state.actionSeatIndex!, CANONICAL_BOTS[10]!, {
      isPreflopAggressor: false,
      preflopRaiseCount: 0,
      speedSetting: 'instant',
    });
    const result = decideBotAction(obs, 'Master', rng);
    expect(validateAction(state, result.command).valid).toBe(true);
  });
});
