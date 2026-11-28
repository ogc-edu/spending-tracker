import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { BarChart, type BarChartItem } from '@/components/ui/BarChart';
import { Card } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Text } from '@/components/ui/text';
import { formatSen } from '@/utils/money';
import { geistWeights, useTheme } from '@/theme';

export interface SpendingChartCardProps {
  /** Selected period label, e.g. "Nov 2026" (category name appended by caller if filtered). */
  periodTitle: string;
  totalSen: number;
  averageLabel: string;
  averageSen: number;
  /** Peak (highest) bar value and its period title, both supplied by the service layer. */
  peakSen: number;
  peakPeriodTitle: string;
  bars: BarChartItem[];
  selectedIndex: number;
  onSelectBar: (index: number) => void;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Framed chart card: period total + average header, bar chart, peak pill. */
export function SpendingChartCard({
  periodTitle,
  totalSen,
  averageLabel,
  averageSen,
  peakSen,
  peakPeriodTitle,
  bars,
  selectedIndex,
  onSelectBar,
  gap,
  style,
  testID,
}: SpendingChartCardProps) {
  const { colors } = useTheme();
  return (
    <Card className="rounded-2xl p-4 gap-3.5" style={style} testID={testID}>
      <View className="flex-row items-end justify-between gap-2">
        <View className="flex-1 min-w-0 gap-0.5">
          <Text
            numberOfLines={1}
            className="text-xs leading-4 font-sans-medium text-muted-foreground"
            style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
            testID="analytics-period-title"
          >
            {periodTitle}
          </Text>
          <Money amountInSen={totalSen} size="L" testID="analytics-selected-amount" />
        </View>
        <View className="items-end shrink-0 gap-0.5">
          <Text
            numberOfLines={1}
            className="text-xs leading-4 font-sans text-muted-foreground"
            style={{ color: colors.textSecondary }}
            testID="analytics-avg-label"
          >
            {averageLabel}
          </Text>
          <Money amountInSen={averageSen} size="S" testID="analytics-avg-amount" />
        </View>
      </View>

      <BarChart
        bars={bars}
        selectedIndex={selectedIndex}
        onSelectBar={onSelectBar}
        gap={gap}
        testID="analytics-barchart"
      />

      <View
        className="flex-row flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-border"
        style={{ borderTopColor: colors.separator }}
        testID="analytics-highest-footnote"
      >
        {peakSen > 0 ? (
          <Badge
            variant="warning"
            icon="trending-up-outline"
            label={`Peak: ${formatSen(peakSen)} · ${peakPeriodTitle}`}
          />
        ) : (
          <View />
        )}
        <Text
          numberOfLines={1}
          className="text-xs leading-4 font-sans text-muted-foreground"
          style={{ color: colors.textTertiary }}
        >
          tap a bar to compare
        </Text>
      </View>
    </Card>
  );
}
