import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet, PressableScale } from '@components/common';
import { getRoomById, getRoomEntryCost } from '@economy/rooms';
import { LOW_BALANCE_THRESHOLD, SNG_STARTING_STACK, formatChips } from '@economy/walletRules';
import type { GameMode, MaxSeats } from '@engine/types';
import {
  getEffectiveReducedMotion,
  usePlayerStore,
  useSettingsStore,
  useTableStore,
  useUiStore,
} from '@stores/index';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

const SEAT_OPTIONS: readonly MaxSeats[] = [2, 3, 4, 5, 6];

export interface TableSetupModalProps {
  readonly testID?: string;
}

export function TableSetupModal({ testID = 'table-setup-modal' }: TableSetupModalProps) {
  const { theme } = useTheme();

  const modal = useUiStore((s) => s.modal);
  const setupRoomId = useUiStore((s) => s.setupRoomId);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const closeModal = useUiStore((s) => s.closeModal);
  const openModal = useUiStore((s) => s.openModal);
  const navigate = useUiStore((s) => s.navigate);

  const profile = usePlayerStore((s) => s.profile);
  const defaultTableSize = useSettingsStore((s) => s.defaultTableSize);
  const setDefaultTableSize = useSettingsStore((s) => s.setDefaultTableSize);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const startMatch = useTableStore((s) => s.startMatch);
  const errorMessage = useTableStore((s) => s.errorMessage);
  const clearError = useTableStore((s) => s.clearError);

  const visible = modal === 'tableSetup';
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);
  const room = getRoomById(setupRoomId);
  const bankroll = profile?.chipBalance ?? 0;

  const [mode, setMode] = useState<GameMode>('cash');
  const [maxSeats, setMaxSeats] = useState<MaxSeats>(defaultTableSize);
  const [buyIn, setBuyIn] = useState<number>(room.minBuyIn);
  const [localError, setLocalError] = useState<string | null>(null);

  const maxAffordableBuyIn = useMemo(
    () => Math.min(room.maxBuyIn, bankroll),
    [bankroll, room.maxBuyIn],
  );

  const buyInStep = useMemo(() => Math.max(room.bigBlind * 5, 10), [room.bigBlind]);

  useEffect(() => {
    if (!visible) return;
    setLocalError(null);
    clearError();
    setMaxSeats(defaultTableSize);
    const affordable = Math.min(room.maxBuyIn, bankroll);
    const targetDefault = Math.min(Math.max(room.minBuyIn, room.bigBlind * 50), room.maxBuyIn);
    const initial =
      affordable >= room.minBuyIn ? Math.min(targetDefault, affordable) : room.minBuyIn;
    setBuyIn(initial);
  }, [
    bankroll,
    clearError,
    defaultTableSize,
    room.bigBlind,
    room.maxBuyIn,
    room.minBuyIn,
    visible,
  ]);

  const entryCost = useMemo(
    () => (mode === 'cash' ? buyIn : getRoomEntryCost(room, 'tournament')),
    [buyIn, mode, room],
  );

  const prizePool = maxSeats * room.sngBuyIn;
  const canAffordRoom = bankroll >= getRoomEntryCost(room, mode);
  const needsReloadForKitchen = setupRoomId === 'kitchen_table' && bankroll < LOW_BALANCE_THRESHOLD;

  const clampBuyIn = (next: number): number => {
    const cap = Math.max(room.minBuyIn, maxAffordableBuyIn);
    return Math.max(room.minBuyIn, Math.min(cap, Math.round(next)));
  };

  const handleSetQuickBuyIn = (preset: 'min' | 'mid' | 'max') => {
    const cap = Math.max(room.minBuyIn, maxAffordableBuyIn);
    if (preset === 'min') {
      setBuyIn(room.minBuyIn);
    } else if (preset === 'max') {
      setBuyIn(cap);
    } else {
      const mid = Math.round((room.minBuyIn + cap) / 2);
      setBuyIn(clampBuyIn(mid));
    }
  };

  const handleDealIn = () => {
    setLocalError(null);
    if (needsReloadForKitchen || !canAffordRoom) {
      openModal('outOfChips');
      return;
    }

    const finalBuyIn = mode === 'cash' ? clampBuyIn(buyIn) : room.sngBuyIn;
    setDefaultTableSize(maxSeats);
    const ok = startMatch({
      roomId: room.id,
      mode,
      maxSeats,
      buyIn: finalBuyIn,
    });

    if (ok) {
      closeModal();
      navigate('table');
    } else {
      setLocalError(useTableStore.getState().errorMessage ?? 'Unable to start match.');
    }
  };

  const activeError = localError ?? errorMessage;
  const buyInBB = room.bigBlind > 0 ? Math.round(buyIn / room.bigBlind) : 0;

  return (
    <BottomSheet
      visible={visible}
      title={room.nameEn}
      subtitle={`Blinds ${formatChips(room.smallBlind, true)}/${formatChips(room.bigBlind, true)} • ${room.aiDifficulty} AI`}
      onClose={closeModal}
      reducedMotion={reducedMotion}
      testID={testID}
    >
      <View style={styles.content}>
        {/* Format Selector */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: theme.textSecondary }]}>FORMAT</Text>
          <View
            style={[
              styles.segmented,
              {
                backgroundColor: theme.bgPrimary,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <PressableScale
              testID="setup-mode-cash"
              onPress={() => setMode('cash')}
              reducedMotion={reducedMotion}
              style={[styles.segmentBtn, mode === 'cash' && { backgroundColor: theme.bgElevated }]}
            >
              <Text
                style={[
                  styles.segmentText,
                  {
                    color: mode === 'cash' ? theme.textPrimary : theme.textSecondary,
                  },
                ]}
              >
                Cash Game
              </Text>
            </PressableScale>

            <PressableScale
              testID="setup-mode-tournament"
              onPress={() => setMode('tournament')}
              reducedMotion={reducedMotion}
              style={[
                styles.segmentBtn,
                mode === 'tournament' && { backgroundColor: theme.bgElevated },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  {
                    color: mode === 'tournament' ? theme.textPrimary : theme.textSecondary,
                  },
                ]}
              >
                Tournament
              </Text>
            </PressableScale>
          </View>
        </View>

        {/* Player Count Selector */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: theme.textSecondary }]}>PLAYERS ({maxSeats})</Text>
          <View style={styles.seatRow}>
            {SEAT_OPTIONS.map((count) => {
              const selected = maxSeats === count;
              return (
                <PressableScale
                  key={count}
                  testID={`setup-seats-${count}`}
                  onPress={() => setMaxSeats(count)}
                  reducedMotion={reducedMotion}
                  style={[
                    styles.seatPill,
                    {
                      backgroundColor: selected ? theme.accentPrimary : theme.bgPrimary,
                      borderColor: selected ? theme.accentPrimary : theme.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.seatPillText,
                      { color: selected ? theme.bgPrimary : theme.textPrimary },
                    ]}
                  >
                    {count}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        {/* Buy-In or Tournament Breakdown */}
        {mode === 'cash' ? (
          <View
            style={[
              styles.box,
              {
                backgroundColor: theme.bgPrimary,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <View style={styles.boxHeader}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>BUY-IN</Text>
              <Text style={[styles.bbHint, { color: theme.textSecondary }]}>{buyInBB} BB</Text>
            </View>

            <View style={styles.stepperRow}>
              <PressableScale
                testID="setup-buyin-minus"
                accessibilityLabel="Decrease buy-in"
                disabled={buyIn <= room.minBuyIn}
                onPress={() => setBuyIn(clampBuyIn(buyIn - buyInStep))}
                reducedMotion={reducedMotion}
                style={[
                  styles.stepBtn,
                  {
                    backgroundColor: theme.bgElevated,
                    borderColor: theme.borderSubtle,
                    opacity: buyIn <= room.minBuyIn ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={[styles.stepBtnText, { color: theme.textPrimary }]}>{'\u2212'}</Text>
              </PressableScale>

              <Text style={[styles.buyInValue, { color: theme.textPrimary }]}>
                {formatChips(buyIn)}
              </Text>

              <PressableScale
                testID="setup-buyin-plus"
                accessibilityLabel="Increase buy-in"
                disabled={buyIn >= Math.max(room.minBuyIn, maxAffordableBuyIn)}
                onPress={() => setBuyIn(clampBuyIn(buyIn + buyInStep))}
                reducedMotion={reducedMotion}
                style={[
                  styles.stepBtn,
                  {
                    backgroundColor: theme.bgElevated,
                    borderColor: theme.borderSubtle,
                    opacity: buyIn >= Math.max(room.minBuyIn, maxAffordableBuyIn) ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={[styles.stepBtnText, { color: theme.textPrimary }]}>+</Text>
              </PressableScale>
            </View>

            <View style={styles.quickPillRow}>
              {(['min', 'mid', 'max'] as const).map((preset) => (
                <PressableScale
                  key={preset}
                  testID={`setup-buyin-${preset}`}
                  onPress={() => handleSetQuickBuyIn(preset)}
                  reducedMotion={reducedMotion}
                  style={[
                    styles.quickPill,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <Text style={[styles.quickPillText, { color: theme.textPrimary }]}>
                    {preset === 'min' ? 'Min' : preset === 'mid' ? '50%' : 'Max'}
                  </Text>
                </PressableScale>
              ))}
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.box,
              {
                backgroundColor: theme.bgPrimary,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <View style={styles.breakdownRow}>
              <Text style={[styles.breakdownLabel, { color: theme.textSecondary }]}>
                Starting Stack
              </Text>
              <Text style={[styles.breakdownValue, { color: theme.textPrimary }]}>
                {formatChips(SNG_STARTING_STACK)}
              </Text>
            </View>
            <View style={styles.breakdownRow}>
              <Text style={[styles.breakdownLabel, { color: theme.textSecondary }]}>
                Entry Breakdown
              </Text>
              <Text style={[styles.breakdownValue, { color: theme.textPrimary }]}>
                Buy-in {formatChips(room.sngBuyIn)} + Fee {formatChips(room.sngFee)}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
            <View style={styles.breakdownRow}>
              <Text style={[styles.breakdownLabel, { color: theme.textSecondary }]}>
                Total Entry
              </Text>
              <Text style={[styles.breakdownValue, { color: theme.textPrimary }]}>
                {formatChips(entryCost)}
              </Text>
            </View>
            <View style={styles.breakdownRow}>
              <Text style={[styles.breakdownLabel, { color: theme.textSecondary }]}>
                Prize Pool
              </Text>
              <Text style={[styles.breakdownValue, { color: theme.accentSuccess }]}>
                {formatChips(prizePool)}
              </Text>
            </View>
          </View>
        )}

        {/* Bankroll Status */}
        <View style={styles.bankrollRow}>
          <Text style={[styles.bankrollLabel, { color: theme.textSecondary }]}>Your Bankroll</Text>
          <Text
            style={[
              styles.bankrollValue,
              {
                color: canAffordRoom ? theme.textPrimary : theme.accentDanger,
              },
            ]}
          >
            {formatChips(bankroll)}
          </Text>
        </View>

        {activeError ? (
          <Text style={[styles.errorText, { color: theme.accentDanger }]}>{activeError}</Text>
        ) : null}

        {needsReloadForKitchen || !canAffordRoom ? (
          <PressableScale
            testID="setup-get-free-chips"
            onPress={() => openModal('outOfChips')}
            reducedMotion={reducedMotion}
            style={[styles.primaryBtn, { backgroundColor: theme.accentPrimary }]}
          >
            <Text style={[styles.primaryBtnText, { color: theme.bgPrimary }]}>Get Free Chips</Text>
          </PressableScale>
        ) : (
          <PressableScale
            testID="setup-deal-in"
            onPress={handleDealIn}
            reducedMotion={reducedMotion}
            style={[styles.primaryBtn, { backgroundColor: theme.accentPrimary }]}
          >
            <Text style={[styles.primaryBtnText, { color: theme.bgPrimary }]}>Deal In</Text>
          </PressableScale>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: SPACING.lg,
  },
  section: {
    gap: SPACING.sm,
  },
  label: {
    ...TYPOGRAPHY.caption,
    letterSpacing: 1,
    fontWeight: '700',
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    padding: SPACING.xs,
    gap: SPACING.xs,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
  },
  seatRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  seatPill: {
    flex: 1,
    height: 44,
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatPillText: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  box: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  boxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bbHint: {
    ...TYPOGRAPHY.caption,
    fontVariant: ['tabular-nums'],
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    ...TYPOGRAPHY.h1,
    lineHeight: 26,
  },
  buyInValue: {
    ...TYPOGRAPHY.h1,
    fontVariant: ['tabular-nums'],
  },
  quickPillRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  quickPill: {
    flex: 1,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
  },
  quickPillText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  breakdownLabel: {
    ...TYPOGRAPHY.caption,
  },
  breakdownValue: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: 1,
  },
  bankrollRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bankrollLabel: {
    ...TYPOGRAPHY.body,
  },
  bankrollValue: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    textAlign: 'center',
  },
  primaryBtn: {
    height: 52,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
  },
});
