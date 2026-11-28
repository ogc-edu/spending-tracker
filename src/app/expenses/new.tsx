import React, { useCallback, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { Account, Category } from '@/db/schema';
import { AccountService } from '@/services/AccountService';
import { CategoryService } from '@/services/CategoryService';
import { ExpenseService } from '@/services/ExpenseService';
import { ExpenseForm } from '@/components/ExpenseForm';
import { KeyboardAwareScrollView } from '@/components/KeyboardAwareScrollView';
import { useToast } from '@/components/ToastProvider';
import { EmptyState } from '@/components/ui/EmptyState';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/text';
import { useUiStore } from '@/store/uiStore';
import { todayLocal } from '@/utils/dates';
import type { ExpenseInput } from '@/repositories/types';
import { geistWeights, useTheme } from '@/theme';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function NewExpenseScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { authService } = useAuth();
  const toast = useToast();
  const { colors } = useTheme();
  const { lastUsedCategoryId, lastUsedAccountId } = useUiStore();

  const services = useMemo(() => {
    const repos = repositories();
    return {
      expenses: new ExpenseService(repos.expenses, repos.categories, authService),
      accounts: new AccountService(repos.accounts, authService),
      categories: new CategoryService(repos.categories),
    };
  }, [authService]);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [accs, cats] = await Promise.all([
        services.accounts.list(),
        services.categories.list(),
      ]);
      setAccounts(accs);
      setCategories(cats);
    } catch (error: unknown) {
      Alert.alert('Expenses', errMsg(error));
    } finally {
      setLoading(false);
    }
  }, [services.accounts, services.categories]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleSubmit = async (input: ExpenseInput) => {
    setSubmitting(true);
    try {
      await services.expenses.create(input);
      useUiStore.getState().setLastUsed(input.categoryId, input.accountId);
      toast.show('Expense saved');
      router.back();
      return true;
    } catch (error: unknown) {
      toast.show(`Could not add expense: ${errMsg(error)}`);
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

  const header = (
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
          testID="new-expense-cancel"
        />
      </View>
      <Text
        numberOfLines={1}
        className="flex-1 text-center text-[15px] leading-5 font-sans-semibold text-foreground"
        style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
      >
        New expense
      </Text>
      <View className="w-20 items-end justify-center" />
    </View>
  );

  if (accounts.length === 0) {
    return (
      <View
        className="flex-1 bg-background"
        style={{
          backgroundColor: colors.bg,
          paddingTop: Math.max(insets.top, 12),
        }}
        testID="new-expense-screen"
      >
        {header}
        <View className="flex-1 justify-center">
          <EmptyState
            icon="wallet-outline"
            headline="No accounts yet"
            caption="Add an account in Settings → Accounts before recording expenses — every expense adjusts its account balance."
            buttonLabel="Go to Settings"
            onButtonPress={() => {
              router.back();
              router.push('/(tabs)/settings');
            }}
          />
        </View>
      </View>
    );
  }

  const defaults = {
    date: todayLocal(),
    categoryId: lastUsedCategoryId ?? categories[0]?.id,
    accountId: lastUsedAccountId ?? accounts[0]?.id,
    paymentMethod: 'Others' as const,
  };

  return (
    <View
      className="flex-1 bg-background"
      style={{
        backgroundColor: colors.bg,
        paddingTop: Math.max(insets.top, 12),
      }}
      testID="new-expense-screen"
    >
      {header}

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
