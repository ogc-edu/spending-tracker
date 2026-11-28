import React from 'react';
import {
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, tabularNumsVariant, useTheme } from '@/theme';
import { DateTile } from './DateTile';

export interface DueRowBadge {
  label: string;
  variant?: BadgeVariant;
}

export interface DueRowProps {
  day: string | number;
  month: string;
  name: string;
  meta: string;
  amount: string;
  badge?: DueRowBadge;
  progress?: number;
  isLast?: boolean;
  onPress?: () => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function DueRow({
  day,
  month,
  name,
  meta,
  amount,
  badge,
  progress,
  isLast = false,
  onPress,
  className,
  style,
  testID,
}: DueRowProps) {
  const { colors } = useTheme();

  const hasProgress = typeof progress === 'number';
  const minHeight = hasProgress ? 60 : 52;
  const clampedProgress = hasProgress
    ? Math.max(0, Math.min(100, progress > 1 ? progress : progress * 100))
    : 0;

  const content = (
    <View
      className={cn(
        'py-2 flex-row items-center gap-3',
        !isLast && 'border-b border-border',
        className
      )}
      style={[
        { minHeight },
        !isLast && { borderBottomColor: colors.separator, borderBottomWidth: 1 },
        style,
      ]}
      testID={testID}
    >
      <DateTile day={day} month={month} />

      <View className="flex-1 min-w-0 justify-center gap-0.5">
        <Text
          numberOfLines={1}
          className="text-sm leading-[18px] font-sans-medium text-foreground"
          style={{
            color: colors.text,
            fontFamily: geistWeights.medium,
          }}
        >
          {name}
        </Text>
        <Text
          numberOfLines={1}
          className="text-xs leading-4 font-sans text-muted-foreground"
          style={{ color: colors.textTertiary }}
        >
          {meta}
        </Text>
        {hasProgress ? (
          <View
            className="h-1 rounded-[2px] overflow-hidden mt-0.5"
            style={{ backgroundColor: colors.track }}
          >
            <View
              className="h-1 rounded-[2px]"
              style={{
                backgroundColor: colors.accent,
                width: `${clampedProgress}%`,
              }}
            />
          </View>
        ) : null}
      </View>

      <View className="items-end justify-center gap-1">
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          className="text-sm leading-[18px] font-sans-semibold tabular-nums text-foreground text-right"
          style={{
            color: colors.text,
            fontFamily: geistWeights.semiBold,
            fontVariant: tabularNumsVariant,
          }}
        >
          {amount}
        </Text>
        {badge ? (
          <Badge
            variant={badge.variant ?? 'secondary'}
            label={badge.label}
            className="self-end px-2 py-0"
          />
        ) : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        accessibilityRole="button"
        activeOpacity={0.7}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}
