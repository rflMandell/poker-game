import React, { type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PressableScale } from '@components/common';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

export interface HubScreenHeaderProps {
  title: string;
  onBack: () => void;
  rightSlot?: ReactNode;
  backTestID?: string;
}

export function HubScreenHeader({ title, onBack, rightSlot, backTestID }: HubScreenHeaderProps) {
  const { theme } = useTheme();
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  return (
    <View
      style={[
        styles.header,
        {
          borderBottomColor: theme.borderSubtle,
        },
      ]}
    >
      <PressableScale
        testID={backTestID ?? 'hub-back-button'}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        reducedMotion={reducedMotion}
        onPress={onBack}
        style={[
          styles.backButton,
          {
            backgroundColor: theme.bgElevated,
            borderColor: theme.borderSubtle,
          },
        ]}
      >
        <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
          <Path
            d="M10 3L5 8L10 13"
            stroke={theme.textPrimary}
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <Text style={[styles.backText, { color: theme.textPrimary }]}>Back</Text>
      </PressableScale>

      <Text numberOfLines={1} style={[styles.title, { color: theme.textPrimary }]}>
        {title}
      </Text>

      <View style={styles.rightSlot}>{rightSlot}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    gap: SPACING.sm,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: SPACING.md,
    paddingVertical: 7,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    minWidth: 74,
  },
  backText: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: TYPOGRAPHY.h2.fontSize,
    lineHeight: TYPOGRAPHY.h2.lineHeight,
    fontWeight: TYPOGRAPHY.h2.fontWeight,
    letterSpacing: TYPOGRAPHY.h2.letterSpacing,
  },
  rightSlot: {
    minWidth: 74,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
