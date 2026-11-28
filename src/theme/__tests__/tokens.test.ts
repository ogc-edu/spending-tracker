/**
 * Theme & design token assertions:
 *  - WCAG AA contrast (≥4.5:1) for Obsidian Luxe, Swiss Porcelain, Dark and Light themes.
 *  - Backward-compatible contrast assertions for chrome colors.
 *  - MIN_TOUCH_TARGET ≥ 44pt (WCAG 2.5.5 / Apple HIG).
 *  - Platform-gated tabular figures and typography scale.
 */
import { describe, expect, it } from '@jest/globals';
import {
  accountCardColor,
  accountCards,
  accountCardShades,
  accountShades,
  categoryPalette,
  colors,
  fontFamilies,
  MIN_TOUCH_TARGET,
  moneyFontVariant,
  obsidian,
  onCard,
  porcelain,
  spacing,
  tabularNumsVariant,
  themes,
  typeScale,
  typography,
  typographyClasses,
} from '@/theme';

/** WCAG relative luminance of a #RRGGBB color. */
function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(value.slice(i, i + 2), 16) / 255);
  const channel = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two hex colors (≥4.5 passes AA for normal text). */
function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

describe('theme tokens', () => {
  it('exports all chrome colors', () => {
    const required = ['background', 'surface', 'text', 'muted', 'border', 'accent', 'danger', 'warning'] as const;
    for (const key of required) {
      expect(colors[key]).toBeDefined();
    }
  });

  it('exports Obsidian Luxe and Swiss Porcelain palettes', () => {
    const requiredKeys = [
      'background',
      'card',
      'cardForeground',
      'border',
      'borderSubtle',
      'input',
      'primary',
      'primaryForeground',
      'destructive',
      'warning',
      'muted',
      'mutedForeground',
      'accent',
    ] as const;

    for (const key of requiredKeys) {
      expect(obsidian[key]).toBeDefined();
      expect(porcelain[key]).toBeDefined();
    }

    expect(obsidian.background).toBe('#090B10');
    expect(obsidian.primary).toBe('#10B981');
    expect(porcelain.background).toBe('#F8FAFC');
    expect(porcelain.card).toBe('#FFFFFF');
  });

  it('exports dual theme tokens matching Obsidian & Electric Mint / Swiss Porcelain & Deep Emerald', () => {
    const tokenKeys = [
      'bg',
      'tabbar',
      'surface',
      'fill',
      'fillStrong',
      'sheet',
      'separator',
      'separatorStrong',
      'chipBorder',
      'track',
      'handle',
      'scrim',
      'text',
      'textSecondary',
      'textTertiary',
      'accent',
      'onAccent',
      'emphasis',
      'link',
      'selectedBg',
      'daySelectedBg',
      'onDaySelected',
      'switchOff',
      'segmentTrack',
      'segmentThumb',
      'chartActive',
      'chartMax',
      'chartIdle',
      'barMuted',
      'danger',
      'cardShadow',
    ] as const;

    for (const k of tokenKeys) {
      expect(themes.dark[k]).toBeDefined();
      expect(themes.light[k]).toBeDefined();
    }

    expect(themes.dark.bg).toBe('#090B10');
    expect(themes.dark.surface).toBe('#121620');
    expect(themes.dark.accent).toBe('#10B981');
    expect(themes.dark.danger).toBe('#FB7185');
    expect(themes.light.bg).toBe('#F8FAFC');
    expect(themes.light.surface).toBe('#FFFFFF');
    expect(themes.light.accent).toBe('#047857');
    expect(themes.light.danger).toBe('#BE123C');
  });

  it('exports accountCards and onCard palettes', () => {
    expect(accountCards.bank.dark).toBe('#24408F');
    expect(accountCards.cash.dark).toBe('#0E6B63');
    expect(accountCards.ewallet.dark).toBe('#5A3E9E');
    expect(accountCards.credit_card.dark).toBe('#3A4150');
    expect(accountCards.credit_card.light).toBe('#1F1F21');
    expect(accountCards.paylater.dark).toBe('#A63C0C');

    expect(onCard.text).toBe('#FFFFFF');
    expect(onCard.payButton.bg).toBe('#FFFFFF');
  });

  it('accountCardColor wraps shades and falls back to bank', () => {
    expect(accountCardColor('bank', 'dark', 1)).toBe('#1D5E9E');
    expect(accountCardColor('bank', 'dark', 3)).toBe('#24408F');
    expect(accountCardColor('nope', 'light')).toBe('#24408F');
  });

  it('accountShades numbers each type by ascending id', () => {
    const shades = accountShades([
      { id: 7, type: 'bank' },
      { id: 2, type: 'cash' },
      { id: 3, type: 'bank' },
      { id: 9, type: 'bank' },
    ]);
    expect([shades.get(3), shades.get(7), shades.get(9), shades.get(2)]).toEqual([0, 1, 2, 0]);
  });

  it('has 12 category palette entries aligned with seed', () => {
    expect(categoryPalette).toHaveLength(12);
    expect(categoryPalette[0].seed).toBe('Food');
    expect(categoryPalette[0].darkFg).toBe('#F5B83D');
    expect(categoryPalette[11].seed).toBe('Other');
  });

  it('uses a 4-point spacing scale and design spacing tokens', () => {
    expect(spacing.xs).toBe(4);
    expect(spacing.xxl).toBe(32);
    expect(spacing.screenX).toBe(16);
    expect(spacing.sectionGap).toBe(20);
  });

  it('defines typography scale and display sizes', () => {
    expect(typeof typography.title).toBe('number');
    expect(typeof typography.money).toBe('number');
    expect(typeof typography.hero).toBe('number');
    expect(typeof typography.header).toBe('number');
    expect(typography.hero).toBe(48);
    expect(typography.header).toBe(11);
    expect(typography.largeTitle).toBe(28);
    expect(typography.amountHero).toBe(44);
    expect(typeScale.largeTitle.fontSize).toBe(28);
    expect(typeScale.largeTitle.lineHeight).toBe(34);
  });

  it('exports font families and typography class presets', () => {
    expect(fontFamilies.mono).toContain('Geist_500Medium');
    expect(fontFamilies.sans).toContain('Geist_400Regular');
    expect(typographyClasses.heroNumber).toContain('tabular-nums');
    expect(typographyClasses.heroNumber).toContain('font-mono');
    expect(tabularNumsVariant).toEqual(['tabular-nums']);
  });
});

describe('Wave 1A — Dark theme contrast (WCAG AA ≥ 4.5:1)', () => {
  it.each([
    [themes.dark.onDaySelected, themes.dark.daySelectedBg],
    [themes.dark.text, themes.dark.bg],
    [themes.dark.text, themes.dark.surface],
    [themes.dark.textSecondary, themes.dark.bg],
    [themes.dark.textSecondary, themes.dark.surface],
    [themes.dark.textTertiary, themes.dark.bg],
    [themes.dark.textTertiary, themes.dark.surface],
    [themes.dark.accent, themes.dark.bg],
    [themes.dark.accent, themes.dark.surface],
    [themes.dark.onAccent, themes.dark.accent],
    [themes.dark.emphasis, themes.dark.bg],
    [themes.dark.emphasis, themes.dark.surface],
    [themes.dark.link, themes.dark.bg],
    [themes.dark.danger, themes.dark.bg],
    [themes.dark.danger, themes.dark.surface],
  ])('%s on %s ≥ 4.5:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Wave 1A — Light theme contrast (WCAG AA ≥ 4.5:1)', () => {
  it.each([
    [themes.light.onDaySelected, themes.light.daySelectedBg],
    [themes.light.text, themes.light.bg],
    [themes.light.text, themes.light.surface],
    [themes.light.textSecondary, themes.light.bg],
    [themes.light.textSecondary, themes.light.surface],
    [themes.light.textTertiary, themes.light.bg],
    [themes.light.textTertiary, themes.light.surface],
    [themes.light.accent, themes.light.bg],
    [themes.light.accent, themes.light.surface],
    [themes.light.onAccent, themes.light.accent],
    [themes.light.emphasis, themes.light.bg],
    [themes.light.emphasis, themes.light.surface],
    [themes.light.danger, themes.light.bg],
    [themes.light.danger, themes.light.surface],
  ])('%s on %s ≥ 4.5:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Wave 1A — onCard contrast (WCAG AA ≥ 4.5:1)', () => {
  /** #FFFFFF at `opacity` composited over `bg`. */
  const softWhite = (bg: string, opacity: number): string => {
    const v = bg.replace('#', '');
    return `#${[0, 2, 4]
      .map((i) => Math.round(255 * opacity + Number.parseInt(v.slice(i, i + 2), 16) * (1 - opacity)))
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')}`;
  };
  const shades = Object.entries(accountCardShades).flatMap(([type, family]) =>
    [...family.dark, ...family.light].map((bg) => [type, bg] as const),
  );

  // Card text is white; the pay pill uses the card colour on white — same ratio.
  it.each(shades)('%s %s: white text ≥ 4.5:1', (_type, bg) => {
    expect(contrast(onCard.text, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(shades)('%s %s: 0.8-opacity caption ≥ 4.5:1', (_type, bg) => {
    expect(contrast(softWhite(bg, onCard.textSoftOpacity), bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('plan 001 — Obsidian Luxe contrast (WCAG AA ≥ 4.5:1)', () => {
  it.each([
    [obsidian.cardForeground, obsidian.background],
    [obsidian.cardForeground, obsidian.card],
    [obsidian.mutedForeground, obsidian.background],
    [obsidian.mutedForeground, obsidian.card],
    [obsidian.primary, obsidian.background],
    [obsidian.primaryForeground, obsidian.primary],
    [obsidian.destructive, obsidian.background],
    [obsidian.warning, obsidian.background],
    [obsidian.accent, obsidian.background],
  ])('%s on %s ≥ 4.5:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('plan 001 — Swiss Porcelain contrast (WCAG AA ≥ 4.5:1)', () => {
  it.each([
    [porcelain.cardForeground, porcelain.background],
    [porcelain.cardForeground, porcelain.card],
    [porcelain.mutedForeground, porcelain.background],
    [porcelain.mutedForeground, porcelain.card],
    [porcelain.destructive, porcelain.card],
  ])('%s on %s ≥ 4.5:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('plan 016 — backward compatibility contrast (WCAG AA ≥ 4.5:1)', () => {
  it.each([
    [colors.text, colors.background],
    [colors.text, colors.surface],
    [colors.muted, colors.background],
    [colors.muted, colors.surface],
    [colors.accent, colors.surface],
    [colors.accent, colors.accentSoft],
    [colors.surface, colors.accent], // white label on an accent button
    [colors.danger, colors.surface],
    [colors.danger, colors.dangerSoft],
    [colors.warning, colors.surface],
    [colors.warning, colors.warningSoft],
  ])('%s on %s ≥ 4.5:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('plan 016 — touch targets', () => {
  it('MIN_TOUCH_TARGET is ≥ 44pt', () => {
    expect(MIN_TOUCH_TARGET).toBeGreaterThanOrEqual(44);
  });
});

describe('plan 016 — Platform-gated money figures typography', () => {
  it('runs under the jest-expo ios preset and enables tabular-nums there', () => {
    // jest-expo's default preset executes with Platform.OS === 'ios' — the
    // gate in typography.ts must resolve to tabular figures on that preset.
    expect(moneyFontVariant).toEqual(['tabular-nums']);
  });
});