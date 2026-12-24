import { describe, expect, it } from 'vitest';
import { buildPots, resolvePotPayouts } from '../potManager';
import type { HandCategoryLabel, HandScore, SeatState } from '../types';

function makeSeat(
  seatIndex: number,
  totalCommitted: number,
  opts: { folded?: boolean; allIn?: boolean } = {},
): SeatState {
  return {
    seatIndex,
    playerId: `p${seatIndex}`,
    stack: 0,
    startingHandStack: totalCommitted,
    status: 'ACTIVE',
    holeCards: null,
    streetCommitted: 0,
    totalCommitted,
    folded: opts.folded ?? false,
    allIn: opts.allIn ?? false,
    hasActedThisStreet: true,
    actedAtRaiseGeneration: 0,
  };
}

function sumMap(map: ReadonlyMap<number, number>): number {
  let total = 0;
  for (const val of map.values()) {
    total += val;
  }
  return total;
}

function sumCommitted(seats: readonly SeatState[]): number {
  return seats.reduce((acc, s) => acc + s.totalCommitted, 0);
}

describe('buildPots', () => {
  it('builds a single Main Pot for 2 players with equal commitments', () => {
    const seats = [makeSeat(0, 200), makeSeat(1, 200)];
    const { pots, uncalledRefunds } = buildPots(seats);

    expect(pots).toEqual([
      {
        id: 'pot_0',
        label: 'Main Pot',
        amount: 400,
        eligibleSeatIndices: [0, 1],
      },
    ]);
    expect(uncalledRefunds.size).toBe(0);
  });

  it('refunds uncalled bet when one player commits more than all others', () => {
    const seats = [makeSeat(0, 100, { allIn: true }), makeSeat(1, 500)];
    const { pots, uncalledRefunds } = buildPots(seats);

    expect(pots).toEqual([
      {
        id: 'pot_0',
        label: 'Main Pot',
        amount: 200,
        eligibleSeatIndices: [0, 1],
      },
    ]);
    expect(uncalledRefunds.get(1)).toBe(400);
    expect(uncalledRefunds.size).toBe(1);
    const totalPots = pots.reduce((acc, p) => acc + p.amount, 0);
    expect(totalPots + sumMap(uncalledRefunds)).toBe(sumCommitted(seats));
  });

  it('merges folded player dead money cleanly without creating spurious side pots', () => {
    const seats = [
      makeSeat(0, 50, { folded: true }),
      makeSeat(1, 150, { folded: true }),
      makeSeat(2, 300, { allIn: true }),
      makeSeat(3, 300),
    ];
    const { pots, uncalledRefunds } = buildPots(seats);

    expect(pots).toEqual([
      {
        id: 'pot_0',
        label: 'Main Pot',
        amount: 800,
        eligibleSeatIndices: [2, 3],
      },
    ]);
    expect(uncalledRefunds.size).toBe(0);
  });

  it('builds Main Pot and multiple Side Pots for 6-player distinct all-ins plus dead money', () => {
    const seats = [
      makeSeat(0, 100, { allIn: true }),
      makeSeat(1, 150, { folded: true }),
      makeSeat(2, 250, { allIn: true }),
      makeSeat(3, 400, { allIn: true }),
      makeSeat(4, 600, { allIn: true }),
      makeSeat(5, 900),
    ];
    const { pots, uncalledRefunds } = buildPots(seats);

    // Slice 0..100: 6 players -> 600, eligible [0,2,3,4,5]
    // Slice 100..150: 5 players -> 250, eligible [2,3,4,5]
    // Slice 150..250: 4 players -> 400, eligible [2,3,4,5] -> merged with above = 650
    // Slice 250..400: 3 players -> 450, eligible [3,4,5]
    // Slice 400..600: 2 players -> 400, eligible [4,5]
    // Slice 600..900: 1 player  -> 300, uncalled refund for seat 5
    expect(pots).toEqual([
      {
        id: 'pot_0',
        label: 'Main Pot',
        amount: 600,
        eligibleSeatIndices: [0, 2, 3, 4, 5],
      },
      {
        id: 'pot_1',
        label: 'Side Pot',
        amount: 650,
        eligibleSeatIndices: [2, 3, 4, 5],
      },
      {
        id: 'pot_2',
        label: 'Side Pot',
        amount: 450,
        eligibleSeatIndices: [3, 4, 5],
      },
      {
        id: 'pot_3',
        label: 'Side Pot',
        amount: 400,
        eligibleSeatIndices: [4, 5],
      },
    ]);
    expect(uncalledRefunds.get(5)).toBe(300);
    const totalPots = pots.reduce((acc, p) => acc + p.amount, 0);
    expect(totalPots + sumMap(uncalledRefunds)).toBe(sumCommitted(seats));
  });

  it('merges multiple uncalled slices for the same seat into a single refund', () => {
    const seats = [
      makeSeat(0, 100, { allIn: true }),
      makeSeat(1, 200, { folded: true }),
      makeSeat(2, 500),
    ];
    const { pots, uncalledRefunds } = buildPots(seats);

    expect(pots).toEqual([
      {
        id: 'pot_0',
        label: 'Main Pot',
        amount: 300,
        eligibleSeatIndices: [0, 2],
      },
    ]);
    // Uncalled slice [100..200] has 200 (100 from seat 1 + 100 from seat 2) and [200..500] has 300
    expect(uncalledRefunds.get(2)).toBe(500);
    const totalPots = pots.reduce((acc, p) => acc + p.amount, 0);
    expect(totalPots + sumMap(uncalledRefunds)).toBe(sumCommitted(seats));
  });

  it('ignores slices with zero eligible players defensively', () => {
    const seats = [makeSeat(0, 100, { folded: true }), makeSeat(1, 200, { folded: true })];
    const { pots, uncalledRefunds } = buildPots(seats);

    expect(pots).toEqual([]);
    expect(uncalledRefunds.size).toBe(0);
  });

  it('merges folded dead money above all surviving all-in contenders into the highest live pot', () => {
    const seats = [
      makeSeat(0, 25, { allIn: true }),
      makeSeat(1, 25, { allIn: true }),
      makeSeat(2, 150, { folded: true }),
    ];
    const { pots, uncalledRefunds } = buildPots(seats);

    expect(pots).toEqual([
      {
        id: 'pot_0',
        label: 'Main Pot',
        amount: 200,
        eligibleSeatIndices: [0, 1],
      },
    ]);
    expect(uncalledRefunds.size).toBe(0);
    const totalPots = pots.reduce((acc, p) => acc + p.amount, 0);
    expect(totalPots + sumMap(uncalledRefunds)).toBe(sumCommitted(seats));
  });
});

describe('resolvePotPayouts', () => {
  it('awards Main Pot and Side Pots independently based on eligibility', () => {
    const seats = [
      makeSeat(0, 100, { allIn: true }),
      makeSeat(1, 300, { allIn: true }),
      makeSeat(2, 500),
    ];
    const { pots, uncalledRefunds } = buildPots(seats);
    const scores = new Map<number, HandScore>([
      [0, 500],
      [1, 300],
      [2, 100],
    ]);
    const details = new Map<number, { label: HandCategoryLabel; best5Cards: number[] }>([
      [0, { label: 'Flush', best5Cards: [1, 2, 3, 4, 5] }],
      [1, { label: 'Straight', best5Cards: [6, 7, 8, 9, 10] }],
    ]);

    const { payouts, awardsBySeat } = resolvePotPayouts(pots, scores, 0, 3, details);

    expect(payouts).toEqual([
      {
        potId: 'pot_0',
        potLabel: 'Main Pot',
        amount: 300,
        winners: [{ seatIndex: 0, amount: 300, handLabel: 'Flush', best5Cards: [1, 2, 3, 4, 5] }],
      },
      {
        potId: 'pot_1',
        potLabel: 'Side Pot',
        amount: 400,
        winners: [
          { seatIndex: 1, amount: 400, handLabel: 'Straight', best5Cards: [6, 7, 8, 9, 10] },
        ],
      },
    ]);
    expect(awardsBySeat.get(0)).toBe(300);
    expect(awardsBySeat.get(1)).toBe(400);
    expect(uncalledRefunds.get(2)).toBe(200);
    expect(sumMap(awardsBySeat) + sumMap(uncalledRefunds)).toBe(sumCommitted(seats));
  });

  it('gives the odd chip to the winner closest clockwise left of BTN in a 2-way split', () => {
    const pots = [
      {
        id: 'pot_0',
        label: 'Main Pot' as const,
        amount: 451,
        eligibleSeatIndices: [0, 2],
      },
    ];
    const scores = new Map<number, HandScore>([
      [0, 200],
      [2, 200],
    ]);

    // BTN at seat 1: clockwise left is seat 2, then seat 0
    const { payouts, awardsBySeat } = resolvePotPayouts(pots, scores, 1, 6);

    expect(payouts[0]?.winners).toEqual([
      { seatIndex: 2, amount: 226 },
      { seatIndex: 0, amount: 225 },
    ]);
    expect(awardsBySeat.get(2)).toBe(226);
    expect(awardsBySeat.get(0)).toBe(225);
  });

  it('distributes remainder of 2 chips clockwise left of BTN in a 3-way split', () => {
    const pots = [
      {
        id: 'pot_0',
        label: 'Main Pot' as const,
        amount: 101,
        eligibleSeatIndices: [0, 2, 4, 5],
      },
    ];
    const scores = new Map<number, HandScore>([
      [0, 777],
      [2, 777],
      [4, 100],
      [5, 777],
    ]);

    // BTN at seat 4: clockwise order is 5 -> 0 -> 2
    const { payouts, awardsBySeat } = resolvePotPayouts(pots, scores, 4, 6);

    expect(payouts[0]?.winners).toEqual([
      { seatIndex: 5, amount: 34 },
      { seatIndex: 0, amount: 34 },
      { seatIndex: 2, amount: 33 },
    ]);
    expect(sumMap(awardsBySeat)).toBe(101);
  });

  it('gives the odd chip to BB in Heads-Up regardless of which seat holds BTN', () => {
    const pots = [
      {
        id: 'pot_0',
        label: 'Main Pot' as const,
        amount: 101,
        eligibleSeatIndices: [0, 1],
      },
    ];
    const scores = new Map<number, HandScore>([
      [0, 50],
      [1, 50],
    ]);

    // BTN at seat 0 (SB), BB at seat 1 -> seat 1 gets 51
    const resBtn0 = resolvePotPayouts(pots, scores, 0, 2);
    expect(resBtn0.awardsBySeat.get(1)).toBe(51);
    expect(resBtn0.awardsBySeat.get(0)).toBe(50);

    // BTN at seat 1 (SB), BB at seat 0 -> seat 0 gets 51
    const resBtn1 = resolvePotPayouts(pots, scores, 1, 2);
    expect(resBtn1.awardsBySeat.get(0)).toBe(51);
    expect(resBtn1.awardsBySeat.get(1)).toBe(50);
  });

  it('throws a clear error if an eligible seat is missing from scoresBySeat', () => {
    const pots = [
      {
        id: 'pot_0',
        label: 'Main Pot' as const,
        amount: 200,
        eligibleSeatIndices: [0, 1],
      },
    ];
    const scores = new Map<number, HandScore>([[0, 100]]);

    expect(() => resolvePotPayouts(pots, scores, 0, 2)).toThrow(/seat 1/i);
  });

  it('conserves chips strictly across multi-way all-ins with ties and uncalled bets', () => {
    const seats = [
      makeSeat(0, 75, { allIn: true }),
      makeSeat(1, 150, { allIn: true }),
      makeSeat(2, 150, { folded: true }),
      makeSeat(3, 275, { allIn: true }),
      makeSeat(4, 275, { allIn: true }),
      makeSeat(5, 500),
    ];
    const { pots, uncalledRefunds } = buildPots(seats);
    const scores = new Map<number, HandScore>([
      [0, 900],
      [1, 600],
      [3, 400],
      [4, 400],
      [5, 400],
    ]);

    const { awardsBySeat } = resolvePotPayouts(pots, scores, 2, 6);
    expect(sumMap(awardsBySeat) + sumMap(uncalledRefunds)).toBe(sumCommitted(seats));
  });
});
