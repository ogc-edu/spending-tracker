import React from 'react';
import {
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, tabularNumsVariant, useTheme } from '@/theme';

export interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  formatValue?: (value: number) => string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 5.0,
  step = 0.5,
  formatValue = (v) => `${v.toFixed(2)}%`,
  className,
  style,
  testID,
}: StepperProps) {
  const { colors } = useTheme();

  const canDecrease = value > min;
  const canIncrease = value < max;

  const handleDecrease = () => {
    if (canDecrease) {
      const next = Math.max(min, Math.round((value - step) * 1000) / 1000);
      onChange(next);
    }
  };

  const handleIncrease = () => {
    if (canIncrease) {
      const next = Math.min(max, Math.round((value + step) * 1000) / 1000);
      onChange(next);
    }
  };

  return (
    <View
      className={cn('flex-row items-center gap-1.5', className)}
      style={style}
      testID={testID}
    >
      <TouchableOpacity
        onPress={handleDecrease}
        disabled={!canDecrease}
        accessibilityRole="button"
        accessibilityLabel="Decrease value"
        accessibilityState={{ disabled: !canDecrease }}
        testID={testID ? `${testID}-decrease` : undefined}
        activeOpacity={0.7}
        className={cn(
          'min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border border-border bg-secondary items-center justify-center',
          !canDecrease && 'opacity-35'
        )}
        style={[
          {
            width: 44,
            height: 44,
            minWidth: 44,
            minHeight: 44,
            borderRadius: 12,
            borderWidth: 1,
            backgroundColor: colors.fillStrong,
            borderColor: colors.separator,
          },
          !canDecrease ? { opacity: 0.35 } : undefined,
        ]}
      >
        <Text
          className="text-xl leading-[22px] font-sans-semibold text-foreground text-center"
          style={{
            color: colors.text,
            fontFamily: geistWeights.semiBold,
          }}
        >
          −
        </Text>
      </TouchableOpacity>

      <View className="min-w-[56px] min-h-[44px] items-center justify-center px-1">
        <Text
          numberOfLines={1}
          className="text-[15px] leading-5 font-sans-semibold tabular-nums text-foreground text-center"
          style={{
            color: colors.text,
            fontFamily: geistWeights.semiBold,
            fontVariant: tabularNumsVariant,
          }}
        >
          {formatValue(value)}
        </Text>
      </View>

      <TouchableOpacity
        onPress={handleIncrease}
        disabled={!canIncrease}
        accessibilityRole="button"
        accessibilityLabel="Increase value"
        accessibilityState={{ disabled: !canIncrease }}
        testID={testID ? `${testID}-increase` : undefined}
        activeOpacity={0.7}
        className={cn(
          'min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl border border-border bg-secondary items-center justify-center',
          !canIncrease && 'opacity-35'
        )}
        style={[
          {
            width: 44,
            height: 44,
            minWidth: 44,
            minHeight: 44,
            borderRadius: 12,
            borderWidth: 1,
            backgroundColor: colors.fillStrong,
            borderColor: colors.separator,
          },
          !canIncrease ? { opacity: 0.35 } : undefined,
        ]}
      >
        <Text
          className="text-xl leading-[22px] font-sans-semibold text-foreground text-center"
          style={{
            color: colors.text,
            fontFamily: geistWeights.semiBold,
          }}
        >
          +
        </Text>
      </TouchableOpacity>
    </View>
  );
}
