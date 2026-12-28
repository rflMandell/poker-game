import { MMKV } from 'react-native-mmkv';

/**
 * Synchronous key-value store abstraction backed by MMKV on device
 * and an in-memory Map fallback in Node/Vitest or when JSI is unavailable.
 */
export interface KeyValueStore {
  getBoolean(key: string): boolean | undefined;
  setBoolean(key: string, value: boolean): void;
  getString(key: string): string | undefined;
  setString(key: string, value: string): void;
  getNumber(key: string): number | undefined;
  setNumber(key: string, value: number): void;
  delete(key: string): void;
  clearAll(): void;
}

export class MemoryKeyValueStore implements KeyValueStore {
  private readonly store = new Map<string, boolean | string | number>();

  getBoolean(key: string): boolean | undefined {
    const value = this.store.get(key);
    return typeof value === 'boolean' ? value : undefined;
  }

  setBoolean(key: string, value: boolean): void {
    this.store.set(key, value);
  }

  getString(key: string): string | undefined {
    const value = this.store.get(key);
    return typeof value === 'string' ? value : undefined;
  }

  setString(key: string, value: string): void {
    this.store.set(key, value);
  }

  getNumber(key: string): number | undefined {
    const value = this.store.get(key);
    return typeof value === 'number' ? value : undefined;
  }

  setNumber(key: string, value: number): void {
    this.store.set(key, value);
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clearAll(): void {
    this.store.clear();
  }
}

class MmkvKeyValueStoreAdapter implements KeyValueStore {
  constructor(private readonly instance: MMKV) {}

  getBoolean(key: string): boolean | undefined {
    return this.instance.getBoolean(key);
  }

  setBoolean(key: string, value: boolean): void {
    this.instance.set(key, value);
  }

  getString(key: string): string | undefined {
    return this.instance.getString(key);
  }

  setString(key: string, value: string): void {
    this.instance.set(key, value);
  }

  getNumber(key: string): number | undefined {
    return this.instance.getNumber(key);
  }

  setNumber(key: string, value: number): void {
    this.instance.set(key, value);
  }

  delete(key: string): void {
    this.instance.delete(key);
  }

  clearAll(): void {
    this.instance.clearAll();
  }
}

export function createAppKeyValueStore(id = 'suited-poker-kv'): KeyValueStore {
  try {
    const instance = new MMKV({ id });
    return new MmkvKeyValueStoreAdapter(instance);
  } catch {
    return new MemoryKeyValueStore();
  }
}

/**
 * Canonical MMKV keys matching docs/07 §4.1 (and §5.1 refs) plus Phase 1 settings.
 */
export const MMKV_KEYS = {
  soundEnabled: 'settings.soundEnabled',
  hapticsEnabled: 'settings.hapticsEnabled',
  autoMuckEnabled: 'settings.autoMuckEnabled',
  fourColorDeck: 'settings.fourColorDeck',
  privacyDiagnosticsOptIn: 'settings.privacyDiagnosticsOptIn',
  botSpeed: 'settings.botSpeed',
  reducedMotionMode: 'settings.reducedMotionMode',
  showHandStrength: 'settings.showHandStrength',
  straddleEnabled: 'settings.straddleEnabled',
  runItTwiceEnabled: 'settings.runItTwiceEnabled',
  equippedTheme: 'cosmetics.equippedTheme',
  equippedFace: 'cosmetics.equippedFace',
  equippedBack: 'cosmetics.equippedBack',
  equippedChip: 'cosmetics.equippedChip',
  lastFreeRefillAt: 'economy.lastFreeRefillAt',
  lastDailyBonusAt: 'economy.lastDailyBonusAt',
  dailyBonusStreak: 'economy.dailyBonusStreak',
  rewardedAdsCount: 'economy.rewardedAdsCount',
  rewardedAdsDateKey: 'economy.rewardedAdsDateKey',
  lastWheelSpinAt: 'economy.lastWheelSpinAt',
  wheelBonusSpinsUsed: 'economy.wheelBonusSpinsUsed',
  wheelBonusSpinDateKey: 'economy.wheelBonusSpinDateKey',
  lastPreferredMode: 'table.lastPreferredMode',
  lastPreferredSeats: 'table.lastPreferredSeats',
  cloudSyncEnabled: 'account.cloudSyncEnabled',
  syncDeviceId: 'account.syncDeviceId',
  lastSyncedAt: 'account.lastSyncedAt',
} as const;

export type MmkvKey = (typeof MMKV_KEYS)[keyof typeof MMKV_KEYS];
