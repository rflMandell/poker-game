import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { formatChips } from '../../economy/walletRules';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme';
import { PressableScale } from '../common/PressableScale';

export interface TopHudProps {
  readonly level: number;
  readonly levelProgressRatio: number;
  readonly bankroll: number;
  readonly roomLabel: string;
  readonly blindsLabel: string;
  readonly hasClaimableReward: boolean;
  readonly onPressJourney: () => void;
  readonly onPressBankroll: () => void;
  readonly onPressMenu: () => void;
  readonly compact?: boolean;
  readonly testID?: string;
}

const RING_SIZE = 40;
const RING_STROKE = 3;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function TopHud({
  level,
  levelProgressRatio,
  bankroll,
  roomLabel,
  blindsLabel,
  hasClaimableReward,
  onPressJourney,
  onPressBankroll,
  onPressMenu,
  compact = false,
  testID,
}: TopHudProps) {
  const { theme } = useTheme();
  const clampedRatio = Math.max(0, Math.min(1, levelProgressRatio));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - clampedRatio);

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        {
          paddingHorizontal: compact ? SPACING.md : SPACING.lg,
          paddingVertical: compact ? SPACING.xs : SPACING.sm,
        },
      ]}
    >
      {/* Left: Circular Level / XP Progress Ring */}
      <PressableScale
        onPress={onPressJourney}
        hitSlop={4}
        accessibilityLabel={`Level ${level}, open Journey`}
        style={[
          styles.iconButton,
          {
            backgroundColor: theme.bgSurface,
          },
        ]}
      >
        <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            stroke={theme.borderSubtle}
            strokeWidth={RING_STROKE}
            fill="none"
          />
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            stroke={theme.accentPrimary}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
            strokeDashoffset={strokeDashoffset}
            transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
          />
        </Svg>
        <View style={styles.ringLabelWrap} pointerEvents="none">
          <Text style={[TYPOGRAPHY.chipValue, styles.levelText, { color: theme.textPrimary }]}>
            {level}
          </Text>
        </View>
      </PressableScale>

      {/* Center: Bankroll Pill + Subtle Room / Blinds Subtitle */}
      <View style={styles.centerBlock}>
        <PressableScale
          onPress={onPressBankroll}
          hitSlop={4}
          accessibilityLabel={`Bankroll ${formatChips(bankroll)} chips`}
          style={[
            styles.bankrollPill,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <View style={[styles.chipDot, { backgroundColor: theme.accentPrimary }]} />
          <Text style={[TYPOGRAPHY.chipValue, styles.bankrollText, { color: theme.textPrimary }]}>
            {formatChips(bankroll)}
          </Text>
        </PressableScale>
        <Text
          numberOfLines={1}
          style={[TYPOGRAPHY.caption, styles.subtitle, { color: theme.textSecondary }]}
        >
          {`${roomLabel} · ${blindsLabel}`}
        </Text>
      </View>

      {/* Right: 2x2 Dotted Menu Button + Optional Claimable Dot */}
      <PressableScale
        onPress={onPressMenu}
        hitSlop={4}
        accessibilityLabel={hasClaimableReward ? 'Menu, reward available' : 'Menu'}
        style={[
          styles.iconButton,
          styles.menuButton,
          {
            backgroundColor: theme.bgSurface,
            borderColor: theme.borderSubtle,
          },
        ]}
      >
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Circle cx={5} cy={5} r={2.2} fill={theme.textPrimary} />
          <Circle cx={13} cy={5} r={2.2} fill={theme.textPrimary} />
          <Circle cx={5} cy={13} r={2.2} fill={theme.textPrimary} />
          <Circle cx={13} cy={13} r={2.2} fill={theme.textPrimary} />
        </Svg>
        {hasClaimableReward && (
          <View
            style={[
              styles.rewardBadge,
              {
                backgroundColor: theme.accentDanger,
                borderColor: theme.bgPrimary,
              },
            ]}
          />
        )}
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  iconButton: {
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ringLabelWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelText: {
    fontVariant: ['tabular-nums'],
    fontSize: 13,
  },
  centerBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankrollPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    minHeight: 34,
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  bankrollText: {
    fontVariant: ['tabular-nums'],
    fontSize: 15,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },
  menuButton: {
    borderWidth: 1,
  },
  rewardBadge: {
    position: 'absolute',
    top: 1,
    right: 1,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
});
