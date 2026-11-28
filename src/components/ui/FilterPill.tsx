import React from 'react';
import {
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';

export interface FilterPillProps {
  label: string;
  selected?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  dotColor?: string;
  onPress?: () => void;
  disabled?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function FilterPill({
  label,
  selected = false,
  icon,
  dotColor,
  onPress,
  disabled = false,
  className,
  style,
  testID,
}: FilterPillProps) {
  const { colors, scheme } = useTheme();

  const activeFg = scheme === 'dark' ? colors.link : colors.accent;
  const bgColor = selected
    ? scheme === 'dark'
      ? 'rgba(16,185,129,0.15)'
      : colors.selectedBg
    : colors.fill;
  const borderColor = selected ? colors.accent : colors.separator;
  const textColor = selected ? activeFg : colors.text;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      testID={testID}
      className={cn(
        'min-h-[44px] flex-row items-center justify-center gap-1.5 rounded-full border px-3',
        selected ? 'bg-primary/15 border-primary' : 'bg-secondary border-border',
        disabled && 'opacity-40',
        className
      )}
      style={[
        {
          minHeight: 44,
          paddingHorizontal: 12,
          borderRadius: 9999,
          borderWidth: 1,
          backgroundColor: bgColor,
          borderColor,
        },
        disabled ? { opacity: 0.4 } : undefined,
        style,
      ]}
    >
      {dotColor ? (
        <View
          className="w-2 h-2 rounded-full"
          style={{ backgroundColor: dotColor }}
          testID={testID ? `${testID}-dot` : undefined}
        />
      ) : null}
      {icon ? (
        <Ionicons
          name={icon}
          size={14}
          color={selected ? activeFg : colors.textSecondary}
        />
      ) : null}
      <Text
        numberOfLines={1}
        className={cn(
          'text-[13px] leading-4 text-center',
          selected ? 'font-sans-semibold text-primary' : 'font-sans-medium text-foreground'
        )}
        style={{
          color: textColor,
          fontFamily: selected ? geistWeights.semiBold : geistWeights.medium,
          fontWeight: selected ? '600' : '500',
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}
