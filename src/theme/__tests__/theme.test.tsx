import { useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { describe, expect, it } from 'vitest';

import {
  CARD_PALETTE,
  CHIP_PALETTE,
  DEFAULT_THEME_ID,
  RADII,
  SPACING,
  THEME_LIST,
  THEMES,
  ThemeProvider,
  TYPOGRAPHY,
  useTheme,
  type ThemeContextValue,
  type ThemeId,
} from '../index';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const EXPECTED_THEME_IDS: readonly ThemeId[] = [
  'black',
  'abyss',
  'horizon',
  'twilight',
  'ember',
  'smolder',
  'haze',
  'smoke',
];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

describe('theme tokens and canonical palettes', () => {
  it('defines all 8 canonical themes with abyss as default and valid #RRGGBB hex values', () => {
    expect(DEFAULT_THEME_ID).toBe('abyss');
    expect(THEME_LIST).toHaveLength(8);
    expect(Object.keys(THEMES).sort()).toEqual([...EXPECTED_THEME_IDS].sort());

    const colorKeys = [
      'bgPrimary',
      'bgSurface',
      'bgElevated',
      'borderSubtle',
      'textPrimary',
      'textSecondary',
      'accentPrimary',
      'accentSuccess',
      'accentDanger',
      'accentWarning',
      'background',
      'surface',
      'felt',
      'accent',
      'textMuted',
      'danger',
      'chip',
    ] as const;

    for (const id of EXPECTED_THEME_IDS) {
      const theme = THEMES[id];
      expect(theme.id).toBe(id);
      for (const key of colorKeys) {
        expect(theme[key], `${id}.${key}`).toMatch(HEX_COLOR_RE);
      }

      // Verify docs/08 semantic aliases map accurately to docs/04 tokens
      expect(theme.background).toBe(theme.bgPrimary);
      expect(theme.surface).toBe(theme.bgSurface);
      expect(theme.felt).toBe(theme.bgPrimary);
      expect(theme.accent).toBe(theme.accentPrimary);
      expect(theme.textMuted).toBe(theme.textSecondary);
      expect(theme.danger).toBe(theme.accentDanger);
      expect(theme.chip).toBe(theme.accentPrimary);
    }
  });

  it('matches exact spot-check colors from docs/04 §2.2', () => {
    expect(THEMES.abyss.bgPrimary).toBe('#0E131B');
    expect(THEMES.abyss.accentPrimary).toBe('#5B8DEF');
    expect(THEMES.black.bgPrimary).toBe('#000000');
    expect(THEMES.black.accentSuccess).toBe('#30D158');
    expect(THEMES.horizon.bgPrimary).toBe('#0B1726');
    expect(THEMES.horizon.accentPrimary).toBe('#38BDF8');
    expect(THEMES.twilight.bgPrimary).toBe('#12101E');
    expect(THEMES.twilight.accentPrimary).toBe('#9D7CF4');
    expect(THEMES.ember.bgPrimary).toBe('#16100E');
    expect(THEMES.ember.accentPrimary).toBe('#E07A5F');
    expect(THEMES.smolder.bgPrimary).toBe('#0D1512');
    expect(THEMES.smolder.accentPrimary).toBe('#4ADE80');
    expect(THEMES.haze.bgPrimary).toBe('#161B22');
    expect(THEMES.haze.bgSurface).toBe('#1F2630');
    expect(THEMES.smoke.bgPrimary).toBe('#141416');
    expect(THEMES.smoke.accentDanger).toBe('#EF4444');
  });

  it('exports valid card, chip, typography, spacing, and radii tokens', () => {
    expect(CARD_PALETTE.surface.classicFace).toBe('#F5F7FA');
    expect(CARD_PALETTE.surface.classicBorder).toBe('#DCE3EC');
    expect(CARD_PALETTE.suits.classic.spades).toBe('#181C24');
    expect(CARD_PALETTE.suits.classic.hearts).toBe('#E53935');
    expect(CARD_PALETTE.suits.fourColor.clubs).toBe('#2E8B57');
    expect(CARD_PALETTE.suits.fourColor.diamonds).toBe('#2563EB');

    expect(CHIP_PALETTE.base1x).toBe('#2ECC71');
    expect(CHIP_PALETTE.base2x).toBe('#3B82F6');
    expect(CHIP_PALETTE.base5x).toBe('#8B5CF6');
    expect(CHIP_PALETTE.base10x).toBe('#EC4899');
    expect(CHIP_PALETTE.base20x).toBe('#F97316');
    expect(CHIP_PALETTE.base100x).toBe('#EAB308');
    expect(CHIP_PALETTE.charcoal).toBe('#27272A');

    expect(TYPOGRAPHY.display.fontVariant).toEqual(['tabular-nums']);
    expect(TYPOGRAPHY.cardRank.fontVariant).toEqual(['tabular-nums']);
    expect(TYPOGRAPHY.chipValue.fontVariant).toEqual(['tabular-nums']);

    expect(SPACING['2xl']).toBe(32);
    expect(RADII.buttonRadius).toBe(9999);
  });
});

describe('ThemeProvider and useTheme', () => {
  it('switches dynamically across all 8 themes without remounting children', () => {
    let mountCount = 0;
    const ctxRef: { current: ThemeContextValue | null } = { current: null };

    function Consumer() {
      const ctx = useTheme();
      ctxRef.current = ctx;

      useEffect(() => {
        mountCount += 1;
      }, []);

      return null;
    }

    let renderer: ReactTestRenderer | undefined;
    act(() => {
      renderer = create(
        <ThemeProvider>
          <Consumer />
        </ThemeProvider>,
      );
    });

    expect(mountCount).toBe(1);
    expect(ctxRef.current?.themeId).toBe(DEFAULT_THEME_ID);
    expect(ctxRef.current?.theme).toBe(THEMES.abyss);
    expect(ctxRef.current?.themes).toBe(THEME_LIST);

    for (const id of EXPECTED_THEME_IDS) {
      act(() => {
        ctxRef.current?.setThemeId(id);
      });

      expect(ctxRef.current?.themeId).toBe(id);
      expect(ctxRef.current?.theme).toBe(THEMES[id]);
      expect(mountCount).toBe(1);
    }

    act(() => {
      renderer?.unmount();
    });
  });

  it('throws a clear error when useTheme is called outside ThemeProvider', () => {
    function OrphanConsumer() {
      useTheme();
      return null;
    }

    expect(() => {
      act(() => {
        create(<OrphanConsumer />);
      });
    }).toThrow('useTheme must be used within a ThemeProvider.');
  });
});
