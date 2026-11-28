import React from 'react';
import {
  TextInput,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';
import { Glyph } from './Glyph';

export interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  accessibilityLabel?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function SearchField({
  value,
  onChangeText,
  placeholder = 'Search',
  accessibilityLabel = 'Search',
  className,
  style,
  testID,
}: SearchFieldProps) {
  const { colors } = useTheme();

  return (
    <View
      className={cn(
        'min-h-[44px] flex-row items-center gap-2 rounded-xl border border-border bg-secondary pl-3 pr-1',
        className
      )}
      style={[
        {
          minHeight: 44,
          borderRadius: 12,
          borderWidth: 1,
          backgroundColor: colors.fill,
          borderColor: colors.separator,
        },
        style,
      ]}
      testID={testID}
    >
      <Glyph name="search" size={16} color={colors.textTertiary} strokeWidth={2} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={accessibilityLabel}
        className="flex-1 min-w-0 min-h-[44px] py-2 text-sm font-sans-medium text-foreground"
        style={{
          color: colors.text,
          fontFamily: geistWeights.medium,
        }}
      />
      {value.length > 0 ? (
        <TouchableOpacity
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          testID={testID ? `${testID}-clear` : undefined}
          activeOpacity={0.7}
          className="min-w-[44px] min-h-[44px] items-center justify-center rounded-lg"
          style={{ minWidth: 44, minHeight: 44 }}
        >
          <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
