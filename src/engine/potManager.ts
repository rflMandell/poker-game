/**
 * Side pot construction and showdown payout resolution for No-Limit Texas Hold'em.
 * Pure TypeScript — zero UI, React Native, Expo, or storage dependencies.
 */

import type {
  CardId,
  HandCategoryLabel,
  HandScore,
  Pot,
  PotPayout,
  PotWinner,
  SeatState,
} from './types';

function areSeatListsEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Builds Main/Side pots and uncalled bet refunds from each seat's `totalCommitted`
 * across the entire hand (including folded players' dead money).
 */
export function buildPots(seats: readonly SeatState[]): {
  pots: Pot[];
  uncalledRefunds: Map<number, number>;
} {
  const uncalledRefunds = new Map<number, number>();
  const levelSet = new Set<number>();

  for (const seat of seats) {
    if (seat.totalCommitted > 0) {
      levelSet.add(seat.totalCommitted);
    }
  }

  const levels = Array.from(levelSet).sort((a, b) => a - b);
  const rawSlices: Array<{ amount: number; eligibleSeatIndices: number[] }> = [];

  let prevLevel = 0;
  for (const level of levels) {
    let sliceAmount = 0;
    const eligibleSeatIndices: number[] = [];

    for (const seat of seats) {
      if (seat.totalCommitted > prevLevel) {
        sliceAmount += Math.min(seat.totalCommitted, level) - prevLevel;
        if (!seat.folded) {
          eligibleSeatIndices.push(seat.seatIndex);
        }
      }
    }

    prevLevel = level;

    if (sliceAmount <= 0) {
      continue;
    }

    if (eligibleSeatIndices.length === 0) {
      // Dead money committed by folded player(s) above all remaining contenders
      // belongs to the highest contested pot (or lone surviving seat if uncontested).
      const lastLiveSlice = rawSlices[rawSlices.length - 1];
      if (lastLiveSlice) {
        lastLiveSlice.amount += sliceAmount;
      } else if (uncalledRefunds.size === 1) {
        const onlySurvivingSeat = uncalledRefunds.keys().next().value;
        if (onlySurvivingSeat !== undefined) {
          uncalledRefunds.set(
            onlySurvivingSeat,
            (uncalledRefunds.get(onlySurvivingSeat) ?? 0) + sliceAmount,
          );
        }
      }
      continue;
    }

    eligibleSeatIndices.sort((a, b) => a - b);

    if (eligibleSeatIndices.length === 1) {
      const onlySeat = eligibleSeatIndices[0];
      if (onlySeat !== undefined) {
        uncalledRefunds.set(onlySeat, (uncalledRefunds.get(onlySeat) ?? 0) + sliceAmount);
      }
      continue;
    }

    const previousSlice = rawSlices[rawSlices.length - 1];
    if (
      previousSlice &&
      areSeatListsEqual(previousSlice.eligibleSeatIndices, eligibleSeatIndices)
    ) {
      previousSlice.amount += sliceAmount;
    } else {
      rawSlices.push({
        amount: sliceAmount,
        eligibleSeatIndices,
      });
    }
  }

  const pots: Pot[] = rawSlices.map((slice, index) => ({
    id: `pot_${index}`,
    label: index === 0 ? 'Main Pot' : 'Side Pot',
    amount: slice.amount,
    eligibleSeatIndices: slice.eligibleSeatIndices,
  }));

  return { pots, uncalledRefunds };
}

/**
 * Resolves each pot independently using comparable hand scores and awards odd chips
 * clockwise starting strictly to the left of the button.
 */
export function resolvePotPayouts(
  pots: readonly Pot[],
  scoresBySeat: ReadonlyMap<number, HandScore>,
  buttonSeatIndex: number,
  maxSeats: number,
  handDetailsBySeat?: ReadonlyMap<number, { label: HandCategoryLabel; best5Cards: CardId[] }>,
): {
  payouts: PotPayout[];
  awardsBySeat: Map<number, number>;
} {
  const payouts: PotPayout[] = [];
  const awardsBySeat = new Map<number, number>();

  for (const pot of pots) {
    if (pot.eligibleSeatIndices.length === 0) {
      continue;
    }

    let bestScore = -Infinity;
    let tiedWinners: number[] = [];

    for (const seatIndex of pot.eligibleSeatIndices) {
      const score = scoresBySeat.get(seatIndex);
      if (score === undefined) {
        throw new Error(`Missing hand score for eligible seat ${seatIndex} in ${pot.id}`);
      }

      if (score > bestScore) {
        bestScore = score;
        tiedWinners = [seatIndex];
      } else if (score === bestScore) {
        tiedWinners.push(seatIndex);
      }
    }

    // Odd chip rule: clockwise starting strictly left of BTN.
    // In Heads-Up (BTN === SB), BB is first left of BTN and receives the odd chip.
    tiedWinners.sort((a, b) => {
      const distA = (a - buttonSeatIndex - 1 + maxSeats) % maxSeats;
      const distB = (b - buttonSeatIndex - 1 + maxSeats) % maxSeats;
      return distA - distB;
    });

    const baseShare = Math.floor(pot.amount / tiedWinners.length);
    const remainder = pot.amount - baseShare * tiedWinners.length;

    const winners: PotWinner[] = tiedWinners.map((seatIndex, idx) => {
      const amount = baseShare + (idx < remainder ? 1 : 0);
      awardsBySeat.set(seatIndex, (awardsBySeat.get(seatIndex) ?? 0) + amount);

      const details = handDetailsBySeat?.get(seatIndex);
      if (details) {
        return {
          seatIndex,
          amount,
          handLabel: details.label,
          best5Cards: [...details.best5Cards],
        };
      }
      return { seatIndex, amount };
    });

    payouts.push({
      potId: pot.id,
      potLabel: pot.label,
      amount: pot.amount,
      winners,
    });
  }

  return { payouts, awardsBySeat };
}
