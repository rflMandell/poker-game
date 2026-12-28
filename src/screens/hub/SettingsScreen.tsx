import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { PressableScale } from '@components/common';
import type { BotSpeedSetting } from '@ai/types';
import { PLAY_MONEY_DISCLAIMER_EN } from '@economy/houseRules';
import type { MaxSeats } from '@engine/types';
import { usePlayerStore } from '@stores/usePlayerStore';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore, type ReducedMotionMode } from '@stores/useUiStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';
import { HubScreenHeader } from './HubScreenHeader';

export interface SettingsScreenProps {
  onBack?: () => void;
  testID?: string;
}

const REDUCED_MOTION_OPTIONS: readonly { value: ReducedMotionMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

const BOT_SPEED_OPTIONS: readonly { value: BotSpeedSetting; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
  { value: 'instant', label: 'Instant' },
];

const TABLE_SIZE_OPTIONS: readonly { value: MaxSeats; label: string }[] = [
  { value: 2, label: '2-Max' },
  { value: 3, label: '3-Max' },
  { value: 4, label: '4-Max' },
  { value: 5, label: '5-Max' },
  { value: 6, label: '6-Max' },
];

function ChevronRight({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
      <Path
        d="M6 3L11 8L6 13"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

interface ToggleRowProps {
  label: string;
  description: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  testID: string;
  isFirst?: boolean;
}

function ToggleRow({
  label,
  description,
  value,
  onValueChange,
  testID,
  isFirst = false,
}: ToggleRowProps) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.row,
        !isFirst ? { borderTopWidth: 1, borderTopColor: theme.borderSubtle } : null,
      ]}
    >
      <View style={styles.rowTextGroup}>
        <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>{label}</Text>
        <Text style={[styles.rowDescription, { color: theme.textSecondary }]}>{description}</Text>
      </View>
      <Switch
        testID={testID}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: theme.bgElevated, true: theme.accentPrimary }}
        thumbColor={value ? theme.bgPrimary : theme.textSecondary}
      />
    </View>
  );
}

interface SegmentedRowProps<T extends string | number> {
  label: string;
  description: string;
  options: readonly { value: T; label: string }[];
  selectedValue: T;
  onSelect: (value: T) => void;
  reducedMotion: boolean;
  testIDPrefix: string;
}

function SegmentedRow<T extends string | number>({
  label,
  description,
  options,
  selectedValue,
  onSelect,
  reducedMotion,
  testIDPrefix,
}: SegmentedRowProps<T>) {
  const { theme } = useTheme();
  return (
    <View
      style={[styles.segmentedBlock, { borderTopWidth: 1, borderTopColor: theme.borderSubtle }]}
    >
      <View style={styles.rowTextGroup}>
        <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>{label}</Text>
        <Text style={[styles.rowDescription, { color: theme.textSecondary }]}>{description}</Text>
      </View>
      <View
        style={[
          styles.segmentTrack,
          {
            backgroundColor: theme.bgElevated,
            borderColor: theme.borderSubtle,
          },
        ]}
      >
        {options.map((opt) => {
          const isSelected = opt.value === selectedValue;
          return (
            <PressableScale
              key={String(opt.value)}
              testID={`${testIDPrefix}-${String(opt.value)}`}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${opt.label}${isSelected ? ', selected' : ''}`}
              reducedMotion={reducedMotion}
              onPress={() => onSelect(opt.value)}
              style={[
                styles.segmentOption,
                isSelected ? { backgroundColor: theme.accentPrimary } : null,
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.segmentOptionText,
                  {
                    color: isSelected ? theme.bgPrimary : theme.textSecondary,
                    fontWeight: isSelected ? '700' : '600',
                  },
                ]}
              >
                {opt.label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export function SettingsScreen({ onBack, testID }: SettingsScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useUiStore((s) => s.goBack);
  const navigate = useUiStore((s) => s.navigate);
  const showToast = useUiStore((s) => s.showToast);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);

  const profile = usePlayerStore((s) => s.profile);
  const setUsername = usePlayerStore((s) => s.setUsername);
  const syncStatus = usePlayerStore((s) => s.syncStatus);
  const syncError = usePlayerStore((s) => s.syncError);
  const linkCloudSync = usePlayerStore((s) => s.linkCloudSync);
  const runCloudSync = usePlayerStore((s) => s.runCloudSync);
  const unlinkCloudSync = usePlayerStore((s) => s.unlinkCloudSync);
  const restoreMembership = usePlayerStore((s) => s.restoreMembership);

  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const hapticsEnabled = useSettingsStore((s) => s.hapticsEnabled);
  const fourColorDeck = useSettingsStore((s) => s.fourColorDeck);
  const autoMuckEnabled = useSettingsStore((s) => s.autoMuckEnabled);
  const showHandStrengthBadge = useSettingsStore((s) => s.showHandStrengthBadge);
  const privacyDiagnosticsOptIn = useSettingsStore((s) => s.privacyDiagnosticsOptIn);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const botSpeed = useSettingsStore((s) => s.botSpeed);
  const defaultTableSize = useSettingsStore((s) => s.defaultTableSize);

  const setSoundEnabled = useSettingsStore((s) => s.setSoundEnabled);
  const setHapticsEnabled = useSettingsStore((s) => s.setHapticsEnabled);
  const setFourColorDeck = useSettingsStore((s) => s.setFourColorDeck);
  const setAutoMuckEnabled = useSettingsStore((s) => s.setAutoMuckEnabled);
  const setShowHandStrengthBadge = useSettingsStore((s) => s.setShowHandStrengthBadge);
  const setPrivacyDiagnosticsOptIn = useSettingsStore((s) => s.setPrivacyDiagnosticsOptIn);
  const setReducedMotionMode = useSettingsStore((s) => s.setReducedMotionMode);
  const setBotSpeed = useSettingsStore((s) => s.setBotSpeed);
  const setDefaultTableSize = useSettingsStore((s) => s.setDefaultTableSize);

  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const currentUsername = profile?.username ?? 'Guest';
  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState(currentUsername);

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    goBack();
  }, [onBack, goBack]);

  const handleStartEdit = useCallback(() => {
    setUsernameDraft(currentUsername);
    setEditingUsername(true);
  }, [currentUsername]);

  const handleCancelEdit = useCallback(() => {
    setUsernameDraft(currentUsername);
    setEditingUsername(false);
  }, [currentUsername]);

  const handleSaveUsername = useCallback(() => {
    const saved = setUsername(usernameDraft);
    setUsernameDraft(saved);
    setEditingUsername(false);
    showToast(`Display name updated to ${saved}`);
  }, [setUsername, usernameDraft, showToast]);

  const isCloudLinked = syncStatus !== 'unlinked' && Boolean(profile?.cloudProvider);

  const syncStatusLabel = (() => {
    switch (syncStatus) {
      case 'unlinked':
        return 'Not Linked';
      case 'syncing':
        return 'Syncing...';
      case 'synced':
        return 'Synced';
      case 'conflict':
        return 'Conflict';
      case 'error':
        return 'Sync Error';
      case 'idle':
      default:
        return isCloudLinked ? 'Linked' : 'Not Linked';
    }
  })();

  const syncDescription = (() => {
    if (syncStatus === 'error' && syncError) {
      return syncError;
    }
    if (syncStatus === 'syncing') {
      return 'Syncing your progress safely...';
    }
    if (syncStatus === 'conflict') {
      return 'Tap to resolve chip balance conflict';
    }
    if (syncStatus === 'synced') {
      return 'Backed up to your device cloud account';
    }
    if (isCloudLinked) {
      return 'Tap to sync now';
    }
    return 'Offline Guest • Tap to link cloud backup';
  })();

  const syncBadgeColor =
    syncStatus === 'synced'
      ? theme.accentSuccess
      : syncStatus === 'conflict' || syncStatus === 'error'
        ? theme.accentWarning
        : syncStatus === 'syncing'
          ? theme.accentPrimary
          : theme.textSecondary;

  const handleCloudSyncPress = useCallback(async () => {
    if (syncStatus === 'syncing') {
      return;
    }
    if (!isCloudLinked) {
      const result = await linkCloudSync();
      if (result.status === 'synced') {
        showToast('Cloud Sync linked and synced');
      } else if (result.status === 'error') {
        showToast(result.error ?? 'Could not link Cloud Sync');
      }
      return;
    }

    const result = await runCloudSync();
    if (result.status === 'synced') {
      showToast('Cloud Sync complete');
    } else if (result.status === 'error') {
      showToast(result.error ?? 'Cloud Sync failed');
    }
  }, [isCloudLinked, linkCloudSync, runCloudSync, showToast, syncStatus]);

  const handleUnlinkCloudSync = useCallback(() => {
    unlinkCloudSync();
    showToast('Cloud Sync unlinked');
  }, [unlinkCloudSync, showToast]);

  const handleRestoreMembership = useCallback(async () => {
    const result = await restoreMembership();
    if (result.success && result.active) {
      showToast('Suited Plus membership restored!');
    } else if (result.success) {
      showToast('No active membership found to restore.');
    } else {
      showToast(result.error ?? 'Restore purchases unavailable.');
    }
  }, [restoreMembership, showToast]);

  return (
    <View
      testID={testID ?? 'settings-screen'}
      style={[
        styles.container,
        {
          backgroundColor: theme.bgPrimary,
          paddingTop: insets.top,
        },
      ]}
    >
      <HubScreenHeader title="Settings" onBack={handleBack} />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.xl) + SPACING.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ACCOUNT Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>ACCOUNT</Text>
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <View style={styles.accountBlock}>
              <View style={styles.rowHeader}>
                <View style={styles.rowTextGroup}>
                  <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Username</Text>
                  <Text style={[styles.rowDescription, { color: theme.textSecondary }]}>
                    Local guest display name
                  </Text>
                </View>

                {!editingUsername ? (
                  <View style={styles.usernameDisplayGroup}>
                    <Text
                      testID="settings-username-value"
                      numberOfLines={1}
                      style={[styles.usernameValue, { color: theme.textPrimary }]}
                    >
                      {currentUsername}
                    </Text>
                    <PressableScale
                      testID="settings-edit-username-btn"
                      accessibilityRole="button"
                      accessibilityLabel="Edit username"
                      reducedMotion={reducedMotion}
                      onPress={handleStartEdit}
                      style={[
                        styles.inlinePillButton,
                        {
                          backgroundColor: theme.bgElevated,
                          borderColor: theme.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.inlinePillText, { color: theme.accentPrimary }]}>
                        Edit
                      </Text>
                    </PressableScale>
                  </View>
                ) : null}
              </View>

              {editingUsername ? (
                <View style={styles.editControls}>
                  <TextInput
                    testID="settings-username-input"
                    value={usernameDraft}
                    onChangeText={setUsernameDraft}
                    maxLength={18}
                    autoCapitalize="words"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={handleSaveUsername}
                    placeholder="Enter guest name"
                    placeholderTextColor={theme.textSecondary}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: theme.bgElevated,
                        borderColor: theme.accentPrimary,
                        color: theme.textPrimary,
                      },
                    ]}
                  />
                  <View style={styles.editButtonsRow}>
                    <PressableScale
                      testID="settings-cancel-username-btn"
                      accessibilityRole="button"
                      reducedMotion={reducedMotion}
                      onPress={handleCancelEdit}
                      style={[
                        styles.editActionButton,
                        {
                          backgroundColor: theme.bgElevated,
                          borderColor: theme.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.editActionText, { color: theme.textSecondary }]}>
                        Cancel
                      </Text>
                    </PressableScale>
                    <PressableScale
                      testID="settings-save-username-btn"
                      accessibilityRole="button"
                      reducedMotion={reducedMotion}
                      onPress={handleSaveUsername}
                      style={[
                        styles.editActionButton,
                        {
                          backgroundColor: theme.accentPrimary,
                          borderColor: theme.accentPrimary,
                        },
                      ]}
                    >
                      <Text style={[styles.editActionText, { color: theme.bgPrimary }]}>Save</Text>
                    </PressableScale>
                  </View>
                </View>
              ) : null}
            </View>

            <View style={[styles.cloudSyncBlock, { borderTopWidth: 1, borderTopColor: theme.borderSubtle }]}>
              <PressableScale
                testID="settings-cloud-sync-btn"
                accessibilityRole="button"
                accessibilityLabel={`Cloud Sync, ${syncStatusLabel}`}
                disabled={syncStatus === 'syncing'}
                reducedMotion={reducedMotion}
                onPress={() => void handleCloudSyncPress()}
                style={styles.cloudSyncRow}
              >
                <View style={styles.rowTextGroup}>
                  <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>
                    Cloud Sync (iCloud / Play Games)
                  </Text>
                  <Text style={[styles.rowDescription, { color: theme.textSecondary }]}>
                    {syncDescription}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusChip,
                    {
                      backgroundColor: theme.bgElevated,
                      borderColor:
                        syncStatus === 'synced' || syncStatus === 'syncing'
                          ? syncBadgeColor
                          : theme.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    testID="settings-cloud-sync-status"
                    style={[styles.statusChipText, { color: syncBadgeColor }]}
                  >
                    {syncStatusLabel}
                  </Text>
                </View>
              </PressableScale>

              {isCloudLinked ? (
                <View style={styles.unlinkRow}>
                  <PressableScale
                    testID="settings-cloud-sync-unlink"
                    accessibilityRole="button"
                    accessibilityLabel="Unlink Cloud Sync"
                    reducedMotion={reducedMotion}
                    onPress={handleUnlinkCloudSync}
                    style={[
                      styles.inlinePillButton,
                      {
                        backgroundColor: theme.bgElevated,
                        borderColor: theme.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={[styles.inlinePillText, { color: theme.textSecondary }]}>
                      Unlink
                    </Text>
                  </PressableScale>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {/* GAMEPLAY Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>GAMEPLAY</Text>
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <ToggleRow
              isFirst
              testID="settings-toggle-sound"
              label="Sound Effects"
              description="Card deals, chips, and subtle cues"
              value={soundEnabled}
              onValueChange={setSoundEnabled}
            />
            <ToggleRow
              testID="settings-toggle-haptics"
              label="Haptics"
              description="Tactile feedback on folds, calls, and wins"
              value={hapticsEnabled}
              onValueChange={setHapticsEnabled}
            />
            <ToggleRow
              testID="settings-toggle-four-color"
              label="4-Color Deck"
              description="Blue diamonds and green clubs for clarity"
              value={fourColorDeck}
              onValueChange={setFourColorDeck}
            />
            <ToggleRow
              testID="settings-toggle-auto-muck"
              label="Auto-Muck"
              description="Automatically hide losing hands at showdown"
              value={autoMuckEnabled}
              onValueChange={setAutoMuckEnabled}
            />
            <ToggleRow
              testID="settings-toggle-hand-strength"
              label="Show Hand Strength"
              description="Display your current made hand badge"
              value={showHandStrengthBadge}
              onValueChange={setShowHandStrengthBadge}
            />
            <ToggleRow
              testID="settings-toggle-privacy-diagnostics"
              label="Share Crash Reports & Diagnostics"
              description="Anonymous stability reports under Privacy & Diagnostics"
              value={privacyDiagnosticsOptIn}
              onValueChange={setPrivacyDiagnosticsOptIn}
            />
            <SegmentedRow
              label="Reduced Motion"
              description="Minimize non-essential transitions and springs"
              options={REDUCED_MOTION_OPTIONS}
              selectedValue={reducedMotionMode}
              onSelect={setReducedMotionMode}
              reducedMotion={reducedMotion}
              testIDPrefix="settings-reduced-motion"
            />
            <SegmentedRow
              label="Bot Speed"
              description="Pace of offline opponent decisions"
              options={BOT_SPEED_OPTIONS}
              selectedValue={botSpeed}
              onSelect={setBotSpeed}
              reducedMotion={reducedMotion}
              testIDPrefix="settings-bot-speed"
            />
            <SegmentedRow
              label="Default Table Size"
              description="Preferred seats when opening Table Setup"
              options={TABLE_SIZE_OPTIONS}
              selectedValue={defaultTableSize}
              onSelect={setDefaultTableSize}
              reducedMotion={reducedMotion}
              testIDPrefix="settings-table-size"
            />
          </View>
        </View>

        {/* SUPPORT & INFO Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>SUPPORT & INFO</Text>
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <PressableScale
              testID="settings-nav-house-rules"
              accessibilityRole="button"
              accessibilityLabel="Open House Rules"
              reducedMotion={reducedMotion}
              onPress={() => navigate('houseRules')}
              style={styles.navRow}
            >
              <View style={styles.rowTextGroup}>
                <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>House Rules</Text>
                <Text style={[styles.rowDescription, { color: theme.textSecondary }]}>
                  Table rules, optional flags, and blind schedule
                </Text>
              </View>
              <ChevronRight color={theme.textSecondary} />
            </PressableScale>

            <PressableScale
              testID="settings-nav-hand-rankings"
              accessibilityRole="button"
              accessibilityLabel="Open Hand Rankings"
              reducedMotion={reducedMotion}
              onPress={() => navigate('handRankings')}
              style={[styles.navRow, { borderTopWidth: 1, borderTopColor: theme.borderSubtle }]}
            >
              <View style={styles.rowTextGroup}>
                <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>Hand Rankings</Text>
                <Text style={[styles.rowDescription, { color: theme.textSecondary }]}>
                  Royal Flush through High Card visual reference
                </Text>
              </View>
              <ChevronRight color={theme.textSecondary} />
            </PressableScale>

            <PressableScale
              testID="settings-restore-membership"
              accessibilityRole="button"
              accessibilityLabel="Restore Purchases (Membership)"
              reducedMotion={reducedMotion}
              onPress={() => void handleRestoreMembership()}
              style={[styles.navRow, { borderTopWidth: 1, borderTopColor: theme.borderSubtle }]}
            >
              <View style={styles.rowTextGroup}>
                <Text style={[styles.rowLabel, { color: theme.textPrimary }]}>
                  Restore Purchases (Membership)
                </Text>
                <Text style={[styles.rowDescription, { color: theme.textSecondary }]}>
                  Re-sync Suited Plus status with your store account
                </Text>
              </View>
              <ChevronRight color={theme.textSecondary} />
            </PressableScale>
          </View>
        </View>

        {/* Play Money Legal Disclaimer */}
        <View
          style={[
            styles.disclaimerCard,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Text style={[styles.disclaimerTitle, { color: theme.textPrimary }]}>
            Play Money Only
          </Text>
          <Text style={[styles.disclaimerText, { color: theme.textSecondary }]}>
            {PLAY_MONEY_DISCLAIMER_EN}
          </Text>
        </View>

        <Text style={[styles.footerVersion, { color: theme.textSecondary }]}>
          Suited Poker v1.0.0
        </Text>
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
    gap: SPACING.xl,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionHeader: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.9,
    paddingHorizontal: SPACING.xs,
  },
  card: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accountBlock: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  usernameDisplayGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    maxWidth: '58%',
  },
  usernameValue: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    fontWeight: '700',
  },
  inlinePillButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 5,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  inlinePillText: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
  },
  editControls: {
    gap: SPACING.sm,
  },
  textInput: {
    borderRadius: RADII.cardMiniRadius,
    borderWidth: 1.5,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: TYPOGRAPHY.body.fontSize,
    fontWeight: '600',
  },
  editButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
  },
  editActionButton: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: 8,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    minWidth: 76,
    alignItems: 'center',
  },
  editActionText: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  cloudSyncBlock: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
  },
  cloudSyncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  unlinkRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md + 2,
    gap: SPACING.md,
  },
  rowTextGroup: {
    flex: 1,
    gap: 2,
  },
  rowLabel: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 20,
    fontWeight: '600',
  },
  rowDescription: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 16,
    fontWeight: '500',
  },
  statusChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  statusChipText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  segmentedBlock: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
  },
  segmentTrack: {
    flexDirection: 'row',
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  segmentOption: {
    flex: 1,
    borderRadius: RADII.buttonRadius,
    paddingVertical: 7,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOptionText: {
    fontSize: 12,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  disclaimerCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  disclaimerTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700',
  },
  disclaimerText: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 18,
    fontWeight: '500',
  },
  footerVersion: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: TYPOGRAPHY.caption.lineHeight,
    fontWeight: '600',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
