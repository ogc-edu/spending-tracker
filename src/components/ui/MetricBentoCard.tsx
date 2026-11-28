import React from 'react';
import {
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';
import { formatSen } from '@/utils/money';

export interface MetricBentoCardProps {
  /** Icon shown in the tinted badge beside the label. */
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  /** Integer sen — the only money input; formatting happens here via `formatSen`. */
  amountSen: number;
  /** `warning` tints the tile amber (the "due" token). */
  tone?: 'default' | 'warning';
  /** Secondary metadata rendered as a compact pill (e.g. "12 expenses"). */
  meta?: string;
  metaVariant?: BadgeVariant;
  /** Makes the whole tile tappable and shows a chevron. */
  onPress?: () => void;
  accessibilityLabel?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * KPI tile for 2-up "bento" rows (Home hero, Due summary). Size the tiles
 * asymmetrically from the caller with `className` (e.g. `flex-[1.1]`).
 */
export function MetricBentoCard({
  icon,
  label,
  amountSen,
  tone = 'default',
  meta,
  metaVariant,
  onPress,
  accessibilityLabel,
  className,
  style,
  testID,
}: MetricBentoCardProps) {
  const { colors } = useTheme();
  const warn = tone === 'warning';

  const body = (
    <Card
      className={cn(
        'flex-1 p-3.5 gap-2.5',
        warn && 'bg-warning/10 border-warning/30',
        !onPress && className,
      )}
      style={!onPress ? style : undefined}
      testID={onPress ? undefined : testID}
    >
      <View className="flex-row items-center justify-between">
        <View
          className={cn(
            'w-7 h-7 rounded-lg items-center justify-center',
            warn ? 'bg-warning/15' : 'bg-secondary',
          )}
        >
          <Ionicons
            name={icon}
            size={15}
            color={warn ? colors.emphasis : colors.accent}
          />
        </View>
        {onPress ? (
          <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
        ) : null}
      </View>

      <View className="gap-0.5">
        <Text
          numberOfLines={1}
          className="text-xs leading-4 font-sans-medium text-muted-foreground"
          style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
        >
          {label}
        </Text>
        <Money
          amountInSen={amountSen}
          formatted={formatSen(amountSen)}
          size="M"
          tone={warn ? 'warning' : 'default'}
        />
      </View>

      {meta ? (
        <Badge
          variant={metaVariant ?? (warn ? 'warning' : 'secondary')}
          label={meta}
          className="px-2 py-0"
        />
      ) : null}
    </Card>
  );

  if (!onPress) return body;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      className={cn('flex-1', className)}
      style={style}
      testID={testID}
    >
      {body}
    </TouchableOpacity>
  );
}
