import { getCurrentSeasonInfo, shouldRolloverSeason } from '@economy/seasonCatalog';
import type { StorageBackend } from '../sqliteClient';
import type { SeasonProgressRecord } from '../types';

export interface SeasonRepository {
  getOrCreateCurrentSeason(now?: number): SeasonProgressRecord;
  addSeasonXp(xpDelta: number, level: number, now?: number): SeasonProgressRecord;
  claimTier(
    seasonId: string,
    tier: number,
    isMemberTrack?: boolean,
    now?: number,
  ): SeasonProgressRecord;
  upsertSeasonProgress(record: SeasonProgressRecord): SeasonProgressRecord;
}

export function createSeasonRepository(backend: StorageBackend): SeasonRepository {
  function getOrCreateCurrentSeason(now = Date.now()): SeasonProgressRecord {
    const info = getCurrentSeasonInfo(now);
    const existing = backend.getSeasonProgress(info.seasonId);
    if (existing && !shouldRolloverSeason(existing, now)) {
      return existing;
    }

    const fresh: SeasonProgressRecord = {
      seasonId: info.seasonId,
      seasonXp: 0,
      currentTier: 1,
      claimedFreeTiers: [],
      claimedMemberTiers: [],
      startsAt: info.startsAt,
      endsAt: info.endsAt,
      updatedAt: now,
    };
    return backend.upsertSeasonProgress(fresh);
  }

  function addSeasonXp(xpDelta: number, level: number, now = Date.now()): SeasonProgressRecord {
    if (!Number.isInteger(xpDelta) || xpDelta < 0) {
      throw new Error(`xpDelta must be a non-negative integer, received ${xpDelta}`);
    }
    if (!Number.isInteger(level) || level < 0) {
      throw new Error(`level must be a non-negative integer, received ${level}`);
    }

    const current = getOrCreateCurrentSeason(now);
    const updated: SeasonProgressRecord = {
      ...current,
      seasonXp: current.seasonXp + xpDelta,
      currentTier: Math.max(1, current.currentTier, level),
      updatedAt: now,
    };
    return backend.upsertSeasonProgress(updated);
  }

  function claimTier(
    seasonId: string,
    tier: number,
    isMemberTrack = false,
    now = Date.now(),
  ): SeasonProgressRecord {
    if (!Number.isInteger(tier) || tier < 1) {
      throw new Error(`tier must be a positive integer, received ${tier}`);
    }

    const record = backend.getSeasonProgress(seasonId);
    if (!record) {
      throw new Error(`Season '${seasonId}' not found`);
    }

    const targetList = isMemberTrack ? record.claimedMemberTiers : record.claimedFreeTiers;
    if (targetList.includes(tier)) {
      return record;
    }

    const nextList = [...targetList, tier].sort((a, b) => a - b);
    const updated: SeasonProgressRecord = {
      ...record,
      claimedFreeTiers: isMemberTrack ? record.claimedFreeTiers : nextList,
      claimedMemberTiers: isMemberTrack ? nextList : record.claimedMemberTiers,
      updatedAt: now,
    };
    return backend.upsertSeasonProgress(updated);
  }

  return {
    getOrCreateCurrentSeason,
    addSeasonXp,
    claimTier,
    upsertSeasonProgress: (record) => backend.upsertSeasonProgress(record),
  };
}
