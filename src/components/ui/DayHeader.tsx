import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, tabularNumsVariant, useTheme } from '@/theme';

export interface DayHeaderProps {
  title: string;
  total?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function DayHeader({ title, total, className, style, testID }: DayHeaderProps) {
  const { colors } = useTheme();

  return (
    <View
      className={cn(
        'pt-3.5 pb-1.5 px-1 flex-row items-center justify-between gap-2',
        className,
      )}
      style={style}
      testID={testID}
    >
      <Text
        numberOfLines={1}
        className="text-xs leading-4 font-sans-semibold tracking-wider text-muted-foreground flex-1"
        style={{
          color: colors.textSecondary,
          fontFamily: geistWeights.semiBold,
        }}
      >
        {title.toUpperCase()}
      </Text>
      {total ? (
        <Text
          numberOfLines={1}
          className="text-xs leading-4 font-sans-semibold tabular-nums text-muted-foreground text-right"
          style={{
            color: colors.textSecondary,
            fontFamily: geistWeights.semiBold,
            fontVariant: tabularNumsVariant,
          }}
        >
          {total}
        </Text>
      ) : null}
    </View>
  );
}
