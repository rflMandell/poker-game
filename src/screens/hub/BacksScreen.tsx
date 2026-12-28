import React from 'react';
import { BACK_CATALOG } from '@economy/cosmeticsCatalog';
import { useSettingsStore } from '@stores/useSettingsStore';
import { CosmeticsGalleryScreen } from './CosmeticsGalleryScreen';

export interface BacksScreenProps {
  onBack?: () => void;
  testID?: string;
}

export function BacksScreen({ onBack, testID }: BacksScreenProps) {
  const equippedBackId = useSettingsStore((s) => s.equippedBackId);

  return (
    <CosmeticsGalleryScreen
      title="Card Backs"
      category="back"
      catalog={BACK_CATALOG}
      equippedId={equippedBackId}
      onBack={onBack}
      testID={testID ?? 'backs-screen'}
    />
  );
}
