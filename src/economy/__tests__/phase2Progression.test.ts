import { describe, expect, it } from 'vitest';
import {
  MMKV_KEYS,
  MemoryKeyValueStore,
  createStorageContainer,
} from '@storage/index';
import {
  ACHIEVEMENT_CATALOG,
  BACK_CATALOG,
  CHIP_CATALOG,
  DAILY_MISSION_POOL,
  FACE_CATALOG,
  HUB_MENU_ITEMS,
  PRESTIGE_BONUS_CHIPS,
  SEASON_REWARD_TRACK,
  THEME_CATALOG,
  WEEKLY_MISSION_POOL,
  WHEEL_COOLDOWN_MS,
  WHEEL_DAILY_BONUS_SPIN_LIMIT,
  WHEEL_SEGMENTS,
  computeAchievementDeltaForEvent,
  computeMissionDeltaForHand,
  computeMissionDeltaForTournament,
  drawDailyMissions,
  getClaimableSeasonTiers,
  getCurrentSeasonInfo,
  getDailyMissionExpiry,
  getIsoWeekKey,
  getSeasonProgressSummary,
  getSeasonTierReward,
  getWeeklyMissionExpiry,
  getWheelStatus,
  isCosmeticItemUnlocked,
  isThemeUnlocked,
  pickWheelSegment,
  shouldRolloverSeason,
} from '../index';

describe('seasonCatalog', () => {
  it('computes calendar-month Season metadata and countdown label', () => {
    const dec15 = Date.UTC(2026, 11, 15, 12, 0, 0);
    const info = getCurrentSeasonInfo(dec15);

    expect(info.seasonId).toBe('season_2026_12');
    expect(info.seasonNumber).toBe(12);
    expect(info.startsAt).toBe(Date.UTC(2026, 11, 1, 0, 0, 0));
    expect(info.endsAt).toBe(Date.UTC(2027, 0, 1, 0, 0, 0));
    expect(info.countdownLabel).toBe('16d 12h left');

    const jan1 = Date.UTC(2027, 0, 1, 0, 0, 0);
    const nextInfo = getCurrentSeasonInfo(jan1);
    expect(nextInfo.seasonId).toBe('season_2027_01');
    expect(nextInfo.seasonNumber).toBe(13);
  });

  it('defines canonical reward track milestones whose cosmetics exist in catalogs', () => {
    expect(SEASON_REWARD_TRACK.map((entry) => entry.tier)).toEqual([
      1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50,
    ]);
    expect(PRESTIGE_BONUS_CHIPS).toBe(15_000);

    const catalogIdsByCategory: Record<'theme' | 'face' | 'back' | 'chip', Set<string>> = {
      theme: new Set<string>(THEME_CATALOG.map((item) => item.id)),
      face: new Set<string>(FACE_CATALOG.map((item) => item.id)),
      back: new Set<string>(BACK_CATALOG.map((item) => item.id)),
      chip: new Set<string>(CHIP_CATALOG.map((item) => item.id)),
    };

    for (const milestone of SEASON_REWARD_TRACK) {
      for (const reward of milestone.cosmetics) {
        expect(catalogIdsByCategory[reward.category].has(reward.cosmeticId)).toBe(true);
      }
    }

    expect(getSeasonTierReward(1)?.chips).toBe(500);
    expect(getSeasonTierReward(2)).toBeNull();
    expect(getSeasonTierReward(20)?.cosmetics.map((c) => `${c.category}:${c.cosmeticId}`)).toEqual([
      'theme:horizon',
      'chip:ceramic_ring',
    ]);
    expect(getSeasonTierReward(50)?.chips).toBe(100_000);
    expect(getSeasonTierReward(51)).toMatchObject({
      tier: 51,
      chips: 15_000,
      isPrestige: true,
    });
  });

  it('computes claimable tiers, prestige tiers, rollover, and summary', () => {
    expect(getClaimableSeasonTiers(12, [1, 5])).toEqual([10]);
    expect(getClaimableSeasonTiers(52, [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 51])).toEqual([
      52,
    ]);

    const decInfo = getCurrentSeasonInfo(Date.UTC(2026, 11, 10, 0, 0, 0));
    expect(shouldRolloverSeason(decInfo, Date.UTC(2026, 11, 31, 23, 59, 59))).toBe(false);
    expect(shouldRolloverSeason(decInfo, Date.UTC(2027, 0, 1, 0, 0, 0))).toBe(true);

    const summary = getSeasonProgressSummary(2_600, [1, 5], Date.UTC(2026, 11, 10, 0, 0, 0));
    expect(summary.levelProgress.level).toBe(10);
    expect(summary.claimableTiers).toEqual([10]);
    expect(summary.nextMilestone?.tier).toBe(15);
  });
});

describe('missionsCatalog', () => {
  it('contains all 10 daily missions, 6 weekly missions, and 12 achievements', () => {
    expect(DAILY_MISSION_POOL).toHaveLength(10);
    expect(DAILY_MISSION_POOL.map((m) => m.templateCode)).toEqual([
      'warm_up_session',
      'flop_explorer',
      'first_blood',
      'showdown_winner',
      'pocket_rockets',
      'heads_up_duel',
      'full_ring_focus',
      'pot_builder',
      'quick_sit_and_go',
      'calculated_aggression',
    ]);

    expect(WEEKLY_MISSION_POOL).toHaveLength(6);
    expect(WEEKLY_MISSION_POOL.map((m) => m.templateCode)).toEqual([
      'weekly_grinder',
      'table_dominant',
      'tournament_contender',
      'monster_hand',
      'climbing_the_stakes',
      'all_in_survivor',
    ]);

    expect(ACHIEVEMENT_CATALOG).toHaveLength(12);
    expect(ACHIEVEMENT_CATALOG.map((a) => a.achievementCode)).toEqual([
      'first_hand_dealt',
      'kitchen_graduate',
      'neighborhood_regular',
      'downtown_hustler',
      'velvet_shark',
      'high_roller_club',
      'monte_carlo_legend',
      'sng_champion',
      'royal_blood',
      'four_of_a_kind',
      'seven_day_habit',
      'veteran_of_the_felt',
    ]);

    // Verify cosmetic unlocks map cleanly to existing catalog entries
    expect(BACK_CATALOG.some((b) => b.id === 'royal_crown')).toBe(true);
    expect(CHIP_CATALOG.some((c) => c.id === 'royal_crown')).toBe(true);
    expect(FACE_CATALOG.some((f) => f.id === 'monochrome')).toBe(true);
  });

  it('draws 3 deterministic daily missions and calculates UTC daily/weekly expiries', () => {
    const first = drawDailyMissions('2026-12-28');
    const second = drawDailyMissions('2026-12-28');
    const otherDay = drawDailyMissions('2026-12-29');

    expect(first).toHaveLength(3);
    expect(new Set(first.map((m) => m.templateCode)).size).toBe(3);
    expect(first.map((m) => m.templateCode)).toEqual(second.map((m) => m.templateCode));
    expect(otherDay.map((m) => m.templateCode)).not.toEqual(first.map((m) => m.templateCode));

    const midDay = Date.UTC(2026, 11, 28, 14, 30, 0); // Monday
    expect(getDailyMissionExpiry(midDay)).toBe(Date.UTC(2026, 11, 29, 0, 0, 0));
    expect(getIsoWeekKey(midDay)).toBe('2026-W53');
    expect(getWeeklyMissionExpiry(midDay)).toBe(Date.UTC(2027, 0, 4, 0, 0, 0));
  });

  it('evaluates hand, tournament, and achievement deltas accurately', () => {
    const handEvent = {
      type: 'hand_completed' as const,
      mode: 'cash' as const,
      roomId: 'downtown_cardroom' as const,
      tableSize: 6,
      sawFlop: true,
      wonHand: true,
      wentToShowdown: true,
      potWonAmount: 4_500,
      bigBlind: 200,
      bestHandCategory: 'Full House' as const,
      wasAllIn: true,
      survivedAllIn: true,
    };

    expect(computeMissionDeltaForHand('warm_up_session', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('flop_explorer', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('first_blood', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('showdown_winner', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('pocket_rockets', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('heads_up_duel', handEvent)).toBe(0);
    expect(computeMissionDeltaForHand('full_ring_focus', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('pot_builder', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('calculated_aggression', handEvent)).toBe(0);
    expect(computeMissionDeltaForHand('weekly_grinder', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('table_dominant', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('monster_hand', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('climbing_the_stakes', handEvent)).toBe(1);
    expect(computeMissionDeltaForHand('all_in_survivor', handEvent)).toBe(1);

    const nonShowdownWin = {
      ...handEvent,
      wentToShowdown: false,
      wonByAggression: true,
    };
    expect(computeMissionDeltaForHand('calculated_aggression', nonShowdownWin)).toBe(1);

    expect(
      computeMissionDeltaForTournament('quick_sit_and_go', {
        type: 'tournament_completed',
        roomId: 'kitchen_table',
        tableSize: 6,
        placement: 4,
      }),
    ).toBe(1);
    expect(
      computeMissionDeltaForTournament('tournament_contender', {
        type: 'tournament_completed',
        roomId: 'kitchen_table',
        tableSize: 6,
        placement: 2,
      }),
    ).toBe(1);
    expect(
      computeMissionDeltaForTournament('tournament_contender', {
        type: 'tournament_completed',
        roomId: 'kitchen_table',
        tableSize: 6,
        placement: 3,
      }),
    ).toBe(0);

    expect(
      computeAchievementDeltaForEvent('royal_blood', {
        type: 'hand_completed',
        roomId: 'velvet_lounge',
        wonHand: true,
        wentToShowdown: true,
        bestHandCategory: 'Royal Flush',
      }),
    ).toBe(1);
    expect(
      computeAchievementDeltaForEvent('four_of_a_kind', {
        type: 'hand_completed',
        roomId: 'velvet_lounge',
        wonHand: true,
        wentToShowdown: true,
        bestHandCategory: 'Four of a Kind',
      }),
    ).toBe(1);
    expect(
      computeAchievementDeltaForEvent('sng_champion', {
        type: 'tournament_completed',
        roomId: 'kitchen_table',
        placement: 1,
      }),
    ).toBe(1);
    expect(
      computeAchievementDeltaForEvent('seven_day_habit', {
        type: 'daily_bonus_claimed',
        streakDay: 7,
      }),
    ).toBe(7);
  });
});

describe('wheelRules', () => {
  it('enforces 24h free spin cooldown, daily bonus spin limit, and membership ad-free flag', () => {
    expect(WHEEL_COOLDOWN_MS).toBe(86_400_000);
    expect(WHEEL_DAILY_BONUS_SPIN_LIMIT).toBe(1);

    const t0 = Date.UTC(2026, 11, 28, 10, 0, 0);
    expect(getWheelStatus(null, 0, null, false, t0)).toEqual({
      canFreeSpin: true,
      freeSpinRemainingMs: 0,
      canBonusSpin: true,
      bonusSpinRequiresAd: true,
      dateKey: '2026-12-28',
      bonusSpinsUsed: 0,
      dailyBonusSpinLimit: 1,
    });

    const onCooldown = getWheelStatus(t0, 1, '2026-12-28', true, t0 + 3_600_000);
    expect(onCooldown.canFreeSpin).toBe(false);
    expect(onCooldown.freeSpinRemainingMs).toBe(WHEEL_COOLDOWN_MS - 3_600_000);
    expect(onCooldown.canBonusSpin).toBe(false);
    expect(onCooldown.bonusSpinRequiresAd).toBe(false);

    // Next UTC day resets bonus spin limit
    const nextDay = getWheelStatus(t0, 1, '2026-12-28', false, t0 + WHEEL_COOLDOWN_MS);
    expect(nextDay.canFreeSpin).toBe(true);
    expect(nextDay.canBonusSpin).toBe(true);
    expect(nextDay.bonusSpinsUsed).toBe(0);
  });

  it('picks weighted wheel segments deterministically across cumulative boundaries', () => {
    expect(pickWheelSegment(0, WHEEL_SEGMENTS).segment.id).toBe('wheel_300');
    expect(pickWheelSegment(0.2499, WHEEL_SEGMENTS).segment.id).toBe('wheel_300');
    expect(pickWheelSegment(0.25, WHEEL_SEGMENTS).segment.id).toBe('wheel_500');
    expect(pickWheelSegment(0.5, WHEEL_SEGMENTS).segment.id).toBe('wheel_750');
    expect(pickWheelSegment(0.68, WHEEL_SEGMENTS).segment.id).toBe('wheel_1000');
    expect(pickWheelSegment(0.82, WHEEL_SEGMENTS).segment.id).toBe('wheel_1500');
    expect(pickWheelSegment(0.91, WHEEL_SEGMENTS).segment.id).toBe('wheel_3000');
    expect(pickWheelSegment(0.96, WHEEL_SEGMENTS).segment.id).toBe('wheel_5000');
    expect(pickWheelSegment(0.99, WHEEL_SEGMENTS).segment.id).toBe('wheel_15000');
    expect(pickWheelSegment(1.5, WHEEL_SEGMENTS).segment.id).toBe('wheel_15000');
    expect(pickWheelSegment(-0.2, WHEEL_SEGMENTS).segment.id).toBe('wheel_300');
  });
});

describe('cosmeticsCatalog phase 2 activation', () => {
  it('activates all 8 hub items and all cosmetic items across catalogs', () => {
    expect(HUB_MENU_ITEMS).toHaveLength(8);
    expect(HUB_MENU_ITEMS.every((item) => item.mvpActive)).toBe(true);
    expect(THEME_CATALOG.every((item) => item.mvpActive)).toBe(true);
    expect(FACE_CATALOG.every((item) => item.mvpActive)).toBe(true);
    expect(BACK_CATALOG.every((item) => item.mvpActive)).toBe(true);
    expect(CHIP_CATALOG.every((item) => item.mvpActive)).toBe(true);
  });

  it('evaluates unified cosmetic unlock rules and keeps isThemeUnlocked backward-compatible', () => {
    const twilight = THEME_CATALOG.find((t) => t.id === 'twilight')!;
    const black = THEME_CATALOG.find((t) => t.id === 'black')!;
    const dotMatrix = BACK_CATALOG.find((b) => b.id === 'dot_matrix')!;
    const carbonFiber = BACK_CATALOG.find((b) => b.id === 'carbon_fiber')!;
    const monochrome = FACE_CATALOG.find((f) => f.id === 'monochrome')!;

    expect(isThemeUnlocked(black, 0)).toBe(false);
    expect(isThemeUnlocked(black, 1)).toBe(true);
    expect(isThemeUnlocked(twilight, 99)).toBe(false);
    expect(isThemeUnlocked(twilight, 0, true)).toBe(true);

    expect(isCosmeticItemUnlocked(dotMatrix, { level: 24 })).toBe(false);
    expect(isCosmeticItemUnlocked(dotMatrix, { level: 25 })).toBe(true);
    expect(isCosmeticItemUnlocked(carbonFiber, { level: 0, unlockedIds: ['carbon_fiber'] })).toBe(
      true,
    );
    expect(
      isCosmeticItemUnlocked(monochrome, { level: 0, unlockedIds: new Set(['monochrome']) }),
    ).toBe(true);
  });
});

describe('Phase 2 storage repositories & MMKV keys', () => {
  it('includes wheel and cloud sync MMKV keys', () => {
    const kv = new MemoryKeyValueStore();
    kv.setNumber(MMKV_KEYS.lastWheelSpinAt, 1000);
    kv.setNumber(MMKV_KEYS.wheelBonusSpinsUsed, 1);
    kv.setString(MMKV_KEYS.wheelBonusSpinDateKey, '2026-12-28');
    kv.setString(MMKV_KEYS.syncDeviceId, 'dev_123');
    kv.setNumber(MMKV_KEYS.lastSyncedAt, 2000);

    expect(kv.getNumber(MMKV_KEYS.lastWheelSpinAt)).toBe(1000);
    expect(kv.getString(MMKV_KEYS.wheelBonusSpinDateKey)).toBe('2026-12-28');
    expect(kv.getString(MMKV_KEYS.syncDeviceId)).toBe('dev_123');
  });

  it('updates membership and cloud sync metadata on profileRepo', () => {
    const storage = createStorageContainer({ forceMemory: true });
    storage.profileRepo.getOrCreateGuestProfile('bubbly_cosmos', 1_000, 100);

    const member = storage.profileRepo.updateMembership(true, 999_999, 200);
    expect(member.membershipActive).toBe(true);
    expect(member.membershipExpiresAt).toBe(999_999);

    const synced = storage.profileRepo.updateCloudSyncState(
      {
        cloudProvider: 'apple_icloud',
        cloudPlayerId: 'icloud_abc',
        incrementSyncCounter: true,
        lastSyncedAt: 500,
      },
      500,
    );
    expect(synced.cloudProvider).toBe('apple_icloud');
    expect(synced.cloudPlayerId).toBe('icloud_abc');
    expect(synced.syncCounter).toBe(1);
    expect(synced.lastSyncedAt).toBe(500);
  });

  it('tracks Season XP, tier claims, and rolls over across month boundary while keeping cosmetics', () => {
    const storage = createStorageContainer({ forceMemory: true });
    storage.profileRepo.unlockCosmetic(
      {
        cosmeticId: 'black',
        category: 'theme',
        displayNameEn: 'Black',
        unlockSource: 'season',
      },
      100,
    );

    const dec = Date.UTC(2026, 11, 15, 12, 0, 0);
    const s1 = storage.seasonRepo.getOrCreateCurrentSeason(dec);
    expect(s1.seasonId).toBe('season_2026_12');
    expect(s1.currentTier).toBe(1);

    const progressed = storage.seasonRepo.addSeasonXp(2_600, 10, dec + 100);
    expect(progressed.seasonXp).toBe(2_600);
    expect(progressed.currentTier).toBe(10);

    const claimed = storage.seasonRepo.claimTier('season_2026_12', 10, false, dec + 200);
    expect(claimed.claimedFreeTiers).toEqual([10]);
    const claimedMember = storage.seasonRepo.claimTier('season_2026_12', 10, true, dec + 300);
    expect(claimedMember.claimedMemberTiers).toEqual([10]);

    // Rollover into Jan 2027 resets season progress but preserves unlocked cosmetics
    const jan = Date.UTC(2027, 0, 2, 0, 0, 0);
    const s2 = storage.seasonRepo.getOrCreateCurrentSeason(jan);
    expect(s2.seasonId).toBe('season_2027_01');
    expect(s2.seasonXp).toBe(0);
    expect(s2.currentTier).toBe(1);
    expect(s2.claimedFreeTiers).toEqual([]);
    expect(s2.claimedMemberTiers).toEqual([]);
    expect(storage.profileRepo.listUnlockedCosmetics().some((c) => c.cosmeticId === 'black')).toBe(
      true,
    );
  });

  it('seeds, advances, expires, and claims daily/weekly missions', () => {
    const storage = createStorageContainer({ forceMemory: true });
    const now = Date.UTC(2026, 11, 28, 12, 0, 0);

    const active = storage.missionsRepo.ensureActiveMissions(now);
    expect(active.filter((m) => m.cadence === 'daily')).toHaveLength(3);
    expect(active.filter((m) => m.cadence === 'weekly')).toHaveLength(6);

    const target = active.find((m) => m.templateCode === 'weekly_grinder')!;
    const bumped = storage.missionsRepo.incrementProgress(target.missionId, 10, now + 100);
    expect(bumped.currentValue).toBe(10);
    expect(bumped.status).toBe('active');

    const completed = storage.missionsRepo.incrementProgress(target.missionId, 500, now + 200);
    expect(completed.currentValue).toBe(150);
    expect(completed.status).toBe('completed');
    expect(completed.completedAt).toBe(now + 200);

    const claimed = storage.missionsRepo.claimMission(target.missionId, now + 300);
    expect(claimed.status).toBe('claimed');
    expect(claimed.claimedAt).toBe(now + 300);
    expect(() => storage.missionsRepo.claimMission(target.missionId, now + 400)).toThrow(
      /already been claimed/,
    );

    // Apply hand event directly
    storage.missionsRepo.applyMissionEvent(
      {
        type: 'hand_completed',
        mode: 'cash',
        roomId: 'downtown_cardroom',
        tableSize: 6,
        sawFlop: true,
        wonHand: true,
        wentToShowdown: true,
        potWonAmount: 5_000,
        bigBlind: 200,
        bestHandCategory: 'Full House',
      },
      now + 500,
    );
    const updatedList = storage.missionsRepo.listActiveMissions(now + 500);
    expect(updatedList.find((m) => m.templateCode === 'table_dominant')?.currentValue).toBe(1);
    expect(updatedList.find((m) => m.templateCode === 'climbing_the_stakes')?.currentValue).toBe(1);

    // Advance past UTC midnight to verify daily expiry and rotation
    const nextDay = Date.UTC(2026, 11, 29, 0, 0, 1);
    const rotated = storage.missionsRepo.ensureActiveMissions(nextDay);
    expect(rotated.filter((m) => m.cadence === 'daily')).toHaveLength(3);
  });

  it('seeds, unlocks, tracks streak high-water mark, and claims achievements', () => {
    const storage = createStorageContainer({ forceMemory: true });
    const now = Date.UTC(2026, 11, 28, 12, 0, 0);

    const seeded = storage.achievementsRepo.ensureSeededAchievements(now);
    expect(seeded).toHaveLength(12);

    const updated = storage.achievementsRepo.applyAchievementEvent(
      {
        type: 'hand_completed',
        roomId: 'kitchen_table',
        wonHand: true,
        wentToShowdown: true,
        bestHandCategory: 'Royal Flush',
      },
      now + 100,
    );
    const codes = updated.map((a) => a.achievementCode);
    expect(codes).toContain('first_hand_dealt');
    expect(codes).toContain('kitchen_graduate');
    expect(codes).toContain('royal_blood');
    expect(codes).toContain('veteran_of_the_felt');

    expect(() => storage.achievementsRepo.claimAchievement('kitchen_graduate', now + 200)).toThrow(
      /not unlocked/,
    );
    const claimed = storage.achievementsRepo.claimAchievement('royal_blood', now + 200);
    expect(claimed.claimedAt).toBe(now + 200);
    expect(() => storage.achievementsRepo.claimAchievement('royal_blood', now + 300)).toThrow(
      /already been claimed/,
    );

    // Daily bonus streak advances seven_day_habit to exact streakDay
    storage.achievementsRepo.applyAchievementEvent(
      { type: 'daily_bonus_claimed', streakDay: 3 },
      now + 400,
    );
    storage.achievementsRepo.applyAchievementEvent(
      { type: 'daily_bonus_claimed', streakDay: 7 },
      now + 500,
    );
    const sevenDay = storage.achievementsRepo
      .listAchievements()
      .find((a) => a.achievementCode === 'seven_day_habit')!;
    expect(sevenDay.currentValue).toBe(7);
    expect(sevenDay.unlockedAt).toBe(now + 500);
  });
});
