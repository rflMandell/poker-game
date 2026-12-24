export const CHIP_PALETTE = {
  base1x: '#2ECC71',
  base2x: '#3B82F6',
  base5x: '#8B5CF6',
  base10x: '#EC4899',
  base20x: '#F97316',
  base100x: '#EAB308',
  charcoal: '#27272A',
  obsidianCore: '#14171F',
} as const;

export type ChipColorKey = keyof typeof CHIP_PALETTE;
