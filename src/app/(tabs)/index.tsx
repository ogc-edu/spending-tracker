import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { Account, Category, Expense } from '@/db/schema';
import { CashFlowService, type CashFlowSnapshot } from '@/services/CashFlowService';
import { CategoryService } from '@/services/CategoryService';
import { ExpenseService } from '@/services/ExpenseService';
import { AccountService } from '@/services/AccountService';
import { CreditBillService } from '@/services/CreditBillService';
import { AiConfigService, aiServiceOptions } from '@/services/AiConfigService';
import { toAskSnapshot } from '@/services/toAskSnapshot';
import { createAIService } from '@/ai/AIService';
import { AIUnavailableError, toAIError } from '@/ai/errors';
import type { AIResult, AskSnapshot } from '@/ai/types';
import type { CreditBill } from '@/engine/creditBills';
import { daysInMonth, toLocalDateString } from '@/utils/dates';
import { formatSen } from '@/utils/money';
import { accountShades, geistWeights, useTheme } from '@/theme';

import type { BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DueRow } from '@/components/ui/DueRow';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { InlineError } from '@/components/ui/InlineError';
import { MetricBentoCard } from '@/components/ui/MetricBentoCard';
import { ScreenTitleBlock } from '@/components/ui/ScreenTitleBlock';
import { SkeletonHome } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/text';
import { WalletStack, type WalletCardData } from '@/components/ui/WalletStack';
import type { WalletCardLine } from '@/components/ui/WalletCard';
import type { AccountCardType } from '@/components/ui/AccountSwatch';
import { AskAiSheet } from '@/components/dashboard/AskAiSheet';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_SHORT = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function dayNumber(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86_400_000);
}

function dueBadgeFor(
  dueDate: string,
  todayStr: string,
): { label: string; variant: BadgeVariant } {
  const diff = dayNumber(dueDate) - dayNumber(todayStr);
  if (diff < 0) return { label: 'Overdue', variant: 'destructive' };
  if (diff === 0) return { label: 'Today', variant: 'warning' };
  if (diff <= 3) return { label: `In ${diff}d`, variant: 'warning' };
  return { label: `In ${diff}d`, variant: 'secondary' };
}

const NOOP_RETRY = (): void => {};

function useSafeInsets() {
  try {
    return useSafeAreaInsets();
  } catch {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }
}

export default function HomeScreen() {
  const { authService } = useAuth();
  const router = useRouter();
  const insets = useSafeInsets();
  const { colors, scheme } = useTheme();

  const services = useMemo(() => {
    const repos = repositories();
    return {
      cashflow: new CashFlowService(
        repos.accounts,
        repos.expenses,
        repos.commitments,
        authService,
        repos.creditBills,
      ),
      categories: new CategoryService(repos.categories),
      expenses: new ExpenseService(repos.expenses, repos.categories, authService),
      accounts: new AccountService(repos.accounts, authService),
      creditBills: repos.creditBills
        ? new CreditBillService(
            repos.accounts,
            repos.expenses,
            repos.creditBills,
            authService,
          )
        : null,
      aiConfig: new AiConfigService(repos.settings, authService),
    };
  }, [authService]);

  const aiService = useMemo(
    () => createAIService('fake', {}, aiServiceOptions(services.aiConfig)),
    [services.aiConfig],
  );

  const [snapshot, setSnapshot] = useState<CashFlowSnapshot | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountExpenses, setAccountExpenses] = useState<Map<number, Expense[]>>(new Map());
  const [accountBills, setAccountBills] = useState<Map<number, CreditBill[]>>(new Map());
  const [monthlyExpenseCount, setMonthlyExpenseCount] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [aiSheetVisible, setAiSheetVisible] = useState(false);
  const [aiPending, setAiPending] = useState(false);
  const [aiError, setAiError] = useState<AIUnavailableError | null>(null);
  const [aiResult, setAiResult] = useState<AIResult | null>(null);
  const [aiQuestion, setAiQuestion] = useState<string | null>(null);
  const [aiPayload, setAiPayload] = useState<AskSnapshot | null>(null);
  const aiBusyRef = useRef(false);

  const load = useCallback(async () => {
    try {
      const now = new Date();
      const todayStr = toLocalDateString(now);

      const [snap, cats, accs, monthExpenses] = await Promise.all([
        services.cashflow.snapshot(now),
        services.categories.list(),
        services.accounts.list(),
        services.expenses.listForMonth(now.getFullYear(), now.getMonth() + 1),
      ]);

      setSnapshot(snap);
      setCategories(cats);
      setAccounts(accs);
      setMonthlyExpenseCount(monthExpenses.length);

      // Load recent expenses for liquid accounts and bills for credit accounts
      const expensesMap = new Map<number, Expense[]>();
      const billsMap = new Map<number, CreditBill[]>();

      await Promise.all(
        accs.map(async (acc) => {
          if (acc.type === 'credit_card' || acc.type === 'paylater') {
            if (services.creditBills) {
              try {
                const bills = await services.creditBills.listBillsForAccount(acc.id, todayStr);
                billsMap.set(acc.id, bills);
              } catch {
                billsMap.set(acc.id, []);
              }
            }
          } else {
            try {
              const recent = await services.expenses.listFiltered({
                accountId: acc.id,
                limit: 3,
              });
              expensesMap.set(acc.id, recent);
            } catch {
              expensesMap.set(acc.id, []);
            }
          }
        }),
      );

      setAccountExpenses(expensesMap);
      setAccountBills(billsMap);
      setError(null);
    } catch (loadError: unknown) {
      setError(errMsg(loadError));
    } finally {
      setLoading(false);
    }
  }, [services]);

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

  const runAsk = useCallback(
    async (question: string, payload: AskSnapshot) => {
      if (aiBusyRef.current) return;
      aiBusyRef.current = true;
      setAiPending(true);
      setAiError(null);
      setAiResult(null);
      setAiQuestion(question);
      setAiPayload(payload);
      try {
        const result = await aiService.analyze('ask', payload, { question });
        setAiResult(result);
      } catch (err: unknown) {
        setAiError(toAIError(err));
      } finally {
        aiBusyRef.current = false;
        setAiPending(false);
      }
    },
    [aiService],
  );

  const onAsk = useCallback(
    (question: string) => {
      if (!snapshot) return;
      void runAsk(question, toAskSnapshot(snapshot, categories));
    },
    [snapshot, categories, runAsk],
  );

  const onAskRetry = useCallback(() => {
    if (aiQuestion && aiPayload) void runAsk(aiQuestion, aiPayload);
  }, [aiQuestion, aiPayload, runAsk]);

  const aiState = useMemo(
    () => ({
      pending: aiPending,
      error: aiError,
      result: aiResult,
      onRetry: aiError ? onAskRetry : NOOP_RETRY,
    }),
    [aiPending, aiError, aiResult, onAskRetry],
  );

  const now = new Date();
  const todayStr = toLocalDateString(now);
  const dateCaption = `${DAY_NAMES[now.getDay()]}, ${now.getDate()} ${MONTH_NAMES[now.getMonth()]}`.toUpperCase();
  const monthTitle = MONTH_NAMES[now.getMonth()] ?? 'Home';

  const categoryMap = useMemo(() => {
    const map = new Map<number, Category>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  // Account card builder
  const walletCards: WalletCardData[] = useMemo(() => {
    const shades = accountShades(accounts);
    return accounts.map((acc) => {
      const isCredit = acc.type === 'credit_card' || acc.type === 'paylater';

      let kindLabel = 'Account';
      if (acc.type === 'bank') kindLabel = 'Bank';
      else if (acc.type === 'cash') kindLabel = 'Wallet';
      else if (acc.type === 'ewallet') kindLabel = 'E-wallet';
      else if (acc.type === 'credit_card') {
        if (acc.statementDay && acc.dueDay) {
          kindLabel = `Statement ${ordinal(acc.statementDay)} · due ${ordinal(acc.dueDay)}`;
        } else {
          kindLabel = 'Credit card';
        }
      } else if (acc.type === 'paylater') {
        if (acc.statementDay) {
          kindLabel = `Pay later · closes ${ordinal(acc.statementDay)}`;
        } else {
          kindLabel = 'Pay later';
        }
      }

      const lines: WalletCardLine[] = [];

      if (!isCredit) {
        const exps = accountExpenses.get(acc.id) ?? [];
        for (const exp of exps) {
          const [, em, ed] = exp.date.split('-').map(Number);
          const shortMonth = MONTH_NAMES[(em ?? 1) - 1]?.slice(0, 3) ?? 'M';
          const cat = exp.categoryId ? categoryMap.get(exp.categoryId)?.name : null;
          const noteText = exp.description ? exp.description : cat ?? 'Expense';
          lines.push({
            label: `${ed} ${shortMonth} · ${noteText}`,
            value: `−${formatSen(exp.amountSen)}`,
          });
        }
      } else {
        const bills = accountBills.get(acc.id) ?? [];
        if (acc.statementDay == null || acc.dueDay == null) {
          lines.push({
            label: 'Set billing cycle',
            value: `Statement ${acc.statementDay ?? '—'} · Due ${acc.dueDay ?? '—'}`,
          });
        } else {
          const closedUnpaid = bills.filter(
            (b) => b.status === 'unpaid' && b.outstandingSen > 0,
          );
          const openBill = bills.find((b) => b.status === 'open');

          if (closedUnpaid.length > 0) {
            const b = closedUnpaid[0]!;
            const [, cm, cd] = b.closeDate.split('-').map(Number);
            const [, dm, dd] = b.dueDate.split('-').map(Number);
            const closeM = MONTH_NAMES[(cm ?? 1) - 1]?.slice(0, 3) ?? 'M';
            const dueM = MONTH_NAMES[(dm ?? 1) - 1]?.slice(0, 3) ?? 'M';
            lines.push({
              label: `${b.label} · closed ${cd} ${closeM}`,
              value: formatSen(b.outstandingSen),
            });
            lines.push({
              label: 'Due',
              value: `${dd} ${dueM}`,
            });
          }
          if (openBill) {
            lines.push({
              label: `${openBill.label} · open`,
              value: formatSen(openBill.amountSen),
            });
          }
        }
      }

      return {
        id: String(acc.id),
        name: acc.name,
        kind: kindLabel,
        amount: formatSen(acc.balanceSen),
        amountLabel: isCredit ? 'Owed' : 'Balance',
        accountType: acc.type as AccountCardType,
        shade: shades.get(acc.id),
        lines,
      };
    });
  }, [accounts, accountExpenses, accountBills, categoryMap]);

  if (!snapshot && loading) {
    return (
      <View
        className="flex-1 bg-background"
        style={{
          backgroundColor: colors.bg,
          paddingTop: Math.max(insets.top, 20) + 16,
        }}
        testID="dashboard-loading"
      >
        <SkeletonHome />
      </View>
    );
  }

  const endDay = snapshot
    ? daysInMonth(snapshot.month.year, snapshot.month.month)
    : 31;
  const shortMonth = snapshot
    ? MONTH_NAMES[snapshot.month.month - 1]?.slice(0, 3)
    : 'Month';
  const dueByLabel = `Due by ${endDay} ${shortMonth}`;

  const topUpcoming = (snapshot?.upcomingItems ?? []).slice(0, 5);

  return (
    <View
      className="flex-1 bg-background"
      style={{ backgroundColor: colors.bg }}
      testID="dashboard-screen"
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          paddingBottom: Math.max(insets.bottom, 16) + 72,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.accent}
          />
        }
      >
        {/* Title Block */}
        <ScreenTitleBlock
          caption={dateCaption}
          title={monthTitle}
          right={
            <>
              <IconButton
                glyph="ai"
                tone="accent"
                filled
                onPress={() => setAiSheetVisible(true)}
                accessibilityLabel="Ask AI"
                testID="home-ai-button"
                style={{
                  borderColor:
                    scheme === 'dark'
                      ? 'rgba(52, 211, 153, 0.35)'
                      : 'rgba(4, 120, 87, 0.28)',
                }}
              />
              <IconButton
                glyph="settings"
                onPress={() => router.push('/settings' as never)}
                accessibilityLabel="Settings"
                testID="dashboard-settings"
              />
            </>
          }
          testID="home-title-block"
        />

        <View className="px-4 pt-4 gap-5">
          {error ? (
            <InlineError message={error} className="mx-0 mb-0" testID="dashboard-error" />
          ) : null}

          {snapshot && snapshot.accountCount === 0 ? (
            <Card className="p-2">
              <EmptyState
                headline="No accounts yet"
                caption={'Add a bank, cash or card account to start tracking.\nYour spending and bills will appear here.'}
                buttonLabel="Add your first account"
                onButtonPress={() => router.navigate('/settings' as never)}
                icon="wallet-outline"
                actionTestID="dashboard-empty-accounts-action"
                testID="dashboard-empty-accounts"
              />
            </Card>
          ) : (
            <>
              {/* Hero Bento Summary Row */}
              {snapshot ? (
                <View className="flex-row gap-3" testID="home-summary-strip">
                  <MetricBentoCard
                    className="flex-[1.1]"
                    icon="receipt-outline"
                    label="Spent this month"
                    amountSen={snapshot.spentSen}
                    meta={`${monthlyExpenseCount} ${
                      monthlyExpenseCount === 1 ? 'expense' : 'expenses'
                    }`}
                  />
                  <MetricBentoCard
                    className="flex-[0.9]"
                    icon="calendar-outline"
                    label={dueByLabel}
                    amountSen={snapshot.upcomingSen}
                    tone={snapshot.upcomingSen > 0 ? 'warning' : 'default'}
                    meta={`${snapshot.upcomingItems.length} to pay`}
                    onPress={() => router.navigate('/commitments' as never)}
                    accessibilityLabel={`${dueByLabel}, ${formatSen(
                      snapshot.upcomingSen,
                    )}, ${snapshot.upcomingItems.length} to pay`}
                    testID="home-due-bento"
                  />
                </View>
              ) : null}

              {/* Accounts Wallet Stack */}
              <WalletStack
                cards={walletCards}
                availableAmount={
                  snapshot ? formatSen(snapshot.availableSen) : undefined
                }
                headerTitle="Accounts"
                testID="home-wallet-stack"
              />

              {/* Quick Action Row */}
              <View className="flex-row items-center gap-3">
                <Button
                  label="Payslip received"
                  variant="secondary"
                  icon="cash-outline"
                  flex
                  onPress={() => router.push('/paycheck?receive=1' as never)}
                  testID="home-payslip-received"
                />
                <Button
                  label="Manage wallets"
                  variant="outline"
                  icon="wallet-outline"
                  flex
                  onPress={() => router.push('/settings' as never)}
                  testID="home-manage-wallets"
                />
                <IconButton
                  glyph="plus"
                  onPress={() => router.push('/expenses/new' as never)}
                  accessibilityLabel="Add expense"
                  testID="home-add-expense"
                />
              </View>

              {/* Upcoming Due Section */}
              <Card className="p-4 gap-2">
                <View className="flex-row items-center justify-between">
                  <Text
                    className="text-[15px] leading-5 font-sans-semibold text-foreground"
                    style={{
                      color: colors.text,
                      fontFamily: geistWeights.semiBold,
                    }}
                  >
                    {dueByLabel}
                  </Text>
                  <Button
                    variant="link"
                    size="sm"
                    label="See all"
                    onPress={() => router.navigate('/commitments' as never)}
                    testID="home-due-see-all"
                  />
                </View>

                {topUpcoming.length === 0 ? (
                  <Text
                    className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground py-3"
                    style={{
                      color: colors.textTertiary,
                      fontFamily: geistWeights.medium,
                    }}
                  >
                    No upcoming commitments or credit bills due this month.
                  </Text>
                ) : (
                  <View className="flex-col">
                    {topUpcoming.map((item, index) => {
                      const [, im, id] = item.dueDate.split('-').map(Number);
                      const itemMonth = MONTH_SHORT[(im ?? 1) - 1] ?? 'OCT';
                      const isLast = index === topUpcoming.length - 1;

                      let metaText =
                        item.frequency === 'monthly' ? 'Monthly' : 'One-time';
                      if (item.kind === 'credit_bill') {
                        metaText = 'Credit bill';
                      }

                      return (
                        <DueRow
                          key={`${item.commitmentId}-${item.dueDate}-${index}`}
                          day={id ?? 1}
                          month={itemMonth}
                          name={item.name}
                          meta={metaText}
                          amount={formatSen(item.amountSen)}
                          badge={dueBadgeFor(item.dueDate, todayStr)}
                          isLast={isLast}
                          onPress={() => {
                            if (item.kind === 'credit_bill') {
                              router.navigate('/commitments' as never);
                            } else {
                              router.push(
                                `/commitments/${item.commitmentId}` as never,
                              );
                            }
                          }}
                          testID={`upcoming-row-${item.commitmentId}`}
                        />
                      );
                    })}
                  </View>
                )}
              </Card>
            </>
          )}
        </View>
      </ScrollView>

      {/* Ask AI Sheet */}
      <AskAiSheet
        visible={aiSheetVisible}
        onClose={() => setAiSheetVisible(false)}
        ai={aiState}
        label={aiQuestion ? `You asked: ${aiQuestion}` : null}
        onSubmit={onAsk}
        disabled={snapshot === null}
      />
    </View>
  );
}
