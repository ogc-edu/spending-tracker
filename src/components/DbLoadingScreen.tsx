import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';

/**
 * Shown while the database initializes or recovers. Rendered inside ThemeProvider but
 * outside the `dark` class wrapper in the root layout, so colours come from theme tokens
 * (style) and NativeWind classes only handle layout/typography.
 */
export function DbLoadingScreen() {
  const { colors } = useTheme();

  return (
    <View
      className="flex-1 items-center justify-center p-6"
      style={{ backgroundColor: colors.bg }}
    >
      <View
        className="mb-4 h-16 w-16 items-center justify-center rounded-2xl"
        style={{ backgroundColor: colors.surface }}
      >
        <Ionicons name="wallet-outline" size={32} color={colors.accent} />
      </View>
      <Text
        className="mb-5 text-[22px] leading-7 font-sans-bold tracking-tight"
        style={{ color: colors.text }}
      >
        Spending Tracker
      </Text>
      <View className="flex-row items-center gap-2">
        <ActivityIndicator size="small" color={colors.accent} />
        <Text
          className="text-sm leading-[19px] font-sans-medium"
          style={{ color: colors.textSecondary }}
        >
          Preparing your finances…
        </Text>
      </View>
    </View>
  );
}
