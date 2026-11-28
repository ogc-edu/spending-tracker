import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme';

/**
 * Full-screen migration/DB failure screen with Retry (ARCHITECTURE §11, plan 002
 * startup gate). Retry is safe: applied migrations are recorded in
 * `__drizzle_migrations` and the category seed is idempotent.
 * Rendered inside ThemeProvider but outside the root `dark` class wrapper, so colours
 * come from theme tokens (style) and classes handle layout/typography only.
 */
export function DbErrorScreen({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { colors } = useTheme();
  const message = error instanceof Error ? error.message : String(error);

  return (
    <View className="flex-1 justify-center gap-3 p-6" style={{ backgroundColor: colors.bg }}>
      <Text
        className="text-[22px] leading-7 font-sans-bold"
        style={{ color: colors.danger }}
      >
        Database error
      </Text>
      <Text className="text-sm leading-[19px] font-sans-medium" style={{ color: colors.text }}>
        The app could not initialize its local database. Your data is safe — try again.
      </Text>
      <Text
        className="mb-2 text-xs leading-4 font-sans"
        style={{ color: colors.textTertiary }}
        numberOfLines={4}
      >
        {message}
      </Text>
      <Button
        size="lg"
        label="Retry"
        onPress={onRetry}
        className="max-w-[200px] self-stretch"
        testID="db-error-retry"
      />
    </View>
  );
}
