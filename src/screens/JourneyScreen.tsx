import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@components/common';
import { COMING_SOON_FEATURES } from '@economy/comingSoon';
import { ROOM_LIST, isRoomUnlocked } from '@economy/rooms';
import { LOW_BALANCE_THRESHOLD, computeLevelProgress, formatChips } from '@economy/walletRules';
import type { RoomConfig } from '@economy/types';
import {
  getEffectiveReducedMotion,
  usePlayerStore,
  useSettingsStore,
  useTableStore,
  useUiStore,
} from '@stores/index';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

type JourneyTab = 'rooms' | 'missions';

interface StarterMilestone {
  readonly id: string;
  readonly label: string;
  readonly current: number;
  readonly target: number;
}

export interface JourneyScreenProps {
  readonly testID?: string;
}

export function JourneyScreen({ testID = 'journey-screen' }: JourneyScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<JourneyTab>('rooms');

  const profile = usePlayerStore((s) => s.profile);
  const tableState = useTableStore((s) => s.tableState);
  const activeRoomId = useTableStore((s) => s.roomId);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const goBack = useUiStore((s) => s.goBack);
  const openModal = useUiStore((s) => s.openModal);
  const openTableSetup = useUiStore((s) => s.openTableSetup);

  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);
  const bankroll = profile?.chipBalance ?? 0;

  const levelProgress = useMemo(() => computeLevelProgress(profile?.xp ?? 0), [profile?.xp]);

  const starterMilestones = useMemo<StarterMilestone[]>(
    () => [
      {
        id: 'hands_played',
        label: 'Hands Played',
        current: profile?.handsPlayed ?? 0,
        target: 100,
      },
      {
        id: 'wins',
        label: 'Wins',
        current: profile?.handsWon ?? 0,
        target: 25,
      },
      {
        id: 'tournaments_won',
        label: 'Tournaments Won',
        current: profile?.tournamentsWon ?? 0,
        target: 3,
      },
    ],
    [profile?.handsPlayed, profile?.handsWon, profile?.tournamentsWon],
  );

  const handlePressRoom = (room: RoomConfig, unlocked: boolean) => {
    if (!unlocked) return;
    if (bankroll < LOW_BALANCE_THRESHOLD) {
      openModal('outOfChips');
      return;
    }
    openTableSetup(room.id);
  };

  return (
    <View
      testID={testID}
      style={[
        styles.root,
        {
          backgroundColor: theme.bgPrimary,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.borderSubtle }]}>
        <PressableScale
          testID="journey-back-button"
          accessibilityLabel="Back"
          onPress={goBack}
          reducedMotion={reducedMotion}
          style={[
            styles.headerBtn,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Text style={[styles.headerBtnText, { color: theme.textPrimary }]}>{'\u2039'} Back</Text>
        </PressableScale>

        <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>Journey</Text>

        <PressableScale
          testID="journey-profile-button"
          accessibilityLabel="Open Profile"
          onPress={() => openModal('profile')}
          reducedMotion={reducedMotion}
          style={[
            styles.headerBtn,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Text style={[styles.headerBtnText, { color: theme.textPrimary }]}>Profile</Text>
        </PressableScale>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.xl) + SPACING.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Season Summary Card */}
        <View
          style={[
            styles.seasonCard,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Text style={[styles.seasonEyebrow, { color: theme.textSecondary }]}>
            SEASON 1 {'\u2022'} Offline Track
          </Text>

          <View style={styles.seasonTopRow}>
            <Text style={[styles.seasonLevel, { color: theme.textPrimary }]}>
              Level {levelProgress.level}
            </Text>
            <Text style={[styles.seasonXpText, { color: theme.textSecondary }]}>
              {formatChips(levelProgress.xpIntoLevel)} / {formatChips(levelProgress.xpForNextLevel)}{' '}
              XP
            </Text>
          </View>

          <View style={[styles.progressTrack, { backgroundColor: theme.bgElevated }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: theme.accentPrimary,
                  width: `${Math.max(0, Math.min(100, levelProgress.progressRatio * 100))}%`,
                },
              ]}
            />
          </View>

          <Text style={[styles.bankrollLine, { color: theme.textSecondary }]}>
            Play-money bankroll:{' '}
            <Text style={[styles.bankrollValue, { color: theme.textPrimary }]}>
              {formatChips(bankroll)}
            </Text>
          </Text>
        </View>

        {/* Segmented Control */}
        <View
          style={[
            styles.segmentedBar,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <PressableScale
            testID="journey-tab-rooms"
            accessibilityLabel="Rooms"
            onPress={() => setActiveTab('rooms')}
            reducedMotion={reducedMotion}
            style={[
              styles.segmentTab,
              activeTab === 'rooms' && { backgroundColor: theme.bgElevated },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                {
                  color: activeTab === 'rooms' ? theme.textPrimary : theme.textSecondary,
                },
              ]}
            >
              Rooms
            </Text>
          </PressableScale>

          <PressableScale
            testID="journey-tab-missions"
            accessibilityLabel="Missions and Achievements"
            onPress={() => setActiveTab('missions')}
            reducedMotion={reducedMotion}
            style={[
              styles.segmentTab,
              activeTab === 'missions' && { backgroundColor: theme.bgElevated },
            ]}
          >
            <Text
              style={[
                styles.segmentText,
                {
                  color: activeTab === 'missions' ? theme.textPrimary : theme.textSecondary,
                },
              ]}
            >
              Missions & Achievements
            </Text>
          </PressableScale>
        </View>

        {activeTab === 'rooms' ? (
          <View style={styles.tabBody}>
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>TABLES</Text>

            <View style={styles.cardList}>
              {ROOM_LIST.map((room) => {
                const unlocked = isRoomUnlocked(room, levelProgress.level, bankroll);
                const isActive = tableState !== null && activeRoomId === room.id;
                const statusLabel = !unlocked ? 'Locked' : isActive ? 'Active' : 'Play';

                const statusBg = !unlocked
                  ? theme.bgElevated
                  : isActive
                    ? theme.accentSuccess
                    : theme.accentPrimary;

                const statusTextColor = !unlocked ? theme.textSecondary : theme.bgPrimary;

                return (
                  <PressableScale
                    key={room.id}
                    testID={`room-card-${room.id}`}
                    accessibilityLabel={`${room.nameEn}, ${statusLabel}`}
                    disabled={!unlocked}
                    onPress={() => handlePressRoom(room, unlocked)}
                    reducedMotion={reducedMotion}
                    style={[
                      styles.roomCard,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: isActive ? theme.accentSuccess : theme.borderSubtle,
                        opacity: unlocked ? 1 : 0.72,
                      },
                    ]}
                  >
                    <View style={styles.roomTopRow}>
                      <View style={styles.roomTitleCol}>
                        <Text style={[styles.roomName, { color: theme.textPrimary }]}>
                          {room.nameEn}
                        </Text>
                        <Text style={[styles.roomMeta, { color: theme.textSecondary }]}>
                          Blinds {formatChips(room.smallBlind, true)}/
                          {formatChips(room.bigBlind, true)} {'\u2022'} Min{' '}
                          {formatChips(room.minBuyIn, true)} {'\u2022'} {room.aiDifficulty}
                        </Text>
                      </View>

                      <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
                        <Text style={[styles.statusPillText, { color: statusTextColor }]}>
                          {statusLabel}
                        </Text>
                      </View>
                    </View>

                    <Text
                      style={[
                        styles.unlockText,
                        { color: unlocked ? theme.textSecondary : theme.accentWarning },
                      ]}
                    >
                      {room.unlockLevel === 0 && room.unlockBankroll === 0
                        ? 'Starting table • Always unlocked'
                        : `Level ${room.unlockLevel} or ${formatChips(room.unlockBankroll)} chips`}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>

            <Text
              style={[styles.sectionLabel, styles.moreGamesLabel, { color: theme.textSecondary }]}
            >
              MORE GAMES
            </Text>

            <View style={styles.cardList}>
              {COMING_SOON_FEATURES.map((feature) => (
                <View
                  key={feature.id}
                  testID={`coming-soon-${feature.id}`}
                  style={[
                    styles.teaserCard,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.teaserHeaderRow}>
                    <Text style={[styles.teaserTitle, { color: theme.textPrimary }]}>
                      {feature.titleEn}
                    </Text>
                    <View
                      style={[
                        styles.comingSoonBadge,
                        {
                          backgroundColor: theme.bgElevated,
                          borderColor: theme.borderSubtle,
                        },
                      ]}
                    >
                      <Text style={[styles.comingSoonBadgeText, { color: theme.textSecondary }]}>
                        {feature.badgeEn}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.teaserSubtitle, { color: theme.textSecondary }]}>
                    {feature.subtitleEn}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.tabBody}>
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              STARTER MILESTONES
            </Text>

            <View style={styles.cardList}>
              {starterMilestones.map((item) => {
                const ratio = Math.min(1, item.current / item.target);
                return (
                  <View
                    key={item.id}
                    testID={`milestone-${item.id}`}
                    style={[
                      styles.milestoneCard,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.borderSubtle,
                      },
                    ]}
                  >
                    <View style={styles.milestoneRow}>
                      <Text style={[styles.milestoneLabel, { color: theme.textPrimary }]}>
                        {item.label}
                      </Text>
                      <Text style={[styles.milestoneCount, { color: theme.textSecondary }]}>
                        {formatChips(item.current)} / {formatChips(item.target)}
                      </Text>
                    </View>
                    <View style={[styles.progressTrack, { backgroundColor: theme.bgElevated }]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor: ratio >= 1 ? theme.accentSuccess : theme.accentPrimary,
                            width: `${Math.max(0, ratio * 100)}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>

            <View
              style={[
                styles.phaseNoteCard,
                {
                  backgroundColor: theme.bgSurface,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.phaseNoteText, { color: theme.textSecondary }]}>
                Full seasonal Missions & Achievements arrive in Phase 2.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
  },
  headerBtn: {
    minWidth: 72,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
  },
  headerTitle: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  seasonCard: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  seasonEyebrow: {
    ...TYPOGRAPHY.caption,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  seasonTopRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  seasonLevel: {
    ...TYPOGRAPHY.h1,
    fontVariant: ['tabular-nums'],
  },
  seasonXpText: {
    ...TYPOGRAPHY.caption,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 6,
    borderRadius: RADII.buttonRadius,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: RADII.buttonRadius,
  },
  bankrollLine: {
    ...TYPOGRAPHY.caption,
    marginTop: SPACING.xs,
  },
  bankrollValue: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  segmentedBar: {
    flexDirection: 'row',
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    padding: SPACING.xs,
    gap: SPACING.xs,
  },
  segmentTab: {
    flex: 1,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
    textAlign: 'center',
  },
  tabBody: {
    gap: SPACING.md,
  },
  sectionLabel: {
    ...TYPOGRAPHY.caption,
    letterSpacing: 1.2,
    fontWeight: '700',
  },
  moreGamesLabel: {
    marginTop: SPACING.md,
  },
  cardList: {
    gap: SPACING.sm + 2,
  },
  roomCard: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.xs + 2,
  },
  roomTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  roomTitleCol: {
    flex: 1,
    gap: 2,
  },
  roomName: {
    ...TYPOGRAPHY.h2,
  },
  roomMeta: {
    ...TYPOGRAPHY.caption,
    fontVariant: ['tabular-nums'],
  },
  unlockText: {
    ...TYPOGRAPHY.caption,
    fontVariant: ['tabular-nums'],
  },
  statusPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.buttonRadius,
  },
  statusPillText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  teaserCard: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  teaserHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  teaserTitle: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    flex: 1,
  },
  comingSoonBadge: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  comingSoonBadgeText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
  },
  teaserSubtitle: {
    ...TYPOGRAPHY.caption,
  },
  milestoneCard: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  milestoneLabel: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
  },
  milestoneCount: {
    ...TYPOGRAPHY.caption,
    fontVariant: ['tabular-nums'],
  },
  phaseNoteCard: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  phaseNoteText: {
    ...TYPOGRAPHY.caption,
    textAlign: 'center',
  },
});
