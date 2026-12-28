import React, { type ReactNode, useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '@components/common';
import { ChipStack, PlayingCard } from '@components/table';
import type { CosmeticItem } from '@economy/types';
import { usePlayerStore } from '@stores/usePlayerStore';
import { useSettingsStore } from '@stores/useSettingsStore';
import { getEffectiveReducedMotion, useUiStore } from '@stores/useUiStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';
import { HubScreenHeader } from './HubScreenHeader';

export type GalleryCosmeticCategory = 'face' | 'back' | 'chip';

export interface CosmeticsGalleryScreenProps {
  title: string;
  category: GalleryCosmeticCategory;
  catalog: readonly CosmeticItem[];
  equippedId: string;
  headerExtra?: ReactNode;
  onBack?: () => void;
  testID?: string;
}

const SAMPLE_ACE_SPADES = 3 * 13 + 12; // 51
const SAMPLE_KING_HEARTS = 2 * 13 + 11; // 37

function getUnlockLabel(item: CosmeticItem): string {
  switch (item.unlockSource) {
    case 'level':
      return item.unlockLevel !== undefined ? `Level ${item.unlockLevel}` : 'Level';
    case 'season':
      return item.unlockLevel !== undefined ? `Season L${item.unlockLevel}` : 'Season';
    case 'achievement':
      return 'Achievement';
    case 'wheel':
      return 'Wheel';
    case 'membership':
      return 'Suited Plus';
    case 'default':
      return 'Default';
  }
}

export function CosmeticsGalleryScreen({
  title,
  category,
  catalog,
  equippedId,
  headerExtra,
  onBack,
  testID,
}: CosmeticsGalleryScreenProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const goBack = useUiStore((s) => s.goBack);
  const navigate = useUiStore((s) => s.navigate);
  const showToast = useUiStore((s) => s.showToast);
  const systemReduceMotion = useUiStore((s) => s.systemReduceMotion);

  const fourColorDeck = useSettingsStore((s) => s.fourColorDeck);
  const equippedFaceId = useSettingsStore((s) => s.equippedFaceId);
  const equippedBackId = useSettingsStore((s) => s.equippedBackId);
  const reducedMotionMode = useSettingsStore((s) => s.reducedMotionMode);
  const reducedMotion = getEffectiveReducedMotion(systemReduceMotion, reducedMotionMode);

  const profileLevel = usePlayerStore((s) => s.profile?.level ?? 0);
  const membershipActive = usePlayerStore((s) => s.profile?.membershipActive ?? false);
  const unlockedCosmetics = usePlayerStore((s) => s.unlockedCosmetics);
  const isCosmeticUnlocked = usePlayerStore((s) => s.isCosmeticUnlocked);
  const equipCosmetic = usePlayerStore((s) => s.equipCosmetic);

  const [previewId, setPreviewId] = useState<string>(equippedId);

  const unlockedMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const item of catalog) {
      map.set(item.id, isCosmeticUnlocked(category, item.id));
    }
    return map;
  }, [catalog, category, isCosmeticUnlocked, profileLevel, membershipActive, unlockedCosmetics]);

  const previewItem = useMemo(
    () => catalog.find((item) => item.id === previewId) ?? catalog[0],
    [catalog, previewId],
  );

  const rows = useMemo(() => {
    const grouped: CosmeticItem[][] = [];
    for (let i = 0; i < catalog.length; i += 2) {
      grouped.push(catalog.slice(i, i + 2));
    }
    return grouped;
  }, [catalog]);

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    goBack();
  }, [onBack, goBack]);

  const handleSelectItem = useCallback(
    (item: CosmeticItem) => {
      const unlocked = unlockedMap.get(item.id) ?? false;
      if (unlocked) {
        setPreviewId(item.id);
        if (item.id !== equippedId) {
          const equipped = equipCosmetic(category, item.id);
          if (equipped) {
            showToast(`${item.nameEn} equipped`);
          }
        }
        return;
      }

      if (item.unlockSource === 'membership') {
        showToast(`${item.nameEn} requires Suited Plus`);
        navigate('membership');
        return;
      }

      setPreviewId(item.id);
    },
    [unlockedMap, equippedId, equipCosmetic, category, showToast, navigate],
  );

  const previewUnlocked = previewItem ? (unlockedMap.get(previewItem.id) ?? false) : true;
  const isPreviewEquipped = previewItem?.id === equippedId;

  const renderPreviewVisual = () => {
    const activePreviewId = previewItem?.id ?? equippedId;

    if (category === 'face') {
      return (
        <View style={styles.previewCardsRow}>
          <PlayingCard
            cardId={SAMPLE_ACE_SPADES}
            faceUp
            size="community"
            tiltDeg={-6}
            fourColorDeck={fourColorDeck}
            reducedMotion={reducedMotion}
            faceStyleId={activePreviewId}
            backStyleId={equippedBackId}
            testID="cosmetics-preview-card-left"
          />
          <PlayingCard
            cardId={SAMPLE_KING_HEARTS}
            faceUp
            size="community"
            tiltDeg={6}
            fourColorDeck={fourColorDeck}
            reducedMotion={reducedMotion}
            faceStyleId={activePreviewId}
            backStyleId={equippedBackId}
            testID="cosmetics-preview-card-right"
          />
        </View>
      );
    }

    if (category === 'back') {
      return (
        <View style={styles.previewCardsRow}>
          <PlayingCard
            cardId={SAMPLE_ACE_SPADES}
            faceUp={false}
            size="community"
            tiltDeg={-6}
            fourColorDeck={fourColorDeck}
            reducedMotion={reducedMotion}
            faceStyleId={equippedFaceId}
            backStyleId={activePreviewId}
            testID="cosmetics-preview-card-left"
          />
          <PlayingCard
            cardId={SAMPLE_KING_HEARTS}
            faceUp={false}
            size="community"
            tiltDeg={6}
            fourColorDeck={fourColorDeck}
            reducedMotion={reducedMotion}
            faceStyleId={equippedFaceId}
            backStyleId={activePreviewId}
            testID="cosmetics-preview-card-right"
          />
        </View>
      );
    }

    return (
      <View style={styles.previewChipsRow}>
        <ChipStack
          amount={100}
          baseUnit={20}
          size="md"
          chipStyleId={activePreviewId}
          testID="cosmetics-preview-chip-1"
        />
        <ChipStack
          amount={500}
          baseUnit={20}
          size="md"
          chipStyleId={activePreviewId}
          testID="cosmetics-preview-chip-2"
        />
        <ChipStack
          amount={2500}
          baseUnit={20}
          compact
          size="md"
          chipStyleId={activePreviewId}
          testID="cosmetics-preview-chip-3"
        />
      </View>
    );
  };

  return (
    <View
      testID={testID ?? `cosmetics-gallery-${category}`}
      style={[
        styles.container,
        {
          backgroundColor: theme.bgPrimary,
          paddingTop: insets.top,
        },
      ]}
    >
      <HubScreenHeader title={title} onBack={handleBack} />

      <View style={styles.body}>
        {/* Top Live Preview Card */}
        <View style={styles.previewSection}>
          <View
            testID="cosmetics-live-preview"
            style={[
              styles.previewCard,
              {
                backgroundColor: theme.bgPrimary,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <View style={styles.previewTopRow}>
              <View
                style={[
                  styles.liveBadge,
                  {
                    backgroundColor: theme.bgElevated,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                <View style={[styles.liveDot, { backgroundColor: theme.accentPrimary }]} />
                <Text style={[styles.liveBadgeText, { color: theme.textPrimary }]}>
                  LIVE PREVIEW
                </Text>
              </View>

              <Text style={[styles.activeLabel, { color: theme.textSecondary }]}>
                {isPreviewEquipped
                  ? 'Equipped'
                  : previewUnlocked
                    ? 'Unlocked'
                    : previewItem
                      ? getUnlockLabel(previewItem)
                      : 'Preview'}
              </Text>
            </View>

            <View
              style={[
                styles.previewFelt,
                {
                  backgroundColor: theme.bgSurface,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              {renderPreviewVisual()}
            </View>

            <View style={styles.previewFooter}>
              <Text
                numberOfLines={1}
                style={[styles.previewTitle, { color: theme.textPrimary }]}
              >
                {previewItem?.nameEn ?? title}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.previewSubtitle, { color: theme.textSecondary }]}
              >
                {previewItem?.subtitleEn ?? ''}
              </Text>
            </View>
          </View>
        </View>

        {headerExtra ? <View style={styles.headerExtraWrap}>{headerExtra}</View> : null}

        {/* Bottom 2-column grid */}
        <ScrollView
          style={styles.gridScroll}
          contentContainerStyle={[
            styles.gridContent,
            { paddingBottom: Math.max(insets.bottom, SPACING.xl) + SPACING.md },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {rows.map((row, rowIndex) => (
            <View key={rowIndex} style={styles.gridRow}>
              {row.map((item) => {
                const isUnlocked = unlockedMap.get(item.id) ?? false;
                const isEquipped = item.id === equippedId;
                const isSelectedPreview = item.id === previewItem?.id;
                const isMembershipLocked = !isUnlocked && item.unlockSource === 'membership';

                const statusText = isEquipped
                  ? 'Equipped ✓'
                  : isUnlocked
                    ? 'Unlocked'
                    : getUnlockLabel(item);

                return (
                  <PressableScale
                    key={item.id}
                    testID={`cosmetic-tile-${category}-${item.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.nameEn}, ${item.subtitleEn}, ${statusText}`}
                    reducedMotion={reducedMotion}
                    onPress={() => handleSelectItem(item)}
                    style={[
                      styles.tile,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: isEquipped
                          ? theme.accentPrimary
                          : isSelectedPreview
                            ? theme.textSecondary
                            : theme.borderSubtle,
                        borderWidth: isEquipped ? 2 : 1,
                        opacity: isUnlocked ? 1 : 0.82,
                      },
                    ]}
                  >
                    <View style={styles.tileMiniPreview}>
                      {category === 'face' ? (
                        <PlayingCard
                          cardId={SAMPLE_ACE_SPADES}
                          faceUp
                          size="mini"
                          fourColorDeck={fourColorDeck}
                          reducedMotion
                          faceStyleId={item.id}
                          backStyleId={equippedBackId}
                        />
                      ) : category === 'back' ? (
                        <PlayingCard
                          cardId={SAMPLE_ACE_SPADES}
                          faceUp={false}
                          size="mini"
                          fourColorDeck={fourColorDeck}
                          reducedMotion
                          faceStyleId={equippedFaceId}
                          backStyleId={item.id}
                        />
                      ) : (
                        <ChipStack
                          amount={500}
                          baseUnit={20}
                          compact
                          size="sm"
                          chipStyleId={item.id}
                        />
                      )}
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
                          backgroundColor: isEquipped
                            ? theme.accentPrimary
                            : isMembershipLocked
                              ? theme.bgElevated
                              : theme.bgElevated,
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
              {row.length === 1 ? <View style={styles.gridSpacer} /> : null}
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
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    minHeight: 224,
  },
  previewCard: {
    borderRadius: RADII.modalRadius,
    borderWidth: 1,
    padding: SPACING.lg,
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
    minHeight: 132,
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
  },
  previewCardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  previewChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  previewFooter: {
    alignItems: 'center',
    gap: 2,
  },
  previewTitle: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 20,
    fontWeight: '700',
  },
  previewSubtitle: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 16,
    fontWeight: '500',
  },
  headerExtraWrap: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xs,
  },
  gridScroll: {
    flex: 1,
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
  gridSpacer: {
    flex: 1,
  },
  tile: {
    flex: 1,
    borderRadius: RADII.tileRadius,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  tileMiniPreview: {
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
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
