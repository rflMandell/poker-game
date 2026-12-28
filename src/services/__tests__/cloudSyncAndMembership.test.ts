import { describe, expect, it, vi } from 'vitest';
import {
  AndroidCloudAdapter,
  CloudSyncManager,
  DEFAULT_ANDROID_SNAPSHOT_NAME,
  IosCloudAdapter,
  MEMBERSHIP_PERKS,
  MEMBERSHIP_PLANS,
  MembershipService,
  computePayloadChecksum,
  resolveCloudConflict,
  signCloudPayload,
  verifyPayloadChecksum,
  type AndroidPlayGamesBridge,
  type CloudSavePayload,
  type CloudSavePayloadUnsigned,
  type IosCloudNativeBridge,
  type MembershipBillingProvider,
} from '../index';

function makeUnsignedPayload(overrides?: {
  playerId?: string;
  username?: string;
  cloudProvider?: CloudSavePayload['cloudProvider'];
  sourceDeviceId?: string;
  syncCounter?: number;
  updatedAt?: number;
  profile?: Partial<CloudSavePayload['profile']>;
  progression?: Partial<CloudSavePayload['progression']>;
  economyMarkers?: Partial<CloudSavePayload['economyMarkers']>;
}): CloudSavePayloadUnsigned {
  return {
    schemaVersion: 1,
    playerId: overrides?.playerId ?? 'player-1',
    username: overrides?.username ?? 'bubbly_cosmos',
    cloudProvider: overrides?.cloudProvider ?? 'apple_icloud',
    sourceDeviceId: overrides?.sourceDeviceId ?? 'device-a',
    syncCounter: overrides?.syncCounter ?? 1,
    updatedAt: overrides?.updatedAt ?? 1_700_000_000_000,
    profile: {
      chipBalance: 1000,
      xp: 0,
      level: 1,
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
      ...overrides?.profile,
    },
    progression: {
      seasonId: 'season_1',
      seasonXp: 0,
      currentTier: 1,
      claimedSeasonTiers: [],
      unlockedCosmeticIds: ['face_classic'],
      unlockedAchievementCodes: [],
      claimedAchievementCodes: [],
      ...overrides?.progression,
    },
    economyMarkers: {
      lastFreeRefillAt: null,
      lastDailyBonusAt: null,
      dailyBonusStreak: 0,
      lastWheelSpinAt: null,
      ...overrides?.economyMarkers,
    },
  };
}

function makePayload(
  overrides?: Parameters<typeof makeUnsignedPayload>[0],
): CloudSavePayload {
  return signCloudPayload(makeUnsignedPayload(overrides));
}

describe('cloudSync checksum', () => {
  it('computes deterministic SHA-256 checksums independent of object key order', () => {
    const a = makeUnsignedPayload({
      profile: { chipBalance: 2500, handsPlayed: 42 },
    });
    const b: CloudSavePayloadUnsigned = {
      economyMarkers: { ...a.economyMarkers },
      progression: { ...a.progression },
      profile: {
        membershipExpiresAt: a.profile.membershipExpiresAt,
        membershipActive: a.profile.membershipActive,
        bestWinStreak: a.profile.bestWinStreak,
        currentWinStreak: a.profile.currentWinStreak,
        tournamentsWon: a.profile.tournamentsWon,
        bestHandCards: a.profile.bestHandCards,
        bestHandCategory: a.profile.bestHandCategory,
        biggestPot: a.profile.biggestPot,
        handsWon: a.profile.handsWon,
        handsPlayed: a.profile.handsPlayed,
        level: a.profile.level,
        xp: a.profile.xp,
        chipBalance: a.profile.chipBalance,
      },
      updatedAt: a.updatedAt,
      syncCounter: a.syncCounter,
      sourceDeviceId: a.sourceDeviceId,
      cloudProvider: a.cloudProvider,
      username: a.username,
      playerId: a.playerId,
      schemaVersion: 1,
    };

    const hashA = computePayloadChecksum(a);
    const hashB = computePayloadChecksum(b);
    expect(hashA).toMatch(/^[0-9a-f]{64}$/);
    expect(hashA).toBe(hashB);
  });

  it('verifies valid signed payloads and rejects tampered or malformed checksums', () => {
    const signed = makePayload({ profile: { chipBalance: 3200 } });
    expect(verifyPayloadChecksum(signed)).toBe(true);

    const tampered: CloudSavePayload = {
      ...signed,
      profile: { ...signed.profile, chipBalance: 999999 },
    };
    expect(verifyPayloadChecksum(tampered)).toBe(false);

    expect(verifyPayloadChecksum({ ...signed, payloadChecksum: 'short' })).toBe(false);
    expect(verifyPayloadChecksum({ ...signed, payloadChecksum: 'z'.repeat(64) })).toBe(false);
  });
});

describe('resolveCloudConflict', () => {
  it('merges collections via sorted set union and monotonic stats via max', () => {
    const local = makePayload({
      sourceDeviceId: 'device-a',
      syncCounter: 5,
      updatedAt: 2000,
      profile: {
        chipBalance: 4000,
        xp: 1200,
        level: 4,
        handsPlayed: 80,
        handsWon: 35,
        biggestPot: 1800,
        bestHandCategory: 'Flush',
        bestHandCards: ['As', 'Ks', 'Ts', '7s', '2s'],
        tournamentsWon: 1,
        currentWinStreak: 2,
        bestWinStreak: 5,
      },
      progression: {
        seasonId: 'season_1',
        seasonXp: 400,
        currentTier: 3,
        claimedSeasonTiers: [1, 3],
        unlockedCosmeticIds: ['face_classic', 'back_emerald'],
        unlockedAchievementCodes: ['FIRST_WIN', 'BIG_POT'],
        claimedAchievementCodes: ['FIRST_WIN'],
      },
      economyMarkers: {
        lastFreeRefillAt: 100,
        lastDailyBonusAt: null,
        dailyBonusStreak: 3,
        lastWheelSpinAt: 500,
      },
    });

    const remote = makePayload({
      sourceDeviceId: 'device-a',
      syncCounter: 4,
      updatedAt: 1900,
      profile: {
        chipBalance: 3800,
        xp: 1500,
        level: 5,
        handsPlayed: 90,
        handsWon: 40,
        biggestPot: 1400,
        bestHandCategory: 'Full House',
        bestHandCards: ['Ah', 'Ad', 'Ac', 'Kh', 'Kd'],
        tournamentsWon: 2,
        currentWinStreak: 1,
        bestWinStreak: 4,
      },
      progression: {
        seasonId: 'season_1',
        seasonXp: 650,
        currentTier: 4,
        claimedSeasonTiers: [1, 2, 4],
        unlockedCosmeticIds: ['face_classic', 'theme_velvet', 'back_gold'],
        unlockedAchievementCodes: ['FIRST_WIN', 'ROYAL_DREAM'],
        claimedAchievementCodes: ['ROYAL_DREAM'],
      },
      economyMarkers: {
        lastFreeRefillAt: 250,
        lastDailyBonusAt: 300,
        dailyBonusStreak: 2,
        lastWheelSpinAt: null,
      },
    });

    const res = resolveCloudConflict(local, remote, { localDirty: true });

    expect(verifyPayloadChecksum(res.merged)).toBe(true);
    expect(res.winner).toBe('merged');
    expect(res.pendingBalanceConflict).toBeNull();
    expect(res.merged.progression.unlockedCosmeticIds).toEqual([
      'back_emerald',
      'back_gold',
      'face_classic',
      'theme_velvet',
    ]);
    expect(res.addedCosmeticIds).toEqual(['back_gold', 'theme_velvet']);
    expect(res.merged.progression.unlockedAchievementCodes).toEqual([
      'BIG_POT',
      'FIRST_WIN',
      'ROYAL_DREAM',
    ]);
    expect(res.addedAchievementCodes).toEqual(['ROYAL_DREAM']);
    expect(res.merged.progression.claimedAchievementCodes).toEqual(['FIRST_WIN', 'ROYAL_DREAM']);
    expect(res.merged.progression.claimedSeasonTiers).toEqual([1, 2, 3, 4]);

    expect(res.merged.profile.xp).toBe(1500);
    expect(res.merged.profile.level).toBe(5);
    expect(res.merged.progression.seasonXp).toBe(650);
    expect(res.merged.progression.currentTier).toBe(4);
    expect(res.merged.profile.biggestPot).toBe(1800);
    expect(res.merged.profile.bestWinStreak).toBe(5);
    expect(res.merged.profile.handsPlayed).toBe(90);
    expect(res.merged.profile.handsWon).toBe(40);
    expect(res.merged.profile.tournamentsWon).toBe(2);

    expect(res.merged.profile.bestHandCategory).toBe('Full House');
    expect(res.merged.profile.bestHandCards).toEqual(['Ah', 'Ad', 'Ac', 'Kh', 'Kd']);

    expect(res.merged.economyMarkers).toEqual({
      lastFreeRefillAt: 250,
      lastDailyBonusAt: 300,
      dailyBonusStreak: 3,
      lastWheelSpinAt: 500,
    });
  });

  it('ranks Royal Flush highest and High Card lowest', () => {
    const local = makePayload({
      profile: { bestHandCategory: 'Straight Flush', bestHandCards: ['9s', '8s', '7s', '6s', '5s'] },
    });
    const remote = makePayload({
      profile: { bestHandCategory: 'Royal Flush', bestHandCards: ['As', 'Ks', 'Qs', 'Js', 'Ts'] },
    });

    const res = resolveCloudConflict(local, remote);
    expect(res.merged.profile.bestHandCategory).toBe('Royal Flush');
    expect(res.merged.profile.bestHandCards).toEqual(['As', 'Ks', 'Qs', 'Js', 'Ts']);
  });

  it('adds disjoint hand counts across different devices only when baseSyncCounter is 0', () => {
    const local = makePayload({
      sourceDeviceId: 'device-a',
      syncCounter: 2,
      profile: { handsPlayed: 15, handsWon: 7, tournamentsWon: 1 },
    });
    const remote = makePayload({
      sourceDeviceId: 'device-b',
      syncCounter: 3,
      profile: { handsPlayed: 20, handsWon: 9, tournamentsWon: 2 },
    });

    const disjoint = resolveCloudConflict(local, remote, { baseSyncCounter: 0, localDirty: true });
    expect(disjoint.merged.profile.handsPlayed).toBe(35);
    expect(disjoint.merged.profile.handsWon).toBe(16);
    expect(disjoint.merged.profile.tournamentsWon).toBe(3);

    const sharedBase = resolveCloudConflict(local, remote, { baseSyncCounter: 1, localDirty: true });
    expect(sharedBase.merged.profile.handsPlayed).toBe(20);
    expect(sharedBase.merged.profile.handsWon).toBe(9);
    expect(sharedBase.merged.profile.tournamentsWon).toBe(2);
  });

  it('adopts remote balance silently on fresh install', () => {
    const local = makePayload({
      syncCounter: 0,
      profile: { chipBalance: 1000, handsPlayed: 0 },
    });
    const remote = makePayload({
      sourceDeviceId: 'old-phone',
      syncCounter: 12,
      username: 'veteran_ace',
      profile: { chipBalance: 25_000, handsPlayed: 140, handsWon: 62 },
    });

    const res = resolveCloudConflict(local, remote);
    expect(res.winner).toBe('remote');
    expect(res.merged.profile.chipBalance).toBe(25_000);
    expect(res.merged.username).toBe('veteran_ace');
    expect(res.pendingBalanceConflict).toBeNull();
    expect(res.cloudMergeAdjustment).toBe(0);
  });

  it('adopts remote balance silently on linear advance (localDirty = false)', () => {
    const local = makePayload({
      syncCounter: 5,
      profile: { chipBalance: 5000, handsPlayed: 50 },
    });
    const remote = makePayload({
      sourceDeviceId: 'tablet',
      syncCounter: 8,
      profile: { chipBalance: 9000, handsPlayed: 80 },
    });

    const res = resolveCloudConflict(local, remote, { localDirty: false });
    expect(res.winner).toBe('remote');
    expect(res.merged.profile.chipBalance).toBe(9000);
    expect(res.pendingBalanceConflict).toBeNull();
  });

  it('resolves parallel offline fork deterministically, applies exclusive reward adjustment, and flags large conflicts', () => {
    const local = makePayload({
      sourceDeviceId: 'device-a',
      syncCounter: 6,
      updatedAt: 1000,
      profile: { chipBalance: 3000, handsPlayed: 60 },
    });
    const remote = makePayload({
      sourceDeviceId: 'device-b',
      syncCounter: 6,
      updatedAt: 2000,
      profile: { chipBalance: 4200, handsPlayed: 65 },
    });

    const res = resolveCloudConflict(local, remote, {
      localDirty: true,
      exclusiveRewardAdjustment: 250,
      conflictThreshold: 500,
    });

    // Equal syncCounter -> newer updatedAt (remote) wins
    expect(res.cloudMergeAdjustment).toBe(250);
    expect(res.merged.profile.chipBalance).toBe(4450);
    expect(res.merged.syncCounter).toBe(7);
    expect(res.pendingBalanceConflict).toEqual({
      localBalance: 3000,
      remoteBalance: 4200,
      localUpdatedAt: 1000,
      remoteUpdatedAt: 2000,
      recommendedChoice: 'remote',
      delta: 1200,
    });
  });

  it('does not raise balance conflict prompt when difference is below threshold', () => {
    const local = makePayload({
      syncCounter: 4,
      profile: { chipBalance: 2000, handsPlayed: 10 },
    });
    const remote = makePayload({
      syncCounter: 5,
      profile: { chipBalance: 2499, handsPlayed: 12 },
    });

    const res = resolveCloudConflict(local, remote, { localDirty: true, conflictThreshold: 500 });
    expect(res.merged.profile.chipBalance).toBe(2499);
    expect(res.pendingBalanceConflict).toBeNull();
  });
});

describe('cloud adapters graceful fallbacks and mock bridges', () => {
  it('IosCloudAdapter falls back safely without a native bridge and works with a mock bridge', async () => {
    const unconfigured = new IosCloudAdapter();
    expect(unconfigured.provider).toBe('apple_icloud');
    expect(unconfigured.isAvailable()).toBe(false);
    expect((await unconfigured.signInSilently()).ok).toBe(false);
    expect(await unconfigured.pullSnapshot()).toBeNull();
    expect((await unconfigured.pushSnapshot(makePayload())).ok).toBe(false);

    let stored: string | null = null;
    const bridge: IosCloudNativeBridge = {
      isAvailable: () => true,
      authenticateGameCenter: async () => ({ authenticated: true, playerId: 'gc-123' }),
      readKeyValueSnapshot: async () => stored,
      writeKeyValueSnapshot: async (serialized) => {
        stored = serialized;
      },
    };

    const adapter = new IosCloudAdapter(bridge);
    expect(adapter.isAvailable()).toBe(true);
    expect(await adapter.signInSilently()).toEqual({ ok: true, playerId: 'gc-123' });

    const payload = makePayload({ playerId: 'gc-123', profile: { chipBalance: 5500 } });
    expect(await adapter.pushSnapshot(payload)).toEqual({ ok: true });
    expect(await adapter.pullSnapshot()).toEqual(payload);

    stored = '{bad-json';
    expect(await adapter.pullSnapshot()).toBeNull();
  });

  it('AndroidCloudAdapter falls back safely without a native bridge and works with a mock bridge', async () => {
    const unconfigured = new AndroidCloudAdapter();
    expect(unconfigured.provider).toBe('google_play_games');
    expect(unconfigured.isAvailable()).toBe(false);
    expect((await unconfigured.signInSilently()).ok).toBe(false);
    expect(await unconfigured.pullSnapshot()).toBeNull();
    expect((await unconfigured.pushSnapshot(makePayload())).ok).toBe(false);

    const saveSpy = vi.fn(
      async (_name: string, _serialized: string, _desc: string) => undefined,
    );
    let stored: string | null = null;
    const bridge: AndroidPlayGamesBridge = {
      isAvailable: () => true,
      signInSilently: async () => ({ authenticated: true, playerId: 'gpg-456' }),
      loadSnapshot: async (name) => (name === DEFAULT_ANDROID_SNAPSHOT_NAME ? stored : null),
      saveSnapshot: async (name, serialized, desc) => {
        saveSpy(name, serialized, desc);
        stored = serialized;
      },
    };

    const adapter = new AndroidCloudAdapter(bridge);
    expect(adapter.isAvailable()).toBe(true);
    expect(await adapter.signInSilently()).toEqual({ ok: true, playerId: 'gpg-456' });

    const payload = makePayload({
      cloudProvider: 'google_play_games',
      playerId: 'gpg-456',
      profile: { chipBalance: 7777 },
    });
    expect(await adapter.pushSnapshot(payload)).toEqual({ ok: true });
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(await adapter.pullSnapshot()).toEqual(payload);
  });
});

describe('CloudSyncManager', () => {
  it('selects platform default adapters and runs end-to-end link, initial push, conflict merge, tamper guard, and unlink', async () => {
    const manager = new CloudSyncManager();
    expect(manager.getStatus()).toBe('unlinked');
    expect(manager.getDefaultAdapterForPlatform('ios')).toBeInstanceOf(IosCloudAdapter);
    expect(manager.getDefaultAdapterForPlatform('android')).toBeInstanceOf(AndroidCloudAdapter);
    expect(manager.getDefaultAdapterForPlatform('web')).toBeNull();

    let remoteSnapshot: string | null = null;
    const bridge: IosCloudNativeBridge = {
      isAvailable: () => true,
      authenticateGameCenter: async () => ({ authenticated: true, playerId: 'gc-99' }),
      readKeyValueSnapshot: async () => remoteSnapshot,
      writeKeyValueSnapshot: async (s) => {
        remoteSnapshot = s;
      },
    };
    const adapter = new IosCloudAdapter(bridge);
    manager.setAdapter(adapter);

    const linkRes = await manager.linkAccount();
    expect(linkRes).toEqual({ ok: true, provider: 'apple_icloud', playerId: 'gc-99' });
    expect(manager.getStatus()).toBe('idle');

    // Initial push when remote is empty
    const localInitial = makePayload({
      syncCounter: 1,
      profile: { chipBalance: 1500, handsPlayed: 5 },
    });
    const firstSync = await manager.syncNow(localInitial);
    expect(firstSync.status).toBe('synced');
    expect(manager.getStatus()).toBe('synced');
    expect(remoteSnapshot).not.toBeNull();

    // Tampered remote snapshot must fail checksum verification
    const parsed = JSON.parse(remoteSnapshot!) as CloudSavePayload;
    remoteSnapshot = JSON.stringify({
      ...parsed,
      profile: { ...parsed.profile, chipBalance: 999_999 },
    });
    const tamperResult = await manager.syncNow(localInitial);
    expect(tamperResult.status).toBe('error');
    expect(manager.getStatus()).toBe('error');

    // Diverged remote snapshot with large balance delta triggers conflict prompt
    const remoteValid = makePayload({
      sourceDeviceId: 'device-b',
      syncCounter: 2,
      updatedAt: 5000,
      profile: { chipBalance: 6000, handsPlayed: 30 },
      progression: { unlockedCosmeticIds: ['face_classic', 'vip_gold'] },
    });
    remoteSnapshot = JSON.stringify(remoteValid);
    const conflictRun = await manager.syncNow(localInitial, { localDirty: true });
    expect(conflictRun.status).toBe('conflict');
    expect(manager.getStatus()).toBe('conflict');
    expect(conflictRun.resolution?.pendingBalanceConflict?.localBalance).toBe(1500);
    expect(conflictRun.resolution?.pendingBalanceConflict?.remoteBalance).toBe(6000);
    expect(conflictRun.mergedPayload?.progression.unlockedCosmeticIds).toContain('vip_gold');

    // User resolves balance conflict by choosing local
    const resolved = await manager.resolveBalanceConflict(
      'local',
      conflictRun.resolution!.pendingBalanceConflict!,
      conflictRun.mergedPayload!,
      9000,
    );
    expect(resolved.status).toBe('synced');
    expect(resolved.mergedPayload?.profile.chipBalance).toBe(1500);
    expect(verifyPayloadChecksum(resolved.mergedPayload!)).toBe(true);
    expect(manager.getStatus()).toBe('synced');

    manager.unlinkAccount();
    expect(manager.getAdapter()).toBeNull();
    expect(manager.getStatus()).toBe('unlinked');
  });
});

describe('MembershipService', () => {
  it('exposes compliant monthly/annual plans with zero chip bundles and expected perks', () => {
    expect(MEMBERSHIP_PLANS).toHaveLength(2);
    const monthly = MEMBERSHIP_PLANS.find((p) => p.id === 'monthly');
    const annual = MEMBERSHIP_PLANS.find((p) => p.id === 'annual');
    expect(monthly?.priceLabel).toBe('$2.99 / mo');
    expect(annual?.priceLabel).toBe('$24.99 / yr');
    expect(annual?.badge).toBe('Best Value');
    expect(MEMBERSHIP_PERKS.map((p) => p.title)).toEqual([
      'Ad-Free Rewards',
      '+25% Season XP',
      'VIP Cosmetics Collection',
    ]);
  });

  it('supports local fallback purchase, restore, and expiry for monthly and annual plans', async () => {
    const service = new MembershipService();
    const t0 = 1_700_000_000_000;
    const msPerDay = 24 * 60 * 60 * 1000;

    expect(await service.getActiveEntitlement(t0)).toEqual({
      active: false,
      planId: null,
      expiresAt: null,
    });

    const monthlyRes = await service.purchase('monthly', t0);
    expect(monthlyRes.ok).toBe(true);
    expect(monthlyRes.entitlement).toEqual({
      active: true,
      planId: 'monthly',
      expiresAt: t0 + 30 * msPerDay,
    });

    const restored = await service.restorePurchases(t0 + 10 * msPerDay);
    expect(restored.ok).toBe(true);
    expect(restored.entitlement.active).toBe(true);
    expect(restored.entitlement.planId).toBe('monthly');

    // After 30 days it expires automatically
    const expired = await service.getActiveEntitlement(t0 + 30 * msPerDay);
    expect(expired).toEqual({ active: false, planId: null, expiresAt: null });

    const annualRes = await service.purchase('annual', t0);
    expect(annualRes.ok).toBe(true);
    expect(annualRes.entitlement.expiresAt).toBe(t0 + 365 * msPerDay);
    expect(MembershipService.isEntitlementActive(annualRes.entitlement, t0 + 100 * msPerDay)).toBe(
      true,
    );
    expect(MembershipService.isEntitlementActive(annualRes.entitlement, t0 + 366 * msPerDay)).toBe(
      false,
    );
  });

  it('handles unavailable or failing billing providers gracefully', async () => {
    const failingProvider: MembershipBillingProvider = {
      isAvailable: () => true,
      getActiveEntitlement: async () => {
        throw new Error('store offline');
      },
      purchase: async () => {
        throw new Error('purchase cancelled');
      },
      restorePurchases: async () => {
        throw new Error('restore failed');
      },
    };
    const service = new MembershipService(failingProvider);
    expect(await service.getActiveEntitlement(1000)).toEqual({
      active: false,
      planId: null,
      expiresAt: null,
    });
    expect(await service.purchase('monthly', 1000)).toEqual({
      ok: false,
      entitlement: { active: false, planId: null, expiresAt: null },
      error: 'purchase cancelled',
    });
    expect(await service.restorePurchases(1000)).toEqual({
      ok: false,
      entitlement: { active: false, planId: null, expiresAt: null },
      error: 'restore failed',
    });

    service.setProvider({
      ...failingProvider,
      isAvailable: () => false,
    });
    expect((await service.purchase('annual', 1000)).ok).toBe(false);
    expect((await service.restorePurchases(1000)).ok).toBe(false);
  });
});
