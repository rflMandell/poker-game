import {
  WEEKLY_MISSION_POOL,
  computeMissionDeltaForHand,
  computeMissionDeltaForTournament,
  drawDailyMissions,
  getDailyMissionExpiry,
  getIsoWeekKey,
  getWeeklyMissionExpiry,
} from '@economy/missionsCatalog';
import type { MissionProgressEvent } from '@economy/types';
import { getUtcDateKey } from '@economy/walletRules';
import type { StorageBackend } from '../sqliteClient';
import type { MissionRecord } from '../types';

export interface MissionsRepository {
  ensureActiveMissions(now?: number): MissionRecord[];
  incrementProgress(missionId: string, delta: number, now?: number): MissionRecord;
  applyMissionEvent(event: MissionProgressEvent, now?: number): MissionRecord[];
  claimMission(missionId: string, now?: number): MissionRecord;
  listActiveMissions(now?: number): MissionRecord[];
}

export function createMissionsRepository(backend: StorageBackend): MissionsRepository {
  function ensureActiveMissions(now = Date.now()): MissionRecord[] {
    backend.expireElapsedMissions(now);

    const dateKey = getUtcDateKey(now);
    const dailyExpiry = getDailyMissionExpiry(now);
    const dailyTemplates = drawDailyMissions(dateKey);

    for (const template of dailyTemplates) {
      const missionId = `daily_${dateKey}_${template.templateCode}`;
      if (!backend.getMissionById(missionId)) {
        backend.upsertMission({
          missionId,
          templateCode: template.templateCode,
          cadence: 'daily',
          titleEn: template.titleEn,
          descriptionEn: template.descriptionEn,
          targetValue: template.targetValue,
          currentValue: 0,
          rewardChips: template.rewardChips,
          rewardSeasonXp: template.rewardSeasonXp,
          status: 'active',
          expiresAt: dailyExpiry,
          completedAt: null,
          claimedAt: null,
          updatedAt: now,
        });
      }
    }

    const weekKey = getIsoWeekKey(now);
    const weeklyExpiry = getWeeklyMissionExpiry(now);
    for (const template of WEEKLY_MISSION_POOL) {
      const missionId = `weekly_${weekKey}_${template.templateCode}`;
      if (!backend.getMissionById(missionId)) {
        backend.upsertMission({
          missionId,
          templateCode: template.templateCode,
          cadence: 'weekly',
          titleEn: template.titleEn,
          descriptionEn: template.descriptionEn,
          targetValue: template.targetValue,
          currentValue: 0,
          rewardChips: template.rewardChips,
          rewardSeasonXp: template.rewardSeasonXp,
          status: 'active',
          expiresAt: weeklyExpiry,
          completedAt: null,
          claimedAt: null,
          updatedAt: now,
        });
      }
    }

    return backend.listMissionsByExpiryAfter(now);
  }

  function incrementProgress(missionId: string, delta: number, now = Date.now()): MissionRecord {
    if (!Number.isInteger(delta) || delta < 0) {
      throw new Error(`Mission delta must be a non-negative integer, received ${delta}`);
    }

    const existing = backend.getMissionById(missionId);
    if (!existing) {
      throw new Error(`Mission '${missionId}' not found`);
    }

    if (existing.status !== 'active' || delta === 0) {
      return existing;
    }

    const nextValue = Math.min(existing.targetValue, existing.currentValue + delta);
    const completed = nextValue >= existing.targetValue;
    const updated: MissionRecord = {
      ...existing,
      currentValue: nextValue,
      status: completed ? 'completed' : 'active',
      completedAt: completed ? now : existing.completedAt,
      updatedAt: now,
    };
    return backend.upsertMission(updated);
  }

  function applyMissionEvent(event: MissionProgressEvent, now = Date.now()): MissionRecord[] {
    const activeMissions = ensureActiveMissions(now);
    const updated: MissionRecord[] = [];

    for (const mission of activeMissions) {
      if (mission.status !== 'active') {
        continue;
      }
      const delta =
        event.type === 'hand_completed'
          ? computeMissionDeltaForHand(mission.templateCode, event)
          : computeMissionDeltaForTournament(mission.templateCode, event);
      if (delta > 0) {
        updated.push(incrementProgress(mission.missionId, delta, now));
      }
    }

    return updated;
  }

  function claimMission(missionId: string, now = Date.now()): MissionRecord {
    const existing = backend.getMissionById(missionId);
    if (!existing) {
      throw new Error(`Mission '${missionId}' not found`);
    }
    if (existing.status === 'claimed') {
      throw new Error(`Mission '${missionId}' has already been claimed`);
    }
    if (existing.status !== 'completed') {
      throw new Error(`Mission '${missionId}' is not ready to claim (status: ${existing.status})`);
    }

    const updated: MissionRecord = {
      ...existing,
      status: 'claimed',
      claimedAt: now,
      updatedAt: now,
    };
    return backend.upsertMission(updated);
  }

  function listActiveMissions(now = Date.now()): MissionRecord[] {
    return backend.listMissionsByExpiryAfter(now);
  }

  return {
    ensureActiveMissions,
    incrementProgress,
    applyMissionEvent,
    claimMission,
    listActiveMissions,
  };
}
