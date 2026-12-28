import { create } from 'zustand';
import { buildBotObservation, decideBotAction } from '@ai/decisionEngine';
import { CANONICAL_BOTS, selectBotsForRoom } from '@ai/profiles';
import type { BotPersona } from '@ai/types';
import { getRoomById, getRoomEntryCost, isRoomUnlocked } from '@economy/rooms';
import { SNG_STARTING_STACK } from '@economy/walletRules';
import type { RoomId } from '@economy/types';
import { getLegalActions } from '@engine/bettingRules';
import { applyAction, createTableState, rebuySeat, startHand } from '@engine/tableStateMachine';
import {
  DEFAULT_HANDS_PER_BLIND_LEVEL,
  computeTournamentPayouts,
  getBlindLevel,
} from '@engine/tournamentClock';
import type {
  ActionType,
  GameMode,
  HandCategoryLabel,
  MaxSeats,
  PlayerActionCommand,
  RngProvider,
  TablePhase,
  TableState,
} from '@engine/types';
import { audioService } from '@services/audioService';
import { THEMES } from '@theme/themeTokens';
import { CryptoRng, createCryptoUuid } from '@services/cryptoRng';
import { hapticsService } from '@services/hapticsService';
import {
  getDefaultStorageContainer,
  type BotPersonaSnapshot,
  type StorageContainer,
} from '@storage/index';
import { usePlayerStore } from './usePlayerStore';
import { useSettingsStore } from './useSettingsStore';

const HERO_SEAT_INDEX = 0;
const MAX_SYNC_BOT_STEPS = 250;

const BETTING_PHASES: ReadonlySet<TablePhase> = new Set<TablePhase>([
  'PREFLOP',
  'FLOP',
  'TURN',
  'RIVER',
]);

const HAND_RANK_ORDER: Record<HandCategoryLabel, number> = {
  'High Card': 0,
  'One Pair': 1,
  'Two Pair': 2,
  'Three of a Kind': 3,
  Straight: 4,
  Flush: 5,
  'Full House': 6,
  'Four of a Kind': 7,
  'Straight Flush': 8,
  'Royal Flush': 9,
};

export type PreActionSetting = 'check_fold' | 'check' | 'call_any' | null;

export interface LastActionBadge {
  label: string;
  amount?: number;
}

export interface ShowdownBannerState {
  headline: string;
  subline?: string;
  winningCards: number[];
  heroWon: boolean;
  handLabelsBySeat: Record<number, HandCategoryLabel>;
}

export interface BlindsUpBannerState {
  level: number;
  smallBlind: number;
  bigBlind: number;
}

export interface TournamentResultState {
  placement: number;
  totalPlayers: number;
  payout: number;
  prizePool: number;
}

export interface StartMatchInput {
  roomId: RoomId;
  mode: GameMode;
  maxSeats: MaxSeats;
  buyIn: number;
}

export interface TableStoreState {
  sessionId: string | null;
  roomId: RoomId;
  mode: GameMode;
  maxSeats: MaxSeats;
  buyInTotal: number;
  handsPlayedInSession: number;
  handsWonInSession: number;
  biggestPotInSession: number;
  bestHandInSession: HandCategoryLabel | null;
  tableState: TableState | null;
  botsBySeat: Record<number, BotPersona>;
  lastActionBySeat: Record<number, LastActionBadge>;
  preAction: PreActionSetting;
  isBotThinking: boolean;
  showdownBanner: ShowdownBannerState | null;
  blindsUpBanner: BlindsUpBannerState | null;
  tournamentResult: TournamentResultState | null;
  needsRebuy: boolean;
  hasResumableSnapshot: boolean;
  errorMessage: string | null;

  checkResumableSnapshot: () => boolean;
  startMatch: (input: StartMatchInput) => boolean;
  resumeSavedMatch: () => boolean;
  dispatchHumanAction: (cmd: PlayerActionCommand) => boolean;
  setPreAction: (preAction: PreActionSetting) => void;
  advanceToNextHand: () => boolean;
  rebuyOrTopUpHero: (amount: number) => boolean;
  leaveTable: () => void;
  clearError: () => void;
}

const INITIAL_TABLE_STATE = {
  sessionId: null as string | null,
  roomId: 'kitchen_table' as RoomId,
  mode: 'cash' as GameMode,
  maxSeats: 6 as MaxSeats,
  buyInTotal: 0,
  handsPlayedInSession: 0,
  handsWonInSession: 0,
  biggestPotInSession: 0,
  bestHandInSession: null as HandCategoryLabel | null,
  tableState: null as TableState | null,
  botsBySeat: {} as Record<number, BotPersona>,
  lastActionBySeat: {} as Record<number, LastActionBadge>,
  preAction: null as PreActionSetting,
  isBotThinking: false,
  showdownBanner: null as ShowdownBannerState | null,
  blindsUpBanner: null as BlindsUpBannerState | null,
  tournamentResult: null as TournamentResultState | null,
  needsRebuy: false,
  hasResumableSnapshot: false,
  errorMessage: null as string | null,
};

// Module-level timers and mutable orchestration state kept outside Zustand.
let activeStorage: StorageContainer | null = null;
let pendingBotTimer: ReturnType<typeof setTimeout> | null = null;
let instantTimersForTest = false;
let rngOverride: RngProvider | null = null;
let activeSessionEpoch = 0;

let preflopAggressorSeatIndex: number | null = null;
let preflopRaiseCount = 0;
let heroSawFlopInCurrentHand = false;
let heroBestHandInCurrentHand: HandCategoryLabel | null = null;

function resolveStorage(): StorageContainer {
  if (activeStorage) {
    return activeStorage;
  }
  return getDefaultStorageContainer();
}

function resolveRng(): RngProvider {
  if (rngOverride) {
    return rngOverride;
  }
  return new CryptoRng();
}

function nextDeckSeed(): number {
  return resolveRng().nextInt(0x7fffffff);
}

function resetHandTracking(): void {
  preflopAggressorSeatIndex = null;
  preflopRaiseCount = 0;
  heroSawFlopInCurrentHand = false;
  heroBestHandInCurrentHand = null;
}

function cancelBotTimerInternal(): void {
  if (pendingBotTimer !== null) {
    clearTimeout(pendingBotTimer);
    pendingBotTimer = null;
  }
}

export function clearPendingTimers(): void {
  activeSessionEpoch += 1;
  cancelBotTimerInternal();
  if (useTableStore.getState().isBotThinking) {
    useTableStore.setState({ isBotThinking: false });
  }
}

export function setInstantTimersForTest(enabled: boolean): void {
  instantTimersForTest = enabled;
}

export function setRngForTest(rng: RngProvider | null): void {
  rngOverride = rng;
}

export function setTableStorageForTest(storage: StorageContainer | null): void {
  activeStorage = storage;
}

function pickStrongerHand(
  current: HandCategoryLabel | null,
  candidate: HandCategoryLabel | null,
): HandCategoryLabel | null {
  if (!candidate) return current;
  if (!current) return candidate;
  return HAND_RANK_ORDER[candidate] > HAND_RANK_ORDER[current] ? candidate : current;
}

function formatActionLabel(action: ActionType): string {
  switch (action) {
    case 'FOLD':
      return 'Fold';
    case 'CHECK':
      return 'Check';
    case 'CALL':
      return 'Call';
    case 'BET':
      return 'Bet';
    case 'RAISE':
      return 'Raise';
    case 'ALL_IN':
      return 'All-In';
  }
}

function triggerActionFeedback(action: ActionType): void {
  switch (action) {
    case 'FOLD':
      void audioService.play('fold');
      hapticsService.fold();
      break;
    case 'CHECK':
      void audioService.play('check');
      hapticsService.checkTap();
      break;
    case 'CALL':
    case 'BET':
      void audioService.play('chip');
      hapticsService.chipSlide();
      break;
    case 'RAISE':
      void audioService.play('raise');
      hapticsService.raiseConfirm();
      break;
    case 'ALL_IN':
      void audioService.play('all_in');
      hapticsService.allIn();
      break;
  }
}

function toBotSnapshots(
  botsBySeat: Record<number, BotPersona>,
  difficulty: ReturnType<typeof getRoomById>['aiDifficulty'],
): BotPersonaSnapshot[] {
  return Object.entries(botsBySeat)
    .map(([seatKey, persona]) => ({
      seatIndex: Number(seatKey),
      playerId: persona.id,
      displayName: persona.displayName,
      archetype: persona.archetype,
      difficulty,
      avatarId: persona.accentColor,
    }))
    .sort((a, b) => a.seatIndex - b.seatIndex);
}

function restoreBotsFromSnapshot(bots: readonly BotPersonaSnapshot[]): Record<number, BotPersona> {
  const restored: Record<number, BotPersona> = {};
  for (const snap of bots) {
    const canonical = CANONICAL_BOTS.find((b) => b.id === snap.playerId);
    if (canonical) {
      restored[snap.seatIndex] = canonical;
    } else {
      const parts = snap.displayName.split('_');
      const initials = parts
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join('')
        .padEnd(2, 'B')
        .slice(0, 2);
      restored[snap.seatIndex] = {
        id: snap.playerId,
        displayName: snap.displayName,
        initials,
        archetype: snap.archetype as BotPersona['archetype'],
        accentColor: snap.avatarId ?? THEMES.abyss.accentPrimary,
        minTierIndex: 0,
        maxTierIndex: 5,
      };
    }
  }
  return restored;
}

function persistSnapshot(
  sessionId: string,
  roomId: RoomId,
  mode: GameMode,
  maxSeats: MaxSeats,
  buyInTotal: number,
  tableState: TableState,
  botsBySeat: Record<number, BotPersona>,
): void {
  const storage = resolveStorage();
  const room = getRoomById(roomId);
  storage.snapshotRepo.saveMatchSnapshot({
    sessionId,
    mode,
    roomId,
    tableSize: maxSeats,
    handNumber: tableState.handNumber,
    blindLevel: tableState.blindLevelIndex + 1,
    tableState,
    bots: toBotSnapshots(botsBySeat, room.aiDifficulty),
    humanSeatIndex: HERO_SEAT_INDEX,
    buyInTotal,
    updatedAt: Date.now(),
  });
}

function seatDisplayName(seatIndex: number, botsBySeat: Record<number, BotPersona>): string {
  if (seatIndex === HERO_SEAT_INDEX) {
    return usePlayerStore.getState().profile?.username ?? 'You';
  }
  return botsBySeat[seatIndex]?.displayName ?? `Seat ${seatIndex + 1}`;
}

function getPreActionCommand(
  tableState: TableState,
  preAction: PreActionSetting,
): PlayerActionCommand | null {
  if (!preAction || !BETTING_PHASES.has(tableState.phase)) {
    return null;
  }
  if (tableState.actionSeatIndex !== HERO_SEAT_INDEX) {
    return null;
  }

  const bounds = getLegalActions(tableState, HERO_SEAT_INDEX);
  if (preAction === 'check_fold') {
    if (bounds.canCheck) return { type: 'CHECK', seatIndex: HERO_SEAT_INDEX };
    if (bounds.canFold) return { type: 'FOLD', seatIndex: HERO_SEAT_INDEX };
    return null;
  }
  if (preAction === 'check') {
    return bounds.canCheck ? { type: 'CHECK', seatIndex: HERO_SEAT_INDEX } : null;
  }
  // call_any
  if (bounds.canCheck) return { type: 'CHECK', seatIndex: HERO_SEAT_INDEX };
  if (bounds.canCall) return { type: 'CALL', seatIndex: HERO_SEAT_INDEX };
  return null;
}

function applyTransitionAndEffects(
  previousState: TableState | null,
  nextState: TableState,
  context: {
    sessionId: string;
    roomId: RoomId;
    mode: GameMode;
    maxSeats: MaxSeats;
    buyInTotal: number;
    botsBySeat: Record<number, BotPersona>;
    prevLastActions: Record<number, LastActionBadge>;
    isFromHumanOrBotAction: boolean;
  },
): {
  lastActionBySeat: Record<number, LastActionBadge>;
  showdownBanner: ShowdownBannerState | null;
  blindsUpBanner: BlindsUpBannerState | null;
  tournamentResult: TournamentResultState | null;
  handsPlayedInSession: number;
  handsWonInSession: number;
  biggestPotInSession: number;
  bestHandInSession: HandCategoryLabel | null;
} {
  const storage = resolveStorage();
  const room = getRoomById(context.roomId);
  const storeSnap = useTableStore.getState();

  let lastActionBySeat: Record<number, LastActionBadge> = { ...context.prevLastActions };
  let showdownBanner: ShowdownBannerState | null = null;
  let blindsUpBanner: BlindsUpBannerState | null = null;
  let tournamentResult: TournamentResultState | null = null;

  let handsPlayedInSession = storeSnap.handsPlayedInSession;
  let handsWonInSession = storeSnap.handsWonInSession;
  let biggestPotInSession = storeSnap.biggestPotInSession;
  let bestHandInSession = storeSnap.bestHandInSession;

  const handLabelsBySeat: Record<number, HandCategoryLabel> = {};
  let heroWonAmount = 0;
  let totalPotAwarded = 0;
  const winningCardsSet = new Set<number>();
  const primaryWinnerSeats: number[] = [];
  let completedSummary:
    Extract<TableState['events'][number], { type: 'HAND_COMPLETED' }>['summary'] | null = null;
  let finishedPlacements: number[] | null = null;

  for (const event of nextState.events) {
    if (event.type === 'ACTION_APPLIED') {
      const badge: LastActionBadge = {
        label: formatActionLabel(event.action),
        amount:
          event.amount > 0 && event.action !== 'FOLD' && event.action !== 'CHECK'
            ? event.amount
            : undefined,
      };
      lastActionBySeat[event.seatIndex] = badge;

      if (previousState?.phase === 'PREFLOP') {
        const raisedBet =
          event.action === 'RAISE' ||
          (event.action === 'ALL_IN' && event.streetCommitted > previousState.currentBet);
        if (raisedBet) {
          preflopAggressorSeatIndex = event.seatIndex;
          preflopRaiseCount += 1;
        }
      }
    } else if (event.type === 'STREET_DEALT') {
      lastActionBySeat = {};
      if (event.street === 'FLOP') {
        const heroSeat = nextState.seats.find((s) => s.seatIndex === HERO_SEAT_INDEX);
        if (heroSeat && heroSeat.status === 'ACTIVE' && !heroSeat.folded) {
          heroSawFlopInCurrentHand = true;
        }
      }
    } else if (event.type === 'BLINDS_LEVEL_UP') {
      blindsUpBanner = {
        level: event.level,
        smallBlind: event.smallBlind,
        bigBlind: event.bigBlind,
      };
    } else if (event.type === 'SHOWDOWN_EVALUATED') {
      for (const h of event.hands) {
        handLabelsBySeat[h.seatIndex] = h.label;
        if (h.seatIndex === HERO_SEAT_INDEX) {
          heroBestHandInCurrentHand = pickStrongerHand(heroBestHandInCurrentHand, h.label);
        }
      }
    } else if (event.type === 'POT_AWARDED') {
      totalPotAwarded += event.payout.amount;
      for (const winner of event.payout.winners) {
        if (!primaryWinnerSeats.includes(winner.seatIndex)) {
          primaryWinnerSeats.push(winner.seatIndex);
        }
        if (winner.seatIndex === HERO_SEAT_INDEX) {
          heroWonAmount += winner.amount;
        }
        if (winner.best5Cards) {
          for (const card of winner.best5Cards) {
            winningCardsSet.add(card);
          }
        }
      }
    } else if (event.type === 'HAND_COMPLETED') {
      completedSummary = event.summary;
    } else if (event.type === 'TOURNAMENT_FINISHED') {
      finishedPlacements = event.placements;
    }
  }

  let heroPlacement: number | undefined;
  if (finishedPlacements) {
    const idx = finishedPlacements.indexOf(HERO_SEAT_INDEX);
    heroPlacement = idx >= 0 ? idx + 1 : context.maxSeats;
    const prizePool = context.maxSeats * room.sngBuyIn;
    const payouts = computeTournamentPayouts(prizePool, context.maxSeats);
    const payout = payouts[heroPlacement - 1] ?? 0;

    tournamentResult = {
      placement: heroPlacement,
      totalPlayers: context.maxSeats,
      payout,
      prizePool,
    };
  }

  if (completedSummary) {
    const heroWon = heroWonAmount > 0;
    const heroSeat = nextState.seats.find((s) => s.seatIndex === HERO_SEAT_INDEX);
    const heroNetDelta = heroSeat ? heroSeat.stack - heroSeat.startingHandStack : 0;

    let headline = 'Hand Complete';
    let subline: string | undefined;

    if (heroWon) {
      headline = primaryWinnerSeats.length > 1 ? 'Split Pot!' : 'You Win!';
      const label = handLabelsBySeat[HERO_SEAT_INDEX];
      subline = label ? `${label} • +${heroWonAmount}` : `+${heroWonAmount}`;
    } else if (primaryWinnerSeats.length > 0) {
      const winnerIdx = primaryWinnerSeats[0]!;
      const winnerName = seatDisplayName(winnerIdx, context.botsBySeat);
      headline = primaryWinnerSeats.length > 1 ? 'Split Pot' : `${winnerName} wins`;
      const label = handLabelsBySeat[winnerIdx];
      subline = label ? `${label} • ${totalPotAwarded}` : `${totalPotAwarded}`;
    }

    showdownBanner = {
      headline,
      subline,
      winningCards: Array.from(winningCardsSet),
      heroWon,
      handLabelsBySeat,
    };

    handsPlayedInSession += 1;
    if (heroWon) {
      handsWonInSession += 1;
      biggestPotInSession = Math.max(biggestPotInSession, heroWonAmount);
      void audioService.play('win');
      hapticsService.winPot();
    }
    bestHandInSession = pickStrongerHand(bestHandInSession, heroBestHandInCurrentHand);

    usePlayerStore.getState().recordCompletedHand({
      won: heroWon,
      sawFlop: heroSawFlopInCurrentHand,
      potWonAmount: heroWon ? heroWonAmount : 0,
      bigBlind: nextState.config.bigBlind,
      bestHandCategory: heroBestHandInCurrentHand,
      roomMultiplier: room.xpMultiplier,
      isTournament: context.mode === 'tournament',
      tournamentPlacement: heroPlacement,
      roomId: context.roomId,
      maxSeats: context.maxSeats,
      wentToShowdown: completedSummary.wentToShowdown,
      wonAllIn:
        heroWon &&
        Boolean(nextState.seats.find((s) => s.seatIndex === HERO_SEAT_INDEX)?.allIn),
      wonWithoutShowdown: heroWon && !completedSummary.wentToShowdown,
    });

    try {
      storage.sessionRepo.updateSession(context.sessionId, {
        handsPlayed: handsPlayedInSession,
        handsWon: handsWonInSession,
        biggestPot: biggestPotInSession,
        bestHandCategory: bestHandInSession,
      });
      storage.sessionRepo.recordHandHistorySummary({
        handId: createCryptoUuid(),
        sessionId: context.sessionId,
        roomId: context.roomId,
        mode: context.mode,
        handNumber: completedSummary.handNumber,
        totalPot: totalPotAwarded,
        humanNetDelta: heroNetDelta,
        humanWon: heroWon,
        bestHandCategory: heroBestHandInCurrentHand,
        wentToShowdown: completedSummary.wentToShowdown,
        createdAt: Date.now(),
      });
    } catch {
      // Do not break live gameplay if optional history logging fails.
    }
  }

  if (tournamentResult && heroPlacement !== undefined) {
    usePlayerStore.getState().creditTournamentPayout(tournamentResult.payout, context.sessionId, {
      placement: tournamentResult.placement,
      totalPlayers: tournamentResult.totalPlayers,
      prizePool: tournamentResult.prizePool,
    });
    usePlayerStore
      .getState()
      .recordTournamentCompleted(context.roomId, context.maxSeats, tournamentResult.placement);

    try {
      storage.sessionRepo.completeSession(context.sessionId, {
        cashOutTotal: tournamentResult.payout,
        handsPlayed: handsPlayedInSession,
        handsWon: handsWonInSession,
        biggestPot: biggestPotInSession,
        bestHandCategory: bestHandInSession,
        tournamentPlacement: tournamentResult.placement,
        status: 'completed',
      });
    } catch {
      // Ignore if session already closed
    }

    storage.snapshotRepo.clearActiveMatchSnapshot();
  } else {
    persistSnapshot(
      context.sessionId,
      context.roomId,
      context.mode,
      context.maxSeats,
      context.buyInTotal,
      nextState,
      context.botsBySeat,
    );
  }

  return {
    lastActionBySeat,
    showdownBanner,
    blindsUpBanner,
    tournamentResult,
    handsPlayedInSession,
    handsWonInSession,
    biggestPotInSession,
    bestHandInSession,
  };
}

function executeSingleBotDecision(expectedEpoch: number): boolean {
  if (expectedEpoch !== activeSessionEpoch) {
    return false;
  }

  const state = useTableStore.getState();
  const { tableState, sessionId, roomId, mode, maxSeats, buyInTotal, botsBySeat } = state;
  if (!tableState || !sessionId) {
    useTableStore.setState({ isBotThinking: false });
    return false;
  }
  if (!BETTING_PHASES.has(tableState.phase)) {
    useTableStore.setState({ isBotThinking: false });
    return false;
  }

  const actingSeatIndex = tableState.actionSeatIndex;
  if (actingSeatIndex === null || actingSeatIndex === HERO_SEAT_INDEX) {
    useTableStore.setState({ isBotThinking: false });
    return false;
  }

  const botPersona = botsBySeat[actingSeatIndex];
  if (!botPersona) {
    useTableStore.setState({
      isBotThinking: false,
      errorMessage: `Missing bot for seat ${actingSeatIndex}`,
    });
    return false;
  }

  const room = getRoomById(roomId);
  const speedSetting = useSettingsStore.getState().botSpeed;
  const rng = resolveRng();

  const observation = buildBotObservation(tableState, actingSeatIndex, botPersona, {
    isPreflopAggressor: preflopAggressorSeatIndex === actingSeatIndex,
    preflopRaiseCount,
    speedSetting,
  });

  const decision = decideBotAction(observation, room.aiDifficulty, rng);

  let nextState: TableState;
  try {
    nextState = applyAction(tableState, decision.command);
  } catch (err) {
    const fallbackBounds = getLegalActions(tableState, actingSeatIndex);
    const safeCmd: PlayerActionCommand = fallbackBounds.canCheck
      ? { type: 'CHECK', seatIndex: actingSeatIndex }
      : fallbackBounds.canFold
        ? { type: 'FOLD', seatIndex: actingSeatIndex }
        : { type: 'CALL', seatIndex: actingSeatIndex };
    try {
      nextState = applyAction(tableState, safeCmd);
    } catch {
      const message = err instanceof Error ? err.message : 'Bot action failed.';
      useTableStore.setState({ isBotThinking: false, errorMessage: message });
      return false;
    }
  }

  triggerActionFeedback(decision.command.type);

  const effects = applyTransitionAndEffects(tableState, nextState, {
    sessionId,
    roomId,
    mode,
    maxSeats,
    buyInTotal,
    botsBySeat,
    prevLastActions: state.lastActionBySeat,
    isFromHumanOrBotAction: true,
  });

  useTableStore.setState({
    tableState: nextState,
    lastActionBySeat: effects.lastActionBySeat,
    showdownBanner: effects.showdownBanner ?? state.showdownBanner,
    blindsUpBanner: effects.blindsUpBanner ?? state.blindsUpBanner,
    tournamentResult: effects.tournamentResult ?? state.tournamentResult,
    handsPlayedInSession: effects.handsPlayedInSession,
    handsWonInSession: effects.handsWonInSession,
    biggestPotInSession: effects.biggestPotInSession,
    bestHandInSession: effects.bestHandInSession,
    isBotThinking: false,
    hasResumableSnapshot: nextState.phase === 'TOURNAMENT_END' ? false : state.hasResumableSnapshot,
  });

  return true;
}

function tryApplyPreActionIfReady(): boolean {
  const state = useTableStore.getState();
  if (!state.tableState || !state.preAction) {
    return false;
  }
  const cmd = getPreActionCommand(state.tableState, state.preAction);
  if (!cmd) {
    return false;
  }
  useTableStore.setState({ preAction: null });
  return useTableStore.getState().dispatchHumanAction(cmd);
}

function scheduleBotLoop(): void {
  cancelBotTimerInternal();
  const expectedEpoch = activeSessionEpoch;

  if (instantTimersForTest) {
    let steps = 0;
    while (steps < MAX_SYNC_BOT_STEPS) {
      if (expectedEpoch !== activeSessionEpoch) {
        return;
      }
      const current = useTableStore.getState();
      const ts = current.tableState;
      if (!ts || !BETTING_PHASES.has(ts.phase) || ts.actionSeatIndex === null) {
        if (current.isBotThinking) {
          useTableStore.setState({ isBotThinking: false });
        }
        return;
      }
      if (ts.actionSeatIndex === HERO_SEAT_INDEX) {
        if (current.preAction) {
          const applied = tryApplyPreActionIfReady();
          if (applied) {
            steps += 1;
            continue;
          }
        }
        if (current.isBotThinking) {
          useTableStore.setState({ isBotThinking: false });
        }
        return;
      }
      const progressed = executeSingleBotDecision(expectedEpoch);
      if (!progressed) {
        return;
      }
      steps += 1;
    }
    return;
  }

  const current = useTableStore.getState();
  const ts = current.tableState;
  if (!ts || !BETTING_PHASES.has(ts.phase) || ts.actionSeatIndex === null) {
    if (current.isBotThinking) {
      useTableStore.setState({ isBotThinking: false });
    }
    return;
  }

  if (ts.actionSeatIndex === HERO_SEAT_INDEX) {
    if (current.preAction) {
      pendingBotTimer = setTimeout(() => {
        pendingBotTimer = null;
        if (expectedEpoch !== activeSessionEpoch) return;
        tryApplyPreActionIfReady();
      }, 60);
    } else if (current.isBotThinking) {
      useTableStore.setState({ isBotThinking: false });
    }
    return;
  }

  const actingSeatIndex = ts.actionSeatIndex;
  const botPersona = current.botsBySeat[actingSeatIndex];
  const speedSetting = useSettingsStore.getState().botSpeed;
  const room = getRoomById(current.roomId);

  let thinkTimeMs = speedSetting === 'instant' ? 50 : speedSetting === 'fast' ? 240 : 550;
  if (botPersona) {
    try {
      const obs = buildBotObservation(ts, actingSeatIndex, botPersona, {
        isPreflopAggressor: preflopAggressorSeatIndex === actingSeatIndex,
        preflopRaiseCount,
        speedSetting,
      });
      thinkTimeMs = decideBotAction(obs, room.aiDifficulty, resolveRng()).thinkTimeMs;
    } catch {
      // Keep default think time if previewing fails
    }
  }

  useTableStore.setState({ isBotThinking: true });

  pendingBotTimer = setTimeout(() => {
    pendingBotTimer = null;
    if (expectedEpoch !== activeSessionEpoch) {
      return;
    }
    const progressed = executeSingleBotDecision(expectedEpoch);
    if (progressed && expectedEpoch === activeSessionEpoch) {
      scheduleBotLoop();
    }
  }, thinkTimeMs);
}

export const useTableStore = create<TableStoreState>((set, get) => ({
  ...INITIAL_TABLE_STATE,

  checkResumableSnapshot: () => {
    const snapshot = resolveStorage().snapshotRepo.loadActiveMatchSnapshot();
    const hasResumable = snapshot !== null && snapshot.tableState.phase !== 'TOURNAMENT_END';
    set({ hasResumableSnapshot: hasResumable });
    return hasResumable;
  },

  startMatch: ({ roomId, mode, maxSeats, buyIn }) => {
    clearPendingTimers();
    const storage = resolveStorage();
    const playerStore = usePlayerStore.getState();
    const profile = playerStore.profile ?? playerStore.bootstrap(storage);
    const room = getRoomById(roomId);

    if (!isRoomUnlocked(room, profile.level, profile.chipBalance)) {
      set({ errorMessage: `${room.nameEn} is currently locked.` });
      return false;
    }

    const debitAmount = mode === 'cash' ? buyIn : getRoomEntryCost(room, 'tournament');
    if (mode === 'cash') {
      if (!Number.isInteger(buyIn) || buyIn < room.minBuyIn || buyIn > room.maxBuyIn) {
        set({
          errorMessage: `Buy-in must be between ${room.minBuyIn} and ${room.maxBuyIn}.`,
        });
        return false;
      }
    }

    if (profile.chipBalance < debitAmount) {
      set({ errorMessage: 'Insufficient chips to join this table.' });
      return false;
    }

    const sessionId = createCryptoUuid();
    try {
      playerStore.debitTableBuyIn(
        mode === 'cash' ? 'cash_buy_in' : 'tournament_buy_in',
        debitAmount,
        sessionId,
        { roomId, mode, maxSeats },
      );

      storage.sessionRepo.createSession({
        sessionId,
        mode,
        roomId,
        tableSize: maxSeats,
        aiDifficulty: room.aiDifficulty,
        buyInTotal: debitAmount,
      });
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : 'Unable to start match.',
      });
      return false;
    }

    const rng = resolveRng();
    const selectedBots = selectBotsForRoom(room.aiDifficulty, maxSeats - 1, rng);
    const botsBySeat: Record<number, BotPersona> = {};
    const initialPlayers: Array<{ seatIndex: number; playerId: string; stack: number }> = [
      {
        seatIndex: HERO_SEAT_INDEX,
        playerId: profile.id,
        stack: mode === 'cash' ? buyIn : SNG_STARTING_STACK,
      },
    ];

    selectedBots.forEach((bot, idx) => {
      const seatIndex = idx + 1;
      botsBySeat[seatIndex] = bot;
      initialPlayers.push({
        seatIndex,
        playerId: bot.id,
        stack: mode === 'cash' ? room.maxBuyIn : SNG_STARTING_STACK,
      });
    });

    const levelOne = getBlindLevel(0);
    const idleState = createTableState(
      {
        mode,
        maxSeats,
        smallBlind: mode === 'cash' ? room.smallBlind : levelOne.smallBlind,
        bigBlind: mode === 'cash' ? room.bigBlind : levelOne.bigBlind,
        handsPerBlindLevel: mode === 'tournament' ? DEFAULT_HANDS_PER_BLIND_LEVEL : undefined,
      },
      initialPlayers,
    );

    resetHandTracking();
    const firstHandState = startHand(idleState, rng, nextDeckSeed());

    void audioService.play('deal');
    hapticsService.deal();

    set({
      sessionId,
      roomId,
      mode,
      maxSeats,
      buyInTotal: debitAmount,
      handsPlayedInSession: 0,
      handsWonInSession: 0,
      biggestPotInSession: 0,
      bestHandInSession: null,
      tableState: firstHandState,
      botsBySeat,
      lastActionBySeat: {},
      preAction: null,
      isBotThinking: false,
      showdownBanner: null,
      blindsUpBanner: null,
      tournamentResult: null,
      needsRebuy: false,
      hasResumableSnapshot: false,
      errorMessage: null,
    });

    const effects = applyTransitionAndEffects(idleState, firstHandState, {
      sessionId,
      roomId,
      mode,
      maxSeats,
      buyInTotal: debitAmount,
      botsBySeat,
      prevLastActions: {},
      isFromHumanOrBotAction: false,
    });

    set({
      lastActionBySeat: effects.lastActionBySeat,
      showdownBanner: effects.showdownBanner,
      blindsUpBanner: effects.blindsUpBanner,
      tournamentResult: effects.tournamentResult,
      handsPlayedInSession: effects.handsPlayedInSession,
      handsWonInSession: effects.handsWonInSession,
      biggestPotInSession: effects.biggestPotInSession,
      bestHandInSession: effects.bestHandInSession,
    });

    scheduleBotLoop();
    return true;
  },

  resumeSavedMatch: () => {
    clearPendingTimers();
    const storage = resolveStorage();
    const snapshot = storage.snapshotRepo.loadActiveMatchSnapshot();
    if (!snapshot || snapshot.tableState.phase === 'TOURNAMENT_END') {
      set({ hasResumableSnapshot: false });
      return false;
    }

    const botsBySeat = restoreBotsFromSnapshot(snapshot.bots);
    const matchingSession = storage.sessionRepo
      .listRecentSessions(20)
      .find((s) => s.sessionId === snapshot.sessionId);

    resetHandTracking();

    const heroSeat = snapshot.tableState.seats.find((s) => s.seatIndex === HERO_SEAT_INDEX);
    const needsRebuy =
      snapshot.mode === 'cash' &&
      (snapshot.tableState.phase === 'HAND_OVER' || snapshot.tableState.phase === 'IDLE') &&
      (heroSeat?.stack ?? 0) <= 0;

    set({
      sessionId: snapshot.sessionId,
      roomId: snapshot.roomId,
      mode: snapshot.mode,
      maxSeats: snapshot.tableSize,
      buyInTotal: snapshot.buyInTotal,
      handsPlayedInSession: matchingSession?.handsPlayed ?? 0,
      handsWonInSession: matchingSession?.handsWon ?? 0,
      biggestPotInSession: matchingSession?.biggestPot ?? 0,
      bestHandInSession: matchingSession?.bestHandCategory ?? null,
      tableState: snapshot.tableState,
      botsBySeat,
      lastActionBySeat: {},
      preAction: null,
      isBotThinking: false,
      showdownBanner: null,
      blindsUpBanner: null,
      tournamentResult: null,
      needsRebuy,
      hasResumableSnapshot: false,
      errorMessage: null,
    });

    if (
      BETTING_PHASES.has(snapshot.tableState.phase) &&
      snapshot.tableState.actionSeatIndex !== null &&
      snapshot.tableState.actionSeatIndex !== HERO_SEAT_INDEX
    ) {
      scheduleBotLoop();
    }

    return true;
  },

  dispatchHumanAction: (cmd) => {
    const state = get();
    const { tableState, sessionId, roomId, mode, maxSeats, buyInTotal, botsBySeat } = state;
    if (!tableState || !sessionId) {
      return false;
    }
    if (cmd.seatIndex !== HERO_SEAT_INDEX) {
      set({ errorMessage: 'Invalid seat for human action.' });
      return false;
    }

    let nextState: TableState;
    try {
      nextState = applyAction(tableState, cmd);
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : 'Action is not legal right now.',
      });
      return false;
    }

    triggerActionFeedback(cmd.type);

    const effects = applyTransitionAndEffects(tableState, nextState, {
      sessionId,
      roomId,
      mode,
      maxSeats,
      buyInTotal,
      botsBySeat,
      prevLastActions: state.lastActionBySeat,
      isFromHumanOrBotAction: true,
    });

    set({
      tableState: nextState,
      lastActionBySeat: effects.lastActionBySeat,
      preAction: null,
      showdownBanner: effects.showdownBanner ?? state.showdownBanner,
      blindsUpBanner: effects.blindsUpBanner ?? state.blindsUpBanner,
      tournamentResult: effects.tournamentResult ?? state.tournamentResult,
      handsPlayedInSession: effects.handsPlayedInSession,
      handsWonInSession: effects.handsWonInSession,
      biggestPotInSession: effects.biggestPotInSession,
      bestHandInSession: effects.bestHandInSession,
      isBotThinking: false,
      errorMessage: null,
    });

    if (BETTING_PHASES.has(nextState.phase)) {
      scheduleBotLoop();
    }

    return true;
  },

  setPreAction: (preAction) => {
    set({ preAction });
    const state = get();
    if (
      preAction &&
      state.tableState &&
      BETTING_PHASES.has(state.tableState.phase) &&
      state.tableState.actionSeatIndex === HERO_SEAT_INDEX
    ) {
      scheduleBotLoop();
    }
  },

  advanceToNextHand: () => {
    clearPendingTimers();
    const state = get();
    const { tableState, sessionId, roomId, mode, maxSeats, buyInTotal, botsBySeat } = state;
    if (!tableState || !sessionId) {
      return false;
    }
    if (tableState.phase !== 'HAND_OVER' && tableState.phase !== 'IDLE') {
      return false;
    }

    const room = getRoomById(roomId);
    let workingState = tableState;

    if (mode === 'cash') {
      for (const seat of workingState.seats) {
        if (seat.seatIndex > HERO_SEAT_INDEX && seat.stack === 0) {
          workingState = rebuySeat(workingState, seat.seatIndex, room.maxBuyIn);
        }
      }

      const heroSeat = workingState.seats.find((s) => s.seatIndex === HERO_SEAT_INDEX);
      if (!heroSeat || heroSeat.stack === 0) {
        persistSnapshot(sessionId, roomId, mode, maxSeats, buyInTotal, workingState, botsBySeat);
        set({
          tableState: workingState,
          showdownBanner: null,
          blindsUpBanner: null,
          lastActionBySeat: {},
          preAction: null,
          needsRebuy: true,
        });
        return false;
      }
    }

    resetHandTracking();
    let nextState: TableState;
    try {
      nextState = startHand(workingState, resolveRng(), nextDeckSeed());
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : 'Unable to start next hand.',
      });
      return false;
    }

    void audioService.play('deal');
    hapticsService.deal();

    set({
      showdownBanner: null,
      blindsUpBanner: null,
      lastActionBySeat: {},
      preAction: null,
      needsRebuy: false,
      errorMessage: null,
    });

    const effects = applyTransitionAndEffects(workingState, nextState, {
      sessionId,
      roomId,
      mode,
      maxSeats,
      buyInTotal,
      botsBySeat,
      prevLastActions: {},
      isFromHumanOrBotAction: false,
    });

    set({
      tableState: nextState,
      lastActionBySeat: effects.lastActionBySeat,
      showdownBanner: effects.showdownBanner,
      blindsUpBanner: effects.blindsUpBanner,
      tournamentResult: effects.tournamentResult,
      handsPlayedInSession: effects.handsPlayedInSession,
      handsWonInSession: effects.handsWonInSession,
      biggestPotInSession: effects.biggestPotInSession,
      bestHandInSession: effects.bestHandInSession,
    });

    scheduleBotLoop();
    return true;
  },

  rebuyOrTopUpHero: (amount) => {
    const state = get();
    const { tableState, sessionId, roomId, mode, maxSeats, buyInTotal, botsBySeat } = state;
    if (!tableState || !sessionId || mode !== 'cash') {
      return false;
    }
    if (tableState.phase !== 'HAND_OVER' && tableState.phase !== 'IDLE') {
      set({ errorMessage: 'You can only top up between hands.' });
      return false;
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      set({ errorMessage: 'Top-up amount must be a positive whole number.' });
      return false;
    }

    const heroSeat = tableState.seats.find((s) => s.seatIndex === HERO_SEAT_INDEX);
    const room = getRoomById(roomId);
    if (!heroSeat || heroSeat.stack + amount > room.maxBuyIn) {
      set({ errorMessage: `Maximum table stack is ${room.maxBuyIn}.` });
      return false;
    }

    const playerStore = usePlayerStore.getState();
    const bankroll = playerStore.profile?.chipBalance ?? 0;
    if (bankroll < amount) {
      set({ errorMessage: 'Insufficient chips for this top-up.' });
      return false;
    }

    try {
      playerStore.debitTableBuyIn('cash_top_up', amount, sessionId, { roomId, amount });
      const nextState = rebuySeat(tableState, HERO_SEAT_INDEX, amount);
      const nextBuyInTotal = buyInTotal + amount;

      resolveStorage().sessionRepo.updateSession(sessionId, {
        buyInTotal: nextBuyInTotal,
      });
      persistSnapshot(sessionId, roomId, mode, maxSeats, nextBuyInTotal, nextState, botsBySeat);

      void audioService.play('chip');
      hapticsService.chipSlide();

      set({
        tableState: nextState,
        buyInTotal: nextBuyInTotal,
        needsRebuy: false,
        errorMessage: null,
      });
      return true;
    } catch (err) {
      set({
        errorMessage: err instanceof Error ? err.message : 'Unable to top up chips.',
      });
      return false;
    }
  },

  leaveTable: () => {
    clearPendingTimers();
    const state = get();
    const storage = resolveStorage();
    const {
      tableState,
      sessionId,
      mode,
      handsPlayedInSession,
      handsWonInSession,
      biggestPotInSession,
      bestHandInSession,
    } = state;

    if (tableState && sessionId) {
      if (mode === 'cash') {
        const heroSeat = tableState.seats.find((s) => s.seatIndex === HERO_SEAT_INDEX);
        const heroStack = Math.max(0, heroSeat?.stack ?? 0);
        usePlayerStore.getState().creditTableCashOut(heroStack, sessionId, {
          roomId: state.roomId,
        });
        try {
          storage.sessionRepo.completeSession(sessionId, {
            cashOutTotal: heroStack,
            handsPlayed: handsPlayedInSession,
            handsWon: handsWonInSession,
            biggestPot: biggestPotInSession,
            bestHandCategory: bestHandInSession,
            status: 'completed',
          });
        } catch {
          // Ignore if already completed
        }
      } else if (tableState.phase !== 'TOURNAMENT_END') {
        try {
          storage.sessionRepo.completeSession(sessionId, {
            cashOutTotal: 0,
            handsPlayed: handsPlayedInSession,
            handsWon: handsWonInSession,
            biggestPot: biggestPotInSession,
            bestHandCategory: bestHandInSession,
            status: 'abandoned',
          });
        } catch {
          // Ignore if already closed
        }
      }
    }

    storage.snapshotRepo.clearActiveMatchSnapshot();
    resetHandTracking();

    set({
      ...INITIAL_TABLE_STATE,
      hasResumableSnapshot: false,
    });
  },

  clearError: () => {
    set({ errorMessage: null });
  },
}));

export function resetTableStoreForTest(): void {
  clearPendingTimers();
  activeStorage = null;
  instantTimersForTest = false;
  rngOverride = null;
  resetHandTracking();
  useTableStore.setState({ ...INITIAL_TABLE_STATE });
}
