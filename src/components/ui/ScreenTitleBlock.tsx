import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';

export interface ScreenTitleBlockProps {
  title: string;
  caption?: string;
  right?: React.ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function ScreenTitleBlock({
  title,
  caption,
  right,
  className,
  style,
  testID,
}: ScreenTitleBlockProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      className={cn('px-4 pb-1 flex-row items-end justify-between gap-2', className)}
      style={[
        {
          paddingTop: Math.max(insets.top, 20) + 4,
        },
        style,
      ]}
      testID={testID}
    >
      <View className="flex-1 min-w-0">
        {caption ? (
          <Text
            numberOfLines={1}
            className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
            style={{
              color: colors.textSecondary,
              fontFamily: geistWeights.medium,
            }}
          >
            {caption}
          </Text>
        ) : null}
        <Text
          numberOfLines={1}
          className="text-[28px] leading-[34px] font-sans-bold tracking-tight text-foreground mt-0.5"
          style={{
            color: colors.text,
            fontFamily: geistWeights.bold,
            letterSpacing: -0.56,
          }}
        >
          {title}
        </Text>
      </View>

      {right ? <View className="flex-row items-center gap-1.5">{right}</View> : null}
    </View>
  );
}
