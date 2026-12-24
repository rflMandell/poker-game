/**
 * Canonical types for Suited Poker's 100% Play Money economy, rooms, cosmetics,
 * rewards, progression, and house rules.
 * Pure TypeScript — zero UI, React Native, Expo, or storage dependencies.
 */

import type { HandCategoryLabel } from '@engine/types';
import type { ThemeId } from '@theme/themeTokens';

export type RoomId =
  | 'kitchen_table'
  | 'neighborhood_game'
  | 'downtown_cardroom'
  | 'velvet_lounge'
  | 'high_roller_suite'
  | 'monte_carlo_private';

export type RoomAiDifficulty = 'Rookie' | 'Casual' | 'Regular' | 'Shark' | 'Pro' | 'Master';

export interface RoomConfig {
  readonly id: RoomId;
  readonly tier: 1 | 2 | 3 | 4 | 5 | 6;
  readonly nameEn: string;
  readonly smallBlind: number;
  readonly bigBlind: number;
  readonly minBuyIn: number;
  readonly maxBuyIn: number;
  readonly sngBuyIn: number;
  readonly sngFee: number;
  readonly aiDifficulty: RoomAiDifficulty;
  readonly unlockLevel: number;
  readonly unlockBankroll: number;
  readonly xpMultiplier: number;
}

export type ComingSoonFeatureId =
  'omaha_plo' | 'short_deck' | 'spin_and_go' | 'private_tables' | 'online_multiplayer';

export interface ComingSoonFeature {
  readonly id: ComingSoonFeatureId;
  readonly titleEn: string;
  readonly subtitleEn: string;
  readonly badgeEn: 'Coming soon!';
}

export type HubItemId =
  'rewards' | 'wheel' | 'faces' | 'backs' | 'themes' | 'chips' | 'membership' | 'settings';

export interface HubMenuItem {
  readonly id: HubItemId;
  readonly labelEn: string;
  readonly subtitleEn: string;
  readonly mvpActive: boolean;
}

export type CosmeticCategory = 'theme' | 'face' | 'back' | 'chip';

export type CosmeticUnlockSource =
  'default' | 'level' | 'season' | 'wheel' | 'achievement' | 'membership';

export interface CosmeticItem {
  readonly id: string;
  readonly category: CosmeticCategory;
  readonly nameEn: string;
  readonly subtitleEn: string;
  readonly unlockSource: CosmeticUnlockSource;
  readonly unlockLevel?: number;
  readonly previewHintEn?: string;
  readonly mvpActive: boolean;
}

export interface ThemeCosmeticItem extends CosmeticItem {
  readonly id: ThemeId;
  readonly category: 'theme';
}

export interface WheelSegment {
  readonly id: string;
  readonly labelEn: string;
  readonly chips: number;
  readonly weightPercent: number;
  readonly isJackpot?: boolean;
}

export interface FreeReloadStatus {
  readonly canClaim: boolean;
  readonly amount: number;
  readonly remainingMs: number;
  readonly nextAvailableAt: number | null;
}

export interface DailyBonusStatus {
  readonly canClaim: boolean;
  readonly nextStreakDay: number;
  readonly displayDay: number;
  readonly rewardAmount: number;
  readonly streakReset: boolean;
}

export interface RewardedAdStatus {
  readonly canClaim: boolean;
  readonly rewardAmount: number;
  readonly claimsUsed: number;
  readonly claimsRemaining: number;
  readonly dailyLimit: number;
  readonly dateKey: string;
}

export interface EmergencyBailoutStatus {
  readonly eligible: boolean;
  readonly topUpAmount: number;
  readonly targetBalance: number;
}

export interface HandXpInput {
  readonly sawFlop: boolean;
  readonly wonHand: boolean;
  readonly potWonAmount: number;
  readonly bigBlind: number;
  readonly roomMultiplier: number;
  readonly membershipActive: boolean;
}

export interface TournamentXpInput {
  readonly placement: number;
  readonly roomMultiplier: number;
  readonly membershipActive: boolean;
}

export interface LevelProgress {
  readonly level: number;
  readonly totalXp: number;
  readonly xpIntoLevel: number;
  readonly xpForNextLevel: number;
  readonly progressRatio: number;
  readonly isPrestige: boolean;
}

export interface HouseRulesConfig {
  readonly fourColorDeck: boolean;
  readonly autoMuckEnabled: boolean;
  readonly showHandStrengthBadge: boolean;
  readonly straddleEnabled: boolean;
  readonly runItTwiceEnabled: boolean;
}

export interface HandRankingGuideItem {
  readonly rank: number;
  readonly label: HandCategoryLabel;
  readonly exampleCards: readonly [string, string, string, string, string];
  readonly descriptionEn: string;
}

export interface HouseRuleGuideItem {
  readonly id: string;
  readonly titleEn: string;
  readonly summaryEn: string;
}
