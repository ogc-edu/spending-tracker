import React, { useMemo } from 'react';
import {
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { formatSen } from '@/utils/money';
import { geistWeights, useTheme } from '@/theme';

export interface BarChartItem {
  label: string;
  valueSen: number;
  a11yLabel?: string;
}

export interface BarChartProps {
  bars: readonly BarChartItem[] | BarChartItem[];
  selectedIndex?: number;
  onSelectBar?: (index: number) => void;
  gap?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const CHART_HEIGHT = 168;
const GRID_Y_POSITIONS = [42, 84, 126] as const;

export function BarChart({
  bars,
  selectedIndex,
  onSelectBar,
  gap = 6,
  className,
  style,
  testID,
}: BarChartProps) {
  const { colors } = useTheme();

  const maxIndex = useMemo(() => {
    if (!bars.length) return -1;
    let highestIdx = 0;
    for (let i = 1; i < bars.length; i++) {
      if (bars[i].valueSen > bars[highestIdx].valueSen) {
        highestIdx = i;
      }
    }
    return highestIdx;
  }, [bars]);

  const activeIndex = selectedIndex !== undefined ? selectedIndex : maxIndex;

  const maxValue = useMemo(() => {
    if (!bars.length) return 1;
    const max = Math.max(...bars.map((b) => b.valueSen));
    return max > 0 ? max : 1;
  }, [bars]);

  // Pill-top bars: radius larger than half the bar width is clamped by RN.
  const topRadius = 999;

  return (
    <View className={cn('w-full', className)} style={style} testID={testID}>
      {/* Plot area with dashed gridlines + bars */}
      <View
        accessibilityRole="summary"
        accessibilityLabel="Spending chart"
        className="relative w-full border-b border-border-strong"
        style={{
          height: CHART_HEIGHT,
          borderBottomColor: colors.separatorStrong,
          borderBottomWidth: 1,
        }}
      >
        <View className="absolute inset-0" pointerEvents="none">
          {GRID_Y_POSITIONS.map((y) => (
            <View
              key={y}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: y,
                height: 1,
                borderTopWidth: 1,
                borderStyle: 'dashed',
                borderTopColor: colors.separator,
              }}
            />
          ))}
        </View>

        <View
          className="flex-1 h-full flex-row items-end"
          style={{ gap }}
        >
          {bars.map((bar, index) => {
            const isSelected = index === activeIndex;
            const isHighest = index === maxIndex && bar.valueSen > 0;
            const isZero = bar.valueSen <= 0;

            const barColor = isZero
              ? isSelected
                ? colors.chartActive
                : colors.separatorStrong
              : isSelected
                ? colors.chartActive
                : isHighest
                  ? colors.chartMax
                  : colors.chartIdle;

            const pct = isZero ? 0 : Math.max(4, (bar.valueSen / maxValue) * 100);
            const a11y = bar.a11yLabel ?? `${bar.label}, ${formatSen(bar.valueSen)}`;

            return (
              <Pressable
                key={`bar-${index}-${bar.label}`}
                onPress={() => onSelectBar?.(index)}
                accessibilityRole="button"
                accessibilityLabel={a11y}
                accessibilityState={{ selected: isSelected }}
                testID={testID ? `${testID}-bar-${index}` : undefined}
                className="flex-1 h-full min-w-0 justify-end items-center"
              >
                <View
                  style={{
                    width: '100%',
                    maxWidth: 28,
                    height: isZero ? 3 : `${pct}%`,
                    minHeight: isZero ? 3 : 6,
                    borderTopLeftRadius: topRadius,
                    borderTopRightRadius: topRadius,
                    borderBottomLeftRadius: 2,
                    borderBottomRightRadius: 2,
                    backgroundColor: barColor,
                  }}
                />
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Axis labels row */}
      <View className="flex-row mt-2" style={{ gap }}>
        {bars.map((bar, index) => {
          const isSelected = index === activeIndex;
          return (
            <Text
              key={`label-${index}-${bar.label}`}
              numberOfLines={1}
              className={cn(
                'flex-1 min-w-0 text-[10px] leading-3 text-center',
                isSelected
                  ? 'font-sans-semibold text-foreground'
                  : 'font-sans-medium text-muted-foreground'
              )}
              style={{
                color: isSelected ? colors.text : colors.textTertiary,
                fontFamily: isSelected ? geistWeights.semiBold : geistWeights.medium,
              }}
            >
              {bar.label}
            </Text>
          );
        })}
      </View>
    </View>
  );
}
