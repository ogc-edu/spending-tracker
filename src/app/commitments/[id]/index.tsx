/**
 * Commitment detail (plan 008) — one commitment's full derived schedule.
 *
 * Rows come from the engine (service.schedule): UPCOMING slots offer Mark
 * paid → a PaymentFlowSheet whose account picker is prefilled with the
 * last-used account from uiStore (A5 — one tap); PAID rows show the linked
 * expense (paid date + paying account) plus Un-pay (E7 counterpart — the
 * ONLY way to remove a linked expense). Overdue upcoming rows are highlighted
 * in danger and never hidden.
 *
 * Status controls: Delete per C1 (zero payments → hard delete; otherwise Archive
 * with a clear message that history is kept), and Restore for archived commitments.
 * Every value re-reads SQLite on focus (A4); mark-paid/un-pay/delete
 * all reload here. No SQL, no money math — services + engine only.
 */
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { Account, Commitment, CommitmentPayment, Expense } from '@/db/schema';
import { CommitmentService } from '@/services/CommitmentService';
import { AccountService } from '@/services/AccountService';
import type { ScheduledPayment } from '@/engine/commitments';
import { useUiStore } from '@/store/uiStore';
import { formatDayLabel, todayLocal } from '@/utils/dates';
import { formatSen, spokenMoneyLabel } from '@/utils/money';
import { useTheme } from '@/theme';
import { cn } from '@/lib/utils';
import { COMMITMENT_TYPE_ICONS, COMMITMENT_TYPE_LABELS } from '@/components/commitmentMeta';
import { ScheduleRow } from '@/components/ScheduleRow';
import { PaymentFlowSheet } from '@/components/PaymentFlowSheet';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { useToast } from '@/components/ToastProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Money } from '@/components/ui/Money';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/text';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** How many upcoming slots the compact schedule shows before "Show all" (plan 016 follow-up). */
const UPCOMING_PREVIEW_COUNT = 3;

export default function CommitmentDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { authService } = useAuth();
  const toast = useToast();
  const { colors } = useTheme();
  const commitmentId = Number(id);
  const lastUsedAccountId = useUiStore((s) => s.lastUsedAccountId);

  const services = useMemo(() => {
    const repos = repositories();
    return {
      commitments: new CommitmentService(repos.commitments, authService),
      accounts: new AccountService(repos.accounts, authService),
    };
  }, [authService]);

  const [commitment, setCommitment] = useState<Commitment | null>(null);
  const [schedule, setSchedule] = useState<ScheduledPayment[]>([]);
  const [payments, setPayments] = useState<CommitmentPayment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [payingSlot, setPayingSlot] = useState<ScheduledPayment | null>(null);

  const [confirmUnPay, setConfirmUnPay] = useState<CommitmentPayment | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAllSchedule, setShowAllSchedule] = useState(false);

  const load = useCallback(async () => {
    if (!Number.isInteger(commitmentId) || commitmentId <= 0) {
      setLoadError('Invalid commitment');
      setLoading(false);
      return;
    }
    try {
      const [row, slots, paid, linked, accs] = await Promise.all([
        services.commitments.byId(commitmentId),
        services.commitments.schedule(commitmentId),
        services.commitments.paymentsForCommitment(commitmentId),
        services.commitments.expensesForCommitment(commitmentId),
        services.accounts.list(),
      ]);
      setCommitment(row);
      setSchedule(slots);
      setPayments(paid);
      setExpenses(linked);
      setAccounts(accs);
      setLoadError(null);
    } catch (error: unknown) {
      setLoadError(errMsg(error));
    } finally {
      setLoading(false);
    }
  }, [commitmentId, services.commitments, services.accounts]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  /** Paid record per dueDate, plus the linked expense's paying account name. */
  const paidByDate = useMemo(() => {
    const byDate = new Map<string, CommitmentPayment>();
    for (const payment of payments) byDate.set(payment.dueDate, payment);
    return byDate;
  }, [payments]);

  const accountNameByPayment = useMemo(() => {
    const names = new Map<number, string>();
    for (const expense of expenses) {
      if (expense.accountId === null) continue;
      const account = accounts.find((a) => a.id === expense.accountId);
      if (account && expense.commitmentPaymentId !== null) {
        names.set(expense.commitmentPaymentId, account.name);
      }
    }
    return names;
  }, [expenses, accounts]);

  const handleMarkPaid = useCallback(
    async (accountId: number | null) => {
      if (!payingSlot) return;
      setBusy(true);
      try {
        await services.commitments.markPaid(commitmentId, payingSlot.dueDate, accountId);
        if (accountId !== null) useUiStore.getState().setLastUsedAccount(accountId);
        setPayingSlot(null);
        toast.show('Payment marked paid');
        await load();
      } catch (error: unknown) {
        toast.show(`Could not mark payment paid: ${errMsg(error)}`);
      } finally {
        setBusy(false);
      }
    },
    [payingSlot, commitmentId, services.commitments, load, toast],
  );

  const handleUnPay = (payment: CommitmentPayment) => setConfirmUnPay(payment);

  const doUnPay = async () => {
    if (!confirmUnPay) return;
    setBusy(true);
    try {
      await services.commitments.unPay(confirmUnPay.id);
      setConfirmUnPay(null);
      await load();
    } catch (error: unknown) {
      toast.show(`Could not un-pay payment: ${errMsg(error)}`);
      setConfirmUnPay(null);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = () => {
    if (!commitment) return;
    setConfirmDelete(true);
  };

  const doDelete = async () => {
    if (!commitment) return;
    setBusy(true);
    try {
      await services.commitments.delete(commitmentId);
      setConfirmDelete(false);
      router.back();
    } catch (error: unknown) {
      toast.show(`Could not delete commitment: ${errMsg(error)}`);
      setConfirmDelete(false);
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = () => {
    setBusy(true);
    services.commitments
      .unarchive(commitmentId)
      .then(() => load())
      .catch((error: unknown) => toast.show(`Could not restore commitment: ${errMsg(error)}`))
      .finally(() => setBusy(false));
  };

  const today = todayLocal();
  const archived = commitment !== null && commitment.archivedAt !== null;
  const canMarkPaid = commitment !== null && commitment.status === 'active' && !archived;

  const unpaid = schedule.filter((slot) => !paidByDate.has(slot.dueDate));
  const paidSlots = schedule.filter((slot) => paidByDate.has(slot.dueDate));
  const visibleUnpaid = showAllSchedule ? unpaid : unpaid.slice(0, UPCOMING_PREVIEW_COUNT);
  const hiddenUnpaid = unpaid.length - visibleUnpaid.length;
  const nextDue = unpaid[0]?.dueDate ?? null;
  const overdueNext = nextDue !== null && nextDue < today;

  if (loading) {
    return (
      <View
        className="flex-1 bg-background pt-4"
      >
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  }

  if (loadError || !commitment) {
    return (
      <View
        className="flex-1 bg-background justify-center"
      >
        <EmptyState
          icon="alert-circle-outline"
          headline={loadError ?? 'Commitment not found'}
          buttonLabel="Back"
          onButtonPress={() => router.back()}
        />
      </View>
    );
  }

  const payoffPercent =
    commitment.totalSen !== null && commitment.totalSen > 0
      ? Math.max(0, Math.min(100, ((commitment.totalSen - commitment.remainingSen) / commitment.totalSen) * 100))
      : 0;

  const isOverdueActive = overdueNext && commitment.status === 'active';
  const statusBadge =
    commitment.status === 'completed'
      ? { variant: 'success' as const, label: 'Completed' }
      : commitment.status === 'cancelled'
        ? { variant: 'secondary' as const, label: 'Cancelled' }
        : isOverdueActive
          ? { variant: 'destructive' as const, label: 'Overdue' }
          : { variant: 'default' as const, label: 'Active' };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="p-4"
      contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}
      testID="commitment-detail-screen"
    >
      {/* Hero Summary Card */}
      <Card
        tone={isOverdueActive ? 'danger' : 'plain'}
        className="p-4 gap-3 mb-5"
        testID="commitment-hero"
      >
        <View className="flex-row items-center gap-2.5">
          <View
            className={cn(
              'w-10 h-10 rounded-xl items-center justify-center border',
              isOverdueActive ? 'bg-destructive/15 border-destructive/30' : 'bg-secondary border-border',
            )}
          >
            <Ionicons
              name={(COMMITMENT_TYPE_ICONS[commitment.type as keyof typeof COMMITMENT_TYPE_ICONS] ?? 'calendar-outline') as never}
              size={20}
              color={isOverdueActive ? colors.danger : colors.accent}
            />
          </View>

          <Text
            numberOfLines={1}
            className="flex-1 text-base leading-[22px] font-sans-bold text-foreground"
          >
            {commitment.name}
          </Text>

          {commitment.status !== 'cancelled' && !archived ? (
            <Button
              variant="secondary"
              size="sm"
              label="Edit"
              onPress={() => router.push(`/commitments/${commitmentId}/edit` as never)}
              accessibilityLabel="Edit commitment"
              testID="commitment-edit"
              className="min-h-[44px] px-3.5 rounded-xl"
            />
          ) : null}

          {!archived ? (
            <IconButton
              icon="trash-outline"
              tone="danger"
              onPress={handleDelete}
              disabled={busy}
              accessibilityLabel="Delete commitment"
              testID="commitment-delete"
            />
          ) : null}
        </View>

        <View className="flex-row items-center flex-wrap gap-2">
          <Badge variant={statusBadge.variant} label={statusBadge.label} />
          {archived ? <Badge variant="outline" label="Archived" /> : null}
          <Text
            className="text-xs leading-4 font-sans-medium text-muted-foreground"
          >
            {COMMITMENT_TYPE_LABELS[commitment.type as keyof typeof COMMITMENT_TYPE_LABELS] ?? 'Other'}
            {commitment.frequency === 'one_time' ? ' · one-time' : ' · monthly'}
          </Text>
        </View>

        <View className="h-[1px] bg-border" />

        <Money
          amountInSen={commitment.paymentSen}
          size="L"
          accessibilityLabel={`Payment amount, ${spokenMoneyLabel(commitment.paymentSen)}`}
        />

        {commitment.totalSen !== null ? (
          <View className="gap-1.5">
            <View className="h-1.5 rounded-full overflow-hidden bg-muted">
              <View
                className="h-full rounded-full bg-primary"
                style={{ width: `${payoffPercent}%` }}
              />
            </View>
            <View className="flex-row items-center justify-between gap-2">
              <Text
                className="text-[13px] leading-[18px] text-muted-foreground"
              >
                {formatSen(commitment.remainingSen)} of {formatSen(commitment.totalSen)} remaining
              </Text>
              <Text
                className="text-xs leading-4 font-sans-semibold text-primary"
              >
                {Math.round(payoffPercent)}% paid
              </Text>
            </View>
          </View>
        ) : commitment.frequency === 'monthly' ? (
          <Text
            className="text-[13px] leading-[18px] text-muted-foreground"
          >
            Recurring monthly · {nextDue !== null ? `${overdueNext ? 'Overdue' : 'Next due'} ${formatDayLabel(nextDue)}` : 'All paid'}
          </Text>
        ) : (
          <Text
            className="text-[13px] leading-[18px] text-muted-foreground"
          >
            {nextDue !== null ? `${overdueNext ? 'Overdue' : 'Maturity date'} ${formatDayLabel(nextDue)}` : 'Settled'}
          </Text>
        )}
      </Card>

      {/* Schedule Section */}
      <Text
        className="text-[15px] leading-5 font-sans-semibold text-foreground mb-2.5"
      >
        Schedule
      </Text>

      {schedule.length === 0 ? (
        <Text
          className="text-xs leading-4 text-muted-foreground mb-3"
        >
          No payments in this window.
        </Text>
      ) : (
        <>
          {/* Summary Plan Card */}
          <Card
            className="p-3.5 gap-1 mb-3"
            testID="commitment-plan-summary"
          >
            <View className="flex-row items-center gap-2">
              <Ionicons
                name={commitment.frequency === 'one_time' ? 'calendar-outline' : 'repeat-outline'}
                size={16}
                color={colors.accent}
              />
              <Text
                numberOfLines={1}
                className="flex-1 text-sm leading-[18px] font-sans-semibold text-foreground"
              >
                {commitment.frequency === 'one_time'
                  ? 'One-time payment'
                  : commitment.totalSen !== null
                    ? 'Monthly payment'
                    : 'Recurring monthly'}
              </Text>
              <Money amountInSen={commitment.paymentSen} size="S" />
            </View>
            <Text
              numberOfLines={1}
              className="text-xs leading-4 text-muted-foreground"
            >
              {nextDue !== null
                ? `Next payment ${formatDayLabel(nextDue)} · ${unpaid.length} payment${unpaid.length === 1 ? '' : 's'} left`
                : 'All payments paid'}
              {commitment.totalSen !== null && nextDue !== null
                ? ` · ${formatSen(commitment.remainingSen)} remaining`
                : ''}
            </Text>
          </Card>

          {visibleUnpaid.length > 0 ? (
            <>
              <Text
                className="text-xs leading-4 font-sans-semibold uppercase tracking-wider text-muted-foreground mt-3 mb-2"
              >
                Upcoming{hiddenUnpaid > 0 ? ` · next ${UPCOMING_PREVIEW_COUNT} of ${unpaid.length}` : ''}
              </Text>
              <Card
                className="p-0 overflow-hidden"
                testID="commitment-upcoming-group"
              >
              {visibleUnpaid.map((slot, idx) => (
                <ScheduleRow
                  grouped
                  isLast={idx === visibleUnpaid.length - 1}
                  key={slot.dueDate}
                  slot={slot}
                  payment={paidByDate.get(slot.dueDate)}
                  accountName={paidByDate.get(slot.dueDate) ? accountNameByPayment.get(paidByDate.get(slot.dueDate)!.id) : undefined}
                  overdue={slot.dueDate < today && !paidByDate.has(slot.dueDate)}
                  canMarkPaid={canMarkPaid}
                  busy={busy}
                  onMarkPaid={setPayingSlot}
                  onUnPay={handleUnPay}
                />
              ))}
              </Card>
              {hiddenUnpaid > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onPress={() => setShowAllSchedule((v) => !v)}
                  className="mt-1"
                  testID="commitment-schedule-expand"
                >
                  <View className="flex-row items-center gap-1.5">
                    <Ionicons
                      name={showAllSchedule ? 'chevron-up' : 'chevron-down'}
                      size={16}
                      color={colors.link}
                    />
                    <Text
                      className="text-sm leading-[18px] font-sans-semibold text-primary"
                    >
                      {showAllSchedule ? 'Show fewer' : `Show all ${unpaid.length} payments`}
                    </Text>
                  </View>
                </Button>
              ) : null}
            </>
          ) : null}

          {paidSlots.length > 0 ? (
            <>
              <Text
                className="text-xs leading-4 font-sans-semibold uppercase tracking-wider text-muted-foreground mt-3.5 mb-2"
              >
                Paid history
              </Text>
              <Card
                className="p-0 overflow-hidden"
                testID="commitment-paid-group"
              >
              {paidSlots.map((slot, idx) => (
                <ScheduleRow
                  grouped
                  isLast={idx === paidSlots.length - 1}
                  key={slot.dueDate}
                  slot={slot}
                  payment={paidByDate.get(slot.dueDate)}
                  accountName={paidByDate.get(slot.dueDate) ? accountNameByPayment.get(paidByDate.get(slot.dueDate)!.id) : undefined}
                  overdue={slot.dueDate < today && !paidByDate.has(slot.dueDate)}
                  canMarkPaid={canMarkPaid}
                  busy={busy}
                  onMarkPaid={setPayingSlot}
                  onUnPay={handleUnPay}
                />
              ))}
              </Card>
            </>
          ) : null}
        </>
      )}

      {payments.length > 0 && schedule.length === 0 ? (
        <Text
          className="text-xs leading-4 text-muted-foreground mb-3"
        >
          {payments.length} payment{payments.length === 1 ? '' : 's'} paid (outside this window).
        </Text>
      ) : null}

      {/* Restore control for archived */}
      {archived ? (
        <Button
          variant="secondary"
          icon="refresh-outline"
          label="Restore commitment"
          onPress={handleRestore}
          disabled={busy}
          busy={busy}
          className="mt-4"
          testID="commitment-restore"
        />
      ) : null}

      <PaymentFlowSheet
        visible={payingSlot !== null}
        slot={payingSlot ?? { dueDate: '', amountSen: 0, index: 0 }}
        accounts={accounts}
        initialAccountId={
          lastUsedAccountId !== null && accounts.some((a) => a.id === lastUsedAccountId)
            ? lastUsedAccountId
            : accounts[0]?.id ?? null
        }
        busy={busy}
        onConfirm={handleMarkPaid}
        onCancel={() => setPayingSlot(null)}
      />

      <ConfirmSheet
        visible={confirmUnPay !== null}
        title="Un-pay payment"
        message="This removes the linked Debt/Repayment expense, restores the remaining amount, and reverses the balance change."
        confirmLabel="Un-pay"
        busy={busy}
        onConfirm={() => void doUnPay()}
        onCancel={() => setConfirmUnPay(null)}
      />

      <ConfirmSheet
        visible={confirmDelete}
        title={payments.length > 0 ? 'Archive commitment' : 'Delete commitment'}
        message={
          payments.length > 0
            ? 'This commitment has paid payments, so it will be ARCHIVED — every payment and linked expense stays, hidden from your lists. You can restore it anytime.'
            : 'This commitment has no payments — it will be deleted permanently.'
        }
        confirmLabel={payments.length > 0 ? 'Archive' : 'Delete'}
        busy={busy}
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirmDelete(false)}
      />
    </ScrollView>
  );
}
