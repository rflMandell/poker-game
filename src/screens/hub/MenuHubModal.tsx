import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@components/common';
import { HubGrid2x4 } from '@components/hub';
import { getDailyBonusStatus, getFreeReloadStatus } from '@economy/walletRules';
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
  const openPhase2Preview = useUiStore((s) => s.openPhase2Preview);
  const closeModal = useUiStore((s) => s.closeModal);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const lastDailyBonusAt = usePlayerStore((s) => s.lastDailyBonusAt);
  const dailyBonusStreak = usePlayerStore((s) => s.dailyBonusStreak);
  const lastFreeRefillAt = usePlayerStore((s) => s.lastFreeRefillAt);

  const visible = visibleProp ?? modal === 'menuHub';

  const hasClaimableReward = useMemo(() => {
    const now = Date.now();
    const daily = getDailyBonusStatus(lastDailyBonusAt, dailyBonusStreak, now);
    if (daily.canClaim) {
      return true;
    }
    const freeReload = getFreeReloadStatus(lastFreeRefillAt, now);
    return freeReload.canClaim;
  }, [lastDailyBonusAt, dailyBonusStreak, lastFreeRefillAt, visible]);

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
        case 'themes':
          navigate('themes');
          return;
        case 'settings':
          navigate('settings');
          return;
        case 'wheel':
        case 'faces':
        case 'backs':
        case 'chips':
        case 'membership':
          openPhase2Preview(id);
          return;
      }
    },
    [navigate, openPhase2Preview],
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
