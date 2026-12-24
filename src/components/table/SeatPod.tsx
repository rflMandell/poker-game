import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { formatChips } from '../../economy/walletRules';
import type { CardId, HandCategoryLabel } from '../../engine/types';
import { CARD_PALETTE, RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme';
import { PlayingCard } from './PlayingCard';

export interface SeatPodProps {
  readonly seatIndex: number;
  readonly displayName: string;
  readonly initials: string;
  readonly stack: number;
  readonly isActive: boolean;
  readonly isFolded: boolean;
  readonly isAllIn: boolean;
  readonly isBusted?: boolean;
  readonly isDealer: boolean;
  readonly blindLabel?: 'SB' | 'BB' | null;
  readonly accentColor?: string;
  readonly holeCards: readonly [CardId, CardId] | null;
  readonly revealHoleCards: boolean;
  readonly lastActionLabel?: string | null;
  readonly handLabel?: HandCategoryLabel | null;
  readonly fourColorDeck?: boolean;
  readonly reducedMotion?: boolean;
  readonly miniCardSize?: { readonly width: number; readonly height: number };
  readonly testID?: string;
}

const AVATAR_SIZE = 44;
const RING_OUTER_SIZE = 52;
const RING_STROKE = 2.5;
const RING_RADIUS = (RING_OUTER_SIZE - RING_STROKE) / 2;
const DEFAULT_MINI_SIZE = { width: 28, height: 39 } as const;

export function SeatPod({
  seatIndex: _seatIndex,
  displayName,
  initials,
  stack,
  isActive,
  isFolded,
  isAllIn,
  isBusted = false,
  isDealer,
  blindLabel = null,
  accentColor,
  holeCards,
  revealHoleCards,
  lastActionLabel = null,
  handLabel = null,
  fourColorDeck = false,
  reducedMotion = false,
  miniCardSize = DEFAULT_MINI_SIZE,
  testID,
}: SeatPodProps) {
  const { theme } = useTheme();
  const ringOpacity = useSharedValue(isActive ? 1 : 0.85);

  useEffect(() => {
    if (isActive && !reducedMotion) {
      ringOpacity.value = withRepeat(
        withSequence(
          withTiming(0.45, { duration: 750, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 750, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        false,
      );
    } else {
      ringOpacity.value = withTiming(1, { duration: 120 });
    }
  }, [isActive, reducedMotion, ringOpacity]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
  }));

  const ringStrokeColor = isAllIn
    ? theme.accentWarning
    : isActive
      ? theme.accentPrimary
      : theme.borderSubtle;

  const avatarTint = accentColor ?? theme.bgElevated;
  const showCards = !isBusted && holeCards !== null;
  const containerOpacity = isFolded ? 0.38 : isBusted ? 0.45 : 1;

  const badgeText = handLabel ?? lastActionLabel;
  const isHandBadge = handLabel !== null && handLabel !== undefined;

  return (
    <View
      testID={testID}
      accessibilityLabel={`${displayName}, ${isBusted ? 'busted' : `${formatChips(stack)} chips`}`}
      style={[styles.container, { opacity: containerOpacity }]}
    >
      <View style={styles.topRow}>
        {/* Avatar + SVG Active / All-In Ring */}
        <View style={styles.avatarAnchor}>
          <Animated.View style={[styles.ringLayer, pulseStyle]} pointerEvents="none">
            <Svg
              width={RING_OUTER_SIZE}
              height={RING_OUTER_SIZE}
              viewBox={`0 0 ${RING_OUTER_SIZE} ${RING_OUTER_SIZE}`}
            >
              <Circle
                cx={RING_OUTER_SIZE / 2}
                cy={RING_OUTER_SIZE / 2}
                r={RING_RADIUS}
                stroke={ringStrokeColor}
                strokeWidth={isActive || isAllIn ? RING_STROKE : 1.5}
                fill="none"
              />
            </Svg>
          </Animated.View>

          <View
            style={[
              styles.avatarCircle,
              {
                backgroundColor: avatarTint,
                borderColor: theme.bgPrimary,
              },
            ]}
          >
            <Text style={[TYPOGRAPHY.chipValue, styles.initialsText, { color: theme.textPrimary }]}>
              {initials.slice(0, 2).toUpperCase()}
            </Text>
          </View>

          {isDealer && (
            <View
              style={[
                styles.dealerBadge,
                {
                  backgroundColor: CARD_PALETTE.surface.dealerButtonSurface,
                  borderColor: theme.bgPrimary,
                },
              ]}
            >
              <Text style={[styles.dealerText, { color: CARD_PALETTE.surface.dealerButtonText }]}>
                D
              </Text>
            </View>
          )}

          {blindLabel !== null && !isDealer && (
            <View
              style={[
                styles.blindBadge,
                {
                  backgroundColor: theme.bgElevated,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.blindText, { color: theme.textSecondary }]}>{blindLabel}</Text>
            </View>
          )}
        </View>

        {/* Two Mini Hole Cards beside avatar */}
        {showCards && (
          <View style={styles.cardsCluster}>
            <PlayingCard
              cardId={revealHoleCards ? holeCards[0] : null}
              faceUp={revealHoleCards}
              size="mini"
              width={miniCardSize.width}
              height={miniCardSize.height}
              tiltDeg={-6}
              fourColorDeck={fourColorDeck}
              reducedMotion={reducedMotion}
            />
            <View style={styles.secondCardOverlap}>
              <PlayingCard
                cardId={revealHoleCards ? holeCards[1] : null}
                faceUp={revealHoleCards}
                size="mini"
                width={miniCardSize.width}
                height={miniCardSize.height}
                tiltDeg={6}
                fourColorDeck={fourColorDeck}
                reducedMotion={reducedMotion}
              />
            </View>
          </View>
        )}
      </View>

      {/* Player Name & Stack Plate */}
      <View
        style={[
          styles.infoPlate,
          {
            backgroundColor: theme.bgSurface,
            borderColor: isAllIn
              ? theme.accentWarning
              : isActive
                ? theme.accentPrimary
                : theme.borderSubtle,
          },
        ]}
      >
        <View style={styles.nameRow}>
          <Text
            numberOfLines={1}
            style={[TYPOGRAPHY.caption, styles.nameText, { color: theme.textSecondary }]}
          >
            {displayName}
          </Text>
          {isDealer && blindLabel !== null && (
            <Text style={[styles.inlineBlind, { color: theme.textSecondary }]}>{blindLabel}</Text>
          )}
        </View>
        <Text
          numberOfLines={1}
          style={[
            TYPOGRAPHY.chipValue,
            styles.stackText,
            { color: isBusted ? theme.textSecondary : theme.textPrimary },
          ]}
        >
          {isBusted ? 'Out' : formatChips(stack)}
        </Text>
      </View>

      {/* Last Action / Showdown Hand Label Pill */}
      {badgeText !== null && badgeText !== undefined && (
        <View
          style={[
            styles.actionPill,
            {
              backgroundColor: isHandBadge ? theme.accentPrimary : theme.bgElevated,
              borderColor: isHandBadge ? theme.accentPrimary : theme.borderSubtle,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.actionPillText,
              { color: isHandBadge ? theme.bgPrimary : theme.textPrimary },
            ]}
          >
            {badgeText}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    minWidth: 92,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarAnchor: {
    width: RING_OUTER_SIZE,
    height: RING_OUTER_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ringLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontSize: 14,
    letterSpacing: 0.4,
  },
  dealerBadge: {
    position: 'absolute',
    bottom: 0,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dealerText: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 11,
  },
  blindBadge: {
    position: 'absolute',
    bottom: 0,
    right: -4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blindText: {
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 10,
    letterSpacing: 0.2,
  },
  cardsCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: -8,
  },
  secondCardOverlap: {
    marginLeft: -10,
  },
  infoPlate: {
    marginTop: -6,
    minWidth: 88,
    maxWidth: 124,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    alignItems: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  nameText: {
    fontSize: 11,
    lineHeight: 13,
    maxWidth: 90,
  },
  inlineBlind: {
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 11,
  },
  stackText: {
    fontSize: 13,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  actionPill: {
    marginTop: 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    maxWidth: 128,
  },
  actionPillText: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
    letterSpacing: 0.2,
    fontVariant: ['tabular-nums'],
  },
});
