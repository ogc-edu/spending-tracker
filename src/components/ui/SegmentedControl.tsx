import React from 'react';
import {
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';

export interface SegmentOption {
  value: string;
  label: string;
}

export interface SegmentedControlProps {
  options: readonly SegmentOption[] | SegmentOption[];
  value: string;
  onChange: (value: string) => void;
  accessibilityLabel?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function SegmentedControl({
  options,
  value,
  onChange,
  accessibilityLabel = 'Segmented Control',
  className,
  style,
  testID,
}: SegmentedControlProps) {
  const { colors } = useTheme();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      className={cn(
        'flex-row items-center rounded-xl border border-border bg-secondary p-1',
        className
      )}
      style={[
        {
          backgroundColor: colors.segmentTrack,
          borderColor: colors.separator,
          borderWidth: 1,
          borderRadius: 12,
          padding: 4,
        },
        style,
      ]}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected, selected: isSelected }}
            accessibilityLabel={option.label}
            testID={testID ? `${testID}-${option.value}` : undefined}
            className={cn(
              'flex-1 min-h-[44px] items-center justify-center rounded-lg border px-2',
              isSelected
                ? 'bg-card border-border-strong'
                : 'bg-transparent border-transparent'
            )}
            style={{
              minHeight: 44,
              borderRadius: 8,
              borderWidth: 1,
              backgroundColor: isSelected ? colors.segmentThumb : 'transparent',
              borderColor: isSelected ? colors.separatorStrong : 'transparent',
            }}
          >
            <Text
              numberOfLines={1}
              className={cn(
                'text-sm leading-[19px] font-sans-semibold text-center',
                isSelected ? 'text-foreground' : 'text-muted-foreground'
              )}
              style={{
                color: isSelected ? colors.text : colors.textSecondary,
                fontFamily: geistWeights.semiBold,
                fontWeight: '600',
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
