import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, shadows, tabularNumsVariant, useTheme } from '@/theme';

export type ToastTone = 'default' | 'success' | 'error' | 'danger';

export interface ToastProps {
  message: string;
  visible?: boolean;
  tone?: ToastTone;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Toast({
  message,
  visible = true,
  tone = 'default',
  className,
  style,
  testID,
}: ToastProps) {
  const { colors } = useTheme();

  if (!visible) return null;

  const isError = tone === 'error' || tone === 'danger';
  const iconName: keyof typeof Ionicons.glyphMap = isError
    ? 'alert-circle'
    : 'checkmark-circle';
  const iconColor = isError ? colors.danger : colors.accent;

  return (
    <View
      className={cn(
        'flex-row items-center gap-2.5 self-center max-w-[92%] rounded-full bg-card border border-border-strong px-4 py-2.5',
        className
      )}
      style={[
        {
          borderRadius: 9999,
          backgroundColor: colors.surface,
          borderColor: colors.separatorStrong,
        },
        shadows.card,
        style,
      ]}
      testID={testID}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Ionicons name={iconName} size={18} color={iconColor} />
      <Text
        numberOfLines={2}
        className="text-sm leading-[18px] font-sans-semibold text-foreground shrink"
        style={{
          color: colors.text,
          fontFamily: geistWeights.semiBold,
          fontVariant: tabularNumsVariant,
        }}
      >
        {message}
      </Text>
    </View>
  );
}
