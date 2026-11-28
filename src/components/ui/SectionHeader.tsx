/**
 * SectionHeader (plan 017) — one consistent section title for Budgets,
 * Analytics and Settings: bold title, optional muted note underneath, and an
 * optional trailing element (e.g. the categories Delete/Done actions).
 * Replaces the drift of ad-hoc sectionTitle/sectionNote style pairs.
 */
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';

export function SectionHeader({
  title,
  note,
  trailing,
  className,
  style,
}: {
  title: string;
  note?: string;
  trailing?: React.ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();

  return (
    <View className={cn('mx-5 mb-3', className)} style={style}>
      <View className="flex-row items-center gap-2">
        <Text
          className="text-[17px] leading-[22px] font-sans-bold tracking-tight text-foreground shrink"
          style={{
            color: colors.text,
            fontFamily: geistWeights.bold,
          }}
        >
          {title}
        </Text>
        {trailing ? (
          <View className="ml-auto flex-row items-center gap-2">{trailing}</View>
        ) : null}
      </View>
      {note ? (
        <Text
          className="text-xs leading-4 font-sans-medium text-muted-foreground mt-1"
          style={{
            color: colors.textSecondary,
            fontFamily: geistWeights.medium,
          }}
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}
