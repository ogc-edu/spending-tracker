import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { Category } from '@/db/schema';
import {
  AnalyticsService,
  type CategoryShare,
  type SeriesGranularity,
  type SpendingBreakdownResult,
  type SpendingSeriesItem,
} from '@/services/AnalyticsService';
import { CategoryService } from '@/services/CategoryService';
import { todayLocal } from '@/utils/dates';
import { formatSen } from '@/utils/money';
import { geistWeights, useTheme } from '@/theme';

import type { BarChartItem } from '@/components/ui/BarChart';
import { BreakdownRow } from '@/components/ui/BreakdownRow';
import { Card } from '@/components/ui/Card';
import { CategoryChip } from '@/components/ui/CategoryChip';
import { EmptyState } from '@/components/ui/EmptyState';
import { ScreenTitleBlock } from '@/components/ui/ScreenTitleBlock';
import { SegmentedControl, type SegmentOption } from '@/components/ui/SegmentedControl';
import { SpendingChartCard } from '@/components/ui/SpendingChartCard';
import { SkeletonCard, SkeletonRow } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/text';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const GRAIN_OPTIONS: readonly SegmentOption[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

export function formatPeriodTitle(
  periodStart: string,
  granularity: SeriesGranularity,
): string {
  if (granularity === 'month') {
    const [y, m] = periodStart.split('-').map(Number);
    const shortM = SHORT_MONTHS[(m ?? 1) - 1] ?? '';
    return `${shortM} ${y}`;
  }
  if (granularity === 'week') {
    const [, m, d] = periodStart.split('-').map(Number);
    const shortM = SHORT_MONTHS[(m ?? 1) - 1] ?? '';
    return `Week of ${d} ${shortM}`;
  }
  const [, m, d] = periodStart.split('-').map(Number);
  const shortM = SHORT_MONTHS[(m ?? 1) - 1] ?? '';
  return `${d} ${shortM}`;
}

/** One breakdown row — produced ready-to-render by AnalyticsService.spendingBreakdown. */
export type BreakdownItem = CategoryShare;

function useSafeInsets() {
  try {
    return useSafeAreaInsets();
  } catch {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }
}

export default function AnalyticsScreen() {
  const { authService } = useAuth();
  const insets = useSafeInsets();
  const { colors } = useTheme();

  const services = useMemo(() => {
    const repos = repositories();
    return {
      analytics: new AnalyticsService(repos.expenses, repos.categories, authService),
      categories: new CategoryService(repos.categories),
    };
  }, [authService]);

  const [granularity, setGranularity] = useState<SeriesGranularity>('month');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [seriesResult, setSeriesResult] = useState<SpendingBreakdownResult | null>(null);
  const [userSelectedBarIndex, setUserSelectedBarIndex] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const today = todayLocal();
      const catList = await services.categories.list();
      setCategories(catList);

      const result = await services.analytics.spendingBreakdown({
        granularity,
        endDate: today,
        categoryId: selectedCategoryId ?? undefined,
      });
      setSeriesResult(result);
      setError(null);
    } catch (loadError: unknown) {
      setError(errMsg(loadError));
    } finally {
      setLoading(false);
    }
  }, [services, granularity, selectedCategoryId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const handleGrainChange = (value: string) => {
    setGranularity(value as SeriesGranularity);
    setUserSelectedBarIndex(null);
  };

  const handleSelectCategory = (catId: number | null) => {
    setSelectedCategoryId(catId);
    setUserSelectedBarIndex(null);
  };

  const series = useMemo(() => seriesResult?.series ?? [], [seriesResult]);
  const highestIndex = seriesResult?.highestIndex ?? 0;
  const activeBarIndex =
    userSelectedBarIndex !== null && userSelectedBarIndex < series.length
      ? userSelectedBarIndex
      : highestIndex < series.length
        ? highestIndex
        : 0;

  const selectedItem: SpendingSeriesItem | undefined = series[activeBarIndex];
  const selectedPeriodTitle = selectedItem
    ? formatPeriodTitle(selectedItem.periodStart, granularity)
    : '';
  const selectedPeriodTotalSen = selectedItem?.totalSen ?? 0;

  const highestItem: SpendingSeriesItem | undefined = series[highestIndex];
  const highestPeriodTitle = highestItem
    ? formatPeriodTitle(highestItem.periodStart, granularity)
    : '';
  const highestTotalSen = highestItem?.totalSen ?? 0;

  const averagePerPeriod = seriesResult?.averagePerPeriod ?? 0;

  const selectedCategoryName = useMemo(() => {
    if (selectedCategoryId === null) return null;
    return categories.find((c) => c.id === selectedCategoryId)?.name ?? null;
  }, [categories, selectedCategoryId]);

  const categoryIconMap = useMemo(() => {
    const map = new Map<number, keyof typeof Ionicons.glyphMap>();
    for (const c of categories) {
      if (c.icon) {
        map.set(c.id, c.icon as keyof typeof Ionicons.glyphMap);
      }
    }
    return map;
  }, [categories]);

  const chartBars: BarChartItem[] = useMemo(() => {
    if (granularity === 'month') {
      return series.map((item) => ({
        label: item.label,
        valueSen: item.totalSen,
        a11yLabel: item.a11yLabel,
      }));
    }
    if (granularity === 'week') {
      return series.map((item, idx) => {
        const [, m, d] = item.periodStart.split('-').map(Number);
        const shortM = SHORT_MONTHS[(m ?? 1) - 1] ?? '';
        return {
          label: idx % 2 === 0 ? `${d} ${shortM}` : '',
          valueSen: item.totalSen,
          a11yLabel: item.a11yLabel,
        };
      });
    }
    return series.map((item, idx) => {
      const dayNum = String(Number(item.periodStart.split('-')[2]));
      return {
        label: idx % 5 === 0 ? dayNum : '',
        valueSen: item.totalSen,
        a11yLabel: item.a11yLabel,
      };
    });
  }, [series, granularity]);

  const breakdownItems: BreakdownItem[] = seriesResult?.breakdowns[activeBarIndex] ?? [];

  return (
    <View
      className="flex-1 bg-background"
      style={{ backgroundColor: colors.bg }}
      testID="analytics-screen"
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          gap: 16,
          paddingBottom: Math.max(insets.bottom, 16) + 84,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.accent}
          />
        }
      >
        <ScreenTitleBlock title="Analytics" testID="analytics-title" />

        {error ? (
          <View className="px-4" testID="analytics-error">
            <Card tone="danger" className="p-3.5">
              <Text
                className="text-[13px] leading-[18px] font-sans-medium text-destructive"
                style={{ color: colors.danger, fontFamily: geistWeights.medium }}
              >
                {error}
              </Text>
            </Card>
          </View>
        ) : null}

        {/* Horizontal Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="grow-0"
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          testID="analytics-category-chips"
        >
          <CategoryChip
            label="All"
            icon="apps-outline"
            selected={selectedCategoryId === null}
            onPress={() => handleSelectCategory(null)}
            testID="analytics-category-all"
          />
          {categories.map((cat) => (
            <CategoryChip
              key={cat.id}
              label={cat.name}
              categoryId={cat.id}
              icon={cat.icon}
              selected={selectedCategoryId === cat.id}
              onPress={() => handleSelectCategory(cat.id)}
              testID={`analytics-category-${cat.id}`}
            />
          ))}
        </ScrollView>

        {/* Period Switcher */}
        <View className="px-4">
          <SegmentedControl
            options={GRAIN_OPTIONS}
            value={granularity}
            onChange={handleGrainChange}
            testID="analytics-grain-segmented"
          />
        </View>

        {loading && !seriesResult ? (
          <View className="pt-2" testID="analytics-loading">
            <SkeletonCard />
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        ) : (
          <>
            {/* Hero Chart Card */}
            <View className="px-4">
              <SpendingChartCard
                periodTitle={`${selectedPeriodTitle}${selectedCategoryName ? ` · ${selectedCategoryName}` : ''}`}
                totalSen={selectedPeriodTotalSen}
                averageLabel={`Average per ${granularity}`}
                averageSen={averagePerPeriod}
                peakSen={highestTotalSen}
                peakPeriodTitle={highestPeriodTitle}
                bars={chartBars}
                selectedIndex={activeBarIndex}
                onSelectBar={(idx) => setUserSelectedBarIndex(idx)}
                gap={granularity === 'day' ? 2 : 6}
              />
            </View>

            {/* Category Breakdown Card */}
            <View className="px-4 gap-2.5" testID="analytics-breakdown-section">
              <Text
                numberOfLines={1}
                className="text-[15px] leading-5 font-sans-semibold text-foreground px-0.5"
                style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
                testID="analytics-breakdown-title"
              >
                Breakdown · {selectedPeriodTitle}
              </Text>

              {breakdownItems.length === 0 ? (
                <Card
                  className="bg-card border-border rounded-2xl p-2"
                  style={{ backgroundColor: colors.surface, borderColor: colors.separator }}
                >
                  <EmptyState
                    headline="No expenses for this period"
                    caption="Tap another bar on the chart to inspect a different period."
                    icon="bar-chart-outline"
                    testID="analytics-breakdown-empty"
                  />
                </Card>
              ) : (
                <Card
                  className="bg-card border-border rounded-2xl px-4 py-1"
                  style={{ backgroundColor: colors.surface, borderColor: colors.separator }}
                  testID="analytics-breakdown-list"
                >
                  {breakdownItems.map((item, index) => (
                    <BreakdownRow
                      key={item.id}
                      categoryId={item.id}
                      icon={categoryIconMap.get(item.id)}
                      name={item.name}
                      pct={item.pct}
                      amount={formatSen(item.amountSen)}
                      isLast={index === breakdownItems.length - 1}
                      testID={`analytics-breakdown-row-${item.id}`}
                    />
                  ))}
                </Card>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
