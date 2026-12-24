import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import {
  BACK_CATALOG,
  CHIP_CATALOG,
  FACE_CATALOG,
  WHEEL_SEGMENTS,
  getWheelExpectedValue,
} from '@economy/cosmeticsCatalog';
import { PLAY_MONEY_DISCLAIMER_EN } from '@economy/houseRules';
import type { CosmeticItem, HubItemId } from '@economy/types';
import { formatChips } from '@economy/walletRules';
import { useUiStore } from '@stores/useUiStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';
import { HubScreenHeader } from './HubScreenHeader';

export interface Phase2PreviewScreenProps {
  item?: HubItemId | null;
  onBack?: () => void;
  testID?: string;
}

const ITEM_TITLES: Record<HubItemId, string> = {
  rewards: 'Rewards',
  wheel: 'Wheel',
  faces: 'Faces',
  backs: 'Backs',
  themes: 'Themes',
  chips: 'Chips',
  membership: 'Membership',
  settings: 'Settings',
};

const MEMBERSHIP_BENEFITS: readonly { title: string; detail: string }[] = [
  {
    title: 'Ad-Free Rewards',
    detail: 'Claim bonus Play Money chip reloads without watching rewarded ads.',
  },
  {
    title: '+25% Season XP',
    detail: 'Progress faster across player levels and seasonal cosmetic tracks.',
  },
  {
    title: 'Exclusive Cosmetic Themes',
    detail: 'Unlock Twilight (Soft Violet) and Ember (Warm Terracotta) palettes.',
  },
];

function formatUnlockSource(item: CosmeticItem): string {
  switch (item.unlockSource) {
    case 'default':
      return 'Active';
    case 'level':
      return item.unlockLevel !== undefined ? `Level ${item.unlockLevel}` : 'Level';
    case 'season':
      return item.unlockLevel !== undefined ? `Season L${item.unlockLevel}` : 'Season';
    case 'achievement':
      return 'Achievement';
    case 'membership':
      return 'Membership';
    case 'wheel':
      return 'Daily Wheel';
  }
}

function CardBackSwatch({ id, color, accent }: { id: string; color: string; accent: string }) {
  return (
    <Svg width={36} height={48} viewBox="0 0 36 48" fill="none">
      <Rect x={1.5} y={1.5} width={33} height={45} rx={6} stroke={color} strokeWidth={1.6} />
      {id === 'diagonal_stripes' ? (
        <>
          <Line x1={5} y1={16} x2={16} y2={5} stroke={accent} strokeWidth={1.6} />
          <Line x1={5} y1={28} x2={28} y2={5} stroke={color} strokeWidth={1.3} opacity={0.65} />
          <Line x1={5} y1={40} x2={31} y2={14} stroke={accent} strokeWidth={1.6} />
          <Line x1={14} y1={43} x2={31} y2={26} stroke={color} strokeWidth={1.3} opacity={0.65} />
        </>
      ) : id === 'geometric_grid' ? (
        <>
          <Path d="M18 8L29 24L18 40L7 24L18 8Z" stroke={accent} strokeWidth={1.5} />
          <Path d="M18 15L24 24L18 33L12 24L18 15Z" stroke={color} strokeWidth={1.2} />
        </>
      ) : id === 'royal_crown' ? (
        <Path
          d="M9 30L11 18L15.5 23L18 16L20.5 23L25 18L27 30H9Z"
          stroke={accent}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      ) : id === 'dot_matrix' ? (
        <>
          <Circle cx={12} cy={14} r={1.8} fill={accent} />
          <Circle cx={24} cy={14} r={1.8} fill={color} />
          <Circle cx={18} cy={24} r={2.1} fill={accent} />
          <Circle cx={12} cy={34} r={1.8} fill={color} />
          <Circle cx={24} cy={34} r={1.8} fill={accent} />
        </>
      ) : id === 'horizon_gradient' ? (
        <>
          <Rect x={6} y={9} width={24} height={9} rx={2} fill={accent} opacity={0.4} />
          <Rect x={6} y={20} width={24} height={9} rx={2} fill={accent} opacity={0.7} />
          <Rect x={6} y={31} width={24} height={8} rx={2} fill={color} opacity={0.45} />
        </>
      ) : (
        <>
          <Rect x={7} y={9} width={9} height={9} rx={1.5} stroke={accent} strokeWidth={1.3} />
          <Rect x={20} y={19} width={9} height={9} rx={1.5} stroke={accent} strokeWidth={1.3} />
          <Rect x={7} y={29} width={9} height={9} rx={1.5} stroke={color} strokeWidth={1.3} />
        </>
      )}
    </Svg>
  );
}

function ChipPreviewDisc({ color, accent }: { color: string; accent: string }) {
  return (
    <Svg width={36} height={36} viewBox="0 0 36 36" fill="none">
      <Circle cx={18} cy={18} r={15} stroke={color} strokeWidth={2.5} />
      <Circle cx={18} cy={18} r={9.5} stroke={accent} strokeWidth={1.7} />
      <Line x1={18} y1={3} x2={18} y2={8} stroke={accent} strokeWidth={2.2} />
      <Line x1={18} y1={28} x2={18} y2={33} stroke={accent} strokeWidth={2.2} />
      <Line x1={3} y1={18} x2={8} y2={18} stroke={accent} strokeWidth={2.2} />
      <Line x1={28} y1={18} x2={33} y2={18} stroke={accent} strokeWidth={2.2} />
    </Svg>
  );
}

export function Phase2PreviewScreen({ item: itemProp, onBack, testID }: Phase2PreviewScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useUiStore((s) => s.goBack);
  const storePreviewItem = useUiStore((s) => s.phase2PreviewItem);

  const activeItem: HubItemId = itemProp ?? storePreviewItem ?? 'wheel';
  const title = ITEM_TITLES[activeItem];
  const expectedValue = getWheelExpectedValue(WHEEL_SEGMENTS);
  const totalProbability = WHEEL_SEGMENTS.reduce((sum, seg) => sum + seg.weightPercent, 0);

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    goBack();
  }, [onBack, goBack]);

  const renderCatalogList = (
    catalog: readonly CosmeticItem[],
    kind: 'faces' | 'backs' | 'chips',
  ) => (
    <View style={styles.listStack}>
      {catalog.map((entry) => {
        const isActive = entry.unlockSource === 'default';
        return (
          <View
            key={entry.id}
            style={[
              styles.catalogCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: isActive ? theme.accentPrimary : theme.borderSubtle,
                borderWidth: isActive ? 1.5 : 1,
              },
            ]}
          >
            {kind === 'backs' ? (
              <CardBackSwatch
                id={entry.id}
                color={isActive ? theme.textPrimary : theme.textSecondary}
                accent={isActive ? theme.accentPrimary : theme.textSecondary}
              />
            ) : kind === 'chips' ? (
              <ChipPreviewDisc
                color={isActive ? theme.textPrimary : theme.textSecondary}
                accent={isActive ? theme.accentPrimary : theme.textSecondary}
              />
            ) : (
              <View
                style={[
                  styles.faceBadgePreview,
                  {
                    backgroundColor: theme.bgElevated,
                    borderColor: isActive ? theme.accentPrimary : theme.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.facePreviewRank, { color: theme.textPrimary }]}>A</Text>
                <Text
                  style={[
                    styles.facePreviewSuit,
                    { color: isActive ? theme.accentPrimary : theme.textSecondary },
                  ]}
                >
                  ♠
                </Text>
              </View>
            )}

            <View style={styles.catalogTextGroup}>
              <Text style={[styles.catalogTitle, { color: theme.textPrimary }]}>
                {entry.nameEn}
              </Text>
              <Text style={[styles.catalogSubtitle, { color: theme.textSecondary }]}>
                {entry.subtitleEn}
              </Text>
            </View>

            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: isActive ? theme.accentPrimary : theme.bgElevated,
                },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  {
                    color: isActive ? theme.bgPrimary : theme.textSecondary,
                  },
                ]}
              >
                {formatUnlockSource(entry)}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );

  return (
    <View
      testID={testID ?? 'phase2-preview-screen'}
      style={[
        styles.container,
        {
          backgroundColor: theme.bgPrimary,
          paddingTop: insets.top,
        },
      ]}
    >
      <HubScreenHeader title={title} onBack={handleBack} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.xl) + SPACING.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.bannerCard,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <View
            style={[
              styles.previewBadge,
              {
                backgroundColor: theme.bgElevated,
                borderColor: theme.accentPrimary,
              },
            ]}
          >
            <Text style={[styles.previewBadgeText, { color: theme.accentPrimary }]}>
              Phase 2 Preview
            </Text>
          </View>
          <Text style={[styles.bannerTitle, { color: theme.textPrimary }]}>
            {activeItem === 'membership' ? 'Suited Plus' : title}
          </Text>
          <Text style={[styles.bannerSubtitle, { color: theme.textSecondary }]}>
            {activeItem === 'wheel'
              ? 'Daily Wheel spins arrive in Phase 2 with fully disclosed, unchanging odds.'
              : activeItem === 'faces'
                ? 'Classic Minimal is active today. Additional card face styles arrive in Phase 2.'
                : activeItem === 'backs'
                  ? 'Diagonal Stripes is active today. Unlockable card back patterns arrive in Phase 2.'
                  : activeItem === 'chips'
                    ? 'Minimal Flat is active today. New Play Money chip styles arrive in Phase 2.'
                    : 'Optional cosmetic membership designed for clean ad-free play. No real-money chip sales. Ever.'}
          </Text>
        </View>

        {activeItem === 'wheel' ? (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
              8-SEGMENT ODDS TABLE
            </Text>
            <View
              testID="wheel-odds-table"
              style={[
                styles.tableCard,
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
                <Text style={[styles.colHeader, styles.colReward, { color: theme.textSecondary }]}>
                  Reward
                </Text>
                <Text style={[styles.colHeader, styles.colRight, { color: theme.textSecondary }]}>
                  Probability
                </Text>
              </View>

              {WHEEL_SEGMENTS.map((segment, idx) => (
                <View
                  key={segment.id}
                  style={[
                    styles.tableRow,
                    idx > 0 ? { borderTopWidth: 1, borderTopColor: theme.borderSubtle } : null,
                  ]}
                >
                  <View style={styles.colRewardGroup}>
                    <Text
                      style={[
                        styles.rowValueBold,
                        {
                          color: segment.isJackpot ? theme.accentWarning : theme.textPrimary,
                        },
                      ]}
                    >
                      {`${formatChips(segment.chips)} Chips`}
                    </Text>
                    {segment.isJackpot ? (
                      <View style={[styles.jackpotTag, { backgroundColor: theme.accentWarning }]}>
                        <Text style={[styles.jackpotTagText, { color: theme.bgPrimary }]}>
                          Jackpot
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.rowValue,
                      styles.colRight,
                      { color: segment.isJackpot ? theme.accentWarning : theme.textPrimary },
                    ]}
                  >
                    {`${segment.weightPercent}%`}
                  </Text>
                </View>
              ))}

              <View
                style={[
                  styles.evFooter,
                  {
                    backgroundColor: theme.bgElevated,
                    borderTopColor: theme.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.evText, { color: theme.textSecondary }]}>
                  {`Expected Value: ${formatChips(expectedValue)} chips / spin`}
                </Text>
                <Text style={[styles.evText, { color: theme.accentSuccess }]}>
                  {`Total: ${totalProbability}%`}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {activeItem === 'faces' ? (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
              CARD FACE STYLES ({FACE_CATALOG.length})
            </Text>
            {renderCatalogList(FACE_CATALOG, 'faces')}
          </View>
        ) : null}

        {activeItem === 'backs' ? (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
              CARD BACK PATTERNS ({BACK_CATALOG.length})
            </Text>
            {renderCatalogList(BACK_CATALOG, 'backs')}
          </View>
        ) : null}

        {activeItem === 'chips' ? (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
              CHIP STYLES ({CHIP_CATALOG.length})
            </Text>
            {renderCatalogList(CHIP_CATALOG, 'chips')}
          </View>
        ) : null}

        {activeItem === 'membership' ? (
          <View style={styles.section}>
            <Text style={[styles.sectionHeader, { color: theme.textSecondary }]}>
              SUITED PLUS BENEFITS
            </Text>
            <View style={styles.listStack}>
              {MEMBERSHIP_BENEFITS.map((benefit) => (
                <View
                  key={benefit.title}
                  style={[
                    styles.benefitCard,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <Text style={[styles.catalogTitle, { color: theme.textPrimary }]}>
                    {benefit.title}
                  </Text>
                  <Text style={[styles.catalogSubtitle, { color: theme.textSecondary }]}>
                    {benefit.detail}
                  </Text>
                </View>
              ))}
            </View>

            <View
              style={[
                styles.pledgeCard,
                {
                  backgroundColor: theme.bgSurface,
                  borderColor: theme.accentSuccess,
                },
              ]}
            >
              <Text style={[styles.pledgeTitle, { color: theme.accentSuccess }]}>
                No real-money chip sales. Ever.
              </Text>
              <Text style={[styles.catalogSubtitle, { color: theme.textSecondary }]}>
                {PLAY_MONEY_DISCLAIMER_EN}
              </Text>
            </View>
          </View>
        ) : null}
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
  bannerCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  previewBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  previewBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  bannerTitle: {
    fontSize: TYPOGRAPHY.h1.fontSize,
    lineHeight: TYPOGRAPHY.h1.lineHeight,
    fontWeight: TYPOGRAPHY.h1.fontWeight,
    letterSpacing: TYPOGRAPHY.h1.letterSpacing,
  },
  bannerSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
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
  tableCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: 1,
  },
  colHeader: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  colReward: {
    flex: 1,
  },
  colRewardGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  colRight: {
    textAlign: 'right',
    minWidth: 80,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  rowValueBold: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowValue: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  jackpotTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADII.buttonRadius,
  },
  jackpotTagText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  evFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderTopWidth: 1,
    gap: SPACING.sm,
  },
  evText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  listStack: {
    gap: SPACING.md,
  },
  catalogCard: {
    borderRadius: RADII.cardRadius,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  faceBadgePreview: {
    width: 36,
    height: 48,
    borderRadius: RADII.cardMiniRadius,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facePreviewRank: {
    fontSize: 14,
    lineHeight: 16,
    fontWeight: '700',
  },
  facePreviewSuit: {
    fontSize: 14,
    lineHeight: 15,
    fontWeight: '700',
  },
  catalogTextGroup: {
    flex: 1,
    gap: 2,
  },
  catalogTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
  },
  catalogSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  statusPill: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
    borderRadius: RADII.buttonRadius,
  },
  statusPillText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  benefitCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: 4,
  },
  pledgeCard: {
    borderRadius: RADII.cardRadius,
    borderWidth: 1.5,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  pledgeTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
  },
});
