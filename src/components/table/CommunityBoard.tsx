import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { formatChips } from '../../economy/walletRules';
import type { CardId, Pot } from '../../engine/types';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme';
import { ChipStack } from './ChipStack';
import { PlayingCard } from './PlayingCard';

export interface CommunityBoardProps {
  readonly communityCards: readonly CardId[];
  readonly pots: readonly Pot[];
  readonly winningCardIds?: readonly number[];
  readonly showdownHeadline?: string | null;
  readonly showdownSubline?: string | null;
  readonly heroWon?: boolean;
  readonly baseUnit?: number;
  readonly boardCardSize: { readonly width: number; readonly height: number };
  readonly fourColorDeck?: boolean;
  readonly reducedMotion?: boolean;
  readonly testID?: string;
}

const TOTAL_BOARD_SLOTS = 5;

export function CommunityBoard({
  communityCards,
  pots,
  winningCardIds,
  showdownHeadline = null,
  showdownSubline = null,
  heroWon = false,
  baseUnit = 20,
  boardCardSize,
  fourColorDeck = false,
  reducedMotion = false,
  testID,
}: CommunityBoardProps) {
  const { theme } = useTheme();
  const bannerOpacity = useSharedValue(showdownHeadline ? 1 : 0);
  const bannerScale = useSharedValue(showdownHeadline ? 1 : 0.94);

  useEffect(() => {
    if (showdownHeadline) {
      if (reducedMotion) {
        bannerScale.value = 1;
        bannerOpacity.value = withTiming(1, { duration: 120 });
      } else {
        bannerOpacity.value = withTiming(1, {
          duration: 180,
          easing: Easing.out(Easing.quad),
        });
        bannerScale.value = withTiming(1, {
          duration: 220,
          easing: Easing.out(Easing.cubic),
        });
      }
    } else {
      bannerOpacity.value = 0;
      bannerScale.value = reducedMotion ? 1 : 0.94;
    }
  }, [bannerOpacity, bannerScale, reducedMotion, showdownHeadline]);

  const bannerStyle = useAnimatedStyle(() => ({
    opacity: bannerOpacity.value,
    transform: [{ scale: bannerScale.value }],
  }));

  const totalPot = useMemo(
    () => pots.reduce((sum, pot) => sum + Math.max(0, pot.amount), 0),
    [pots],
  );

  const winningSet = useMemo(() => {
    if (!winningCardIds || winningCardIds.length === 0) {
      return null;
    }
    return new Set<number>(winningCardIds);
  }, [winningCardIds]);

  const slotBorderRadius = Math.min(
    RADII.cardRadius,
    Math.max(10, Math.round(boardCardSize.width * 0.18)),
  );
  const cardGap = boardCardSize.width < 48 ? 5 : SPACING.sm;

  return (
    <View testID={testID} style={styles.container}>
      {/* Pot Counter + Chip Stack */}
      <View style={styles.potSection}>
        <View style={styles.potMainRow}>
          <ChipStack amount={totalPot} baseUnit={baseUnit} size="sm" />
          <View
            style={[
              styles.potPill,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary }]}>Pot:</Text>
            <Text style={[TYPOGRAPHY.chipValue, styles.potAmount, { color: theme.textPrimary }]}>
              {formatChips(totalPot)}
            </Text>
          </View>
        </View>

        {pots.length > 1 && (
          <View style={styles.sidePotsRow}>
            {pots.map((pot, index) => (
              <View
                key={pot.id || `pot-${index}`}
                style={[
                  styles.sidePotPill,
                  {
                    backgroundColor: theme.bgElevated,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.sidePotText, { color: theme.textSecondary }]}>
                  {`${pot.label}: `}
                </Text>
                <Text style={[styles.sidePotValue, { color: theme.textPrimary }]}>
                  {formatChips(pot.amount)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Five Community Card Slots */}
      <View style={[styles.boardRow, { gap: cardGap }]}>
        {Array.from({ length: TOTAL_BOARD_SLOTS }).map((_, index) => {
          const cardId = communityCards[index] ?? null;
          if (cardId === null) {
            return (
              <View
                key={`slot-${index}`}
                style={[
                  styles.emptySlot,
                  {
                    width: boardCardSize.width,
                    height: boardCardSize.height,
                    borderRadius: slotBorderRadius,
                    backgroundColor: theme.bgSurface,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              />
            );
          }

          const isDimmed = winningSet !== null && !winningSet.has(cardId);
          return (
            <PlayingCard
              key={`card-${index}-${cardId}`}
              cardId={cardId}
              faceUp
              size="community"
              width={boardCardSize.width}
              height={boardCardSize.height}
              dimmed={isDimmed}
              fourColorDeck={fourColorDeck}
              reducedMotion={reducedMotion}
            />
          );
        })}
      </View>

      {/* Showdown Result Badge */}
      {showdownHeadline !== null && showdownHeadline !== undefined && (
        <Animated.View
          style={[
            styles.showdownBadge,
            {
              backgroundColor: theme.bgElevated,
              borderColor: heroWon ? theme.accentSuccess : theme.borderSubtle,
            },
            bannerStyle,
          ]}
        >
          <Text
            style={[
              TYPOGRAPHY.chipValue,
              styles.showdownHeadline,
              { color: heroWon ? theme.accentSuccess : theme.textPrimary },
            ]}
          >
            {showdownHeadline}
          </Text>
          {showdownSubline !== null && showdownSubline !== undefined && (
            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary }]}>
              {showdownSubline}
            </Text>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  potSection: {
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  potMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  potPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  potAmount: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  sidePotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  sidePotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  sidePotText: {
    fontSize: 10,
    fontWeight: '500',
  },
  sidePotValue: {
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySlot: {
    borderWidth: 1,
    borderStyle: 'dashed',
    opacity: 0.45,
  },
  showdownBadge: {
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.tileRadius,
    borderWidth: 1.5,
    gap: 2,
  },
  showdownHeadline: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
});
