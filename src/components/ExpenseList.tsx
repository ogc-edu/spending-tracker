import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  View,
} from 'react-native';
import type { Ionicons } from '@expo/vector-icons';
import type { Account, Category, Expense, ExpenseInstallment } from '@/db/schema';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DayHeader } from '@/components/ui/DayHeader';
import { ExpenseRow } from '@/components/ui/ExpenseRow';
import { formatSen } from '@/utils/money';
import { todayLocal } from '@/utils/dates';
import { useTheme } from '@/theme';

export interface ExpenseListProps {
  expenses: Expense[];
  categories: Category[];
  accounts: Account[];
  installments?: Record<number, ExpenseInstallment>;
  /** True while more batches exist (loaded rows < filtered count). */
  hasMore: boolean;
  loadingMore?: boolean;
  onEndReached(): void;
  onRefresh?(): void;
  refreshing?: boolean;
  onPressRow(expense: Expense): void;
  onEditRow?(expense: Expense): void;
  onDeleteRow?(expense: Expense): void;
}

/** One dated section over the date-desc list. */
export interface ExpenseSection {
  title: string;
  date: string;
  totalSen: number;
  data: Expense[];
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** Format date string YYYY-MM-DD into "TODAY · FRI 10 OCT" or "THU 9 OCT". */
export function formatDayHeaderTitle(dateStr: string, today: string = todayLocal()): string {
  const parts = dateStr.split('-').map(Number);
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];
  if (y == null || m == null || d == null || isNaN(y) || isNaN(m) || isNaN(d)) {
    return dateStr;
  }
  const dateObj = new Date(y, m - 1, d);
  const weekday = WEEKDAYS[dateObj.getDay()] ?? '';
  const monthStr = (SHORT_MONTHS[m - 1] ?? '').toUpperCase();
  const dayStr = `${weekday} ${d} ${monthStr}`.trim();
  if (dateStr === today) {
    return `TODAY · ${dayStr}`;
  }
  return dayStr;
}

function formatExpenseTime(createdAt: unknown): string | null {
  if (typeof createdAt !== 'number' && typeof createdAt !== 'string') return null;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function groupByDate(expenses: Expense[], today: string = todayLocal()): ExpenseSection[] {
  const sections: ExpenseSection[] = [];
  for (const expense of expenses) {
    const title = formatDayHeaderTitle(expense.date, today);
    const last = sections[sections.length - 1];
    if (last && last.date === expense.date) {
      last.data.push(expense);
      last.totalSen += expense.amountSen;
    } else {
      sections.push({
        title,
        date: expense.date,
        totalSen: expense.amountSen,
        data: [expense],
      });
    }
  }
  return sections;
}

export function ExpenseList({
  expenses,
  categories,
  accounts,
  installments = {},
  hasMore,
  loadingMore = false,
  onEndReached,
  onRefresh,
  refreshing = false,
  onPressRow,
}: ExpenseListProps) {
  const { colors } = useTheme();

  const sections = useMemo(() => groupByDate(expenses), [expenses]);

  return (
    <View className="flex-1" testID="expenses-list">
      <FlatList
        data={sections}
        keyExtractor={(section) => section.date}
        renderItem={({ item: section }) => (
          <View className="mb-2">
            <DayHeader
              title={section.title}
              total={formatSen(section.totalSen)}
            />
            <Card className="p-0 overflow-hidden">
              {section.data.map((item, index) => {
                const isLast = index === section.data.length - 1;
                const category = categories.find((c) => c.id === item.categoryId);
                const account = accounts.find((a) => a.id === item.accountId);
                const inst = installments[item.id];
                const timeStr = formatExpenseTime(item.createdAt);
                const meta = [
                  timeStr,
                  category?.name ?? 'Expense',
                  account?.name ?? 'Account',
                  inst ? `${inst.months} mo` : null,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <ExpenseRow
                    key={item.id}
                    categoryIndex={category?.id}
                    categoryName={category?.name}
                    categoryIcon={(category?.icon as keyof typeof Ionicons.glyphMap) || undefined}
                    note={item.description}
                    meta={meta}
                    amount={formatSen(item.amountSen)}
                    linked={item.commitmentPaymentId != null}
                    isLast={isLast}
                    onPress={() => onPressRow(item)}
                    testID={`expense-row-${item.id}`}
                  />
                );
              })}
            </Card>
          </View>
        )}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.4}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
            />
          ) : undefined
        }
        ListFooterComponent={
          hasMore ? (
            <View className="py-4 items-center" testID="expense-list-footer">
              {loadingMore ? (
                <ActivityIndicator color={colors.accent} />
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  label="Load more"
                  onPress={onEndReached}
                  testID="expense-list-load-more"
                />
              )}
            </View>
          ) : null
        }
        contentContainerStyle={{ paddingBottom: 96 }}
        showsVerticalScrollIndicator={false}
        testID="expense-list"
      />
    </View>
  );
}
