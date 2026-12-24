import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '@components/common';
import { PlayingCard } from '@components/table';
import {
  HAND_RANKINGS_GUIDE,
  HOUSE_RULES_GUIDE_ITEMS,
  PLAY_MONEY_DISCLAIMER_EN,
} from '@economy/houseRules';
import { formatChips } from '@economy/walletRules';
import { codeToCard } from '@engine/deck';
import { SNG_BLIND_SCHEDULE } from '@engine/tournamentClock';
import type { CardCode } from '@engine/types';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';
import { HubScreenHeader } from './HubScreenHeader';

export interface HouseRulesScreenProps {
  mode?: 'rules' | 'rankings';
  onBack?: () => void;
  testID?: string;
}

interface RuleToggleItem {
  key: string;
  label: string;
  description: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
}

export function HouseRulesScreen({ mode = 'rules', onBack, testID }: HouseRulesScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useUiStore((s) => s.goBack);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);

  const fourColorDeck = useSettingsStore((s) => s.fourColorDeck);
  const autoMuckEnabled = useSettingsStore((s) => s.autoMuckEnabled);
  const showHandStrengthBadge = useSettingsStore((s) => s.showHandStrengthBadge);
  const straddleEnabled = useSettingsStore((s) => s.straddleEnabled);
  const runItTwiceEnabled = useSettingsStore((s) => s.runItTwiceEnabled);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);

  const setFourColorDeck = useSettingsStore((s) => s.setFourColorDeck);
  const setAutoMuckEnabled = useSettingsStore((s) => s.setAutoMuckEnabled);
  const setShowHandStrengthBadge = useSettingsStore((s) => s.setShowHandStrengthBadge);
  const setStraddleEnabled = useSettingsStore((s) => s.setStraddleEnabled);
  const setRunItTwiceEnabled = useSettingsStore((s) => s.setRunItTwiceEnabled);

  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const [activeMode, setActiveMode] = useState<'rules' | 'rankings'>(mode);

  useEffect(() => {
    setActiveMode(mode);
  }, [mode]);

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    goBack();
  }, [onBack, goBack]);

  const ruleToggles: RuleToggleItem[] = [
    {
      key: 'four_color',
      label: '4-Color Deck',
      description: 'Blue diamonds & green clubs (Default: Off)',
      value: fourColorDeck,
      onValueChange: setFourColorDeck,
    },
    {
      key: 'auto_muck',
      label: 'Auto-Muck',
      description: 'Hide losing hands at showdown (Default: On)',
      value: autoMuckEnabled,
      onValueChange: setAutoMuckEnabled,
    },
    {
      key: 'hand_strength',
      label: 'Show Hand Strength',
      description: 'Live made-hand indicator badge (Default: On)',
      value: showHandStrengthBadge,
      onValueChange: setShowHandStrengthBadge,
    },
    {
      key: 'straddle',
      label: 'Straddle (Optional NLHE)',
      description: 'UTG live blind straddle option (Default: Off)',
      value: straddleEnabled,
      onValueChange: setStraddleEnabled,
    },
    {
      key: 'run_it_twice',
      label: 'Run It Twice (Optional NLHE)',
      description: 'Deal remaining board twice all-in (Default: Off)',
      value: runItTwiceEnabled,
      onValueChange: setRunItTwiceEnabled,
    },
  ];

  const headerTitle = activeMode === 'rankings' ? 'Hand Rankings' : 'House Rules';

  return (
    <View
      testID={testID ?? 'house-rules-screen'}
      style={[
        styles.container,
        {
          backgroundColor: theme.bgPrimary,
          paddingTop: insets.top,
        },
      ]}
    >
      <HubScreenHeader title={headerTitle} onBack={handleBack} />

      <View style={styles.tabBarWrap}>
        <View
          style={[
            styles.tabTrack,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <PressableScale
            testID="house-rules-tab-rules"
            accessibilityRole="button"
            accessibilityLabel={activeMode === 'rules' ? 'House Rules, selected' : 'House Rules'}
            reducedMotion={reducedMotion}
            onPress={() => setActiveMode('rules')}
            style={[
              styles.tabItem,
              activeMode === 'rules' ? { backgroundColor: theme.accentPrimary } : null,
            ]}
          >
            <Text
              style={[
                styles.tabText,
                {
                  color: activeMode === 'rules' ? theme.bgPrimary : theme.textSecondary,
                },
              ]}
            >
              House Rules
            </Text>
          </PressableScale>
          <PressableScale
            testID="house-rules-tab-rankings"
            accessibilityRole="button"
            accessibilityLabel={
              activeMode === 'rankings' ? 'Hand Rankings, selected' : 'Hand Rankings'
            }
            reducedMotion={reducedMotion}
            onPress={() => setActiveMode('rankings')}
            style={[
              styles.tabItem,
              activeMode === 'rankings' ? { backgroundColor: theme.accentPrimary } : null,
            ]}
          >
            <Text
              style={[
                styles.tabText,
                {
                  color: activeMode === 'rankings' ? theme.bgPrimary : theme.textSecondary,
                },
              ]}
            >
              Hand Rankings
            </Text>
          </PressableScale>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.xl) + SPACING.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {activeMode === 'rules' ? (
          <>
            {/* Interactive House Rules Toggles */}
            <View style={styles.section}>
              <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
                TABLE PREFERENCES
              </Text>
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: theme.bgSurface,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                {ruleToggles.map((item, idx) => (
                  <View
                    key={item.key}
                    style={[
                      styles.toggleRow,
                      idx > 0 ? { borderTopWidth: 1, borderTopColor: theme.borderSubtle } : null,
                    ]}
                  >
                    <View style={styles.toggleTextGroup}>
                      <Text style={[styles.rowTitle, { color: theme.textPrimary }]}>
                        {item.label}
                      </Text>
                      <Text style={[styles.rowSub, { color: theme.textSecondary }]}>
                        {item.description}
                      </Text>
                    </View>
                    <Switch
                      testID={`house-rules-toggle-${item.key}`}
                      value={item.value}
                      onValueChange={item.onValueChange}
                      trackColor={{ false: theme.bgElevated, true: theme.accentPrimary }}
                      thumbColor={item.value ? theme.bgPrimary : theme.textSecondary}
                    />
                  </View>
                ))}
              </View>
            </View>

            {/* Concise House Rules Guide Cards */}
            <View style={styles.section}>
              <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
                STANDARD NLHE RULES
              </Text>
              <View style={styles.guideStack}>
                {HOUSE_RULES_GUIDE_ITEMS.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.guideCard,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={[styles.guideTitle, { color: theme.textPrimary }]}>
                      {item.titleEn}
                    </Text>
                    <Text style={[styles.guideSummary, { color: theme.textSecondary }]}>
                      {item.summaryEn}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Sit & Go Blind Schedule */}
            <View style={styles.section}>
              <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
                SIT & GO BLIND SCHEDULE
              </Text>
              <View
                testID="sng-blind-schedule-table"
                style={[
                  styles.card,
                  {
                    backgroundColor: theme.bgSurface,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                <View
                  style={[
                    styles.tableHeaderRow,
                    {
                      backgroundColor: theme.bgElevated,
                      borderBottomColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <Text style={[styles.tableColHeader, { color: theme.textSecondary }]}>Level</Text>
                  <Text
                    style={[
                      styles.tableColHeader,
                      styles.tableAlignRight,
                      { color: theme.textSecondary },
                    ]}
                  >
                    Small Blind
                  </Text>
                  <Text
                    style={[
                      styles.tableColHeader,
                      styles.tableAlignRight,
                      { color: theme.textSecondary },
                    ]}
                  >
                    Big Blind
                  </Text>
                </View>

                {SNG_BLIND_SCHEDULE.map((row, idx) => (
                  <View
                    key={row.level}
                    style={[
                      styles.tableDataRow,
                      idx > 0 ? { borderTopWidth: 1, borderTopColor: theme.borderSubtle } : null,
                    ]}
                  >
                    <Text style={[styles.tableCell, { color: theme.textPrimary }]}>
                      {`Level ${row.level}`}
                    </Text>
                    <Text
                      style={[
                        styles.tableCell,
                        styles.tableAlignRight,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {formatChips(row.smallBlind)}
                    </Text>
                    <Text
                      style={[
                        styles.tableCellBold,
                        styles.tableAlignRight,
                        { color: theme.textPrimary },
                      ]}
                    >
                      {formatChips(row.bigBlind)}
                    </Text>
                  </View>
                ))}

                <View
                  style={[
                    styles.tableFootnote,
                    { borderTopWidth: 1, borderTopColor: theme.borderSubtle },
                  ]}
                >
                  <Text style={[styles.rowSub, { color: theme.textSecondary }]}>
                    Beyond Level 9, blinds double each level starting at 500 / 1,000.
                  </Text>
                </View>
              </View>
            </View>
          </>
        ) : (
          /* Hand Rankings Guide */
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
              HIGHEST TO LOWEST
            </Text>
            <View testID="hand-rankings-list" style={styles.guideStack}>
              {HAND_RANKINGS_GUIDE.map((item) => (
                <View
                  key={item.rank}
                  style={[
                    styles.rankingCard,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.rankingHeaderRow}>
                    <View
                      style={[
                        styles.rankBadge,
                        {
                          backgroundColor: item.rank <= 3 ? theme.accentPrimary : theme.bgElevated,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.rankBadgeText,
                          {
                            color: item.rank <= 3 ? theme.bgPrimary : theme.textPrimary,
                          },
                        ]}
                      >
                        {`#${item.rank}`}
                      </Text>
                    </View>
                    <View style={styles.rankingTextGroup}>
                      <Text style={[styles.guideTitle, { color: theme.textPrimary }]}>
                        {item.label}
                      </Text>
                      <Text style={[styles.guideSummary, { color: theme.textSecondary }]}>
                        {item.descriptionEn}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.miniCardsRow}>
                    {item.exampleCards.map((code) => (
                      <PlayingCard
                        key={`${item.rank}-${code}`}
                        cardId={codeToCard(code as CardCode)}
                        faceUp
                        size="mini"
                        fourColorDeck={fourColorDeck}
                        reducedMotion={reducedMotion}
                      />
                    ))}
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Explicit Play Money Disclaimer */}
        <View
          testID="house-rules-disclaimer"
          style={[
            styles.disclaimerCard,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Text style={[styles.guideTitle, { color: theme.textPrimary }]}>Play Money Notice</Text>
          <Text style={[styles.guideSummary, { color: theme.textSecondary }]}>
            {PLAY_MONEY_DISCLAIMER_EN}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabBarWrap: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  tabTrack: {
    flexDirection: 'row',
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADII.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  toggleTextGroup: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 20,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 16,
    fontWeight: '500',
  },
  guideStack: {
    gap: SPACING.md,
  },
  guideCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  guideTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
  },
  guideSummary: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: 1,
  },
  tableColHeader: {
    flex: 1,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  tableDataRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
  },
  tableCell: {
    flex: 1,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  tableCellBold: {
    flex: 1,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tableAlignRight: {
    textAlign: 'right',
  },
  tableFootnote: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
  },
  rankingCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  rankingHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  rankBadge: {
    minWidth: 34,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 5,
    borderRadius: RADII.cardMiniRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rankingTextGroup: {
    flex: 1,
    gap: 2,
  },
  miniCardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  disclaimerCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
});
