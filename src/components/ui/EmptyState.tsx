import React from 'react';
import {
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/text';
import { buttonTextVariants, buttonVariants } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';

export interface EmptyStateProps {
  headline: string;
  caption?: string;
  buttonLabel?: string;
  onButtonPress?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  actionTestID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function EmptyState({
  headline,
  caption,
  buttonLabel,
  onButtonPress,
  icon = 'sparkles-outline',
  actionTestID,
  className,
  style,
  testID,
}: EmptyStateProps) {
  const { colors } = useTheme();
  const resolvedActionTestID =
    actionTestID ?? (testID ? `${testID}-action` : 'empty-state-action');

  return (
    <View
      className={cn(
        'py-8 px-6 items-center justify-center gap-2.5',
        className
      )}
      style={style}
      testID={testID}
    >
      <View className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 items-center justify-center mb-1">
        <Ionicons name={icon} size={24} color={colors.accent} />
      </View>

      <Text
        className="text-base font-sans-semibold text-foreground text-center leading-[22px]"
        style={{
          color: colors.text,
          fontFamily: geistWeights.semiBold,
        }}
      >
        {headline}
      </Text>

      {caption ? (
        <Text
          className="text-sm font-sans text-muted-foreground text-center leading-5 max-w-[300px]"
          style={{
            color: colors.textSecondary,
            fontFamily: geistWeights.regular,
          }}
        >
          {caption}
        </Text>
      ) : null}

      {buttonLabel && onButtonPress ? (
        <TouchableOpacity
          onPress={onButtonPress}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={buttonLabel}
          testID={resolvedActionTestID}
          className={cn(
            buttonVariants({ variant: 'default', size: 'sm' }),
            'mt-2 px-5'
          )}
          style={{ minHeight: 44 }}
        >
          <Text
            className={cn(
              buttonTextVariants({ variant: 'default', size: 'sm' }),
              'text-center'
            )}
          >
            {buttonLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
