import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet, PressableScale } from '@components/common';
import {
  computeEmergencyBailout,
  formatChips,
  formatCooldown,
  getDailyBonusStatus,
  getFreeReloadStatus,
  getRewardedAdStatus,
} from '@economy/walletRules';
import { adsService } from '@services/adsService';
import {
  getEffectiveReducedMotion,
  usePlayerStore,
  useSettingsStore,
  useTableStore,
  useUiStore,
} from '@stores/index';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

export interface OutOfChipsModalProps {
  readonly testID?: string;
}

export function OutOfChipsModal({ testID = 'out-of-chips-modal' }: OutOfChipsModalProps) {
  const { theme } = useTheme();

  const modal = useUiStore((s) => s.modal);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const closeModal = useUiStore((s) => s.closeModal);
  const navigate = useUiStore((s) => s.navigate);

  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const profile = usePlayerStore((s) => s.profile);
  const lastDailyBonusAt = usePlayerStore((s) => s.lastDailyBonusAt);
  const dailyBonusStreak = usePlayerStore((s) => s.dailyBonusStreak);
  const lastFreeRefillAt = usePlayerStore((s) => s.lastFreeRefillAt);
  const rewardedAdsCount = usePlayerStore((s) => s.rewardedAdsCount);
  const rewardedAdsDateKey = usePlayerStore((s) => s.rewardedAdsDateKey);
  usePlayerStore((s) => s.lastWheelSpinAt);
  usePlayerStore((s) => s.wheelBonusSpinsUsed);
  usePlayerStore((s) => s.wheelBonusSpinDateKey);
  const claimDailyBonus = usePlayerStore((s) => s.claimDailyBonus);
  const claimFreeReload = usePlayerStore((s) => s.claimFreeReload);
  const claimRewardedAd = usePlayerStore((s) => s.claimRewardedAd);
  const claimEmergencyBailout = usePlayerStore((s) => s.claimEmergencyBailout);
  const hasClaimableWheelSpin = usePlayerStore((s) => s.hasClaimableWheelSpin);

  const tableState = useTableStore((s) => s.tableState);

  const visible = modal === 'outOfChips';
  const [now, setNow] = useState<number>(() => Date.now());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [adBusy, setAdBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setNow(Date.now());
    setStatusMessage(null);
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [visible]);

  const bankroll = profile?.chipBalance ?? 0;
  const level = profile?.level ?? 0;
  const membershipActive = Boolean(profile?.membershipActive);
  const activeTableChips = useMemo(() => {
    const heroSeat = tableState?.seats.find((s) => s.seatIndex === 0);
    return heroSeat?.stack ?? 0;
  }, [tableState]);

  const dailyStatus = useMemo(
    () => getDailyBonusStatus(lastDailyBonusAt, dailyBonusStreak, now),
    [dailyBonusStreak, lastDailyBonusAt, now],
  );

  const freeReloadStatus = useMemo(
    () => getFreeReloadStatus(lastFreeRefillAt, now),
    [lastFreeRefillAt, now],
  );

  const wheelSpinAvailable = hasClaimableWheelSpin(now);

  const adStatus = useMemo(
    () => getRewardedAdStatus(rewardedAdsCount, rewardedAdsDateKey, level, now),
    [level, now, rewardedAdsCount, rewardedAdsDateKey],
  );

  const adAvailable = adsService.isAvailable();
  const bailoutStatus = useMemo(
    () =>
      computeEmergencyBailout(bankroll, activeTableChips, freeReloadStatus.canClaim, adAvailable),
    [activeTableChips, adAvailable, bankroll, freeReloadStatus.canClaim],
  );

  const handleClaimDaily = () => {
    const res = claimDailyBonus(Date.now());
    setStatusMessage(
      res.claimed
        ? `Claimed +${formatChips(res.amount)} daily bonus.`
        : 'Daily bonus already claimed today.',
    );
  };

  const handleClaimReload = () => {
    const res = claimFreeReload(Date.now());
    setStatusMessage(
      res.claimed
        ? `Added +${formatChips(res.amount)} free chips.`
        : `Free Reload ready in ${formatCooldown(res.status.remainingMs)}.`,
    );
  };

  const handleOpenWheel = () => {
    closeModal();
    navigate('wheel');
  };

  const handleWatchAd = async () => {
    if (adBusy) return;
    setAdBusy(true);
    try {
      const res = await claimRewardedAd(Date.now());
      if (res.claimed) {
        setStatusMessage(
          membershipActive
            ? `Added +${formatChips(res.amount)} chips (Suited Plus).`
            : `Added +${formatChips(res.amount)} chips.`,
        );
      } else if (res.reason === 'unavailable') {
        setStatusMessage('Rewarded video is unavailable offline. Try Free Reload.');
      } else if (res.reason === 'daily_limit') {
        setStatusMessage('Daily rewarded video limit reached.');
      } else {
        setStatusMessage('Video closed before completion.');
      }
    } finally {
      setAdBusy(false);
    }
  };

  const handleBailout = () => {
    const res = claimEmergencyBailout(activeTableChips, adAvailable, Date.now());
    if (res.claimed) {
      setStatusMessage(`Topped up +${formatChips(res.amount)} to ${formatChips(200)}.`);
    }
  };

  const handleBackToJourney = () => {
    closeModal();
    navigate('journey');
  };

  return (
    <BottomSheet
      visible={visible}
      title="Out of Chips"
      subtitle="Reload for free to keep playing — no real money, ever."
      onClose={closeModal}
      reducedMotion={reducedMotion}
      testID={testID}
    >
      <View style={styles.content}>
        <View
          style={[
            styles.balancePill,
            {
              backgroundColor: theme.bgPrimary,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Text style={[styles.balanceLabel, { color: theme.textSecondary }]}>
            Current Bankroll
          </Text>
          <Text style={[styles.balanceValue, { color: theme.textPrimary }]}>
            {formatChips(bankroll)}
          </Text>
        </View>

        {statusMessage ? (
          <Text
            testID="out-of-chips-message"
            style={[styles.statusMessage, { color: theme.accentSuccess }]}
          >
            {statusMessage}
          </Text>
        ) : null}

        <View style={styles.actions}>
          {dailyStatus.canClaim ? (
            <PressableScale
              testID="ooc-daily-bonus"
              onPress={handleClaimDaily}
              reducedMotion={reducedMotion}
              style={[styles.actionBtn, { backgroundColor: theme.accentSuccess }]}
            >
              <Text style={[styles.actionBtnText, { color: theme.bgPrimary }]}>
                Daily Bonus (+{formatChips(dailyStatus.rewardAmount)})
              </Text>
            </PressableScale>
          ) : null}

          <PressableScale
            testID="ooc-free-reload"
            disabled={!freeReloadStatus.canClaim}
            onPress={handleClaimReload}
            reducedMotion={reducedMotion}
            style={[
              styles.actionBtn,
              {
                backgroundColor: freeReloadStatus.canClaim ? theme.accentPrimary : theme.bgElevated,
                borderColor: theme.borderSubtle,
                borderWidth: freeReloadStatus.canClaim ? 0 : 1,
                opacity: freeReloadStatus.canClaim ? 1 : 0.72,
              },
            ]}
          >
            <Text
              style={[
                styles.actionBtnText,
                {
                  color: freeReloadStatus.canClaim ? theme.bgPrimary : theme.textSecondary,
                },
              ]}
            >
              {freeReloadStatus.canClaim
                ? `Free Reload (+${formatChips(freeReloadStatus.amount)})`
                : `Free Reload (${formatCooldown(freeReloadStatus.remainingMs)})`}
            </Text>
          </PressableScale>

          {wheelSpinAvailable ? (
            <PressableScale
              testID="ooc-daily-wheel"
              accessibilityRole="button"
              accessibilityLabel="Spin free Daily Wheel"
              onPress={handleOpenWheel}
              reducedMotion={reducedMotion}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: theme.bgElevated,
                  borderColor: theme.accentPrimary,
                  borderWidth: 1,
                },
              ]}
            >
              <Text style={[styles.actionBtnText, { color: theme.accentPrimary }]}>
                Daily Wheel (Free Spin)
              </Text>
            </PressableScale>
          ) : null}

          <PressableScale
            testID="ooc-watch-ad"
            accessibilityRole="button"
            accessibilityLabel={
              membershipActive
                ? `Instant Claim ${adStatus.rewardAmount} chips with Suited Plus`
                : `Watch Ad for ${adStatus.rewardAmount} chips`
            }
            disabled={!adStatus.canClaim || adBusy}
            onPress={() => {
              void handleWatchAd();
            }}
            reducedMotion={reducedMotion}
            style={[
              styles.actionBtn,
              {
                backgroundColor:
                  membershipActive && adStatus.canClaim ? theme.accentPrimary : theme.bgPrimary,
                borderColor:
                  membershipActive && adStatus.canClaim ? theme.accentPrimary : theme.borderSubtle,
                borderWidth: 1,
                opacity: adStatus.canClaim && !adBusy ? 1 : 0.65,
              },
            ]}
          >
            <Text
              style={[
                styles.actionBtnText,
                {
                  color: membershipActive && adStatus.canClaim ? theme.bgPrimary : theme.textPrimary,
                },
              ]}
            >
              {adBusy
                ? membershipActive
                  ? 'Claiming...'
                  : 'Loading Video...'
                : !adStatus.canClaim
                  ? 'Daily limit reached'
                  : membershipActive
                    ? 'Instant Claim (Suited Plus)'
                    : `Watch Ad (+${formatChips(adStatus.rewardAmount)})`}
            </Text>
          </PressableScale>

          {bailoutStatus.eligible ? (
            <PressableScale
              testID="ooc-emergency-bailout"
              onPress={handleBailout}
              reducedMotion={reducedMotion}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: theme.accentWarning,
                },
              ]}
            >
              <Text style={[styles.actionBtnText, { color: theme.bgPrimary }]}>
                Emergency Bailout (Top up to 200)
              </Text>
            </PressableScale>
          ) : null}

          <PressableScale
            testID="ooc-back-to-journey"
            onPress={handleBackToJourney}
            reducedMotion={reducedMotion}
            style={[
              styles.secondaryBtn,
              {
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.textSecondary }]}>
              Back to Journey
            </Text>
          </PressableScale>
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: SPACING.md,
  },
  balancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
  },
  balanceLabel: {
    ...TYPOGRAPHY.body,
  },
  balanceValue: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statusMessage: {
    ...TYPOGRAPHY.caption,
    textAlign: 'center',
    fontWeight: '600',
  },
  actions: {
    gap: SPACING.sm + 2,
  },
  actionBtn: {
    height: 48,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  actionBtnText: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  secondaryBtn: {
    height: 44,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
  },
  secondaryBtnText: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
  },
});
