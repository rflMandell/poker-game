/**
 * Hub menu grid (strictly 2×4, zero Shop and zero Reels), cosmetic catalogs,
 * and transparent Daily Wheel segment odds.
 */

import type { CosmeticItem, HubMenuItem, ThemeCosmeticItem, WheelSegment } from './types';

export const HUB_MENU_ITEMS: readonly HubMenuItem[] = [
  {
    id: 'rewards',
    labelEn: 'Rewards',
    subtitleEn: 'Daily bonus & free reloads',
    mvpActive: true,
  },
  {
    id: 'wheel',
    labelEn: 'Wheel',
    subtitleEn: 'Daily spin with open odds',
    mvpActive: false,
  },
  {
    id: 'faces',
    labelEn: 'Faces',
    subtitleEn: 'Minimal card face styles',
    mvpActive: false,
  },
  {
    id: 'backs',
    labelEn: 'Backs',
    subtitleEn: 'Card back patterns',
    mvpActive: false,
  },
  {
    id: 'themes',
    labelEn: 'Themes',
    subtitleEn: 'Dark felt & accent palettes',
    mvpActive: true,
  },
  {
    id: 'chips',
    labelEn: 'Chips',
    subtitleEn: 'Play money chip designs',
    mvpActive: false,
  },
  {
    id: 'membership',
    labelEn: 'Membership',
    subtitleEn: 'Ad-free rewards & extras',
    mvpActive: false,
  },
  {
    id: 'settings',
    labelEn: 'Settings',
    subtitleEn: 'Audio, rules & preferences',
    mvpActive: true,
  },
];

export const THEME_CATALOG: readonly ThemeCosmeticItem[] = [
  {
    id: 'abyss',
    category: 'theme',
    nameEn: 'Abyss',
    subtitleEn: 'Default',
    unlockSource: 'default',
    unlockLevel: 0,
    previewHintEn: 'Deep midnight navy with crisp slate accents.',
    mvpActive: true,
  },
  {
    id: 'black',
    category: 'theme',
    nameEn: 'Black',
    subtitleEn: 'OLED Pure',
    unlockSource: 'level',
    unlockLevel: 1,
    previewHintEn: 'True black background for OLED displays.',
    mvpActive: true,
  },
  {
    id: 'horizon',
    category: 'theme',
    nameEn: 'Horizon',
    subtitleEn: 'Cool Blue',
    unlockSource: 'level',
    unlockLevel: 20,
    previewHintEn: 'Deep ocean blue with bright sky accents.',
    mvpActive: true,
  },
  {
    id: 'haze',
    category: 'theme',
    nameEn: 'Haze',
    subtitleEn: 'Misty Slate',
    unlockSource: 'level',
    unlockLevel: 30,
    previewHintEn: 'Muted blue-gray felt with calm contrast.',
    mvpActive: true,
  },
  {
    id: 'smolder',
    category: 'theme',
    nameEn: 'Smolder',
    subtitleEn: 'Dark Moss',
    unlockSource: 'level',
    unlockLevel: 35,
    previewHintEn: 'Low-glare forest moss with emerald highlights.',
    mvpActive: true,
  },
  {
    id: 'smoke',
    category: 'theme',
    nameEn: 'Smoke',
    subtitleEn: 'Neutral Graphite',
    unlockSource: 'level',
    unlockLevel: 50,
    previewHintEn: 'Monochrome charcoal mastery palette.',
    mvpActive: true,
  },
  {
    id: 'twilight',
    category: 'theme',
    nameEn: 'Twilight',
    subtitleEn: 'Soft Violet',
    unlockSource: 'membership',
    previewHintEn: 'Dusk plum tones with lavender accents.',
    mvpActive: false,
  },
  {
    id: 'ember',
    category: 'theme',
    nameEn: 'Ember',
    subtitleEn: 'Warm Terracotta',
    unlockSource: 'membership',
    previewHintEn: 'Charcoal warmth with muted terracotta highlights.',
    mvpActive: false,
  },
];

export const FACE_CATALOG: readonly CosmeticItem[] = [
  {
    id: 'classic_minimal',
    category: 'face',
    nameEn: 'Classic Minimal',
    subtitleEn: 'Clean standard index',
    unlockSource: 'default',
    unlockLevel: 0,
    mvpActive: false,
  },
  {
    id: 'bold_index',
    category: 'face',
    nameEn: 'Bold Index',
    subtitleEn: 'High-legibility corner pips',
    unlockSource: 'level',
    unlockLevel: 5,
    mvpActive: false,
  },
  {
    id: 'dark_slate',
    category: 'face',
    nameEn: 'Dark Slate',
    subtitleEn: 'Low-glare tinted card faces',
    unlockSource: 'membership',
    mvpActive: false,
  },
  {
    id: 'monochrome',
    category: 'face',
    nameEn: 'Monochrome',
    subtitleEn: 'High-contrast ink & paper',
    unlockSource: 'achievement',
    mvpActive: false,
  },
];

export const BACK_CATALOG: readonly CosmeticItem[] = [
  {
    id: 'diagonal_stripes',
    category: 'back',
    nameEn: 'Diagonal Stripes',
    subtitleEn: 'Signature minimal linework',
    unlockSource: 'default',
    unlockLevel: 0,
    mvpActive: false,
  },
  {
    id: 'geometric_grid',
    category: 'back',
    nameEn: 'Geometric Grid',
    subtitleEn: 'Precision diamond lattice',
    unlockSource: 'level',
    unlockLevel: 15,
    mvpActive: false,
  },
  {
    id: 'royal_crown',
    category: 'back',
    nameEn: 'Royal Crown',
    subtitleEn: 'Centered crest emblem',
    unlockSource: 'achievement',
    mvpActive: false,
  },
  {
    id: 'dot_matrix',
    category: 'back',
    nameEn: 'Dot Matrix',
    subtitleEn: 'Subtle perforated texture',
    unlockSource: 'season',
    unlockLevel: 25,
    mvpActive: false,
  },
  {
    id: 'horizon_gradient',
    category: 'back',
    nameEn: 'Horizon Gradient',
    subtitleEn: 'Deep twilight gradient wash',
    unlockSource: 'membership',
    mvpActive: false,
  },
  {
    id: 'carbon_fiber',
    category: 'back',
    nameEn: 'Carbon Fiber',
    subtitleEn: 'Matte woven finish',
    unlockSource: 'wheel',
    mvpActive: false,
  },
];

export const CHIP_CATALOG: readonly CosmeticItem[] = [
  {
    id: 'minimal_flat',
    category: 'chip',
    nameEn: 'Minimal Flat',
    subtitleEn: 'Crisp matte denomination discs',
    unlockSource: 'default',
    unlockLevel: 0,
    mvpActive: false,
  },
  {
    id: 'ceramic_ring',
    category: 'chip',
    nameEn: 'Ceramic Ring',
    subtitleEn: 'Classic striped edge inlay',
    unlockSource: 'level',
    unlockLevel: 20,
    mvpActive: false,
  },
  {
    id: 'obsidian_matte',
    category: 'chip',
    nameEn: 'Obsidian Matte',
    subtitleEn: 'Dark slate tournament stack',
    unlockSource: 'level',
    unlockLevel: 40,
    mvpActive: false,
  },
  {
    id: 'royal_crown',
    category: 'chip',
    nameEn: 'Royal Crown',
    subtitleEn: 'Gilded champion rim',
    unlockSource: 'achievement',
    mvpActive: false,
  },
];

/**
 * 8 Daily Wheel segments matching docs/06 §8.1.
 * Weights sum to exactly 100%; mathematical EV = 1,060 chips per spin.
 */
export const WHEEL_SEGMENTS: readonly WheelSegment[] = [
  { id: 'wheel_300', labelEn: '300 Chips', chips: 300, weightPercent: 25 },
  { id: 'wheel_500', labelEn: '500 Chips', chips: 500, weightPercent: 25 },
  { id: 'wheel_750', labelEn: '750 Chips', chips: 750, weightPercent: 18 },
  { id: 'wheel_1000', labelEn: '1,000 Chips', chips: 1_000, weightPercent: 14 },
  { id: 'wheel_1500', labelEn: '1,500 Chips', chips: 1_500, weightPercent: 9 },
  { id: 'wheel_3000', labelEn: '3,000 Chips', chips: 3_000, weightPercent: 5 },
  { id: 'wheel_5000', labelEn: '5,000 Chips', chips: 5_000, weightPercent: 3 },
  {
    id: 'wheel_15000',
    labelEn: '15,000 Chips (Jackpot)',
    chips: 15_000,
    weightPercent: 1,
    isJackpot: true,
  },
];

export function isThemeUnlocked(theme: ThemeCosmeticItem, level: number): boolean {
  if (theme.unlockSource === 'default') {
    return true;
  }
  if (theme.unlockSource === 'level' && theme.unlockLevel !== undefined) {
    return level >= theme.unlockLevel;
  }
  return false;
}

export function getWheelExpectedValue(segments: readonly WheelSegment[] = WHEEL_SEGMENTS): number {
  return segments.reduce((sum, segment) => sum + segment.chips * (segment.weightPercent / 100), 0);
}
