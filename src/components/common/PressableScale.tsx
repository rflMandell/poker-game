import { type ReactNode, useCallback } from 'react';
import {
  Pressable,
  type GestureResponderEvent,
  type Insets,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressableScaleProps {
  readonly onPress?: () => void;
  readonly disabled?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly hitSlop?: number | Insets;
  readonly accessibilityLabel?: string;
  readonly accessibilityRole?: 'button' | 'tab' | 'menuitem' | 'checkbox';
  readonly testID?: string;
  readonly reducedMotion?: boolean;
  readonly children: ReactNode;
}

const PRESS_IN_DURATION_MS = 90;
const PRESS_OUT_DURATION_MS = 140;
const REDUCED_MOTION_DURATION_MS = 120;
const PRESSED_SCALE = 0.95;
const REDUCED_PRESSED_OPACITY = 0.72;

export function PressableScale({
  onPress,
  disabled = false,
  style,
  hitSlop,
  accessibilityLabel,
  accessibilityRole = 'button',
  testID,
  reducedMotion = false,
  children,
}: PressableScaleProps) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const handlePressIn = useCallback(
    (_event: GestureResponderEvent) => {
      if (disabled) return;
      if (reducedMotion) {
        scale.value = 1;
        opacity.value = withTiming(REDUCED_PRESSED_OPACITY, {
          duration: REDUCED_MOTION_DURATION_MS,
          easing: Easing.out(Easing.quad),
        });
      } else {
        opacity.value = 1;
        scale.value = withTiming(PRESSED_SCALE, {
          duration: PRESS_IN_DURATION_MS,
          easing: Easing.out(Easing.quad),
        });
      }
    },
    [disabled, opacity, reducedMotion, scale],
  );

  const handlePressOut = useCallback(
    (_event: GestureResponderEvent) => {
      if (reducedMotion) {
        opacity.value = withTiming(1, {
          duration: REDUCED_MOTION_DURATION_MS,
          easing: Easing.out(Easing.quad),
        });
      } else {
        scale.value = withTiming(1, {
          duration: PRESS_OUT_DURATION_MS,
          easing: Easing.out(Easing.cubic),
        });
      }
    },
    [opacity, reducedMotion, scale],
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <AnimatedPressable
      onPress={disabled ? undefined : onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      testID={testID}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
