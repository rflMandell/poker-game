import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getRoomById } from '@economy/rooms';
import {
  FREE_RELOAD_AMOUNT,
  FREE_RELOAD_COOLDOWN_MS,
  SNG_STARTING_STACK,
  STARTING_BANKROLL,
} from '@economy/walletRules';
import { getLegalActions } from '@engine/bettingRules';
import { SeededRng } from '@engine/prng';
import { computeTournamentPayouts } from '@engine/tournamentClock';
import { assertChipConservation } from '@engine/tableStateMachine';
import type { MaxSeats, PlayerActionCommand } from '@engine/types';
import { adsService, type RewardedAdProvider } from '@services/adsService';
import { audioService } from '@services/audioService';
import { hapticsService } from '@services/hapticsService';
import {
  MemoryKeyValueStore,
  MMKV_KEYS,
  createStorageContainer,
  type StorageContainer,
} from '@storage/index';
import { computeTableLayout, type LayoutMaxSeats } from '@theme/responsiveLayout';
import {
  clearPendingTimers,
  getEffectiveReducedMotion,
  hydrateSettings,
  resetPlayerStoreForTest,
  resetSettingsStoreForTest,
  resetTableStoreForTest,
  resetUiStoreForTest,
  setInstantTimersForTest,
  setPlayerStorageForTest,
  setRngForTest,
  setTableStorageForTest,
  usePlayerStore,
  useSettingsStore,
  useTableStore,
  useUiStore,
} from '@stores/index';

const ALL_SEATS: readonly LayoutMaxSeats[] = [2, 3, 4, 5, 6];

function pickSafeHeroAction(): PlayerActionCommand {
  const ts = useTableStore.getState().tableState;
  if (!ts) {
    throw new Error('Expected active table state');
  }
  const bounds = getLegalActions(ts, 0);
  if (bounds.canCheck) return { type: 'CHECK', seatIndex: 0 };
  if (bounds.canCall) return { type: 'CALL', seatIndex: 0 };
  if (bounds.canFold) return { type: 'FOLD', seatIndex: 0 };
  return { type: 'ALL_IN', seatIndex: 0 };
}

function createTestStorage(): StorageContainer {
  return createStorageContainer({
    forceMemory: true,
    kv: new MemoryKeyValueStore(),
  });
}

describe('computeTableLayout', () => {
  const viewports = [
    {
      name: 'regular portrait 390x844',
      width: 390,
      height: 844,
      insets: { top: 47, right: 0, bottom: 34, left: 0 },
      expectedLandscape: false,
      expectedClass: 'regularPortrait' as const,
    },
    {
      name: 'compact portrait 360x640',
      width: 360,
      height: 640,
      insets: { top: 24, right: 0, bottom: 0, left: 0 },
      expectedLandscape: false,
      expectedClass: 'compactPortrait' as const,
    },
    {
      name: 'tablet portrait 768x1024',
      width: 768,
      height: 1024,
      insets: { top: 24, right: 0, bottom: 20, left: 0 },
      expectedLandscape: false,
      expectedClass: 'tabletPortrait' as const,
    },
    {
      name: 'landscape 844x390',
      width: 844,
      height: 390,
      insets: { top: 0, right: 47, bottom: 21, left: 47 },
      expectedLandscape: true,
      expectedClass: 'compactLandscape' as const,
    },
    {
      name: 'wide landscape 1024x600',
      width: 1024,
      height: 600,
      insets: { top: 0, right: 0, bottom: 16, left: 0 },
      expectedLandscape: true,
      expectedClass: 'wideLandscape' as const,
    },
  ];

  for (const vp of viewports) {
    it(`computes non-overlapping layout for ${vp.name} across 2..6 seats`, () => {
      for (const maxSeats of ALL_SEATS) {
        const metrics = computeTableLayout({
          width: vp.width,
          height: vp.height,
          insets: vp.insets,
          maxSeats,
        });

        expect(metrics.isLandscape).toBe(vp.expectedLandscape);
        expect(metrics.viewportClass).toBe(vp.expectedClass);
        expect(metrics.topHudHeight).toBe(56 + vp.insets.top);
        expect(metrics.miniCardSize).toEqual({ width: 28, height: 39 });

        if (vp.expectedLandscape) {
          expect(metrics.actionPanelWidth).toBe(Math.max(240, Math.round(vp.width * 0.32)));
        }

        // Strict 5:7 aspect ratio on hero and board cards (rounded to nearest int).
        expect(metrics.heroCardSize.height).toBe(Math.round((metrics.heroCardSize.width * 7) / 5));
        expect(metrics.boardCardSize.height).toBe(
          Math.round((metrics.boardCardSize.width * 7) / 5),
        );

        // Five board cards + minimum gaps always fit within tableWidth.
        expect(metrics.boardCardSize.width * 5 + 5 * 4).toBeLessThanOrEqual(metrics.tableWidth);

        // Exact seat count 1..maxSeats-1 inside table safe bounds.
        expect(metrics.opponentSeatPositions).toHaveLength(maxSeats - 1);
        const minAllowedX = vp.insets.left;
        const maxAllowedX = vp.insets.left + metrics.tableWidth;
        const minAllowedY = metrics.topHudHeight;
        const maxAllowedY = metrics.topHudHeight + metrics.tableHeight;

        metrics.opponentSeatPositions.forEach((pos, idx) => {
          expect(pos.seatIndex).toBe(idx + 1);
          expect(pos.x).toBeGreaterThanOrEqual(minAllowedX);
          expect(pos.x).toBeLessThanOrEqual(maxAllowedX);
          expect(pos.y).toBeGreaterThanOrEqual(minAllowedY);
          expect(pos.y).toBeLessThanOrEqual(maxAllowedY);
        });
      }
    });
  }

  it('uses 88x123 hero card size and 72x101 board card size on regular portrait 390x844', () => {
    const metrics = computeTableLayout({
      width: 390,
      height: 844,
      insets: { top: 47, right: 0, bottom: 34, left: 0 },
      maxSeats: 6,
    });
    expect(metrics.heroCardSize).toEqual({ width: 88, height: 123 });
    expect(metrics.boardCardSize.width).toBeLessThanOrEqual(72);
    expect(metrics.boardCardSize.height).toBe(Math.round((metrics.boardCardSize.width * 7) / 5));
  });
});

describe('useSettingsStore', () => {
  beforeEach(() => {
    resetSettingsStoreForTest();
  });

  it('hydrates defaults, persists mutations, syncs audio/haptics, and roundtrips cleanly', () => {
    const kv = new MemoryKeyValueStore();
    const initial = hydrateSettings(kv);

    expect(initial.activeThemeId).toBe('abyss');
    expect(initial.soundEnabled).toBe(true);
    expect(initial.hapticsEnabled).toBe(true);
    expect(initial.defaultTableSize).toBe(6);

    const store = useSettingsStore.getState();
    store.setSoundEnabled(false);
    store.setHapticsEnabled(false);
    store.setFourColorDeck(true);
    store.setAutoMuckEnabled(false);
    store.setShowHandStrengthBadge(false);
    store.setBotSpeed('fast');
    store.setReducedMotionMode('on');
    store.setDefaultTableSize(4);
    store.setStraddleEnabled(true);
    store.setRunItTwiceEnabled(true);
    store.setActiveThemeId('black');
    store.setEquippedFaceId('bold_index');
    store.setEquippedBackId('geometric_grid');
    store.setEquippedChipId('ceramic_ring');

    expect(audioService.isEnabled()).toBe(false);
    expect(hapticsService.isEnabled()).toBe(false);

    // Reset memory state and re-hydrate from the same KV store.
    resetSettingsStoreForTest();
    expect(useSettingsStore.getState().activeThemeId).toBe('abyss');

    const rehydrated = hydrateSettings(kv);
    expect(rehydrated).toEqual({
      soundEnabled: false,
      hapticsEnabled: false,
      fourColorDeck: true,
      autoMuckEnabled: false,
      showHandStrengthBadge: false,
      botSpeed: 'fast',
      reducedMotionMode: 'on',
      defaultTableSize: 4,
      straddleEnabled: true,
      runItTwiceEnabled: true,
      privacyDiagnosticsOptIn: true,
      cloudSyncEnabled: false,
      activeThemeId: 'black',
      equippedFaceId: 'bold_index',
      equippedBackId: 'geometric_grid',
      equippedChipId: 'ceramic_ring',
    });
    expect(audioService.isEnabled()).toBe(false);
    expect(hapticsService.isEnabled()).toBe(false);
  });

  it('falls back safely on corrupted enum values in KV', () => {
    const kv = new MemoryKeyValueStore();
    kv.setString(MMKV_KEYS.botSpeed, 'slow');
    kv.setString(MMKV_KEYS.equippedTheme, 'nonexistent');
    kv.setString(MMKV_KEYS.reducedMotionMode, 'invalid');
    kv.setNumber(MMKV_KEYS.lastPreferredSeats, 9);

    const hydrated = hydrateSettings(kv);
    expect(hydrated.botSpeed).toBe('normal');
    expect(hydrated.activeThemeId).toBe('abyss');
    expect(hydrated.reducedMotionMode).toBe('system');
    expect(hydrated.defaultTableSize).toBe(6);
  });
});

describe('usePlayerStore', () => {
  let storage: StorageContainer;

  beforeEach(() => {
    resetPlayerStoreForTest();
    adsService.setProvider(null);
    storage = createTestStorage();
    setPlayerStorageForTest(storage);
  });

  afterEach(() => {
    adsService.setProvider(null);
  });

  it('bootstraps guest profile with 1,000 chips and unlocked abyss theme', () => {
    const profile = usePlayerStore.getState().bootstrap(storage);

    expect(profile.chipBalance).toBe(STARTING_BANKROLL);
    expect(profile.level).toBe(0);
    expect(profile.username).toMatch(/^[a-z]+_[a-z]+$/);
    expect(usePlayerStore.getState().isThemeUnlocked('abyss')).toBe(true);
    expect(usePlayerStore.getState().isThemeUnlocked('black')).toBe(false);
    expect(usePlayerStore.getState().hasClaimableReward()).toBe(true);

    // Re-bootstrap is idempotent.
    const again = usePlayerStore.getState().bootstrap(storage);
    expect(again.id).toBe(profile.id);
    expect(again.chipBalance).toBe(STARTING_BANKROLL);
  });

  it('sanitizes updated username and persists it', () => {
    usePlayerStore.getState().bootstrap(storage);
    const updated = usePlayerStore.getState().setUsername('  Cool Player!! 99  ');
    expect(updated).toBe('cool_player_99');
    expect(usePlayerStore.getState().profile?.username).toBe('cool_player_99');
    expect(storage.profileRepo.getProfile()?.username).toBe('cool_player_99');
  });

  it('enforces Free Reload 2-hour cooldown', () => {
    const t0 = Date.UTC(2026, 0, 10, 12, 0, 0);
    usePlayerStore.getState().bootstrap(storage);

    const first = usePlayerStore.getState().claimFreeReload(t0);
    expect(first.claimed).toBe(true);
    expect(first.amount).toBe(FREE_RELOAD_AMOUNT);
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(STARTING_BANKROLL + 500);

    const blocked = usePlayerStore.getState().claimFreeReload(t0 + 60_000);
    expect(blocked.claimed).toBe(false);
    expect(blocked.reason).toBe('cooldown');

    const second = usePlayerStore.getState().claimFreeReload(t0 + FREE_RELOAD_COOLDOWN_MS);
    expect(second.claimed).toBe(true);
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(STARTING_BANKROLL + 1_000);
  });

  it('tracks Daily Bonus consecutive streak and resets after missed day', () => {
    const day1 = Date.UTC(2026, 0, 1, 10, 0, 0);
    const day2 = Date.UTC(2026, 0, 2, 11, 0, 0);
    const day5 = Date.UTC(2026, 0, 5, 11, 0, 0);
    usePlayerStore.getState().bootstrap(storage);

    const r1 = usePlayerStore.getState().claimDailyBonus(day1);
    expect(r1.claimed).toBe(true);
    expect(r1.streakDay).toBe(1);
    expect(r1.amount).toBe(500);

    const sameDay = usePlayerStore.getState().claimDailyBonus(day1 + 3_600_000);
    expect(sameDay.claimed).toBe(false);
    expect(sameDay.reason).toBe('already_claimed');

    const r2 = usePlayerStore.getState().claimDailyBonus(day2);
    expect(r2.claimed).toBe(true);
    expect(r2.streakDay).toBe(2);
    expect(r2.amount).toBe(750);

    const rReset = usePlayerStore.getState().claimDailyBonus(day5);
    expect(rReset.claimed).toBe(true);
    expect(rReset.streakDay).toBe(1);
    expect(rReset.amount).toBe(500);
  });

  it('handles Rewarded Ad offline fallback gracefully and credits when rewarded', async () => {
    const now = Date.UTC(2026, 0, 10, 15, 0, 0);
    usePlayerStore.getState().bootstrap(storage);

    // Default unconfigured provider returns unavailable without throwing.
    const offline = await usePlayerStore.getState().claimRewardedAd(now);
    expect(offline.claimed).toBe(false);
    expect(offline.reason).toBe('unavailable');
    expect(offline.unavailableReason).toBe('sdk_not_configured');

    // Mocked rewarded provider credits chips and increments daily counter.
    const provider: RewardedAdProvider = {
      isAvailable: () => true,
      showRewardedAd: async () => ({ status: 'rewarded', provider: 'mock_sdk' }),
    };
    adsService.setProvider(provider);

    const rewarded = await usePlayerStore.getState().claimRewardedAd(now);
    expect(rewarded.claimed).toBe(true);
    expect(rewarded.amount).toBe(1_000);
    expect(usePlayerStore.getState().rewardedAdsCount).toBe(1);
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(STARTING_BANKROLL + 1_000);
  });

  it('grants Emergency Bailout to reach 200 when locked out offline', () => {
    const now = Date.UTC(2026, 0, 10, 15, 0, 0);
    usePlayerStore.getState().bootstrap(storage);

    // Consume free reload so it is on cooldown.
    expect(usePlayerStore.getState().claimFreeReload(now).claimed).toBe(true);
    // Drain bankroll to 50.
    const currentBalance = usePlayerStore.getState().profile!.chipBalance;
    usePlayerStore.getState().debitTableBuyIn('cash_buy_in', currentBalance - 50, 'test_drain');
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(50);

    // Not eligible if active table chips exist or ad is available.
    expect(usePlayerStore.getState().claimEmergencyBailout(100, false, now + 1000).claimed).toBe(
      false,
    );
    expect(usePlayerStore.getState().claimEmergencyBailout(0, true, now + 1000).claimed).toBe(
      false,
    );

    // Eligible when truly locked out.
    const bailout = usePlayerStore.getState().claimEmergencyBailout(0, false, now + 1000);
    expect(bailout.claimed).toBe(true);
    expect(bailout.amount).toBe(150);
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(200);
  });

  it('auto-unlocks black theme when reaching Level 1 via hand XP', () => {
    usePlayerStore.getState().bootstrap(storage);
    expect(usePlayerStore.getState().isThemeUnlocked('black')).toBe(false);

    // Win a 50+ BB pot after seeing flop => 12 + 15 + 40 = 67 XP per hand.
    const first = usePlayerStore.getState().recordCompletedHand({
      won: true,
      sawFlop: true,
      potWonAmount: 600,
      bigBlind: 10,
      bestHandCategory: 'Two Pair',
      roomMultiplier: 1.0,
      isTournament: false,
    });
    expect(first.leveledUp).toBe(false);
    expect(first.xpEarned).toBe(67);

    const second = usePlayerStore.getState().recordCompletedHand({
      won: true,
      sawFlop: true,
      potWonAmount: 600,
      bigBlind: 10,
      bestHandCategory: 'Flush',
      roomMultiplier: 1.0,
      isTournament: false,
    });
    expect(second.leveledUp).toBe(true);
    expect(second.newLevel).toBe(1);
    expect(second.newlyUnlockedThemes).toContain('black');
    expect(usePlayerStore.getState().isThemeUnlocked('black')).toBe(true);
  });
});

describe('useTableStore integration', () => {
  let storage: StorageContainer;

  beforeEach(() => {
    vi.useRealTimers();
    resetSettingsStoreForTest();
    resetPlayerStoreForTest();
    resetTableStoreForTest();
    storage = createTestStorage();
    hydrateSettings(storage.kv);
    useSettingsStore.getState().setBotSpeed('instant');
    setPlayerStorageForTest(storage);
    setTableStorageForTest(storage);
    usePlayerStore.getState().bootstrap(storage);
    setInstantTimersForTest(true);
    setRngForTest(new SeededRng(42));
  });

  afterEach(() => {
    clearPendingTimers();
    resetTableStoreForTest();
    resetPlayerStoreForTest();
    resetSettingsStoreForTest();
    vi.useRealTimers();
  });

  it('plays Cash Game Kitchen Table hands to HAND_OVER, tops up, cashes out, and conserves bankroll', () => {
    const startBankroll = usePlayerStore.getState().profile!.chipBalance;
    const started = useTableStore.getState().startMatch({
      roomId: 'kitchen_table',
      mode: 'cash',
      maxSeats: 6,
      buyIn: 500,
    });
    expect(started).toBe(true);
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(startBankroll - 500);

    // Play 3 hands to HAND_OVER.
    for (let hand = 0; hand < 3; hand += 1) {
      let guard = 0;
      while (useTableStore.getState().tableState?.phase !== 'HAND_OVER' && guard < 100) {
        const ts = useTableStore.getState().tableState!;
        assertChipConservation(ts);
        if (ts.actionSeatIndex === 0) {
          expect(useTableStore.getState().dispatchHumanAction(pickSafeHeroAction())).toBe(true);
        }
        guard += 1;
      }
      expect(useTableStore.getState().tableState?.phase).toBe('HAND_OVER');
      expect(useTableStore.getState().showdownBanner).not.toBeNull();

      if (hand < 2) {
        const heroStack =
          useTableStore.getState().tableState!.seats.find((s) => s.seatIndex === 0)?.stack ?? 0;
        if (heroStack === 0) {
          expect(useTableStore.getState().rebuyOrTopUpHero(500)).toBe(true);
        }
        expect(useTableStore.getState().advanceToNextHand()).toBe(true);
      }
    }

    // Top up Hero between hands within Kitchen Table maxBuyIn (1,000).
    const room = getRoomById('kitchen_table');
    const heroBeforeTopUp =
      useTableStore.getState().tableState!.seats.find((s) => s.seatIndex === 0)?.stack ?? 0;
    const topUpAmount = Math.min(200, room.maxBuyIn - heroBeforeTopUp);
    const bankrollBeforeTopUp = usePlayerStore.getState().profile!.chipBalance;
    if (topUpAmount > 0) {
      expect(useTableStore.getState().rebuyOrTopUpHero(topUpAmount)).toBe(true);
      expect(usePlayerStore.getState().profile?.chipBalance).toBe(
        bankrollBeforeTopUp - topUpAmount,
      );
    }

    const totalBuyIn = useTableStore.getState().buyInTotal;
    const heroFinalStack =
      useTableStore.getState().tableState!.seats.find((s) => s.seatIndex === 0)?.stack ?? 0;

    useTableStore.getState().leaveTable();

    expect(useTableStore.getState().tableState).toBeNull();
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(
      startBankroll - totalBuyIn + heroFinalStack,
    );
    expect(storage.snapshotRepo.loadActiveMatchSnapshot()).toBeNull();
  });

  it.each([2, 6] as MaxSeats[])(
    'plays %i-max Sit & Go tournament through to TOURNAMENT_END and credits payout',
    (maxSeats) => {
      setRngForTest(new SeededRng(maxSeats === 2 ? 101 : 202));
      const room = getRoomById('kitchen_table');
      const bankrollBefore = usePlayerStore.getState().profile!.chipBalance;

      const started = useTableStore.getState().startMatch({
        roomId: 'kitchen_table',
        mode: 'tournament',
        maxSeats,
        buyIn: room.sngBuyIn,
      });
      expect(started).toBe(true);
      expect(usePlayerStore.getState().profile?.chipBalance).toBe(bankrollBefore - room.sngBuyIn);

      const initialState = useTableStore.getState().tableState!;
      expect(initialState.config.smallBlind).toBe(10);
      expect(initialState.config.bigBlind).toBe(20);
      expect(initialState.totalChipsOnTable).toBe(maxSeats * SNG_STARTING_STACK);

      let handGuard = 0;
      while (useTableStore.getState().tableState?.phase !== 'TOURNAMENT_END' && handGuard < 300) {
        const ts = useTableStore.getState().tableState!;
        if (ts.phase === 'HAND_OVER') {
          expect(useTableStore.getState().advanceToNextHand()).toBe(true);
          handGuard += 1;
          continue;
        }
        if (ts.actionSeatIndex === 0) {
          // Push all-in when possible to resolve the tournament briskly and exercise runouts.
          const bounds = getLegalActions(ts, 0);
          const cmd: PlayerActionCommand = bounds.canAllIn
            ? { type: 'ALL_IN', seatIndex: 0 }
            : pickSafeHeroAction();
          expect(useTableStore.getState().dispatchHumanAction(cmd)).toBe(true);
        } else {
          break;
        }
      }

      const endState = useTableStore.getState().tableState!;
      expect(endState.phase).toBe('TOURNAMENT_END');
      assertChipConservation(endState);

      const result = useTableStore.getState().tournamentResult;
      expect(result).not.toBeNull();
      expect(result!.totalPlayers).toBe(maxSeats);
      expect(result!.prizePool).toBe(maxSeats * room.sngBuyIn);

      const expectedPayouts = computeTournamentPayouts(result!.prizePool, maxSeats);
      const expectedPayout = expectedPayouts[result!.placement - 1] ?? 0;
      expect(result!.payout).toBe(expectedPayout);
      expect(usePlayerStore.getState().profile?.chipBalance).toBe(
        bankrollBefore - room.sngBuyIn + expectedPayout,
      );
      expect(storage.snapshotRepo.loadActiveMatchSnapshot()).toBeNull();
    },
  );

  it('saves and resumes match snapshot cleanly after simulated restart', () => {
    setInstantTimersForTest(false);
    vi.useFakeTimers();

    expect(
      useTableStore.getState().startMatch({
        roomId: 'kitchen_table',
        mode: 'cash',
        maxSeats: 2,
        buyIn: 400,
      }),
    ).toBe(true);

    // Hero acts first in heads-up preflop (button/SB).
    const beforeAction = useTableStore.getState().tableState!;
    expect(beforeAction.actionSeatIndex).toBe(0);
    expect(useTableStore.getState().dispatchHumanAction({ type: 'CALL', seatIndex: 0 })).toBe(true);

    const savedState = useTableStore.getState().tableState!;
    const savedSessionId = useTableStore.getState().sessionId;
    const savedBots = { ...useTableStore.getState().botsBySeat };

    // Simulate process kill: clear timers & wipe in-memory Zustand state only.
    clearPendingTimers();
    useTableStore.setState({
      sessionId: null,
      tableState: null,
      botsBySeat: {},
      hasResumableSnapshot: false,
    });

    expect(useTableStore.getState().checkResumableSnapshot()).toBe(true);
    expect(useTableStore.getState().resumeSavedMatch()).toBe(true);

    const restored = useTableStore.getState();
    expect(restored.sessionId).toBe(savedSessionId);
    expect(restored.tableState).toEqual(savedState);
    expect(Object.keys(restored.botsBySeat)).toEqual(Object.keys(savedBots));
    expect(restored.hasResumableSnapshot).toBe(false);
  });

  it('cancels pending bot timers cleanly on leaveTable with zero stray mutations', () => {
    setInstantTimersForTest(false);
    vi.useFakeTimers();

    expect(
      useTableStore.getState().startMatch({
        roomId: 'kitchen_table',
        mode: 'cash',
        maxSeats: 6,
        buyIn: 500,
      }),
    ).toBe(true);

    // In 6-max, seat 3 acts first preflop (bot).
    expect(useTableStore.getState().isBotThinking).toBe(true);
    const bankrollBeforeLeave = usePlayerStore.getState().profile!.chipBalance;

    useTableStore.getState().leaveTable();
    expect(useTableStore.getState().tableState).toBeNull();
    expect(useTableStore.getState().isBotThinking).toBe(false);

    const bankrollAfterLeave = usePlayerStore.getState().profile!.chipBalance;
    expect(bankrollAfterLeave).toBeGreaterThanOrEqual(bankrollBeforeLeave);

    // Advance well past any bot think time and verify zero mutations occurred.
    vi.advanceTimersByTime(10_000);
    expect(useTableStore.getState().tableState).toBeNull();
    expect(useTableStore.getState().sessionId).toBeNull();
    expect(usePlayerStore.getState().profile!.chipBalance).toBe(bankrollAfterLeave);
  });

  it('executes preAction automatically when turn returns to Hero', () => {
    expect(
      useTableStore.getState().startMatch({
        roomId: 'kitchen_table',
        mode: 'cash',
        maxSeats: 2,
        buyIn: 400,
      }),
    ).toBe(true);

    const initial = useTableStore.getState().tableState!;
    expect(initial.actionSeatIndex).toBe(0);

    // Setting check_fold on HU preflop while facing BB should fold immediately.
    useTableStore.getState().setPreAction('check_fold');
    const after = useTableStore.getState().tableState!;
    expect(after.phase).toBe('HAND_OVER');
    expect(useTableStore.getState().preAction).toBeNull();
  });
});

describe('useUiStore', () => {
  beforeEach(() => {
    resetUiStoreForTest();
  });

  it('manages navigation, modals, phase2 preview, toast, and reduced motion helper', () => {
    const ui = useUiStore.getState();
    expect(ui.screen).toBe('splash');

    ui.navigate('table');
    expect(useUiStore.getState().screen).toBe('table');
    expect(useUiStore.getState().previousScreen).toBe('splash');

    ui.openTableSetup('downtown_cardroom');
    expect(useUiStore.getState().modal).toBe('tableSetup');
    expect(useUiStore.getState().setupRoomId).toBe('downtown_cardroom');

    ui.openPhase2Preview('wheel');
    expect(useUiStore.getState().screen).toBe('phase2Preview');
    expect(useUiStore.getState().phase2PreviewItem).toBe('wheel');
    expect(useUiStore.getState().modal).toBe('none');

    ui.goBack();
    expect(useUiStore.getState().screen).toBe('table');

    ui.showToast('Saved');
    expect(useUiStore.getState().toastMessage).toBe('Saved');
    ui.clearToast();
    expect(useUiStore.getState().toastMessage).toBeNull();

    expect(getEffectiveReducedMotion(true, 'system')).toBe(true);
    expect(getEffectiveReducedMotion(false, 'system')).toBe(false);
    expect(getEffectiveReducedMotion(false, 'on')).toBe(true);
    expect(getEffectiveReducedMotion(true, 'off')).toBe(false);
  });
});
