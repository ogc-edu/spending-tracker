/**
 * Category display meta (plan 005 UI) — palette lookup shared by the expense
 * form chips and the expenses list dots. The 12-color palette is
 * index-aligned with the default category seed order (ids 1..12); ids beyond
 * the palette wrap around.
 */
import { colors, themes, useTheme, type ThemeScheme } from '@/theme';

type PaletteItem = { darkFg: string; lightFg: string };

/**
 * Theme-aware category colour: dark theme uses the bright `darkFg`, light uses
 * the AA-contrast `lightFg`. Pass the scheme from `useTheme()`.
 */
export function categoryColorFor(categoryId: number, scheme: ThemeScheme): string {
  const palette = colors.categoryPalette as readonly PaletteItem[];
  const item = palette[(categoryId - 1) % palette.length];
  if (!item) return themes[scheme].accent;
  return scheme === 'dark' ? item.darkFg : item.lightFg;
}

/** Hook form of `categoryColorFor` bound to the active theme. */
export function useCategoryColor(): (categoryId: number) => string {
  const { scheme } = useTheme();
  return (categoryId) => categoryColorFor(categoryId, scheme);
}

/**
 * Curated Ionicons for custom categories (the "+" add-chip sheet picker).
 * Reuses the seed set plus a few common ones; name-cased-matchable so the
 * picker grid stays deterministic for tests.
 */
export const CATEGORY_ICON_CHOICES = [
  'restaurant-outline',
  'cart-outline',
  'car-outline',
  'film-outline',
  'bag-handle-outline',
  'receipt-outline',
  'medkit-outline',
  'school-outline',
  'airplane-outline',
  'gift-outline',
  'card-outline',
  'briefcase-outline',
  'flash-outline',
  'home-outline',
  'game-controller-outline',
  'phone-portrait-outline',
  'fitness-outline',
  'ellipsis-horizontal-circle-outline',
] as const;