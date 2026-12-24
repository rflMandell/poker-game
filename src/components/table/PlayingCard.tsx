import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line, Rect } from 'react-native-svg';

import { getCardRank, getCardSuit, RANK_CHARS } from '../../engine/deck';
import type { CardId, Suit } from '../../engine/types';
import { CARD_PALETTE, RADII, useTheme } from '../../theme';

export interface PlayingCardProps {
  readonly cardId: CardId | null;
  readonly faceUp: boolean;
  readonly size?: 'hero' | 'community' | 'mini';
  readonly width?: number;
  readonly height?: number;
  readonly tiltDeg?: number;
  readonly dimmed?: boolean;
  readonly fourColorDeck?: boolean;
  readonly reducedMotion?: boolean;
  readonly testID?: string;
}

const DEFAULT_SIZES = {
  hero: { width: 88, height: 123 },
  community: { width: 72, height: 101 },
  mini: { width: 28, height: 39 },
} as const;

const SUIT_SYMBOLS: Readonly<Record<Suit, string>> = {
  0: '♣',
  1: '♦',
  2: '♥',
  3: '♠',
};

const SUIT_KEYS: Readonly<Record<Suit, 'clubs' | 'diamonds' | 'hearts' | 'spades'>> = {
  0: 'clubs',
  1: 'diamonds',
  2: 'hearts',
  3: 'spades',
};

const BACK_DARKEN_OVERLAY = 'rgba(0,0,0,0.34)';
const BACK_STRIPE_OVERLAY = 'rgba(255,255,255,0.16)';

function formatDisplayRank(rankIndex: number): string {
  const char = RANK_CHARS[rankIndex] ?? '';
  return char === 'T' ? '10' : char;
}

export function PlayingCard({
  cardId,
  faceUp,
  size = 'community',
  width,
  height,
  tiltDeg = 0,
  dimmed = false,
  fourColorDeck = false,
  reducedMotion = false,
  testID,
}: PlayingCardProps) {
  const { theme } = useTheme();

  const defaultDims = DEFAULT_SIZES[size];
  const cardWidth = width ?? defaultDims.width;
  const cardHeight = height ?? defaultDims.height;
  const isMini = cardWidth <= 36;
  const borderRadius = isMini
    ? RADII.cardMiniRadius
    : Math.min(RADII.cardRadius, Math.max(10, Math.round(cardWidth * 0.18)));

  const shouldShowFront = faceUp && cardId !== null;
  const flipProgress = useSharedValue(shouldShowFront ? 1 : 0);
  const entranceProgress = useSharedValue(1);
  const prevCardIdRef = useRef<CardId | null>(cardId);

  useEffect(() => {
    const target = shouldShowFront ? 1 : 0;
    if (reducedMotion) {
      flipProgress.value = withTiming(target, {
        duration: 120,
        easing: Easing.out(Easing.quad),
      });
    } else {
      flipProgress.value = withTiming(target, {
        duration: 240,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [flipProgress, reducedMotion, shouldShowFront]);

  useEffect(() => {
    const prev = prevCardIdRef.current;
    prevCardIdRef.current = cardId;
    if (prev === null && cardId !== null) {
      entranceProgress.value = 0;
      entranceProgress.value = withTiming(1, {
        duration: reducedMotion ? 120 : 200,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [cardId, entranceProgress, reducedMotion]);

  const cardInfo = useMemo(() => {
    if (cardId === null) {
      return null;
    }
    const rank = getCardRank(cardId);
    const suit = getCardSuit(cardId);
    const palette = fourColorDeck ? CARD_PALETTE.suits.fourColor : CARD_PALETTE.suits.classic;
    return {
      rankLabel: formatDisplayRank(rank),
      suitSymbol: SUIT_SYMBOLS[suit],
      suitColor: palette[SUIT_KEYS[suit]],
    };
  }, [cardId, fourColorDeck]);

  const backOuterBorder = isMini ? 2 : 3;
  const innerW = Math.max(8, cardWidth - backOuterBorder * 2);
  const innerH = Math.max(12, cardHeight - backOuterBorder * 2);
  const innerRadius = Math.max(4, borderRadius - backOuterBorder);
  const stripeSpacing = isMini ? 6 : 10;

  const diagonalLines = useMemo(() => {
    const lines: Array<{ key: string; x1: number; y1: number; x2: number; y2: number }> = [];
    const span = innerW + innerH;
    for (let offset = -innerH; offset <= span; offset += stripeSpacing) {
      lines.push({
        key: `d-${offset}`,
        x1: offset,
        y1: 0,
        x2: offset - innerH,
        y2: innerH,
      });
    }
    return lines;
  }, [innerH, innerW, stripeSpacing]);

  const entranceStyle = useAnimatedStyle(() => {
    const translateY = reducedMotion ? 0 : interpolate(entranceProgress.value, [0, 1], [-10, 0]);
    return {
      opacity: entranceProgress.value * (dimmed ? 0.45 : 1),
      transform: [{ rotate: `${tiltDeg}deg` }, { translateY }],
    };
  });

  const frontFaceStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      return {
        opacity: flipProgress.value,
      };
    }
    const rotateY = interpolate(flipProgress.value, [0, 1], [180, 0]);
    return {
      opacity: flipProgress.value >= 0.5 ? 1 : 0,
      transform: [{ perspective: 900 }, { rotateY: `${rotateY}deg` }],
    };
  });

  const backFaceStyle = useAnimatedStyle(() => {
    if (reducedMotion) {
      return {
        opacity: 1 - flipProgress.value,
      };
    }
    const rotateY = interpolate(flipProgress.value, [0, 1], [0, -180]);
    return {
      opacity: flipProgress.value < 0.5 ? 1 : 0,
      transform: [{ perspective: 900 }, { rotateY: `${rotateY}deg` }],
    };
  });

  const rankFontSize = isMini
    ? Math.max(9, Math.round(cardWidth * 0.36))
    : Math.max(14, Math.round(cardWidth * 0.25));
  const cornerSuitSize = isMini
    ? Math.max(8, Math.round(cardWidth * 0.32))
    : Math.max(12, Math.round(cardWidth * 0.2));
  const centerSuitSize = isMini
    ? Math.max(11, Math.round(cardWidth * 0.44))
    : Math.max(24, Math.round(cardWidth * 0.44));

  const accessibilityLabel =
    shouldShowFront && cardInfo ? `${cardInfo.rankLabel}${cardInfo.suitSymbol}` : 'Face down card';

  return (
    <Animated.View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.wrapper,
        {
          width: cardWidth,
          height: cardHeight,
          borderRadius,
        },
        entranceStyle,
      ]}
    >
      {/* Back Face — Diagonal Stripes */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.face,
          styles.backFace,
          {
            borderRadius,
            borderWidth: backOuterBorder,
            borderColor: CARD_PALETTE.surface.backOuterBorder,
            backgroundColor: CARD_PALETTE.surface.backOuterBorder,
          },
          backFaceStyle,
        ]}
      >
        <View style={[styles.backInner, { borderRadius: innerRadius }]}>
          <Svg width={innerW} height={innerH} viewBox={`0 0 ${innerW} ${innerH}`}>
            <Rect x={0} y={0} width={innerW} height={innerH} fill={theme.accentPrimary} />
            <Rect x={0} y={0} width={innerW} height={innerH} fill={BACK_DARKEN_OVERLAY} />
            {diagonalLines.map((line) => (
              <Line
                key={line.key}
                x1={line.x1}
                y1={line.y1}
                x2={line.x2}
                y2={line.y2}
                stroke={BACK_STRIPE_OVERLAY}
                strokeWidth={isMini ? 1.25 : 2}
              />
            ))}
          </Svg>
        </View>
      </Animated.View>

      {/* Front Face — Classic Minimal */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.face,
          styles.frontFace,
          {
            borderRadius,
            backgroundColor: CARD_PALETTE.surface.classicFace,
            borderColor: CARD_PALETTE.surface.classicBorder,
            paddingHorizontal: isMini ? 2 : Math.max(5, Math.round(cardWidth * 0.09)),
            paddingVertical: isMini ? 2 : Math.max(4, Math.round(cardHeight * 0.06)),
          },
          frontFaceStyle,
        ]}
      >
        {cardInfo !== null && (
          <>
            <View style={styles.cornerStack}>
              <Text
                numberOfLines={1}
                style={[
                  styles.rankText,
                  {
                    color: cardInfo.suitColor,
                    fontSize: rankFontSize,
                    lineHeight: Math.round(rankFontSize * 1.05),
                    letterSpacing: cardInfo.rankLabel === '10' ? -1.1 : -0.5,
                  },
                ]}
              >
                {cardInfo.rankLabel}
              </Text>
              {!isMini && (
                <Text
                  style={[
                    styles.cornerSuit,
                    {
                      color: cardInfo.suitColor,
                      fontSize: cornerSuitSize,
                      lineHeight: Math.round(cornerSuitSize * 1.05),
                    },
                  ]}
                >
                  {cardInfo.suitSymbol}
                </Text>
              )}
            </View>

            <View style={styles.centerSuitWrap}>
              <Text
                style={[
                  styles.centerSuit,
                  {
                    color: cardInfo.suitColor,
                    fontSize: centerSuitSize,
                    lineHeight: Math.round(centerSuitSize * 1.05),
                  },
                ]}
              >
                {cardInfo.suitSymbol}
              </Text>
            </View>
          </>
        )}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    shadowColor: CARD_PALETTE.shadow.color,
    shadowOffset: {
      width: CARD_PALETTE.shadow.offsetX,
      height: CARD_PALETTE.shadow.offsetY,
    },
    shadowOpacity: 1,
    shadowRadius: CARD_PALETTE.shadow.radius,
    elevation: 4,
  },
  face: {
    ...StyleSheet.absoluteFillObject,
    backfaceVisibility: 'hidden',
    overflow: 'hidden',
  },
  backFace: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  backInner: {
    overflow: 'hidden',
  },
  frontFace: {
    borderWidth: 1,
  },
  cornerStack: {
    alignItems: 'flex-start',
    alignSelf: 'flex-start',
  },
  rankText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  cornerSuit: {
    fontWeight: '600',
    marginTop: 1,
  },
  centerSuitWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: '18%',
  },
  centerSuit: {
    fontWeight: '600',
  },
});
