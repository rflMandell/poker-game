import { AccessibilityInfo } from 'react-native';

import { audioService, hapticsService } from '@services/index';
import { getDefaultStorageContainer } from '@storage/index';
import {
  hydrateSettings,
  usePlayerStore,
  useSettingsStore,
  useTableStore,
  useUiStore,
} from '@stores/index';

export interface BootstrapResult {
  readonly ready: boolean;
  readonly hasResumableSnapshot: boolean;
}

/**
 * Coordinates offline-first startup before dismissing the splash screen:
 * 1. Sync MMKV settings hydration (theme, audio, haptics, house rules).
 * 2. Local SQLite guest profile bootstrap (1,000 Play Money chips on first boot).
 * 3. Active match snapshot check for Resume Match recovery.
 * 4. Offline WAV SFX pool preload.
 * 5. System prefers-reduced-motion detection.
 */
export async function bootstrapApp(): Promise<BootstrapResult> {
  const storage = getDefaultStorageContainer();

  hydrateSettings(storage.kv);
  const settings = useSettingsStore.getState();
  audioService.setEnabled(settings.soundEnabled);
  hapticsService.setEnabled(settings.hapticsEnabled);

  usePlayerStore.getState().bootstrap(storage);
  useTableStore.getState().checkResumableSnapshot();

  if (settings.cloudSyncEnabled) {
    void usePlayerStore
      .getState()
      .runCloudSync()
      .catch(() => {
        // Silent offline-first fallback when cloud sync cannot run on boot.
      });
  }

  try {
    const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
    useUiStore.getState().setSystemReduceMotion(reduceMotion);
  } catch {
    useUiStore.getState().setSystemReduceMotion(false);
  }

  try {
    await audioService.preload();
  } catch {
    // Graceful no-op when audio hardware is unavailable.
  }

  return {
    ready: true,
    hasResumableSnapshot: useTableStore.getState().hasResumableSnapshot,
  };
}

/**
 * Subscribes to live OS reduce-motion preference updates.
 */
export function subscribeReduceMotion(): () => void {
  const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
    useUiStore.getState().setSystemReduceMotion(Boolean(enabled));
  });
  return () => {
    subscription.remove();
  };
}
