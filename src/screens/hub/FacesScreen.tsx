import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { FACE_CATALOG } from '@economy/cosmeticsCatalog';
import { useSettingsStore } from '@stores/useSettingsStore';
import { RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/index';
import { CosmeticsGalleryScreen } from './CosmeticsGalleryScreen';

export interface FacesScreenProps {
  onBack?: () => void;
  testID?: string;
}

export function FacesScreen({ onBack, testID }: FacesScreenProps) {
  const { theme } = useTheme();
  const equippedFaceId = useSettingsStore((s) => s.equippedFaceId);
  const fourColorDeck = useSettingsStore((s) => s.fourColorDeck);
  const setFourColorDeck = useSettingsStore((s) => s.setFourColorDeck);

  const headerExtra = (
    <View
      style={[
        styles.toggleCard,
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.borderSubtle,
        },
      ]}
    >
      <View style={styles.toggleTextGroup}>
        <Text style={[styles.toggleLabel, { color: theme.textPrimary }]}>4-Color Deck</Text>
        <Text style={[styles.toggleSubtitle, { color: theme.textSecondary }]}>
          Blue diamonds and green clubs
        </Text>
      </View>
      <Switch
        testID="faces-toggle-four-color"
        value={fourColorDeck}
        onValueChange={setFourColorDeck}
        trackColor={{ false: theme.bgElevated, true: theme.accentPrimary }}
        thumbColor={fourColorDeck ? theme.bgPrimary : theme.textSecondary}
      />
    </View>
  );

  return (
    <CosmeticsGalleryScreen
      title="Card Faces"
      category="face"
      catalog={FACE_CATALOG}
      equippedId={equippedFaceId}
      headerExtra={headerExtra}
      onBack={onBack}
      testID={testID ?? 'faces-screen'}
    />
  );
}

const styles = StyleSheet.create({
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.cardRadius,
    borderWidth: 1,
    gap: SPACING.md,
  },
  toggleTextGroup: {
    flex: 1,
    gap: 1,
  },
  toggleLabel: {
    fontSize: TYPOGRAPHY.body.fontSize,
    lineHeight: 19,
    fontWeight: '600',
  },
  toggleSubtitle: {
    fontSize: TYPOGRAPHY.caption.fontSize,
    lineHeight: 15,
    fontWeight: '500',
  },
});
