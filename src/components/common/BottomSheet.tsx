import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme';

export interface BottomSheetProps {
  readonly visible: boolean;
  readonly title?: string;
  readonly subtitle?: string;
  readonly onClose: () => void;
  readonly reducedMotion?: boolean;
  readonly maxHeightRatio?: number;
  readonly testID?: string;
  readonly children: ReactNode;
}

const BACKDROP_COLOR = 'rgba(0,0,0,0.65)';
const REDUCED_FADE_MS = 120;
const DISMISS_DISTANCE_PX = 96;
const DISMISS_VELOCITY_PX = 760;

export function BottomSheet({
  visible,
  title,
  subtitle,
  onClose,
  reducedMotion = false,
  maxHeightRatio = 0.85,
  testID,
  children,
}: BottomSheetProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);

  const offscreenY = Math.max(420, Math.round(windowHeight * maxHeightRatio));
  const translateY = useSharedValue(reducedMotion ? 0 : offscreenY);
  const backdropOpacity = useSharedValue(0);
  const sheetOpacity = useSharedValue(0);

  const finishClose = useCallback(() => {
    setMounted(false);
  }, []);

  const requestClose = useCallback(() => {
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (reducedMotion) {
        translateY.value = 0;
        backdropOpacity.value = withTiming(1, { duration: REDUCED_FADE_MS });
        sheetOpacity.value = withTiming(1, { duration: REDUCED_FADE_MS });
      } else {
        sheetOpacity.value = 1;
        translateY.value = offscreenY;
        backdropOpacity.value = withTiming(1, {
          duration: 200,
          easing: Easing.out(Easing.quad),
        });
        translateY.value = withSpring(0, {
          damping: 26,
          stiffness: 280,
          mass: 0.9,
          overshootClamping: true,
        });
      }
    } else if (mounted) {
      if (reducedMotion) {
        backdropOpacity.value = withTiming(0, { duration: REDUCED_FADE_MS });
        sheetOpacity.value = withTiming(0, { duration: REDUCED_FADE_MS }, (finished) => {
          if (finished) {
            runOnJS(finishClose)();
          }
        });
      } else {
        backdropOpacity.value = withTiming(0, {
          duration: 180,
          easing: Easing.in(Easing.quad),
        });
        translateY.value = withTiming(
          offscreenY,
          { duration: 220, easing: Easing.in(Easing.cubic) },
          (finished) => {
            if (finished) {
              runOnJS(finishClose)();
            }
          },
        );
      }
    }
  }, [
    backdropOpacity,
    finishClose,
    mounted,
    offscreenY,
    reducedMotion,
    sheetOpacity,
    translateY,
    visible,
  ]);

  const panGesture = Gesture.Pan()
    .enabled(!reducedMotion)
    .onUpdate((event) => {
      if (event.translationY > 0) {
        translateY.value = event.translationY;
        const progress = Math.min(1, event.translationY / offscreenY);
        backdropOpacity.value = 1 - progress * 0.7;
      } else {
        // Gentle resistance when dragging upward past resting anchor.
        translateY.value = event.translationY * 0.14;
      }
    })
    .onEnd((event) => {
      const shouldDismiss =
        event.translationY > DISMISS_DISTANCE_PX || event.velocityY > DISMISS_VELOCITY_PX;
      if (shouldDismiss) {
        backdropOpacity.value = withTiming(0, { duration: 160 });
        translateY.value = withSpring(
          offscreenY,
          {
            velocity: Math.max(400, event.velocityY),
            damping: 32,
            stiffness: 260,
            overshootClamping: true,
          },
          (finished) => {
            if (finished) {
              runOnJS(requestClose)();
            }
          },
        );
      } else {
        backdropOpacity.value = withTiming(1, { duration: 150 });
        translateY.value = withSpring(0, {
          velocity: event.velocityY,
          damping: 26,
          stiffness: 300,
          overshootClamping: true,
        });
      }
    });

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    opacity: sheetOpacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  if (!mounted) {
    return null;
  }

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close sheet"
          />
        </Animated.View>

        <Animated.View
          testID={testID}
          style={[
            styles.sheet,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
              maxHeight: Math.round(windowHeight * maxHeightRatio),
              paddingBottom: Math.max(SPACING.xl, insets.bottom + SPACING.md),
            },
            sheetStyle,
          ]}
        >
          <GestureDetector gesture={panGesture}>
            <View style={styles.headerGestureArea}>
              <View style={styles.handleWrap}>
                <View style={[styles.handle, { backgroundColor: theme.borderSubtle }]} />
              </View>

              {(title !== undefined || subtitle !== undefined) && (
                <View style={styles.headerRow}>
                  <View style={styles.titleBlock}>
                    {title !== undefined && (
                      <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]} numberOfLines={1}>
                        {title}
                      </Text>
                    )}
                    {subtitle !== undefined && (
                      <Text
                        style={[
                          TYPOGRAPHY.caption,
                          styles.subtitle,
                          { color: theme.textSecondary },
                        ]}
                        numberOfLines={2}
                      >
                        {subtitle}
                      </Text>
                    )}
                  </View>

                  <Pressable
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                    hitSlop={4}
                    style={[
                      styles.closeButton,
                      {
                        backgroundColor: theme.bgElevated,
                        borderColor: theme.borderSubtle,
                      },
                    ]}
                  >
                    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
                      <Path
                        d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
                        stroke={theme.textSecondary}
                        strokeWidth={2}
                        strokeLinecap="round"
                      />
                    </Svg>
                  </Pressable>
                </View>
              )}
            </View>
          </GestureDetector>

          <View style={styles.content}>{children}</View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: BACKDROP_COLOR,
  },
  sheet: {
    borderTopLeftRadius: RADII.modalRadius,
    borderTopRightRadius: RADII.modalRadius,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: SPACING.lg,
    overflow: 'hidden',
  },
  headerGestureArea: {
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  handleWrap: {
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: RADII.buttonRadius,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
    gap: SPACING.md,
  },
  titleBlock: {
    flex: 1,
  },
  subtitle: {
    marginTop: 2,
  },
  closeButton: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexShrink: 1,
  },
});
