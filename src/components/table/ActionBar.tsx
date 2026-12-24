import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { formatChips } from '../../economy/walletRules';
import type { LegalActionBounds, PlayerActionCommand } from '../../engine/types';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme';
import { PressableScale } from '../common/PressableScale';
import { BetSliderControl } from './BetSliderControl';

export type PreActionType = 'check_fold' | 'check' | 'call_any';

export interface ActionBarProps {
  readonly layout: 'portrait' | 'landscape';
  readonly isHeroTurn: boolean;
  readonly isHandOver: boolean;
  readonly bounds: LegalActionBounds | null;
  readonly potTotal: number;
  readonly bigBlind: number;
  readonly isPreflop: boolean;
  readonly preAction: PreActionType | null;
  readonly onAction: (cmd: PlayerActionCommand) => void;
  readonly onSelectPreAction: (pre: PreActionType | null) => void;
  readonly onNextHand: () => void;
  readonly heroSeatIndex?: number;
  readonly reducedMotion?: boolean;
  readonly testID?: string;
}

const PRE_ACTIONS: ReadonlyArray<{ type: PreActionType; label: string }> = [
  { type: 'check_fold', label: 'Check / Fold' },
  { type: 'check', label: 'Check' },
  { type: 'call_any', label: 'Call Any' },
];

export function ActionBar({
  layout,
  isHeroTurn,
  isHandOver,
  bounds,
  potTotal,
  bigBlind,
  isPreflop,
  preAction,
  onAction,
  onSelectPreAction,
  onNextHand,
  heroSeatIndex = 0,
  reducedMotion = false,
  testID,
}: ActionBarProps) {
  const { theme } = useTheme();
  const isLandscape = layout === 'landscape';

  const sliderConfig = useMemo(() => {
    if (!bounds) {
      return null;
    }
    if (bounds.canRaise) {
      const min = bounds.minRaiseTo;
      const max = bounds.maxRaiseTo;
      const range = Math.max(0, max - min);
      const step = range >= bigBlind * 2 ? Math.max(1, Math.round(bigBlind / 2)) : 1;
      return {
        min,
        max,
        step,
        labelPrefix: 'Raise' as const,
        isOpeningBet: false,
      };
    }
    if (bounds.canBet) {
      const min = bounds.minBet;
      const max = bounds.maxBet;
      const range = Math.max(0, max - min);
      const step = range >= bigBlind * 2 ? Math.max(1, Math.round(bigBlind / 2)) : 1;
      return {
        min,
        max,
        step,
        labelPrefix: 'Bet' as const,
        isOpeningBet: true,
      };
    }
    return null;
  }, [bigBlind, bounds]);

  const [betAmount, setBetAmount] = useState<number>(sliderConfig?.min ?? 0);

  useEffect(() => {
    if (sliderConfig) {
      setBetAmount(sliderConfig.min);
    } else {
      setBetAmount(0);
    }
  }, [sliderConfig?.labelPrefix, sliderConfig?.max, sliderConfig?.min]);

  const seatIdx = bounds?.seatIndex ?? heroSeatIndex;

  if (isHandOver) {
    return (
      <View
        testID={testID}
        style={[
          styles.container,
          isLandscape ? styles.landscapeContainer : styles.portraitContainer,
          {
            backgroundColor: theme.bgSurface,
            borderColor: theme.borderSubtle,
          },
        ]}
      >
        {isLandscape && (
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>ACTION</Text>
        )}
        <PressableScale
          onPress={onNextHand}
          reducedMotion={reducedMotion}
          accessibilityLabel="Next Hand"
          style={[
            styles.primaryButton,
            styles.nextHandButton,
            {
              backgroundColor: theme.accentPrimary,
              borderColor: theme.accentPrimary,
            },
          ]}
        >
          <Text style={[styles.buttonLabel, { color: theme.bgPrimary }]}>Next Hand</Text>
        </PressableScale>
      </View>
    );
  }

  if (!isHeroTurn || bounds === null) {
    return (
      <View
        testID={testID}
        style={[
          styles.container,
          isLandscape ? styles.landscapeContainer : styles.portraitContainer,
          {
            backgroundColor: theme.bgSurface,
            borderColor: theme.borderSubtle,
          },
        ]}
      >
        {isLandscape && (
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>PRE-ACTION</Text>
        )}
        <View style={isLandscape ? styles.stackedButtons : styles.rowButtons}>
          {PRE_ACTIONS.map((item) => {
            const active = preAction === item.type;
            return (
              <PressableScale
                key={item.type}
                reducedMotion={reducedMotion}
                accessibilityRole="checkbox"
                accessibilityLabel={item.label}
                onPress={() => onSelectPreAction(active ? null : item.type)}
                style={[
                  styles.actionButton,
                  isLandscape ? styles.fullWidthButton : styles.flexButton,
                  {
                    backgroundColor: active ? theme.accentPrimary : theme.bgElevated,
                    borderColor: active ? theme.accentPrimary : theme.borderSubtle,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.preActionLabel,
                    { color: active ? theme.bgPrimary : theme.textPrimary },
                  ]}
                >
                  {item.label}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      </View>
    );
  }

  const canFold = bounds.canFold;
  const foldDisabled = !canFold;

  const centerLabel = bounds.canCheck ? 'Check' : `Call ${formatChips(bounds.callAmount)}`;
  const centerCommand: PlayerActionCommand = bounds.canCheck
    ? { type: 'CHECK', seatIndex: seatIdx }
    : { type: 'CALL', seatIndex: seatIdx };
  const centerDisabled = !bounds.canCheck && !bounds.canCall;

  const isSliderAllIn = sliderConfig !== null && betAmount >= sliderConfig.max;
  const rightEnabled = sliderConfig !== null || bounds.canAllIn;

  let rightLabel = 'All-In';
  let rightCommand: PlayerActionCommand = { type: 'ALL_IN', seatIndex: seatIdx };
  if (sliderConfig !== null) {
    if (isSliderAllIn && bounds.canAllIn) {
      rightLabel = `All-In ${formatChips(sliderConfig.max)}`;
      rightCommand = { type: 'ALL_IN', seatIndex: seatIdx };
    } else if (bounds.canRaise) {
      rightLabel = `Raise ${formatChips(betAmount)}`;
      rightCommand = { type: 'RAISE', seatIndex: seatIdx, amount: Math.round(betAmount) };
    } else if (bounds.canBet) {
      rightLabel = `Bet ${formatChips(betAmount)}`;
      rightCommand = { type: 'BET', seatIndex: seatIdx, amount: Math.round(betAmount) };
    }
  } else if (bounds.canAllIn) {
    rightLabel = `All-In ${formatChips(bounds.allInAmount)}`;
    rightCommand = { type: 'ALL_IN', seatIndex: seatIdx };
  }

  const foldButton = (
    <PressableScale
      key="fold"
      disabled={foldDisabled}
      reducedMotion={reducedMotion}
      accessibilityLabel="Fold"
      onPress={() => onAction({ type: 'FOLD', seatIndex: seatIdx })}
      style={[
        styles.actionButton,
        isLandscape ? styles.fullWidthButton : styles.flexButton,
        {
          backgroundColor: theme.bgElevated,
          borderColor: theme.accentDanger,
          opacity: bounds.canCheck ? 0.25 : foldDisabled ? 0.35 : 1,
        },
      ]}
    >
      <Text style={[styles.buttonLabel, { color: theme.accentDanger }]}>Fold</Text>
    </PressableScale>
  );

  const callCheckButton = (
    <PressableScale
      key="call-check"
      disabled={centerDisabled}
      reducedMotion={reducedMotion}
      accessibilityLabel={centerLabel}
      onPress={() => onAction(centerCommand)}
      style={[
        styles.actionButton,
        isLandscape ? styles.fullWidthButton : styles.flexButton,
        {
          backgroundColor: theme.bgElevated,
          borderColor: theme.borderSubtle,
          opacity: centerDisabled ? 0.35 : 1,
        },
      ]}
    >
      <Text numberOfLines={1} style={[styles.buttonLabel, { color: theme.textPrimary }]}>
        {centerLabel}
      </Text>
    </PressableScale>
  );

  const raiseBetButton = (
    <PressableScale
      key="raise-bet"
      disabled={!rightEnabled}
      reducedMotion={reducedMotion}
      accessibilityLabel={rightLabel}
      onPress={() => onAction(rightCommand)}
      style={[
        styles.actionButton,
        isLandscape ? styles.fullWidthButton : styles.flexButton,
        {
          backgroundColor:
            isSliderAllIn || sliderConfig === null ? theme.accentWarning : theme.accentPrimary,
          borderColor:
            isSliderAllIn || sliderConfig === null ? theme.accentWarning : theme.accentPrimary,
          opacity: rightEnabled ? 1 : 0.35,
        },
      ]}
    >
      <Text numberOfLines={1} style={[styles.buttonLabel, { color: theme.bgPrimary }]}>
        {rightLabel}
      </Text>
    </PressableScale>
  );

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        isLandscape ? styles.landscapeContainer : styles.portraitContainer,
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.borderSubtle,
        },
      ]}
    >
      {isLandscape && (
        <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>ACTION</Text>
      )}

      {sliderConfig !== null && (
        <BetSliderControl
          min={sliderConfig.min}
          max={sliderConfig.max}
          step={sliderConfig.step}
          value={betAmount}
          onChange={setBetAmount}
          potTotal={potTotal}
          bigBlind={bigBlind}
          isPreflop={isPreflop}
          isOpeningBet={sliderConfig.isOpeningBet}
          labelPrefix={sliderConfig.labelPrefix}
          compact={isLandscape}
        />
      )}

      {isLandscape ? (
        <View style={styles.stackedButtons}>
          {raiseBetButton}
          {callCheckButton}
          {foldButton}
        </View>
      ) : (
        <View style={styles.rowButtons}>
          {foldButton}
          {callCheckButton}
          {raiseBetButton}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    gap: SPACING.sm,
  },
  portraitContainer: {
    width: '100%',
    borderTopLeftRadius: RADII.modalRadius,
    borderTopRightRadius: RADII.modalRadius,
    borderBottomWidth: 0,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm + 2,
    paddingBottom: SPACING.md,
  },
  landscapeContainer: {
    flex: 1,
    borderRadius: RADII.tileRadius,
    padding: SPACING.md,
    justifyContent: 'center',
  },
  sectionHeader: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  rowButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  stackedButtons: {
    gap: SPACING.sm,
  },
  actionButton: {
    minHeight: 48,
    minWidth: 48,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1.5,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    minHeight: 52,
    minWidth: 48,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1.5,
    paddingHorizontal: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextHandButton: {
    width: '100%',
  },
  flexButton: {
    flex: 1,
  },
  fullWidthButton: {
    width: '100%',
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  preActionLabel: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});
