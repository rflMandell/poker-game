import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet, PressableScale } from '@components/common';
import { getRoomById } from '@economy/rooms';
import { formatChips } from '@economy/walletRules';
import {
  getEffectiveReducedMotion,
  usePlayerStore,
  useSettingsStore,
  useTableStore,
  useUiStore,
} from '@stores/index';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

export interface RebuyTopUpModalProps {
  readonly testID?: string;
}

export function RebuyTopUpModal({ testID = 'rebuy-topup-modal' }: RebuyTopUpModalProps) {
  const { theme } = useTheme();

  const modal = useUiStore((s) => s.modal);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const closeModal = useUiStore((s) => s.closeModal);
  const openModal = useUiStore((s) => s.openModal);

  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const profile = usePlayerStore((s) => s.profile);
  const roomId = useTableStore((s) => s.roomId);
  const tableState = useTableStore((s) => s.tableState);
  const rebuyOrTopUpHero = useTableStore((s) => s.rebuyOrTopUpHero);
  const leaveTable = useTableStore((s) => s.leaveTable);

  const visible = modal === 'rebuy';
  const room = getRoomById(roomId);
  const bankroll = profile?.chipBalance ?? 0;
  const heroSeat = tableState?.seats.find((s) => s.seatIndex === 0);
  const heroStack = heroSeat?.stack ?? 0;

  const maxAdd = useMemo(
    () => Math.max(0, Math.min(room.maxBuyIn - heroStack, bankroll)),
    [bankroll, heroStack, room.maxBuyIn],
  );

  const minAdd = useMemo(() => {
    if (maxAdd <= 0) return 0;
    return heroStack === 0 ? Math.min(room.minBuyIn, maxAdd) : Math.min(room.bigBlind, maxAdd);
  }, [heroStack, maxAdd, room.bigBlind, room.minBuyIn]);

  const step = Math.max(room.bigBlind * 5, 10);
  const [amount, setAmount] = useState<number>(maxAdd);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setAmount(maxAdd);
  }, [maxAdd, visible]);

  const isRebuy = heroStack === 0;
  const canAdd = maxAdd > 0 && amount > 0 && amount <= maxAdd;
  const title = isRebuy ? 'Rebuy Chips' : 'Top Up Stack';

  const handleSetPreset = (preset: 'min' | 'mid' | 'max') => {
    if (maxAdd <= 0) return;
    if (preset === 'min') {
      setAmount(minAdd);
    } else if (preset === 'max') {
      setAmount(maxAdd);
    } else {
      setAmount(Math.max(minAdd, Math.min(maxAdd, Math.round((minAdd + maxAdd) / 2))));
    }
  };

  const handleAddChips = () => {
    setError(null);
    if (!canAdd) return;
    const ok = rebuyOrTopUpHero(amount);
    if (ok) {
      closeModal();
    } else {
      setError(useTableStore.getState().errorMessage ?? 'Unable to add chips.');
    }
  };

  const handleLeave = () => {
    leaveTable();
    closeModal();
  };

  return (
    <BottomSheet
      visible={visible}
      title={title}
      subtitle={`${room.nameEn} • Max stack ${formatChips(room.maxBuyIn)} (100 BB)`}
      onClose={closeModal}
      reducedMotion={reducedMotion}
      testID={testID}
    >
      <View style={styles.content}>
        <View
          style={[
            styles.summaryBox,
            {
              backgroundColor: theme.bgPrimary,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Current Stack</Text>
            <Text style={[styles.summaryValue, { color: theme.textPrimary }]}>
              {formatChips(heroStack)}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>
              Available Bankroll
            </Text>
            <Text style={[styles.summaryValue, { color: theme.textPrimary }]}>
              {formatChips(bankroll)}
            </Text>
          </View>
        </View>

        {maxAdd > 0 ? (
          <View
            style={[
              styles.controlsBox,
              {
                backgroundColor: theme.bgPrimary,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <View style={styles.stepperRow}>
              <PressableScale
                testID="rebuy-minus"
                accessibilityLabel="Decrease top-up amount"
                disabled={amount <= minAdd}
                onPress={() => setAmount((prev) => Math.max(minAdd, prev - step))}
                reducedMotion={reducedMotion}
                style={[
                  styles.stepBtn,
                  {
                    backgroundColor: theme.bgElevated,
                    borderColor: theme.borderSubtle,
                    opacity: amount <= minAdd ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={[styles.stepBtnText, { color: theme.textPrimary }]}>{'\u2212'}</Text>
              </PressableScale>

              <Text style={[styles.amountValue, { color: theme.textPrimary }]}>
                +{formatChips(amount)}
              </Text>

              <PressableScale
                testID="rebuy-plus"
                accessibilityLabel="Increase top-up amount"
                disabled={amount >= maxAdd}
                onPress={() => setAmount((prev) => Math.min(maxAdd, prev + step))}
                reducedMotion={reducedMotion}
                style={[
                  styles.stepBtn,
                  {
                    backgroundColor: theme.bgElevated,
                    borderColor: theme.borderSubtle,
                    opacity: amount >= maxAdd ? 0.5 : 1,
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
                  testID={`rebuy-preset-${preset}`}
                  onPress={() => handleSetPreset(preset)}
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
          <Text style={[styles.emptyNote, { color: theme.textSecondary }]}>
            {heroStack >= room.maxBuyIn
              ? 'You are already at the maximum table stack.'
              : 'You need more chips in your bankroll to top up.'}
          </Text>
        )}

        {error ? (
          <Text style={[styles.errorText, { color: theme.accentDanger }]}>{error}</Text>
        ) : null}

        <View style={styles.actions}>
          {bankroll === 0 && isRebuy ? (
            <PressableScale
              testID="rebuy-get-free-chips"
              onPress={() => openModal('outOfChips')}
              reducedMotion={reducedMotion}
              style={[styles.primaryBtn, { backgroundColor: theme.accentPrimary }]}
            >
              <Text style={[styles.primaryBtnText, { color: theme.bgPrimary }]}>
                Get Free Chips
              </Text>
            </PressableScale>
          ) : (
            <PressableScale
              testID="rebuy-confirm"
              disabled={!canAdd}
              onPress={handleAddChips}
              reducedMotion={reducedMotion}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: canAdd ? theme.accentPrimary : theme.bgElevated,
                  opacity: canAdd ? 1 : 0.6,
                },
              ]}
            >
              <Text
                style={[
                  styles.primaryBtnText,
                  { color: canAdd ? theme.bgPrimary : theme.textSecondary },
                ]}
              >
                Add Chips
              </Text>
            </PressableScale>
          )}

          <PressableScale
            testID="rebuy-leave-table"
            onPress={handleLeave}
            reducedMotion={reducedMotion}
            style={[
              styles.secondaryBtn,
              {
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.textSecondary }]}>
              Leave Table (Cash Out)
            </Text>
          </PressableScale>
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: SPACING.md,
  },
  summaryBox: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    ...TYPOGRAPHY.body,
  },
  summaryValue: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  controlsBox: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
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
  amountValue: {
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
  emptyNote: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    paddingVertical: SPACING.sm,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    textAlign: 'center',
  },
  actions: {
    gap: SPACING.sm + 2,
  },
  primaryBtn: {
    height: 50,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
  },
  secondaryBtn: {
    height: 44,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
  },
});
