export type ThemeId =
  'black' | 'abyss' | 'horizon' | 'twilight' | 'ember' | 'smolder' | 'haze' | 'smoke';

export const DEFAULT_THEME_ID: ThemeId = 'abyss';

export interface ThemeTokens {
  readonly id: ThemeId;
  readonly label: string;

  // Canonical tokens (docs/04 §2.1 & §2.2)
  readonly bgPrimary: string;
  readonly bgSurface: string;
  readonly bgElevated: string;
  readonly borderSubtle: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly accentPrimary: string;
  readonly accentSuccess: string;
  readonly accentDanger: string;
  readonly accentWarning: string;

  // Semantic aliases (docs/08 F0-02)
  readonly background: string;
  readonly surface: string;
  readonly felt: string;
  readonly accent: string;
  readonly textMuted: string;
  readonly danger: string;
  readonly chip: string;
}

interface ThemePaletteInput {
  readonly id: ThemeId;
  readonly label: string;
  readonly bgPrimary: string;
  readonly bgSurface: string;
  readonly bgElevated: string;
  readonly borderSubtle: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly accentPrimary: string;
  readonly accentSuccess: string;
  readonly accentDanger: string;
  readonly accentWarning: string;
}

function createTheme(input: ThemePaletteInput): ThemeTokens {
  return {
    ...input,
    background: input.bgPrimary,
    surface: input.bgSurface,
    felt: input.bgPrimary,
    accent: input.accentPrimary,
    textMuted: input.textSecondary,
    danger: input.accentDanger,
    chip: input.accentPrimary,
  };
}

export const THEMES: Record<ThemeId, ThemeTokens> = {
  black: createTheme({
    id: 'black',
    label: 'Black',
    bgPrimary: '#000000',
    bgSurface: '#0D0F12',
    bgElevated: '#181B20',
    borderSubtle: '#22262E',
    textPrimary: '#F4F6F8',
    textSecondary: '#848B96',
    accentPrimary: '#E2E8F0',
    accentSuccess: '#30D158',
    accentDanger: '#FF453A',
    accentWarning: '#FF9F0A',
  }),
  abyss: createTheme({
    id: 'abyss',
    label: 'Abyss',
    bgPrimary: '#0E131B',
    bgSurface: '#151C28',
    bgElevated: '#1E2736',
    borderSubtle: '#263245',
    textPrimary: '#F1F5F9',
    textSecondary: '#8A99AD',
    accentPrimary: '#5B8DEF',
    accentSuccess: '#34D399',
    accentDanger: '#EF5350',
    accentWarning: '#F59E0B',
  }),
  horizon: createTheme({
    id: 'horizon',
    label: 'Horizon',
    bgPrimary: '#0B1726',
    bgSurface: '#122236',
    bgElevated: '#1A2E47',
    borderSubtle: '#243B59',
    textPrimary: '#EEF4FA',
    textSecondary: '#88A0BA',
    accentPrimary: '#38BDF8',
    accentSuccess: '#2DD4BF',
    accentDanger: '#F87171',
    accentWarning: '#FBBF24',
  }),
  twilight: createTheme({
    id: 'twilight',
    label: 'Twilight',
    bgPrimary: '#12101E',
    bgSurface: '#1B182C',
    bgElevated: '#26213D',
    borderSubtle: '#332D4F',
    textPrimary: '#F3F1FA',
    textSecondary: '#968EB3',
    accentPrimary: '#9D7CF4',
    accentSuccess: '#34D399',
    accentDanger: '#F45B69',
    accentWarning: '#F59E0B',
  }),
  ember: createTheme({
    id: 'ember',
    label: 'Ember',
    bgPrimary: '#16100E',
    bgSurface: '#211815',
    bgElevated: '#2D201B',
    borderSubtle: '#3D2B24',
    textPrimary: '#F7F1EE',
    textSecondary: '#A89189',
    accentPrimary: '#E07A5F',
    accentSuccess: '#4ADE80',
    accentDanger: '#E5484D',
    accentWarning: '#F4A261',
  }),
  smolder: createTheme({
    id: 'smolder',
    label: 'Smolder',
    bgPrimary: '#0D1512',
    bgSurface: '#14201B',
    bgElevated: '#1C2C25',
    borderSubtle: '#263B32',
    textPrimary: '#EEF5F2',
    textSecondary: '#88A397',
    accentPrimary: '#4ADE80',
    accentSuccess: '#34D399',
    accentDanger: '#EF5350',
    accentWarning: '#EAB308',
  }),
  haze: createTheme({
    id: 'haze',
    label: 'Haze',
    bgPrimary: '#161B22',
    bgSurface: '#1F2630',
    bgElevated: '#2A3340',
    borderSubtle: '#374252',
    textPrimary: '#F0F4F8',
    textSecondary: '#94A2B3',
    accentPrimary: '#7DA0CA',
    accentSuccess: '#4ADE80',
    accentDanger: '#EF5350',
    accentWarning: '#F59E0B',
  }),
  smoke: createTheme({
    id: 'smoke',
    label: 'Smoke',
    bgPrimary: '#141416',
    bgSurface: '#1D1D20',
    bgElevated: '#27272B',
    borderSubtle: '#34343A',
    textPrimary: '#F2F2F4',
    textSecondary: '#93939B',
    accentPrimary: '#D4D4D8',
    accentSuccess: '#34D399',
    accentDanger: '#EF4444',
    accentWarning: '#F59E0B',
  }),
};

export const THEME_LIST: readonly ThemeTokens[] = [
  THEMES.black,
  THEMES.abyss,
  THEMES.horizon,
  THEMES.twilight,
  THEMES.ember,
  THEMES.smolder,
  THEMES.haze,
  THEMES.smoke,
];
