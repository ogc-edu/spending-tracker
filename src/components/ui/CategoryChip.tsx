import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { categoryColorFor } from '@/components/categoryMeta';
import { Chip, type ChipProps } from '@/components/ui/Chip';
import { useTheme } from '@/theme';

export interface CategoryChipProps
  extends Omit<ChipProps, 'icon' | 'iconColor' | 'dotColor' | 'leading'> {
  /** Category id → theme-aware colour. Omit for neutral chips ("All", "+ Add"). */
  categoryId?: number;
  /** Ionicons name stored on the category row. */
  icon?: string | null;
}

const BADGE_SIZE = 22;

/**
 * The one category pill: tinted circular icon badge (category colour) + label.
 * Built on `Chip` (selected/dashed states, 44px touch target).
 */
export function CategoryChip({ categoryId, icon, selected, dashed, ...rest }: CategoryChipProps) {
  const { colors, scheme } = useTheme();
  const tint =
    typeof categoryId === 'number' ? categoryColorFor(categoryId, scheme) : colors.textSecondary;
  const glyph = (icon || (categoryId !== undefined ? 'pricetag-outline' : undefined)) as
    | keyof typeof Ionicons.glyphMap
    | undefined;

  const leading = glyph ? (
    <View
      className="items-center justify-center"
      style={{
        width: BADGE_SIZE,
        height: BADGE_SIZE,
        borderRadius: BADGE_SIZE / 2,
        backgroundColor: `${tint}26`,
        marginLeft: -4,
      }}
    >
      <Ionicons name={glyph} size={13} color={tint} />
    </View>
  ) : undefined;

  return <Chip {...rest} selected={selected} dashed={dashed} leading={leading} />;
}
