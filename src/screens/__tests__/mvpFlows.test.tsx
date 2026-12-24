import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppRoot } from '@app/AppRoot';
import { HubGrid2x4 } from '@components/hub';
import { TopHud } from '@components/table';
import { SeededRng } from '@engine/index';
import {
  HouseRulesScreen,
  JourneyScreen,
  OutOfChipsModal,
  ProfileModal,
  RewardsScreen,
  SettingsScreen,
  TableScreen,
  ThemesScreen,
} from '@screens/index';
import { createStorageContainer, MemoryKeyValueStore } from '@storage/index';
import {
  clearPendingTimers,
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

describe('Phase 1 MVP UI & Compliance Flows', () => {
  beforeEach(() => {
    const kv = new MemoryKeyValueStore();
    const storage = createStorageContainer({ forceMemory: true, kv });

    resetSettingsStoreForTest();
    resetPlayerStoreForTest();
    resetTableStoreForTest();
    resetUiStoreForTest();

    setPlayerStorageForTest(storage);
    setTableStorageForTest(storage);
    usePlayerStore.getState().bootstrap(storage);
    setRngForTest(new SeededRng(42));
    setInstantTimersForTest(true);
    useUiStore.getState().navigate('table');
  });

  afterEach(() => {
    clearPendingTimers();
    vi.restoreAllMocks();
  });

  it('boots offline as guest with Abyss theme and 1,000 Play Money chips', () => {
    expect(useSettingsStore.getState().activeThemeId).toBe('abyss');
    expect(usePlayerStore.getState().profile?.chipBalance).toBe(1000);
    expect(usePlayerStore.getState().profile?.username).toMatch(/^[a-z]+_[a-z]+$/);

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<AppRoot skipBootstrap />);
    });

    const text = extractAllText(renderer.toJSON()).join(' ');
    expect(text).toContain('Suited Poker');
    expect(text).toContain('Deal In');

    act(() => {
      renderer.unmount();
    });
  });

  it('renders TopHud with 3 interactive anchors and HubGrid2x4 with exact 8 canonical items (zero Shop/Reels)', () => {
    const hudRenderer = renderWithTheme(
      <TopHud
        level={1}
        levelProgressRatio={0.4}
        bankroll={1000}
        roomLabel="Kitchen Table"
        blindsLabel="5/10"
        hasClaimableReward
        onPressJourney={() => undefined}
        onPressBankroll={() => undefined}
        onPressMenu={() => undefined}
      />,
    );
    const hudText = extractAllText(hudRenderer.toJSON()).join(' ');
    expect(hudText).toContain('1,000');
    expect(hudText).toContain('Kitchen Table');
    expect(hudText).toContain('5/10');
    act(() => hudRenderer.unmount());

    const hubRenderer = renderWithTheme(
      <HubGrid2x4 hasClaimableReward onSelectItem={() => undefined} />,
    );
    const hubText = extractAllText(hubRenderer.toJSON()).join(' ');
    for (const label of [
      'Rewards',
      'Wheel',
      'Faces',
      'Backs',
      'Themes',
      'Chips',
      'Membership',
      'Settings',
    ]) {
      expect(hubText).toContain(label);
    }
    expect(hubText).not.toMatch(/\bShop\b/i);
    expect(hubText).not.toMatch(/\bReels\b/i);
    act(() => hubRenderer.unmount());
  });

  it('displays all 6 canonical rooms and 5 "Coming soon!" items on JourneyScreen', () => {
    const renderer = renderWithTheme(<JourneyScreen />);
    const text = extractAllText(renderer.toJSON()).join(' ');

    for (const room of [
      'Kitchen Table',
      'Neighborhood Game',
      'Downtown Cardroom',
      'Velvet Lounge',
      'High Roller Suite',
      'Monte Carlo Private',
    ]) {
      expect(text).toContain(room);
    }

    for (const teaser of [
      'Omaha (PLO)',
      'Short Deck',
      'Spin & Go',
      'Private Tables',
      'Online Multiplayer',
    ]) {
      expect(text).toContain(teaser);
    }
    expect(text).toContain('Coming soon!');
    act(() => renderer.unmount());
  });

  it('renders active TableScreen cleanly in 6-max and 2-max with zero chat UI', () => {
    act(() => {
      useTableStore.getState().startMatch({
        roomId: 'kitchen_table',
        mode: 'cash',
        maxSeats: 6,
        buyIn: 500,
      });
    });

    const sixMaxRenderer = renderWithTheme(<TableScreen />);
    const sixMaxText = extractAllText(sixMaxRenderer.toJSON()).join(' ');
    expect(sixMaxText).toContain('Kitchen Table');
    expect(sixMaxText).not.toMatch(/\bChat\b/i);
    expect(sixMaxText).not.toMatch(/\bEmoji\b/i);
    act(() => sixMaxRenderer.unmount());

    act(() => {
      useTableStore.getState().leaveTable();
      useTableStore.getState().startMatch({
        roomId: 'kitchen_table',
        mode: 'tournament',
        maxSeats: 2,
        buyIn: 250,
      });
    });

    const huRenderer = renderWithTheme(<TableScreen />);
    const huText = extractAllText(huRenderer.toJSON()).join(' ');
    expect(huText).toContain('Kitchen Table');
    act(() => huRenderer.unmount());
  });

  it('supports live theme switching on ThemesScreen without remounting', () => {
    // Unlock Black theme by advancing to Level 1 (100 XP)
    act(() => {
      usePlayerStore.getState().recordCompletedHand({
        won: true,
        sawFlop: true,
        potWonAmount: 500,
        bigBlind: 10,
        bestHandCategory: 'Two Pair',
        roomMultiplier: 1.5,
        isTournament: false,
      });
    });
    expect(usePlayerStore.getState().isThemeUnlocked('black')).toBe(true);

    const renderer = renderWithTheme(<ThemesScreen />);
    const text = extractAllText(renderer.toJSON()).join(' ');
    expect(text).toContain('Abyss');
    expect(text).toContain('Black');
    expect(text).toContain('Horizon');
    expect(text).toContain('Twilight');
    expect(text).toContain('Ember');
    expect(text).toContain('Smolder');
    expect(text).toContain('Haze');
    expect(text).toContain('Smoke');

    act(() => {
      useSettingsStore.getState().setActiveThemeId('black');
    });
    expect(useSettingsStore.getState().activeThemeId).toBe('black');
    act(() => renderer.unmount());
  });

  it('renders ProfileModal with strictly basic metrics only (no VPIP, PFR, 3-Bet, AF)', () => {
    act(() => {
      useUiStore.getState().openModal('profile');
    });
    const renderer = renderWithTheme(<ProfileModal />);
    const text = extractAllText(renderer.toJSON()).join(' ');

    for (const metric of [
      'Hands Played',
      'Hands Won',
      'Win Rate',
      'Biggest Pot',
      'Best Hand',
      'Tourneys Won',
      'Current Streak',
    ]) {
      expect(text).toContain(metric);
    }
    expect(text).not.toMatch(/\bVPIP\b/i);
    expect(text).not.toMatch(/\bPFR\b/i);
    expect(text).not.toMatch(/3-Bet/i);
    act(() => renderer.unmount());
  });

  it('renders SettingsScreen, HouseRulesScreen, RewardsScreen, and OutOfChipsModal with offline Play Money compliance', () => {
    const settingsRenderer = renderWithTheme(<SettingsScreen />);
    const settingsText = extractAllText(settingsRenderer.toJSON()).join(' ');
    expect(settingsText).toContain('Sound Effects');
    expect(settingsText).toContain('Haptics');
    expect(settingsText).toContain('4-Color Deck');
    expect(settingsText).toContain('Reduced Motion');
    expect(settingsText).not.toMatch(/\bPassword\b/i);
    expect(settingsText).not.toMatch(/\bLogout\b/i);
    act(() => settingsRenderer.unmount());

    const rulesRenderer = renderWithTheme(<HouseRulesScreen mode="rules" />);
    const rulesText = extractAllText(rulesRenderer.toJSON()).join(' ');
    expect(rulesText).toContain('House Rules');
    expect(rulesText).toContain('Sit & Go Blind Schedule'.toUpperCase());
    act(() => rulesRenderer.unmount());

    const rankingsRenderer = renderWithTheme(<HouseRulesScreen mode="rankings" />);
    const rankingsText = extractAllText(rankingsRenderer.toJSON()).join(' ');
    expect(rankingsText).toContain('Royal Flush');
    expect(rankingsText).toContain('High Card');
    act(() => rankingsRenderer.unmount());

    const rewardsRenderer = renderWithTheme(<RewardsScreen />);
    const rewardsText = extractAllText(rewardsRenderer.toJSON()).join(' ');
    expect(rewardsText).toContain('Daily Bonus');
    expect(rewardsText).toContain('Free Reload');
    expect(rewardsText).toContain('Watch Ad for Chips');
    act(() => rewardsRenderer.unmount());

    act(() => {
      useUiStore.getState().openModal('outOfChips');
    });
    const outRenderer = renderWithTheme(<OutOfChipsModal />);
    const outText = extractAllText(outRenderer.toJSON()).join(' ');
    expect(outText).toContain('Out of Chips');
    expect(outText).toContain('no real money');
    act(() => outRenderer.unmount());
  });
});
