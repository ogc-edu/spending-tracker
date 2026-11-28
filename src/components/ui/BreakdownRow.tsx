import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CategoryTile } from '@/components/ui/CategoryTile';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { categoryColorFor } from '@/components/categoryMeta';
import { geistWeights, tabularNumsVariant, useTheme } from '@/theme';

export interface BreakdownRowProps {
  name: string;
  pct: number;
  amount: string;
  categoryId?: number;
  icon?: keyof typeof Ionicons.glyphMap;
  tintColor?: string;
  isLast?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function BreakdownRow({
  name,
  pct,
  amount,
  categoryId,
  icon,
  tintColor,
  isLast = false,
  className,
  style,
  testID,
}: BreakdownRowProps) {
  const { colors, scheme } = useTheme();

  const clampedPct = Math.max(0, Math.min(100, pct));
  const barColor =
    tintColor ??
    (typeof categoryId === 'number' ? categoryColorFor(categoryId, scheme) : colors.accent);

  return (
    <View
      className={cn(
        'py-3 flex-row items-center gap-3',
        !isLast && 'border-b border-border',
        className
      )}
      style={[
        !isLast && { borderBottomColor: colors.separator, borderBottomWidth: 1 },
        style,
      ]}
      testID={testID}
    >
      <CategoryTile
        categoryIndex={categoryId}
        name={name}
        icon={icon}
        size={34}
      />

      <View className="flex-1 min-w-0 gap-1.5">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            numberOfLines={1}
            className="flex-1 min-w-0 text-sm leading-[18px] font-sans-medium text-foreground"
            style={{
              color: colors.text,
              fontFamily: geistWeights.medium,
            }}
          >
            {name}
          </Text>

          <View className="flex-row items-center gap-2 shrink-0">
            <View
              className="rounded-full border border-border bg-secondary px-2 py-0.5"
              style={{
                backgroundColor: colors.fill,
                borderColor: colors.separator,
              }}
            >
              <Text
                numberOfLines={1}
                className="text-[11px] leading-[14px] font-sans-medium text-muted-foreground tabular-nums"
                style={{
                  color: colors.textSecondary,
                  fontFamily: geistWeights.medium,
                  fontVariant: tabularNumsVariant,
                }}
              >
                {clampedPct}%
              </Text>
            </View>

            <Text
              numberOfLines={1}
              className="text-sm leading-[18px] font-sans-semibold text-foreground text-right tabular-nums"
              style={{
                color: colors.text,
                fontFamily: geistWeights.semiBold,
                fontVariant: tabularNumsVariant,
              }}
            >
              {amount}
            </Text>
          </View>
        </View>

        <View
          className="h-1.5 w-full rounded-full overflow-hidden bg-secondary"
          style={{ backgroundColor: colors.track }}
        >
          <View
            className="h-full rounded-full"
            style={{
              backgroundColor: barColor,
              width: `${clampedPct}%`,
            }}
          />
        </View>
      </View>
    </View>
  );
}
