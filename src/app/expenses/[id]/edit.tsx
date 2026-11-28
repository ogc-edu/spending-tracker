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
import { ExpenseForm } from '@/components/ExpenseForm';
import { KeyboardAwareScrollView } from '@/components/KeyboardAwareScrollView';
import { useToast } from '@/components/ToastProvider';
import { formatDayLabel } from '@/utils/dates';
import { formatSenInput, spokenMoneyLabel } from '@/utils/money';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { CategoryTile } from '@/components/ui/CategoryTile';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormGroup, FormRow } from '@/components/ui/FormGroup';
import { Money } from '@/components/ui/Money';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/text';
import type { ExpenseInput, PaymentMethod } from '@/repositories/types';
import { geistWeights, useTheme } from '@/theme';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function EditExpenseScreen() {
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
  const [submitting, setSubmitting] = useState(false);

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

  const handleSubmit = async (input: ExpenseInput) => {
    setSubmitting(true);
    try {
      await services.expenses.edit(expenseId, input);
      toast.show('Expense saved');
      router.back();
      return true;
    } catch (error: unknown) {
      toast.show(`Could not save expense: ${errMsg(error)}`);
      return false;
    } finally {
      setSubmitting(false);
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

  const linked = expense.commitmentPaymentId !== null;
  const category = categories.find((c) => c.id === expense.categoryId);
  const account = accounts.find((a) => a.id === expense.accountId);

  // Linked read-only view
  if (linked) {
    return (
      <View
        className="flex-1 bg-background"
        style={{
          backgroundColor: colors.bg,
          paddingTop: Math.max(insets.top, 12),
        }}
        testID="linked-expense-view"
      >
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
              testID="linked-expense-back"
            />
          </View>
          <Text
            numberOfLines={1}
            className="flex-1 text-center text-[15px] leading-5 font-sans-semibold text-foreground"
            style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
          >
            Linked expense
          </Text>
          <View className="w-20 items-end justify-center" />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: Math.max(24, insets.bottom + 16),
            gap: 16,
          }}
        >
          <Card
            tone="tint"
            className="p-3.5 flex-row items-center justify-center gap-2"
            testID="linked-commitment-lock"
          >
            <Ionicons name="lock-closed" size={16} color={colors.accent} />
            <Text
              className="text-xs leading-4 font-sans-semibold text-foreground"
              style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
            >
              Linked to commitment payment
            </Text>
          </Card>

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
            />
            <View className="flex-row items-center gap-2">
              <Text
                className="text-[15px] leading-5 font-sans-semibold text-foreground"
                style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
              >
                {category?.name ?? 'Expense'}
              </Text>
              <Badge variant="secondary" label="Linked" icon="link-outline" />
            </View>
          </Card>

          <FormGroup>
            <FormRow
              label="Date"
              value={`${formatDayLabel(expense.date)} · ${expense.date}`}
            />
            <FormRow
              label="Account"
              value={account ? account.name : 'None'}
            />
            <FormRow
              label="Category"
              value={category?.name ?? 'Uncategorized'}
              isLast={!expense.description}
            />
            {expense.description ? (
              <FormRow label="Note" value={expense.description} isLast />
            ) : null}
          </FormGroup>

          <Text
            className="text-xs leading-[18px] text-muted-foreground"
            style={{ color: colors.textTertiary, fontFamily: geistWeights.regular }}
          >
            This expense was created automatically when you recorded a commitment payment. It cannot be edited directly — manage it in Due instead.
          </Text>
        </ScrollView>
      </View>
    );
  }

  const defaults = {
    amount: formatSenInput(installment ? installment.principalSen : expense.amountSen),
    categoryId: expense.categoryId,
    accountId: expense.accountId ?? undefined,
    paymentMethod: (expense.paymentMethod as PaymentMethod) ?? 'Others',
    date: expense.date,
    description: expense.description ?? '',
    installment: installment
      ? { months: installment.months, monthlyRateBp: installment.monthlyRateBp }
      : undefined,
  };

  return (
    <View
      className="flex-1 bg-background"
      style={{
        backgroundColor: colors.bg,
        paddingTop: Math.max(insets.top, 12),
      }}
      testID="edit-expense-screen"
    >
      <View
        className="h-12 px-4 flex-row items-center border-b border-border/60"
        style={{ borderBottomColor: colors.separator }}
      >
        <View className="w-20 items-start justify-center">
          <Button
            variant="link"
            size="sm"
            label="Cancel"
            onPress={() => router.back()}
            className="px-0 self-start"
            testID="edit-expense-cancel"
          />
        </View>
        <Text
          numberOfLines={1}
          className="flex-1 text-center text-[15px] leading-5 font-sans-semibold text-foreground"
          style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
        >
          Edit expense
        </Text>
        <View className="w-20 items-end justify-center" />
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(24, insets.bottom + 16),
          flexGrow: 1,
        }}
      >
        <ExpenseForm
          categories={categories}
          accounts={accounts}
          defaults={defaults}
          submitLabel="Save expense"
          onSubmit={handleSubmit}
          submitting={submitting}
          onCancel={() => router.back()}
          onCreateCategory={async (name, icon) => {
            const created = await services.categories.create(name, icon);
            setCategories((prev) => [...prev, created]);
            return created;
          }}
          onDeleteCategory={async (id) => {
            await services.categories.delete(id);
            setCategories((prev) => prev.filter((c) => c.id !== id));
          }}
        />
      </KeyboardAwareScrollView>
    </View>
  );
}
