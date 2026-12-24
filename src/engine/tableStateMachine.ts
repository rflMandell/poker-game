import { isFullRaise, validateAction } from './bettingRules';
import { shuffleDeck } from './deck';
import { evaluateHand } from './handEvaluator';
import { buildPots, resolvePotPayouts } from './potManager';
import { DEFAULT_HANDS_PER_BLIND_LEVEL, getBlindLevel } from './tournamentClock';
import type {
  CardId,
  DeckState,
  EngineEvent,
  HandCategoryLabel,
  HandResultSummary,
  HandScore,
  PlayerActionCommand,
  PotPayout,
  RngProvider,
  SeatState,
  StreetName,
  TableConfig,
  TableState,
} from './types';

export interface InitialPlayer {
  seatIndex: number;
  playerId: string;
  stack: number;
}

function getSeatByIndex(seats: readonly SeatState[], seatIndex: number): SeatState {
  const seat = seats.find((s) => s.seatIndex === seatIndex);
  if (!seat) {
    throw new Error(`Seat ${seatIndex} does not exist at this table.`);
  }
  return seat;
}

function cloneState(state: TableState, events: EngineEvent[] = []): TableState {
  return {
    ...state,
    config: { ...state.config },
    seats: state.seats.map((seat) => ({
      ...seat,
      holeCards: seat.holeCards ? [seat.holeCards[0], seat.holeCards[1]] : null,
    })),
    deck: {
      seed: state.deck.seed,
      shuffledOrder: [...state.deck.shuffledOrder],
      cursor: state.deck.cursor,
    },
    communityCards: [...state.communityCards],
    pots: state.pots.map((pot) => ({
      ...pot,
      eligibleSeatIndices: [...pot.eligibleSeatIndices],
    })),
    eliminationsOrder: [...state.eliminationsOrder],
    lastHandResult: state.lastHandResult
      ? {
          ...state.lastHandResult,
          potPayouts: state.lastHandResult.potPayouts.map((p) => ({
            ...p,
            winners: p.winners.map((w) => ({
              ...w,
              best5Cards: w.best5Cards ? [...w.best5Cards] : undefined,
            })),
          })),
          uncalledRefunds: { ...state.lastHandResult.uncalledRefunds },
          eliminatedSeats: [...state.lastHandResult.eliminatedSeats],
        }
      : null,
    events,
  };
}

function nextEligibleClockwise(
  fromSeat: number,
  eligibleSet: ReadonlySet<number>,
  maxSeats: number,
): number {
  for (let offset = 1; offset <= maxSeats; offset++) {
    const candidate = (fromSeat + offset) % maxSeats;
    if (eligibleSet.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('No eligible seat found clockwise.');
}

function prevEligibleClockwise(
  fromSeat: number,
  eligibleSet: ReadonlySet<number>,
  maxSeats: number,
): number {
  for (let offset = 1; offset <= maxSeats; offset++) {
    const candidate = (fromSeat - offset + maxSeats) % maxSeats;
    if (eligibleSet.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('No eligible seat found counter-clockwise.');
}

function drawCard(deck: DeckState): CardId {
  const card = deck.shuffledOrder[deck.cursor];
  if (card === undefined) {
    throw new Error(`Deck exhausted at cursor ${deck.cursor}.`);
  }
  deck.cursor += 1;
  return card;
}

function burnCard(deck: DeckState): void {
  if (deck.cursor >= deck.shuffledOrder.length) {
    throw new Error(`Cannot burn card: deck exhausted at cursor ${deck.cursor}.`);
  }
  deck.cursor += 1;
}

function getEligibleActiveSeats(seats: readonly SeatState[]): SeatState[] {
  return seats.filter((s) => s.status === 'ACTIVE' && s.stack > 0);
}

function getInHandSeats(seats: readonly SeatState[]): SeatState[] {
  return seats.filter((s) => s.status === 'ACTIVE' && s.holeCards !== null && !s.folded);
}

function getCanActSeats(seats: readonly SeatState[]): SeatState[] {
  return seats.filter(
    (s) => s.status === 'ACTIVE' && s.holeCards !== null && !s.folded && !s.allIn,
  );
}

function findNextActionSeat(
  seats: readonly SeatState[],
  fromSeat: number,
  maxSeats: number,
  currentBet: number,
  requirePending: boolean,
): number | null {
  for (let offset = 1; offset <= maxSeats; offset++) {
    const candidateIndex = (fromSeat + offset) % maxSeats;
    const seat = seats.find((s) => s.seatIndex === candidateIndex);
    if (!seat || seat.status !== 'ACTIVE' || seat.holeCards === null || seat.folded || seat.allIn) {
      continue;
    }
    if (!requirePending || !seat.hasActedThisStreet || seat.streetCommitted < currentBet) {
      return seat.seatIndex;
    }
  }
  return null;
}

function isStreetClosed(seats: readonly SeatState[], currentBet: number): boolean {
  const canAct = getCanActSeats(seats);
  return canAct.every((s) => s.hasActedThisStreet && s.streetCommitted === currentBet);
}

function dealNextStreet(state: TableState): Exclude<StreetName, 'PREFLOP'> {
  if (state.communityCards.length === 0) {
    burnCard(state.deck);
    const cards: CardId[] = [drawCard(state.deck), drawCard(state.deck), drawCard(state.deck)];
    state.communityCards.push(...cards);
    state.events.push({ type: 'STREET_DEALT', street: 'FLOP', cards });
    return 'FLOP';
  }
  if (state.communityCards.length === 3) {
    burnCard(state.deck);
    const card = drawCard(state.deck);
    state.communityCards.push(card);
    state.events.push({ type: 'STREET_DEALT', street: 'TURN', cards: [card] });
    return 'TURN';
  }
  if (state.communityCards.length === 4) {
    burnCard(state.deck);
    const card = drawCard(state.deck);
    state.communityCards.push(card);
    state.events.push({ type: 'STREET_DEALT', street: 'RIVER', cards: [card] });
    return 'RIVER';
  }
  throw new Error(`Cannot deal next street with ${state.communityCards.length} community cards.`);
}

function resetStreetBettingState(state: TableState): void {
  for (const seat of state.seats) {
    seat.streetCommitted = 0;
    seat.hasActedThisStreet = false;
    seat.actedAtRaiseGeneration = 0;
  }
  state.currentBet = 0;
  state.lastFullRaiseIncrement = state.config.bigBlind;
  state.fullRaiseGeneration = 1;
}

function refundUncalledBets(state: TableState): {
  pots: TableState['pots'];
  uncalledRefundsRecord: Record<number, number>;
} {
  const { pots, uncalledRefunds } = buildPots(state.seats);
  const uncalledRefundsRecord: Record<number, number> = {};

  for (const [seatIndex, amount] of uncalledRefunds.entries()) {
    if (amount <= 0) continue;
    const seat = getSeatByIndex(state.seats, seatIndex);
    seat.stack += amount;
    seat.totalCommitted -= amount;
    uncalledRefundsRecord[seatIndex] = amount;
    state.events.push({
      type: 'UNCALLED_BET_REFUNDED',
      seatIndex,
      amount,
    });
  }

  return { pots, uncalledRefundsRecord };
}

function finalizeHand(
  state: TableState,
  potPayouts: PotPayout[],
  uncalledRefundsRecord: Record<number, number>,
  wentToShowdown: boolean,
): void {
  for (const seat of state.seats) {
    seat.streetCommitted = 0;
    seat.totalCommitted = 0;
  }
  state.pots = [];
  state.actionSeatIndex = null;
  state.currentBet = 0;

  const newlyEliminated = state.seats
    .filter((s) => s.status === 'ACTIVE' && s.stack === 0)
    .sort((a, b) => a.startingHandStack - b.startingHandStack || a.seatIndex - b.seatIndex);

  const eliminatedSeats: number[] = [];
  for (const seat of newlyEliminated) {
    seat.status = 'BUSTED';
    state.eliminationsOrder.push(seat.seatIndex);
    eliminatedSeats.push(seat.seatIndex);
  }

  const summary: HandResultSummary = {
    handNumber: state.handNumber,
    potPayouts,
    uncalledRefunds: uncalledRefundsRecord,
    wentToShowdown,
    eliminatedSeats,
  };

  state.lastHandResult = summary;
  state.events.push({ type: 'HAND_COMPLETED', summary });
  state.phase = 'HAND_OVER';

  if (state.config.mode === 'tournament') {
    const survivors = state.seats.filter((s) => s.status === 'ACTIVE' && s.stack > 0);
    if (survivors.length === 1) {
      const winner = survivors[0];
      if (winner) {
        state.phase = 'TOURNAMENT_END';
        const placements = [winner.seatIndex, ...[...state.eliminationsOrder].reverse()];
        state.events.push({ type: 'TOURNAMENT_FINISHED', placements });
      }
    }
  }
}

function settleFoldWin(state: TableState): void {
  const remaining = getInHandSeats(state.seats);
  if (remaining.length !== 1) {
    throw new Error(`settleFoldWin expected 1 remaining player, found ${remaining.length}.`);
  }
  const winner = remaining[0];
  if (!winner) {
    throw new Error('settleFoldWin could not find winner.');
  }

  state.phase = 'FOLD_WIN';

  // Refund only the amount committed by the winner above the highest folded contributor,
  // keeping all dead money and matched calls in the awarded Main Pot.
  let maxOtherCommitted = 0;
  for (const seat of state.seats) {
    if (seat.seatIndex !== winner.seatIndex && seat.totalCommitted > maxOtherCommitted) {
      maxOtherCommitted = seat.totalCommitted;
    }
  }

  const uncalledRefundsRecord: Record<number, number> = {};
  const uncalled = Math.max(0, winner.totalCommitted - maxOtherCommitted);
  if (uncalled > 0) {
    winner.stack += uncalled;
    winner.totalCommitted -= uncalled;
    uncalledRefundsRecord[winner.seatIndex] = uncalled;
    state.events.push({
      type: 'UNCALLED_BET_REFUNDED',
      seatIndex: winner.seatIndex,
      amount: uncalled,
    });
  }

  const potAmount = state.seats.reduce((sum, seat) => sum + seat.totalCommitted, 0);
  const potPayouts: PotPayout[] = [];

  if (potAmount > 0) {
    winner.stack += potAmount;
    const payout: PotPayout = {
      potId: 'pot_0',
      potLabel: 'Main Pot',
      amount: potAmount,
      winners: [{ seatIndex: winner.seatIndex, amount: potAmount }],
    };
    potPayouts.push(payout);
    state.events.push({ type: 'POT_AWARDED', payout });
  }

  state.phase = 'SETTLEMENT';
  finalizeHand(state, potPayouts, uncalledRefundsRecord, false);
}

function settleShowdown(state: TableState): void {
  const contenders = getInHandSeats(state.seats);
  if (contenders.length < 2) {
    throw new Error(`settleShowdown expected >= 2 contenders, found ${contenders.length}.`);
  }

  state.phase = 'SHOWDOWN';
  const { pots, uncalledRefundsRecord } = refundUncalledBets(state);

  const scoresBySeat = new Map<number, HandScore>();
  const handDetailsBySeat = new Map<number, { label: HandCategoryLabel; best5Cards: CardId[] }>();
  const evaluatedHands: Array<{
    seatIndex: number;
    score: HandScore;
    label: HandCategoryLabel;
    best5Cards: [CardId, CardId, CardId, CardId, CardId];
  }> = [];

  for (const seat of contenders) {
    if (!seat.holeCards) {
      throw new Error(`Seat ${seat.seatIndex} is missing hole cards at showdown.`);
    }
    const evaluation = evaluateHand([...seat.holeCards, ...state.communityCards], seat.holeCards);
    scoresBySeat.set(seat.seatIndex, evaluation.score);
    handDetailsBySeat.set(seat.seatIndex, {
      label: evaluation.label,
      best5Cards: [...evaluation.best5Cards],
    });
    evaluatedHands.push({
      seatIndex: seat.seatIndex,
      score: evaluation.score,
      label: evaluation.label,
      best5Cards: evaluation.best5Cards,
    });
  }

  state.events.push({ type: 'SHOWDOWN_EVALUATED', hands: evaluatedHands });

  const { payouts, awardsBySeat } = resolvePotPayouts(
    pots,
    scoresBySeat,
    state.buttonSeatIndex,
    state.config.maxSeats,
    handDetailsBySeat,
  );

  for (const [seatIndex, award] of awardsBySeat.entries()) {
    const seat = getSeatByIndex(state.seats, seatIndex);
    seat.stack += award;
  }

  for (const payout of payouts) {
    state.events.push({ type: 'POT_AWARDED', payout });
  }

  state.phase = 'SETTLEMENT';
  finalizeHand(state, payouts, uncalledRefundsRecord, true);
}

function runAllInRunoutAndSettle(state: TableState, fromStreet: StreetName): void {
  if (fromStreet !== 'RIVER') {
    state.phase = 'ALL_IN_RUNOUT';
    state.events.push({ type: 'ALL_IN_RUNOUT_STARTED', fromStreet });
    while (state.communityCards.length < 5) {
      dealNextStreet(state);
    }
  }
  settleShowdown(state);
}

/**
 * Creates a fresh, deterministic table state in the IDLE phase.
 */
export function createTableState(
  config: TableConfig,
  players: ReadonlyArray<InitialPlayer>,
): TableState {
  if (!Number.isInteger(config.smallBlind) || config.smallBlind <= 0) {
    throw new Error('smallBlind must be a positive integer.');
  }
  if (!Number.isInteger(config.bigBlind) || config.bigBlind < config.smallBlind) {
    throw new Error('bigBlind must be an integer >= smallBlind.');
  }
  if (players.length < 2) {
    throw new Error('At least 2 players are required to create a table.');
  }
  if (players.length > config.maxSeats) {
    throw new Error(`Player count (${players.length}) exceeds maxSeats (${config.maxSeats}).`);
  }

  const seenSeats = new Set<number>();
  let totalChipsOnTable = 0;

  const seats: SeatState[] = players
    .map((p): SeatState => {
      if (!Number.isInteger(p.seatIndex) || p.seatIndex < 0 || p.seatIndex >= config.maxSeats) {
        throw new Error(`Invalid seatIndex ${p.seatIndex} for maxSeats ${config.maxSeats}.`);
      }
      if (seenSeats.has(p.seatIndex)) {
        throw new Error(`Duplicate seatIndex ${p.seatIndex}.`);
      }
      if (!Number.isInteger(p.stack) || p.stack < 0) {
        throw new Error(`Player stack must be a non-negative integer, got ${p.stack}.`);
      }
      seenSeats.add(p.seatIndex);
      totalChipsOnTable += p.stack;

      return {
        seatIndex: p.seatIndex,
        playerId: p.playerId,
        stack: p.stack,
        startingHandStack: p.stack,
        status: p.stack > 0 ? 'ACTIVE' : 'BUSTED',
        holeCards: null,
        streetCommitted: 0,
        totalCommitted: 0,
        folded: false,
        allIn: false,
        hasActedThisStreet: false,
        actedAtRaiseGeneration: 0,
      };
    })
    .sort((a, b) => a.seatIndex - b.seatIndex);

  return {
    schemaVersion: 1,
    config: { ...config },
    phase: 'IDLE',
    handNumber: 0,
    totalChipsOnTable,
    seats,
    buttonSeatIndex: -1,
    sbSeatIndex: null,
    bbSeatIndex: -1,
    actionSeatIndex: null,
    deck: {
      seed: 0,
      shuffledOrder: [],
      cursor: 0,
    },
    communityCards: [],
    pots: [],
    currentBet: 0,
    lastFullRaiseIncrement: config.bigBlind,
    fullRaiseGeneration: 1,
    blindLevelIndex: 0,
    handsPlayedAtBlindLevel: 0,
    eliminationsOrder: [],
    lastHandResult: null,
    events: [],
  };
}

/**
 * Verifies that every seat's stack and committed chips are non-negative integers
 * and sum exactly to `state.totalChipsOnTable`.
 */
export function assertChipConservation(state: TableState): void {
  let total = 0;
  for (const seat of state.seats) {
    if (!Number.isInteger(seat.stack) || seat.stack < 0) {
      throw new Error(
        `Chip conservation violated: invalid stack ${seat.stack} at seat ${seat.seatIndex}.`,
      );
    }
    if (!Number.isInteger(seat.totalCommitted) || seat.totalCommitted < 0) {
      throw new Error(
        `Chip conservation violated: invalid totalCommitted ${seat.totalCommitted} at seat ${seat.seatIndex}.`,
      );
    }
    total += seat.stack + seat.totalCommitted;
  }

  if (total !== state.totalChipsOnTable) {
    throw new Error(
      `Chip conservation violated: expected ${state.totalChipsOnTable}, got ${total}.`,
    );
  }
}

/**
 * Starts a new hand from `IDLE` or `HAND_OVER`.
 * Returns a new state whose `events` array contains only the events emitted by this transition.
 */
export function startHand(state: TableState, rng: RngProvider, seed = 0): TableState {
  if (state.phase !== 'IDLE' && state.phase !== 'HAND_OVER') {
    throw new Error(`Cannot start a hand from phase ${state.phase}.`);
  }

  const next = cloneState(state, []);
  const eligibleSeats = getEligibleActiveSeats(next.seats);
  if (eligibleSeats.length < 2) {
    throw new Error(
      `At least 2 active players with chips are required, found ${eligibleSeats.length}.`,
    );
  }

  // Tournament blind level progression.
  if (next.config.mode === 'tournament') {
    const handsPerLevel = next.config.handsPerBlindLevel ?? DEFAULT_HANDS_PER_BLIND_LEVEL;
    if (next.handsPlayedAtBlindLevel >= handsPerLevel) {
      next.blindLevelIndex += 1;
      next.handsPlayedAtBlindLevel = 0;
      const blindLevel = getBlindLevel(next.blindLevelIndex);
      next.config.smallBlind = blindLevel.smallBlind;
      next.config.bigBlind = blindLevel.bigBlind;
      next.events.push({
        type: 'BLINDS_LEVEL_UP',
        level: blindLevel.level,
        smallBlind: blindLevel.smallBlind,
        bigBlind: blindLevel.bigBlind,
      });
    }
  }

  const eligibleSet = new Set(eligibleSeats.map((s) => s.seatIndex));
  const maxSeats = next.config.maxSeats;
  const prevButtonSeatIndex = state.buttonSeatIndex;
  const prevSbSeatIndex = state.sbSeatIndex;
  const prevBbSeatIndex = state.bbSeatIndex;

  let buttonSeatIndex: number;
  let sbSeatIndex: number | null;
  let bbSeatIndex: number;

  if (prevBbSeatIndex === -1) {
    const firstEligible = eligibleSeats[0];
    if (!firstEligible) {
      throw new Error('No eligible seat available for initial button.');
    }
    buttonSeatIndex = firstEligible.seatIndex;
    if (eligibleSeats.length === 2) {
      sbSeatIndex = buttonSeatIndex;
      bbSeatIndex = nextEligibleClockwise(buttonSeatIndex, eligibleSet, maxSeats);
    } else {
      sbSeatIndex = nextEligibleClockwise(buttonSeatIndex, eligibleSet, maxSeats);
      bbSeatIndex = nextEligibleClockwise(sbSeatIndex, eligibleSet, maxSeats);
    }
  } else if (eligibleSeats.length === 2) {
    bbSeatIndex = nextEligibleClockwise(prevBbSeatIndex, eligibleSet, maxSeats);
    const other = eligibleSeats.find((s) => s.seatIndex !== bbSeatIndex);
    if (!other) {
      throw new Error('Heads-up button assignment failed.');
    }
    buttonSeatIndex = other.seatIndex;
    sbSeatIndex = buttonSeatIndex;
  } else {
    bbSeatIndex = nextEligibleClockwise(prevBbSeatIndex, eligibleSet, maxSeats);
    sbSeatIndex =
      eligibleSet.has(prevBbSeatIndex) && prevBbSeatIndex !== bbSeatIndex ? prevBbSeatIndex : null;

    if (
      prevSbSeatIndex !== null &&
      prevSbSeatIndex !== bbSeatIndex &&
      prevSbSeatIndex !== sbSeatIndex
    ) {
      buttonSeatIndex = prevSbSeatIndex;
    } else if (
      prevButtonSeatIndex !== -1 &&
      prevButtonSeatIndex !== bbSeatIndex &&
      prevButtonSeatIndex !== sbSeatIndex
    ) {
      buttonSeatIndex = prevButtonSeatIndex;
    } else {
      buttonSeatIndex = prevEligibleClockwise(sbSeatIndex ?? bbSeatIndex, eligibleSet, maxSeats);
    }
  }

  next.buttonSeatIndex = buttonSeatIndex;
  next.sbSeatIndex = sbSeatIndex;
  next.bbSeatIndex = bbSeatIndex;
  next.phase = 'DEAL_POST_BLINDS';
  next.communityCards = [];
  next.pots = [];
  next.actionSeatIndex = null;
  next.handNumber += 1;
  if (next.config.mode === 'tournament') {
    next.handsPlayedAtBlindLevel += 1;
  }

  // Reset per-hand seat fields.
  for (const seat of next.seats) {
    seat.startingHandStack = seat.stack;
    seat.holeCards = null;
    seat.streetCommitted = 0;
    seat.totalCommitted = 0;
    seat.allIn = false;
    seat.hasActedThisStreet = false;
    seat.actedAtRaiseGeneration = 0;
    seat.folded = !eligibleSet.has(seat.seatIndex);
  }

  next.events.push({
    type: 'HAND_STARTED',
    handNumber: next.handNumber,
    buttonSeatIndex,
    sbSeatIndex,
    bbSeatIndex,
    smallBlind: next.config.smallBlind,
    bigBlind: next.config.bigBlind,
  });

  // Post blinds.
  if (sbSeatIndex !== null) {
    const sbSeat = getSeatByIndex(next.seats, sbSeatIndex);
    const sbPosted = Math.min(next.config.smallBlind, sbSeat.stack);
    sbSeat.stack -= sbPosted;
    sbSeat.streetCommitted += sbPosted;
    sbSeat.totalCommitted += sbPosted;
    if (sbSeat.stack === 0) {
      sbSeat.allIn = true;
    }
    next.events.push({
      type: 'BLINDS_POSTED',
      seatIndex: sbSeatIndex,
      blindType: 'SB',
      amount: sbPosted,
      allIn: sbSeat.allIn,
    });
  }

  const bbSeat = getSeatByIndex(next.seats, bbSeatIndex);
  const bbPosted = Math.min(next.config.bigBlind, bbSeat.stack);
  bbSeat.stack -= bbPosted;
  bbSeat.streetCommitted += bbPosted;
  bbSeat.totalCommitted += bbPosted;
  if (bbSeat.stack === 0) {
    bbSeat.allIn = true;
  }
  next.events.push({
    type: 'BLINDS_POSTED',
    seatIndex: bbSeatIndex,
    blindType: 'BB',
    amount: bbPosted,
    allIn: bbSeat.allIn,
  });

  // Always initialize currentBet & lastFullRaiseIncrement to full bigBlind even if BB is all-in short.
  next.currentBet = next.config.bigBlind;
  next.lastFullRaiseIncrement = next.config.bigBlind;
  next.fullRaiseGeneration = 1;

  // Shuffle deck.
  const shuffled = shuffleDeck(rng);
  next.deck = {
    seed,
    shuffledOrder: Array.from(shuffled),
    cursor: 0,
  };

  // Deal 2 hole cards to each eligible seat.
  // HU deals BB then BTN/SB; 3+ deals clockwise starting left of BTN.
  const dealOrder: number[] = [];
  if (eligibleSeats.length === 2) {
    dealOrder.push(bbSeatIndex, buttonSeatIndex);
  } else {
    let cursorSeat = nextEligibleClockwise(buttonSeatIndex, eligibleSet, maxSeats);
    for (let i = 0; i < eligibleSeats.length; i++) {
      dealOrder.push(cursorSeat);
      cursorSeat = nextEligibleClockwise(cursorSeat, eligibleSet, maxSeats);
    }
  }

  const holeCardPairs = new Map<number, CardId[]>();
  for (const seatIdx of dealOrder) {
    holeCardPairs.set(seatIdx, []);
  }
  for (let round = 0; round < 2; round++) {
    for (const seatIdx of dealOrder) {
      const card = drawCard(next.deck);
      holeCardPairs.get(seatIdx)?.push(card);
    }
  }
  for (const [seatIdx, cards] of holeCardPairs.entries()) {
    const c1 = cards[0];
    const c2 = cards[1];
    if (c1 === undefined || c2 === undefined) {
      throw new Error(`Failed to deal 2 hole cards to seat ${seatIdx}.`);
    }
    const seat = getSeatByIndex(next.seats, seatIdx);
    seat.holeCards = [c1, c2];
  }

  // Snapshot pots for display (do not refund blinds during hand start).
  next.pots = buildPots(next.seats).pots;
  next.phase = 'PREFLOP';

  const canActPlayers = getCanActSeats(next.seats);
  const singlePlayerDone =
    canActPlayers.length === 1 &&
    canActPlayers[0] !== undefined &&
    canActPlayers[0].streetCommitted >= next.currentBet &&
    canActPlayers[0].hasActedThisStreet;

  if (canActPlayers.length === 0 || singlePlayerDone) {
    runAllInRunoutAndSettle(next, 'PREFLOP');
    return next;
  }

  const preflopStartAnchor =
    eligibleSeats.length === 2 ? (buttonSeatIndex - 1 + maxSeats) % maxSeats : bbSeatIndex;
  next.actionSeatIndex = findNextActionSeat(
    next.seats,
    preflopStartAnchor,
    maxSeats,
    next.currentBet,
    true,
  );

  return next;
}

function reopenOtherSeats(seats: SeatState[], actorSeatIndex: number): void {
  for (const seat of seats) {
    if (
      seat.seatIndex !== actorSeatIndex &&
      seat.status === 'ACTIVE' &&
      seat.holeCards !== null &&
      !seat.folded &&
      !seat.allIn
    ) {
      seat.hasActedThisStreet = false;
    }
  }
}

/**
 * Validates and applies a player action command immutably.
 * Returns a new state whose `events` array contains only the events emitted by this transition.
 */
export function applyAction(state: TableState, cmd: PlayerActionCommand): TableState {
  const validation = validateAction(state, cmd);
  if (!validation.valid) {
    throw new Error(`Invalid action (${cmd.type} by seat ${cmd.seatIndex}): ${validation.reason}`);
  }

  const next = cloneState(state, []);
  const seat = getSeatByIndex(next.seats, cmd.seatIndex);
  const toCall = Math.max(0, next.currentBet - seat.streetCommitted);
  const bigBlind = next.config.bigBlind;

  const commitChips = (delta: number): void => {
    seat.stack -= delta;
    seat.streetCommitted += delta;
    seat.totalCommitted += delta;
    if (seat.stack === 0) {
      seat.allIn = true;
    }
  };

  let eventAmount = 0;

  if (cmd.type === 'FOLD') {
    seat.folded = true;
    seat.hasActedThisStreet = true;
    seat.actedAtRaiseGeneration = next.fullRaiseGeneration;
  } else if (cmd.type === 'CHECK') {
    seat.hasActedThisStreet = true;
    seat.actedAtRaiseGeneration = next.fullRaiseGeneration;
  } else if (cmd.type === 'CALL') {
    const delta = Math.min(toCall, seat.stack);
    commitChips(delta);
    seat.hasActedThisStreet = true;
    seat.actedAtRaiseGeneration = next.fullRaiseGeneration;
    eventAmount = delta;
  } else if (cmd.type === 'BET') {
    const amount = cmd.amount;
    if (amount === undefined) {
      throw new Error('BET action requires an amount.');
    }
    commitChips(amount);
    next.currentBet = amount;
    next.lastFullRaiseIncrement = Math.max(bigBlind, amount);
    next.fullRaiseGeneration += 1;
    seat.hasActedThisStreet = true;
    seat.actedAtRaiseGeneration = next.fullRaiseGeneration;
    reopenOtherSeats(next.seats, seat.seatIndex);
    eventAmount = amount;
  } else if (cmd.type === 'RAISE') {
    const newBet = cmd.amount;
    if (newBet === undefined) {
      throw new Error('RAISE action requires an amount.');
    }
    const delta = newBet - seat.streetCommitted;
    const raiseDelta = newBet - next.currentBet;
    commitChips(delta);

    const full = isFullRaise(raiseDelta, next.lastFullRaiseIncrement, false, bigBlind);
    if (full) {
      next.lastFullRaiseIncrement = raiseDelta;
      next.fullRaiseGeneration += 1;
      reopenOtherSeats(next.seats, seat.seatIndex);
    }

    next.currentBet = newBet;
    seat.hasActedThisStreet = true;
    seat.actedAtRaiseGeneration = next.fullRaiseGeneration;
    eventAmount = delta;
  } else if (cmd.type === 'ALL_IN') {
    const maxRaiseTo = seat.streetCommitted + seat.stack;
    const delta = seat.stack;

    if (next.currentBet === 0) {
      // Normalized to BET.
      commitChips(delta);
      next.currentBet = maxRaiseTo;
      next.lastFullRaiseIncrement = Math.max(bigBlind, delta);
      next.fullRaiseGeneration += 1;
      seat.hasActedThisStreet = true;
      seat.actedAtRaiseGeneration = next.fullRaiseGeneration;
      reopenOtherSeats(next.seats, seat.seatIndex);
    } else if (maxRaiseTo <= next.currentBet) {
      // Normalized to CALL.
      commitChips(delta);
      seat.hasActedThisStreet = true;
      seat.actedAtRaiseGeneration = next.fullRaiseGeneration;
    } else {
      // Normalized to RAISE.
      const raiseDelta = maxRaiseTo - next.currentBet;
      commitChips(delta);

      const full = isFullRaise(raiseDelta, next.lastFullRaiseIncrement, false, bigBlind);
      if (full) {
        next.lastFullRaiseIncrement = raiseDelta;
        next.fullRaiseGeneration += 1;
        reopenOtherSeats(next.seats, seat.seatIndex);
      }

      next.currentBet = maxRaiseTo;
      seat.hasActedThisStreet = true;
      seat.actedAtRaiseGeneration = next.fullRaiseGeneration;
    }

    eventAmount = delta;
  }

  next.events.push({
    type: 'ACTION_APPLIED',
    seatIndex: seat.seatIndex,
    action: cmd.type,
    amount: eventAmount,
    streetCommitted: seat.streetCommitted,
    allIn: seat.allIn,
  });

  // Update pot snapshot before checking transitions.
  next.pots = buildPots(next.seats).pots;

  const remainingInHand = getInHandSeats(next.seats);
  if (remainingInHand.length === 1) {
    settleFoldWin(next);
    return next;
  }

  if (isStreetClosed(next.seats, next.currentBet)) {
    const currentStreet = next.phase as StreetName;
    const canAct = getCanActSeats(next.seats);

    if (canAct.length <= 1) {
      if (currentStreet !== 'RIVER') {
        runAllInRunoutAndSettle(next, currentStreet);
      } else {
        settleShowdown(next);
      }
      return next;
    }

    if (currentStreet === 'RIVER') {
      settleShowdown(next);
      return next;
    }

    resetStreetBettingState(next);
    const nextStreet = dealNextStreet(next);
    next.phase = nextStreet;
    next.actionSeatIndex = findNextActionSeat(
      next.seats,
      next.buttonSeatIndex,
      next.config.maxSeats,
      0,
      false,
    );
    return next;
  }

  next.actionSeatIndex = findNextActionSeat(
    next.seats,
    cmd.seatIndex,
    next.config.maxSeats,
    next.currentBet,
    true,
  );

  return next;
}

/**
 * Helper for Cash Games to add chips to a seat between hands (`IDLE` or `HAND_OVER`).
 */
export function rebuySeat(state: TableState, seatIndex: number, amount: number): TableState {
  if (state.config.mode !== 'cash') {
    throw new Error('rebuySeat is only allowed in cash game mode.');
  }
  if (state.phase !== 'IDLE' && state.phase !== 'HAND_OVER') {
    throw new Error(`Cannot rebuy during phase ${state.phase}.`);
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error(`Rebuy amount must be a positive integer, got ${amount}.`);
  }

  const next = cloneState(state, []);
  const seat = getSeatByIndex(next.seats, seatIndex);
  seat.stack += amount;
  seat.status = 'ACTIVE';
  next.totalChipsOnTable += amount;

  return next;
}
