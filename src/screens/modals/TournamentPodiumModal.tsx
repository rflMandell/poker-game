import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet, PressableScale } from '@components/common';
import { getRoomById } from '@economy/rooms';
import { formatChips } from '@economy/walletRules';
import {
  getEffectiveReducedMotion,
  useSettingsStore,
  useTableStore,
  useUiStore,
} from '@stores/index';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';

function getPlacementHeadline(placement: number): string {
  if (placement === 1) return '1st Place';
  if (placement === 2) return '2nd Place';
  return 'Eliminated';
}

export interface TournamentPodiumModalProps {
  readonly testID?: string;
}

export function TournamentPodiumModal({
  testID = 'tournament-podium-modal',
}: TournamentPodiumModalProps) {
  const { theme } = useTheme();

  const modal = useUiStore((s) => s.modal);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const closeModal = useUiStore((s) => s.closeModal);
  const openTableSetup = useUiStore((s) => s.openTableSetup);

  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const roomId = useTableStore((s) => s.roomId);
  const tournamentResult = useTableStore((s) => s.tournamentResult);
  const leaveTable = useTableStore((s) => s.leaveTable);

  const visible = modal === 'tournamentPodium' && tournamentResult !== null;
  const room = getRoomById(roomId);

  const placement = tournamentResult?.placement ?? 0;
  const totalPlayers = tournamentResult?.totalPlayers ?? 0;
  const payout = tournamentResult?.payout ?? 0;
  const prizePool = tournamentResult?.prizePool ?? 0;
  const headline = getPlacementHeadline(placement);
  const isWinner = placement === 1;

  const handlePlayAgain = () => {
    const targetRoomId = roomId;
    leaveTable();
    openTableSetup(targetRoomId);
  };

  const handleLeave = () => {
    leaveTable();
    closeModal();
  };

  return (
    <BottomSheet
      visible={visible}
      title={headline}
      subtitle={`${room.nameEn} • Finished ${placement} of ${totalPlayers}`}
      onClose={handleLeave}
      reducedMotion={reducedMotion}
      testID={testID}
    >
      <View style={styles.content}>
        <View
          style={[
            styles.payoutCard,
            {
              backgroundColor: theme.bgPrimary,
              borderColor: isWinner ? theme.accentSuccess : theme.borderSubtle,
            },
          ]}
        >
          <Text style={[styles.payoutLabel, { color: theme.textSecondary }]}>PRIZE PAYOUT</Text>
          <Text
            style={[
              styles.payoutValue,
              {
                color: payout > 0 ? theme.accentSuccess : theme.textPrimary,
              },
            ]}
          >
            +{formatChips(payout)}
          </Text>
          <Text style={[styles.prizePoolMeta, { color: theme.textSecondary }]}>
            Total Prize Pool: {formatChips(prizePool)}
          </Text>
        </View>

        <View style={styles.actions}>
          <PressableScale
            testID="podium-play-again"
            onPress={handlePlayAgain}
            reducedMotion={reducedMotion}
            style={[styles.primaryBtn, { backgroundColor: theme.accentPrimary }]}
          >
            <Text style={[styles.primaryBtnText, { color: theme.bgPrimary }]}>Play Again</Text>
          </PressableScale>

          <PressableScale
            testID="podium-leave"
            onPress={handleLeave}
            reducedMotion={reducedMotion}
            style={[styles.secondaryBtn, { borderColor: theme.borderSubtle }]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.textSecondary }]}>Leave</Text>
          </PressableScale>
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: SPACING.lg,
  },
  payoutCard: {
    borderRadius: RADII.tileRadius,
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  payoutLabel: {
    ...TYPOGRAPHY.caption,
    letterSpacing: 1.2,
    fontWeight: '700',
  },
  payoutValue: {
    ...TYPOGRAPHY.display,
    fontVariant: ['tabular-nums'],
  },
  prizePoolMeta: {
    ...TYPOGRAPHY.caption,
    fontVariant: ['tabular-nums'],
    marginTop: SPACING.xs,
  },
  actions: {
    gap: SPACING.sm + 2,
  },
  primaryBtn: {
    height: 50,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
  },
  secondaryBtn: {
    height: 44,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
  },
});
