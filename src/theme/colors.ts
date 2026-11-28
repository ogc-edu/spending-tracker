/**
 * Unified design tokens:
 *  - Dark: "Obsidian & Electric Mint"
 *  - Light: "Swiss Porcelain & Deep Emerald"
 *
 * Kept in 1:1 parity with `global.css` CSS variables so `useTheme()` and NativeWind
 * `className` tokens render the exact same palette across both themes.
 */

export const darkTheme = {
  bg: '#090B10',
  tabbar: '#0D1017',
  surface: '#121620',
  fill: '#1A202E',
  fillStrong: '#252E40',
  sheet: '#141925',
  separator: '#1F2738',
  separatorStrong: '#2A3449',
  chipBorder: '#2A3449',
  track: '#252E40',
  handle: '#475569',
  scrim: 'rgba(0,0,0,0.65)',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  textTertiary: '#8B9BB4',
  accent: '#10B981',
  onAccent: '#031D16',
  emphasis: '#F59E0B',
  link: '#34D399',
  selectedBg: '#0D2B22',
  daySelectedBg: '#10B981',
  onDaySelected: '#031D16',
  switchOff: '#2A3449',
  segmentTrack: '#1A202E',
  segmentThumb: '#252E40',
  chartActive: '#10B981',
  chartMax: '#059669',
  chartIdle: '#232D42',
  barMuted: '#64748B',
  danger: '#FB7185',
  cardShadow: '0 -6 14 rgba(0,0,0,0.55)',
} as const;

export const lightTheme = {
  bg: '#F8FAFC',
  tabbar: '#FFFFFF',
  surface: '#FFFFFF',
  fill: '#F1F5F9',
  fillStrong: '#E2E8F0',
  sheet: '#FFFFFF',
  separator: '#E2E8F0',
  separatorStrong: '#CBD5E1',
  chipBorder: '#CBD5E1',
  track: '#E2E8F0',
  handle: '#CBD5E1',
  scrim: 'rgba(15,23,42,0.35)',
  text: '#0F172A',
  textSecondary: '#475569',
  textTertiary: '#64748B',
  accent: '#047857',
  onAccent: '#FFFFFF',
  emphasis: '#B45309',
  link: '#047857',
  selectedBg: '#ECFDF5',
  daySelectedBg: '#047857',
  onDaySelected: '#FFFFFF',
  switchOff: '#CBD5E1',
  segmentTrack: '#E2E8F0',
  segmentThumb: '#FFFFFF',
  chartActive: '#059669',
  chartMax: '#047857',
  chartIdle: '#D1FAE5',
  barMuted: '#94A3B8',
  danger: '#BE123C',
  cardShadow: '0 -4 12 rgba(15,23,42,0.08)',
} as const;

export const themes = {
  dark: darkTheme,
  light: lightTheme,
} as const;

export type ThemeTokens = {
  [K in keyof typeof darkTheme]: string;
};

/**
 * Account card colours. Each account type owns a hue family so the type still reads at a glance
 * (blue = bank, teal/green = cash, violet = e-wallet, graphite = credit card, rust = pay later);
 * accounts of the same type step through the family's shades so two banks never render as one
 * slab in the Wallet stack. Every shade keeps #FFFFFF ≥ 6:1 and the 0.8-opacity secondary text
 * ≥ 4.5:1 (asserted in tokens.test.ts). Shade 0 is the design.jsonc colour, except credit_card dark
 * (cooled from #3A3A3C, which is the switchOff/segmentThumb grey and read as disabled) and pay later
 * (darkened from #B8430F so the 0.8 caption passes AA).
 */
export const accountCardShades = {
  bank: { dark: ['#24408F', '#1D5E9E', '#3A2F86'], light: ['#24408F', '#1D5E9E', '#3A2F86'] },
  cash: { dark: ['#0E6B63', '#2D6834', '#53601A'], light: ['#0E6B63', '#2D6834', '#53601A'] },
  ewallet: { dark: ['#5A3E9E', '#7A3690', '#8C2F63'], light: ['#5A3E9E', '#7A3690', '#8C2F63'] },
  credit_card: { dark: ['#3A4150', '#5A2A3A', '#4A3F2C'], light: ['#1F1F21', '#4A1F2C', '#3A3122'] },
  paylater: { dark: ['#A63C0C', '#A8322D', '#8F500E'], light: ['#A63C0C', '#A8322D', '#8F500E'] },
} as const;

export type AccountCardType = keyof typeof accountCardShades;

/** Shade 0 of each family — the colour a lone account of that type gets. */
export const accountCards = Object.fromEntries(
  Object.entries(accountCardShades).map(([type, s]) => [type, { dark: s.dark[0], light: s.light[0] }]),
) as { [K in AccountCardType]: { dark: string; light: string } };

/** Card colour for an account; `shade` wraps around the family. Unknown types fall back to bank. */
export function accountCardColor(type: string, scheme: 'dark' | 'light', shade = 0): string {
  const family = (accountCardShades as Record<string, { dark: readonly string[]; light: readonly string[] }>)[type]
    ?? accountCardShades.bank;
  const list = family[scheme];
  return list[((shade % list.length) + list.length) % list.length]!;
}

/**
 * Shade index per account id: the n-th account of a type (by ascending id) gets shade n. Keyed by
 * creation order, so adding an account never recolours existing ones and every screen agrees even
 * when it shows a type-filtered subset.
 */
export function accountShades(accounts: readonly { id: number; type: string }[]): Map<number, number> {
  const byType = new Map<string, number[]>();
  for (const a of accounts) {
    const ids = byType.get(a.type) ?? [];
    ids.push(a.id);
    byType.set(a.type, ids);
  }
  const shades = new Map<number, number>();
  for (const ids of byType.values()) {
    ids.sort((x, y) => x - y).forEach((id, i) => shades.set(id, i));
  }
  return shades;
}

export const onCard = {
  text: '#FFFFFF',
  textSoftOpacity: 0.8,
  hairline: 'rgba(255,255,255,0.22)',
  // Pill text takes the card's own colour (≥ 4.5:1 on white by construction above).
  payButton: { bg: '#FFFFFF' },
  paidPill: { bg: 'rgba(0,0,0,0.25)', text: '#FFFFFF' },
} as const;

export interface CategoryPaletteItem {
  seed: string;
  darkFg: string;
  lightTile: string;
  lightFg: string;
}

export const categoryPalette: readonly CategoryPaletteItem[] = [
  { seed: 'Food', darkFg: '#F5B83D', lightTile: '#FBE6B4', lightFg: '#5C3F00' },
  { seed: 'Groceries', darkFg: '#7FC8A9', lightTile: '#CDEFDF', lightFg: '#0F5135' },
  { seed: 'Transport', darkFg: '#7AA7FF', lightTile: '#D9E6FF', lightFg: '#173E8C' },
  { seed: 'Entertainment', darkFg: '#FF9F5A', lightTile: '#FFE2CC', lightFg: '#7A3510' },
  { seed: 'Shopping', darkFg: '#F28FB1', lightTile: '#F9D7E3', lightFg: '#7A1F43' },
  { seed: 'Bills', darkFg: '#C3A6FF', lightTile: '#E6DCFF', lightFg: '#45297F' },
  { seed: 'Health', darkFg: '#FF8A7A', lightTile: '#FFDCD6', lightFg: '#84261A' },
  { seed: 'Education', darkFg: '#6FD3E0', lightTile: '#D3F2F6', lightFg: '#0E5560' },
  { seed: 'Travel', darkFg: '#B7D96A', lightTile: '#E7F3CC', lightFg: '#3E5410' },
  { seed: 'Gifts', darkFg: '#E0A387', lightTile: '#F5E1D8', lightFg: '#6B3A25' },
  { seed: 'Debt / Repayment', darkFg: '#9FB4C7', lightTile: '#E1E7EE', lightFg: '#2E4052' },
  { seed: 'Other', darkFg: '#A1A1A6', lightTile: '#E6E6E8', lightFg: '#3A3A3C' },
] as const;

export const obsidian = {
  background: darkTheme.bg,
  card: darkTheme.surface,
  cardForeground: darkTheme.text,
  border: darkTheme.separator,
  borderSubtle: darkTheme.fill,
  input: darkTheme.fill,
  primary: darkTheme.accent,
  primaryForeground: darkTheme.onAccent,
  destructive: darkTheme.danger,
  warning: darkTheme.emphasis,
  muted: darkTheme.fill,
  mutedForeground: darkTheme.textSecondary,
  accent: darkTheme.link,
} as const;

export const porcelain = {
  background: lightTheme.bg,
  card: lightTheme.surface,
  cardForeground: lightTheme.text,
  border: lightTheme.separator,
  borderSubtle: lightTheme.fill,
  input: lightTheme.fill,
  primary: lightTheme.accent,
  primaryForeground: lightTheme.onAccent,
  destructive: lightTheme.danger,
  warning: lightTheme.emphasis,
  muted: lightTheme.fill,
  mutedForeground: lightTheme.textSecondary,
  accent: lightTheme.link,
} as const;

export const colors = {
  // Theme palettes
  obsidian,
  porcelain,
  themes,
  accountCards,
  accountCardShades,
  onCard,
  categoryPalette,

  // Default theme tokens (Porcelain / Light for legacy tests)
  background: porcelain.background,
  surface: porcelain.card,
  text: porcelain.cardForeground,
  muted: porcelain.mutedForeground,
  border: porcelain.border,
  borderSubtle: porcelain.borderSubtle,
  input: porcelain.input,
  primary: porcelain.primary,
  primaryForeground: porcelain.primaryForeground,
  destructive: porcelain.destructive,

  // Backward compatibility aliases for existing components
  accent: lightTheme.accent, // Deep Emerald (AA ≥ 4.5:1 on white & accentSoft)
  accentSoft: '#DCFCE7',
  danger: lightTheme.danger, // Rose-700 (AA ≥ 4.5:1 on white & dangerSoft)
  dangerSoft: '#FEE2E2',
  warning: lightTheme.emphasis, // Amber-700 (AA ≥ 4.5:1 on white & warningSoft)
  warningSoft: '#FEF3C7',
  scrim: darkTheme.scrim,
  onAccent: lightTheme.onAccent,
  fill: porcelain.input,
  fillStrong: lightTheme.fillStrong,
  separator: porcelain.border,
} as const;