import { describe, expect, it } from 'vitest';
import { THEME_LIST } from '@theme/themeTokens';
import {
  BACK_CATALOG,
  CHIP_CATALOG,
  COMING_SOON_FEATURES,
  DAILY_BONUS_SCHEDULE,
  DEFAULT_HOUSE_RULES,
  EMERGENCY_BAILOUT_FLOOR,
  FACE_CATALOG,
  FREE_RELOAD_AMOUNT,
  FREE_RELOAD_COOLDOWN_MS,
  HAND_RANKINGS_GUIDE,
  HOUSE_RULES_GUIDE_ITEMS,
  HUB_MENU_ITEMS,
  LOW_BALANCE_THRESHOLD,
  PLAY_MONEY_DISCLAIMER_EN,
  REWARDED_AD_BASE,
  REWARDED_AD_CAP,
  REWARDED_AD_DAILY_LIMIT,
  ROOM_LIST,
  ROOMS,
  SNG_STARTING_STACK,
  STARTING_BANKROLL,
  THEME_CATALOG,
  WHEEL_SEGMENTS,
  canEnterRoom,
  computeEmergencyBailout,
  computeHandXp,
  computeLevelProgress,
  computeRewardedAdReward,
  computeTournamentXp,
  formatChips,
  formatCooldown,
  getDailyBonusStatus,
  getFreeReloadStatus,
  getRewardedAdStatus,
  getRoomById,
  getRoomEntryCost,
  getUtcDateKey,
  getWheelExpectedValue,
  isRoomUnlocked,
  isThemeUnlocked,
} from '../index';

describe('rooms', () => {
  it('defines all 6 canonical rooms in ascending tier order', () => {
    expect(ROOM_LIST).toHaveLength(6);
    expect(ROOM_LIST.map((r) => r.id)).toEqual([
      'kitchen_table',
      'neighborhood_game',
      'downtown_cardroom',
      'velvet_lounge',
      'high_roller_suite',
      'monte_carlo_private',
    ]);
    expect(ROOM_LIST.map((r) => r.tier)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(ROOM_LIST.map((r) => r.aiDifficulty)).toEqual([
      'Rookie',
      'Casual',
      'Regular',
      'Shark',
      'Pro',
      'Master',
    ]);
    expect(ROOM_LIST.map((r) => r.xpMultiplier)).toEqual([1.0, 1.15, 1.3, 1.5, 1.75, 2.0]);
  });

  it('matches canonical blinds, buy-ins, and tournament fees', () => {
    expect(getRoomById('kitchen_table')).toMatchObject({
      nameEn: 'Kitchen Table',
      smallBlind: 5,
      bigBlind: 10,
      minBuyIn: 200,
      maxBuyIn: 1_000,
      sngBuyIn: 250,
      sngFee: 0,
      unlockLevel: 0,
      unlockBankroll: 0,
    });
    expect(getRoomById('downtown_cardroom')).toMatchObject({
      nameEn: 'Downtown Cardroom',
      smallBlind: 100,
      bigBlind: 200,
      minBuyIn: 5_000,
      maxBuyIn: 20_000,
      sngBuyIn: 5_000,
      sngFee: 250,
      unlockLevel: 8,
      unlockBankroll: 15_000,
    });
    expect(getRoomById('monte_carlo_private')).toMatchObject({
      nameEn: 'Monte Carlo Private',
      smallBlind: 25_000,
      bigBlind: 50_000,
      minBuyIn: 1_500_000,
      maxBuyIn: 5_000_000,
      sngBuyIn: 1_000_000,
      sngFee: 100_000,
      unlockLevel: 38,
      unlockBankroll: 3_000_000,
    });
  });

  it('uses hybrid OR logic for room unlocks', () => {
    expect(isRoomUnlocked(ROOMS.kitchen_table, 0, 0)).toBe(true);

    const neighborhood = ROOMS.neighborhood_game;
    expect(isRoomUnlocked(neighborhood, 2, 2_499)).toBe(false);
    expect(isRoomUnlocked(neighborhood, 3, 0)).toBe(true); // level only
    expect(isRoomUnlocked(neighborhood, 0, 2_500)).toBe(true); // bankroll only
    expect(isRoomUnlocked(neighborhood, 5, 10_000)).toBe(true); // both
  });

  it('computes entry costs and canEnterRoom correctly for cash and tournament modes', () => {
    const downtown = ROOMS.downtown_cardroom;
    expect(getRoomEntryCost(downtown, 'cash')).toBe(5_000);
    expect(getRoomEntryCost(downtown, 'tournament')).toBe(5_250);

    // Unlocked by level, but insufficient chips
    expect(canEnterRoom(downtown, 'cash', 8, 4_999)).toBe(false);
    expect(canEnterRoom(downtown, 'cash', 8, 5_000)).toBe(true);
    expect(canEnterRoom(downtown, 'tournament', 8, 5_249)).toBe(false);
    expect(canEnterRoom(downtown, 'tournament', 8, 5_250)).toBe(true);

    // Enough chips for cash min buy-in, but neither unlocked by level nor bankroll
    expect(canEnterRoom(downtown, 'cash', 2, 6_000)).toBe(false);
  });
});

describe('comingSoon', () => {
  it('lists all 5 roadmap teasers with exact Coming soon! badge', () => {
    expect(COMING_SOON_FEATURES).toHaveLength(5);
    expect(COMING_SOON_FEATURES.map((f) => f.titleEn)).toEqual([
      'Omaha (PLO)',
      'Short Deck',
      'Spin & Go',
      'Private Tables',
      'Online Multiplayer',
    ]);
    for (const feature of COMING_SOON_FEATURES) {
      expect(feature.badgeEn).toBe('Coming soon!');
    }
  });
});

describe('walletRules', () => {
  it('exports canonical Play Money constants', () => {
    expect(STARTING_BANKROLL).toBe(1_000);
    expect(LOW_BALANCE_THRESHOLD).toBe(200);
    expect(FREE_RELOAD_AMOUNT).toBe(500);
    expect(FREE_RELOAD_COOLDOWN_MS).toBe(7_200_000);
    expect(DAILY_BONUS_SCHEDULE).toEqual([500, 750, 1_000, 1_500, 2_000, 3_000, 5_000]);
    expect(REWARDED_AD_BASE).toBe(1_000);
    expect(REWARDED_AD_CAP).toBe(6_000);
    expect(REWARDED_AD_DAILY_LIMIT).toBe(5);
    expect(EMERGENCY_BAILOUT_FLOOR).toBe(200);
    expect(SNG_STARTING_STACK).toBe(1_500);
  });

  it('tracks Free Reload cooldown accurately', () => {
    const t0 = Date.UTC(2026, 11, 24, 12, 0, 0);

    expect(getFreeReloadStatus(null, t0)).toEqual({
      canClaim: true,
      amount: 500,
      remainingMs: 0,
      nextAvailableAt: null,
    });

    const midCooldown = getFreeReloadStatus(t0, t0 + 30 * 60 * 1000);
    expect(midCooldown.canClaim).toBe(false);
    expect(midCooldown.remainingMs).toBe(90 * 60 * 1000);
    expect(midCooldown.nextAvailableAt).toBe(t0 + FREE_RELOAD_COOLDOWN_MS);

    expect(getFreeReloadStatus(t0, t0 + FREE_RELOAD_COOLDOWN_MS)).toEqual({
      canClaim: true,
      amount: 500,
      remainingMs: 0,
      nextAvailableAt: null,
    });
  });

  it('handles Daily Bonus 7-day progression, same-day lock, and streak reset', () => {
    const day1 = Date.UTC(2026, 11, 1, 10, 0, 0);
    const day1Later = Date.UTC(2026, 11, 1, 23, 59, 59);
    const day2 = Date.UTC(2026, 11, 2, 0, 0, 1);
    const day4 = Date.UTC(2026, 11, 4, 8, 0, 0);

    expect(getUtcDateKey(day1)).toBe('2026-12-01');

    // First ever claim
    expect(getDailyBonusStatus(null, 0, day1)).toEqual({
      canClaim: true,
      nextStreakDay: 1,
      displayDay: 1,
      rewardAmount: 500,
      streakReset: false,
    });

    // Same UTC day
    expect(getDailyBonusStatus(day1, 1, day1Later)).toEqual({
      canClaim: false,
      nextStreakDay: 1,
      displayDay: 1,
      rewardAmount: 500,
      streakReset: false,
    });

    // Next UTC day across midnight boundary
    expect(getDailyBonusStatus(day1, 1, day2)).toEqual({
      canClaim: true,
      nextStreakDay: 2,
      displayDay: 2,
      rewardAmount: 750,
      streakReset: false,
    });

    // Day 7 and beyond stay capped at 5,000
    expect(getDailyBonusStatus(day1, 6, day2)).toEqual({
      canClaim: true,
      nextStreakDay: 7,
      displayDay: 7,
      rewardAmount: 5_000,
      streakReset: false,
    });
    expect(getDailyBonusStatus(day1, 10, day2)).toEqual({
      canClaim: true,
      nextStreakDay: 11,
      displayDay: 7,
      rewardAmount: 5_000,
      streakReset: false,
    });

    // Gap >= 2 UTC days resets streak to Day 1
    expect(getDailyBonusStatus(day1, 5, day4)).toEqual({
      canClaim: true,
      nextStreakDay: 1,
      displayDay: 1,
      rewardAmount: 500,
      streakReset: true,
    });
  });

  it('scales Rewarded Ad reward by level, enforces cap, and resets daily limit per UTC day', () => {
    expect(computeRewardedAdReward(0)).toBe(1_000);
    expect(computeRewardedAdReward(5)).toBe(1_500);
    expect(computeRewardedAdReward(50)).toBe(6_000);
    expect(computeRewardedAdReward(80)).toBe(6_000);
    expect(computeRewardedAdReward(-3)).toBe(1_000);

    const now = Date.UTC(2026, 11, 24, 15, 0, 0);
    expect(getRewardedAdStatus(3, '2026-12-24', 10, now)).toEqual({
      canClaim: true,
      rewardAmount: 2_000,
      claimsUsed: 3,
      claimsRemaining: 2,
      dailyLimit: 5,
      dateKey: '2026-12-24',
    });
    expect(getRewardedAdStatus(5, '2026-12-24', 10, now)).toMatchObject({
      canClaim: false,
      claimsUsed: 5,
      claimsRemaining: 0,
    });
    // New UTC date resets claims used
    expect(getRewardedAdStatus(5, '2026-12-23', 10, now)).toMatchObject({
      canClaim: true,
      claimsUsed: 0,
      claimsRemaining: 5,
      dateKey: '2026-12-24',
    });
  });

  it('guarantees offline zero-lockout Emergency Bailout under strict eligibility rules', () => {
    expect(computeEmergencyBailout(0, 0, false, false)).toEqual({
      eligible: true,
      topUpAmount: 200,
      targetBalance: 200,
    });
    expect(computeEmergencyBailout(125, 0, false, false)).toEqual({
      eligible: true,
      topUpAmount: 75,
      targetBalance: 200,
    });

    // Not eligible if already at/above floor, chips on table, reload ready, or ad available
    expect(computeEmergencyBailout(200, 0, false, false).eligible).toBe(false);
    expect(computeEmergencyBailout(50, 200, false, false).eligible).toBe(false);
    expect(computeEmergencyBailout(50, 0, true, false).eligible).toBe(false);
    expect(computeEmergencyBailout(50, 0, false, true).eligible).toBe(false);
  });

  it('computes hand and tournament XP with pot bonuses and multipliers', () => {
    expect(
      computeHandXp({
        sawFlop: false,
        wonHand: false,
        potWonAmount: 0,
        bigBlind: 10,
        roomMultiplier: 1.0,
        membershipActive: false,
      }),
    ).toBe(5);

    expect(
      computeHandXp({
        sawFlop: true,
        wonHand: true,
        potWonAmount: 200,
        bigBlind: 10,
        roomMultiplier: 1.0,
        membershipActive: false,
      }),
    ).toBe(47); // 12 + 15 + 20

    expect(
      computeHandXp({
        sawFlop: true,
        wonHand: true,
        potWonAmount: 500,
        bigBlind: 10,
        roomMultiplier: 2.0,
        membershipActive: true,
      }),
    ).toBe(168); // round((12 + 15 + 40) * 2.0 * 1.25) = 168

    expect(
      computeTournamentXp({ placement: 1, roomMultiplier: 1.0, membershipActive: false }),
    ).toBe(180);
    expect(
      computeTournamentXp({ placement: 2, roomMultiplier: 1.5, membershipActive: false }),
    ).toBe(150);
    expect(computeTournamentXp({ placement: 5, roomMultiplier: 1.0, membershipActive: true })).toBe(
      63,
    );
  });

  it('matches all Season level milestones and prestige scaling', () => {
    const milestones: Array<[number, number]> = [
      [0, 0],
      [100, 1],
      [900, 5],
      [2_600, 10],
      [5_100, 15],
      [8_400, 20],
      [12_600, 25],
      [17_800, 30],
      [24_000, 35],
      [31_200, 40],
      [39_500, 45],
      [49_000, 50],
      [51_500, 51],
      [54_000, 52],
    ];

    for (const [xp, expectedLevel] of milestones) {
      const progress = computeLevelProgress(xp);
      expect(progress.level).toBe(expectedLevel);
      expect(progress.xpIntoLevel).toBe(0);
      expect(progress.isPrestige).toBe(expectedLevel >= 50);
    }

    expect(computeLevelProgress(50)).toMatchObject({
      level: 0,
      xpIntoLevel: 50,
      xpForNextLevel: 100,
      progressRatio: 0.5,
    });
    expect(computeLevelProgress(50_250)).toMatchObject({
      level: 50,
      xpIntoLevel: 1_250,
      xpForNextLevel: 2_500,
      progressRatio: 0.5,
      isPrestige: true,
    });
  });

  it('formats chips and cooldown durations cleanly', () => {
    expect(formatChips(0)).toBe('0');
    expect(formatChips(24_500)).toBe('24,500');
    expect(formatChips(1_500_000)).toBe('1,500,000');
    expect(formatChips(-1_250)).toBe('-1,250');

    expect(formatChips(950, true)).toBe('950');
    expect(formatChips(25_000, true)).toBe('25K');
    expect(formatChips(1_500_000, true)).toBe('1.5M');
    expect(formatChips(2_000_000_000, true)).toBe('2B');

    expect(formatCooldown(0)).toBe('Ready');
    expect(formatCooldown(-500)).toBe('Ready');
    expect(formatCooldown(252_000)).toBe('04:12');
    expect(formatCooldown(6_120_000)).toBe('1h 42m');
    expect(formatCooldown(FREE_RELOAD_COOLDOWN_MS)).toBe('2h 00m');
  });
});

describe('cosmeticsCatalog', () => {
  it('defines the exact 8 Hub menu items with strictly zero Shop or Reels', () => {
    expect(HUB_MENU_ITEMS).toHaveLength(8);
    expect(HUB_MENU_ITEMS.map((item) => item.labelEn)).toEqual([
      'Rewards',
      'Wheel',
      'Faces',
      'Backs',
      'Themes',
      'Chips',
      'Membership',
      'Settings',
    ]);
    expect(HUB_MENU_ITEMS.filter((item) => item.mvpActive).map((item) => item.id)).toEqual([
      'rewards',
      'wheel',
      'faces',
      'backs',
      'themes',
      'chips',
      'membership',
      'settings',
    ]);

    const labelsLower = HUB_MENU_ITEMS.map((i) => i.labelEn.toLowerCase());
    expect(labelsLower).not.toContain('shop');
    expect(labelsLower).not.toContain('reels');
  });

  it('covers all 8 Phase 0 lowercase ThemeIds with correct unlock rules', () => {
    expect(THEME_CATALOG).toHaveLength(8);
    const phase0Ids = new Set(THEME_LIST.map((t) => t.id));
    expect(new Set(THEME_CATALOG.map((t) => t.id))).toEqual(phase0Ids);

    const byId = Object.fromEntries(THEME_CATALOG.map((t) => [t.id, t]));
    expect(isThemeUnlocked(byId.abyss!, 0)).toBe(true);
    expect(isThemeUnlocked(byId.black!, 0)).toBe(false);
    expect(isThemeUnlocked(byId.black!, 1)).toBe(true);
    expect(isThemeUnlocked(byId.horizon!, 20)).toBe(true);
    expect(isThemeUnlocked(byId.haze!, 30)).toBe(true);
    expect(isThemeUnlocked(byId.smolder!, 35)).toBe(true);
    expect(isThemeUnlocked(byId.smoke!, 50)).toBe(true);
    expect(isThemeUnlocked(byId.twilight!, 99)).toBe(false);
    expect(isThemeUnlocked(byId.ember!, 99)).toBe(false);
    expect(isThemeUnlocked(byId.twilight!, 0, true)).toBe(true);
    expect(isThemeUnlocked(byId.ember!, 0, true)).toBe(true);
    expect(THEME_CATALOG.filter((t) => t.mvpActive)).toHaveLength(8);
  });

  it('defines canonical face, back, and chip catalogs', () => {
    expect(FACE_CATALOG).toHaveLength(4);
    expect(BACK_CATALOG).toHaveLength(6);
    expect(CHIP_CATALOG).toHaveLength(4);
  });

  it('defines 8 transparent Daily Wheel segments summing to 100%', () => {
    expect(WHEEL_SEGMENTS).toHaveLength(8);
    const totalWeight = WHEEL_SEGMENTS.reduce((sum, s) => sum + s.weightPercent, 0);
    expect(totalWeight).toBe(100);
    expect(WHEEL_SEGMENTS.filter((s) => s.isJackpot)).toHaveLength(1);
    expect(WHEEL_SEGMENTS.find((s) => s.isJackpot)?.chips).toBe(15_000);
    // True mathematical EV of the 8 docs/06 segments:
    // 300*0.25 + 500*0.25 + 750*0.18 + 1000*0.14 + 1500*0.09 + 3000*0.05 + 5000*0.03 + 15000*0.01 = 1060
    expect(getWheelExpectedValue(WHEEL_SEGMENTS)).toBe(1_060);
  });
});

describe('houseRules', () => {
  it('provides compliant defaults, disclaimer, hand rankings, and rules guide', () => {
    expect(DEFAULT_HOUSE_RULES).toEqual({
      fourColorDeck: false,
      autoMuckEnabled: true,
      showHandStrengthBadge: true,
      straddleEnabled: false,
      runItTwiceEnabled: false,
    });
    expect(PLAY_MONEY_DISCLAIMER_EN).toContain('Play Money');
    expect(PLAY_MONEY_DISCLAIMER_EN).toContain('no real-money gambling');
    expect(PLAY_MONEY_DISCLAIMER_EN).toContain('no in-app chip sales');

    expect(HAND_RANKINGS_GUIDE).toHaveLength(10);
    expect(HAND_RANKINGS_GUIDE[0]?.label).toBe('Royal Flush');
    expect(HAND_RANKINGS_GUIDE[9]?.label).toBe('High Card');
    expect(HOUSE_RULES_GUIDE_ITEMS).toHaveLength(8);
  });
});
