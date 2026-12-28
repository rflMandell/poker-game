import type { StorageBackend } from '../sqliteClient';
import type {
  CloudSyncMetadataPatch,
  CosmeticCategory,
  CosmeticInventoryRecord,
  PlayerProfileRecord,
  RecordHandStatsDelta,
  UnlockCosmeticInput,
} from '../types';

export interface ProfileRepository {
  getOrCreateGuestProfile(
    defaultUsername: string,
    startingBankroll?: number,
    now?: number,
  ): PlayerProfileRecord;
  getProfile(): PlayerProfileRecord | null;
  updateUsername(username: string, now?: number): PlayerProfileRecord;
  updateMembership(active: boolean, expiresAt: number | null, now?: number): PlayerProfileRecord;
  updateCloudSyncState(patch: CloudSyncMetadataPatch, now?: number): PlayerProfileRecord;
  recordHandStats(delta: RecordHandStatsDelta, now?: number): PlayerProfileRecord;
  addXpAndUpdateLevel(xpDelta: number, newLevel: number, now?: number): PlayerProfileRecord;
  unlockCosmetic(item: UnlockCosmeticInput, now?: number): CosmeticInventoryRecord;
  equipCosmetic(
    category: CosmeticCategory,
    cosmeticId: string,
    now?: number,
  ): CosmeticInventoryRecord;
  listUnlockedCosmetics(): CosmeticInventoryRecord[];
}

export function createProfileRepository(backend: StorageBackend): ProfileRepository {
  return {
    getOrCreateGuestProfile: (defaultUsername, startingBankroll, now) =>
      backend.getOrCreateGuestProfile(defaultUsername, startingBankroll, now),
    getProfile: () => backend.getProfile(),
    updateUsername: (username, now) => backend.updateUsername(username, now),
    updateMembership: (active, expiresAt, now) => backend.updateMembership(active, expiresAt, now),
    updateCloudSyncState: (patch, now) => backend.updateCloudSyncState(patch, now),
    recordHandStats: (delta, now) => backend.recordHandStats(delta, now),
    addXpAndUpdateLevel: (xpDelta, newLevel, now) =>
      backend.addXpAndUpdateLevel(xpDelta, newLevel, now),
    unlockCosmetic: (item, now) => backend.unlockCosmetic(item, now),
    equipCosmetic: (category, cosmeticId, now) => backend.equipCosmetic(category, cosmeticId, now),
    listUnlockedCosmetics: () => backend.listUnlockedCosmetics(),
  };
}
