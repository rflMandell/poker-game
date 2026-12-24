export type SuitKey = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export interface SuitColorMap {
  readonly spades: string;
  readonly hearts: string;
  readonly diamonds: string;
  readonly clubs: string;
}

export const CARD_SURFACE = {
  classicFace: '#F5F7FA',
  classicBorder: '#DCE3EC',
  darkSlateFace: '#1E2430',
  backOuterBorder: '#F5F7FA',
  dealerButtonSurface: '#F5F7FA',
  dealerButtonText: '#181C24',
} as const;

export const CARD_SHADOW = {
  color: 'rgba(0,0,0,0.35)',
  offsetX: 0,
  offsetY: 4,
  radius: 10,
} as const;

export const CARD_SUITS_CLASSIC: SuitColorMap = {
  spades: '#181C24',
  clubs: '#181C24',
  hearts: '#E53935',
  diamonds: '#E53935',
};

export const CARD_SUITS_FOUR_COLOR: SuitColorMap = {
  spades: '#181C24',
  hearts: '#E53935',
  clubs: '#2E8B57',
  diamonds: '#2563EB',
};

export const CARD_PALETTE = {
  surface: CARD_SURFACE,
  shadow: CARD_SHADOW,
  suits: {
    classic: CARD_SUITS_CLASSIC,
    fourColor: CARD_SUITS_FOUR_COLOR,
  },
} as const;
