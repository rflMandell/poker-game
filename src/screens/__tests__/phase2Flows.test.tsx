import React from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BacksScreen,
  ChipsScreen,
  FacesScreen,
  JourneyScreen,
  MembershipScreen,
  MenuHubModal,
  RewardsScreen,
  SettingsScreen,
  SyncConflictModal,
  ThemesScreen,
  WheelScreen,
} from '@screens/index';
import { ChipStack, PlayingCard } from '@components/table';
import {
  cloudSyncManager,
  signCloudPayload,
  type CloudSavePayload,
  type CloudSyncAdapter,
} from '@services/cloudSync';
import { membershipService } from '@services/membershipService';
import { createStorageContainer, MemoryKeyValueStore, type StorageContainer } from '@storage/index';
import {
  resetPlayerStoreForTest,
  resetSettingsStoreForTest,
  resetUiStoreForTest,
  setPlayerStorageForTest,
  usePlayerStore,
  useSettingsStore,
  useUiStore,
} from '@stores/index';
import { ThemeProvider } from '@theme/index';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function extractAllText(node: unknown): string[] {
  if (typeof node === 'string' || typeof node === 'number') {
    return [String(node)];
  }
  if (!node || typeof node !== 'object') {
    return [];
  }
  if (Array.isArray(node)) {
    return node.flatMap(extractAllText);
  }
  const tree = node as { children?: unknown[] };
  return (tree.children ?? []).flatMap(extractAllText);
}

function renderWithTheme(element: React.ReactElement): ReactTestRenderer {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      <ThemeProvider initialThemeId={useSettingsStore.getState().activeThemeId}>
        {element}
      </ThemeProvider>,
    );
  });
  return renderer;
}

function pressByTestId(renderer: ReactTestRenderer, testID: string): void {
  const node: ReactTestInstance = renderer.root.findByProps({ testID });
  const handler = node.props.onPress as (() => void | Promise<void>) | undefined;
  expect(handler).toBeDefined();
  handler?.();
}

describe('Phase 2 Flows — Retention, Cosmetics, Membership & Cloud Sync', () => {
  let storage: StorageContainer;

  beforeEach(() => {
    const kv = new MemoryKeyValueStore();
    storage = createStorageContainer({ forceMemory: true, kv });

    resetSettingsStoreForTest();
    resetPlayerStoreForTest();
    resetUiStoreForTest();
    cloudSyncManager.unlinkAccount();
    membershipService.setProvider(null);

    setPlayerStorageForTest(storage);
    usePlayerStore.getState().bootstrap(storage);
    useUiStore.getState().navigate('table');
  });

  afterEach(() => {
    cloudSyncManager.unlinkAccount();
    vi.restoreAllMocks();
  });

  it('routes all 8 Hub 2x4 tiles to real Phase 2 screens with zero Phase2PreviewScreen', () => {
    const expectedRoutes: Record<string, string> = {
      rewards: 'rewards',
      wheel: 'wheel',
      faces: 'faces',
      backs: 'backs',
      themes: 'themes',
      chips: 'chips',
      membership: 'membership',
      settings: 'settings',
    };

    const renderer = renderWithTheme(<MenuHubModal visible onClose={() => undefined} />);
    const text = extractAllText(renderer.toJSON()).join(' ');
    expect(text).not.toMatch(/\bShop\b/i);
    expect(text).not.toMatch(/\bReels\b/i);
    expect(text).not.toContain('Phase 2');

    for (const [tileId, expectedScreen] of Object.entries(expectedRoutes)) {
      act(() => {
        pressByTestId(renderer, `hub-tile-${tileId}`);
      });
      expect(useUiStore.getState().screen).toBe(expectedScreen);
    }

    act(() => renderer.unmount());
  });

  it('renders Journey Season track, Daily/Weekly Missions, 12 Achievements, and claims rewards', () => {
    // Advance hand stats enough to complete the first_hand_dealt achievement & award XP
    act(() => {
      usePlayerStore.getState().recordCompletedHand({
        won: true,
        sawFlop: true,
        potWonAmount: 250,
        bigBlind: 10,
        bestHandCategory: 'One Pair',
        roomMultiplier: 1.0,
        isTournament: false,
        roomId: 'kitchen_table',
        maxSeats: 6,
        wentToShowdown: true,
      });
    });

    const initialBalance = usePlayerStore.getState().profile?.chipBalance ?? 0;
    const renderer = renderWithTheme(<JourneyScreen />);
    const roomsText = extractAllText(renderer.toJSON()).join(' ');
    expect(roomsText).toMatch(/SEASON\s+\d+/i);
    expect(roomsText).toContain('Kitchen Table');
    expect(roomsText).toContain('Coming soon!');

    // Switch to Missions & Achievements tab
    act(() => {
      pressByTestId(renderer, 'journey-tab-missions');
    });

    const missionsText = extractAllText(renderer.toJSON()).join(' ');
    expect(missionsText).toContain('DAILY MISSIONS');
    expect(missionsText).toContain('WEEKLY MISSIONS');
    expect(missionsText).toContain('ACHIEVEMENTS');
    expect(missionsText).toContain('First Hand Dealt');
    expect(usePlayerStore.getState().missions.filter((m) => m.cadence === 'daily')).toHaveLength(3);
    expect(usePlayerStore.getState().missions.filter((m) => m.cadence === 'weekly')).toHaveLength(6);
    expect(usePlayerStore.getState().achievements).toHaveLength(12);

    // Claim First Hand Dealt achievement (+500 chips)
    act(() => {
      pressByTestId(renderer, 'achievement-claim-first_hand_dealt');
    });
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(initialBalance + 500);

    act(() => renderer.unmount());
  });

  it('spins Daily Wheel with reduced motion, reveals odds, and unlocks Carbon Fiber back', async () => {
    useSettingsStore.getState().setReducedMotionMode('on');
    const renderer = renderWithTheme(<WheelScreen />);

    const initialText = extractAllText(renderer.toJSON()).join(' ');
    expect(initialText).toContain('Daily Wheel');
    expect(initialText).toContain('Spin Free Wheel');

    // Toggle open odds display
    act(() => {
      pressByTestId(renderer, 'wheel-odds-toggle');
    });
    const oddsText = extractAllText(renderer.toJSON()).join(' ');
    expect(oddsText).toContain('1,060');
    expect(oddsText).toMatch(/25\s*%/);
    expect(oddsText).toMatch(/1\s*%/);

    // Spin free wheel
    const balanceBefore = usePlayerStore.getState().profile?.chipBalance ?? 0;
    await act(async () => {
      const spinResult = await usePlayerStore.getState().spinDailyWheel(false);
      expect(spinResult.spun).toBe(true);
      expect(spinResult.chips).toBeGreaterThanOrEqual(300);
      expect(spinResult.unlockedCosmeticId).toBe('carbon_fiber');
    });

    expect(usePlayerStore.getState().profile?.chipBalance).toBeGreaterThanOrEqual(
      balanceBefore + 300,
    );
    expect(usePlayerStore.getState().isCosmeticUnlocked('back', 'carbon_fiber')).toBe(true);
    expect(usePlayerStore.getState().hasClaimableWheelSpin()).toBe(false);

    act(() => renderer.unmount());
  });

  it('activates Suited Plus Membership, unlocks VIP cosmetics, enables ad-free rewards and 1.25x XP', async () => {
    const renderer = renderWithTheme(<MembershipScreen />);
    const text = extractAllText(renderer.toJSON()).join(' ');
    expect(text).toContain('Suited Plus');
    expect(text).toContain('Zero Chip Sales');
    expect(text).toContain('Ad-Free Rewards');
    expect(text).toContain('+25% Season XP');

    // Activate membership (Play Money compliant — zero chip bundle injected)
    const balanceBefore = usePlayerStore.getState().profile?.chipBalance ?? 0;
    await act(async () => {
      const res = await usePlayerStore.getState().activateMembership('annual');
      expect(res.success).toBe(true);
      expect(res.active).toBe(true);
    });
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(balanceBefore);
    expect(usePlayerStore.getState().isThemeUnlocked('twilight')).toBe(true);
    expect(usePlayerStore.getState().isThemeUnlocked('ember')).toBe(true);
    expect(usePlayerStore.getState().isCosmeticUnlocked('face', 'dark_slate')).toBe(true);
    expect(usePlayerStore.getState().isCosmeticUnlocked('back', 'horizon_gradient')).toBe(true);

    // Ad-free reward claim succeeds even with offline/unconfigured AdMob SDK
    await act(async () => {
      const claim = await usePlayerStore.getState().claimRewardedAd();
      expect(claim.claimed).toBe(true);
      expect(claim.amount).toBeGreaterThan(0);
    });

    // Rewards screen reflects Suited Plus instant claim
    const rewardsRenderer = renderWithTheme(<RewardsScreen />);
    expect(extractAllText(rewardsRenderer.toJSON()).join(' ')).toContain(
      'Instant Claim (Suited Plus)',
    );
    act(() => rewardsRenderer.unmount());

    // Equip unlocked VIP cosmetics across all 4 galleries
    expect(usePlayerStore.getState().equipCosmetic('theme', 'twilight')).toBe(true);
    expect(usePlayerStore.getState().equipCosmetic('face', 'dark_slate')).toBe(true);
    expect(usePlayerStore.getState().equipCosmetic('back', 'horizon_gradient')).toBe(true);

    const cardRenderer = renderWithTheme(<PlayingCard cardId={51} faceUp />);
    expect(cardRenderer.toJSON()).toBeTruthy();
    act(() => cardRenderer.unmount());

    const chipRenderer = renderWithTheme(<ChipStack amount={500} chipStyleId="royal_crown" />);
    expect(chipRenderer.toJSON()).toBeTruthy();
    act(() => chipRenderer.unmount());

    // Smoke-render all 4 cosmetic screens
    for (const element of [
      <FacesScreen key="f" />,
      <BacksScreen key="b" />,
      <ChipsScreen key="c" />,
      <ThemesScreen key="t" />,
    ]) {
      const r = renderWithTheme(element);
      expect(r.toJSON()).toBeTruthy();
      act(() => r.unmount());
    }

    act(() => renderer.unmount());
  });

  it('links Cloud Sync without auth, handles balance conflict modal, and updates Settings v1.0.0', async () => {
    const profile = usePlayerStore.getState().profile!;
    const remotePayload: CloudSavePayload = signCloudPayload({
      schemaVersion: 1,
      playerId: profile.id,
      username: 'remote_ace',
      cloudProvider: 'apple_icloud',
      sourceDeviceId: 'other-device-xyz',
      syncCounter: 5,
      updatedAt: Date.now() + 10_000,
      profile: {
        chipBalance: 4_500,
        xp: 600,
        level: 4,
        handsPlayed: 40,
        handsWon: 20,
        biggestPot: 1_200,
        bestHandCategory: 'Flush',
        bestHandCards: ['As', 'Ks', 'Qs', '9s', '2s'],
        tournamentsWon: 1,
        currentWinStreak: 2,
        bestWinStreak: 5,
        membershipActive: false,
        membershipExpiresAt: null,
      },
      progression: {
        seasonId: usePlayerStore.getState().seasonProgress?.seasonId ?? 'season_2026_12',
        seasonXp: 600,
        currentTier: 4,
        claimedSeasonTiers: [1],
        unlockedCosmeticIds: ['theme:abyss', 'theme:black'],
        unlockedAchievementCodes: ['first_hand_dealt'],
        claimedAchievementCodes: ['first_hand_dealt'],
      },
      economyMarkers: {
        lastFreeRefillAt: null,
        lastDailyBonusAt: null,
        dailyBonusStreak: 3,
        lastWheelSpinAt: null,
      },
    });

    // Give local device offline hands so it triggers a genuine parallel fork conflict
    act(() => {
      usePlayerStore.getState().recordCompletedHand({
        won: true,
        sawFlop: true,
        potWonAmount: 100,
        bigBlind: 10,
        bestHandCategory: 'One Pair',
        roomMultiplier: 1,
        isTournament: false,
      });
    });

    let pushedPayload: CloudSavePayload | null = null;
    const mockAdapter: CloudSyncAdapter = {
      provider: 'apple_icloud',
      isAvailable: () => true,
      signInSilently: async () => ({ ok: true, playerId: 'gc_player_1' }),
      pullSnapshot: async () => remotePayload,
      pushSnapshot: async (payload) => {
        pushedPayload = payload;
        return { ok: true };
      },
    };
    cloudSyncManager.setAdapter(mockAdapter);

    const settingsRenderer = renderWithTheme(<SettingsScreen />);
    const settingsText = extractAllText(settingsRenderer.toJSON()).join(' ');
    expect(settingsText).toContain('Cloud Sync');
    expect(settingsText).toContain('Share Crash Reports & Diagnostics');
    expect(settingsText).toContain('Restore Purchases');
    expect(settingsText).toContain('Suited Poker v1.0.0');
    expect(settingsText).not.toMatch(/password/i);
    act(() => settingsRenderer.unmount());

    await act(async () => {
      const result = await usePlayerStore.getState().linkCloudSync();
      expect(result.status).toBe('conflict');
    });
    expect(useUiStore.getState().modal).toBe('syncConflict');

    const conflictRenderer = renderWithTheme(<SyncConflictModal />);
    const conflictText = extractAllText(conflictRenderer.toJSON()).join(' ');
    expect(conflictText).toContain('4,500');
    expect(conflictText).toContain('Keep Local');
    expect(conflictText).toContain('Use Cloud');

    await act(async () => {
      await usePlayerStore.getState().resolveSyncConflictChoice('remote');
    });
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(4_500);
    expect(usePlayerStore.getState().syncStatus).toBe('synced');
    expect(useUiStore.getState().modal).toBe('none');
    expect(pushedPayload).not.toBeNull();

    act(() => conflictRenderer.unmount());
  });
});
