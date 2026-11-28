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
import { Glyph } from './Glyph';

export interface SettingsGroupProps {
  title?: string;
  headerRight?: React.ReactNode;
  footnote?: string;
  children: React.ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function SettingsGroup({
  title,
  headerRight,
  footnote,
  children,
  className,
  style,
  testID,
}: SettingsGroupProps) {
  const { colors } = useTheme();

  return (
    <View className={cn('gap-2', className)} style={style} testID={testID}>
      {title || headerRight ? (
        <View className="mx-1 flex-row justify-between items-baseline">
          {title ? (
            <Text
              className="text-xs leading-4 font-sans-semibold tracking-wider text-muted-foreground uppercase"
              style={{
                color: colors.textSecondary,
                fontFamily: geistWeights.semiBold,
              }}
            >
              {title.toUpperCase()}
            </Text>
          ) : null}
          {headerRight}
        </View>
      ) : null}

      <View
        className="rounded-2xl border border-border bg-card overflow-hidden"
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.separator,
        }}
      >
        {children}
      </View>

      {footnote ? (
        <Text
          className="mx-1 text-xs leading-4 font-sans text-muted-foreground"
          style={{ color: colors.textTertiary }}
        >
          {footnote}
        </Text>
      ) : null}
    </View>
  );
}

export interface SettingsRowProps {
  label: string;
  value?: string | React.ReactNode;
  sublabel?: string;
  left?: React.ReactNode;
  chevron?: boolean;
  destructive?: boolean;
  minHeight?: number;
  isLast?: boolean;
  onPress?: () => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function SettingsRow({
  label,
  value,
  sublabel,
  left,
  chevron = false,
  destructive = false,
  minHeight = 48,
  isLast = false,
  onPress,
  className,
  style,
  testID,
}: SettingsRowProps) {
  const { colors } = useTheme();
  const textColor = destructive ? colors.danger : colors.text;

  const content = (
    <View
      className={cn(
        'px-4 py-2.5 flex-row items-center gap-3',
        !isLast && 'border-b border-border',
        className
      )}
      style={[
        { minHeight },
        !isLast && { borderBottomColor: colors.separator, borderBottomWidth: 1 },
        style,
      ]}
      testID={testID}
    >
      {left ? <View className="justify-center items-center">{left}</View> : null}

      <View className="flex-1 min-w-0 justify-center">
        <Text
          numberOfLines={1}
          className={cn(
            'text-[15px] leading-5 font-sans-medium',
            destructive ? 'text-destructive' : 'text-foreground'
          )}
          style={{
            color: textColor,
            fontFamily: geistWeights.medium,
          }}
        >
          {label}
        </Text>
        {sublabel ? (
          <Text
            numberOfLines={1}
            className="text-xs leading-4 font-sans text-muted-foreground mt-0.5"
            style={{ color: colors.textTertiary }}
          >
            {sublabel}
          </Text>
        ) : null}
      </View>

      <View className="flex-row items-center gap-1.5">
        {typeof value === 'string' ? (
          <Text
            numberOfLines={1}
            className="text-sm leading-[18px] font-sans-medium text-muted-foreground"
            style={{
              color: colors.textSecondary,
              fontFamily: geistWeights.medium,
              fontVariant: tabularNumsVariant,
            }}
          >
            {value}
          </Text>
        ) : (
          value
        )}
        {chevron ? (
          <Glyph name="chevron" size={14} color={colors.textTertiary} strokeWidth={2.2} />
        ) : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        accessibilityRole="button"
        activeOpacity={0.7}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}
