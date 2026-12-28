import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BottomSheet, PressableScale } from '@components/common';
import { formatChips } from '@economy/walletRules';
import { usePlayerStore } from '@stores/usePlayerStore';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

export interface SyncConflictModalProps {
  visible?: boolean;
  onClose?: () => void;
  testID?: string;
}

function formatTimestamp(epochMs: number): string {
  const date = new Date(epochMs);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function SyncConflictModal({ visible: visibleProp, onClose, testID }: SyncConflictModalProps) {
  const { theme } = useTheme();
  const modal = useUiStore((s) => s.modal);
  const closeModal = useUiStore((s) => s.closeModal);
  const showToast = useUiStore((s) => s.showToast);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const conflict = usePlayerStore((s) => s.pendingSyncConflict);
  const resolveSyncConflictChoice = usePlayerStore((s) => s.resolveSyncConflictChoice);

  const [isResolving, setIsResolving] = useState(false);

  const visible = visibleProp ?? (modal === 'syncConflict' && conflict !== null);

  const handleClose = useCallback(() => {
    if (onClose) {
      onClose();
      return;
    }
    closeModal();
  }, [onClose, closeModal]);

  const handleChoose = useCallback(
    async (choice: 'local' | 'remote') => {
      if (isResolving) {
        return;
      }
      setIsResolving(true);
      const result = await resolveSyncConflictChoice(choice);
      setIsResolving(false);

      if (result.status === 'synced') {
        showToast(choice === 'local' ? 'Kept local chip balance' : 'Updated to cloud chip balance');
      } else if (result.error) {
        showToast(result.error);
      }
    },
    [isResolving, resolveSyncConflictChoice, showToast],
  );

  if (!conflict) {
    return null;
  }

  const recommendLocal = conflict.recommendedChoice === 'local';
  const recommendRemote = conflict.recommendedChoice === 'remote';

  return (
    <BottomSheet
      visible={visible}
      title="Cloud Sync Conflict"
      subtitle="Choose which chip balance to keep"
      onClose={handleClose}
      reducedMotion={reducedMotion}
      testID={testID ?? 'sync-conflict-modal'}
    >
      <View style={styles.content}>
        <Text style={[styles.explanation, { color: theme.textSecondary }]}>
          Your cosmetics, achievements, season progress, and stats are automatically merged without
          loss.
        </Text>

        <View style={styles.compareRow}>
          <View
            testID="sync-conflict-local-card"
            style={[
              styles.snapshotCard,
              {
                backgroundColor: theme.bgElevated,
                borderColor: recommendLocal ? theme.accentPrimary : theme.borderSubtle,
                borderWidth: recommendLocal ? 2 : 1,
              },
            ]}
          >
            <View style={styles.cardTopRow}>
              <Text style={[styles.cardLabel, { color: theme.textSecondary }]}>LOCAL</Text>
              {recommendLocal ? (
                <View style={[styles.recBadge, { backgroundColor: theme.accentPrimary }]}>
                  <Text style={[styles.recBadgeText, { color: theme.bgPrimary }]}>Recommended</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.balanceValue, { color: theme.textPrimary }]}>
              {formatChips(conflict.localBalance)}
            </Text>
            <Text style={[styles.timestamp, { color: theme.textSecondary }]}>
              {formatTimestamp(conflict.localUpdatedAt)}
            </Text>
          </View>

          <View
            testID="sync-conflict-remote-card"
            style={[
              styles.snapshotCard,
              {
                backgroundColor: theme.bgElevated,
                borderColor: recommendRemote ? theme.accentPrimary : theme.borderSubtle,
                borderWidth: recommendRemote ? 2 : 1,
              },
            ]}
          >
            <View style={styles.cardTopRow}>
              <Text style={[styles.cardLabel, { color: theme.textSecondary }]}>CLOUD</Text>
              {recommendRemote ? (
                <View style={[styles.recBadge, { backgroundColor: theme.accentPrimary }]}>
                  <Text style={[styles.recBadgeText, { color: theme.bgPrimary }]}>Recommended</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.balanceValue, { color: theme.textPrimary }]}>
              {formatChips(conflict.remoteBalance)}
            </Text>
            <Text style={[styles.timestamp, { color: theme.textSecondary }]}>
              {formatTimestamp(conflict.remoteUpdatedAt)}
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <PressableScale
            testID="sync-conflict-local"
            accessibilityRole="button"
            accessibilityLabel="Keep Local balance"
            disabled={isResolving}
            reducedMotion={reducedMotion}
            onPress={() => void handleChoose('local')}
            style={[
              styles.actionButton,
              {
                backgroundColor: recommendLocal ? theme.accentPrimary : theme.bgElevated,
                borderColor: recommendLocal ? theme.accentPrimary : theme.borderSubtle,
                opacity: isResolving ? 0.7 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.actionButtonText,
                { color: recommendLocal ? theme.bgPrimary : theme.textPrimary },
              ]}
            >
              Keep Local
            </Text>
          </PressableScale>

          <PressableScale
            testID="sync-conflict-remote"
            accessibilityRole="button"
            accessibilityLabel="Use Cloud balance"
            disabled={isResolving}
            reducedMotion={reducedMotion}
            onPress={() => void handleChoose('remote')}
            style={[
              styles.actionButton,
              {
                backgroundColor: recommendRemote ? theme.accentPrimary : theme.bgElevated,
                borderColor: recommendRemote ? theme.accentPrimary : theme.borderSubtle,
                opacity: isResolving ? 0.7 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.actionButtonText,
                { color: recommendRemote ? theme.bgPrimary : theme.textPrimary },
              ]}
            >
              Use Cloud
            </Text>
          </PressableScale>
        </View>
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
  explanation: {
    fontSize: TYPOGRAPHY.body.fontSize - 1,
    lineHeight: 20,
    fontWeight: '500',
  },
  compareRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  snapshotCard: {
    flex: 1,
    borderRadius: RADII.tileRadius,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    minHeight: 18,
  },
  cardLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  recBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADII.buttonRadius,
  },
  recBadgeText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
  },
  balanceValue: {
    fontSize: TYPOGRAPHY.h2.fontSize,
    lineHeight: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  timestamp: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  actionButton: {
    flex: 1,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 20,
    fontWeight: '700',
  },
});
