import type { GameMode, HandCategoryLabel, MaxSeats, TableState } from '@engine/types';

export type RoomId =
  | 'kitchen_table'
  | 'neighborhood_game'
  | 'downtown_cardroom'
  | 'velvet_lounge'
  | 'high_roller_suite'
  | 'monte_carlo_private';

export type AiDifficulty = 'Rookie' | 'Casual' | 'Regular' | 'Shark' | 'Pro' | 'Master';

export type BotSpeedSetting = 'instant' | 'fast' | 'normal' | 'slow';

export type CloudProvider = 'apple_icloud' | 'google_play_games';

export type CosmeticCategory = 'face' | 'back' | 'theme' | 'chip';

export type CosmeticUnlockSource =
  'default' | 'season' | 'wheel' | 'achievement' | 'membership' | 'level';

export type WalletTxType =
  | 'initial_grant'
  | 'free_refill'
  | 'daily_bonus'
  | 'wheel_spin'
  | 'rewarded_ad_bonus'
  | 'mission_claim'
  | 'achievement_claim'
  | 'season_claim'
  | 'cash_buy_in'
  | 'cash_top_up'
  | 'cash_cash_out'
  | 'tournament_buy_in'
  | 'tournament_payout'
  | 'cloud_merge_adjustment'
  | 'emergency_bailout';

export type SessionStatus = 'active' | 'completed' | 'abandoned';

export interface PlayerProfileRecord {
  id: string;
  username: string;
  chipBalance: number;
  xp: number;
  level: number;
  handsPlayed: number;
  handsWon: number;
  biggestPot: number;
  bestHandCategory: HandCategoryLabel | null;
  bestHandCards: string[] | null;
  tournamentsWon: number;
  currentWinStreak: number;
  bestWinStreak: number;
  membershipActive: boolean;
  membershipExpiresAt: number | null;
  cloudProvider: CloudProvider | null;
  cloudPlayerId: string | null;
  syncCounter: number;
  lastSyncedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface WalletTransactionRecord {
  txId: string;
  playerId: string;
  txType: WalletTxType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: number;
}

export interface ApplyWalletTxInput {
  txId?: string;
  playerId?: string;
  txType: WalletTxType;
  /** Positive integer for credit, negative integer for debit. */
  amount: number;
  referenceId?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt?: number;
}

export interface CosmeticInventoryRecord {
  cosmeticId: string;
  category: CosmeticCategory;
  displayNameEn: string;
  unlockSource: CosmeticUnlockSource;
  isEquipped: boolean;
  unlockedAt: number;
}

export interface UnlockCosmeticInput {
  cosmeticId: string;
  category: CosmeticCategory;
  displayNameEn: string;
  unlockSource: CosmeticUnlockSource;
  isEquipped?: boolean;
}

export interface GameSessionRecord {
  sessionId: string;
  mode: GameMode;
  roomId: RoomId;
  tableSize: MaxSeats;
  aiDifficulty: AiDifficulty;
  buyInTotal: number;
  cashOutTotal: number;
  netProfit: number;
  handsPlayed: number;
  handsWon: number;
  biggestPot: number;
  bestHandCategory: HandCategoryLabel | null;
  tournamentPlacement: number | null;
  status: SessionStatus;
  startedAt: number;
  endedAt: number | null;
}

export interface CreateSessionInput {
  sessionId?: string;
  mode: GameMode;
  roomId: RoomId;
  tableSize: MaxSeats;
  aiDifficulty: AiDifficulty;
  buyInTotal: number;
  startedAt?: number;
}

export interface UpdateSessionPatch {
  buyInTotal?: number;
  cashOutTotal?: number;
  netProfit?: number;
  handsPlayed?: number;
  handsWon?: number;
  biggestPot?: number;
  bestHandCategory?: HandCategoryLabel | null;
  tournamentPlacement?: number | null;
  status?: SessionStatus;
}

export interface CompleteSessionPatch {
  cashOutTotal: number;
  netProfit?: number;
  handsPlayed?: number;
  handsWon?: number;
  biggestPot?: number;
  bestHandCategory?: HandCategoryLabel | null;
  tournamentPlacement?: number | null;
  status?: Extract<SessionStatus, 'completed' | 'abandoned'>;
  endedAt?: number;
}

export interface HandHistorySummaryRecord {
  handId: string;
  sessionId: string;
  roomId: RoomId;
  mode: GameMode;
  handNumber: number;
  totalPot: number;
  humanNetDelta: number;
  humanWon: boolean;
  bestHandCategory: HandCategoryLabel | null;
  wentToShowdown: boolean;
  createdAt: number;
}

export interface BotPersonaSnapshot {
  seatIndex: number;
  playerId: string;
  displayName: string;
  archetype: string;
  difficulty: AiDifficulty;
  avatarId?: string;
  tilt?: number;
}

export interface SavedMatchSnapshot {
  sessionId: string;
  mode: GameMode;
  roomId: RoomId;
  tableSize: MaxSeats;
  handNumber: number;
  blindLevel: number;
  tableState: TableState;
  bots: BotPersonaSnapshot[];
  humanSeatIndex: number;
  buyInTotal: number;
  updatedAt: number;
}

export interface RecordHandStatsDelta {
  handsPlayed?: number;
  handsWon?: number;
  potWon?: number;
  bestHandCategory?: HandCategoryLabel | null;
  bestHandCards?: string[] | null;
  tournamentsWon?: number;
  /** True increments current streak, false resets it to 0, undefined leaves it unchanged. */
  wonHand?: boolean;
}

export interface CloudSyncMetadataPatch {
  cloudProvider?: CloudProvider | null;
  cloudPlayerId?: string | null;
  syncCounter?: number;
  incrementSyncCounter?: boolean;
  lastSyncedAt?: number | null;
}

export interface SeasonProgressRecord {
  seasonId: string;
  seasonXp: number;
  currentTier: number;
  claimedFreeTiers: number[];
  claimedMemberTiers: number[];
  startsAt: number;
  endsAt: number;
  updatedAt: number;
}

export interface MissionRecord {
  missionId: string;
  templateCode: string;
  cadence: 'daily' | 'weekly';
  titleEn: string;
  descriptionEn: string;
  targetValue: number;
  currentValue: number;
  rewardChips: number;
  rewardSeasonXp: number;
  status: 'active' | 'completed' | 'claimed' | 'expired';
  expiresAt: number;
  completedAt: number | null;
  claimedAt: number | null;
  updatedAt: number;
}

export interface AchievementRecord {
  achievementCode: string;
  titleEn: string;
  descriptionEn: string;
  targetValue: number;
  currentValue: number;
  rewardChips: number;
  rewardCosmeticId: string | null;
  unlockedAt: number | null;
  claimedAt: number | null;
  updatedAt: number;
}
