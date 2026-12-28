import React from 'react';
import { CHIP_CATALOG } from '@economy/cosmeticsCatalog';
import { useSettingsStore } from '@stores/useSettingsStore';
import { CosmeticsGalleryScreen } from './CosmeticsGalleryScreen';

export interface ChipsScreenProps {
  onBack?: () => void;
  testID?: string;
}

export function ChipsScreen({ onBack, testID }: ChipsScreenProps) {
  const equippedChipId = useSettingsStore((s) => s.equippedChipId);

  return (
    <CosmeticsGalleryScreen
      title="Chip Styles"
      category="chip"
      catalog={CHIP_CATALOG}
      equippedId={equippedChipId}
      onBack={onBack}
      testID={testID ?? 'chips-screen'}
    />
  );
}
