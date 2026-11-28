import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { Account, Category, Expense, ExpenseInstallment } from '@/db/schema';
import { AccountService } from '@/services/AccountService';
import { CategoryService } from '@/services/CategoryService';
import { ExpenseService } from '@/services/ExpenseService';
import { splitInstallment } from '@/engine/creditBills';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { useToast } from '@/components/ToastProvider';
import { formatDayLabel } from '@/utils/dates';
import { formatSen, spokenMoneyLabel } from '@/utils/money';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CategoryTile } from '@/components/ui/CategoryTile';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormGroup, FormRow } from '@/components/ui/FormGroup';
import { Money } from '@/components/ui/Money';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/text';
import { geistWeights, useTheme } from '@/theme';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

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

export default function ExpenseDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { authService } = useAuth();
  const toast = useToast();
  const { colors } = useTheme();
  const expenseId = Number(id);

  const services = useMemo(() => {
    const repos = repositories();
    return {
      expenses: new ExpenseService(repos.expenses, repos.categories, authService),
      accounts: new AccountService(repos.accounts, authService),
      categories: new CategoryService(repos.categories),
    };
  }, [authService]);

  const [expense, setExpense] = useState<Expense | null>(null);
  const [installment, setInstallment] = useState<ExpenseInstallment | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!Number.isInteger(expenseId) || expenseId <= 0) {
      setLoadError('Invalid expense');
      setLoading(false);
      return;
    }
    try {
      const [row, inst, accs, cats] = await Promise.all([
        services.expenses.byId(expenseId),
        services.expenses.getInstallment(expenseId).catch(() => null),
        services.accounts.list(),
        services.categories.list(),
      ]);
      setExpense(row);
      setInstallment(inst);
      setAccounts(accs);
      setCategories(cats);
      setLoadError(null);
    } catch (error: unknown) {
      setLoadError(errMsg(error));
    } finally {
      setLoading(false);
    }
  }, [expenseId, services]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const doDelete = async () => {
    if (!expense) return;
    setDeleting(true);
    try {
      await services.expenses.delete(expenseId);
      setConfirmDeleteVisible(false);
      router.back();
    } catch (error: unknown) {
      toast.show(`Could not delete expense: ${errMsg(error)}`);
      setConfirmDeleteVisible(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <View
        className="flex-1 bg-background justify-center pt-12"
        style={{ backgroundColor: colors.bg }}
      >
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  }

  if (loadError || !expense) {
    return (
      <View
        className="flex-1 bg-background justify-center"
        style={{ backgroundColor: colors.bg }}
      >
        <EmptyState
          icon="receipt-outline"
          headline={loadError ?? 'Expense not found'}
          buttonLabel="Back"
          onButtonPress={() => router.back()}
        />
      </View>
    );
  }

  const category = categories.find((c) => c.id === expense.categoryId);
  const account = accounts.find((a) => a.id === expense.accountId);
  const linked = expense.commitmentPaymentId !== null;

  let splitData = null;
  if (installment) {
    splitData = splitInstallment(
      installment.principalSen,
      installment.months,
      installment.monthlyRateBp,
    );
  }

  return (
    <View
      className="flex-1 bg-background"
      style={{
        backgroundColor: colors.bg,
        paddingTop: Math.max(insets.top, 12),
      }}
      testID="expense-detail-screen"
    >
      {/* Balanced Top Navigation Bar */}
      <View
        className="h-12 px-4 flex-row items-center border-b border-border/60"
        style={{ borderBottomColor: colors.separator }}
      >
        <View className="w-20 items-start justify-center">
          <Button
            variant="link"
            size="sm"
            label="Back"
            onPress={() => router.back()}
            className="px-0 self-start"
          />
        </View>
        <Text
          numberOfLines={1}
          className="flex-1 text-center text-[15px] leading-5 font-sans-semibold text-foreground"
          style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
        >
          Expense
        </Text>
        <View className="w-20 items-end justify-center">
          {!linked ? (
            <Button
              variant="link"
              size="sm"
              label="Edit"
              onPress={() => router.push(`/expenses/${expense.id}/edit` as never)}
              className="px-0 self-end"
              testID="expense-detail-edit"
            />
          ) : null}
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(32, insets.bottom + 20),
          gap: 16,
        }}
      >
        {/* Linked commitment lock card if applicable */}
        {linked ? (
          <Card
            tone="tint"
            className="p-3.5 flex-row items-center gap-2.5"
            testID="linked-commitment-lock"
          >
            <Ionicons name="lock-closed" size={16} color={colors.accent} />
            <View className="flex-1 gap-0.5">
              <Text
                className="text-xs leading-4 font-sans-semibold text-foreground"
                style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
              >
                Auto-created from commitment
              </Text>
              <Text
                className="text-xs leading-4 text-muted-foreground"
                style={{ color: colors.textSecondary }}
              >
                Un-pay the payment in Due to change or remove this expense.
              </Text>
            </View>
          </Card>
        ) : null}

        {/* Receipt-style Hero Card */}
        <Card className="items-center py-6 px-4 gap-3">
          <CategoryTile
            categoryIndex={category?.id}
            name={category?.name}
            icon={(category?.icon as keyof typeof Ionicons.glyphMap) || undefined}
            size={44}
          />
          <Money
            amountInSen={expense.amountSen}
            size="sheet"
            accessibilityLabel={`Expense amount, ${spokenMoneyLabel(expense.amountSen)}`}
            testID="expense-detail-amount"
          />
          <View className="flex-row items-center gap-2">
            <Text
              className="text-[15px] leading-5 font-sans-semibold text-foreground"
              style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
            >
              {category?.name ?? 'Expense'}
            </Text>
            {linked ? (
              <Badge variant="secondary" label="Linked" icon="link-outline" />
            ) : null}
          </View>
        </Card>

        {/* Facts FormGroup */}
        <FormGroup>
          <FormRow
            label="Date"
            value={`${formatDayLabel(expense.date)} · ${expense.date}`}
          />
          <FormRow
            label="Account"
            value={account ? `${account.name} (${formatAccountKind(account.type)})` : 'None'}
          />
          <FormRow
            label="Payment method"
            value={expense.paymentMethod || 'Others'}
          />
          <FormRow
            label="Category"
            value={category?.name ?? 'Uncategorized'}
            isLast={!expense.description && !installment}
          />
          {expense.description ? (
            <FormRow
              label="Note"
              value={expense.description}
              isLast={!installment}
            />
          ) : null}

          {installment && splitData ? (
            <>
              <FormRow
                label="Installment plan"
                value={`${installment.months} months`}
              />
              <FormRow
                label="Per month"
                value={formatSen(splitData.monthlyPaymentSen)}
              />
              <FormRow
                label="Interest rate"
                value={`${(installment.monthlyRateBp / 100).toFixed(2)}% per month`}
              />
              <FormRow
                label="Total payable"
                value={formatSen(splitData.totalPayableSen)}
                isLast
              />
            </>
          ) : null}
        </FormGroup>

        {/* Actions */}
        {!linked ? (
          <View className="flex-row gap-3 pt-2">
            <Button
              label="Edit"
              variant="secondary"
              icon="create-outline"
              flex
              onPress={() => router.push(`/expenses/${expense.id}/edit` as never)}
            />
            <Button
              label="Delete expense"
              variant="destructive"
              icon="trash-outline"
              flex
              onPress={() => setConfirmDeleteVisible(true)}
              accessibilityLabel="Delete expense"
              testID="expense-detail-delete"
            />
          </View>
        ) : null}
      </ScrollView>

      <ConfirmSheet
        visible={confirmDeleteVisible}
        title="Delete expense"
        message="This reverses the balance change on its account."
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirmDeleteVisible(false)}
      />
    </View>
  );
}
