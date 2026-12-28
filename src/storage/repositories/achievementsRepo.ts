import { ACHIEVEMENT_CATALOG, computeAchievementDeltaForEvent } from '@economy/missionsCatalog';
import type { AchievementProgressEvent } from '@economy/types';
import type { StorageBackend } from '../sqliteClient';
import type { AchievementRecord } from '../types';

export interface AchievementsRepository {
  ensureSeededAchievements(now?: number): AchievementRecord[];
  updateProgress(code: string, delta: number, now?: number): AchievementRecord;
  applyAchievementEvent(event: AchievementProgressEvent, now?: number): AchievementRecord[];
  claimAchievement(code: string, now?: number): AchievementRecord;
  listAchievements(): AchievementRecord[];
}

export function createAchievementsRepository(backend: StorageBackend): AchievementsRepository {
  function ensureSeededAchievements(now = Date.now()): AchievementRecord[] {
    for (const template of ACHIEVEMENT_CATALOG) {
      if (!backend.getAchievementByCode(template.achievementCode)) {
        backend.upsertAchievement({
          achievementCode: template.achievementCode,
          titleEn: template.titleEn,
          descriptionEn: template.descriptionEn,
          targetValue: template.targetValue,
          currentValue: 0,
          rewardChips: template.rewardChips,
          rewardCosmeticId: template.rewardCosmeticId,
          unlockedAt: null,
          claimedAt: null,
          updatedAt: now,
        });
      }
    }
    return backend.listAchievements();
  }

  function updateProgress(code: string, delta: number, now = Date.now()): AchievementRecord {
    if (!Number.isInteger(delta) || delta < 0) {
      throw new Error(`Achievement delta must be a non-negative integer, received ${delta}`);
    }

    let existing = backend.getAchievementByCode(code);
    if (!existing) {
      ensureSeededAchievements(now);
      existing = backend.getAchievementByCode(code);
    }
    if (!existing) {
      throw new Error(`Achievement '${code}' not found`);
    }

    if (delta === 0 || existing.unlockedAt !== null) {
      return existing;
    }

    const nextValue = Math.min(existing.targetValue, existing.currentValue + delta);
    const unlocked = nextValue >= existing.targetValue;
    const updated: AchievementRecord = {
      ...existing,
      currentValue: nextValue,
      unlockedAt: unlocked ? now : existing.unlockedAt,
      updatedAt: now,
    };
    return backend.upsertAchievement(updated);
  }

  function applyAchievementEvent(
    event: AchievementProgressEvent,
    now = Date.now(),
  ): AchievementRecord[] {
    const achievements = ensureSeededAchievements(now);
    const updated: AchievementRecord[] = [];

    for (const achievement of achievements) {
      if (achievement.unlockedAt !== null) {
        continue;
      }

      if (event.type === 'daily_bonus_claimed' && achievement.achievementCode === 'seven_day_habit') {
        const clampedStreak = Math.min(achievement.targetValue, Math.max(0, event.streakDay));
        const delta = Math.max(0, clampedStreak - achievement.currentValue);
        if (delta > 0) {
          updated.push(updateProgress(achievement.achievementCode, delta, now));
        }
        continue;
      }

      const delta = computeAchievementDeltaForEvent(achievement.achievementCode, event);
      if (delta > 0) {
        updated.push(updateProgress(achievement.achievementCode, delta, now));
      }
    }

    return updated;
  }

  function claimAchievement(code: string, now = Date.now()): AchievementRecord {
    const existing = backend.getAchievementByCode(code);
    if (!existing) {
      throw new Error(`Achievement '${code}' not found`);
    }
    if (existing.unlockedAt === null) {
      throw new Error(`Achievement '${code}' is not unlocked yet`);
    }
    if (existing.claimedAt !== null) {
      throw new Error(`Achievement '${code}' has already been claimed`);
    }

    const updated: AchievementRecord = {
      ...existing,
      claimedAt: now,
      updatedAt: now,
    };
    return backend.upsertAchievement(updated);
  }

  return {
    ensureSeededAchievements,
    updateProgress,
    applyAchievementEvent,
    claimAchievement,
    listAchievements: () => backend.listAchievements(),
  };
}
