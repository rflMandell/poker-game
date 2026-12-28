import type { HandCategoryLabel } from '@engine/types';
import type { CloudProvider } from '@storage/types';

export interface CloudSaveProfile {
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
}

export interface CloudSaveProgression {
  seasonId: string;
  seasonXp: number;
  currentTier: number;
  claimedSeasonTiers: number[];
  unlockedCosmeticIds: string[];
  unlockedAchievementCodes: string[];
  claimedAchievementCodes: string[];
}

export interface CloudSaveEconomyMarkers {
  lastFreeRefillAt: number | null;
  lastDailyBonusAt: number | null;
  dailyBonusStreak: number;
  lastWheelSpinAt: number | null;
}

export interface CloudSavePayload {
  schemaVersion: 1;
  playerId: string;
  username: string;
  cloudProvider: CloudProvider | null;
  sourceDeviceId: string;
  syncCounter: number;
  updatedAt: number;
  profile: CloudSaveProfile;
  progression: CloudSaveProgression;
  economyMarkers: CloudSaveEconomyMarkers;
  payloadChecksum: string;
}

export type CloudSavePayloadUnsigned = Omit<CloudSavePayload, 'payloadChecksum'>;

export interface CloudSignInResult {
  ok: boolean;
  playerId?: string;
  error?: string;
}

export interface CloudPushResult {
  ok: boolean;
  error?: string;
}

export interface CloudSyncAdapter {
  readonly provider: CloudProvider;
  isAvailable(): boolean;
  signInSilently(): Promise<CloudSignInResult>;
  pullSnapshot(): Promise<CloudSavePayload | null>;
  pushSnapshot(payload: CloudSavePayload): Promise<CloudPushResult>;
}

export interface BalanceConflictInfo {
  localBalance: number;
  remoteBalance: number;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
  recommendedChoice: 'local' | 'remote';
  delta: number;
}

export interface MergeResolutionResult {
  merged: CloudSavePayload;
  winner: 'local' | 'remote' | 'merged';
  cloudMergeAdjustment: number;
  pendingBalanceConflict: BalanceConflictInfo | null;
  addedCosmeticIds: string[];
  addedAchievementCodes: string[];
}

export interface ResolveConflictOptions {
  localDirty?: boolean;
  baseSyncCounter?: number;
  conflictThreshold?: number;
  exclusiveRewardAdjustment?: number;
  now?: number;
}

export type SyncStatus = 'unlinked' | 'idle' | 'syncing' | 'synced' | 'conflict' | 'error';

export interface SyncRunResult {
  status: SyncStatus;
  mergedPayload?: CloudSavePayload;
  resolution?: MergeResolutionResult;
  error?: string;
}
