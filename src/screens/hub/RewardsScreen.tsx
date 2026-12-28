import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '@components/common';
import {
  DAILY_BONUS_SCHEDULE,
  EMERGENCY_BAILOUT_FLOOR,
  LOW_BALANCE_THRESHOLD,
  formatChips,
  formatCooldown,
  getDailyBonusStatus,
  getFreeReloadStatus,
  getRewardedAdStatus,
} from '@economy/walletRules';
import { adsService } from '@services/adsService';
import type { WalletTxType } from '@storage/types';
import { usePlayerStore } from '@stores/usePlayerStore';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';
import { HubScreenHeader } from './HubScreenHeader';

export interface RewardsScreenProps {
  onBack?: () => void;
  testID?: string;
}

const OFFLINE_AD_NOTICE = 'Rewarded ads are unavailable offline. Free Reload is always available.';

const TX_TYPE_LABELS: Record<WalletTxType, string> = {
  initial_grant: 'Starting Bankroll',
  free_refill: 'Free Reload',
  daily_bonus: 'Daily Bonus',
  wheel_spin: 'Daily Wheel',
  rewarded_ad_bonus: 'Rewarded Ad',
  mission_claim: 'Mission Reward',
  achievement_claim: 'Achievement',
  season_claim: 'Season Reward',
  cash_buy_in: 'Cash Buy-In',
  cash_top_up: 'Cash Top-Up',
  cash_cash_out: 'Cash-Out',
  tournament_buy_in: 'Sit & Go Buy-In',
  tournament_payout: 'Tournament Payout',
  cloud_merge_adjustment: 'Cloud Sync',
  emergency_bailout: 'Emergency Bailout',
};

function formatTxTime(epochMs: number): string {
  const date = new Date(epochMs);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hours}:${minutes}`;
}

export function RewardsScreen({ onBack, testID }: RewardsScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useUiStore((s) => s.goBack);
  const navigate = useUiStore((s) => s.navigate);
  const showToast = useUiStore((s) => s.showToast);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const profile = usePlayerStore((s) => s.profile);
  const lastFreeRefillAt = usePlayerStore((s) => s.lastFreeRefillAt);
  const lastDailyBonusAt = usePlayerStore((s) => s.lastDailyBonusAt);
  const dailyBonusStreak = usePlayerStore((s) => s.dailyBonusStreak);
  const rewardedAdsCount = usePlayerStore((s) => s.rewardedAdsCount);
  const rewardedAdsDateKey = usePlayerStore((s) => s.rewardedAdsDateKey);
  usePlayerStore((s) => s.lastWheelSpinAt);
  usePlayerStore((s) => s.wheelBonusSpinsUsed);
  usePlayerStore((s) => s.wheelBonusSpinDateKey);
  usePlayerStore((s) => s.seasonProgress);
  usePlayerStore((s) => s.missions);
  usePlayerStore((s) => s.achievements);
  const recentTransactions = usePlayerStore((s) => s.recentTransactions);

  const claimDailyBonus = usePlayerStore((s) => s.claimDailyBonus);
  const claimFreeReload = usePlayerStore((s) => s.claimFreeReload);
  const claimRewardedAd = usePlayerStore((s) => s.claimRewardedAd);
  const claimEmergencyBailout = usePlayerStore((s) => s.claimEmergencyBailout);
  const hasClaimableWheelSpin = usePlayerStore((s) => s.hasClaimableWheelSpin);
  const getUnclaimedProgressionCount = usePlayerStore((s) => s.getUnclaimedProgressionCount);

  const [now, setNow] = useState(() => Date.now());
  const [adLoading, setAdLoading] = useState(false);
  const [adNotice, setAdNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const bankroll = profile?.chipBalance ?? 0;
  const level = profile?.level ?? 0;
  const membershipActive = Boolean(profile?.membershipActive);
  const adAvailable = adsService.isAvailable();

  const dailyStatus = useMemo(
    () => getDailyBonusStatus(lastDailyBonusAt, dailyBonusStreak, now),
    [lastDailyBonusAt, dailyBonusStreak, now],
  );

  const freeReloadStatus = useMemo(
    () => getFreeReloadStatus(lastFreeRefillAt, now),
    [lastFreeRefillAt, now],
  );

  const adStatus = useMemo(
    () => getRewardedAdStatus(rewardedAdsCount, rewardedAdsDateKey, level, now),
    [rewardedAdsCount, rewardedAdsDateKey, level, now],
  );

  const wheelSpinAvailable = hasClaimableWheelSpin(now);
  const unclaimedProgressionCount = getUnclaimedProgressionCount();

  const showEmergencyBailout = bankroll < LOW_BALANCE_THRESHOLD && !freeReloadStatus.canClaim;
  const bailoutTopUpAmount = Math.max(0, EMERGENCY_BAILOUT_FLOOR - bankroll);

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    goBack();
  }, [onBack, goBack]);

  const handleClaimDaily = useCallback(() => {
    const result = claimDailyBonus(Date.now());
    setNow(Date.now());
    if (result.claimed) {
      showToast(`Claimed +${formatChips(result.amount)} Daily Bonus`);
    }
  }, [claimDailyBonus, showToast]);

  const handleClaimFreeReload = useCallback(() => {
    const result = claimFreeReload(Date.now());
    setNow(Date.now());
    if (result.claimed) {
      showToast(`Claimed +${formatChips(result.amount)} Free Reload`);
    }
  }, [claimFreeReload, showToast]);

  const handleWatchAd = useCallback(async () => {
    if (adLoading || !adStatus.canClaim) {
      return;
    }
    setAdLoading(true);
    setAdNotice(null);
    try {
      const result = await claimRewardedAd(Date.now());
      setNow(Date.now());
      if (result.claimed) {
        showToast(
          membershipActive
            ? `Claimed +${formatChips(result.amount)} chips (Suited Plus)`
            : `Earned +${formatChips(result.amount)} chips`,
        );
      } else if (result.reason === 'unavailable') {
        setAdNotice(OFFLINE_AD_NOTICE);
      } else if (result.reason === 'dismissed') {
        setAdNotice('Ad closed before completion. No reward was granted.');
      } else if (result.reason === 'daily_limit') {
        setAdNotice('Daily rewarded ad limit reached. Check back tomorrow.');
      }
    } finally {
      setAdLoading(false);
    }
  }, [adLoading, adStatus.canClaim, claimRewardedAd, membershipActive, showToast]);

  const handleClaimBailout = useCallback(() => {
    const result = claimEmergencyBailout(0, adAvailable, Date.now());
    setNow(Date.now());
    if (result.claimed) {
      showToast(`Topped up +${formatChips(result.amount)} Emergency Bailout`);
    } else if (adAvailable) {
      setAdNotice('Use a Rewarded Ad first while ads are available.');
    }
  }, [claimEmergencyBailout, adAvailable, showToast]);

  const balancePill = (
    <View
      testID="rewards-balance-pill"
      style={[
        styles.balancePill,
        {
          backgroundColor: theme.bgElevated,
          borderColor: theme.borderSubtle,
        },
      ]}
    >
      <View style={[styles.chipDot, { backgroundColor: theme.accentPrimary }]} />
      <Text style={[styles.balancePillText, { color: theme.textPrimary }]}>
        {formatChips(bankroll)}
      </Text>
    </View>
  );

  return (
    <View
      testID={testID ?? 'rewards-screen'}
      style={[
        styles.container,
        {
          backgroundColor: theme.bgPrimary,
          paddingTop: insets.top,
        },
      ]}
    >
      <HubScreenHeader title="Rewards" onBack={handleBack} rightSlot={balancePill} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.xl) + SPACING.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Daily Bonus Card */}
        <View
          testID="rewards-daily-card"
          style={[
            styles.card,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Daily Bonus</Text>
              <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
                {dailyStatus.canClaim
                  ? `Day ${dailyStatus.displayDay} of 7 • +${formatChips(dailyStatus.rewardAmount)} chips`
                  : `Streak Day ${dailyStatus.displayDay} claimed`}
              </Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor: dailyStatus.canClaim ? theme.accentSuccess : theme.bgElevated,
                },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  {
                    color: dailyStatus.canClaim ? theme.bgPrimary : theme.textSecondary,
                  },
                ]}
              >
                {dailyStatus.canClaim ? 'Ready' : 'Claimed'}
              </Text>
            </View>
          </View>

          <View style={styles.streakStrip}>
            {DAILY_BONUS_SCHEDULE.map((amount, index) => {
              const dayNumber = index + 1;
              const isClaimed = dailyStatus.canClaim
                ? dayNumber < dailyStatus.displayDay
                : dayNumber <= dailyStatus.displayDay;
              const isToday = dayNumber === dailyStatus.displayDay && dailyStatus.canClaim;

              return (
                <View
                  key={dayNumber}
                  style={[
                    styles.streakDay,
                    {
                      backgroundColor: isToday
                        ? theme.accentPrimary
                        : isClaimed
                          ? theme.bgElevated
                          : theme.bgPrimary,
                      borderColor: isToday
                        ? theme.accentPrimary
                        : isClaimed
                          ? theme.accentSuccess
                          : theme.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.streakDayLabel,
                      {
                        color: isToday
                          ? theme.bgPrimary
                          : isClaimed
                            ? theme.accentSuccess
                            : theme.textSecondary,
                      },
                    ]}
                  >
                    {`D${dayNumber}`}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.streakDayAmount,
                      {
                        color: isToday ? theme.bgPrimary : theme.textPrimary,
                      },
                    ]}
                  >
                    {formatChips(amount, amount >= 1000)}
                  </Text>
                </View>
              );
            })}
          </View>

          <PressableScale
            testID="rewards-claim-daily-btn"
            accessibilityRole="button"
            accessibilityLabel={
              dailyStatus.canClaim
                ? `Claim Daily Bonus of ${dailyStatus.rewardAmount} chips`
                : 'Daily Bonus already claimed. Come back tomorrow'
            }
            disabled={!dailyStatus.canClaim}
            reducedMotion={reducedMotion}
            onPress={handleClaimDaily}
            style={[
              styles.primaryButton,
              {
                backgroundColor: dailyStatus.canClaim ? theme.accentPrimary : theme.bgElevated,
                borderColor: dailyStatus.canClaim ? theme.accentPrimary : theme.borderSubtle,
              },
            ]}
          >
            <Text
              style={[
                styles.primaryButtonText,
                {
                  color: dailyStatus.canClaim ? theme.bgPrimary : theme.textSecondary,
                },
              ]}
            >
              {dailyStatus.canClaim
                ? `Claim Daily Bonus (+${formatChips(dailyStatus.rewardAmount)})`
                : 'Come back tomorrow'}
            </Text>
          </PressableScale>
        </View>

        {/* Free Reload Card */}
        <View
          testID="rewards-free-reload-card"
          style={[
            styles.card,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Free Reload</Text>
              <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
                {`+${formatChips(freeReloadStatus.amount)} Play Money chips every 2 hours`}
              </Text>
            </View>
            <Text
              testID="rewards-reload-cooldown"
              style={[
                styles.cooldownValue,
                {
                  color: freeReloadStatus.canClaim ? theme.accentSuccess : theme.textPrimary,
                },
              ]}
            >
              {freeReloadStatus.canClaim ? 'Ready' : formatCooldown(freeReloadStatus.remainingMs)}
            </Text>
          </View>

          <PressableScale
            testID="rewards-claim-reload-btn"
            accessibilityRole="button"
            accessibilityLabel={
              freeReloadStatus.canClaim
                ? `Claim Free Reload of ${freeReloadStatus.amount} chips`
                : `Free Reload available in ${formatCooldown(freeReloadStatus.remainingMs)}`
            }
            disabled={!freeReloadStatus.canClaim}
            reducedMotion={reducedMotion}
            onPress={handleClaimFreeReload}
            style={[
              styles.primaryButton,
              {
                backgroundColor: freeReloadStatus.canClaim ? theme.accentSuccess : theme.bgElevated,
                borderColor: freeReloadStatus.canClaim ? theme.accentSuccess : theme.borderSubtle,
              },
            ]}
          >
            <Text
              style={[
                styles.primaryButtonText,
                {
                  color: freeReloadStatus.canClaim ? theme.bgPrimary : theme.textSecondary,
                },
              ]}
            >
              {freeReloadStatus.canClaim
                ? `Claim Free Reload (+${formatChips(freeReloadStatus.amount)})`
                : `Next reload in ${formatCooldown(freeReloadStatus.remainingMs)}`}
            </Text>
          </PressableScale>
        </View>

        {/* Watch Ad for Chips Card */}
        <View
          testID="rewards-watch-ad-card"
          style={[
            styles.card,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                Watch Ad for Chips
              </Text>
              <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
                {`Opt-in reward: +${formatChips(adStatus.rewardAmount)} chips (Level ${level})`}
              </Text>
            </View>
            <View style={[styles.countPill, { backgroundColor: theme.bgElevated }]}>
              <Text style={[styles.countPillText, { color: theme.textPrimary }]}>
                {`${adStatus.claimsUsed}/${adStatus.dailyLimit} daily claims`}
              </Text>
            </View>
          </View>

          {adNotice || (!adAvailable && !membershipActive) ? (
            <View
              testID="rewards-ad-fallback-notice"
              style={[
                styles.noticeBox,
                {
                  backgroundColor: theme.bgElevated,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.noticeText, { color: theme.textSecondary }]}>
                {adNotice ?? OFFLINE_AD_NOTICE}
              </Text>
            </View>
          ) : null}

          <PressableScale
            testID="rewards-watch-ad-btn"
            accessibilityRole="button"
            accessibilityLabel={
              membershipActive
                ? `Instant Claim ${adStatus.rewardAmount} chips with Suited Plus`
                : `Watch Ad for ${adStatus.rewardAmount} chips`
            }
            disabled={adLoading || !adStatus.canClaim}
            reducedMotion={reducedMotion}
            onPress={() => {
              void handleWatchAd();
            }}
            style={[
              styles.secondaryButton,
              {
                backgroundColor:
                  membershipActive && adStatus.canClaim ? theme.accentPrimary : theme.bgElevated,
                borderColor:
                  membershipActive && adStatus.canClaim
                    ? theme.accentPrimary
                    : adStatus.canClaim
                      ? theme.borderSubtle
                      : theme.bgElevated,
              },
            ]}
          >
            <Text
              style={[
                styles.secondaryButtonText,
                {
                  color:
                    membershipActive && adStatus.canClaim
                      ? theme.bgPrimary
                      : adStatus.canClaim
                        ? theme.textPrimary
                        : theme.textSecondary,
                },
              ]}
            >
              {adLoading
                ? membershipActive
                  ? 'Claiming...'
                  : 'Checking ad availability...'
                : !adStatus.canClaim
                  ? 'Daily limit reached'
                  : membershipActive
                    ? 'Instant Claim (Suited Plus)'
                    : `Watch Ad (+${formatChips(adStatus.rewardAmount)})`}
            </Text>
          </PressableScale>
        </View>

        {/* Daily Wheel Shortcut */}
        {wheelSpinAvailable ? (
          <PressableScale
            testID="rewards-wheel-shortcut"
            accessibilityRole="button"
            accessibilityLabel="Open Daily Wheel to spin free wheel"
            reducedMotion={reducedMotion}
            onPress={() => navigate('wheel')}
            style={[
              styles.shortcutCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.accentPrimary,
              },
            ]}
          >
            <View style={styles.shortcutTextGroup}>
              <Text style={[styles.shortcutTitle, { color: theme.textPrimary }]}>Daily Wheel</Text>
              <Text style={[styles.shortcutSubtitle, { color: theme.textSecondary }]}>
                Your daily free spin is ready
              </Text>
            </View>
            <Text style={[styles.shortcutCta, { color: theme.accentPrimary }]}>
              Spin Free Wheel {'\u2192'}
            </Text>
          </PressableScale>
        ) : null}

        {/* Journey Progression Shortcut */}
        {unclaimedProgressionCount > 0 ? (
          <PressableScale
            testID="rewards-journey-shortcut"
            accessibilityRole="button"
            accessibilityLabel={`Open Journey to claim ${unclaimedProgressionCount} Season and Mission rewards`}
            reducedMotion={reducedMotion}
            onPress={() => navigate('journey')}
            style={[
              styles.shortcutCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <View style={styles.shortcutTextGroup}>
              <Text style={[styles.shortcutTitle, { color: theme.textPrimary }]}>Journey</Text>
              <Text style={[styles.shortcutSubtitle, { color: theme.textSecondary }]}>
                {`${unclaimedProgressionCount} Season & Mission ${
                  unclaimedProgressionCount === 1 ? 'reward' : 'rewards'
                } ready \u2192`}
              </Text>
            </View>
            <View style={[styles.shortcutBadge, { backgroundColor: theme.accentPrimary }]}>
              <Text style={[styles.shortcutBadgeText, { color: theme.bgPrimary }]}>
                {unclaimedProgressionCount}
              </Text>
            </View>
          </PressableScale>
        ) : null}

        {/* Emergency Bailout Card */}
        {showEmergencyBailout ? (
          <View
            testID="rewards-emergency-bailout-card"
            style={[
              styles.card,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.accentWarning,
              },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardTitleGroup}>
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  Emergency Bailout
                </Text>
                <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
                  {`Instant free top-up to ${formatChips(EMERGENCY_BAILOUT_FLOOR)} chips (+${formatChips(bailoutTopUpAmount)})`}
                </Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: theme.accentWarning }]}>
                <Text style={[styles.statusBadgeText, { color: theme.bgPrimary }]}>
                  Zero Lockout Guarantee
                </Text>
              </View>
            </View>

            <PressableScale
              testID="rewards-claim-bailout-btn"
              accessibilityRole="button"
              accessibilityLabel={`Claim Emergency Bailout to ${EMERGENCY_BAILOUT_FLOOR} chips`}
              reducedMotion={reducedMotion}
              onPress={handleClaimBailout}
              style={[
                styles.primaryButton,
                {
                  backgroundColor: theme.accentWarning,
                  borderColor: theme.accentWarning,
                },
              ]}
            >
              <Text style={[styles.primaryButtonText, { color: theme.bgPrimary }]}>
                {`Top Up to ${formatChips(EMERGENCY_BAILOUT_FLOOR)} Chips`}
              </Text>
            </PressableScale>
          </View>
        ) : null}

        {/* Recent Activity Audit List */}
        <View
          testID="rewards-recent-activity"
          style={[
            styles.card,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Recent Activity</Text>
            <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
              {`${recentTransactions.length} entries`}
            </Text>
          </View>

          {recentTransactions.length === 0 ? (
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              No wallet transactions recorded yet.
            </Text>
          ) : (
            <View style={styles.txList}>
              {recentTransactions.map((tx, idx) => {
                const isCredit = tx.amount >= 0;
                const amountText = `${isCredit ? '+' : ''}${formatChips(tx.amount)}`;

                return (
                  <View
                    key={tx.txId}
                    style={[
                      styles.txRow,
                      idx > 0
                        ? {
                            borderTopWidth: 1,
                            borderTopColor: theme.borderSubtle,
                          }
                        : null,
                    ]}
                  >
                    <View style={styles.txLeft}>
                      <Text
                        numberOfLines={1}
                        style={[styles.txLabel, { color: theme.textPrimary }]}
                      >
                        {TX_TYPE_LABELS[tx.txType] ?? tx.txType}
                      </Text>
                      <Text style={[styles.txMeta, { color: theme.textSecondary }]}>
                        {`${tx.txType} • ${formatTxTime(tx.createdAt)}`}
                      </Text>
                    </View>
                    <View style={styles.txRight}>
                      <Text
                        style={[
                          styles.txAmount,
                          {
                            color: isCredit ? theme.accentSuccess : theme.textPrimary,
                          },
                        ]}
                      >
                        {amountText}
                      </Text>
                      <Text style={[styles.txBalance, { color: theme.textSecondary }]}>
                        {`Bal ${formatChips(tx.balanceAfter)}`}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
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
    gap: SPACING.lg,
  },
  balancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: RADII.buttonRadius,
  },
  balancePillText: {
    fontSize: TYPOGRAPHY.chipValue.fontSize,
    lineHeight: TYPOGRAPHY.chipValue.lineHeight,
    fontWeight: TYPOGRAPHY.chipValue.fontWeight,
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  cardTitleGroup: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontSize: TYPOGRAPHY.h2.fontSize,
    lineHeight: TYPOGRAPHY.h2.lineHeight,
    fontWeight: TYPOGRAPHY.h2.fontWeight,
    letterSpacing: TYPOGRAPHY.h2.letterSpacing,
  },
  cardSubtitle: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: TYPOGRAPHY.caption.lineHeight,
    fontWeight: TYPOGRAPHY.caption.fontWeight,
    fontVariant: ['tabular-nums'],
  },
  statusBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADII.buttonRadius,
  },
  statusBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  streakStrip: {
    flexDirection: 'row',
    gap: 6,
  },
  streakDay: {
    flex: 1,
    borderRadius: RADII.cardMiniRadius,
    borderWidth: 1,
    paddingVertical: SPACING.sm,
    paddingHorizontal: 2,
    alignItems: 'center',
    gap: 2,
  },
  streakDayLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  streakDayAmount: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  cooldownValue: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  countPill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADII.buttonRadius,
  },
  countPillText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  noticeBox: {
    borderRadius: RADII.cardMiniRadius,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  noticeText: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 17,
    fontWeight: '500',
  },
  primaryButton: {
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  secondaryButton: {
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  shortcutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md + 2,
  },
  shortcutTextGroup: {
    flex: 1,
    gap: 2,
  },
  shortcutTitle: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    fontWeight: '700',
  },
  shortcutSubtitle: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: TYPOGRAPHY.caption.lineHeight,
    fontVariant: ['tabular-nums'],
  },
  shortcutCta: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: TYPOGRAPHY.caption.lineHeight,
    fontWeight: '700',
  },
  shortcutBadge: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutBadgeText: {
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  emptyText: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: TYPOGRAPHY.body.lineHeight,
    fontWeight: TYPOGRAPHY.body.fontWeight,
    textAlign: 'center',
    paddingVertical: SPACING.md,
  },
  txList: {
    gap: 0,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm + 2,
    gap: SPACING.md,
  },
  txLeft: {
    flex: 1,
    gap: 2,
  },
  txLabel: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
  },
  txMeta: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  txRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  txAmount: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  txBalance: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
