/**
 * Due tab (Phase 5 — Commitments & Credit Bills Redesign)
 *
 * 1. ScreenTitleBlock: largeTitle "Due", right IconButton plus -> navigates to /commitments/new.
 * 2. Summary bento (MetricBentoCard x2): "Due by [last day of month]" (amber when > 0) | "[Next month] so far".
 * 3. Section "Credit & PayLater bills": CommitmentPassCard (account) digital passes with Pay Button -> PaySheet.
 * 4. Section "Active commitments": CommitmentPassCard (commitment) cards ordered by next due date, with
 *    category icon badge, countdown Badge (Overdue / Due in 4d / Paid), tabular Money, amortization bar
 *    for fixed loans, and an inline Pay (-> PaymentFlowSheet) on subscriptions.
 * 5. Collapsible Archived section with Restore action.
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { Account, Commitment, CommitmentPayment } from '@/db/schema';
import { CommitmentService } from '@/services/CommitmentService';
import { AccountService } from '@/services/AccountService';
import { CreditBillService } from '@/services/CreditBillService';
import { CashFlowService } from '@/services/CashFlowService';
import {
  commitmentSchedule,
  compareByNextDue,
  type CommitmentLike,
  type ScheduledPayment,
} from '@/engine/commitments';
import type { CreditBill } from '@/engine/creditBills';
import {
  addMonthsClamped,
  daysInMonth,
  monthEndDate,
  todayLocal,
} from '@/utils/dates';
import { formatSen } from '@/utils/money';
import { accountShades, geistWeights, useTheme } from '@/theme';
import { cn } from '@/lib/utils';

import { COMMITMENT_TYPE_ICONS, COMMITMENT_TYPE_LABELS } from '@/components/commitmentMeta';
import type { BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ScreenTitleBlock } from '@/components/ui/ScreenTitleBlock';
import { IconButton } from '@/components/ui/IconButton';
import { InlineError } from '@/components/ui/InlineError';
import { SkeletonCard, SkeletonRow } from '@/components/ui/Skeleton';
import { MetricBentoCard } from '@/components/ui/MetricBentoCard';
import {
  CommitmentPassCard,
  type CreditBillItem,
} from '@/components/ui/CommitmentPassCard';
import type { AccountCardType } from '@/components/ui/AccountSwatch';
import { EmptyState } from '@/components/ui/EmptyState';
import { Text } from '@/components/ui/text';
import { PaySheet, type PaySheetBill } from '@/components/PaySheet';
import { PaymentFlowSheet } from '@/components/PaymentFlowSheet';
import { useToast } from '@/components/ToastProvider';
import { useUiStore } from '@/store/uiStore';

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

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function formatCycleText(statementDay: number | null, dueDay: number | null): string {
  if (statementDay == null || dueDay == null) {
    return 'Set billing cycle';
  }
  const startDay = statementDay === 31 ? 1 : statementDay + 1;
  const dueText = dueDay >= 28 ? 'due end of month' : `due ${ordinal(dueDay)}`;
  return `Cycle ${ordinal(startDay)}–${ordinal(statementDay)} · ${dueText}`;
}

function formatDayMonth(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length < 3) return dateStr;
  const day = parseInt(parts[2], 10);
  const mIndex = parseInt(parts[1], 10) - 1;
  const mName = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ][mIndex] ?? '';
  return `${day} ${mName}`;
}

function dayNumber(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86_400_000);
}

function commitmentCountdownBadge(
  dueDate: string | null,
  todayStr: string,
): { label: string; variant: BadgeVariant } {
  if (!dueDate) return { label: 'Paid', variant: 'success' };
  const diff = dayNumber(dueDate) - dayNumber(todayStr);
  if (diff < 0) return { label: 'Overdue', variant: 'destructive' };
  if (diff === 0) return { label: 'Due today', variant: 'warning' };
  if (diff <= 5) return { label: `Due in ${diff}d`, variant: 'warning' };
  return { label: `Due in ${diff}d`, variant: 'secondary' };
}

function billCountdownBadge(
  bill: CreditBill,
  todayStr: string,
): { label: string; variant: BadgeVariant } | undefined {
  if (bill.status === 'paid') return undefined;
  if (bill.status === 'open') {
    return { label: 'Open', variant: 'outline' };
  }
  const diff = dayNumber(bill.dueDate) - dayNumber(todayStr);
  if (diff < 0) return { label: 'Overdue', variant: 'destructive' };
  if (diff === 0) return { label: 'Due today', variant: 'warning' };
  if (diff <= 5) return { label: `Due in ${diff}d`, variant: 'warning' };
  return { label: `Due in ${diff}d`, variant: 'secondary' };
}

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function scheduleFor(commitment: Commitment): ScheduledPayment[] {
  const to = commitment.totalSen === null ? addMonthsClamped(todayLocal(), 12) : undefined;
  return commitmentSchedule(commitment as CommitmentLike, undefined, to);
}

type ObligationKind = 'loan' | 'subscription' | 'obligation';

function getObligationKind(commitment: Commitment): ObligationKind {
  if (commitment.frequency === 'one_time') return 'obligation';
  if (commitment.totalSen !== null) return 'loan';
  return 'subscription';
}

interface CreditAccountData {
  account: Account;
  bills: CreditBill[];
}

export default function CommitmentsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { authService } = useAuth();
  const toast = useToast();
  const { colors } = useTheme();

  const repos = useMemo(() => repositories(), []);
  const commitmentService = useMemo(() => {
    return new CommitmentService(repos.commitments, authService);
  }, [repos.commitments, authService]);

  const creditBillService = useMemo(() => {
    if (!repos.accounts || !repos.expenses || !repos.creditBills) return null;
    return new CreditBillService(
      repos.accounts,
      repos.expenses,
      repos.creditBills,
      authService,
    );
  }, [repos.accounts, repos.expenses, repos.creditBills, authService]);

  const accountService = useMemo(() => {
    if (!repos.accounts) return null;
    return new AccountService(repos.accounts, authService);
  }, [repos.accounts, authService]);

  const cashFlowService = useMemo(() => {
    if (!repos.accounts || !repos.expenses || !repos.commitments) return null;
    return new CashFlowService(
      repos.accounts,
      repos.expenses,
      repos.commitments,
      authService,
      creditBillService ?? undefined,
    );
  }, [repos.accounts, repos.expenses, repos.commitments, authService, creditBillService]);

  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [archived, setArchived] = useState<Commitment[]>([]);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [payments, setPayments] = useState<CommitmentPayment[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [creditAccountsData, setCreditAccountsData] = useState<CreditAccountData[]>([]);

  const [upcomingSen, setUpcomingSen] = useState<number>(0);
  const [nextMonthSen, setNextMonthSen] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Inline subscription pay (PaymentFlowSheet)
  const [payingCommitment, setPayingCommitment] = useState<{
    commitment: Commitment;
    slot: ScheduledPayment;
  } | null>(null);
  const lastUsedAccountId = useUiStore((st) => st.lastUsedAccountId);

  // Active PaySheet state
  const [activePaySheet, setActivePaySheet] = useState<{
    account: Account;
    bill: PaySheetBill;
  } | null>(null);

  const load = useCallback(async () => {
    const today = todayLocal();
    const [nowY, nowM] = today.split('-').map(Number);
    const now = new Date(nowY, nowM - 1, Number(today.split('-')[2]));

    try {
      const [rows, arch, paid, accs] = await Promise.all([
        commitmentService.list(),
        commitmentService.listArchived(),
        commitmentService.allPaidPayments(),
        accountService ? accountService.list() : Promise.resolve([]),
      ]);
      setCommitments(rows);
      setArchived(arch);
      setPayments(paid);
      setAccounts(accs);

      // Load Credit & PayLater bills
      if (creditBillService && accs.length > 0) {
        const creditAccs = accs.filter(
          (a) => a.type === 'credit_card' || a.type === 'paylater',
        );
        const accDataList: CreditAccountData[] = [];
        for (const cAcc of creditAccs) {
          const bills = await creditBillService.listBillsForAccount(cAcc.id, today);
          accDataList.push({ account: cAcc, bills });
        }
        setCreditAccountsData(accDataList);
      } else {
        setCreditAccountsData([]);
      }

      // Load SummaryStrip figures via CashFlowService
      if (cashFlowService) {
        const snapshot = await cashFlowService.snapshot(now);
        setUpcomingSen(snapshot.upcomingSen);
        setNextMonthSen(snapshot.nextMonthSen);
      } else {
        // Fallback calculation for minimal test harnesses
        const thisMonthEnd = monthEndDate(nowY, nowM);
        const upcomingRes = await commitmentService.upcoming(thisMonthEnd);
        setUpcomingSen(upcomingRes.totalSen);
        setNextMonthSen(0);
      }

      setError(null);
    } catch (loadError: unknown) {
      setError(errMsg(loadError));
    } finally {
      setLoading(false);
    }
  }, [commitmentService, accountService, creditBillService, cashFlowService]);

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

  /** dueDate of the first unpaid slot, or null (all paid / no schedule). */
  const nextDue = useCallback(
    (commitment: Commitment): string | null => {
      const paidKeys = new Set(
        payments.filter((p) => p.commitmentId === commitment.id).map((p) => p.dueDate),
      );
      const unpaid = scheduleFor(commitment).find((slot) => !paidKeys.has(slot.dueDate));
      return unpaid?.dueDate ?? null;
    },
    [payments],
  );

  const orderByNextDue = useCallback(
    (rows: Commitment[]): Commitment[] =>
      [...rows].sort((a, b) =>
        compareByNextDue(
          { nextDue: nextDue(a), name: a.name, id: a.id },
          { nextDue: nextDue(b), name: b.name, id: b.id },
        ),
      ),
    [nextDue],
  );

  const orderedCommitments = useMemo(() => orderByNextDue(commitments), [commitments, orderByNextDue]);
  const orderedArchived = useMemo(() => orderByNextDue(archived), [archived, orderByNextDue]);

  const handleRestore = (commitment: Commitment) => {
    setBusy(true);
    commitmentService
      .unarchive(commitment.id)
      .then(() => load())
      .catch((restoreError: unknown) => toast.show(`Could not restore commitment: ${errMsg(restoreError)}`))
      .finally(() => setBusy(false));
  };

  const handleOpenCommitmentPay = (commitment: Commitment) => {
    const paidKeys = new Set(
      payments.filter((p) => p.commitmentId === commitment.id).map((p) => p.dueDate),
    );
    const slot = scheduleFor(commitment).find((sl) => !paidKeys.has(sl.dueDate));
    if (slot) setPayingCommitment({ commitment, slot });
  };

  const handleConfirmCommitmentPay = async (accountId: number | null) => {
    if (!payingCommitment) return;
    setBusy(true);
    try {
      await commitmentService.markPaid(
        payingCommitment.commitment.id,
        payingCommitment.slot.dueDate,
        accountId,
      );
      if (accountId !== null) useUiStore.getState().setLastUsedAccount(accountId);
      setPayingCommitment(null);
      toast.show('Payment marked paid');
      await load();
    } catch (payError: unknown) {
      toast.show(`Could not mark payment paid: ${errMsg(payError)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPay = (account: Account, billId: string) => {
    const accData = creditAccountsData.find((d) => d.account.id === account.id);
    if (!accData) return;
    const [yearStr, monthStr] = billId.split('-');
    const bill = accData.bills.find(
      (b) => b.year === Number(yearStr) && b.month === Number(monthStr),
    );
    if (!bill) return;

    setActivePaySheet({
      account,
      bill: {
        year: bill.year,
        month: bill.month,
        label: bill.label,
        outstandingSen: bill.outstandingSen,
      },
    });
  };

  const today = todayLocal();
  const [currY, currM] = today.split('-').map(Number);
  const lastDayOfMonth = daysInMonth(currY, currM);
  const currentMonthShort = MONTH_SHORT[currM - 1] ?? '';
  const nextMonthIndex = currM % 12;
  const nextMonthName = MONTH_NAMES[nextMonthIndex] ?? '';

  const paylaterAccounts = creditAccountsData.filter((d) => d.account.type === 'paylater');
  const creditCardAccounts = creditAccountsData.filter((d) => d.account.type === 'credit_card');

  const shades = accountShades(accounts);

  return (
    <View
      className="flex-1 bg-background"
      style={{ backgroundColor: colors.bg }}
      testID="commitments-screen"
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom, 16) + 80,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
          />
        }
        testID="commitments-list"
      >
        {/* Screen Title Block */}
        <ScreenTitleBlock
          title="Due"
          right={
            <IconButton
              glyph="plus"
              onPress={() => router.push('/commitments/new')}
              accessibilityLabel="Add commitment"
              testID="add-commitment-fab"
            />
          }
        />

        <View className="px-4 gap-5 mt-3">
          {/* Summary bento */}
          <View className="flex-row gap-3" testID="due-summary-strip">
            <MetricBentoCard
              className="flex-[1.1]"
              icon="calendar-outline"
              label={`Due by ${lastDayOfMonth} ${currentMonthShort}`}
              amountSen={upcomingSen}
              tone={upcomingSen > 0 ? 'warning' : 'default'}
            />
            <MetricBentoCard
              className="flex-[0.9]"
              icon="arrow-forward-circle-outline"
              label={`${nextMonthName} so far`}
              amountSen={nextMonthSen}
            />
          </View>

          {loading ? (
            <View className="gap-3" testID="commitments-loading">
              <SkeletonCard />
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </View>
          ) : error ? (
            <InlineError message={error} className="mx-0 mb-0" testID="commitments-error" />
          ) : (
            <>
              {/* Credit & PayLater bills */}
              {creditAccountsData.length > 0 ? (
                <View className="gap-2.5">
                  <Text
                    className="text-[15px] leading-5 font-sans-semibold text-foreground"
                    style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
                  >
                    Credit & PayLater bills
                  </Text>
                  <View className="gap-3">
                    {[...paylaterAccounts, ...creditCardAccounts].map(({ account, bills }) => (
                      <CommitmentPassCard
                        key={account.id}
                        account={{
                          name: account.name,
                          type: account.type as AccountCardType,
                          shade: shades.get(account.id),
                          cycleText: formatCycleText(account.statementDay, account.dueDay),
                          owedText: formatSen(account.balanceSen),
                        }}
                        bills={buildCreditBillItems(bills, today)}
                        onPay={(billId) => handleOpenPay(account, billId)}
                        testID={`credit-card-${account.id}`}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              {/* Commitments Section */}
              <View className="gap-2.5">
                <Text
                  className="text-[15px] leading-5 font-sans-semibold text-foreground"
                  style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
                >
                  Active commitments
                </Text>

                {orderedCommitments.length === 0 ? (
                  <EmptyState
                    headline="No commitments"
                    caption="Add loans, subscriptions, and regular bills to track when they're due."
                    testID="commitments-empty"
                  />
                ) : (
                  <View className="gap-3">
                    {orderedCommitments.map((commitment) => {
                      const kind = getObligationKind(commitment);
                      const due = nextDue(commitment);
                      const countdown = commitmentCountdownBadge(due, today);
                      const isOverdue = due !== null && due < today;
                      const isSettled = due === null;

                      const typeIcon =
                        (COMMITMENT_TYPE_ICONS[
                          commitment.type as keyof typeof COMMITMENT_TYPE_ICONS
                        ] as keyof typeof Ionicons.glyphMap | undefined) ??
                        'calendar-outline';
                      const typeLabel =
                        COMMITMENT_TYPE_LABELS[
                          commitment.type as keyof typeof COMMITMENT_TYPE_LABELS
                        ] ?? 'Other';

                      let loanProgress = 0;
                      let loanPaidCount = 0;
                      let loanTotalSlots = 0;
                      let loanRemainingSen = commitment.remainingSen;

                      if (kind === 'loan') {
                        const totalSen = commitment.totalSen ?? 0;
                        loanRemainingSen = commitment.remainingSen;
                        loanTotalSlots = scheduleFor(commitment).length;
                        loanPaidCount = payments.filter(
                          (p) => p.commitmentId === commitment.id,
                        ).length;
                        loanProgress =
                          totalSen > 0
                            ? Math.max(0, Math.min(100, ((totalSen - loanRemainingSen) / totalSen) * 100))
                            : 0;
                      }

                      const loanLeftSlots = Math.max(0, loanTotalSlots - loanPaidCount);
                      const nextDueLabel = due
                        ? `${isOverdue ? 'Overdue' : 'Due'} ${formatDayMonth(due)}`
                        : 'All paid';

                      return (
                        <CommitmentPassCard
                          key={commitment.id}
                          variant="commitment"
                          title={commitment.name}
                          icon={typeIcon}
                          dueText={nextDueLabel}
                          typeLabel={typeLabel}
                          amountSen={commitment.paymentSen}
                          badge={countdown}
                          state={isOverdue ? 'overdue' : isSettled ? 'settled' : 'normal'}
                          progress={
                            kind === 'loan'
                              ? {
                                  percent: loanProgress,
                                  caption: `${loanPaidCount} of ${loanTotalSlots} months`,
                                  trailing:
                                    loanRemainingSen > 0
                                      ? `${loanLeftSlots} left · ${formatSen(loanRemainingSen)}`
                                      : 'Paid off',
                                }
                              : undefined
                          }
                          onPay={
                            kind === 'subscription'
                              ? () => handleOpenCommitmentPay(commitment)
                              : undefined
                          }
                          onPress={() => router.push(`/commitments/${commitment.id}` as never)}
                          accessibilityLabel={`${commitment.name}, ${formatSen(commitment.paymentSen)}, ${nextDueLabel}`}
                          testID={`commitment-row-${commitment.id}`}
                          cardTestID={`${kind}-card-${commitment.id}`}
                          nameTestID={`commitment-name-${commitment.id}`}
                          dueTestID={`commitment-next-due-${commitment.id}`}
                        />
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Archived Commitments Section */}
              {orderedArchived.length > 0 ? (
                <View className="mt-2 gap-2">
                  <Pressable
                    onPress={() => setArchivedOpen(!archivedOpen)}
                    className="min-h-[44px] flex-row items-center justify-between py-2"
                    accessibilityRole="button"
                    accessibilityState={{ expanded: archivedOpen }}
                    testID="commitments-archived-toggle"
                  >
                    <Text
                      className="text-[13px] leading-4 font-sans-medium text-muted-foreground"
                      style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
                    >
                      Archived commitments ({orderedArchived.length})
                    </Text>
                    <Ionicons
                      name={archivedOpen ? 'chevron-up' : 'chevron-down'}
                      size={16}
                      color={colors.textSecondary}
                    />
                  </Pressable>

                  {archivedOpen ? (
                    <Card
                      className="p-0 overflow-hidden"
                      style={{ backgroundColor: colors.surface, borderColor: colors.separator }}
                    >
                      {orderedArchived.map((c, idx) => (
                        <View
                          key={c.id}
                          className={cn(
                            'px-4 py-3 flex-row items-center justify-between gap-3',
                            idx < orderedArchived.length - 1 && 'border-b border-border',
                          )}
                          style={
                            idx < orderedArchived.length - 1
                              ? { borderBottomColor: colors.separator, borderBottomWidth: 1 }
                              : undefined
                          }
                        >
                          <View className="flex-1 min-w-0 gap-0.5">
                            <Text
                              numberOfLines={1}
                              className="text-sm leading-[18px] font-sans-medium text-foreground"
                              style={{ color: colors.text, fontFamily: geistWeights.medium }}
                            >
                              {c.name}
                            </Text>
                            <Text
                              numberOfLines={1}
                              className="text-xs leading-4 text-muted-foreground"
                              style={{ color: colors.textTertiary }}
                            >
                              {formatSen(c.paymentSen)}
                            </Text>
                          </View>
                          <Button
                            variant="secondary"
                            size="sm"
                            label="Restore"
                            onPress={() => handleRestore(c)}
                            disabled={busy}
                            className="min-h-[44px] px-3.5 rounded-xl"
                            testID={`commitment-restore-${c.id}`}
                          />
                        </View>
                      ))}
                    </Card>
                  ) : null}
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      <PaymentFlowSheet
        visible={payingCommitment !== null}
        slot={payingCommitment?.slot ?? { dueDate: '', amountSen: 0, index: 0 }}
        accounts={accounts}
        initialAccountId={
          lastUsedAccountId !== null && accounts.some((a) => a.id === lastUsedAccountId)
            ? lastUsedAccountId
            : accounts[0]?.id ?? null
        }
        busy={busy}
        onConfirm={(accountId) => void handleConfirmCommitmentPay(accountId)}
        onCancel={() => setPayingCommitment(null)}
      />

      {/* Bill Pay Bottom Sheet */}
      <PaySheet
        visible={activePaySheet !== null}
        onClose={() => setActivePaySheet(null)}
        account={activePaySheet?.account ?? null}
        bill={activePaySheet?.bill ?? null}
        sourceAccounts={accounts}
        creditBillService={creditBillService ?? undefined}
        onPaySuccess={load}
      />
    </View>
  );
}

function buildCreditBillItems(bills: CreditBill[], todayStr: string): CreditBillItem[] {
  const unpaidBills = bills.filter((b) => b.status === 'unpaid');
  const openBill = bills.find((b) => b.status === 'open');
  const recentPaidBill = bills.slice().reverse().find((b) => b.status === 'paid');

  const selectedBills: CreditBill[] = [];
  if (unpaidBills.length > 0) {
    selectedBills.push(...unpaidBills);
  } else if (recentPaidBill) {
    selectedBills.push(recentPaidBill);
  }
  if (openBill && !selectedBills.some((b) => b.year === openBill.year && b.month === openBill.month)) {
    selectedBills.push(openBill);
  }

  return selectedBills.map((b) => {
    let meta = '';
    if (b.status === 'paid') {
      meta = `Paid ${formatDayMonth(b.dueDate)}`;
    } else if (b.status === 'unpaid') {
      meta = `Due ${formatDayMonth(b.dueDate)}`;
    } else {
      meta = `Open · closes ${formatDayMonth(b.closeDate)}`;
    }

    return {
      id: `${b.year}-${b.month}`,
      title: b.label,
      meta,
      amountText: formatSen(b.status === 'unpaid' ? b.outstandingSen : b.amountSen),
      status: b.status,
      badge: billCountdownBadge(b, todayStr),
    };
  });
}
