export type SuitKey = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type FaceStyleId = 'classic_minimal' | 'bold_index' | 'dark_slate' | 'monochrome';

export type BackStyleId =
  | 'diagonal_stripes'
  | 'geometric_grid'
  | 'royal_crown'
  | 'dot_matrix'
  | 'horizon_gradient'
  | 'carbon_fiber';

export interface SuitColorMap {
  readonly spades: string;
  readonly hearts: string;
  readonly diamonds: string;
  readonly clubs: string;
}

export interface CardFaceStyleTokens {
  readonly backgroundColor: string;
  readonly borderColor: string;
  readonly suitsClassic: SuitColorMap;
  readonly suitsFourColor: SuitColorMap;
}

export const CARD_SURFACE = {
  classicFace: '#F5F7FA',
  classicBorder: '#DCE3EC',
  darkSlateFace: '#1E2430',
  darkSlateBorder: '#334155',
  monochromeFace: '#FFFFFF',
  monochromeBorder: '#18181B',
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

export const CARD_SUITS_DARK_SLATE_CLASSIC: SuitColorMap = {
  spades: '#E8EDF5',
  clubs: '#E8EDF5',
  hearts: '#FF6B6B',
  diamonds: '#FF6B6B',
};

export const CARD_SUITS_DARK_SLATE_FOUR_COLOR: SuitColorMap = {
  spades: '#E8EDF5',
  hearts: '#FF6B6B',
  clubs: '#4ADE80',
  diamonds: '#60A5FA',
};

export const CARD_SUITS_MONOCHROME: SuitColorMap = {
  spades: '#0A0A0A',
  clubs: '#0A0A0A',
  hearts: '#52525B',
  diamonds: '#52525B',
};

export const CARD_FACE_STYLES: Readonly<Record<FaceStyleId, CardFaceStyleTokens>> = {
  classic_minimal: {
    backgroundColor: CARD_SURFACE.classicFace,
    borderColor: CARD_SURFACE.classicBorder,
    suitsClassic: CARD_SUITS_CLASSIC,
    suitsFourColor: CARD_SUITS_FOUR_COLOR,
  },
  bold_index: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D5DDE7',
    suitsClassic: CARD_SUITS_CLASSIC,
    suitsFourColor: CARD_SUITS_FOUR_COLOR,
  },
  dark_slate: {
    backgroundColor: CARD_SURFACE.darkSlateFace,
    borderColor: CARD_SURFACE.darkSlateBorder,
    suitsClassic: CARD_SUITS_DARK_SLATE_CLASSIC,
    suitsFourColor: CARD_SUITS_DARK_SLATE_FOUR_COLOR,
  },
  monochrome: {
    backgroundColor: CARD_SURFACE.monochromeFace,
    borderColor: CARD_SURFACE.monochromeBorder,
    suitsClassic: CARD_SUITS_MONOCHROME,
    suitsFourColor: CARD_SUITS_FOUR_COLOR,
  },
};

export const CARD_BACK_ACCENTS = {
  diagonal_stripes: {
    darkenOverlay: 'rgba(0,0,0,0.34)',
    stripeOverlay: 'rgba(255,255,255,0.16)',
  },
  geometric_grid: {
    base: '#0F172A',
    primaryLine: 'rgba(255,255,255,0.24)',
    secondaryLine: 'rgba(255,255,255,0.11)',
    frame: 'rgba(255,255,255,0.28)',
  },
  royal_crown: {
    base: '#1A1525',
    gold: '#EAB308',
    goldHighlight: '#FDE047',
    goldMuted: 'rgba(234,179,8,0.35)',
    frame: 'rgba(234,179,8,0.5)',
  },
  dot_matrix: {
    base: '#111827',
    dot: 'rgba(255,255,255,0.22)',
    dotHighlight: 'rgba(255,255,255,0.48)',
    frame: 'rgba(255,255,255,0.18)',
  },
  horizon_gradient: {
    band1: '#0B1726',
    band2: '#172A46',
    band3: '#2A4370',
    band4: '#5B4B8A',
    band5: '#9F5D82',
    band6: '#E07A5F',
    glowLine: 'rgba(255,255,255,0.22)',
  },
  carbon_fiber: {
    base: '#14161A',
    weaveLight: '#252A34',
    weaveDark: '#0D0F13',
    sheen: 'rgba(255,255,255,0.08)',
    frame: 'rgba(255,255,255,0.18)',
  },
} as const;

export const CARD_PALETTE = {
  surface: CARD_SURFACE,
  shadow: CARD_SHADOW,
  suits: {
    classic: CARD_SUITS_CLASSIC,
    fourColor: CARD_SUITS_FOUR_COLOR,
  },
  faces: CARD_FACE_STYLES,
  backs: CARD_BACK_ACCENTS,
} as const;
