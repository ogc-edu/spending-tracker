/**
 * Skeleton (plan 018) — layout-shaped loading placeholders replacing the
 * lone centered ActivityIndicator on the tabs. Static tinted blocks that
 * mirror the destination's layout (hero + cards / rows), so first paint
 * reads as "the screen is coming", not "nothing is happening".
 *
 * Pure Views — no animation dependency, no shimmer; the shapes carry the
 * information ("content is coming here") which is the point.
 */
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { cn } from '@/lib/utils';
import { radius, spacing, useTheme } from '@/theme';

function Box({
  className,
  style,
}: {
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();

  return (
    <View
      className={cn('rounded-md bg-border opacity-55', className)}
      style={[
        {
          backgroundColor: colors.separator,
          opacity: 0.55,
          borderRadius: radius.sm,
        },
        style,
      ]}
    />
  );
}

export function SkeletonRow() {
  return (
    <View
      className="flex-row items-center"
      style={{
        gap: spacing.md,
        marginHorizontal: spacing.xl,
        marginBottom: spacing.md,
      }}
    >
      <Box className="w-10 h-10 rounded-full" style={{ width: 40, height: 40, borderRadius: 20 }} />
      <View className="flex-1" style={{ gap: spacing.xs }}>
        <Box style={{ height: 14, width: '60%' }} />
        <Box style={{ height: 10, width: '40%' }} />
      </View>
      <Box style={{ width: 72, height: 14 }} />
    </View>
  );
}

export function SkeletonCard() {
  const { colors } = useTheme();

  return (
    <View
      className="rounded-2xl border border-border bg-card"
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.separator,
        padding: spacing.lg,
        marginHorizontal: spacing.xl,
        marginBottom: spacing.lg,
      }}
    >
      <Box style={{ height: 12, width: '35%', marginBottom: spacing.md }} />
      <Box style={{ height: 18, width: '55%' }} />
    </View>
  );
}

/** Dashboard/analytics first paint: hero block + two cards. */
export function SkeletonHome() {
  const { colors } = useTheme();

  return (
    <View>
      <View
        className="rounded-2xl bg-primary"
        style={{
          backgroundColor: colors.accent,
          borderRadius: radius.xl,
          padding: spacing.xl,
          marginHorizontal: spacing.xl,
          marginBottom: spacing.lg,
        }}
      >
        <Box style={{ height: 12, width: 120, borderRadius: 6, marginBottom: spacing.md }} />
        <Box style={{ height: 34, width: '65%', borderRadius: 8, marginBottom: spacing.lg }} />
        <View className="flex-row" style={{ gap: spacing.md }}>
          <Box
            style={{
              flex: 1,
              height: 40,
              borderRadius: radius.md,
              backgroundColor: colors.fillStrong,
            }}
          />
          <Box
            style={{
              flex: 1,
              height: 40,
              borderRadius: radius.md,
              backgroundColor: colors.fillStrong,
            }}
          />
        </View>
      </View>
      <SkeletonCard />
      <SkeletonCard />
    </View>
  );
}

/** 2×2 stat grid placeholder (analytics). */
export function SkeletonGrid() {
  const { colors } = useTheme();

  const cellStyle: ViewStyle = {
    width: '48%',
    height: 96,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
    marginBottom: spacing.md,
  };

  return (
    <View
      className="flex-row flex-wrap justify-between"
      style={{
        marginHorizontal: spacing.xl,
        marginTop: spacing.lg,
      }}
    >
      <Box className="bg-card border border-border opacity-100" style={[cellStyle, { opacity: 1 }]} />
      <Box className="bg-card border border-border opacity-100" style={[cellStyle, { opacity: 1 }]} />
      <Box className="bg-card border border-border opacity-100" style={[cellStyle, { opacity: 1 }]} />
      <Box className="bg-card border border-border opacity-100" style={[cellStyle, { opacity: 1 }]} />
    </View>
  );
}
