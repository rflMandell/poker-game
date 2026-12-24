import { describe, expect, it } from 'vitest';
import type { TableState } from '@engine/types';
import {
  INITIAL_SCHEMA_SQL,
  INITIAL_SCHEMA_VERSION,
  InMemoryStorageBackend,
  MMKV_KEYS,
  MemoryKeyValueStore,
  SQLITE_PRAGMAS_SQL,
  computeIntegrityHash,
  createAppKeyValueStore,
  createStorageContainer,
  type SavedMatchSnapshot,
} from '../index';

function createMinimalTableState(): TableState {
  return {
    schemaVersion: 1,
    config: {
      mode: 'cash',
      maxSeats: 2,
      smallBlind: 5,
      bigBlind: 10,
    },
    phase: 'PREFLOP',
    handNumber: 1,
    totalChipsOnTable: 1000,
    seats: [
      {
        seatIndex: 0,
        playerId: 'human',
        stack: 495,
        startingHandStack: 500,
        status: 'ACTIVE',
        holeCards: [0, 12],
        streetCommitted: 5,
        totalCommitted: 5,
        folded: false,
        allIn: false,
        hasActedThisStreet: false,
        actedAtRaiseGeneration: 0,
      },
      {
        seatIndex: 1,
        playerId: 'bot_1',
        stack: 490,
        startingHandStack: 500,
        status: 'ACTIVE',
        holeCards: [13, 25],
        streetCommitted: 10,
        totalCommitted: 10,
        folded: false,
        allIn: false,
        hasActedThisStreet: false,
        actedAtRaiseGeneration: 0,
      },
    ],
    buttonSeatIndex: 0,
    sbSeatIndex: 0,
    bbSeatIndex: 1,
    actionSeatIndex: 0,
    deck: {
      seed: 42,
      shuffledOrder: Array.from({ length: 52 }, (_, i) => i),
      cursor: 4,
    },
    communityCards: [],
    pots: [{ id: 'main', label: 'Main Pot', amount: 15, eligibleSeatIndices: [0, 1] }],
    currentBet: 10,
    lastFullRaiseIncrement: 10,
    fullRaiseGeneration: 0,
    blindLevelIndex: 0,
    handsPlayedAtBlindLevel: 0,
    eliminationsOrder: [],
    lastHandResult: null,
    events: [],
  };
}

describe('MMKV & MemoryKeyValueStore', () => {
  it('supports boolean, string, number get/set/delete/clearAll', () => {
    const kv = new MemoryKeyValueStore();

    kv.setBoolean(MMKV_KEYS.soundEnabled, false);
    kv.setString(MMKV_KEYS.equippedTheme, 'Ember');
    kv.setNumber(MMKV_KEYS.lastPreferredSeats, 4);

    expect(kv.getBoolean(MMKV_KEYS.soundEnabled)).toBe(false);
    expect(kv.getString(MMKV_KEYS.equippedTheme)).toBe('Ember');
    expect(kv.getNumber(MMKV_KEYS.lastPreferredSeats)).toBe(4);
    expect(kv.getString(MMKV_KEYS.soundEnabled)).toBeUndefined();

    kv.delete(MMKV_KEYS.equippedTheme);
    expect(kv.getString(MMKV_KEYS.equippedTheme)).toBeUndefined();

    kv.clearAll();
    expect(kv.getBoolean(MMKV_KEYS.soundEnabled)).toBeUndefined();
    expect(kv.getNumber(MMKV_KEYS.lastPreferredSeats)).toBeUndefined();
  });

  it('creates an app KV store cleanly and includes Phase 1 keys', () => {
    const kv = createAppKeyValueStore('test-suited-poker-kv');
    kv.setBoolean(MMKV_KEYS.fourColorDeck, true);
    kv.setString(MMKV_KEYS.botSpeed, 'fast');
    kv.setBoolean(MMKV_KEYS.reducedMotionMode, true);
    kv.setBoolean(MMKV_KEYS.showHandStrength, true);
    kv.setBoolean(MMKV_KEYS.straddleEnabled, false);
    kv.setBoolean(MMKV_KEYS.runItTwiceEnabled, false);
    kv.setNumber(MMKV_KEYS.dailyBonusStreak, 3);
    kv.setNumber(MMKV_KEYS.rewardedAdsCount, 2);
    kv.setString(MMKV_KEYS.rewardedAdsDateKey, '2026-12-24');

    expect(kv.getBoolean(MMKV_KEYS.fourColorDeck)).toBe(true);
    expect(kv.getString(MMKV_KEYS.botSpeed)).toBe('fast');
    expect(kv.getNumber(MMKV_KEYS.dailyBonusStreak)).toBe(3);
  });
});

describe('Schema migrations', () => {
  it('defines WAL pragmas, all 9 tables, and emergency_bailout constraint', () => {
    expect(INITIAL_SCHEMA_VERSION).toBe(1);
    expect(SQLITE_PRAGMAS_SQL).toContain('PRAGMA journal_mode = WAL;');
    expect(SQLITE_PRAGMAS_SQL).toContain('PRAGMA foreign_keys = ON;');
    expect(SQLITE_PRAGMAS_SQL).toContain('PRAGMA synchronous = NORMAL;');

    const expectedTables = [
      'player_profile',
      'season_progress',
      'missions',
      'achievements',
      'cosmetics_inventory',
      'wallet_transactions',
      'game_sessions',
      'match_snapshot',
      'hand_history_summary',
    ];
    for (const table of expectedTables) {
      expect(INITIAL_SCHEMA_SQL).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    expect(INITIAL_SCHEMA_SQL).toContain("'emergency_bailout'");
  });
});

describe('Storage container & repositories', () => {
  it('falls back to in-memory backend when expo-sqlite is unavailable in Node', () => {
    const storage = createStorageContainer();
    expect(storage.mode).toBe('memory');
  });

  it('creates guest profile with 1,000 chips and initial_grant ledger row idempotently', () => {
    const storage = createStorageContainer({ forceMemory: true });
    const profile = storage.profileRepo.getOrCreateGuestProfile('bubbly_cosmos', undefined, 1000);

    expect(profile.username).toBe('bubbly_cosmos');
    expect(profile.chipBalance).toBe(1000);
    expect(profile.level).toBe(0);
    expect(profile.xp).toBe(0);

    // Second call returns the exact same guest profile without creating duplicate grant
    const second = storage.profileRepo.getOrCreateGuestProfile('other_name', 5000, 2000);
    expect(second.id).toBe(profile.id);
    expect(second.username).toBe('bubbly_cosmos');
    expect(second.chipBalance).toBe(1000);

    const txs = storage.ledgerRepo.listRecentTransactions();
    expect(txs).toHaveLength(1);
    expect(txs[0]?.txType).toBe('initial_grant');
    expect(txs[0]?.amount).toBe(1000);
    expect(txs[0]?.balanceBefore).toBe(0);
    expect(txs[0]?.balanceAfter).toBe(1000);
  });

  it('updates username, hand stats, streaks, best hand rank, and XP/level', () => {
    const storage = createStorageContainer({ forceMemory: true });
    storage.profileRepo.getOrCreateGuestProfile('bubbly_cosmos', 1000, 100);

    const renamed = storage.profileRepo.updateUsername('silver_river', 150);
    expect(renamed.username).toBe('silver_river');

    storage.profileRepo.recordHandStats(
      {
        wonHand: true,
        potWon: 250,
        bestHandCategory: 'Full House',
        bestHandCards: ['As', 'Ah', 'Ad', 'Kc', 'Kh'],
      },
      200,
    );
    // Weaker hand must NOT downgrade bestHandCategory
    const afterWeaker = storage.profileRepo.recordHandStats(
      {
        wonHand: true,
        potWon: 120,
        bestHandCategory: 'One Pair',
        bestHandCards: ['2c', '2d', '5s', '9h', 'Jd'],
      },
      300,
    );
    expect(afterWeaker.handsPlayed).toBe(2);
    expect(afterWeaker.handsWon).toBe(2);
    expect(afterWeaker.biggestPot).toBe(250);
    expect(afterWeaker.bestHandCategory).toBe('Full House');
    expect(afterWeaker.currentWinStreak).toBe(2);
    expect(afterWeaker.bestWinStreak).toBe(2);

    const afterLoss = storage.profileRepo.recordHandStats(
      { wonHand: false, tournamentsWon: 1 },
      400,
    );
    expect(afterLoss.currentWinStreak).toBe(0);
    expect(afterLoss.bestWinStreak).toBe(2);
    expect(afterLoss.tournamentsWon).toBe(1);

    const afterXp = storage.profileRepo.addXpAndUpdateLevel(350, 3, 500);
    expect(afterXp.xp).toBe(350);
    expect(afterXp.level).toBe(3);
  });

  it('applies wallet credits/debits atomically and rejects negative resulting balance', () => {
    const storage = createStorageContainer({ forceMemory: true });
    storage.profileRepo.getOrCreateGuestProfile('calm_spade', 1000, 100);

    const credit = storage.ledgerRepo.applyWalletTransaction({
      txType: 'daily_bonus',
      amount: 500,
      referenceId: 'day_1',
      createdAt: 200,
    });
    expect(credit.profile.chipBalance).toBe(1500);
    expect(credit.transaction.balanceBefore).toBe(1000);
    expect(credit.transaction.balanceAfter).toBe(1500);

    const debit = storage.ledgerRepo.applyWalletTransaction({
      txType: 'cash_buy_in',
      amount: -800,
      referenceId: 'sess_1',
      createdAt: 300,
    });
    expect(debit.profile.chipBalance).toBe(700);

    const txCountBeforeReject = storage.ledgerRepo.listRecentTransactions().length;
    expect(() =>
      storage.ledgerRepo.applyWalletTransaction({
        txType: 'cash_buy_in',
        amount: -701,
        referenceId: 'sess_bad',
        createdAt: 400,
      }),
    ).toThrow(/Insufficient chip balance/);

    // Balance unchanged and no ledger row written
    expect(storage.profileRepo.getProfile()?.chipBalance).toBe(700);
    expect(storage.ledgerRepo.listRecentTransactions()).toHaveLength(txCountBeforeReject);

    // Supports emergency_bailout tx type
    const bailout = storage.ledgerRepo.applyWalletTransaction({
      txType: 'emergency_bailout',
      amount: 300,
      createdAt: 500,
    });
    expect(bailout.profile.chipBalance).toBe(1000);
    expect(bailout.transaction.txType).toBe('emergency_bailout');
  });

  it('records game sessions and lightweight hand history summaries', () => {
    const storage = createStorageContainer({ forceMemory: true });
    const session = storage.sessionRepo.createSession({
      sessionId: 'sess_100',
      mode: 'cash',
      roomId: 'kitchen_table',
      tableSize: 6,
      aiDifficulty: 'Rookie',
      buyInTotal: 400,
      startedAt: 1000,
    });
    expect(session.status).toBe('active');

    const updated = storage.sessionRepo.updateSession('sess_100', {
      handsPlayed: 5,
      handsWon: 2,
      biggestPot: 180,
    });
    expect(updated.handsPlayed).toBe(5);

    storage.sessionRepo.recordHandHistorySummary({
      handId: 'hand_1',
      sessionId: 'sess_100',
      roomId: 'kitchen_table',
      mode: 'cash',
      handNumber: 1,
      totalPot: 120,
      humanNetDelta: 60,
      humanWon: true,
      bestHandCategory: 'Two Pair',
      wentToShowdown: true,
      createdAt: 1100,
    });
    storage.sessionRepo.recordHandHistorySummary({
      handId: 'hand_2',
      sessionId: 'sess_100',
      roomId: 'kitchen_table',
      mode: 'cash',
      handNumber: 2,
      totalPot: 80,
      humanNetDelta: -40,
      humanWon: false,
      bestHandCategory: 'High Card',
      wentToShowdown: false,
      createdAt: 1200,
    });

    const hands = storage.sessionRepo.listRecentHands(10);
    expect(hands.map((h) => h.handId)).toEqual(['hand_2', 'hand_1']);

    const completed = storage.sessionRepo.completeSession('sess_100', {
      cashOutTotal: 620,
      endedAt: 2000,
    });
    expect(completed.status).toBe('completed');
    expect(completed.netProfit).toBe(220);
    expect(completed.endedAt).toBe(2000);

    const sessions = storage.sessionRepo.listRecentSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.sessionId).toBe('sess_100');
  });

  it('saves, loads, rejects tampered, and clears match snapshots with SHA-256 hash', () => {
    const storage = createStorageContainer({ forceMemory: true });
    storage.sessionRepo.createSession({
      sessionId: 'sess_snap',
      mode: 'cash',
      roomId: 'neighborhood_game',
      tableSize: 2,
      aiDifficulty: 'Casual',
      buyInTotal: 500,
      startedAt: 1000,
    });

    // Known SHA-256 vector for empty string
    expect(computeIntegrityHash('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );

    const snapshot: SavedMatchSnapshot = {
      sessionId: 'sess_snap',
      mode: 'cash',
      roomId: 'neighborhood_game',
      tableSize: 2,
      handNumber: 1,
      blindLevel: 1,
      tableState: createMinimalTableState(),
      bots: [
        {
          seatIndex: 1,
          playerId: 'bot_1',
          displayName: 'River Fox',
          archetype: 'TAG',
          difficulty: 'Casual',
        },
      ],
      humanSeatIndex: 0,
      buyInTotal: 500,
      updatedAt: 1500,
    };

    const hash = storage.snapshotRepo.saveMatchSnapshot(snapshot);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);

    const loaded = storage.snapshotRepo.loadActiveMatchSnapshot();
    expect(loaded).toEqual(snapshot);

    // Tamper with stored JSON payload — hash check must reject it and return null
    (storage.backend as InMemoryStorageBackend).tamperMatchSnapshotJson(
      JSON.stringify({ ...snapshot, humanSeatIndex: 1 }),
    );
    expect(storage.snapshotRepo.loadActiveMatchSnapshot()).toBeNull();

    // Restore valid snapshot and clear it
    storage.snapshotRepo.saveMatchSnapshot(snapshot);
    expect(storage.snapshotRepo.loadActiveMatchSnapshot()).not.toBeNull();
    storage.snapshotRepo.clearActiveMatchSnapshot();
    expect(storage.snapshotRepo.loadActiveMatchSnapshot()).toBeNull();
  });

  it('unlocks and equips cosmetics exclusively per category', () => {
    const storage = createStorageContainer({ forceMemory: true });
    storage.profileRepo.unlockCosmetic(
      {
        cosmeticId: 'theme_abyss',
        category: 'theme',
        displayNameEn: 'Abyss',
        unlockSource: 'default',
        isEquipped: true,
      },
      100,
    );
    storage.profileRepo.unlockCosmetic(
      {
        cosmeticId: 'theme_ember',
        category: 'theme',
        displayNameEn: 'Ember',
        unlockSource: 'season',
      },
      200,
    );
    storage.profileRepo.unlockCosmetic(
      {
        cosmeticId: 'face_classic',
        category: 'face',
        displayNameEn: 'Classic Minimal',
        unlockSource: 'default',
        isEquipped: true,
      },
      100,
    );

    expect(() => storage.profileRepo.equipCosmetic('theme', 'theme_missing')).toThrow(
      /not unlocked/,
    );

    storage.profileRepo.equipCosmetic('theme', 'theme_ember');
    const cosmetics = storage.profileRepo.listUnlockedCosmetics();
    const byId = new Map(cosmetics.map((c) => [c.cosmeticId, c]));

    expect(byId.get('theme_abyss')?.isEquipped).toBe(false);
    expect(byId.get('theme_ember')?.isEquipped).toBe(true);
    expect(byId.get('face_classic')?.isEquipped).toBe(true);
  });
});
