import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { PressableScale } from '@components/common';
import { WHEEL_SEGMENTS, getWheelExpectedValue } from '@economy/cosmeticsCatalog';
import type { WheelSegment } from '@economy/types';
import { formatChips, formatCooldown } from '@economy/walletRules';
import { getWheelStatus } from '@economy/wheelRules';
import { usePlayerStore, type SpinWheelResult } from '@stores/usePlayerStore';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';
import { HubScreenHeader } from './HubScreenHeader';

export interface WheelScreenProps {
  onBack?: () => void;
  testID?: string;
}

const WHEEL_SIZE = 284;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_RADIUS = 128;
const HUB_RADIUS = 24;
const LABEL_RADIUS = 84;
const SLICE_COUNT = WHEEL_SEGMENTS.length;
const SLICE_ANGLE = 360 / SLICE_COUNT;
const SPIN_DURATION_MS = 3200;
const REDUCED_FADE_MS = 120;

interface WheelResultState {
  segment: WheelSegment;
  chips: number;
  unlockedCosmeticId: string | null;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function createSlicePath(
  cx: number,
  cy: number,
  radius: number,
  startAngleDeg: number,
  endAngleDeg: number,
): string {
  const start = polarToCartesian(cx, cy, radius, startAngleDeg);
  const end = polarToCartesian(cx, cy, radius, endAngleDeg);
  const largeArcFlag = endAngleDeg - startAngleDeg <= 180 ? '0' : '1';
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function formatSliceShortLabel(segment: WheelSegment): string {
  if (segment.isJackpot) {
    return '15K';
  }
  return formatChips(segment.chips, true);
}

export function WheelScreen({ onBack, testID }: WheelScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useUiStore((s) => s.goBack);
  const showToast = useUiStore((s) => s.showToast);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const membershipActive = usePlayerStore((s) => s.profile?.membershipActive ?? false);
  const lastWheelSpinAt = usePlayerStore((s) => s.lastWheelSpinAt);
  const wheelBonusSpinsUsed = usePlayerStore((s) => s.wheelBonusSpinsUsed);
  const wheelBonusSpinDateKey = usePlayerStore((s) => s.wheelBonusSpinDateKey);
  const spinDailyWheel = usePlayerStore((s) => s.spinDailyWheel);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isSpinning, setIsSpinning] = useState(false);
  const [showOdds, setShowOdds] = useState(false);
  const [lastResult, setLastResult] = useState<WheelResultState | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  const rotationDeg = useSharedValue(0);
  const resultOpacity = useSharedValue(0);
  const cumulativeRotationRef = useRef(0);

  const status = useMemo(
    () =>
      getWheelStatus(
        lastWheelSpinAt,
        wheelBonusSpinsUsed,
        wheelBonusSpinDateKey,
        membershipActive,
        nowMs,
      ),
    [lastWheelSpinAt, wheelBonusSpinsUsed, wheelBonusSpinDateKey, membershipActive, nowMs],
  );

  const expectedValue = useMemo(() => getWheelExpectedValue(WHEEL_SEGMENTS), []);

  useEffect(() => {
    if (status.canFreeSpin) {
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [status.canFreeSpin]);

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    goBack();
  }, [onBack, goBack]);

  const wheelAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotationDeg.value}deg` }],
  }));

  const resultAnimatedStyle = useAnimatedStyle(() => ({
    opacity: resultOpacity.value,
  }));

  const finishSpin = useCallback(
    (result: SpinWheelResult) => {
      setIsSpinning(false);
      setNowMs(Date.now());
      if (result.segment) {
        setLastResult({
          segment: result.segment,
          chips: result.chips,
          unlockedCosmeticId: result.unlockedCosmeticId,
        });
        resultOpacity.value = 0;
        resultOpacity.value = withTiming(1, { duration: REDUCED_FADE_MS });
        const bonusNote =
          result.unlockedCosmeticId === 'carbon_fiber'
            ? ' • Carbon Fiber back unlocked!'
            : '';
        showToast(`Won ${formatChips(result.chips)} chips${bonusNote}`);
      }
    },
    [resultOpacity, showToast],
  );

  const handleSpin = useCallback(
    async (useBonusSpin: boolean) => {
      if (isSpinning) {
        return;
      }
      setOfflineNotice(null);
      setIsSpinning(true);

      const result = await spinDailyWheel(useBonusSpin, Date.now());
      if (!result.spun || !result.segment) {
        setIsSpinning(false);
        setNowMs(Date.now());
        if (result.reason === 'unavailable') {
          const message = 'Bonus ad spin is unavailable offline. Try again when connected.';
          setOfflineNotice(message);
          showToast(message);
        } else if (result.reason === 'dismissed') {
          showToast('Watch the full ad to claim your bonus spin.');
        } else if (result.reason === 'cooldown') {
          showToast('Free spin is on cooldown.');
        } else if (result.reason === 'daily_limit') {
          showToast('Daily bonus spin already used today.');
        }
        return;
      }

      const sliceCenterFromTop = result.segmentIndex * SLICE_ANGLE + SLICE_ANGLE / 2;
      const desiredMod = (360 - sliceCenterFromTop) % 360;

      if (reducedMotion) {
        cumulativeRotationRef.current = desiredMod;
        rotationDeg.value = desiredMod;
        finishSpin(result);
        return;
      }

      const currentMod = ((cumulativeRotationRef.current % 360) + 360) % 360;
      const deltaMod = (desiredMod - currentMod + 360) % 360;
      const nextRotation = cumulativeRotationRef.current + 5 * 360 + deltaMod;
      cumulativeRotationRef.current = nextRotation;

      rotationDeg.value = withTiming(
        nextRotation,
        {
          duration: SPIN_DURATION_MS,
          easing: Easing.bezier(0.12, 0.85, 0.2, 1),
        },
        (finished) => {
          if (finished) {
            runOnJS(finishSpin)(result);
          }
        },
      );
    },
    [finishSpin, isSpinning, reducedMotion, rotationDeg, showToast, spinDailyWheel],
  );

  const sliceData = useMemo(() => {
    return WHEEL_SEGMENTS.map((segment, index) => {
      const startAngle = index * SLICE_ANGLE - 90;
      const endAngle = startAngle + SLICE_ANGLE;
      const centerAngle = startAngle + SLICE_ANGLE / 2;
      const labelPos = polarToCartesian(WHEEL_CENTER, WHEEL_CENTER, LABEL_RADIUS, centerAngle);
      const isJackpot = Boolean(segment.isJackpot);
      const fillColor = isJackpot
        ? theme.accentPrimary
        : index % 2 === 0
          ? theme.bgSurface
          : theme.bgElevated;
      const textColor = isJackpot ? theme.bgPrimary : theme.textPrimary;

      return {
        segment,
        path: createSlicePath(WHEEL_CENTER, WHEEL_CENTER, WHEEL_RADIUS, startAngle, endAngle),
        fillColor,
        textColor,
        labelX: labelPos.x,
        labelY: labelPos.y,
        labelRotateDeg: centerAngle + 90,
      };
    });
  }, [theme.accentPrimary, theme.bgElevated, theme.bgPrimary, theme.bgSurface, theme.textPrimary]);

  const freeButtonDisabled = isSpinning || !status.canFreeSpin;
  const bonusButtonDisabled = isSpinning || !status.canBonusSpin;

  const freeButtonLabel = status.canFreeSpin
    ? 'Spin Free Wheel'
    : `Free Spin in ${formatCooldown(status.freeSpinRemainingMs)}`;

  const bonusButtonLabel = !status.canBonusSpin
    ? 'Bonus Spin Used Today'
    : membershipActive
      ? 'Instant Bonus Spin (Suited Plus)'
      : 'Watch Ad for Bonus Spin';

  return (
    <View
      testID={testID ?? 'wheel-screen'}
      style={[
        styles.container,
        {
          backgroundColor: theme.bgPrimary,
          paddingTop: insets.top,
        },
      ]}
    >
      <HubScreenHeader title="Daily Wheel" onBack={handleBack} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.xl) + SPACING.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Wheel Stage */}
        <View style={styles.wheelStage}>
          <View style={styles.pointerWrap} pointerEvents="none">
            <Svg width={28} height={22} viewBox="0 0 28 22">
              <Path
                d="M 14 20 L 3 2 L 25 2 Z"
                fill={theme.accentPrimary}
                stroke={theme.bgPrimary}
                strokeWidth={2}
              />
            </Svg>
          </View>

          <View
            style={[
              styles.wheelOuterRing,
              {
                borderColor: theme.borderSubtle,
                backgroundColor: theme.bgSurface,
              },
            ]}
          >
            <Animated.View style={[styles.wheelRotor, wheelAnimatedStyle]}>
              <Svg width={WHEEL_SIZE} height={WHEEL_SIZE} viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}>
                <G>
                  {sliceData.map((slice) => (
                    <Path
                      key={slice.segment.id}
                      d={slice.path}
                      fill={slice.fillColor}
                      stroke={theme.borderSubtle}
                      strokeWidth={1.5}
                    />
                  ))}
                  <Circle
                    cx={WHEEL_CENTER}
                    cy={WHEEL_CENTER}
                    r={WHEEL_RADIUS}
                    fill="none"
                    stroke={theme.borderSubtle}
                    strokeWidth={3}
                  />
                  <Circle
                    cx={WHEEL_CENTER}
                    cy={WHEEL_CENTER}
                    r={HUB_RADIUS}
                    fill={theme.bgPrimary}
                    stroke={theme.accentPrimary}
                    strokeWidth={2.5}
                  />
                  <Circle cx={WHEEL_CENTER} cy={WHEEL_CENTER} r={7} fill={theme.accentPrimary} />
                </G>
              </Svg>

              {/* Crisp RN wedge labels rotating inside the wheel */}
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                {sliceData.map((slice) => (
                  <View
                    key={`label-${slice.segment.id}`}
                    style={[
                      styles.sliceLabelAnchor,
                      {
                        left: slice.labelX - 28,
                        top: slice.labelY - 12,
                        transform: [{ rotate: `${slice.labelRotateDeg}deg` }],
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.sliceLabelText,
                        {
                          color: slice.textColor,
                          fontWeight: slice.segment.isJackpot ? '800' : '700',
                        },
                      ]}
                    >
                      {formatSliceShortLabel(slice.segment)}
                    </Text>
                  </View>
                ))}
              </View>
            </Animated.View>
          </View>
        </View>

        {/* Result Celebration Card */}
        {lastResult ? (
          <Animated.View
            testID="wheel-result-card"
            style={[
              styles.resultCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: lastResult.segment.isJackpot
                  ? theme.accentPrimary
                  : theme.accentSuccess,
              },
              resultAnimatedStyle,
            ]}
          >
            <Text
              style={[
                styles.resultEyebrow,
                {
                  color: lastResult.segment.isJackpot
                    ? theme.accentPrimary
                    : theme.accentSuccess,
                },
              ]}
            >
              {lastResult.segment.isJackpot ? 'JACKPOT HIT' : 'SPIN REWARD'}
            </Text>
            <Text style={[styles.resultAmount, { color: theme.textPrimary }]}>
              +{formatChips(lastResult.chips)} Chips
            </Text>
            {lastResult.unlockedCosmeticId === 'carbon_fiber' ? (
              <Text style={[styles.resultBonusNote, { color: theme.accentPrimary }]}>
                First Spin Unlocked: Carbon Fiber Card Back
              </Text>
            ) : (
              <Text style={[styles.resultSubtext, { color: theme.textSecondary }]}>
                Added to your Play Money bankroll
              </Text>
            )}
          </Animated.View>
        ) : null}

        {/* Spin Actions */}
        <View style={styles.actionsGroup}>
          <PressableScale
            testID="wheel-spin-free"
            accessibilityRole="button"
            accessibilityLabel={freeButtonLabel}
            disabled={freeButtonDisabled}
            reducedMotion={reducedMotion}
            onPress={() => void handleSpin(false)}
            style={[
              styles.primaryButton,
              {
                backgroundColor: freeButtonDisabled ? theme.bgElevated : theme.accentPrimary,
                borderColor: freeButtonDisabled ? theme.borderSubtle : theme.accentPrimary,
                opacity: freeButtonDisabled ? 0.72 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.primaryButtonText,
                {
                  color: freeButtonDisabled ? theme.textSecondary : theme.bgPrimary,
                },
              ]}
            >
              {isSpinning ? 'Spinning...' : freeButtonLabel}
            </Text>
          </PressableScale>

          <PressableScale
            testID="wheel-spin-bonus"
            accessibilityRole="button"
            accessibilityLabel={bonusButtonLabel}
            disabled={bonusButtonDisabled}
            reducedMotion={reducedMotion}
            onPress={() => void handleSpin(true)}
            style={[
              styles.secondaryButton,
              {
                backgroundColor: theme.bgSurface,
                borderColor: bonusButtonDisabled ? theme.borderSubtle : theme.accentPrimary,
                opacity: bonusButtonDisabled ? 0.65 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.secondaryButtonText,
                {
                  color: bonusButtonDisabled ? theme.textSecondary : theme.textPrimary,
                },
              ]}
            >
              {bonusButtonLabel}
            </Text>
          </PressableScale>

          {offlineNotice ? (
            <Text style={[styles.offlineNotice, { color: theme.accentWarning }]}>
              {offlineNotice}
            </Text>
          ) : null}
        </View>

        {/* Transparent Odds Disclosure */}
        <View
          style={[
            styles.oddsCard,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <PressableScale
            testID="wheel-odds-toggle"
            accessibilityRole="button"
            accessibilityLabel="Toggle wheel odds table"
            reducedMotion={reducedMotion}
            onPress={() => setShowOdds((prev) => !prev)}
            style={styles.oddsHeader}
          >
            <View style={styles.oddsHeaderText}>
              <Text style={[styles.oddsTitle, { color: theme.textPrimary }]}>Odds</Text>
              <Text style={[styles.oddsEv, { color: theme.textSecondary }]}>
                EV: {formatChips(expectedValue)} chips/spin
              </Text>
            </View>
            <Text style={[styles.oddsToggleLabel, { color: theme.accentPrimary }]}>
              {showOdds ? 'Hide' : 'Show'}
            </Text>
          </PressableScale>

          {showOdds ? (
            <View
              testID="wheel-odds-table"
              style={[styles.oddsTable, { borderTopColor: theme.borderSubtle }]}
            >
              {WHEEL_SEGMENTS.map((segment) => (
                <View key={`odds-${segment.id}`} style={styles.oddsRow}>
                  <Text
                    style={[
                      styles.oddsSliceLabel,
                      {
                        color: segment.isJackpot ? theme.accentPrimary : theme.textPrimary,
                        fontWeight: segment.isJackpot ? '700' : '600',
                      },
                    ]}
                  >
                    {segment.labelEn}
                  </Text>
                  <Text
                    style={[
                      styles.oddsWeight,
                      {
                        color: segment.isJackpot ? theme.accentPrimary : theme.textSecondary,
                      },
                    ]}
                  >
                    {segment.weightPercent}%
                  </Text>
                </View>
              ))}
              <Text style={[styles.oddsFootnote, { color: theme.textSecondary }]}>
                Play Money only. All slices use transparent published probabilities.
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  wheelStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: SPACING.md,
    position: 'relative',
  },
  pointerWrap: {
    position: 'absolute',
    top: 2,
    zIndex: 4,
  },
  wheelOuterRing: {
    width: WHEEL_SIZE + 8,
    height: WHEEL_SIZE + 8,
    borderRadius: (WHEEL_SIZE + 8) / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelRotor: {
    width: WHEEL_SIZE,
    height: WHEEL_SIZE,
    position: 'relative',
  },
  sliceLabelAnchor: {
    position: 'absolute',
    width: 56,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliceLabelText: {
    fontSize: 12,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  resultCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1.5,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  resultEyebrow: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  resultAmount: {
    fontSize: TYPOGRAPHY.h1.fontSize + 4,
    lineHeight: 32,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  resultBonusNote: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  resultSubtext: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 16,
    fontWeight: '500',
    textAlign: 'center',
  },
  actionsGroup: {
    gap: SPACING.sm + 2,
  },
  primaryButton: {
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    paddingVertical: SPACING.md + 2,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  secondaryButton: {
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: TYPOGRAPHY.body.fontSize - 1,
    lineHeight: 19,
    fontWeight: '600',
  },
  offlineNotice: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 16,
    fontWeight: '500',
    textAlign: 'center',
  },
  oddsCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  oddsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  oddsHeaderText: {
    gap: 2,
  },
  oddsTitle: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 19,
    fontWeight: '700',
  },
  oddsEv: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 16,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  oddsToggleLabel: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
  },
  oddsTable: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
  },
  oddsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  oddsSliceLabel: {
    fontSize: 13,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  oddsWeight: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  oddsFootnote: {
    marginTop: SPACING.xs,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
  },
});
