import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { getCardRank, getCardSuit, RANK_CHARS } from '../../engine/deck';
import type { CardId, Suit } from '../../engine/types';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { CARD_PALETTE, RADII, useTheme } from '../../theme';
import {
  CARD_BACK_ACCENTS,
  CARD_FACE_STYLES,
  type BackStyleId,
  type FaceStyleId,
} from '../../theme/cardPalette';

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
  readonly faceStyleId?: string;
  readonly backStyleId?: string;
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

function resolveFaceStyleId(raw: string): FaceStyleId {
  if (raw === 'bold_index' || raw === 'dark_slate' || raw === 'monochrome') {
    return raw;
  }
  return 'classic_minimal';
}

function resolveBackStyleId(raw: string): BackStyleId {
  if (
    raw === 'geometric_grid' ||
    raw === 'royal_crown' ||
    raw === 'dot_matrix' ||
    raw === 'horizon_gradient' ||
    raw === 'carbon_fiber'
  ) {
    return raw;
  }
  return 'diagonal_stripes';
}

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
  faceStyleId,
  backStyleId,
  testID,
}: PlayingCardProps) {
  const { theme } = useTheme();
  const equippedFaceId = useSettingsStore((s) => s.equippedFaceId);
  const equippedBackId = useSettingsStore((s) => s.equippedBackId);

  const activeFaceId = resolveFaceStyleId(faceStyleId ?? equippedFaceId);
  const activeBackId = resolveBackStyleId(backStyleId ?? equippedBackId);
  const faceTokens = CARD_FACE_STYLES[activeFaceId];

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
    const palette = fourColorDeck ? faceTokens.suitsFourColor : faceTokens.suitsClassic;
    return {
      rankLabel: formatDisplayRank(rank),
      suitSymbol: SUIT_SYMBOLS[suit],
      suitColor: palette[SUIT_KEYS[suit]],
    };
  }, [cardId, faceTokens, fourColorDeck]);

  const backOuterBorder = isMini ? 2 : 3;
  const innerW = Math.max(8, cardWidth - backOuterBorder * 2);
  const innerH = Math.max(12, cardHeight - backOuterBorder * 2);
  const innerRadius = Math.max(4, borderRadius - backOuterBorder);
  const stripeSpacing = isMini ? 6 : 10;

  const backPattern = useMemo(() => {
    if (activeBackId === 'diagonal_stripes') {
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
      return { kind: 'diagonal_stripes' as const, lines };
    }

    if (activeBackId === 'geometric_grid') {
      const spacing = isMini ? 8 : 14;
      const lines: Array<{ key: string; x1: number; y1: number; x2: number; y2: number }> = [];
      const span = innerW + innerH;
      for (let offset = -innerH; offset <= span; offset += spacing) {
        lines.push({
          key: `ga-${offset}`,
          x1: offset,
          y1: 0,
          x2: offset - innerH,
          y2: innerH,
        });
        lines.push({
          key: `gb-${offset}`,
          x1: offset,
          y1: innerH,
          x2: offset - innerH,
          y2: 0,
        });
      }
      return { kind: 'geometric_grid' as const, lines };
    }

    if (activeBackId === 'dot_matrix') {
      const cols = isMini ? 3 : 5;
      const rows = isMini ? 4 : 7;
      const padX = innerW * 0.18;
      const padY = innerH * 0.16;
      const stepX = cols > 1 ? (innerW - padX * 2) / (cols - 1) : 0;
      const stepY = rows > 1 ? (innerH - padY * 2) / (rows - 1) : 0;
      const dots: Array<{ key: string; cx: number; cy: number; highlight: boolean }> = [];
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          dots.push({
            key: `dot-${r}-${c}`,
            cx: padX + c * stepX,
            cy: padY + r * stepY,
            highlight: (r + c) % 2 === 0,
          });
        }
      }
      return { kind: 'dot_matrix' as const, dots };
    }

    if (activeBackId === 'carbon_fiber') {
      const cell = isMini ? 5 : 8;
      const rects: Array<{ key: string; x: number; y: number; light: boolean }> = [];
      const cols = Math.ceil(innerW / cell);
      const rows = Math.ceil(innerH / cell);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          rects.push({
            key: `cf-${r}-${c}`,
            x: c * cell,
            y: r * cell,
            light: (r + c) % 2 === 0,
          });
        }
      }
      return { kind: 'carbon_fiber' as const, cell, rects };
    }

    if (activeBackId === 'royal_crown') {
      return { kind: 'royal_crown' as const };
    }

    return { kind: 'horizon_gradient' as const };
  }, [activeBackId, innerH, innerW, isMini, stripeSpacing]);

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

  const isBoldIndex = activeFaceId === 'bold_index';
  const rankFontSize = isBoldIndex
    ? isMini
      ? Math.max(10, Math.round(cardWidth * 0.42))
      : Math.max(20, Math.round(cardWidth * 0.36))
    : isMini
      ? Math.max(9, Math.round(cardWidth * 0.36))
      : Math.max(14, Math.round(cardWidth * 0.25));
  const cornerSuitSize = isBoldIndex
    ? isMini
      ? Math.max(9, Math.round(cardWidth * 0.34))
      : Math.max(18, Math.round(cardWidth * 0.3))
    : isMini
      ? Math.max(8, Math.round(cardWidth * 0.32))
      : Math.max(12, Math.round(cardWidth * 0.2));
  const centerSuitSize = isMini
    ? Math.max(11, Math.round(cardWidth * 0.44))
    : Math.max(24, Math.round(cardWidth * 0.44));

  const accessibilityLabel =
    shouldShowFront && cardInfo ? `${cardInfo.rankLabel}${cardInfo.suitSymbol}` : 'Face down card';

  const renderBackSvgContent = () => {
    if (backPattern.kind === 'diagonal_stripes') {
      return (
        <>
          <Rect x={0} y={0} width={innerW} height={innerH} fill={theme.accentPrimary} />
          <Rect
            x={0}
            y={0}
            width={innerW}
            height={innerH}
            fill={CARD_BACK_ACCENTS.diagonal_stripes.darkenOverlay}
          />
          {backPattern.lines.map((line) => (
            <Line
              key={line.key}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke={CARD_BACK_ACCENTS.diagonal_stripes.stripeOverlay}
              strokeWidth={isMini ? 1.25 : 2}
            />
          ))}
        </>
      );
    }

    if (backPattern.kind === 'geometric_grid') {
      const tokens = CARD_BACK_ACCENTS.geometric_grid;
      const cx = innerW / 2;
      const cy = innerH / 2;
      const inset = isMini ? 2 : 5;
      return (
        <>
          <Rect x={0} y={0} width={innerW} height={innerH} fill={tokens.base} />
          {backPattern.lines.map((line) => (
            <Line
              key={line.key}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke={tokens.secondaryLine}
              strokeWidth={isMini ? 0.75 : 1}
            />
          ))}
          <Rect
            x={inset}
            y={inset}
            width={Math.max(2, innerW - inset * 2)}
            height={Math.max(2, innerH - inset * 2)}
            rx={Math.max(2, innerRadius - inset)}
            fill="none"
            stroke={tokens.frame}
            strokeWidth={isMini ? 0.8 : 1.25}
          />
          <Path
            d={`M ${cx} ${innerH * 0.22} L ${innerW * 0.76} ${cy} L ${cx} ${innerH * 0.78} L ${innerW * 0.24} ${cy} Z`}
            fill="none"
            stroke={tokens.primaryLine}
            strokeWidth={isMini ? 1 : 1.5}
          />
        </>
      );
    }

    if (backPattern.kind === 'royal_crown') {
      const tokens = CARD_BACK_ACCENTS.royal_crown;
      const cx = innerW / 2;
      const cy = innerH / 2;
      const cw = innerW * 0.48;
      const ch = cw * 0.62;
      const left = cx - cw / 2;
      const right = cx + cw / 2;
      const top = cy - ch / 2;
      const bottom = cy + ch / 2;
      const inset = isMini ? 2 : 5;
      return (
        <>
          <Rect x={0} y={0} width={innerW} height={innerH} fill={tokens.base} />
          <Rect
            x={inset}
            y={inset}
            width={Math.max(2, innerW - inset * 2)}
            height={Math.max(2, innerH - inset * 2)}
            rx={Math.max(2, innerRadius - inset)}
            fill="none"
            stroke={tokens.frame}
            strokeWidth={isMini ? 0.8 : 1.2}
          />
          <Circle
            cx={cx}
            cy={cy}
            r={Math.min(innerW, innerH) * 0.34}
            fill="none"
            stroke={tokens.goldMuted}
            strokeWidth={isMini ? 0.8 : 1.2}
          />
          <Path
            d={`M ${left} ${bottom} L ${left + cw * 0.08} ${top + ch * 0.24} L ${left + cw * 0.3} ${top + ch * 0.56} L ${cx} ${top} L ${right - cw * 0.3} ${top + ch * 0.56} L ${right - cw * 0.08} ${top + ch * 0.24} L ${right} ${bottom} Z`}
            fill={tokens.goldMuted}
            stroke={tokens.gold}
            strokeWidth={isMini ? 0.9 : 1.4}
            strokeLinejoin="round"
          />
          <Circle cx={cx} cy={top} r={isMini ? 0.9 : 1.5} fill={tokens.goldHighlight} />
        </>
      );
    }

    if (backPattern.kind === 'dot_matrix') {
      const tokens = CARD_BACK_ACCENTS.dot_matrix;
      const dotR = isMini ? 1 : 1.9;
      const inset = isMini ? 2 : 4;
      return (
        <>
          <Rect x={0} y={0} width={innerW} height={innerH} fill={tokens.base} />
          <Rect
            x={inset}
            y={inset}
            width={Math.max(2, innerW - inset * 2)}
            height={Math.max(2, innerH - inset * 2)}
            rx={Math.max(2, innerRadius - inset)}
            fill="none"
            stroke={tokens.frame}
            strokeWidth={isMini ? 0.75 : 1}
          />
          {backPattern.dots.map((dot) => (
            <Circle
              key={dot.key}
              cx={dot.cx}
              cy={dot.cy}
              r={dot.highlight ? dotR * 1.15 : dotR * 0.85}
              fill={dot.highlight ? tokens.dotHighlight : tokens.dot}
            />
          ))}
        </>
      );
    }

    if (backPattern.kind === 'horizon_gradient') {
      const tokens = CARD_BACK_ACCENTS.horizon_gradient;
      const bands = [
        tokens.band1,
        tokens.band2,
        tokens.band3,
        tokens.band4,
        tokens.band5,
        tokens.band6,
      ];
      const bandH = innerH / bands.length;
      const horizonY = bandH * 4.5;
      return (
        <>
          {bands.map((fill, idx) => (
            <Rect
              key={`hg-${idx}`}
              x={0}
              y={idx * bandH}
              width={innerW}
              height={bandH + 0.8}
              fill={fill}
            />
          ))}
          <Line
            x1={innerW * 0.14}
            y1={horizonY}
            x2={innerW * 0.86}
            y2={horizonY}
            stroke={tokens.glowLine}
            strokeWidth={isMini ? 0.9 : 1.4}
          />
        </>
      );
    }

    const tokens = CARD_BACK_ACCENTS.carbon_fiber;
    const inset = isMini ? 2 : 4;
    return (
      <>
        <Rect x={0} y={0} width={innerW} height={innerH} fill={tokens.base} />
        {backPattern.rects.map((cell) => (
          <Rect
            key={cell.key}
            x={cell.x}
            y={cell.y}
            width={backPattern.cell}
            height={backPattern.cell}
            fill={cell.light ? tokens.weaveLight : tokens.weaveDark}
          />
        ))}
        <Line
          x1={0}
          y1={0}
          x2={innerW}
          y2={innerH}
          stroke={tokens.sheen}
          strokeWidth={isMini ? 1 : 2}
        />
        <Rect
          x={inset}
          y={inset}
          width={Math.max(2, innerW - inset * 2)}
          height={Math.max(2, innerH - inset * 2)}
          rx={Math.max(2, innerRadius - inset)}
          fill="none"
          stroke={tokens.frame}
          strokeWidth={isMini ? 0.75 : 1}
        />
      </>
    );
  };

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
      {/* Back Face */}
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
            {renderBackSvgContent()}
          </Svg>
        </View>
      </Animated.View>

      {/* Front Face */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.face,
          styles.frontFace,
          {
            borderRadius,
            backgroundColor: faceTokens.backgroundColor,
            borderColor: faceTokens.borderColor,
            borderWidth: activeFaceId === 'monochrome' ? 1.5 : 1,
            paddingHorizontal: isMini ? 2 : Math.max(5, Math.round(cardWidth * 0.09)),
            paddingVertical: isMini ? 2 : Math.max(4, Math.round(cardHeight * 0.06)),
          },
          frontFaceStyle,
        ]}
      >
        {cardInfo !== null && (
          <>
            <View style={[styles.cornerStack, isBoldIndex && styles.boldCornerStack]}>
              <Text
                numberOfLines={1}
                style={[
                  styles.rankText,
                  {
                    color: cardInfo.suitColor,
                    fontSize: rankFontSize,
                    fontWeight: isBoldIndex ? '800' : '700',
                    lineHeight: Math.round(rankFontSize * 1.05),
                    letterSpacing: cardInfo.rankLabel === '10' ? -1.4 : -0.5,
                  },
                ]}
              >
                {cardInfo.rankLabel}
              </Text>
              {(!isMini || isBoldIndex) && (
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

            {isBoldIndex ? (
              !isMini && (
                <View style={styles.boldBottomSuitWrap}>
                  <Text
                    style={[
                      styles.centerSuit,
                      {
                        color: cardInfo.suitColor,
                        fontSize: Math.max(20, Math.round(cardWidth * 0.34)),
                        lineHeight: Math.round(Math.max(20, Math.round(cardWidth * 0.34)) * 1.05),
                      },
                    ]}
                  >
                    {cardInfo.suitSymbol}
                  </Text>
                </View>
              )
            ) : (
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
            )}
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
  boldCornerStack: {
    gap: 1,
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
  boldBottomSuitWrap: {
    position: 'absolute',
    right: 7,
    bottom: 6,
    opacity: 0.9,
  },
  centerSuit: {
    fontWeight: '600',
  },
});
