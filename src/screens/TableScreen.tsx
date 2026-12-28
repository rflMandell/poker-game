import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@components/common';
import { ActionBar, CommunityBoard, PlayingCard, SeatPod, TopHud } from '@components/table';
import { getRoomById } from '@economy/rooms';
import {
  LOW_BALANCE_THRESHOLD,
  computeLevelProgress,
  formatChips,
  getDailyBonusStatus,
  getFreeReloadStatus,
} from '@economy/walletRules';
import { getLegalActions } from '@engine/bettingRules';
import { evaluateHand } from '@engine/handEvaluator';
import type { HandCategoryLabel, LegalActionBounds, TablePhase, TableState } from '@engine/types';
import {
  getEffectiveReducedMotion,
  usePlayerStore,
  useSettingsStore,
  useTableStore,
  useUiStore,
} from '@stores/index';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';
import { computeTableLayout } from '@theme/responsiveLayout';

const HERO_SEAT_INDEX = 0;

const BETTING_PHASES: ReadonlySet<TablePhase> = new Set<TablePhase>([
  'PREFLOP',
  'FLOP',
  'TURN',
  'RIVER',
]);

const EMPTY_BOUNDS: LegalActionBounds = {
  seatIndex: HERO_SEAT_INDEX,
  toCall: 0,
  canFold: false,
  canCheck: false,
  canCall: false,
  callAmount: 0,
  canBet: false,
  minBet: 0,
  maxBet: 0,
  canRaise: false,
  minRaiseTo: 0,
  maxRaiseTo: 0,
  canAllIn: false,
  allInAmount: 0,
};

function getInitials(name: string): string {
  const parts = name.split(/[_\s]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.charAt(0) ?? ''}${parts[1]?.charAt(0) ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'AI';
}

function getBlindLabel(state: TableState, seatIndex: number): 'SB' | 'BB' | null {
  if (state.sbSeatIndex === seatIndex) return 'SB';
  if (state.bbSeatIndex === seatIndex) return 'BB';
  return null;
}

function formatLastAction(badge?: { label: string; amount?: number }): string | undefined {
  if (!badge) return undefined;
  if (badge.amount !== undefined && badge.amount > 0) {
    return `${badge.label} ${formatChips(badge.amount, true)}`;
  }
  return badge.label;
}

export interface TableScreenProps {
  readonly testID?: string;
}

export function TableScreen({ testID = 'table-screen' }: TableScreenProps) {
  const { theme } = useTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const tableState = useTableStore((s) => s.tableState);
  const roomId = useTableStore((s) => s.roomId);
  const mode = useTableStore((s) => s.mode);
  const storedMaxSeats = useTableStore((s) => s.maxSeats);
  const botsBySeat = useTableStore((s) => s.botsBySeat);
  const lastActionBySeat = useTableStore((s) => s.lastActionBySeat);
  const preAction = useTableStore((s) => s.preAction);
  const showdownBanner = useTableStore((s) => s.showdownBanner);
  const blindsUpBanner = useTableStore((s) => s.blindsUpBanner);
  const tournamentResult = useTableStore((s) => s.tournamentResult);
  const needsRebuy = useTableStore((s) => s.needsRebuy);
  const hasResumableSnapshot = useTableStore((s) => s.hasResumableSnapshot);
  const dispatchHumanAction = useTableStore((s) => s.dispatchHumanAction);
  const setPreAction = useTableStore((s) => s.setPreAction);
  const advanceToNextHand = useTableStore((s) => s.advanceToNextHand);
  const resumeSavedMatch = useTableStore((s) => s.resumeSavedMatch);
  const checkResumableSnapshot = useTableStore((s) => s.checkResumableSnapshot);

  const profile = usePlayerStore((s) => s.profile);
  const lastDailyBonusAt = usePlayerStore((s) => s.lastDailyBonusAt);
  const dailyBonusStreak = usePlayerStore((s) => s.dailyBonusStreak);
  const lastFreeRefillAt = usePlayerStore((s) => s.lastFreeRefillAt);

  const fourColorDeck = useSettingsStore((s) => s.fourColorDeck);
  const showHandStrengthBadge = useSettingsStore((s) => s.showHandStrengthBadge);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);

  const modal = useUiStore((s) => s.modal);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);
  const navigate = useUiStore((s) => s.navigate);
  const openModal = useUiStore((s) => s.openModal);
  const openTableSetup = useUiStore((s) => s.openTableSetup);

  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);
  const activeMaxSeats = tableState ? tableState.config.maxSeats : storedMaxSeats;
  const room = getRoomById(roomId);
  const bankroll = profile?.chipBalance ?? 0;

  const levelProgress = useMemo(() => computeLevelProgress(profile?.xp ?? 0), [profile?.xp]);

  const hasClaimableReward = useMemo(() => {
    const now = Date.now();
    return (
      getDailyBonusStatus(lastDailyBonusAt, dailyBonusStreak, now).canClaim ||
      getFreeReloadStatus(lastFreeRefillAt, now).canClaim
    );
  }, [dailyBonusStreak, lastDailyBonusAt, lastFreeRefillAt]);

  const layout = useMemo(
    () =>
      computeTableLayout({
        width,
        height,
        insets,
        maxSeats: activeMaxSeats,
      }),
    [activeMaxSeats, height, insets, width],
  );

  useEffect(() => {
    if (!tableState) {
      checkResumableSnapshot();
    }
  }, [checkResumableSnapshot, tableState]);

  useEffect(() => {
    if (tournamentResult !== null && tableState?.phase === 'TOURNAMENT_END' && modal === 'none') {
      openModal('tournamentPodium');
    }
  }, [modal, openModal, tableState?.phase, tournamentResult]);

  useEffect(() => {
    if (needsRebuy && mode === 'cash' && modal === 'none') {
      if (bankroll < LOW_BALANCE_THRESHOLD && bankroll < room.minBuyIn) {
        openModal('outOfChips');
      } else {
        openModal('rebuy');
      }
    }
  }, [bankroll, modal, mode, needsRebuy, openModal, room.minBuyIn]);

  const blindsLabel = useMemo(() => {
    const sb = tableState ? tableState.config.smallBlind : room.smallBlind;
    const bb = tableState ? tableState.config.bigBlind : room.bigBlind;
    const base = `${formatChips(sb, true)}/${formatChips(bb, true)}`;
    if (tableState && mode === 'tournament') {
      return `${base} • L${tableState.blindLevelIndex + 1}`;
    }
    return base;
  }, [mode, room.bigBlind, room.smallBlind, tableState]);

  const handlePressBankroll = () => {
    if (!tableState) {
      if (bankroll < LOW_BALANCE_THRESHOLD) {
        openModal('outOfChips');
      } else {
        openTableSetup(roomId);
      }
      return;
    }

    if (mode === 'cash' && (tableState.phase === 'HAND_OVER' || tableState.phase === 'IDLE')) {
      openModal('rebuy');
      return;
    }

    if (bankroll < LOW_BALANCE_THRESHOLD) {
      openModal('outOfChips');
    } else {
      navigate('rewards');
    }
  };

  const handlePressDealInIdle = () => {
    if (bankroll < LOW_BALANCE_THRESHOLD) {
      openModal('outOfChips');
    } else {
      openTableSetup(roomId);
    }
  };

  const heroSeat = tableState?.seats.find((s) => s.seatIndex === HERO_SEAT_INDEX) ?? null;

  const opponents = useMemo(
    () => (tableState ? tableState.seats.filter((s) => s.seatIndex > HERO_SEAT_INDEX) : []),
    [tableState],
  );

  const isHandOver = tableState?.phase === 'HAND_OVER';
  const isTournamentEnd = tableState?.phase === 'TOURNAMENT_END';
  const isBettingPhase = tableState !== null && BETTING_PHASES.has(tableState.phase);
  const isHeroTurn =
    isBettingPhase && tableState.actionSeatIndex === HERO_SEAT_INDEX && !isHandOver;

  const legalBounds = useMemo<LegalActionBounds>(() => {
    if (!tableState || !isBettingPhase || !heroSeat) {
      return EMPTY_BOUNDS;
    }
    try {
      return getLegalActions(tableState, HERO_SEAT_INDEX);
    } catch {
      return EMPTY_BOUNDS;
    }
  }, [heroSeat, isBettingPhase, tableState]);

  const potTotal = useMemo(() => {
    if (!tableState) return 0;
    return tableState.pots.reduce((sum, pot) => sum + pot.amount, 0);
  }, [tableState]);

  const heroHandLabel = useMemo<HandCategoryLabel | null>(() => {
    if (!tableState || !heroSeat) return null;
    const showdownLabel = showdownBanner?.handLabelsBySeat[HERO_SEAT_INDEX];
    if (showdownLabel) return showdownLabel;

    if (
      !showHandStrengthBadge ||
      heroSeat.folded ||
      !heroSeat.holeCards ||
      tableState.communityCards.length < 3
    ) {
      return null;
    }

    try {
      return evaluateHand([...heroSeat.holeCards, ...tableState.communityCards], heroSeat.holeCards)
        .label;
    } catch {
      return null;
    }
  }, [heroSeat, showHandStrengthBadge, showdownBanner, tableState]);

  const canRevealOpponentCards = useMemo(() => {
    if (!tableState) return false;
    if (
      tableState.phase === 'ALL_IN_RUNOUT' ||
      tableState.phase === 'SHOWDOWN' ||
      tableState.phase === 'TOURNAMENT_END'
    ) {
      return true;
    }
    return tableState.phase === 'HAND_OVER' && Boolean(tableState.lastHandResult?.wentToShowdown);
  }, [tableState]);

  const canTopUpNow =
    tableState !== null &&
    mode === 'cash' &&
    (tableState.phase === 'HAND_OVER' || tableState.phase === 'IDLE');

  // Idle state: no active table session
  if (!tableState) {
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
        <TopHud
          level={levelProgress.level}
          levelProgressRatio={levelProgress.progressRatio}
          bankroll={bankroll}
          roomLabel={room.nameEn}
          blindsLabel={blindsLabel}
          hasClaimableReward={hasClaimableReward}
          onPressJourney={() => navigate('journey')}
          onPressBankroll={handlePressBankroll}
          onPressMenu={() => openModal('menuHub')}
          compact={layout.isLandscape}
        />

        <View
          style={[styles.idleContainer, { paddingBottom: Math.max(insets.bottom, SPACING.xl) }]}
        >
          <View
            style={[
              styles.idleRoomBadge,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.idleRoomText, { color: theme.textSecondary }]}>
              {room.nameEn} {'\u2022'} {blindsLabel}
            </Text>
          </View>

          <Text
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={[styles.idleSpade, { color: theme.textPrimary }]}
          >
            {'\u2660'}
          </Text>
          <Text style={[styles.idleTitle, { color: theme.textPrimary }]}>Suited Poker</Text>
          <Text style={[styles.idleSubtitle, { color: theme.textSecondary }]}>
            Play money only {'\u2022'} No real cash
          </Text>

          <View style={styles.idleCtaGroup}>
            <PressableScale
              testID="table-idle-deal-in"
              accessibilityLabel="Deal In"
              onPress={handlePressDealInIdle}
              reducedMotion={reducedMotion}
              style={[styles.primaryCta, { backgroundColor: theme.accentPrimary }]}
            >
              <Text style={[styles.primaryCtaText, { color: theme.bgPrimary }]}>Deal In</Text>
            </PressableScale>

            {hasResumableSnapshot ? (
              <PressableScale
                testID="table-idle-resume"
                accessibilityLabel="Resume Match"
                onPress={() => resumeSavedMatch()}
                reducedMotion={reducedMotion}
                style={[
                  styles.secondaryCta,
                  {
                    backgroundColor: theme.bgSurface,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.secondaryCtaText, { color: theme.textPrimary }]}>
                  Resume Match
                </Text>
              </PressableScale>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  const heroBlindLabel = getBlindLabel(tableState, HERO_SEAT_INDEX);
  const heroIsDealer = tableState.buttonSeatIndex === HERO_SEAT_INDEX;
  const heroCard0 = heroSeat?.holeCards?.[0] ?? null;
  const heroCard1 = heroSeat?.holeCards?.[1] ?? null;
  const cardOverlap = Math.round(layout.heroCardSize.width * 0.14);

  const arenaContent = (
    <View style={[styles.arena, { backgroundColor: theme.bgPrimary }]}>
      {/* Opponent Seat Arc */}
      <View pointerEvents="box-none" style={styles.opponentLayer}>
        {opponents.map((seat) => {
          const pos = layout.opponentSeatPositions.find((p) => p.seatIndex === seat.seatIndex);
          if (!pos) return null;

          const bot = botsBySeat[seat.seatIndex];
          const displayName = bot?.displayName ?? `Seat ${seat.seatIndex + 1}`;
          const initials = bot?.initials ?? getInitials(displayName);
          const relX = pos.x - insets.left;
          const relY = pos.y - layout.topHudHeight;
          const revealSeatCards = canRevealOpponentCards && !seat.folded && seat.holeCards !== null;

          return (
            <View
              key={seat.seatIndex}
              style={[
                styles.seatAnchor,
                {
                  left: relX,
                  top: relY,
                  transform: [{ translateX: -54 }, { translateY: -36 }],
                },
              ]}
            >
              <SeatPod
                seatIndex={seat.seatIndex}
                displayName={displayName}
                initials={initials}
                stack={seat.stack}
                isActive={tableState.actionSeatIndex === seat.seatIndex && isBettingPhase}
                isFolded={seat.folded}
                isAllIn={seat.allIn}
                isBusted={seat.status === 'BUSTED'}
                isDealer={tableState.buttonSeatIndex === seat.seatIndex}
                blindLabel={getBlindLabel(tableState, seat.seatIndex)}
                accentColor={bot?.accentColor}
                holeCards={seat.holeCards}
                revealHoleCards={revealSeatCards}
                lastActionLabel={formatLastAction(lastActionBySeat[seat.seatIndex])}
                handLabel={showdownBanner?.handLabelsBySeat[seat.seatIndex] ?? null}
                fourColorDeck={fourColorDeck}
                reducedMotion={reducedMotion}
                miniCardSize={layout.miniCardSize}
                testID={`seat-pod-${seat.seatIndex}`}
              />
            </View>
          );
        })}
      </View>

      {/* Center Community Board & Blinds Up Banner */}
      <View style={[styles.boardWrapper, layout.isLandscape && styles.boardWrapperLandscape]}>
        {blindsUpBanner && mode === 'tournament' ? (
          <View
            testID="blinds-up-banner"
            style={[
              styles.blindsUpBanner,
              {
                backgroundColor: theme.bgElevated,
                borderColor: theme.accentWarning,
              },
            ]}
          >
            <Text style={[styles.blindsUpText, { color: theme.accentWarning }]}>
              Blinds Up! Level {blindsUpBanner.level} (
              {formatChips(blindsUpBanner.smallBlind, true)}/
              {formatChips(blindsUpBanner.bigBlind, true)})
            </Text>
          </View>
        ) : null}

        <CommunityBoard
          communityCards={tableState.communityCards}
          pots={tableState.pots}
          winningCardIds={showdownBanner?.winningCards}
          showdownHeadline={showdownBanner?.headline}
          showdownSubline={showdownBanner?.subline}
          heroWon={showdownBanner?.heroWon}
          baseUnit={tableState.config.bigBlind}
          boardCardSize={layout.boardCardSize}
          fourColorDeck={fourColorDeck}
          reducedMotion={reducedMotion}
          testID="community-board"
        />
      </View>

      {/* Hero Zone */}
      <View style={[styles.heroZone, layout.isLandscape && styles.heroZoneLandscape]}>
        <View style={styles.heroCardsRow}>
          <View style={styles.heroPositionBadges}>
            {heroIsDealer ? (
              <View style={[styles.positionPill, { backgroundColor: theme.textPrimary }]}>
                <Text style={[styles.positionPillText, { color: theme.bgPrimary }]}>D</Text>
              </View>
            ) : null}
            {heroBlindLabel ? (
              <View
                style={[
                  styles.positionPill,
                  {
                    backgroundColor: theme.bgElevated,
                    borderColor: theme.borderSubtle,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text style={[styles.positionPillText, { color: theme.textSecondary }]}>
                  {heroBlindLabel}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.heroCardPair}>
            <View style={{ marginRight: -cardOverlap }}>
              <PlayingCard
                cardId={heroCard0}
                faceUp={heroCard0 !== null}
                size="hero"
                width={layout.heroCardSize.width}
                height={layout.heroCardSize.height}
                tiltDeg={-3}
                dimmed={Boolean(heroSeat?.folded)}
                fourColorDeck={fourColorDeck}
                reducedMotion={reducedMotion}
                testID="hero-card-0"
              />
            </View>
            <PlayingCard
              cardId={heroCard1}
              faceUp={heroCard1 !== null}
              size="hero"
              width={layout.heroCardSize.width}
              height={layout.heroCardSize.height}
              tiltDeg={3}
              dimmed={Boolean(heroSeat?.folded)}
              fourColorDeck={fourColorDeck}
              reducedMotion={reducedMotion}
              testID="hero-card-1"
            />
          </View>
        </View>

        <View style={styles.heroFooterRow}>
          <PressableScale
            testID="hero-stack-pill"
            accessibilityLabel={`Your stack ${heroSeat?.stack ?? 0}`}
            disabled={!canTopUpNow}
            onPress={() => openModal('rebuy')}
            reducedMotion={reducedMotion}
            style={[
              styles.heroFooterPill,
              {
                backgroundColor: theme.bgSurface,
                borderColor:
                  tableState.actionSeatIndex === HERO_SEAT_INDEX && isBettingPhase
                    ? theme.accentPrimary
                    : theme.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.heroFooterLabel, { color: theme.textSecondary }]}>You: </Text>
            <Text style={[styles.heroFooterValue, { color: theme.textPrimary }]}>
              {formatChips(heroSeat?.stack ?? 0)}
            </Text>
          </PressableScale>

          {heroHandLabel ? (
            <View
              testID="hero-hand-badge"
              style={[
                styles.handLabelPill,
                {
                  backgroundColor: theme.bgElevated,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.handLabelText, { color: theme.accentSuccess }]}>
                {heroHandLabel}
              </Text>
            </View>
          ) : null}

          {heroSeat?.allIn ? (
            <View style={[styles.statusPill, { backgroundColor: theme.accentDanger }]}>
              <Text style={[styles.statusPillText, { color: theme.bgPrimary }]}>All-In</Text>
            </View>
          ) : heroSeat?.folded ? (
            <View style={[styles.statusPill, { backgroundColor: theme.bgElevated }]}>
              <Text style={[styles.statusPillText, { color: theme.textSecondary }]}>Folded</Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );

  // Landscape: Asymmetric 2-column layout
  if (layout.isLandscape) {
    return (
      <View
        testID={testID}
        style={[
          styles.landscapeRoot,
          {
            backgroundColor: theme.bgPrimary,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <View style={[styles.landscapeTableCol, { paddingTop: insets.top }]}>
          <TopHud
            level={levelProgress.level}
            levelProgressRatio={levelProgress.progressRatio}
            bankroll={bankroll}
            roomLabel={room.nameEn}
            blindsLabel={blindsLabel}
            hasClaimableReward={hasClaimableReward}
            onPressJourney={() => navigate('journey')}
            onPressBankroll={handlePressBankroll}
            onPressMenu={() => openModal('menuHub')}
            compact
          />
          {arenaContent}
        </View>

        <View
          style={[
            styles.landscapeActionCol,
            {
              width: layout.actionPanelWidth,
              backgroundColor: theme.bgSurface,
              borderLeftColor: theme.borderSubtle,
              paddingTop: Math.max(insets.top, SPACING.sm),
              paddingBottom: Math.max(insets.bottom, SPACING.sm),
            },
          ]}
        >
          <View style={styles.landscapeActionHeader}>
            <Text
              numberOfLines={1}
              style={[styles.landscapeRoomText, { color: theme.textSecondary }]}
            >
              {mode === 'tournament' ? 'Sit & Go' : 'Cash Game'}
            </Text>
            <PressableScale
              testID="landscape-menu-button"
              accessibilityLabel="Open menu"
              onPress={() => openModal('menuHub')}
              reducedMotion={reducedMotion}
              style={[
                styles.compactMenuBtn,
                {
                  backgroundColor: theme.bgElevated,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.compactMenuText, { color: theme.textPrimary }]}>Menu</Text>
            </PressableScale>
          </View>

          <View style={styles.landscapeActionBody}>
            <ActionBar
              layout="landscape"
              isHeroTurn={isHeroTurn}
              isHandOver={Boolean(isHandOver || isTournamentEnd)}
              bounds={legalBounds}
              potTotal={potTotal}
              bigBlind={tableState.config.bigBlind}
              isPreflop={tableState.phase === 'PREFLOP'}
              preAction={preAction}
              onAction={dispatchHumanAction}
              onSelectPreAction={setPreAction}
              onNextHand={() => {
                if (isTournamentEnd) {
                  openModal('tournamentPodium');
                } else {
                  advanceToNextHand();
                }
              }}
              heroSeatIndex={HERO_SEAT_INDEX}
              reducedMotion={reducedMotion}
              testID="action-bar"
            />
          </View>
        </View>
      </View>
    );
  }

  // Portrait: One-handed vertical layout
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
      <TopHud
        level={levelProgress.level}
        levelProgressRatio={levelProgress.progressRatio}
        bankroll={bankroll}
        roomLabel={room.nameEn}
        blindsLabel={blindsLabel}
        hasClaimableReward={hasClaimableReward}
        onPressJourney={() => navigate('journey')}
        onPressBankroll={handlePressBankroll}
        onPressMenu={() => openModal('menuHub')}
      />

      {arenaContent}

      <View
        style={[
          styles.portraitActionDock,
          {
            backgroundColor: theme.bgSurface,
            borderTopColor: theme.borderSubtle,
            paddingBottom: Math.max(insets.bottom, SPACING.sm),
          },
        ]}
      >
        <ActionBar
          layout="portrait"
          isHeroTurn={isHeroTurn}
          isHandOver={Boolean(isHandOver || isTournamentEnd)}
          bounds={legalBounds}
          potTotal={potTotal}
          bigBlind={tableState.config.bigBlind}
          isPreflop={tableState.phase === 'PREFLOP'}
          preAction={preAction}
          onAction={dispatchHumanAction}
          onSelectPreAction={setPreAction}
          onNextHand={() => {
            if (isTournamentEnd) {
              openModal('tournamentPodium');
            } else {
              advanceToNextHand();
            }
          }}
          heroSeatIndex={HERO_SEAT_INDEX}
          reducedMotion={reducedMotion}
          testID="action-bar"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  landscapeRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  landscapeTableCol: {
    flex: 1,
  },
  landscapeActionCol: {
    borderLeftWidth: 1,
    paddingHorizontal: SPACING.md,
  },
  landscapeActionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  landscapeRoomText: {
    ...TYPOGRAPHY.caption,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  compactMenuBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  compactMenuText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
  },
  landscapeActionBody: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  idleContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  idleRoomBadge: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    marginBottom: SPACING.xl,
  },
  idleRoomText: {
    ...TYPOGRAPHY.caption,
    fontVariant: ['tabular-nums'],
  },
  idleSpade: {
    fontSize: 52,
    lineHeight: 60,
    fontWeight: '700',
    marginBottom: SPACING.sm,
  },
  idleTitle: {
    ...TYPOGRAPHY.display,
    textAlign: 'center',
  },
  idleSubtitle: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.xs,
    textAlign: 'center',
  },
  idleCtaGroup: {
    width: '100%',
    maxWidth: 280,
    marginTop: SPACING['2xl'],
    gap: SPACING.md,
  },
  primaryCta: {
    height: 52,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCtaText: {
    ...TYPOGRAPHY.h2,
    fontWeight: '700',
  },
  secondaryCta: {
    height: 48,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryCtaText: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
  },
  arena: {
    flex: 1,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  opponentLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  seatAnchor: {
    position: 'absolute',
  },
  boardWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: '30%',
    paddingHorizontal: SPACING.sm,
  },
  boardWrapperLandscape: {
    paddingTop: '14%',
  },
  blindsUpBanner: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    marginBottom: SPACING.sm,
  },
  blindsUpText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  heroZone: {
    alignItems: 'center',
    paddingBottom: SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  heroZoneLandscape: {
    paddingBottom: SPACING.sm,
  },
  heroCardsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  heroPositionBadges: {
    flexDirection: 'column',
    gap: SPACING.xs,
    marginRight: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  positionPill: {
    minWidth: 26,
    height: 22,
    paddingHorizontal: SPACING.xs + 2,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionPillText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
    fontSize: 11,
  },
  heroCardPair: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  heroFooterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  heroFooterLabel: {
    ...TYPOGRAPHY.caption,
  },
  heroFooterValue: {
    ...TYPOGRAPHY.chipValue,
    fontVariant: ['tabular-nums'],
  },
  handLabelPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  handLabelText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  statusPill: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.buttonRadius,
  },
  statusPillText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  portraitActionDock: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
  },
});
