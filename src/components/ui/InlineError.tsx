/**
 * InlineError (plan 017) — the ONE load-failure surface for list screens.
 * Soft semantic danger panel: warning icon + message.
 */
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';

export function InlineError({
  message,
  className,
  testID,
}: {
  message: string;
  className?: string;
  testID?: string;
}) {
  const { colors } = useTheme();

  return (
    <View
      className={cn(
        'flex-row items-center gap-2.5 rounded-xl bg-destructive/10 border border-destructive/25 px-4 py-3 mx-4 mb-4',
        className
      )}
      testID={testID}
      accessibilityRole="alert"
    >
      <Ionicons name="warning-outline" size={18} color={colors.danger} />
      <Text
        className="flex-1 text-sm leading-5 font-sans-semibold text-destructive"
        style={{ color: colors.danger, fontFamily: geistWeights.semiBold }}
      >
        {message}
      </Text>
    </View>
  );
}
