import { create } from 'zustand';
import type { BotSpeedSetting } from '@ai/types';
import type { MaxSeats } from '@engine/types';
import { audioService } from '@services/audioService';
import { hapticsService } from '@services/hapticsService';
import { getDefaultStorageContainer, MMKV_KEYS, type KeyValueStore } from '@storage/index';
import { DEFAULT_THEME_ID, THEMES, type ThemeId } from '@theme/themeTokens';
import type { ReducedMotionMode } from './useUiStore';

export interface SettingsValues {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  fourColorDeck: boolean;
  autoMuckEnabled: boolean;
  showHandStrengthBadge: boolean;
  botSpeed: BotSpeedSetting;
  reducedMotionMode: ReducedMotionMode;
  defaultTableSize: MaxSeats;
  straddleEnabled: boolean;
  runItTwiceEnabled: boolean;
  privacyDiagnosticsOptIn: boolean;
  cloudSyncEnabled: boolean;
  activeThemeId: ThemeId;
  equippedFaceId: string;
  equippedBackId: string;
  equippedChipId: string;
}

export interface SettingsStoreState extends SettingsValues {
  hydrated: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setFourColorDeck: (enabled: boolean) => void;
  setAutoMuckEnabled: (enabled: boolean) => void;
  setShowHandStrengthBadge: (enabled: boolean) => void;
  setBotSpeed: (speed: BotSpeedSetting) => void;
  setReducedMotionMode: (mode: ReducedMotionMode) => void;
  setDefaultTableSize: (size: MaxSeats) => void;
  setStraddleEnabled: (enabled: boolean) => void;
  setRunItTwiceEnabled: (enabled: boolean) => void;
  setPrivacyDiagnosticsOptIn: (enabled: boolean) => void;
  setCloudSyncEnabled: (enabled: boolean) => void;
  setActiveThemeId: (themeId: ThemeId) => void;
  setEquippedFaceId: (faceId: string) => void;
  setEquippedBackId: (backId: string) => void;
  setEquippedChipId: (chipId: string) => void;
}

export const DEFAULT_SETTINGS: Readonly<SettingsValues> = {
  soundEnabled: true,
  hapticsEnabled: true,
  fourColorDeck: false,
  autoMuckEnabled: true,
  showHandStrengthBadge: true,
  botSpeed: 'normal',
  reducedMotionMode: 'system',
  defaultTableSize: 6,
  straddleEnabled: false,
  runItTwiceEnabled: false,
  privacyDiagnosticsOptIn: true,
  cloudSyncEnabled: false,
  activeThemeId: DEFAULT_THEME_ID,
  equippedFaceId: 'classic_minimal',
  equippedBackId: 'diagonal_stripes',
  equippedChipId: 'minimal_flat',
};

let activeKv: KeyValueStore | null = null;

function resolveKv(): KeyValueStore {
  if (activeKv) {
    return activeKv;
  }
  return getDefaultStorageContainer().kv;
}

function parseBotSpeed(raw: string | undefined): BotSpeedSetting {
  if (raw === 'normal' || raw === 'fast' || raw === 'instant') {
    return raw;
  }
  return DEFAULT_SETTINGS.botSpeed;
}

function parseReducedMotionMode(raw: string | undefined): ReducedMotionMode {
  if (raw === 'system' || raw === 'on' || raw === 'off') {
    return raw;
  }
  return DEFAULT_SETTINGS.reducedMotionMode;
}

function parseTableSize(raw: number | undefined): MaxSeats {
  if (raw === 2 || raw === 3 || raw === 4 || raw === 5 || raw === 6) {
    return raw;
  }
  return DEFAULT_SETTINGS.defaultTableSize;
}

function parseThemeId(raw: string | undefined): ThemeId {
  if (raw && raw in THEMES) {
    return raw as ThemeId;
  }
  return DEFAULT_THEME_ID;
}

export const useSettingsStore = create<SettingsStoreState>((set) => ({
  ...DEFAULT_SETTINGS,
  hydrated: false,

  setSoundEnabled: (enabled) => {
    resolveKv().setBoolean(MMKV_KEYS.soundEnabled, enabled);
    audioService.setEnabled(enabled);
    set({ soundEnabled: enabled });
  },

  setHapticsEnabled: (enabled) => {
    resolveKv().setBoolean(MMKV_KEYS.hapticsEnabled, enabled);
    hapticsService.setEnabled(enabled);
    set({ hapticsEnabled: enabled });
  },

  setFourColorDeck: (enabled) => {
    resolveKv().setBoolean(MMKV_KEYS.fourColorDeck, enabled);
    set({ fourColorDeck: enabled });
  },

  setAutoMuckEnabled: (enabled) => {
    resolveKv().setBoolean(MMKV_KEYS.autoMuckEnabled, enabled);
    set({ autoMuckEnabled: enabled });
  },

  setShowHandStrengthBadge: (enabled) => {
    resolveKv().setBoolean(MMKV_KEYS.showHandStrength, enabled);
    set({ showHandStrengthBadge: enabled });
  },

  setBotSpeed: (speed) => {
    resolveKv().setString(MMKV_KEYS.botSpeed, speed);
    set({ botSpeed: speed });
  },

  setReducedMotionMode: (mode) => {
    resolveKv().setString(MMKV_KEYS.reducedMotionMode, mode);
    set({ reducedMotionMode: mode });
  },

  setDefaultTableSize: (size) => {
    resolveKv().setNumber(MMKV_KEYS.lastPreferredSeats, size);
    set({ defaultTableSize: size });
  },

  setStraddleEnabled: (enabled) => {
    resolveKv().setBoolean(MMKV_KEYS.straddleEnabled, enabled);
    set({ straddleEnabled: enabled });
  },

  setRunItTwiceEnabled: (enabled) => {
    resolveKv().setBoolean(MMKV_KEYS.runItTwiceEnabled, enabled);
    set({ runItTwiceEnabled: enabled });
  },

  setPrivacyDiagnosticsOptIn: (enabled) => {
    resolveKv().setBoolean(MMKV_KEYS.privacyDiagnosticsOptIn, enabled);
    set({ privacyDiagnosticsOptIn: enabled });
  },

  setCloudSyncEnabled: (enabled) => {
    resolveKv().setBoolean(MMKV_KEYS.cloudSyncEnabled, enabled);
    set({ cloudSyncEnabled: enabled });
  },

  setActiveThemeId: (themeId) => {
    resolveKv().setString(MMKV_KEYS.equippedTheme, themeId);
    set({ activeThemeId: themeId });
  },

  setEquippedFaceId: (faceId) => {
    resolveKv().setString(MMKV_KEYS.equippedFace, faceId);
    set({ equippedFaceId: faceId });
  },

  setEquippedBackId: (backId) => {
    resolveKv().setString(MMKV_KEYS.equippedBack, backId);
    set({ equippedBackId: backId });
  },

  setEquippedChipId: (chipId) => {
    resolveKv().setString(MMKV_KEYS.equippedChip, chipId);
    set({ equippedChipId: chipId });
  },
}));

export function hydrateSettings(kv?: KeyValueStore): SettingsValues {
  activeKv = kv ?? getDefaultStorageContainer().kv;

  const values: SettingsValues = {
    soundEnabled: activeKv.getBoolean(MMKV_KEYS.soundEnabled) ?? DEFAULT_SETTINGS.soundEnabled,
    hapticsEnabled:
      activeKv.getBoolean(MMKV_KEYS.hapticsEnabled) ?? DEFAULT_SETTINGS.hapticsEnabled,
    fourColorDeck: activeKv.getBoolean(MMKV_KEYS.fourColorDeck) ?? DEFAULT_SETTINGS.fourColorDeck,
    autoMuckEnabled:
      activeKv.getBoolean(MMKV_KEYS.autoMuckEnabled) ?? DEFAULT_SETTINGS.autoMuckEnabled,
    showHandStrengthBadge:
      activeKv.getBoolean(MMKV_KEYS.showHandStrength) ?? DEFAULT_SETTINGS.showHandStrengthBadge,
    botSpeed: parseBotSpeed(activeKv.getString(MMKV_KEYS.botSpeed)),
    reducedMotionMode: parseReducedMotionMode(activeKv.getString(MMKV_KEYS.reducedMotionMode)),
    defaultTableSize: parseTableSize(activeKv.getNumber(MMKV_KEYS.lastPreferredSeats)),
    straddleEnabled:
      activeKv.getBoolean(MMKV_KEYS.straddleEnabled) ?? DEFAULT_SETTINGS.straddleEnabled,
    runItTwiceEnabled:
      activeKv.getBoolean(MMKV_KEYS.runItTwiceEnabled) ?? DEFAULT_SETTINGS.runItTwiceEnabled,
    privacyDiagnosticsOptIn:
      activeKv.getBoolean(MMKV_KEYS.privacyDiagnosticsOptIn) ??
      DEFAULT_SETTINGS.privacyDiagnosticsOptIn,
    cloudSyncEnabled:
      activeKv.getBoolean(MMKV_KEYS.cloudSyncEnabled) ?? DEFAULT_SETTINGS.cloudSyncEnabled,
    activeThemeId: parseThemeId(activeKv.getString(MMKV_KEYS.equippedTheme)),
    equippedFaceId: activeKv.getString(MMKV_KEYS.equippedFace) ?? DEFAULT_SETTINGS.equippedFaceId,
    equippedBackId: activeKv.getString(MMKV_KEYS.equippedBack) ?? DEFAULT_SETTINGS.equippedBackId,
    equippedChipId: activeKv.getString(MMKV_KEYS.equippedChip) ?? DEFAULT_SETTINGS.equippedChipId,
  };

  audioService.setEnabled(values.soundEnabled);
  hapticsService.setEnabled(values.hapticsEnabled);

  useSettingsStore.setState({ ...values, hydrated: true });
  return values;
}

export function resetSettingsStoreForTest(): void {
  activeKv = null;
  audioService.setEnabled(DEFAULT_SETTINGS.soundEnabled);
  hapticsService.setEnabled(DEFAULT_SETTINGS.hapticsEnabled);
  useSettingsStore.setState({ ...DEFAULT_SETTINGS, hydrated: false });
}
