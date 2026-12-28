import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@components/common';
import { HubGrid2x4 } from '@components/hub';
import type { HubItemId } from '@economy/types';
import { usePlayerStore } from '@stores/usePlayerStore';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

export interface MenuHubModalProps {
  visible?: boolean;
  onClose?: () => void;
  testID?: string;
}

export function MenuHubModal({ visible: visibleProp, onClose, testID }: MenuHubModalProps) {
  const { theme } = useTheme();
  const modal = useUiStore((s) => s.modal);
  const navigate = useUiStore((s) => s.navigate);
  const closeModal = useUiStore((s) => s.closeModal);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const lastDailyBonusAt = usePlayerStore((s) => s.lastDailyBonusAt);
  const dailyBonusStreak = usePlayerStore((s) => s.dailyBonusStreak);
  const lastFreeRefillAt = usePlayerStore((s) => s.lastFreeRefillAt);
  const lastWheelSpinAt = usePlayerStore((s) => s.lastWheelSpinAt);
  const wheelBonusSpinsUsed = usePlayerStore((s) => s.wheelBonusSpinsUsed);
  const wheelBonusSpinDateKey = usePlayerStore((s) => s.wheelBonusSpinDateKey);
  const seasonProgress = usePlayerStore((s) => s.seasonProgress);
  const missions = usePlayerStore((s) => s.missions);
  const achievements = usePlayerStore((s) => s.achievements);
  const checkClaimableReward = usePlayerStore((s) => s.hasClaimableReward);
  const checkClaimableWheelSpin = usePlayerStore((s) => s.hasClaimableWheelSpin);

  const visible = visibleProp ?? modal === 'menuHub';

  const hasClaimableReward = useMemo(() => {
    return checkClaimableReward(Date.now());
  }, [
    checkClaimableReward,
    lastDailyBonusAt,
    dailyBonusStreak,
    lastFreeRefillAt,
    lastWheelSpinAt,
    seasonProgress,
    missions,
    achievements,
    visible,
  ]);

  const hasWheelSpin = useMemo(() => {
    return checkClaimableWheelSpin(Date.now());
  }, [checkClaimableWheelSpin, lastWheelSpinAt, wheelBonusSpinsUsed, wheelBonusSpinDateKey, visible]);

  const handleClose = useCallback(() => {
    if (onClose) {
      onClose();
      return;
    }
    closeModal();
  }, [onClose, closeModal]);

  const handleSelectItem = useCallback(
    (id: HubItemId) => {
      switch (id) {
        case 'rewards':
          navigate('rewards');
          return;
        case 'wheel':
          navigate('wheel');
          return;
        case 'faces':
          navigate('faces');
          return;
        case 'backs':
          navigate('backs');
          return;
        case 'themes':
          navigate('themes');
          return;
        case 'chips':
          navigate('chips');
          return;
        case 'membership':
          navigate('membership');
          return;
        case 'settings':
          navigate('settings');
          return;
      }
    },
    [navigate],
  );

  return (
    <BottomSheet
      visible={visible}
      title="Menu"
      subtitle="Play Money Only"
      onClose={handleClose}
      reducedMotion={reducedMotion}
      testID={testID ?? 'menu-hub-modal'}
    >
      <View style={styles.content}>
        <HubGrid2x4
          hasClaimableReward={hasClaimableReward}
          hasWheelSpin={hasWheelSpin}
          onSelectItem={handleSelectItem}
          testID="menu-hub-grid"
        />
        <Text style={[styles.footnote, { color: theme.textSecondary }]}>
          Zero real-money chip sales. Offline ready.
        </Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    gap: SPACING.lg,
  },
  footnote: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: TYPOGRAPHY.caption.lineHeight,
    fontWeight: TYPOGRAPHY.caption.fontWeight,
    textAlign: 'center',
  },
});
