import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '@components/common';
import { ChipStack, PlayingCard } from '@components/table';
import { THEME_CATALOG } from '@economy/cosmeticsCatalog';
import type { ThemeCosmeticItem } from '@economy/types';
import { usePlayerStore } from '@stores/usePlayerStore';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { RADII, SPACING, THEMES, TYPOGRAPHY, useTheme, type ThemeId } from '@theme/index';
import { HubScreenHeader } from './HubScreenHeader';

export interface ThemesScreenProps {
  onBack?: () => void;
  testID?: string;
}

const SAMPLE_ACE_SPADES = 3 * 13 + 12; // 51
const SAMPLE_KING_HEARTS = 2 * 13 + 11; // 37

function getUnlockLabel(item: ThemeCosmeticItem): string {
  if (item.unlockSource === 'level' && item.unlockLevel !== undefined) {
    return `Level ${item.unlockLevel}`;
  }
  if (item.unlockSource === 'membership') {
    return 'Suited Plus';
  }
  return 'Locked';
}

export function ThemesScreen({ onBack, testID }: ThemesScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useUiStore((s) => s.goBack);
  const navigate = useUiStore((s) => s.navigate);
  const showToast = useUiStore((s) => s.showToast);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);

  const activeThemeId = useSettingsStore((s) => s.activeThemeId);
  const setActiveThemeId = useSettingsStore((s) => s.setActiveThemeId);
  const fourColorDeck = useSettingsStore((s) => s.fourColorDeck);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const profileLevel = usePlayerStore((s) => s.profile?.level ?? 0);
  const membershipActive = usePlayerStore((s) => s.profile?.membershipActive ?? false);
  const unlockedCosmetics = usePlayerStore((s) => s.unlockedCosmetics);
  const isThemeUnlocked = usePlayerStore((s) => s.isThemeUnlocked);

  const [previewThemeId, setPreviewThemeId] = useState<ThemeId>(activeThemeId);

  const previewTheme = THEMES[previewThemeId];
  const previewItem = useMemo(
    () => THEME_CATALOG.find((item) => item.id === previewThemeId),
    [previewThemeId],
  );
  const isPreviewActive = previewThemeId === activeThemeId;

  const unlockedMap = useMemo(() => {
    const map = new Map<ThemeId, boolean>();
    for (const item of THEME_CATALOG) {
      map.set(item.id, isThemeUnlocked(item.id));
    }
    return map;
  }, [isThemeUnlocked, profileLevel, membershipActive, unlockedCosmetics]);

  const themeRows = useMemo(() => {
    const rows: ThemeCosmeticItem[][] = [];
    for (let i = 0; i < THEME_CATALOG.length; i += 2) {
      rows.push(THEME_CATALOG.slice(i, i + 2));
    }
    return rows;
  }, []);

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    goBack();
  }, [onBack, goBack]);

  const handleSelectTheme = useCallback(
    (item: ThemeCosmeticItem) => {
      const isUnlocked = unlockedMap.get(item.id) ?? false;
      setPreviewThemeId(item.id);
      if (isUnlocked) {
        if (item.id !== activeThemeId) {
          setActiveThemeId(item.id);
          showToast(`${item.nameEn} theme equipped`);
        }
        return;
      }
      if (item.unlockSource === 'membership') {
        showToast(`${item.nameEn} requires Suited Plus`);
        navigate('membership');
      }
    },
    [unlockedMap, activeThemeId, setActiveThemeId, showToast, navigate],
  );

  return (
    <View
      testID={testID ?? 'themes-screen'}
      style={[
        styles.container,
        {
          backgroundColor: theme.bgPrimary,
          paddingTop: insets.top,
        },
      ]}
    >
      <HubScreenHeader title="Themes" onBack={handleBack} />

      <View style={styles.body}>
        {/* Top ~40% LIVE PREVIEW card */}
        <View style={styles.previewSection}>
          <View
            testID="themes-live-preview"
            style={[
              styles.previewCard,
              {
                backgroundColor: previewTheme.bgPrimary,
                borderColor: previewTheme.borderSubtle,
              },
            ]}
          >
            <View style={styles.previewTopRow}>
              <View
                style={[
                  styles.liveBadge,
                  {
                    backgroundColor: previewTheme.bgElevated,
                    borderColor: previewTheme.borderSubtle,
                  },
                ]}
              >
                <View style={[styles.liveDot, { backgroundColor: previewTheme.accentPrimary }]} />
                <Text style={[styles.liveBadgeText, { color: previewTheme.textPrimary }]}>
                  LIVE PREVIEW
                </Text>
              </View>

              <Text style={[styles.activeLabel, { color: previewTheme.textSecondary }]}>
                {isPreviewActive
                  ? `${previewTheme.label} (Active)`
                  : `${previewTheme.label} (${previewItem ? getUnlockLabel(previewItem) : 'Preview'})`}
              </Text>
            </View>

            <View
              style={[
                styles.previewFelt,
                {
                  backgroundColor: previewTheme.bgSurface,
                  borderColor: previewTheme.borderSubtle,
                },
              ]}
            >
              <View style={styles.previewCardsRow}>
                <PlayingCard
                  cardId={SAMPLE_ACE_SPADES}
                  faceUp
                  size="community"
                  tiltDeg={-6}
                  fourColorDeck={fourColorDeck}
                  reducedMotion={reducedMotion}
                  testID="themes-preview-card-ace"
                />
                <PlayingCard
                  cardId={SAMPLE_KING_HEARTS}
                  faceUp
                  size="community"
                  tiltDeg={6}
                  fourColorDeck={fourColorDeck}
                  reducedMotion={reducedMotion}
                  testID="themes-preview-card-king"
                />
              </View>

              <View style={styles.previewChipCol}>
                <ChipStack amount={500} size="md" testID="themes-preview-chip-stack" />
                <View
                  style={[
                    styles.previewAccentPill,
                    {
                      backgroundColor: previewTheme.accentPrimary,
                    },
                  ]}
                >
                  <Text style={[styles.previewAccentText, { color: previewTheme.bgPrimary }]}>
                    {previewTheme.label}
                  </Text>
                </View>
              </View>
            </View>

            <Text
              numberOfLines={1}
              style={[styles.previewHint, { color: previewTheme.textSecondary }]}
            >
              {previewItem?.previewHintEn ?? 'Select an unlocked theme to apply immediately.'}
            </Text>
          </View>
        </View>

        {/* Bottom ~60% 2-column grid of 8 themes */}
        <ScrollView
          style={styles.gridScroll}
          contentContainerStyle={[
            styles.gridContent,
            { paddingBottom: Math.max(insets.bottom, SPACING.xl) + SPACING.md },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {themeRows.map((row, rowIndex) => (
            <View key={rowIndex} style={styles.gridRow}>
              {row.map((item) => {
                const palette = THEMES[item.id];
                const isUnlocked = unlockedMap.get(item.id) ?? false;
                const isEquipped = item.id === activeThemeId;
                const isSelectedPreview = item.id === previewThemeId;
                const isMembershipLocked = !isUnlocked && item.unlockSource === 'membership';

                const statusText = isEquipped
                  ? 'Equipped ✓'
                  : isUnlocked
                    ? 'Unlocked'
                    : getUnlockLabel(item);

                return (
                  <PressableScale
                    key={item.id}
                    testID={`theme-tile-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.nameEn}, ${item.subtitleEn}, ${statusText}`}
                    reducedMotion={reducedMotion}
                    onPress={() => handleSelectTheme(item)}
                    style={[
                      styles.themeTile,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: isEquipped
                          ? theme.accentPrimary
                          : isSelectedPreview
                            ? theme.textSecondary
                            : theme.borderSubtle,
                        borderWidth: isEquipped ? 2 : 1,
                        opacity: isUnlocked ? 1 : 0.78,
                      },
                    ]}
                  >
                    <View style={styles.swatchRow}>
                      <View
                        style={[
                          styles.swatchDot,
                          { backgroundColor: palette.bgPrimary, borderColor: theme.borderSubtle },
                        ]}
                      />
                      <View
                        style={[
                          styles.swatchDot,
                          { backgroundColor: palette.bgSurface, borderColor: theme.borderSubtle },
                        ]}
                      />
                      <View
                        style={[
                          styles.swatchDot,
                          {
                            backgroundColor: palette.accentPrimary,
                            borderColor: palette.bgPrimary,
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.swatchDot,
                          {
                            backgroundColor: palette.accentSuccess,
                            borderColor: palette.bgPrimary,
                          },
                        ]}
                      />
                    </View>

                    <View style={styles.tileTextGroup}>
                      <Text
                        numberOfLines={1}
                        style={[styles.tileName, { color: theme.textPrimary }]}
                      >
                        {item.nameEn}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.tileSubtitle, { color: theme.textSecondary }]}
                      >
                        {item.subtitleEn}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.tileStatusPill,
                        {
                          backgroundColor: isEquipped ? theme.accentPrimary : theme.bgElevated,
                          borderColor: isMembershipLocked ? theme.accentPrimary : 'transparent',
                          borderWidth: isMembershipLocked ? 1 : 0,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.tileStatusText,
                          {
                            color: isEquipped
                              ? theme.bgPrimary
                              : isUnlocked
                                ? theme.accentSuccess
                                : isMembershipLocked
                                  ? theme.accentPrimary
                                  : theme.textSecondary,
                          },
                        ]}
                      >
                        {statusText}
                      </Text>
                    </View>
                  </PressableScale>
                );
              })}
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  previewSection: {
    flex: 0.42,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    minHeight: 210,
  },
  previewCard: {
    flex: 1,
    borderRadius: RADII.modalRadius,
    borderWidth: 1,
    padding: SPACING.lg,
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  previewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: RADII.buttonRadius,
  },
  liveBadgeText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  activeLabel: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: TYPOGRAPHY.caption.lineHeight,
    fontWeight: '600',
  },
  previewFelt: {
    flex: 1,
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  previewCardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  previewChipCol: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  previewAccentPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
    borderRadius: RADII.buttonRadius,
  },
  previewAccentText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  previewHint: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: TYPOGRAPHY.caption.lineHeight,
    fontWeight: '500',
    textAlign: 'center',
  },
  gridScroll: {
    flex: 0.58,
  },
  gridContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  gridRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  themeTile: {
    flex: 1,
    borderRadius: RADII.tileRadius,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swatchDot: {
    width: 16,
    height: 16,
    borderRadius: RADII.buttonRadius,
    borderWidth: 1,
  },
  tileTextGroup: {
    gap: 2,
  },
  tileName: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 19,
    fontWeight: '700',
  },
  tileSubtitle: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 15,
    fontWeight: '500',
  },
  tileStatusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADII.buttonRadius,
  },
  tileStatusText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
