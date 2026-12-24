/**
 * Pure TypeScript types for the offline Suited Poker Bot AI module.
 * Zero imports from React, React Native, Expo, Zustand, or storage libraries.
 */

import type {
  CardId,
  GameMode,
  LegalActionBounds,
  MaxSeats,
  PlayerActionCommand,
  SeatStatus,
  TablePhase,
} from '@engine/types';

export type AiDifficulty = 'Rookie' | 'Casual' | 'Regular' | 'Shark' | 'Pro' | 'Master';

export type BotArchetype =
  | 'Tight-Passive'
  | 'Loose-Passive'
  | 'Tight-Aggressive'
  | 'Loose-Aggressive'
  | 'Maniac'
  | 'Balanced';

export type BotSpeedSetting = 'normal' | 'fast' | 'instant';

export type DecisionComplexity = 'trivial' | 'routine' | 'standard' | 'complex';

export interface BotDifficultyParams {
  readonly vpip: number;
  readonly pfr: number;
  readonly threeBet: number;
  readonly cbetFlop: number;
  readonly bluffRate: number;
  readonly positionAwareness: number;
  readonly equityUsage: number;
  readonly trapRate: number;
  readonly errorRate: number;
  readonly icmAwareness: number;
}

export interface EffectiveBotParams extends BotDifficultyParams {
  readonly callTendency: number;
}

export interface BotPersona {
  readonly id: string;
  readonly displayName: string;
  readonly initials: string;
  readonly archetype: BotArchetype;
  readonly accentColor: string;
  readonly minTierIndex: number;
  readonly maxTierIndex: number;
}

/**
 * Strictly sanitized seat state visible to bots.
 * Opponents' hole cards are mathematically excluded from this type.
 */
export interface PublicSeatObservation {
  readonly seatIndex: number;
  readonly playerId: string;
  readonly stack: number;
  readonly startingHandStack: number;
  readonly status: SeatStatus;
  readonly streetCommitted: number;
  readonly totalCommitted: number;
  readonly folded: boolean;
  readonly allIn: boolean;
  readonly hasActedThisStreet: boolean;
}

/**
 * Frozen observation view projected from TableState for a single acting bot.
 * Contains ONLY public table information + the acting bot's own holeCards.
 */
export interface BotObservationView {
  readonly mode: GameMode;
  readonly maxSeats: MaxSeats;
  readonly phase: TablePhase;
  readonly handNumber: number;
  readonly smallBlind: number;
  readonly bigBlind: number;
  readonly buttonSeatIndex: number;
  readonly sbSeatIndex: number | null;
  readonly bbSeatIndex: number;
  readonly actingSeatIndex: number;
  readonly communityCards: readonly CardId[];
  readonly potTotal: number;
  readonly currentBet: number;
  readonly lastFullRaiseIncrement: number;
  readonly seats: readonly PublicSeatObservation[];
  readonly holeCards: readonly [CardId, CardId];
  readonly bounds: LegalActionBounds;
  readonly isPreflopAggressor: boolean;
  readonly preflopRaiseCount: number;
  readonly aliveTournamentPlayers: number;
  readonly speedSetting: BotSpeedSetting;
  readonly botPersona: BotPersona;
}

export interface BotDecisionResult {
  readonly command: PlayerActionCommand;
  readonly thinkTimeMs: number;
  readonly complexity: DecisionComplexity;
}

export interface BotObservationContext {
  readonly isPreflopAggressor: boolean;
  readonly preflopRaiseCount: number;
  readonly speedSetting: BotSpeedSetting;
}

export type PreflopContext = 'UNOPENED' | 'LIMPERS' | 'SINGLE_RAISE' | 'THREE_BET_PLUS';

export interface ArchetypeDelta {
  readonly vpip: number;
  readonly pfr: number;
  readonly bluff: number;
  readonly call: number;
}

export interface TableSizeMultiplier {
  readonly vpip: number;
  readonly pfr: number;
}
