import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { getEffectiveReducedMotion, useSettingsStore, useUiStore } from '@stores/index';
import { SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

export interface SplashScreenProps {
  readonly reducedMotion?: boolean;
  readonly testID?: string;
}

const FADE_DURATION_MS = 250;

export function SplashScreen({
  reducedMotion: reducedMotionProp,
  testID = 'splash-screen',
}: SplashScreenProps) {
  const { theme } = useTheme();
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion =
    reducedMotionProp ?? getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const opacity = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      return;
    }
    opacity.value = withTiming(1, { duration: FADE_DURATION_MS });
  }, [opacity, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View testID={testID} style={[styles.container, { backgroundColor: theme.bgPrimary }]}>
      <Animated.View style={[styles.centerBlock, animatedStyle]}>
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={[styles.spadeGlyph, { color: theme.textPrimary }]}
        >
          {'\u2660'}
        </Text>
        <Text style={[styles.title, { color: theme.textPrimary }]}>Suited Poker</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          NO-LIMIT TEXAS HOLD&#39;EM
        </Text>
      </Animated.View>

      <Animated.View style={[styles.footer, animatedStyle]}>
        <Text style={[styles.version, { color: theme.textSecondary }]}>v1.0.0</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  centerBlock: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  spadeGlyph: {
    fontSize: 64,
    lineHeight: 72,
    fontWeight: '700',
    marginBottom: SPACING.md,
  },
  title: {
    ...TYPOGRAPHY.display,
    textAlign: 'center',
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    letterSpacing: 2,
    marginTop: SPACING.sm,
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: SPACING['2xl'],
    alignItems: 'center',
  },
  version: {
    ...TYPOGRAPHY.caption,
    fontVariant: ['tabular-nums'],
    opacity: 0.75,
  },
});
