import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Account, Category } from '@/db/schema';
import type { PeriodPreset } from '@/utils/dates';
import { formatSen } from '@/utils/money';
import {
  accountCardColor,
  accountShades,
  geistWeights,
  tabularNumsVariant,
  useTheme,
} from '@/theme';
import { AccountSwatch } from '@/components/ui/AccountSwatch';
import { CategoryChip } from '@/components/ui/CategoryChip';
import { FilterPill } from '@/components/ui/FilterPill';
import { SearchField } from '@/components/ui/SearchField';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/text';
import { CalendarSheet } from '@/components/CalendarSheet';
import { cn } from '@/lib/utils';

const SEARCH_DEBOUNCE_MS = 300;

export interface FilterBarProps {
  search: string;
  onSearchChange(text: string): void;
  categories: Category[];
  categoryId: number | null;
  onSelectCategory(categoryId: number | null): void;
  period: PeriodPreset;
  customFrom: string;
  customTo: string;
  onSelectPeriod(period: PeriodPreset): void;
  onApplyCustom(from: string, to: string): void;
  accounts?: Account[];
  selectedAccountId?: number | null;
  onSelectAccount?(accountId: number | null): void;
  onClearAll?: () => void;
}

const PERIOD_LABELS: Record<PeriodPreset, string> = {
  thisMonth: 'This month',
  thisWeek: 'This week',
  today: 'Today',
  lastMonth: 'Last month',
  all: 'All time',
  custom: 'Custom range',
};

function formatAccountKind(type: string): string {
  switch (type) {
    case 'bank':
      return 'Bank';
    case 'cash':
      return 'Wallet';
    case 'credit_card':
      return 'Credit';
    case 'paylater':
      return 'Pay later';
    case 'ewallet':
      return 'eWallet';
    default:
      return type;
  }
}

export function FilterBar({
  search,
  onSearchChange,
  categories,
  categoryId,
  onSelectCategory,
  period,
  customFrom,
  customTo,
  onSelectPeriod,
  onApplyCustom,
  accounts = [],
  selectedAccountId,
  onSelectAccount,
  onClearAll,
}: FilterBarProps) {
  const { colors, scheme } = useTheme();
  const [searchInput, setSearchInput] = useState(search);
  const [prevSearch, setPrevSearch] = useState(search);
  const [periodSheetVisible, setPeriodSheetVisible] = useState(false);
  const [categorySheetVisible, setCategorySheetVisible] = useState(false);
  const [accountSheetVisible, setAccountSheetVisible] = useState(false);
  const [calendarVisible, setCalendarVisible] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (search !== prevSearch) {
    setPrevSearch(search);
    setSearchInput(search);
  }

  const handleSearchChange = (text: string) => {
    setSearchInput(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onSearchChange(text.trim());
    }, SEARCH_DEBOUNCE_MS);
  };

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  let periodPillLabel = PERIOD_LABELS[period] ?? 'Period';
  if (period === 'custom' && customFrom && customTo) {
    periodPillLabel = `${customFrom} – ${customTo}`;
  }

  const selectedCategory = categories.find((c) => c.id === categoryId);
  const categoryPillLabel = selectedCategory ? selectedCategory.name : 'Category';

  const shades = accountShades(accounts);
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);
  const accountPillLabel = selectedAccount ? selectedAccount.name : 'Account';

  const hasActiveFilters =
    search.trim() !== '' ||
    categoryId != null ||
    period !== 'all' ||
    selectedAccountId != null;

  return (
    <View className="gap-2.5" testID="expense-filter-bar">
      <View className="px-4">
        <SearchField
          value={searchInput}
          onChangeText={handleSearchChange}
          placeholder="Search notes"
          accessibilityLabel="Search expenses"
          testID="expense-search-input"
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        className="grow-0"
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 2, alignItems: 'center' }}
        testID="filter-pills-scroll"
      >
        <FilterPill
          label={periodPillLabel}
          icon="calendar-outline"
          selected={period !== 'all'}
          onPress={() => setPeriodSheetVisible(true)}
          testID="filter-pill-period"
        />
        <CategoryChip
          label={categoryPillLabel}
          categoryId={selectedCategory?.id}
          icon={selectedCategory?.icon ?? 'pricetag-outline'}
          selected={categoryId != null}
          onPress={() => setCategorySheetVisible(true)}
          testID="filter-pill-category"
        />
        <FilterPill
          label={accountPillLabel}
          icon="wallet-outline"
          dotColor={
            selectedAccount
              ? accountCardColor(selectedAccount.type, scheme, shades.get(selectedAccount.id))
              : undefined
          }
          selected={selectedAccountId != null}
          onPress={() => setAccountSheetVisible(true)}
          testID="filter-pill-account"
        />
        {hasActiveFilters && onClearAll ? (
          <FilterPill
            label="Clear"
            icon="close-circle-outline"
            selected={false}
            onPress={onClearAll}
            testID="filter-pill-clear"
          />
        ) : null}
      </ScrollView>

      {/* Period Picker Sheet */}
      <Sheet
        visible={periodSheetVisible}
        onClose={() => setPeriodSheetVisible(false)}
        title="Period"
        showClose
        closeLabel="Close period filter"
        cardTestID="period-filter-sheet"
      >
        <View className="py-2 gap-2">
          {(['thisMonth', 'thisWeek', 'today', 'lastMonth', 'all'] as const).map((p) => {
            const isSelected = period === p;
            return (
              <Pressable
                key={p}
                onPress={() => {
                  onSelectPeriod(p);
                  setPeriodSheetVisible(false);
                }}
                className={cn(
                  'min-h-[48px] px-3.5 py-2 rounded-xl border flex-row items-center justify-between',
                  isSelected ? 'bg-primary/15 border-primary' : 'bg-secondary border-border',
                )}
                style={{
                  backgroundColor: isSelected ? colors.selectedBg : colors.fill,
                  borderColor: isSelected ? colors.accent : colors.separator,
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
              >
                <Text
                  className={cn(
                    'text-sm leading-[18px] text-foreground',
                    isSelected ? 'font-sans-semibold' : 'font-sans-medium',
                  )}
                  style={{
                    color: colors.text,
                    fontFamily: isSelected ? geistWeights.semiBold : geistWeights.medium,
                  }}
                >
                  {PERIOD_LABELS[p]}
                </Text>
                {isSelected ? (
                  <Ionicons name="checkmark" size={18} color={colors.accent} />
                ) : null}
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => {
              setPeriodSheetVisible(false);
              setCalendarVisible(true);
            }}
            className={cn(
              'min-h-[48px] px-3.5 py-2 rounded-xl border flex-row items-center justify-between',
              period === 'custom' ? 'bg-primary/15 border-primary' : 'bg-secondary border-border',
            )}
            style={{
              backgroundColor: period === 'custom' ? colors.selectedBg : colors.fill,
              borderColor: period === 'custom' ? colors.accent : colors.separator,
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: period === 'custom' }}
          >
            <Text
              className={cn(
                'text-sm leading-[18px] text-foreground',
                period === 'custom' ? 'font-sans-semibold' : 'font-sans-medium',
              )}
              style={{
                color: colors.text,
                fontFamily: period === 'custom' ? geistWeights.semiBold : geistWeights.medium,
              }}
            >
              {period === 'custom' && customFrom && customTo
                ? `Custom: ${customFrom} – ${customTo}`
                : 'Custom range…'}
            </Text>
            {period === 'custom' ? (
              <Ionicons name="checkmark" size={18} color={colors.accent} />
            ) : null}
          </Pressable>
        </View>
      </Sheet>

      {/* Category Picker Sheet */}
      <Sheet
        visible={categorySheetVisible}
        onClose={() => setCategorySheetVisible(false)}
        title="Category"
        showClose
        closeLabel="Close category filter"
        cardTestID="category-filter-sheet"
      >
        <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
          <View className="py-2 gap-2">
            <Pressable
              onPress={() => {
                onSelectCategory(null);
                setCategorySheetVisible(false);
              }}
              className={cn(
                'min-h-[48px] px-3.5 py-2 rounded-xl border flex-row items-center justify-between',
                categoryId == null ? 'bg-primary/15 border-primary' : 'bg-secondary border-border',
              )}
              style={{
                backgroundColor: categoryId == null ? colors.selectedBg : colors.fill,
                borderColor: categoryId == null ? colors.accent : colors.separator,
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: categoryId == null }}
              testID="category-filter-all"
            >
              <View className="flex-row items-center gap-2.5 flex-1">
                <Ionicons name="grid-outline" size={20} color={colors.accent} />
                <Text
                  className={cn(
                    'text-sm leading-[18px] text-foreground',
                    categoryId == null ? 'font-sans-semibold' : 'font-sans-medium',
                  )}
                  style={{
                    color: colors.text,
                    fontFamily: categoryId == null ? geistWeights.semiBold : geistWeights.medium,
                  }}
                >
                  All categories
                </Text>
              </View>
              {categoryId == null ? (
                <Ionicons name="checkmark" size={18} color={colors.accent} />
              ) : null}
            </Pressable>

            <View className="flex-row flex-wrap gap-2 pt-1">
              {categories.map((cat) => (
                <CategoryChip
                  key={cat.id}
                  label={cat.name}
                  categoryId={cat.id}
                  icon={cat.icon}
                  selected={categoryId === cat.id}
                  onPress={() => {
                    onSelectCategory(categoryId === cat.id ? null : cat.id);
                    setCategorySheetVisible(false);
                  }}
                  testID={`category-filter-${cat.id}`}
                />
              ))}
            </View>
          </View>
        </ScrollView>
      </Sheet>

      {/* Account Picker Sheet */}
      <Sheet
        visible={accountSheetVisible}
        onClose={() => setAccountSheetVisible(false)}
        title="Account"
        showClose
        closeLabel="Close account filter"
        cardTestID="account-filter-sheet"
      >
        <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
          <View className="py-2 gap-2">
            <Pressable
              onPress={() => {
                onSelectAccount?.(null);
                setAccountSheetVisible(false);
              }}
              className={cn(
                'min-h-[48px] px-3.5 py-2 rounded-xl border flex-row items-center justify-between',
                selectedAccountId == null ? 'bg-primary/15 border-primary' : 'bg-secondary border-border',
              )}
              style={{
                backgroundColor: selectedAccountId == null ? colors.selectedBg : colors.fill,
                borderColor: selectedAccountId == null ? colors.accent : colors.separator,
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedAccountId == null }}
            >
              <View className="flex-row items-center gap-2.5 flex-1">
                <Ionicons name="wallet-outline" size={20} color={colors.accent} />
                <Text
                  className={cn(
                    'text-sm leading-[18px] text-foreground',
                    selectedAccountId == null ? 'font-sans-semibold' : 'font-sans-medium',
                  )}
                  style={{
                    color: colors.text,
                    fontFamily: selectedAccountId == null ? geistWeights.semiBold : geistWeights.medium,
                  }}
                >
                  All accounts
                </Text>
              </View>
              {selectedAccountId == null ? (
                <Ionicons name="checkmark" size={18} color={colors.accent} />
              ) : null}
            </Pressable>

            {accounts.map((acc) => {
              const isSelected = selectedAccountId === acc.id;
              return (
                <Pressable
                  key={acc.id}
                  onPress={() => {
                    onSelectAccount?.(isSelected ? null : acc.id);
                    setAccountSheetVisible(false);
                  }}
                  className={cn(
                    'min-h-[48px] px-3.5 py-2 rounded-xl border flex-row items-center justify-between',
                    isSelected ? 'bg-primary/15 border-primary' : 'bg-secondary border-border',
                  )}
                  style={{
                    backgroundColor: isSelected ? colors.selectedBg : colors.fill,
                    borderColor: isSelected ? colors.accent : colors.separator,
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  testID={`account-filter-item-${acc.id}`}
                >
                  <View className="flex-row items-center gap-2.5 flex-1">
                    <AccountSwatch accountType={acc.type as never} shade={shades.get(acc.id)} />
                    <View className="flex-1 min-w-0">
                      <Text
                        numberOfLines={1}
                        className={cn(
                          'text-sm leading-[18px] text-foreground',
                          isSelected ? 'font-sans-semibold' : 'font-sans-medium',
                        )}
                        style={{
                          color: colors.text,
                          fontFamily: isSelected ? geistWeights.semiBold : geistWeights.medium,
                        }}
                      >
                        {acc.name}
                      </Text>
                      <Text
                        className="text-[11px] leading-[14px] text-muted-foreground tabular-nums"
                        style={{ color: colors.textSecondary, fontVariant: tabularNumsVariant }}
                      >
                        {formatAccountKind(acc.type)} · {formatSen(acc.balanceSen)}
                      </Text>
                    </View>
                  </View>
                  {isSelected ? (
                    <Ionicons name="checkmark" size={18} color={colors.accent} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </Sheet>

      {/* CalendarSheet for custom range picker */}
      <CalendarSheet
        visible={calendarVisible}
        title="Custom date range"
        value={customFrom || undefined}
        onSelect={(iso) => {
          onApplyCustom(iso, iso);
          setCalendarVisible(false);
        }}
        onCancel={() => setCalendarVisible(false)}
      />
    </View>
  );
}
