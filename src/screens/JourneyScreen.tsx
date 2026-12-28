import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@components/common';
import { COMING_SOON_FEATURES } from '@economy/comingSoon';
import { ACHIEVEMENT_CATALOG } from '@economy/missionsCatalog';
import { ROOM_LIST, isRoomUnlocked } from '@economy/rooms';
import {
  SEASON_REWARD_TRACK,
  getClaimableSeasonTiers,
  getCurrentSeasonInfo,
} from '@economy/seasonCatalog';
import { LOW_BALANCE_THRESHOLD, computeLevelProgress, formatChips } from '@economy/walletRules';
import type { RoomConfig } from '@economy/types';
import type { AchievementRecord, MissionRecord } from '@storage/types';
import {
  getEffectiveReducedMotion,
  usePlayerStore,
  useSettingsStore,
  useTableStore,
  useUiStore,
} from '@stores/index';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

type JourneyTab = 'rooms' | 'missions';

const ACHIEVEMENT_META = new Map(
  ACHIEVEMENT_CATALOG.map((item) => [item.achievementCode, item] as const),
);

function formatCosmeticLabel(cosmeticId: string, category?: string): string {
  const words = cosmeticId
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  if (!category) return words;
  const catLabel = category.charAt(0).toUpperCase() + category.slice(1);
  return `${words} ${catLabel}`;
}

export interface JourneyScreenProps {
  readonly testID?: string;
}

export function JourneyScreen({ testID = 'journey-screen' }: JourneyScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<JourneyTab>('rooms');
  const [now, setNow] = useState(() => Date.now());

  const profile = usePlayerStore((s) => s.profile);
  const seasonProgress = usePlayerStore((s) => s.seasonProgress);
  const missions = usePlayerStore((s) => s.missions);
  const achievements = usePlayerStore((s) => s.achievements);
  const claimSeasonTier = usePlayerStore((s) => s.claimSeasonTier);
  const claimMission = usePlayerStore((s) => s.claimMission);
  const claimAchievement = usePlayerStore((s) => s.claimAchievement);
  const tableState = useTableStore((s) => s.tableState);
  const activeRoomId = useTableStore((s) => s.roomId);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const goBack = useUiStore((s) => s.goBack);
  const openModal = useUiStore((s) => s.openModal);
  const openTableSetup = useUiStore((s) => s.openTableSetup);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);
  const bankroll = profile?.chipBalance ?? 0;
  const membershipActive = Boolean(profile?.membershipActive);

  const levelProgress = useMemo(() => computeLevelProgress(profile?.xp ?? 0), [profile?.xp]);
  const seasonInfo = useMemo(() => getCurrentSeasonInfo(now), [now]);

  const claimedSeasonTierSet = useMemo(
    () => new Set(seasonProgress?.claimedFreeTiers ?? []),
    [seasonProgress?.claimedFreeTiers],
  );

  const claimableSeasonTierSet = useMemo(
    () =>
      new Set(getClaimableSeasonTiers(levelProgress.level, seasonProgress?.claimedFreeTiers ?? [])),
    [levelProgress.level, seasonProgress?.claimedFreeTiers],
  );

  const dailyMissions = useMemo(
    () => missions.filter((m) => m.cadence === 'daily'),
    [missions],
  );

  const weeklyMissions = useMemo(
    () => missions.filter((m) => m.cadence === 'weekly'),
    [missions],
  );

  const unclaimedMissionsAndAchievements = useMemo(() => {
    const claimableMissions = missions.filter((m) => m.status === 'completed').length;
    const claimableAchievements = achievements.filter(
      (a) => a.unlockedAt !== null && a.claimedAt === null,
    ).length;
    return claimableMissions + claimableAchievements;
  }, [missions, achievements]);

  const handlePressRoom = (room: RoomConfig, unlocked: boolean) => {
    if (!unlocked) return;
    if (bankroll < LOW_BALANCE_THRESHOLD) {
      openModal('outOfChips');
      return;
    }
    openTableSetup(room.id);
  };

  const handleClaimSeasonTier = (tier: number) => {
    const result = claimSeasonTier(tier, Date.now());
    if (!result.claimed) return;
    const parts: string[] = [];
    if (result.chips > 0) {
      parts.push(`+${formatChips(result.chips)} chips`);
    }
    if (result.unlockedCosmetics.length > 0) {
      parts.push(`${result.unlockedCosmetics.length} cosmetic unlocked`);
    }
    const detail = parts.length > 0 ? ` (${parts.join(' • ')})` : '';
    useUiStore.getState().showToast(`Season Level ${tier} claimed${detail}`);
  };

  const handleClaimMission = (mission: MissionRecord) => {
    const result = claimMission(mission.missionId, Date.now());
    if (!result.claimed) return;
    const levelSuffix = result.leveledUp ? ' • Level Up!' : '';
    useUiStore
      .getState()
      .showToast(`+${formatChips(result.chips)} chips • +${result.xpEarned} XP${levelSuffix}`);
  };

  const handleClaimAchievement = (achievement: AchievementRecord) => {
    const result = claimAchievement(achievement.achievementCode, Date.now());
    if (!result.claimed) return;
    const parts: string[] = [];
    if (result.chips > 0) parts.push(`+${formatChips(result.chips)} chips`);
    if (result.xpEarned > 0) parts.push(`+${result.xpEarned} XP`);
    if (result.unlockedCosmeticId) {
      const meta = ACHIEVEMENT_META.get(achievement.achievementCode);
      parts.push(`Unlocked ${formatCosmeticLabel(result.unlockedCosmeticId, meta?.rewardCosmeticCategory)}`);
    }
    useUiStore.getState().showToast(parts.join(' • ') || `${achievement.titleEn} claimed`);
  };

  const renderMissionCard = (mission: MissionRecord) => {
    const ratio = mission.targetValue > 0 ? Math.min(1, mission.currentValue / mission.targetValue) : 0;
    const isCompleted = mission.status === 'completed';
    const isClaimed = mission.status === 'claimed';

    return (
      <View
        key={mission.missionId}
        testID={`mission-card-${mission.missionId}`}
        style={[
          styles.missionCard,
          {
            backgroundColor: theme.bgSurface,
            borderColor: isCompleted ? theme.accentPrimary : theme.borderSubtle,
          },
        ]}
      >
        <View style={styles.missionTopRow}>
          <View style={styles.missionTitleCol}>
            <Text style={[styles.missionTitle, { color: theme.textPrimary }]}>
              {mission.titleEn}
            </Text>
            <Text style={[styles.missionDesc, { color: theme.textSecondary }]}>
              {mission.descriptionEn}
            </Text>
          </View>

          {isCompleted ? (
            <PressableScale
              testID={`mission-claim-${mission.missionId}`}
              accessibilityRole="button"
              accessibilityLabel={`Claim ${mission.titleEn} reward`}
              onPress={() => handleClaimMission(mission)}
              reducedMotion={reducedMotion}
              style={[styles.claimBtn, { backgroundColor: theme.accentPrimary }]}
            >
              <Text style={[styles.claimBtnText, { color: theme.bgPrimary }]}>Claim</Text>
            </PressableScale>
          ) : isClaimed ? (
            <View
              style={[
                styles.claimedBadge,
                { backgroundColor: theme.bgElevated, borderColor: theme.borderSubtle },
              ]}
            >
              <Text style={[styles.claimedBadgeText, { color: theme.accentSuccess }]}>
                Claimed {'\u2713'}
              </Text>
            </View>
          ) : (
            <Text style={[styles.missionCount, { color: theme.textSecondary }]}>
              {formatChips(mission.currentValue)} / {formatChips(mission.targetValue)}
            </Text>
          )}
        </View>

        <View style={[styles.progressTrack, { backgroundColor: theme.bgElevated }]}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: isClaimed || isCompleted ? theme.accentSuccess : theme.accentPrimary,
                width: `${Math.max(0, ratio * 100)}%`,
              },
            ]}
          />
        </View>

        <View style={styles.missionFooterRow}>
          <View style={styles.rewardPillRow}>
            <View style={[styles.rewardPill, { backgroundColor: theme.bgElevated }]}>
              <Text style={[styles.rewardPillText, { color: theme.textPrimary }]}>
                +{formatChips(mission.rewardChips)} chips
              </Text>
            </View>
            <View style={[styles.rewardPill, { backgroundColor: theme.bgElevated }]}>
              <Text style={[styles.rewardPillText, { color: theme.accentPrimary }]}>
                +{formatChips(mission.rewardSeasonXp)} XP
              </Text>
            </View>
          </View>
          {!isCompleted && !isClaimed ? null : (
            <Text style={[styles.missionCountSmall, { color: theme.textSecondary }]}>
              {formatChips(mission.currentValue)} / {formatChips(mission.targetValue)}
            </Text>
          )}
        </View>
      </View>
    );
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
          testID="journey-season-card"
          style={[
            styles.seasonCard,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <View style={styles.seasonEyebrowRow}>
            <Text style={[styles.seasonEyebrow, { color: theme.textSecondary }]}>
              SEASON {seasonInfo.seasonNumber} {'\u2022'} {seasonInfo.countdownLabel}
            </Text>
            {membershipActive ? (
              <View
                testID="journey-xp-multiplier-pill"
                style={[styles.xpMultiplierPill, { backgroundColor: theme.accentPrimary }]}
              >
                <Text style={[styles.xpMultiplierText, { color: theme.bgPrimary }]}>1.25x XP</Text>
              </View>
            ) : null}
          </View>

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

          {/* Horizontal Season Reward Track */}
          <View style={styles.trackHeaderRow}>
            <Text style={[styles.trackHeaderLabel, { color: theme.textSecondary }]}>
              SEASON REWARD TRACK
            </Text>
            {claimableSeasonTierSet.size > 0 ? (
              <Text style={[styles.trackClaimableCount, { color: theme.accentPrimary }]}>
                {claimableSeasonTierSet.size} ready
              </Text>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.seasonTrackScroll}
          >
            {SEASON_REWARD_TRACK.map((milestone) => {
              const isClaimed = claimedSeasonTierSet.has(milestone.tier);
              const isClaimable = claimableSeasonTierSet.has(milestone.tier);
              const primaryReward =
                milestone.chips > 0
                  ? `+${formatChips(milestone.chips, milestone.chips >= 1000)}`
                  : (milestone.cosmetics[0]?.displayNameEn ?? 'Reward');
              const secondaryReward =
                milestone.chips > 0 && milestone.cosmetics.length > 0
                  ? milestone.cosmetics[0]?.displayNameEn ?? null
                  : milestone.cosmetics.length > 1
                    ? `+${milestone.cosmetics[1]?.displayNameEn}`
                    : null;

              return (
                <View
                  key={milestone.tier}
                  testID={`season-tier-${milestone.tier}`}
                  style={[
                    styles.tierCard,
                    {
                      backgroundColor: theme.bgPrimary,
                      borderColor: isClaimable
                        ? theme.accentPrimary
                        : isClaimed
                          ? theme.accentSuccess
                          : theme.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tierLevelLabel,
                      {
                        color: isClaimable
                          ? theme.accentPrimary
                          : isClaimed
                            ? theme.accentSuccess
                            : theme.textSecondary,
                      },
                    ]}
                  >
                    {`LVL ${milestone.tier}`}
                  </Text>

                  <Text
                    numberOfLines={1}
                    style={[styles.tierRewardPrimary, { color: theme.textPrimary }]}
                  >
                    {primaryReward}
                  </Text>

                  <Text
                    numberOfLines={1}
                    style={[styles.tierRewardSecondary, { color: theme.textSecondary }]}
                  >
                    {secondaryReward ?? 'Milestone'}
                  </Text>

                  {isClaimable ? (
                    <PressableScale
                      testID={`season-claim-${milestone.tier}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Claim Season Level ${milestone.tier} reward`}
                      onPress={() => handleClaimSeasonTier(milestone.tier)}
                      reducedMotion={reducedMotion}
                      style={[styles.tierClaimBtn, { backgroundColor: theme.accentPrimary }]}
                    >
                      <Text style={[styles.tierClaimBtnText, { color: theme.bgPrimary }]}>
                        Claim
                      </Text>
                    </PressableScale>
                  ) : isClaimed ? (
                    <View
                      style={[
                        styles.tierStatusPill,
                        { backgroundColor: theme.bgElevated, borderColor: theme.borderSubtle },
                      ]}
                    >
                      <Text style={[styles.tierStatusText, { color: theme.accentSuccess }]}>
                        Claimed {'\u2713'}
                      </Text>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.tierStatusPill,
                        { backgroundColor: theme.bgElevated, borderColor: theme.borderSubtle },
                      ]}
                    >
                      <Text style={[styles.tierStatusText, { color: theme.textSecondary }]}>
                        {`Lvl ${milestone.tier}`}
                      </Text>
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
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
            accessibilityLabel={
              unclaimedMissionsAndAchievements > 0
                ? `Missions and Achievements, ${unclaimedMissionsAndAchievements} rewards ready`
                : 'Missions and Achievements'
            }
            onPress={() => setActiveTab('missions')}
            reducedMotion={reducedMotion}
            style={[
              styles.segmentTab,
              styles.segmentTabWithBadge,
              activeTab === 'missions' && { backgroundColor: theme.bgElevated },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.segmentText,
                {
                  color: activeTab === 'missions' ? theme.textPrimary : theme.textSecondary,
                },
              ]}
            >
              Missions & Achievements
            </Text>
            {unclaimedMissionsAndAchievements > 0 ? (
              <View
                testID="journey-missions-badge"
                style={[styles.tabBadge, { backgroundColor: theme.accentPrimary }]}
              >
                <Text style={[styles.tabBadgeText, { color: theme.bgPrimary }]}>
                  {unclaimedMissionsAndAchievements}
                </Text>
              </View>
            ) : null}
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
            {/* Daily Missions */}
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              DAILY MISSIONS
            </Text>

            {dailyMissions.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
                ]}
              >
                <Text style={[styles.emptyCardText, { color: theme.textSecondary }]}>
                  Daily missions refresh every day at 00:00 UTC.
                </Text>
              </View>
            ) : (
              <View style={styles.cardList}>{dailyMissions.map(renderMissionCard)}</View>
            )}

            {/* Weekly Missions */}
            <Text
              style={[styles.sectionLabel, styles.sectionSpaced, { color: theme.textSecondary }]}
            >
              WEEKLY MISSIONS
            </Text>

            {weeklyMissions.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
                ]}
              >
                <Text style={[styles.emptyCardText, { color: theme.textSecondary }]}>
                  Weekly missions refresh every Monday at 00:00 UTC.
                </Text>
              </View>
            ) : (
              <View style={styles.cardList}>{weeklyMissions.map(renderMissionCard)}</View>
            )}

            {/* Achievements */}
            <Text
              style={[styles.sectionLabel, styles.sectionSpaced, { color: theme.textSecondary }]}
            >
              ACHIEVEMENTS
            </Text>

            <View style={styles.cardList}>
              {achievements.map((achievement) => {
                const ratio =
                  achievement.targetValue > 0
                    ? Math.min(1, achievement.currentValue / achievement.targetValue)
                    : 0;
                const isClaimable =
                  achievement.unlockedAt !== null && achievement.claimedAt === null;
                const isClaimed = achievement.claimedAt !== null;
                const meta = ACHIEVEMENT_META.get(achievement.achievementCode);
                const rewardXp = meta?.rewardSeasonXp ?? 0;

                return (
                  <View
                    key={achievement.achievementCode}
                    testID={`achievement-card-${achievement.achievementCode}`}
                    style={[
                      styles.missionCard,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: isClaimable ? theme.accentPrimary : theme.borderSubtle,
                      },
                    ]}
                  >
                    <View style={styles.missionTopRow}>
                      <View style={styles.missionTitleCol}>
                        <Text style={[styles.missionTitle, { color: theme.textPrimary }]}>
                          {achievement.titleEn}
                        </Text>
                        <Text style={[styles.missionDesc, { color: theme.textSecondary }]}>
                          {achievement.descriptionEn}
                        </Text>
                      </View>

                      {isClaimable ? (
                        <PressableScale
                          testID={`achievement-claim-${achievement.achievementCode}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Claim ${achievement.titleEn} achievement`}
                          onPress={() => handleClaimAchievement(achievement)}
                          reducedMotion={reducedMotion}
                          style={[styles.claimBtn, { backgroundColor: theme.accentPrimary }]}
                        >
                          <Text style={[styles.claimBtnText, { color: theme.bgPrimary }]}>
                            Claim
                          </Text>
                        </PressableScale>
                      ) : isClaimed ? (
                        <View
                          style={[
                            styles.claimedBadge,
                            { backgroundColor: theme.bgElevated, borderColor: theme.borderSubtle },
                          ]}
                        >
                          <Text style={[styles.claimedBadgeText, { color: theme.accentSuccess }]}>
                            Claimed {'\u2713'}
                          </Text>
                        </View>
                      ) : (
                        <Text style={[styles.missionCount, { color: theme.textSecondary }]}>
                          {formatChips(achievement.currentValue)} /{' '}
                          {formatChips(achievement.targetValue)}
                        </Text>
                      )}
                    </View>

                    <View style={[styles.progressTrack, { backgroundColor: theme.bgElevated }]}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            backgroundColor:
                              isClaimed || isClaimable ? theme.accentSuccess : theme.accentPrimary,
                            width: `${Math.max(0, ratio * 100)}%`,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.missionFooterRow}>
                      <View style={styles.rewardPillRow}>
                        <View style={[styles.rewardPill, { backgroundColor: theme.bgElevated }]}>
                          <Text style={[styles.rewardPillText, { color: theme.textPrimary }]}>
                            +{formatChips(achievement.rewardChips)} chips
                          </Text>
                        </View>
                        {rewardXp > 0 ? (
                          <View style={[styles.rewardPill, { backgroundColor: theme.bgElevated }]}>
                            <Text style={[styles.rewardPillText, { color: theme.accentPrimary }]}>
                              +{formatChips(rewardXp)} XP
                            </Text>
                          </View>
                        ) : null}
                        {achievement.rewardCosmeticId ? (
                          <View
                            testID={`achievement-cosmetic-${achievement.achievementCode}`}
                            style={[
                              styles.rewardPill,
                              {
                                backgroundColor: theme.bgElevated,
                                borderColor: theme.accentWarning,
                                borderWidth: 1,
                              },
                            ]}
                          >
                            <Text style={[styles.rewardPillText, { color: theme.accentWarning }]}>
                              {formatCosmeticLabel(
                                achievement.rewardCosmeticId,
                                meta?.rewardCosmeticCategory,
                              )}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </View>
                );
              })}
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
    minHeight: 36,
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
  seasonEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  seasonEyebrow: {
    ...TYPOGRAPHY.caption,
    textTransform: 'uppercase',
    letterSpacing: 1,
    fontVariant: ['tabular-nums'],
    flex: 1,
  },
  xpMultiplierPill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADII.buttonRadius,
  },
  xpMultiplierText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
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
  trackHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
  },
  trackHeaderLabel: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  trackClaimableCount: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  seasonTrackScroll: {
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  tierCard: {
    width: 112,
    borderRadius: RADII.cardMiniRadius,
    borderWidth: 1,
    padding: SPACING.sm + 2,
    gap: 4,
    justifyContent: 'space-between',
  },
  tierLevelLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    fontVariant: ['tabular-nums'],
  },
  tierRewardPrimary: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tierRewardSecondary: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '500',
    marginBottom: 4,
  },
  tierClaimBtn: {
    minHeight: 30,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  tierClaimBtnText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  tierStatusPill: {
    minHeight: 30,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  tierStatusText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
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
    minHeight: 40,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentTabWithBadge: {
    flexDirection: 'row',
    gap: 6,
  },
  segmentText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
    textAlign: 'center',
  },
  tabBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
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
  sectionSpaced: {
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
  missionCard: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  missionTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  missionTitleCol: {
    flex: 1,
    gap: 2,
  },
  missionTitle: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
  },
  missionDesc: {
    ...TYPOGRAPHY.caption,
  },
  missionCount: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    paddingTop: 2,
  },
  missionCountSmall: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  claimBtn: {
    minHeight: 34,
    minWidth: 68,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimBtnText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  claimedBadge: {
    minHeight: 30,
    paddingHorizontal: SPACING.sm + 2,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimedBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  missionFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  rewardPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  rewardPill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADII.buttonRadius,
  },
  rewardPillText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  emptyCardText: {
    ...TYPOGRAPHY.caption,
    textAlign: 'center',
  },
});
