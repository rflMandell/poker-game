import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet, PressableScale } from '@components/common';
import { computeLevelProgress, formatChips } from '@economy/walletRules';
import {
  getEffectiveReducedMotion,
  usePlayerStore,
  useSettingsStore,
  useUiStore,
} from '@stores/index';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

const DEFAULT_USERNAME = 'bubbly_cosmos';

function deriveInitials(name: string): string {
  const parts = name.split(/[_\s]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.charAt(0) ?? ''}${parts[1]?.charAt(0) ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'SP';
}

export interface ProfileModalProps {
  readonly testID?: string;
}

export function ProfileModal({ testID = 'profile-modal' }: ProfileModalProps) {
  const { theme } = useTheme();

  const modal = useUiStore((s) => s.modal);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const closeModal = useUiStore((s) => s.closeModal);

  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const profile = usePlayerStore((s) => s.profile);
  const setUsername = usePlayerStore((s) => s.setUsername);

  const visible = modal === 'profile';
  const currentUsername = profile?.username ?? DEFAULT_USERNAME;

  const [draftName, setDraftName] = useState<string>(currentUsername);
  const [savedFeedback, setSavedFeedback] = useState<boolean>(false);

  useEffect(() => {
    if (!visible) return;
    setDraftName(currentUsername);
    setSavedFeedback(false);
  }, [currentUsername, visible]);

  const levelProgress = useMemo(() => computeLevelProgress(profile?.xp ?? 0), [profile?.xp]);

  const handsPlayed = profile?.handsPlayed ?? 0;
  const handsWon = profile?.handsWon ?? 0;
  const winRate = handsPlayed > 0 ? `${Math.round((handsWon / handsPlayed) * 100)}%` : '0%';
  const biggestPot = profile?.biggestPot ?? 0;
  const bestHand = profile?.bestHandCategory ?? '\u2014';
  const tournamentsWon = profile?.tournamentsWon ?? 0;
  const currentStreak = profile?.currentWinStreak ?? 0;
  const initials = deriveInitials(currentUsername);

  const handleSaveName = () => {
    const saved = setUsername(draftName);
    setDraftName(saved);
    setSavedFeedback(true);
  };

  return (
    <BottomSheet
      visible={visible}
      title="Profile"
      onClose={closeModal}
      reducedMotion={reducedMotion}
      testID={testID}
    >
      <View style={styles.content}>
        {/* Identity Header */}
        <View style={styles.identityRow}>
          <View
            style={[
              styles.avatar,
              {
                backgroundColor: theme.accentPrimary,
              },
            ]}
          >
            <Text style={[styles.avatarText, { color: theme.bgPrimary }]}>{initials}</Text>
          </View>

          <View style={styles.identityMeta}>
            <Text style={[styles.displayName, { color: theme.textPrimary }]}>
              {currentUsername}
            </Text>
            <Text style={[styles.levelSubtitle, { color: theme.textSecondary }]}>
              Level {levelProgress.level} {'\u2022'} {formatChips(levelProgress.totalXp)} XP
            </Text>
          </View>
        </View>

        {/* Editable Local Username */}
        <View style={styles.nameEditor}>
          <TextInput
            testID="profile-username-input"
            value={draftName}
            onChangeText={(text) => {
              setDraftName(text);
              if (savedFeedback) setSavedFeedback(false);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            placeholder={DEFAULT_USERNAME}
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.input,
              {
                backgroundColor: theme.bgPrimary,
                borderColor: theme.borderSubtle,
                color: theme.textPrimary,
              },
            ]}
          />
          <PressableScale
            testID="profile-save-username"
            onPress={handleSaveName}
            reducedMotion={reducedMotion}
            style={[styles.saveBtn, { backgroundColor: theme.accentPrimary }]}
          >
            <Text style={[styles.saveBtnText, { color: theme.bgPrimary }]}>
              {savedFeedback ? 'Saved' : 'Save'}
            </Text>
          </PressableScale>
        </View>

        {/* Basic Stats Grid (zero pro HUD metrics) */}
        <View style={styles.statsSection}>
          <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>STATS</Text>

          <View style={styles.statsGrid}>
            <View
              style={[
                styles.statCard,
                {
                  backgroundColor: theme.bgPrimary,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Hands Played</Text>
              <Text style={[styles.statValue, { color: theme.textPrimary }]}>
                {formatChips(handsPlayed)}
              </Text>
            </View>

            <View
              style={[
                styles.statCard,
                {
                  backgroundColor: theme.bgPrimary,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Hands Won</Text>
              <Text style={[styles.statValue, { color: theme.textPrimary }]}>
                {formatChips(handsWon)}
              </Text>
            </View>

            <View
              style={[
                styles.statCard,
                {
                  backgroundColor: theme.bgPrimary,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Win Rate</Text>
              <Text style={[styles.statValue, { color: theme.textPrimary }]}>{winRate}</Text>
            </View>

            <View
              style={[
                styles.statCard,
                {
                  backgroundColor: theme.bgPrimary,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Biggest Pot</Text>
              <Text style={[styles.statValue, { color: theme.textPrimary }]}>
                {formatChips(biggestPot)}
              </Text>
            </View>

            <View
              style={[
                styles.statCard,
                {
                  backgroundColor: theme.bgPrimary,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Best Hand</Text>
              <Text numberOfLines={1} style={[styles.statValueSmall, { color: theme.textPrimary }]}>
                {bestHand}
              </Text>
            </View>

            <View
              style={[
                styles.statCard,
                {
                  backgroundColor: theme.bgPrimary,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Tourneys Won</Text>
              <Text style={[styles.statValue, { color: theme.textPrimary }]}>
                {formatChips(tournamentsWon)}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.streakCard,
              {
                backgroundColor: theme.bgPrimary,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Current Streak</Text>
            <Text style={[styles.statValue, { color: theme.textPrimary }]}>
              {formatChips(currentStreak)}
            </Text>
          </View>
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: SPACING.lg,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: RADII.tileRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
  },
  identityMeta: {
    flex: 1,
    gap: 2,
  },
  displayName: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
  },
  levelSubtitle: {
    ...TYPOGRAPHY.caption,
    fontVariant: ['tabular-nums'],
  },
  nameEditor: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  input: {
    flex: 1,
    height: 44,
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    ...TYPOGRAPHY.body,
  },
  saveBtn: {
    minWidth: 80,
    height: 44,
    borderRadius: RADII.tileRadius,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
  },
  statsSection: {
    gap: SPACING.sm,
  },
  sectionLabel: {
    ...TYPOGRAPHY.caption,
    letterSpacing: 1.2,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  statCard: {
    width: '48.5%',
    flexGrow: 1,
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  streakCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.md,
  },
  statLabel: {
    ...TYPOGRAPHY.caption,
  },
  statValue: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statValueSmall: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
  },
});
