import * as ExpoSQLite from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { HandCategoryLabel } from '@engine/types';
import { createCryptoUuid } from '@services/cryptoRng';
import { INITIAL_SCHEMA_SQL, SQLITE_PRAGMAS_SQL } from './migrations/001_initial_schema';
import { createAppKeyValueStore, type KeyValueStore } from './mmkv';
import type {
  AchievementRecord,
  ApplyWalletTxInput,
  CloudSyncMetadataPatch,
  CompleteSessionPatch,
  CosmeticCategory,
  CosmeticInventoryRecord,
  CreateSessionInput,
  GameSessionRecord,
  HandHistorySummaryRecord,
  MissionRecord,
  PlayerProfileRecord,
  RecordHandStatsDelta,
  SavedMatchSnapshot,
  SeasonProgressRecord,
  UnlockCosmeticInput,
  UpdateSessionPatch,
  WalletTransactionRecord,
} from './types';
import {
  createAchievementsRepository,
  type AchievementsRepository,
} from './repositories/achievementsRepo';
import { createLedgerRepository, type LedgerRepository } from './repositories/ledgerRepo';
import { createMissionsRepository, type MissionsRepository } from './repositories/missionsRepo';
import { createProfileRepository, type ProfileRepository } from './repositories/profileRepo';
import { createSeasonRepository, type SeasonRepository } from './repositories/seasonRepo';
import { createSessionRepository, type SessionRepository } from './repositories/sessionRepo';
import {
  computeIntegrityHash,
  createSnapshotRepository,
  type SnapshotRepository,
} from './repositories/snapshotRepo';

const DEFAULT_DB_NAME = 'suited_poker.db';
const ACTIVE_SNAPSHOT_ID = 'active_match';
const DEFAULT_STARTING_BANKROLL = 1000;

const HAND_CATEGORY_RANK: Record<HandCategoryLabel, number> = {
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

function isStrongerHand(
  current: HandCategoryLabel | null,
  candidate: HandCategoryLabel | null | undefined,
): candidate is HandCategoryLabel {
  if (!candidate) return false;
  if (!current) return true;
  return HAND_CATEGORY_RANK[candidate] > HAND_CATEGORY_RANK[current];
}

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer, received ${value}`);
  }
}

function assertInteger(value: number, label: string): void {
  if (!Number.isInteger(value)) {
    throw new Error(`${label} must be an integer, received ${value}`);
  }
}

export interface StoredMatchSnapshotRow {
  snapshotId: string;
  sessionId: string;
  mode: SavedMatchSnapshot['mode'];
  roomId: SavedMatchSnapshot['roomId'];
  tableSize: SavedMatchSnapshot['tableSize'];
  handNumber: number;
  blindLevel: number;
  stateJson: string;
  integrityHash: string;
  isActive: boolean;
  updatedAt: number;
}

export interface StorageBackend {
  readonly mode: 'sqlite' | 'memory';
  // Profile & cosmetics
  getOrCreateGuestProfile(
    defaultUsername: string,
    startingBankroll?: number,
    now?: number,
  ): PlayerProfileRecord;
  getProfile(): PlayerProfileRecord | null;
  updateUsername(username: string, now?: number): PlayerProfileRecord;
  updateMembership(active: boolean, expiresAt: number | null, now?: number): PlayerProfileRecord;
  updateCloudSyncState(patch: CloudSyncMetadataPatch, now?: number): PlayerProfileRecord;
  recordHandStats(delta: RecordHandStatsDelta, now?: number): PlayerProfileRecord;
  addXpAndUpdateLevel(xpDelta: number, newLevel: number, now?: number): PlayerProfileRecord;
  unlockCosmetic(item: UnlockCosmeticInput, now?: number): CosmeticInventoryRecord;
  equipCosmetic(
    category: CosmeticCategory,
    cosmeticId: string,
    now?: number,
  ): CosmeticInventoryRecord;
  listUnlockedCosmetics(): CosmeticInventoryRecord[];
  // Ledger
  applyWalletTransaction(input: ApplyWalletTxInput): {
    profile: PlayerProfileRecord;
    transaction: WalletTransactionRecord;
  };
  listRecentTransactions(limit?: number): WalletTransactionRecord[];
  // Sessions & hand history
  createSession(input: CreateSessionInput): GameSessionRecord;
  updateSession(sessionId: string, patch: UpdateSessionPatch): GameSessionRecord;
  completeSession(sessionId: string, patch: CompleteSessionPatch): GameSessionRecord;
  recordHandHistorySummary(summary: HandHistorySummaryRecord): HandHistorySummaryRecord;
  listRecentHands(limit?: number): HandHistorySummaryRecord[];
  listRecentSessions(limit?: number): GameSessionRecord[];
  // Season progress
  getSeasonProgress(seasonId: string): SeasonProgressRecord | null;
  upsertSeasonProgress(record: SeasonProgressRecord): SeasonProgressRecord;
  // Missions
  getMissionById(missionId: string): MissionRecord | null;
  upsertMission(record: MissionRecord): MissionRecord;
  expireElapsedMissions(now: number): number;
  listMissionsByExpiryAfter(now: number): MissionRecord[];
  // Achievements
  getAchievementByCode(code: string): AchievementRecord | null;
  upsertAchievement(record: AchievementRecord): AchievementRecord;
  listAchievements(): AchievementRecord[];
  // Match snapshot
  saveMatchSnapshotRow(row: StoredMatchSnapshotRow): void;
  getActiveMatchSnapshotRow(): StoredMatchSnapshotRow | null;
  clearActiveMatchSnapshot(): void;
  /** Test/maintenance helper to corrupt raw snapshot JSON directly. */
  tamperMatchSnapshotJson?(corruptedJson: string): void;
}

interface RawProfileRow {
  id: string;
  username: string;
  chip_balance: number;
  xp: number;
  level: number;
  hands_played: number;
  hands_won: number;
  biggest_pot: number;
  best_hand_category: HandCategoryLabel | null;
  best_hand_cards_json: string | null;
  tournaments_won: number;
  current_win_streak: number;
  best_win_streak: number;
  membership_active: number;
  membership_expires_at: number | null;
  cloud_provider: PlayerProfileRecord['cloudProvider'];
  cloud_player_id: string | null;
  sync_counter: number;
  last_synced_at: number | null;
  created_at: number;
  updated_at: number;
}

interface RawWalletTxRow {
  tx_id: string;
  player_id: string;
  tx_type: WalletTransactionRecord['txType'];
  amount: number;
  balance_before: number;
  balance_after: number;
  reference_id: string | null;
  metadata_json: string | null;
  created_at: number;
}

interface RawCosmeticRow {
  cosmetic_id: string;
  category: CosmeticCategory;
  display_name_en: string;
  unlock_source: CosmeticInventoryRecord['unlockSource'];
  is_equipped: number;
  unlocked_at: number;
}

interface RawSessionRow {
  session_id: string;
  mode: GameSessionRecord['mode'];
  room_id: GameSessionRecord['roomId'];
  table_size: GameSessionRecord['tableSize'];
  ai_difficulty: GameSessionRecord['aiDifficulty'];
  buy_in_total: number;
  cash_out_total: number;
  net_profit: number;
  hands_played: number;
  hands_won: number;
  biggest_pot: number;
  best_hand_category: HandCategoryLabel | null;
  tournament_placement: number | null;
  status: GameSessionRecord['status'];
  started_at: number;
  ended_at: number | null;
}

interface RawHandHistoryRow {
  hand_id: string;
  session_id: string;
  room_id: HandHistorySummaryRecord['roomId'];
  mode: HandHistorySummaryRecord['mode'];
  hand_number: number;
  total_pot: number;
  human_net_delta: number;
  human_won: number;
  best_hand_category: HandCategoryLabel | null;
  went_to_showdown: number;
  created_at: number;
}

interface RawSnapshotRow {
  snapshot_id: string;
  session_id: string;
  mode: SavedMatchSnapshot['mode'];
  room_id: SavedMatchSnapshot['roomId'];
  table_size: SavedMatchSnapshot['tableSize'];
  hand_number: number;
  blind_level: number;
  state_json: string;
  integrity_hash: string;
  is_active: number;
  updated_at: number;
}

interface RawSeasonProgressRow {
  season_id: string;
  season_xp: number;
  current_tier: number;
  claimed_free_tiers_json: string;
  claimed_member_tiers_json: string;
  starts_at: number;
  ends_at: number;
  updated_at: number;
}

interface RawMissionRow {
  mission_id: string;
  template_code: string;
  cadence: MissionRecord['cadence'];
  title_en: string;
  description_en: string;
  target_value: number;
  current_value: number;
  reward_chips: number;
  reward_season_xp: number;
  status: MissionRecord['status'];
  expires_at: number;
  completed_at: number | null;
  claimed_at: number | null;
  updated_at: number;
}

interface RawAchievementRow {
  achievement_code: string;
  title_en: string;
  description_en: string;
  target_value: number;
  current_value: number;
  reward_chips: number;
  reward_cosmetic_id: string | null;
  unlocked_at: number | null;
  claimed_at: number | null;
  updated_at: number;
}

function parseJsonOrNull<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function mapProfileRow(row: RawProfileRow): PlayerProfileRecord {
  return {
    id: row.id,
    username: row.username,
    chipBalance: row.chip_balance,
    xp: row.xp,
    level: row.level,
    handsPlayed: row.hands_played,
    handsWon: row.hands_won,
    biggestPot: row.biggest_pot,
    bestHandCategory: row.best_hand_category,
    bestHandCards: parseJsonOrNull<string[]>(row.best_hand_cards_json),
    tournamentsWon: row.tournaments_won,
    currentWinStreak: row.current_win_streak,
    bestWinStreak: row.best_win_streak,
    membershipActive: row.membership_active === 1,
    membershipExpiresAt: row.membership_expires_at,
    cloudProvider: row.cloud_provider,
    cloudPlayerId: row.cloud_player_id,
    syncCounter: row.sync_counter,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapWalletTxRow(row: RawWalletTxRow): WalletTransactionRecord {
  return {
    txId: row.tx_id,
    playerId: row.player_id,
    txType: row.tx_type,
    amount: row.amount,
    balanceBefore: row.balance_before,
    balanceAfter: row.balance_after,
    referenceId: row.reference_id,
    metadata: parseJsonOrNull<Record<string, unknown>>(row.metadata_json),
    createdAt: row.created_at,
  };
}

function mapCosmeticRow(row: RawCosmeticRow): CosmeticInventoryRecord {
  return {
    cosmeticId: row.cosmetic_id,
    category: row.category,
    displayNameEn: row.display_name_en,
    unlockSource: row.unlock_source,
    isEquipped: row.is_equipped === 1,
    unlockedAt: row.unlocked_at,
  };
}

function mapSessionRow(row: RawSessionRow): GameSessionRecord {
  return {
    sessionId: row.session_id,
    mode: row.mode,
    roomId: row.room_id,
    tableSize: row.table_size,
    aiDifficulty: row.ai_difficulty,
    buyInTotal: row.buy_in_total,
    cashOutTotal: row.cash_out_total,
    netProfit: row.net_profit,
    handsPlayed: row.hands_played,
    handsWon: row.hands_won,
    biggestPot: row.biggest_pot,
    bestHandCategory: row.best_hand_category,
    tournamentPlacement: row.tournament_placement,
    status: row.status,
    startedAt: row.started_at,
    endedAt: row.ended_at,
  };
}

function mapHandHistoryRow(row: RawHandHistoryRow): HandHistorySummaryRecord {
  return {
    handId: row.hand_id,
    sessionId: row.session_id,
    roomId: row.room_id,
    mode: row.mode,
    handNumber: row.hand_number,
    totalPot: row.total_pot,
    humanNetDelta: row.human_net_delta,
    humanWon: row.human_won === 1,
    bestHandCategory: row.best_hand_category,
    wentToShowdown: row.went_to_showdown === 1,
    createdAt: row.created_at,
  };
}

function mapSnapshotRow(row: RawSnapshotRow): StoredMatchSnapshotRow {
  return {
    snapshotId: row.snapshot_id,
    sessionId: row.session_id,
    mode: row.mode,
    roomId: row.room_id,
    tableSize: row.table_size,
    handNumber: row.hand_number,
    blindLevel: row.blind_level,
    stateJson: row.state_json,
    integrityHash: row.integrity_hash,
    isActive: row.is_active === 1,
    updatedAt: row.updated_at,
  };
}

function parseNumberArray(raw: string): number[] {
  const parsed = parseJsonOrNull<unknown>(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((value): value is number => typeof value === 'number' && Number.isInteger(value));
}

function mapSeasonProgressRow(row: RawSeasonProgressRow): SeasonProgressRecord {
  return {
    seasonId: row.season_id,
    seasonXp: row.season_xp,
    currentTier: row.current_tier,
    claimedFreeTiers: parseNumberArray(row.claimed_free_tiers_json),
    claimedMemberTiers: parseNumberArray(row.claimed_member_tiers_json),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    updatedAt: row.updated_at,
  };
}

function mapMissionRow(row: RawMissionRow): MissionRecord {
  return {
    missionId: row.mission_id,
    templateCode: row.template_code,
    cadence: row.cadence,
    titleEn: row.title_en,
    descriptionEn: row.description_en,
    targetValue: row.target_value,
    currentValue: row.current_value,
    rewardChips: row.reward_chips,
    rewardSeasonXp: row.reward_season_xp,
    status: row.status,
    expiresAt: row.expires_at,
    completedAt: row.completed_at,
    claimedAt: row.claimed_at,
    updatedAt: row.updated_at,
  };
}

function mapAchievementRow(row: RawAchievementRow): AchievementRecord {
  return {
    achievementCode: row.achievement_code,
    titleEn: row.title_en,
    descriptionEn: row.description_en,
    targetValue: row.target_value,
    currentValue: row.current_value,
    rewardChips: row.reward_chips,
    rewardCosmeticId: row.reward_cosmetic_id,
    unlockedAt: row.unlocked_at,
    claimedAt: row.claimed_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteStorageBackend implements StorageBackend {
  readonly mode = 'sqlite' as const;

  constructor(private readonly db: SQLiteDatabase) {
    this.db.execSync(SQLITE_PRAGMAS_SQL);
    this.db.execSync(INITIAL_SCHEMA_SQL);
  }

  private runInImmediateTransaction<T>(fn: () => T): T {
    this.db.execSync('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.execSync('COMMIT');
      return result;
    } catch (error) {
      try {
        this.db.execSync('ROLLBACK');
      } catch {
        // Ignore rollback failure if transaction already aborted
      }
      throw error;
    }
  }

  getOrCreateGuestProfile(
    defaultUsername: string,
    startingBankroll = DEFAULT_STARTING_BANKROLL,
    now = Date.now(),
  ): PlayerProfileRecord {
    assertNonNegativeInteger(startingBankroll, 'startingBankroll');

    return this.runInImmediateTransaction(() => {
      const existing = this.db.getFirstSync<RawProfileRow>('SELECT * FROM player_profile LIMIT 1');
      if (existing) {
        return mapProfileRow(existing);
      }

      const playerId = createCryptoUuid();
      const txId = createCryptoUuid();

      this.db.runSync(
        `INSERT INTO player_profile (
          id, username, chip_balance, xp, level,
          hands_played, hands_won, biggest_pot,
          best_hand_category, best_hand_cards_json,
          tournaments_won, current_win_streak, best_win_streak,
          membership_active, membership_expires_at,
          cloud_provider, cloud_player_id, sync_counter, last_synced_at,
          created_at, updated_at
        ) VALUES (?, ?, ?, 0, 0, 0, 0, 0, NULL, NULL, 0, 0, 0, 0, NULL, NULL, NULL, 0, NULL, ?, ?)`,
        playerId,
        defaultUsername,
        startingBankroll,
        now,
        now,
      );

      this.db.runSync(
        `INSERT INTO wallet_transactions (
          tx_id, player_id, tx_type, amount, balance_before, balance_after,
          reference_id, metadata_json, created_at
        ) VALUES (?, ?, 'initial_grant', ?, 0, ?, 'guest_boot', ?, ?)`,
        txId,
        playerId,
        startingBankroll,
        startingBankroll,
        JSON.stringify({ source: 'guest_boot' }),
        now,
      );

      const created = this.db.getFirstSync<RawProfileRow>(
        'SELECT * FROM player_profile WHERE id = ?',
        playerId,
      );
      if (!created) {
        throw new Error('Failed to read created guest profile');
      }
      return mapProfileRow(created);
    });
  }

  getProfile(): PlayerProfileRecord | null {
    const row = this.db.getFirstSync<RawProfileRow>('SELECT * FROM player_profile LIMIT 1');
    return row ? mapProfileRow(row) : null;
  }

  updateUsername(username: string, now = Date.now()): PlayerProfileRecord {
    const profile = this.getProfile();
    if (!profile) {
      throw new Error('Cannot update username: player profile does not exist');
    }
    this.db.runSync(
      'UPDATE player_profile SET username = ?, updated_at = ? WHERE id = ?',
      username,
      now,
      profile.id,
    );
    const updated = this.getProfile();
    if (!updated) throw new Error('Profile disappeared after username update');
    return updated;
  }

  updateMembership(
    active: boolean,
    expiresAt: number | null,
    now = Date.now(),
  ): PlayerProfileRecord {
    const profile = this.getProfile();
    if (!profile) {
      throw new Error('Cannot update membership: player profile does not exist');
    }
    this.db.runSync(
      'UPDATE player_profile SET membership_active = ?, membership_expires_at = ?, updated_at = ? WHERE id = ?',
      active ? 1 : 0,
      expiresAt,
      now,
      profile.id,
    );
    const updated = this.getProfile();
    if (!updated) throw new Error('Profile disappeared after membership update');
    return updated;
  }

  updateCloudSyncState(patch: CloudSyncMetadataPatch, now = Date.now()): PlayerProfileRecord {
    const profile = this.getProfile();
    if (!profile) {
      throw new Error('Cannot update cloud sync state: player profile does not exist');
    }
    const cloudProvider =
      patch.cloudProvider !== undefined ? patch.cloudProvider : profile.cloudProvider;
    const cloudPlayerId =
      patch.cloudPlayerId !== undefined ? patch.cloudPlayerId : profile.cloudPlayerId;
    const syncCounter =
      patch.syncCounter !== undefined
        ? patch.syncCounter
        : patch.incrementSyncCounter
          ? profile.syncCounter + 1
          : profile.syncCounter;
    assertNonNegativeInteger(syncCounter, 'syncCounter');
    const lastSyncedAt =
      patch.lastSyncedAt !== undefined ? patch.lastSyncedAt : profile.lastSyncedAt;

    this.db.runSync(
      `UPDATE player_profile SET
        cloud_provider = ?,
        cloud_player_id = ?,
        sync_counter = ?,
        last_synced_at = ?,
        updated_at = ?
       WHERE id = ?`,
      cloudProvider,
      cloudPlayerId,
      syncCounter,
      lastSyncedAt,
      now,
      profile.id,
    );
    const updated = this.getProfile();
    if (!updated) throw new Error('Profile disappeared after cloud sync update');
    return updated;
  }

  recordHandStats(delta: RecordHandStatsDelta, now = Date.now()): PlayerProfileRecord {
    return this.runInImmediateTransaction(() => {
      const current = this.db.getFirstSync<RawProfileRow>('SELECT * FROM player_profile LIMIT 1');
      if (!current) {
        throw new Error('Cannot record hand stats: player profile does not exist');
      }
      const mapped = mapProfileRow(current);
      const handsPlayed = mapped.handsPlayed + (delta.handsPlayed ?? 1);
      const handsWon = mapped.handsWon + (delta.handsWon ?? (delta.wonHand ? 1 : 0));
      const biggestPot = Math.max(mapped.biggestPot, delta.potWon ?? 0);
      const tournamentsWon = mapped.tournamentsWon + (delta.tournamentsWon ?? 0);

      let currentWinStreak = mapped.currentWinStreak;
      if (delta.wonHand === true) {
        currentWinStreak += 1;
      } else if (delta.wonHand === false) {
        currentWinStreak = 0;
      }
      const bestWinStreak = Math.max(mapped.bestWinStreak, currentWinStreak);

      let bestHandCategory = mapped.bestHandCategory;
      let bestHandCardsJson = current.best_hand_cards_json;
      if (isStrongerHand(bestHandCategory, delta.bestHandCategory)) {
        bestHandCategory = delta.bestHandCategory;
        bestHandCardsJson = delta.bestHandCards ? JSON.stringify(delta.bestHandCards) : null;
      } else if (
        delta.bestHandCategory &&
        delta.bestHandCategory === bestHandCategory &&
        !bestHandCardsJson &&
        delta.bestHandCards
      ) {
        bestHandCardsJson = JSON.stringify(delta.bestHandCards);
      }

      this.db.runSync(
        `UPDATE player_profile SET
          hands_played = ?,
          hands_won = ?,
          biggest_pot = ?,
          best_hand_category = ?,
          best_hand_cards_json = ?,
          tournaments_won = ?,
          current_win_streak = ?,
          best_win_streak = ?,
          updated_at = ?
         WHERE id = ?`,
        handsPlayed,
        handsWon,
        biggestPot,
        bestHandCategory,
        bestHandCardsJson,
        tournamentsWon,
        currentWinStreak,
        bestWinStreak,
        now,
        mapped.id,
      );

      const updated = this.db.getFirstSync<RawProfileRow>(
        'SELECT * FROM player_profile WHERE id = ?',
        mapped.id,
      );
      if (!updated) throw new Error('Profile disappeared after hand stats update');
      return mapProfileRow(updated);
    });
  }

  addXpAndUpdateLevel(xpDelta: number, newLevel: number, now = Date.now()): PlayerProfileRecord {
    assertNonNegativeInteger(xpDelta, 'xpDelta');
    assertNonNegativeInteger(newLevel, 'newLevel');

    return this.runInImmediateTransaction(() => {
      const current = this.db.getFirstSync<RawProfileRow>('SELECT * FROM player_profile LIMIT 1');
      if (!current) {
        throw new Error('Cannot add XP: player profile does not exist');
      }
      const nextXp = current.xp + xpDelta;
      const nextLevel = Math.max(current.level, newLevel);

      this.db.runSync(
        'UPDATE player_profile SET xp = ?, level = ?, updated_at = ? WHERE id = ?',
        nextXp,
        nextLevel,
        now,
        current.id,
      );

      const updated = this.db.getFirstSync<RawProfileRow>(
        'SELECT * FROM player_profile WHERE id = ?',
        current.id,
      );
      if (!updated) throw new Error('Profile disappeared after XP update');
      return mapProfileRow(updated);
    });
  }

  unlockCosmetic(item: UnlockCosmeticInput, now = Date.now()): CosmeticInventoryRecord {
    return this.runInImmediateTransaction(() => {
      const existing = this.db.getFirstSync<RawCosmeticRow>(
        'SELECT * FROM cosmetics_inventory WHERE cosmetic_id = ?',
        item.cosmeticId,
      );
      if (!existing) {
        this.db.runSync(
          `INSERT INTO cosmetics_inventory (
            cosmetic_id, category, display_name_en, unlock_source, is_equipped, unlocked_at
          ) VALUES (?, ?, ?, ?, 0, ?)`,
          item.cosmeticId,
          item.category,
          item.displayNameEn,
          item.unlockSource,
          now,
        );
      }

      if (item.isEquipped) {
        this.db.runSync(
          'UPDATE cosmetics_inventory SET is_equipped = 0 WHERE category = ?',
          item.category,
        );
        this.db.runSync(
          'UPDATE cosmetics_inventory SET is_equipped = 1 WHERE cosmetic_id = ?',
          item.cosmeticId,
        );
      }

      const row = this.db.getFirstSync<RawCosmeticRow>(
        'SELECT * FROM cosmetics_inventory WHERE cosmetic_id = ?',
        item.cosmeticId,
      );
      if (!row) throw new Error('Failed to load unlocked cosmetic');
      return mapCosmeticRow(row);
    });
  }

  equipCosmetic(
    category: CosmeticCategory,
    cosmeticId: string,
    _now = Date.now(),
  ): CosmeticInventoryRecord {
    return this.runInImmediateTransaction(() => {
      const target = this.db.getFirstSync<RawCosmeticRow>(
        'SELECT * FROM cosmetics_inventory WHERE cosmetic_id = ? AND category = ?',
        cosmeticId,
        category,
      );
      if (!target) {
        throw new Error(`Cosmetic '${cosmeticId}' is not unlocked in category '${category}'`);
      }
      this.db.runSync(
        'UPDATE cosmetics_inventory SET is_equipped = 0 WHERE category = ?',
        category,
      );
      this.db.runSync(
        'UPDATE cosmetics_inventory SET is_equipped = 1 WHERE cosmetic_id = ?',
        cosmeticId,
      );
      const updated = this.db.getFirstSync<RawCosmeticRow>(
        'SELECT * FROM cosmetics_inventory WHERE cosmetic_id = ?',
        cosmeticId,
      );
      if (!updated) throw new Error('Failed to load equipped cosmetic');
      return mapCosmeticRow(updated);
    });
  }

  listUnlockedCosmetics(): CosmeticInventoryRecord[] {
    const rows = this.db.getAllSync<RawCosmeticRow>(
      'SELECT * FROM cosmetics_inventory ORDER BY category ASC, unlocked_at ASC',
    );
    return rows.map(mapCosmeticRow);
  }

  applyWalletTransaction(input: ApplyWalletTxInput): {
    profile: PlayerProfileRecord;
    transaction: WalletTransactionRecord;
  } {
    assertInteger(input.amount, 'amount');
    const createdAt = input.createdAt ?? Date.now();
    const txId = input.txId ?? createCryptoUuid();

    return this.runInImmediateTransaction(() => {
      const current = input.playerId
        ? this.db.getFirstSync<RawProfileRow>(
            'SELECT * FROM player_profile WHERE id = ?',
            input.playerId,
          )
        : this.db.getFirstSync<RawProfileRow>('SELECT * FROM player_profile LIMIT 1');

      if (!current) {
        throw new Error('Cannot apply wallet transaction: player profile does not exist');
      }

      const balanceBefore = current.chip_balance;
      const balanceAfter = balanceBefore + input.amount;

      if (balanceAfter < 0) {
        throw new Error(
          `Insufficient chip balance: attempted ${input.amount} from ${balanceBefore} (would result in ${balanceAfter})`,
        );
      }

      this.db.runSync(
        'UPDATE player_profile SET chip_balance = ?, updated_at = ? WHERE id = ?',
        balanceAfter,
        createdAt,
        current.id,
      );

      this.db.runSync(
        `INSERT INTO wallet_transactions (
          tx_id, player_id, tx_type, amount, balance_before, balance_after,
          reference_id, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        txId,
        current.id,
        input.txType,
        input.amount,
        balanceBefore,
        balanceAfter,
        input.referenceId ?? null,
        input.metadata ? JSON.stringify(input.metadata) : null,
        createdAt,
      );

      const updatedProfile = this.db.getFirstSync<RawProfileRow>(
        'SELECT * FROM player_profile WHERE id = ?',
        current.id,
      );
      const insertedTx = this.db.getFirstSync<RawWalletTxRow>(
        'SELECT * FROM wallet_transactions WHERE tx_id = ?',
        txId,
      );

      if (!updatedProfile || !insertedTx) {
        throw new Error('Failed to read committed wallet transaction');
      }

      return {
        profile: mapProfileRow(updatedProfile),
        transaction: mapWalletTxRow(insertedTx),
      };
    });
  }

  listRecentTransactions(limit = 30): WalletTransactionRecord[] {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    const rows = this.db.getAllSync<RawWalletTxRow>(
      'SELECT * FROM wallet_transactions ORDER BY created_at DESC, rowid DESC LIMIT ?',
      safeLimit,
    );
    return rows.map(mapWalletTxRow);
  }

  createSession(input: CreateSessionInput): GameSessionRecord {
    assertNonNegativeInteger(input.buyInTotal, 'buyInTotal');
    const sessionId = input.sessionId ?? createCryptoUuid();
    const startedAt = input.startedAt ?? Date.now();

    this.db.runSync(
      `INSERT INTO game_sessions (
        session_id, mode, room_id, table_size, ai_difficulty,
        buy_in_total, cash_out_total, net_profit,
        hands_played, hands_won, biggest_pot, best_hand_category,
        tournament_placement, status, started_at, ended_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, NULL, NULL, 'active', ?, NULL)`,
      sessionId,
      input.mode,
      input.roomId,
      input.tableSize,
      input.aiDifficulty,
      input.buyInTotal,
      startedAt,
    );

    const row = this.db.getFirstSync<RawSessionRow>(
      'SELECT * FROM game_sessions WHERE session_id = ?',
      sessionId,
    );
    if (!row) throw new Error('Failed to read created game session');
    return mapSessionRow(row);
  }

  updateSession(sessionId: string, patch: UpdateSessionPatch): GameSessionRecord {
    const existing = this.db.getFirstSync<RawSessionRow>(
      'SELECT * FROM game_sessions WHERE session_id = ?',
      sessionId,
    );
    if (!existing) {
      throw new Error(`Game session '${sessionId}' not found`);
    }

    const buyInTotal = patch.buyInTotal ?? existing.buy_in_total;
    const cashOutTotal = patch.cashOutTotal ?? existing.cash_out_total;
    const netProfit = patch.netProfit ?? existing.net_profit;
    const handsPlayed = patch.handsPlayed ?? existing.hands_played;
    const handsWon = patch.handsWon ?? existing.hands_won;
    const biggestPot = patch.biggestPot ?? existing.biggest_pot;
    const bestHandCategory =
      patch.bestHandCategory !== undefined ? patch.bestHandCategory : existing.best_hand_category;
    const tournamentPlacement =
      patch.tournamentPlacement !== undefined
        ? patch.tournamentPlacement
        : existing.tournament_placement;
    const status = patch.status ?? existing.status;

    this.db.runSync(
      `UPDATE game_sessions SET
        buy_in_total = ?,
        cash_out_total = ?,
        net_profit = ?,
        hands_played = ?,
        hands_won = ?,
        biggest_pot = ?,
        best_hand_category = ?,
        tournament_placement = ?,
        status = ?
       WHERE session_id = ?`,
      buyInTotal,
      cashOutTotal,
      netProfit,
      handsPlayed,
      handsWon,
      biggestPot,
      bestHandCategory,
      tournamentPlacement,
      status,
      sessionId,
    );

    const updated = this.db.getFirstSync<RawSessionRow>(
      'SELECT * FROM game_sessions WHERE session_id = ?',
      sessionId,
    );
    if (!updated) throw new Error('Session disappeared after update');
    return mapSessionRow(updated);
  }

  completeSession(sessionId: string, patch: CompleteSessionPatch): GameSessionRecord {
    const existing = this.db.getFirstSync<RawSessionRow>(
      'SELECT * FROM game_sessions WHERE session_id = ?',
      sessionId,
    );
    if (!existing) {
      throw new Error(`Game session '${sessionId}' not found`);
    }

    assertNonNegativeInteger(patch.cashOutTotal, 'cashOutTotal');
    const netProfit = patch.netProfit ?? patch.cashOutTotal - existing.buy_in_total;
    const handsPlayed = patch.handsPlayed ?? existing.hands_played;
    const handsWon = patch.handsWon ?? existing.hands_won;
    const biggestPot = patch.biggestPot ?? existing.biggest_pot;
    const bestHandCategory =
      patch.bestHandCategory !== undefined ? patch.bestHandCategory : existing.best_hand_category;
    const tournamentPlacement =
      patch.tournamentPlacement !== undefined
        ? patch.tournamentPlacement
        : existing.tournament_placement;
    const status = patch.status ?? 'completed';
    const endedAt = patch.endedAt ?? Date.now();

    this.db.runSync(
      `UPDATE game_sessions SET
        cash_out_total = ?,
        net_profit = ?,
        hands_played = ?,
        hands_won = ?,
        biggest_pot = ?,
        best_hand_category = ?,
        tournament_placement = ?,
        status = ?,
        ended_at = ?
       WHERE session_id = ?`,
      patch.cashOutTotal,
      netProfit,
      handsPlayed,
      handsWon,
      biggestPot,
      bestHandCategory,
      tournamentPlacement,
      status,
      endedAt,
      sessionId,
    );

    const updated = this.db.getFirstSync<RawSessionRow>(
      'SELECT * FROM game_sessions WHERE session_id = ?',
      sessionId,
    );
    if (!updated) throw new Error('Session disappeared after completion');
    return mapSessionRow(updated);
  }

  recordHandHistorySummary(summary: HandHistorySummaryRecord): HandHistorySummaryRecord {
    assertNonNegativeInteger(summary.totalPot, 'totalPot');

    this.db.runSync(
      `INSERT OR REPLACE INTO hand_history_summary (
        hand_id, session_id, room_id, mode, hand_number, total_pot,
        human_net_delta, human_won, best_hand_category, went_to_showdown, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      summary.handId,
      summary.sessionId,
      summary.roomId,
      summary.mode,
      summary.handNumber,
      summary.totalPot,
      summary.humanNetDelta,
      summary.humanWon ? 1 : 0,
      summary.bestHandCategory,
      summary.wentToShowdown ? 1 : 0,
      summary.createdAt,
    );
    return { ...summary };
  }

  listRecentHands(limit = 50): HandHistorySummaryRecord[] {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    const rows = this.db.getAllSync<RawHandHistoryRow>(
      'SELECT * FROM hand_history_summary ORDER BY created_at DESC, rowid DESC LIMIT ?',
      safeLimit,
    );
    return rows.map(mapHandHistoryRow);
  }

  listRecentSessions(limit = 20): GameSessionRecord[] {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const rows = this.db.getAllSync<RawSessionRow>(
      'SELECT * FROM game_sessions ORDER BY started_at DESC, rowid DESC LIMIT ?',
      safeLimit,
    );
    return rows.map(mapSessionRow);
  }

  getSeasonProgress(seasonId: string): SeasonProgressRecord | null {
    const row = this.db.getFirstSync<RawSeasonProgressRow>(
      'SELECT * FROM season_progress WHERE season_id = ?',
      seasonId,
    );
    return row ? mapSeasonProgressRow(row) : null;
  }

  upsertSeasonProgress(record: SeasonProgressRecord): SeasonProgressRecord {
    assertNonNegativeInteger(record.seasonXp, 'seasonXp');
    const safeTier = Math.max(1, Math.floor(record.currentTier));

    this.db.runSync(
      `INSERT OR REPLACE INTO season_progress (
        season_id, season_xp, current_tier,
        claimed_free_tiers_json, claimed_member_tiers_json,
        starts_at, ends_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      record.seasonId,
      record.seasonXp,
      safeTier,
      JSON.stringify(record.claimedFreeTiers),
      JSON.stringify(record.claimedMemberTiers),
      record.startsAt,
      record.endsAt,
      record.updatedAt,
    );
    const row = this.db.getFirstSync<RawSeasonProgressRow>(
      'SELECT * FROM season_progress WHERE season_id = ?',
      record.seasonId,
    );
    if (!row) throw new Error('Failed to load upserted season progress');
    return mapSeasonProgressRow(row);
  }

  getMissionById(missionId: string): MissionRecord | null {
    const row = this.db.getFirstSync<RawMissionRow>(
      'SELECT * FROM missions WHERE mission_id = ?',
      missionId,
    );
    return row ? mapMissionRow(row) : null;
  }

  upsertMission(record: MissionRecord): MissionRecord {
    assertNonNegativeInteger(record.currentValue, 'currentValue');
    this.db.runSync(
      `INSERT OR REPLACE INTO missions (
        mission_id, template_code, cadence, title_en, description_en,
        target_value, current_value, reward_chips, reward_season_xp,
        status, expires_at, completed_at, claimed_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      record.missionId,
      record.templateCode,
      record.cadence,
      record.titleEn,
      record.descriptionEn,
      record.targetValue,
      record.currentValue,
      record.rewardChips,
      record.rewardSeasonXp,
      record.status,
      record.expiresAt,
      record.completedAt,
      record.claimedAt,
      record.updatedAt,
    );
    const row = this.db.getFirstSync<RawMissionRow>(
      'SELECT * FROM missions WHERE mission_id = ?',
      record.missionId,
    );
    if (!row) throw new Error('Failed to load upserted mission');
    return mapMissionRow(row);
  }

  expireElapsedMissions(now: number): number {
    const result = this.db.runSync(
      `UPDATE missions
       SET status = 'expired', updated_at = ?
       WHERE expires_at <= ? AND status IN ('active', 'completed')`,
      now,
      now,
    );
    return result.changes;
  }

  listMissionsByExpiryAfter(now: number): MissionRecord[] {
    const rows = this.db.getAllSync<RawMissionRow>(
      `SELECT * FROM missions
       WHERE expires_at > ? AND status != 'expired'
       ORDER BY cadence ASC, mission_id ASC`,
      now,
    );
    return rows.map(mapMissionRow);
  }

  getAchievementByCode(code: string): AchievementRecord | null {
    const row = this.db.getFirstSync<RawAchievementRow>(
      'SELECT * FROM achievements WHERE achievement_code = ?',
      code,
    );
    return row ? mapAchievementRow(row) : null;
  }

  upsertAchievement(record: AchievementRecord): AchievementRecord {
    assertNonNegativeInteger(record.currentValue, 'currentValue');
    this.db.runSync(
      `INSERT OR REPLACE INTO achievements (
        achievement_code, title_en, description_en,
        target_value, current_value, reward_chips, reward_cosmetic_id,
        unlocked_at, claimed_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      record.achievementCode,
      record.titleEn,
      record.descriptionEn,
      record.targetValue,
      record.currentValue,
      record.rewardChips,
      record.rewardCosmeticId,
      record.unlockedAt,
      record.claimedAt,
      record.updatedAt,
    );
    const row = this.db.getFirstSync<RawAchievementRow>(
      'SELECT * FROM achievements WHERE achievement_code = ?',
      record.achievementCode,
    );
    if (!row) throw new Error('Failed to load upserted achievement');
    return mapAchievementRow(row);
  }

  listAchievements(): AchievementRecord[] {
    const rows = this.db.getAllSync<RawAchievementRow>(
      'SELECT * FROM achievements ORDER BY rowid ASC',
    );
    return rows.map(mapAchievementRow);
  }

  saveMatchSnapshotRow(row: StoredMatchSnapshotRow): void {
    this.db.runSync(
      `INSERT OR REPLACE INTO match_snapshot (
        snapshot_id, session_id, mode, room_id, table_size,
        hand_number, blind_level, state_json, integrity_hash, is_active, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.snapshotId,
      row.sessionId,
      row.mode,
      row.roomId,
      row.tableSize,
      row.handNumber,
      row.blindLevel,
      row.stateJson,
      row.integrityHash,
      row.isActive ? 1 : 0,
      row.updatedAt,
    );
  }

  getActiveMatchSnapshotRow(): StoredMatchSnapshotRow | null {
    const row = this.db.getFirstSync<RawSnapshotRow>(
      'SELECT * FROM match_snapshot WHERE snapshot_id = ? AND is_active = 1',
      ACTIVE_SNAPSHOT_ID,
    );
    return row ? mapSnapshotRow(row) : null;
  }

  clearActiveMatchSnapshot(): void {
    this.db.runSync('DELETE FROM match_snapshot WHERE snapshot_id = ?', ACTIVE_SNAPSHOT_ID);
  }

  tamperMatchSnapshotJson(corruptedJson: string): void {
    this.db.runSync(
      'UPDATE match_snapshot SET state_json = ? WHERE snapshot_id = ?',
      corruptedJson,
      ACTIVE_SNAPSHOT_ID,
    );
  }
}

export class InMemoryStorageBackend implements StorageBackend {
  readonly mode = 'memory' as const;

  private profile: PlayerProfileRecord | null = null;
  private readonly transactions: WalletTransactionRecord[] = [];
  private readonly cosmetics = new Map<string, CosmeticInventoryRecord>();
  private readonly sessions = new Map<string, GameSessionRecord>();
  private readonly sessionOrder: string[] = [];
  private readonly handHistory = new Map<string, HandHistorySummaryRecord>();
  private readonly handOrder: string[] = [];
  private readonly seasons = new Map<string, SeasonProgressRecord>();
  private readonly missions = new Map<string, MissionRecord>();
  private readonly achievements = new Map<string, AchievementRecord>();
  private readonly achievementOrder: string[] = [];
  private activeSnapshot: StoredMatchSnapshotRow | null = null;

  getOrCreateGuestProfile(
    defaultUsername: string,
    startingBankroll = DEFAULT_STARTING_BANKROLL,
    now = Date.now(),
  ): PlayerProfileRecord {
    assertNonNegativeInteger(startingBankroll, 'startingBankroll');

    if (this.profile) {
      return { ...this.profile };
    }

    const playerId = createCryptoUuid();
    const profile: PlayerProfileRecord = {
      id: playerId,
      username: defaultUsername,
      chipBalance: startingBankroll,
      xp: 0,
      level: 0,
      handsPlayed: 0,
      handsWon: 0,
      biggestPot: 0,
      bestHandCategory: null,
      bestHandCards: null,
      tournamentsWon: 0,
      currentWinStreak: 0,
      bestWinStreak: 0,
      membershipActive: false,
      membershipExpiresAt: null,
      cloudProvider: null,
      cloudPlayerId: null,
      syncCounter: 0,
      lastSyncedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const initialTx: WalletTransactionRecord = {
      txId: createCryptoUuid(),
      playerId,
      txType: 'initial_grant',
      amount: startingBankroll,
      balanceBefore: 0,
      balanceAfter: startingBankroll,
      referenceId: 'guest_boot',
      metadata: { source: 'guest_boot' },
      createdAt: now,
    };

    this.profile = profile;
    this.transactions.push(initialTx);
    return { ...profile };
  }

  getProfile(): PlayerProfileRecord | null {
    return this.profile ? { ...this.profile } : null;
  }

  updateUsername(username: string, now = Date.now()): PlayerProfileRecord {
    if (!this.profile) {
      throw new Error('Cannot update username: player profile does not exist');
    }
    this.profile = { ...this.profile, username, updatedAt: now };
    return { ...this.profile };
  }

  updateMembership(
    active: boolean,
    expiresAt: number | null,
    now = Date.now(),
  ): PlayerProfileRecord {
    if (!this.profile) {
      throw new Error('Cannot update membership: player profile does not exist');
    }
    this.profile = {
      ...this.profile,
      membershipActive: active,
      membershipExpiresAt: expiresAt,
      updatedAt: now,
    };
    return { ...this.profile };
  }

  updateCloudSyncState(patch: CloudSyncMetadataPatch, now = Date.now()): PlayerProfileRecord {
    if (!this.profile) {
      throw new Error('Cannot update cloud sync state: player profile does not exist');
    }
    const syncCounter =
      patch.syncCounter !== undefined
        ? patch.syncCounter
        : patch.incrementSyncCounter
          ? this.profile.syncCounter + 1
          : this.profile.syncCounter;
    assertNonNegativeInteger(syncCounter, 'syncCounter');

    this.profile = {
      ...this.profile,
      cloudProvider:
        patch.cloudProvider !== undefined ? patch.cloudProvider : this.profile.cloudProvider,
      cloudPlayerId:
        patch.cloudPlayerId !== undefined ? patch.cloudPlayerId : this.profile.cloudPlayerId,
      syncCounter,
      lastSyncedAt:
        patch.lastSyncedAt !== undefined ? patch.lastSyncedAt : this.profile.lastSyncedAt,
      updatedAt: now,
    };
    return { ...this.profile };
  }

  recordHandStats(delta: RecordHandStatsDelta, now = Date.now()): PlayerProfileRecord {
    if (!this.profile) {
      throw new Error('Cannot record hand stats: player profile does not exist');
    }

    const next = { ...this.profile };
    next.handsPlayed += delta.handsPlayed ?? 1;
    next.handsWon += delta.handsWon ?? (delta.wonHand ? 1 : 0);
    next.biggestPot = Math.max(next.biggestPot, delta.potWon ?? 0);
    next.tournamentsWon += delta.tournamentsWon ?? 0;

    if (delta.wonHand === true) {
      next.currentWinStreak += 1;
    } else if (delta.wonHand === false) {
      next.currentWinStreak = 0;
    }
    next.bestWinStreak = Math.max(next.bestWinStreak, next.currentWinStreak);

    if (isStrongerHand(next.bestHandCategory, delta.bestHandCategory)) {
      next.bestHandCategory = delta.bestHandCategory;
      next.bestHandCards = delta.bestHandCards ? [...delta.bestHandCards] : null;
    } else if (
      delta.bestHandCategory &&
      delta.bestHandCategory === next.bestHandCategory &&
      !next.bestHandCards &&
      delta.bestHandCards
    ) {
      next.bestHandCards = [...delta.bestHandCards];
    }

    next.updatedAt = now;
    this.profile = next;
    return { ...next };
  }

  addXpAndUpdateLevel(xpDelta: number, newLevel: number, now = Date.now()): PlayerProfileRecord {
    assertNonNegativeInteger(xpDelta, 'xpDelta');
    assertNonNegativeInteger(newLevel, 'newLevel');
    if (!this.profile) {
      throw new Error('Cannot add XP: player profile does not exist');
    }
    this.profile = {
      ...this.profile,
      xp: this.profile.xp + xpDelta,
      level: Math.max(this.profile.level, newLevel),
      updatedAt: now,
    };
    return { ...this.profile };
  }

  unlockCosmetic(item: UnlockCosmeticInput, now = Date.now()): CosmeticInventoryRecord {
    let record = this.cosmetics.get(item.cosmeticId);
    if (!record) {
      record = {
        cosmeticId: item.cosmeticId,
        category: item.category,
        displayNameEn: item.displayNameEn,
        unlockSource: item.unlockSource,
        isEquipped: false,
        unlockedAt: now,
      };
      this.cosmetics.set(item.cosmeticId, record);
    }

    if (item.isEquipped) {
      return this.equipCosmetic(item.category, item.cosmeticId, now);
    }

    return { ...record };
  }

  equipCosmetic(
    category: CosmeticCategory,
    cosmeticId: string,
    _now = Date.now(),
  ): CosmeticInventoryRecord {
    const target = this.cosmetics.get(cosmeticId);
    if (!target || target.category !== category) {
      throw new Error(`Cosmetic '${cosmeticId}' is not unlocked in category '${category}'`);
    }

    for (const [id, entry] of this.cosmetics.entries()) {
      if (entry.category === category) {
        this.cosmetics.set(id, { ...entry, isEquipped: id === cosmeticId });
      }
    }

    const updated = this.cosmetics.get(cosmeticId)!;
    return { ...updated };
  }

  listUnlockedCosmetics(): CosmeticInventoryRecord[] {
    return Array.from(this.cosmetics.values())
      .sort((a, b) => a.category.localeCompare(b.category) || a.unlockedAt - b.unlockedAt)
      .map((entry) => ({ ...entry }));
  }

  applyWalletTransaction(input: ApplyWalletTxInput): {
    profile: PlayerProfileRecord;
    transaction: WalletTransactionRecord;
  } {
    assertInteger(input.amount, 'amount');
    if (!this.profile || (input.playerId && this.profile.id !== input.playerId)) {
      throw new Error('Cannot apply wallet transaction: player profile does not exist');
    }

    const balanceBefore = this.profile.chipBalance;
    const balanceAfter = balanceBefore + input.amount;
    if (balanceAfter < 0) {
      throw new Error(
        `Insufficient chip balance: attempted ${input.amount} from ${balanceBefore} (would result in ${balanceAfter})`,
      );
    }

    const createdAt = input.createdAt ?? Date.now();
    const tx: WalletTransactionRecord = {
      txId: input.txId ?? createCryptoUuid(),
      playerId: this.profile.id,
      txType: input.txType,
      amount: input.amount,
      balanceBefore,
      balanceAfter,
      referenceId: input.referenceId ?? null,
      metadata: input.metadata ? { ...input.metadata } : null,
      createdAt,
    };

    // Atomic commit (no mutation occurred before validation passed)
    this.profile = { ...this.profile, chipBalance: balanceAfter, updatedAt: createdAt };
    this.transactions.push(tx);

    return {
      profile: { ...this.profile },
      transaction: { ...tx },
    };
  }

  listRecentTransactions(limit = 30): WalletTransactionRecord[] {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    return this.transactions
      .map((tx, idx) => ({ tx, idx }))
      .sort((a, b) => b.tx.createdAt - a.tx.createdAt || b.idx - a.idx)
      .slice(0, safeLimit)
      .map(({ tx }) => ({ ...tx }));
  }

  createSession(input: CreateSessionInput): GameSessionRecord {
    assertNonNegativeInteger(input.buyInTotal, 'buyInTotal');
    const sessionId = input.sessionId ?? createCryptoUuid();
    const startedAt = input.startedAt ?? Date.now();

    const record: GameSessionRecord = {
      sessionId,
      mode: input.mode,
      roomId: input.roomId,
      tableSize: input.tableSize,
      aiDifficulty: input.aiDifficulty,
      buyInTotal: input.buyInTotal,
      cashOutTotal: 0,
      netProfit: 0,
      handsPlayed: 0,
      handsWon: 0,
      biggestPot: 0,
      bestHandCategory: null,
      tournamentPlacement: null,
      status: 'active',
      startedAt,
      endedAt: null,
    };

    this.sessions.set(sessionId, record);
    this.sessionOrder.push(sessionId);
    return { ...record };
  }

  updateSession(sessionId: string, patch: UpdateSessionPatch): GameSessionRecord {
    const existing = this.sessions.get(sessionId);
    if (!existing) {
      throw new Error(`Game session '${sessionId}' not found`);
    }

    const updated: GameSessionRecord = {
      ...existing,
      buyInTotal: patch.buyInTotal ?? existing.buyInTotal,
      cashOutTotal: patch.cashOutTotal ?? existing.cashOutTotal,
      netProfit: patch.netProfit ?? existing.netProfit,
      handsPlayed: patch.handsPlayed ?? existing.handsPlayed,
      handsWon: patch.handsWon ?? existing.handsWon,
      biggestPot: patch.biggestPot ?? existing.biggestPot,
      bestHandCategory:
        patch.bestHandCategory !== undefined ? patch.bestHandCategory : existing.bestHandCategory,
      tournamentPlacement:
        patch.tournamentPlacement !== undefined
          ? patch.tournamentPlacement
          : existing.tournamentPlacement,
      status: patch.status ?? existing.status,
    };
    this.sessions.set(sessionId, updated);
    return { ...updated };
  }

  completeSession(sessionId: string, patch: CompleteSessionPatch): GameSessionRecord {
    const existing = this.sessions.get(sessionId);
    if (!existing) {
      throw new Error(`Game session '${sessionId}' not found`);
    }
    assertNonNegativeInteger(patch.cashOutTotal, 'cashOutTotal');

    const updated: GameSessionRecord = {
      ...existing,
      cashOutTotal: patch.cashOutTotal,
      netProfit: patch.netProfit ?? patch.cashOutTotal - existing.buyInTotal,
      handsPlayed: patch.handsPlayed ?? existing.handsPlayed,
      handsWon: patch.handsWon ?? existing.handsWon,
      biggestPot: patch.biggestPot ?? existing.biggestPot,
      bestHandCategory:
        patch.bestHandCategory !== undefined ? patch.bestHandCategory : existing.bestHandCategory,
      tournamentPlacement:
        patch.tournamentPlacement !== undefined
          ? patch.tournamentPlacement
          : existing.tournamentPlacement,
      status: patch.status ?? 'completed',
      endedAt: patch.endedAt ?? Date.now(),
    };
    this.sessions.set(sessionId, updated);
    return { ...updated };
  }

  recordHandHistorySummary(summary: HandHistorySummaryRecord): HandHistorySummaryRecord {
    assertNonNegativeInteger(summary.totalPot, 'totalPot');
    if (!this.sessions.has(summary.sessionId)) {
      throw new Error(`FOREIGN KEY constraint failed: session '${summary.sessionId}' not found`);
    }
    if (!this.handHistory.has(summary.handId)) {
      this.handOrder.push(summary.handId);
    }
    this.handHistory.set(summary.handId, { ...summary });
    return { ...summary };
  }

  listRecentHands(limit = 50): HandHistorySummaryRecord[] {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    return this.handOrder
      .map((id, idx) => ({ entry: this.handHistory.get(id), idx }))
      .filter(
        (item): item is { entry: HandHistorySummaryRecord; idx: number } =>
          item.entry !== undefined,
      )
      .sort((a, b) => b.entry.createdAt - a.entry.createdAt || b.idx - a.idx)
      .slice(0, safeLimit)
      .map(({ entry }) => ({ ...entry }));
  }

  listRecentSessions(limit = 20): GameSessionRecord[] {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    return this.sessionOrder
      .map((id, idx) => ({ entry: this.sessions.get(id), idx }))
      .filter((item): item is { entry: GameSessionRecord; idx: number } => item.entry !== undefined)
      .sort((a, b) => b.entry.startedAt - a.entry.startedAt || b.idx - a.idx)
      .slice(0, safeLimit)
      .map(({ entry }) => ({ ...entry }));
  }

  getSeasonProgress(seasonId: string): SeasonProgressRecord | null {
    const existing = this.seasons.get(seasonId);
    if (!existing) return null;
    return {
      ...existing,
      claimedFreeTiers: [...existing.claimedFreeTiers],
      claimedMemberTiers: [...existing.claimedMemberTiers],
    };
  }

  upsertSeasonProgress(record: SeasonProgressRecord): SeasonProgressRecord {
    assertNonNegativeInteger(record.seasonXp, 'seasonXp');
    const saved: SeasonProgressRecord = {
      ...record,
      currentTier: Math.max(1, Math.floor(record.currentTier)),
      claimedFreeTiers: [...record.claimedFreeTiers],
      claimedMemberTiers: [...record.claimedMemberTiers],
    };
    this.seasons.set(saved.seasonId, saved);
    return {
      ...saved,
      claimedFreeTiers: [...saved.claimedFreeTiers],
      claimedMemberTiers: [...saved.claimedMemberTiers],
    };
  }

  getMissionById(missionId: string): MissionRecord | null {
    const existing = this.missions.get(missionId);
    return existing ? { ...existing } : null;
  }

  upsertMission(record: MissionRecord): MissionRecord {
    assertNonNegativeInteger(record.currentValue, 'currentValue');
    const saved: MissionRecord = { ...record };
    this.missions.set(saved.missionId, saved);
    return { ...saved };
  }

  expireElapsedMissions(now: number): number {
    let changed = 0;
    for (const [id, mission] of this.missions.entries()) {
      if (
        mission.expiresAt <= now &&
        (mission.status === 'active' || mission.status === 'completed')
      ) {
        this.missions.set(id, { ...mission, status: 'expired', updatedAt: now });
        changed += 1;
      }
    }
    return changed;
  }

  listMissionsByExpiryAfter(now: number): MissionRecord[] {
    return Array.from(this.missions.values())
      .filter((mission) => mission.expiresAt > now && mission.status !== 'expired')
      .sort(
        (a, b) =>
          a.cadence.localeCompare(b.cadence) || a.missionId.localeCompare(b.missionId),
      )
      .map((mission) => ({ ...mission }));
  }

  getAchievementByCode(code: string): AchievementRecord | null {
    const existing = this.achievements.get(code);
    return existing ? { ...existing } : null;
  }

  upsertAchievement(record: AchievementRecord): AchievementRecord {
    assertNonNegativeInteger(record.currentValue, 'currentValue');
    if (!this.achievements.has(record.achievementCode)) {
      this.achievementOrder.push(record.achievementCode);
    }
    const saved: AchievementRecord = { ...record };
    this.achievements.set(saved.achievementCode, saved);
    return { ...saved };
  }

  listAchievements(): AchievementRecord[] {
    return this.achievementOrder
      .map((code) => this.achievements.get(code))
      .filter((entry): entry is AchievementRecord => entry !== undefined)
      .map((entry) => ({ ...entry }));
  }

  saveMatchSnapshotRow(row: StoredMatchSnapshotRow): void {
    if (!this.sessions.has(row.sessionId)) {
      throw new Error(`FOREIGN KEY constraint failed: session '${row.sessionId}' not found`);
    }
    this.activeSnapshot = { ...row };
  }

  getActiveMatchSnapshotRow(): StoredMatchSnapshotRow | null {
    if (!this.activeSnapshot || !this.activeSnapshot.isActive) {
      return null;
    }
    return { ...this.activeSnapshot };
  }

  clearActiveMatchSnapshot(): void {
    this.activeSnapshot = null;
  }

  tamperMatchSnapshotJson(corruptedJson: string): void {
    if (this.activeSnapshot) {
      this.activeSnapshot = { ...this.activeSnapshot, stateJson: corruptedJson };
    }
  }
}

export interface StorageContainer {
  readonly mode: 'sqlite' | 'memory';
  readonly kv: KeyValueStore;
  readonly backend: StorageBackend;
  readonly profileRepo: ProfileRepository;
  readonly ledgerRepo: LedgerRepository;
  readonly sessionRepo: SessionRepository;
  readonly snapshotRepo: SnapshotRepository;
  readonly seasonRepo: SeasonRepository;
  readonly missionsRepo: MissionsRepository;
  readonly achievementsRepo: AchievementsRepository;
  readonly computeIntegrityHash: typeof computeIntegrityHash;
}

export interface CreateStorageContainerOptions {
  forceMemory?: boolean;
  dbName?: string;
  kv?: KeyValueStore;
}

export function createStorageContainer(
  options: CreateStorageContainerOptions = {},
): StorageContainer {
  const kv = options.kv ?? createAppKeyValueStore();
  let backend: StorageBackend;

  if (options.forceMemory) {
    backend = new InMemoryStorageBackend();
  } else {
    try {
      const db = ExpoSQLite.openDatabaseSync(options.dbName ?? DEFAULT_DB_NAME);
      backend = new SqliteStorageBackend(db);
    } catch {
      backend = new InMemoryStorageBackend();
    }
  }

  return {
    mode: backend.mode,
    kv,
    backend,
    profileRepo: createProfileRepository(backend),
    ledgerRepo: createLedgerRepository(backend),
    sessionRepo: createSessionRepository(backend),
    snapshotRepo: createSnapshotRepository(backend),
    seasonRepo: createSeasonRepository(backend),
    missionsRepo: createMissionsRepository(backend),
    achievementsRepo: createAchievementsRepository(backend),
    computeIntegrityHash,
  };
}

let defaultContainer: StorageContainer | null = null;

export function getDefaultStorageContainer(): StorageContainer {
  if (!defaultContainer) {
    defaultContainer = createStorageContainer();
  }
  return defaultContainer;
}
