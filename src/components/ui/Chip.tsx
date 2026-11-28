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

export interface ChipProps {
  label: string;
  selected?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  iconColor?: string;
  dotColor?: string;
  dashed?: boolean;
  /** Custom leading node (e.g. a category icon badge); replaces icon/dot. */
  leading?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  delayLongPress?: number;
  disabled?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Chip({
  label,
  selected = false,
  icon,
  iconColor,
  dotColor,
  dashed = false,
  leading,
  onPress,
  onLongPress,
  delayLongPress,
  disabled = false,
  className,
  style,
  testID,
}: ChipProps) {
  const { colors, scheme } = useTheme();

  const activeFg = scheme === 'dark' ? colors.link : colors.accent;
  const bgColor = selected
    ? scheme === 'dark'
      ? 'rgba(16,185,129,0.15)'
      : colors.selectedBg
    : dashed
      ? 'transparent'
      : colors.surface;
  const borderColor = selected
    ? colors.accent
    : dashed
      ? colors.chipBorder
      : colors.separator;
  const textColor = selected
    ? activeFg
    : dashed
      ? colors.textSecondary
      : colors.text;

  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      testID={testID}
      className={cn(
        'min-h-[44px] min-w-[44px] flex-row items-center justify-center gap-1.5 rounded-full border px-3.5',
        selected
          ? 'bg-primary/15 border-primary'
          : dashed
            ? 'bg-transparent border-border-strong'
            : 'bg-card border-border',
        disabled && 'opacity-40',
        className
      )}
      style={[
        {
          minHeight: 44,
          minWidth: 44,
          borderRadius: 9999,
          borderWidth: 1,
          borderStyle: dashed ? 'dashed' : 'solid',
          backgroundColor: bgColor,
          borderColor,
        },
        disabled ? { opacity: 0.4 } : undefined,
        style,
      ]}
    >
      {leading ?? null}
      {!leading && dotColor ? (
        <View
          className="w-2 h-2 rounded-full"
          style={{ backgroundColor: dotColor }}
          testID={testID ? `${testID}-dot` : undefined}
        />
      ) : null}
      {!leading && icon ? (
        <Ionicons
          name={icon}
          size={15}
          color={selected ? activeFg : iconColor ?? colors.textSecondary}
        />
      ) : null}
      <Text
        numberOfLines={1}
        className={cn(
          'text-sm leading-[18px] text-center',
          selected || dashed ? 'font-sans-semibold' : 'font-sans-medium',
          selected ? 'text-primary' : dashed ? 'text-muted-foreground' : 'text-foreground'
        )}
        style={{
          color: textColor,
          fontFamily: selected || dashed ? geistWeights.semiBold : geistWeights.medium,
          fontWeight: selected || dashed ? '600' : '500',
          includeFontPadding: false,
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}
