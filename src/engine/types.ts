/**
 * Canonical types for the deterministic No-Limit Texas Hold'em engine.
 * Pure TypeScript — zero UI, React Native, Expo, or storage dependencies.
 */

/** 0 = Clubs (c), 1 = Diamonds (d), 2 = Hearts (h), 3 = Spades (s) */
export type Suit = 0 | 1 | 2 | 3;

/** 0 = '2' .. 8 = 'T', 9 = 'J', 10 = 'Q', 11 = 'K', 12 = 'A' */
export type Rank = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

/** Compact card identifier: suit * 13 + rank (0..51). */
export type CardId = number;

export type RankChar = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K' | 'A';

export type SuitChar = 'c' | 'd' | 'h' | 's';

export type CardCode = `${RankChar}${SuitChar}`;

/**
 * 0 = High Card, 1 = One Pair, 2 = Two Pair, 3 = Three of a Kind,
 * 4 = Straight, 5 = Flush, 6 = Full House, 7 = Four of a Kind,
 * 8 = Straight Flush (Royal Flush when high card rank is 12 / Ace).
 */
export type HandCategory = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type HandCategoryLabel =
  | 'High Card'
  | 'One Pair'
  | 'Two Pair'
  | 'Three of a Kind'
  | 'Straight'
  | 'Flush'
  | 'Full House'
  | 'Four of a Kind'
  | 'Straight Flush'
  | 'Royal Flush';

/**
 * 24-bit comparable hand score:
 * (category << 20) | (r1 << 16) | (r2 << 12) | (r3 << 8) | (r4 << 4) | r5
 */
export type HandScore = number;

export interface HandEvaluation {
  score: HandScore;
  category: HandCategory;
  label: HandCategoryLabel;
  best5Cards: [CardId, CardId, CardId, CardId, CardId];
}

export interface RngProvider {
  /** Returns a uniform integer in [0, maxExclusive - 1]. */
  nextInt(maxExclusive: number): number;
}

export type GameMode = 'cash' | 'tournament';

export type MaxSeats = 2 | 3 | 4 | 5 | 6;

export type TablePhase =
  | 'IDLE'
  | 'DEAL_POST_BLINDS'
  | 'PREFLOP'
  | 'FLOP'
  | 'TURN'
  | 'RIVER'
  | 'ALL_IN_RUNOUT'
  | 'FOLD_WIN'
  | 'SHOWDOWN'
  | 'SETTLEMENT'
  | 'HAND_OVER'
  | 'TOURNAMENT_END';

export type SeatStatus = 'ACTIVE' | 'BUSTED' | 'SITTING_OUT';

export interface SeatState {
  seatIndex: number;
  playerId: string;
  stack: number;
  startingHandStack: number;
  status: SeatStatus;
  holeCards: [CardId, CardId] | null;
  streetCommitted: number;
  totalCommitted: number;
  folded: boolean;
  allIn: boolean;
  hasActedThisStreet: boolean;
  actedAtRaiseGeneration: number;
}

export interface Pot {
  id: string;
  label: 'Main Pot' | 'Side Pot';
  amount: number;
  eligibleSeatIndices: number[];
}

export interface PotWinner {
  seatIndex: number;
  amount: number;
  handLabel?: HandCategoryLabel;
  best5Cards?: CardId[];
}

export interface PotPayout {
  potId: string;
  potLabel: 'Main Pot' | 'Side Pot';
  amount: number;
  winners: PotWinner[];
}

export type ActionType = 'FOLD' | 'CHECK' | 'CALL' | 'BET' | 'RAISE' | 'ALL_IN';

export interface PlayerActionCommand {
  type: ActionType;
  seatIndex: number;
  /** Total street commitment ("bet/raise to") for BET/RAISE commands. */
  amount?: number;
}

export interface LegalActionBounds {
  seatIndex: number;
  toCall: number;
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  callAmount: number;
  canBet: boolean;
  minBet: number;
  maxBet: number;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number;
  canAllIn: boolean;
  allInAmount: number;
}

export interface BlindLevel {
  level: number;
  smallBlind: number;
  bigBlind: number;
}

export interface TableConfig {
  mode: GameMode;
  maxSeats: MaxSeats;
  smallBlind: number;
  bigBlind: number;
  handsPerBlindLevel?: number;
}

export interface DeckState {
  seed: number;
  shuffledOrder: number[];
  cursor: number;
}

export interface HandResultSummary {
  handNumber: number;
  potPayouts: PotPayout[];
  uncalledRefunds: Record<number, number>;
  wentToShowdown: boolean;
  eliminatedSeats: number[];
}

export type StreetName = 'PREFLOP' | 'FLOP' | 'TURN' | 'RIVER';

export type EngineEvent =
  | {
      type: 'HAND_STARTED';
      handNumber: number;
      buttonSeatIndex: number;
      sbSeatIndex: number | null;
      bbSeatIndex: number;
      smallBlind: number;
      bigBlind: number;
    }
  | {
      type: 'BLINDS_POSTED';
      seatIndex: number;
      blindType: 'SB' | 'BB';
      amount: number;
      allIn: boolean;
    }
  | {
      type: 'ACTION_APPLIED';
      seatIndex: number;
      action: ActionType;
      amount: number;
      streetCommitted: number;
      allIn: boolean;
    }
  | {
      type: 'STREET_DEALT';
      street: Exclude<StreetName, 'PREFLOP'>;
      cards: CardId[];
    }
  | {
      type: 'ALL_IN_RUNOUT_STARTED';
      fromStreet: StreetName;
    }
  | {
      type: 'SHOWDOWN_EVALUATED';
      hands: Array<{
        seatIndex: number;
        score: HandScore;
        label: HandCategoryLabel;
        best5Cards: [CardId, CardId, CardId, CardId, CardId];
      }>;
    }
  | {
      type: 'UNCALLED_BET_REFUNDED';
      seatIndex: number;
      amount: number;
    }
  | {
      type: 'POT_AWARDED';
      payout: PotPayout;
    }
  | {
      type: 'HAND_COMPLETED';
      summary: HandResultSummary;
    }
  | {
      type: 'BLINDS_LEVEL_UP';
      level: number;
      smallBlind: number;
      bigBlind: number;
    }
  | {
      type: 'TOURNAMENT_FINISHED';
      /** Seat indices ordered from 1st place (winner) to last place. */
      placements: number[];
    };

export interface TableState {
  schemaVersion: 1;
  config: TableConfig;
  phase: TablePhase;
  handNumber: number;
  totalChipsOnTable: number;
  seats: SeatState[];
  buttonSeatIndex: number;
  sbSeatIndex: number | null;
  bbSeatIndex: number;
  actionSeatIndex: number | null;
  deck: DeckState;
  communityCards: CardId[];
  pots: Pot[];
  currentBet: number;
  lastFullRaiseIncrement: number;
  fullRaiseGeneration: number;
  blindLevelIndex: number;
  handsPlayedAtBlindLevel: number;
  /** Seat indices in order of elimination (first eliminated first). */
  eliminationsOrder: number[];
  lastHandResult: HandResultSummary | null;
  events: EngineEvent[];
}
