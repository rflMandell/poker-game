import { useCallback, useEffect, useMemo } from 'react';
import { type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { formatChips } from '../../economy/walletRules';
import { hapticsService } from '../../services/hapticsService';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme';
import { PressableScale } from '../common/PressableScale';

export interface BetSliderControlProps {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly onChange: (val: number) => void;
  readonly potTotal: number;
  readonly bigBlind: number;
  readonly isPreflop: boolean;
  readonly isOpeningBet: boolean;
  readonly labelPrefix: 'Bet' | 'Raise';
  readonly compact?: boolean;
  readonly testID?: string;
}

const THUMB_SIZE = 26;
const TRACK_HEIGHT = 6;

function clampAndQuantize(raw: number, min: number, max: number, step: number): number {
  if (max <= min) {
    return min;
  }
  const safeStep = Math.max(1, step);
  const clamped = Math.max(min, Math.min(max, raw));
  if (clamped >= max - safeStep / 2) {
    return max;
  }
  const snapped = min + Math.round((clamped - min) / safeStep) * safeStep;
  return Math.max(min, Math.min(max, Math.round(snapped)));
}

function quantizeWorklet(raw: number, min: number, max: number, step: number): number {
  'worklet';
  if (max <= min) {
    return min;
  }
  const safeStep = Math.max(1, step);
  const clamped = Math.max(min, Math.min(max, raw));
  if (clamped >= max - safeStep / 2) {
    return max;
  }
  const snapped = min + Math.round((clamped - min) / safeStep) * safeStep;
  return Math.max(min, Math.min(max, Math.round(snapped)));
}

export function BetSliderControl({
  min,
  max,
  step,
  value,
  onChange,
  potTotal,
  bigBlind,
  isPreflop,
  isOpeningBet: _isOpeningBet,
  labelPrefix,
  compact = false,
  testID,
}: BetSliderControlProps) {
  const { theme } = useTheme();
  const trackWidth = useSharedValue(200);
  const clampedValue = clampAndQuantize(value, min, max, step);
  const initialRatio = max > min ? (clampedValue - min) / (max - min) : 1;
  const ratio = useSharedValue(initialRatio);
  const lastQuantized = useSharedValue(clampedValue);

  useEffect(() => {
    const next = clampAndQuantize(value, min, max, step);
    const nextRatio = max > min ? (next - min) / (max - min) : 1;
    ratio.value = nextRatio;
    lastQuantized.value = next;
  }, [lastQuantized, max, min, ratio, step, value]);

  const emitQuantizedChange = useCallback(
    (nextVal: number) => {
      hapticsService.sliderDetent();
      onChange(nextVal);
    },
    [onChange],
  );

  const handleTrackLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const measured = Math.max(THUMB_SIZE, event.nativeEvent.layout.width);
      trackWidth.value = measured;
    },
    [trackWidth],
  );

  const updateFromPosition = (x: number) => {
    'worklet';
    const usableWidth = Math.max(1, trackWidth.value - THUMB_SIZE);
    const nextRatio = Math.max(0, Math.min(1, (x - THUMB_SIZE / 2) / usableWidth));
    ratio.value = nextRatio;
    const raw = min + nextRatio * (max - min);
    const quantized = quantizeWorklet(raw, min, max, step);
    if (quantized !== lastQuantized.value) {
      lastQuantized.value = quantized;
      runOnJS(emitQuantizedChange)(quantized);
    }
  };

  const panGesture = Gesture.Pan()
    .activeOffsetX([-4, 4])
    .onBegin((event) => {
      updateFromPosition(event.x);
    })
    .onUpdate((event) => {
      updateFromPosition(event.x);
    });

  const tapGesture = Gesture.Tap().onEnd((event) => {
    updateFromPosition(event.x);
  });

  const combinedGesture = Gesture.Race(panGesture, tapGesture);

  const thumbAnimatedStyle = useAnimatedStyle(() => {
    const usableWidth = Math.max(0, trackWidth.value - THUMB_SIZE);
    const translateX = ratio.value * usableWidth;
    return {
      transform: [{ translateX }],
    };
  });

  const fillAnimatedStyle = useAnimatedStyle(() => {
    const w = Math.max(1, trackWidth.value);
    const clampedRatio = Math.max(0.001, Math.min(1, ratio.value));
    // Center-compensated scaleX avoids animating width on the UI thread.
    const translateX = -((1 - clampedRatio) * w) / 2;
    return {
      transform: [{ translateX }, { scaleX: clampedRatio }],
    };
  });

  const presets = useMemo(() => {
    const safePot = Math.max(potTotal, min);
    const items = isPreflop
      ? [
          { key: '2.5x', label: '2.5x', target: Math.round(bigBlind * 2.5) },
          { key: '3x', label: '3x', target: Math.round(bigBlind * 3) },
          { key: 'pot', label: 'Pot', target: Math.round(safePot) },
          { key: 'allin', label: 'All-In', target: max },
        ]
      : [
          { key: 'min', label: 'Min', target: min },
          { key: 'half', label: '1/2 Pot', target: Math.round(potTotal * 0.5) },
          { key: 'pot', label: 'Pot', target: Math.round(potTotal) },
          { key: 'allin', label: 'All-In', target: max },
        ];

    return items.map((item) => {
      const resolved = item.key === 'allin' ? max : clampAndQuantize(item.target, min, max, step);
      return {
        ...item,
        amount: resolved,
        isSelected: clampedValue === resolved,
      };
    });
  }, [bigBlind, clampedValue, isPreflop, max, min, potTotal, step]);

  const isAllIn = clampedValue >= max && max > 0;
  const readoutText = isAllIn
    ? `All-In ${formatChips(clampedValue)}`
    : `${labelPrefix} to ${formatChips(clampedValue)}`;

  return (
    <View testID={testID} style={[styles.container, compact && styles.containerCompact]}>
      {/* Readout */}
      <View style={styles.readoutRow}>
        <Text
          style={[
            compact ? TYPOGRAPHY.chipValue : TYPOGRAPHY.h2,
            styles.readoutText,
            { color: isAllIn ? theme.accentWarning : theme.textPrimary },
          ]}
        >
          {readoutText}
        </Text>
      </View>

      {/* Preset Pills */}
      <View style={[styles.presetRow, compact && styles.presetRowCompact]}>
        {presets.map((preset) => (
          <PressableScale
            key={preset.key}
            hitSlop={6}
            accessibilityLabel={`${preset.label} ${formatChips(preset.amount)}`}
            onPress={() => {
              if (preset.amount !== clampedValue) {
                hapticsService.sliderDetent();
                onChange(preset.amount);
              }
            }}
            style={[
              styles.presetPill,
              compact && styles.presetPillCompact,
              {
                backgroundColor: preset.isSelected ? theme.accentPrimary : theme.bgElevated,
                borderColor: preset.isSelected ? theme.accentPrimary : theme.borderSubtle,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.presetLabel,
                {
                  color: preset.isSelected ? theme.bgPrimary : theme.textSecondary,
                },
              ]}
            >
              {preset.label}
            </Text>
          </PressableScale>
        ))}
      </View>

      {/* Reanimated Gesture Slider Track */}
      <GestureDetector gesture={combinedGesture}>
        <View style={styles.trackTouchArea} onLayout={handleTrackLayout}>
          <View style={[styles.trackBase, { backgroundColor: theme.bgElevated }]}>
            <Animated.View
              style={[
                styles.trackFill,
                {
                  backgroundColor: isAllIn ? theme.accentWarning : theme.accentPrimary,
                },
                fillAnimatedStyle,
              ]}
            />
          </View>
          <Animated.View
            style={[
              styles.thumb,
              {
                backgroundColor: theme.textPrimary,
                borderColor: isAllIn ? theme.accentWarning : theme.accentPrimary,
              },
              thumbAnimatedStyle,
            ]}
          />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: SPACING.xs + 2,
  },
  containerCompact: {
    gap: SPACING.xs,
  },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readoutText: {
    fontVariant: ['tabular-nums'],
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs + 2,
  },
  presetRowCompact: {
    gap: SPACING.xs,
  },
  presetPill: {
    flex: 1,
    minHeight: 32,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  presetPillCompact: {
    minHeight: 30,
  },
  presetLabel: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  trackTouchArea: {
    width: '100%',
    height: 36,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBase: {
    width: '100%',
    height: TRACK_HEIGHT,
    borderRadius: RADII.buttonRadius,
    overflow: 'hidden',
  },
  trackFill: {
    width: '100%',
    height: TRACK_HEIGHT,
    borderRadius: RADII.buttonRadius,
  },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    borderWidth: 3,
  },
});
