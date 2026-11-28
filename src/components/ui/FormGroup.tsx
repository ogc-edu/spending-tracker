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

export interface FormGroupProps {
  children: React.ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function FormGroup({ children, className, style, testID }: FormGroupProps) {
  const { colors } = useTheme();

  return (
    <View
      testID={testID}
      className={cn('rounded-[14px] border border-border bg-card overflow-hidden', className)}
      style={[
        {
          borderRadius: 14,
          backgroundColor: colors.surface,
          borderColor: colors.separator,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export interface FormRowProps {
  label: string;
  value?: string | React.ReactNode;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  isLast?: boolean;
  disabled?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function FormRow({
  label,
  value,
  subtitle,
  right,
  onPress,
  isLast = false,
  disabled = false,
  className,
  style,
  testID,
}: FormRowProps) {
  const { colors } = useTheme();

  const content = (
    <View
      className={cn(
        'min-h-[48px] px-3.5 py-2.5 flex-row items-center justify-between gap-3',
        !isLast && 'border-b border-border',
        className
      )}
      style={[
        { minHeight: 48 },
        !isLast && { borderBottomColor: colors.separator, borderBottomWidth: 1 },
        style,
      ]}
      testID={testID}
    >
      <View className="justify-center">
        <Text
          numberOfLines={1}
          className="text-sm leading-[18px] font-sans-medium text-muted-foreground"
          style={{
            color: colors.textSecondary,
            fontFamily: geistWeights.medium,
          }}
        >
          {label}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            className="text-xs leading-4 font-sans text-muted-foreground/80 mt-0.5"
            style={{ color: colors.textTertiary }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View className="flex-1 items-end justify-center">
        {right ? (
          right
        ) : typeof value === 'string' ? (
          <Text
            numberOfLines={1}
            className="text-sm leading-[18px] font-sans-medium text-foreground"
            style={{
              color: colors.text,
              fontFamily: geistWeights.medium,
              fontVariant: tabularNumsVariant,
            }}
          >
            {value}
          </Text>
        ) : (
          value
        )}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        activeOpacity={0.7}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}
