import { describe, expect, it } from '@jest/globals';
import { categoryColorFor } from '@/components/categoryMeta';
import { colors } from '@/theme';

describe('categoryMeta', () => {
  it('is theme-aware and wraps ids', () => {
    expect(categoryColorFor(1, 'dark')).toBe(colors.categoryPalette[0].darkFg);
    expect(categoryColorFor(1, 'light')).toBe(colors.categoryPalette[0].lightFg);
    expect(categoryColorFor(13, 'dark')).toBe(categoryColorFor(1, 'dark'));
  });
});
