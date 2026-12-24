export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
} as const;

export type SpacingKey = keyof typeof SPACING;

export const RADII = {
  cardRadius: 16,
  cardMiniRadius: 8,
  modalRadius: 24,
  tileRadius: 16,
  buttonRadius: 9999,
} as const;

export type RadiiKey = keyof typeof RADII;
