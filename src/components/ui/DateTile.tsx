import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, tabularNumsVariant, useTheme } from '@/theme';

export interface DateTileProps {
  day: string | number;
  month: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function DateTile({ day, month, className, style, testID }: DateTileProps) {
  const { colors } = useTheme();

  return (
    <View
      className={cn(
        'w-10 h-10 rounded-[10px] items-center justify-center shrink-0 border border-border bg-secondary',
        className,
      )}
      style={[
        {
          width: 40,
          height: 40,
          borderRadius: 10,
          backgroundColor: colors.fill,
          borderColor: colors.separator,
        },
        style,
      ]}
      testID={testID}
    >
      <Text
        numberOfLines={1}
        className="text-[15px] leading-4 font-sans-bold tabular-nums text-foreground text-center"
        style={{
          color: colors.text,
          fontFamily: geistWeights.bold,
          fontVariant: tabularNumsVariant,
        }}
      >
        {day}
      </Text>
      <Text
        numberOfLines={1}
        className="text-[9px] leading-[11px] font-sans-semibold tracking-[0.54px] text-muted-foreground text-center"
        style={{
          color: colors.textSecondary,
          fontFamily: geistWeights.semiBold,
        }}
      >
        {month.toUpperCase()}
      </Text>
    </View>
  );
}
