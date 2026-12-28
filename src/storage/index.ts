export {
  MMKV_KEYS,
  MemoryKeyValueStore,
  createAppKeyValueStore,
  type KeyValueStore,
  type MmkvKey,
} from './mmkv';

export {
  INITIAL_SCHEMA_SQL,
  INITIAL_SCHEMA_VERSION,
  SQLITE_PRAGMAS_SQL,
} from './migrations/001_initial_schema';

export {
  InMemoryStorageBackend,
  SqliteStorageBackend,
  createStorageContainer,
  getDefaultStorageContainer,
  type CreateStorageContainerOptions,
  type StorageBackend,
  type StorageContainer,
  type StoredMatchSnapshotRow,
} from './sqliteClient';

export { createProfileRepository, type ProfileRepository } from './repositories/profileRepo';
export { createLedgerRepository, type LedgerRepository } from './repositories/ledgerRepo';
export { createSessionRepository, type SessionRepository } from './repositories/sessionRepo';
export { createSeasonRepository, type SeasonRepository } from './repositories/seasonRepo';
export { createMissionsRepository, type MissionsRepository } from './repositories/missionsRepo';
export {
  createAchievementsRepository,
  type AchievementsRepository,
} from './repositories/achievementsRepo';
export {
  computeIntegrityHash,
  createSnapshotRepository,
  type SnapshotRepository,
} from './repositories/snapshotRepo';

export type {
  AchievementRecord,
  AiDifficulty,
  ApplyWalletTxInput,
  BotPersonaSnapshot,
  BotSpeedSetting,
  CloudProvider,
  CloudSyncMetadataPatch,
  CompleteSessionPatch,
  CosmeticCategory,
  CosmeticInventoryRecord,
  CosmeticUnlockSource,
  CreateSessionInput,
  GameSessionRecord,
  HandHistorySummaryRecord,
  MissionRecord,
  PlayerProfileRecord,
  RecordHandStatsDelta,
  RoomId,
  SavedMatchSnapshot,
  SeasonProgressRecord,
  SessionStatus,
  UnlockCosmeticInput,
  UpdateSessionPatch,
  WalletTransactionRecord,
  WalletTxType,
} from './types';
