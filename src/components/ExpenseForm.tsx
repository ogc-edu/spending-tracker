import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { z } from 'zod';
import type { Account, Category, Expense } from '@/db/schema';
import { billCycleForDate, monthShift, splitInstallment, type InstallmentPart } from '@/engine/creditBills';
import { accountHasDerivedBills, resolvePaymentCommitment } from '@/engine/paymentCommitment';
import { balanceEffectFor } from '@/services/ExpenseService';
import { PAYMENT_METHODS, type ExpenseInput, type PaymentMethod } from '@/repositories/types';
import { DATE_RE, isValidDateStr, todayLocal, toLocalDateString } from '@/utils/dates';
import {
  formatSen,
  formatSenInput,
  parseMoneyToSen,
  senFromInputText,
  senFromMoneyString,
} from '@/utils/money';
import { haptics } from '@/utils/haptics';
import {
  accountShades,
  geistWeights,
  tabularNumsVariant,
  useTheme,
} from '@/theme';
import { cn } from '@/lib/utils';
import { CategoryAddSheet } from './CategoryAddSheet';
import { CalendarSheet } from './CalendarSheet';
import { ConfirmSheet } from './ConfirmSheet';
import { Badge } from '@/components/ui/Badge';
import { Card, CardLabel } from '@/components/ui/Card';
import { CategoryChip } from '@/components/ui/CategoryChip';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/input';
import { OptionTile } from '@/components/ui/OptionTile';
import { Button } from '@/components/ui/Button';
import { Stepper } from '@/components/ui/Stepper';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/text';
import { useKeyboardAwareFocus } from '@/components/KeyboardAwareScrollView';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function yesterdayLocal(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalDateString(d);
}

function formatDisplayDate(dateStr: string): string {
  if (!DATE_RE.test(dateStr)) return dateStr;
  const today = todayLocal();
  const yesterday = yesterdayLocal();
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const weekday = WEEKDAYS[dateObj.getDay()] ?? '';
  const monthName = SHORT_MONTHS[m - 1] ?? '';

  if (dateStr === today) {
    return `Today, ${d} ${monthName}`;
  }
  if (dateStr === yesterday) {
    return `Yesterday, ${d} ${monthName}`;
  }
  return `${weekday}, ${d} ${monthName}`;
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

/** Matches parseMoneyToSen's MONEY_RE: whole ringgit, <=2 decimal sen. */
const MONEY_RE = /^\d+(\.[0-9]{1,2})?$/;

export const expenseFormSchema = z.object({
  amount: z
    .string()
    .regex(MONEY_RE, 'Enter a valid amount (up to 2 decimal places)')
    .refine(
      (value) => {
        try {
          return parseMoneyToSen(value) > 0;
        } catch {
          return false;
        }
      },
      { message: 'Amount must be greater than 0' },
    ),
  categoryId: z.number({ error: 'Choose a category' }).int().positive('Choose a category'),
  accountId: z.number({ error: 'Choose an account' }).int().positive('Choose an account'),
  paymentMethod: z.enum(PAYMENT_METHODS),
  date: z
    .string()
    .regex(DATE_RE, 'Use YYYY-MM-DD')
    .refine(isValidDateStr, 'Enter a real date'),
  description: z.string().trim().max(200, 'Description must be 200 characters or fewer'),
});

export type ExpenseFormValues = z.infer<typeof expenseFormSchema>;

export function expenseToFormValues(expense: Expense): {
  values: ExpenseFormValues & { installment?: { months: number; monthlyRateBp: number } };
  readOnly: boolean;
} {
  return {
    values: {
      amount: formatSenInput(expense.amountSen),
      categoryId: expense.categoryId,
      accountId: expense.accountId ?? 0,
      paymentMethod: (expense.paymentMethod as PaymentMethod) ?? 'Others',
      date: expense.date,
      description: expense.description ?? '',
    },
    readOnly: expense.commitmentPaymentId !== null,
  };
}

export interface ExpenseFormProps {
  categories: Category[];
  accounts: Account[];
  defaults?: Partial<ExpenseFormValues> & {
    installment?: { months: number; monthlyRateBp: number };
  };
  submitLabel?: string;
  /** Resolve `false` when the save failed; any other result counts as success (haptic). */
  onSubmit(input: ExpenseInput): Promise<void | boolean>;
  submitting: boolean;
  onCancel(): void;
  onCreateCategory(name: string, icon: string): Promise<Category>;
  onDeleteCategory(id: number): Promise<void>;
}

export function ExpenseForm({
  categories,
  accounts,
  defaults,
  submitLabel = 'Save expense',
  onSubmit,
  submitting,
  onCreateCategory,
  onDeleteCategory,
}: ExpenseFormProps) {
  const { colors } = useTheme();
  const onKeyboardFocus = useKeyboardAwareFocus();

  const initialCategoryId =
    defaults?.categoryId ?? (categories.length > 0 ? categories[0]?.id : undefined);
  const initialAccountId =
    defaults?.accountId ?? (accounts.length > 0 ? accounts[0]?.id : undefined);

  const {
    control,
    handleSubmit,
    setValue,
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      amount: defaults?.amount ?? '0.00',
      description: defaults?.description ?? '',
      date: defaults?.date ?? todayLocal(),
      categoryId: initialCategoryId,
      accountId: initialAccountId,
      paymentMethod: defaults?.paymentMethod ?? 'Others',
    },
  });

  const watched = useWatch<ExpenseFormValues>({ control });
  const selectedAccount = accounts.find((a) => a.id === watched.accountId);
  const isCredit =
    selectedAccount?.type === 'credit_card' || selectedAccount?.type === 'paylater';
  const shades = accountShades(accounts);

  // Credit installment split state
  const [splitEnabled, setSplitEnabled] = useState<boolean>(
    defaults?.installment != null,
  );
  const [splitMonths, setSplitMonths] = useState<number>(
    defaults?.installment?.months ?? 3,
  );
  const [ratePercent, setRatePercent] = useState<number>(
    defaults?.installment?.monthlyRateBp ? defaults.installment.monthlyRateBp / 100 : 0,
  );

  // Category management state
  const [armedDelete, setArmedDelete] = useState<Category | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);

  // Amount input state & caret animation
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const [caretOpacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!focused || process.env.NODE_ENV === 'test') return;
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(caretOpacity, { toValue: 0, duration: 0, delay: 500, useNativeDriver: true }),
        Animated.timing(caretOpacity, { toValue: 1, duration: 0, delay: 500, useNativeDriver: true }),
      ]),
    );
    blink.start();
    return () => {
      blink.stop();
      caretOpacity.setValue(1);
    };
  }, [caretOpacity, focused]);

  const rawAmountStr = watched.amount ?? '0.00';
  const sen = senFromMoneyString(rawAmountStr);
  const absSen = Math.abs(sen);
  const ringgitStr = Math.floor(absSen / 100).toLocaleString('en-US');
  const centsStr = String(absSen % 100).padStart(2, '0');
  const amountDisplay = `${ringgitStr}.${centsStr}`;

  // Installment calculations
  let splitResult = {
    parts: [] as InstallmentPart[],
    totalPayableSen: 0,
    totalInterestSen: 0,
    monthlyPaymentSen: 0,
    lastPaymentSen: 0,
  };
  let principalSen = 0;
  try {
    principalSen = parseMoneyToSen(rawAmountStr);
  } catch {
    principalSen = 0;
  }
  if (principalSen > 0 && splitMonths > 0) {
    try {
      splitResult = splitInstallment(
        principalSen,
        splitMonths,
        Math.round(ratePercent * 100),
      );
    } catch {
      // Keep defaults
    }
  }
  const hasRemainder =
    splitResult.parts.length > 0 &&
    splitResult.lastPaymentSen !== splitResult.monthlyPaymentSen;

  let landingFootnote = 'Lands in next bills · last part absorbs rounding';
  try {
    const statementDay = selectedAccount?.statementDay ?? 20;
    const startCycle = billCycleForDate(watched.date || todayLocal(), statementDay);
    const endCycle = monthShift(startCycle.year, startCycle.month, splitMonths - 1);
    const startName = SHORT_MONTHS[startCycle.month - 1];
    const endName = SHORT_MONTHS[endCycle.month - 1];
    landingFootnote = `Lands in the ${startName} – ${endName} bills · last part absorbs rounding`;
  } catch {
    landingFootnote = 'Lands in next bills · last part absorbs rounding';
  }

  // Projected balance computation
  const effectiveAmountSen =
    isCredit && splitEnabled && splitResult.totalPayableSen > 0
      ? splitResult.totalPayableSen
      : sen;
  const projectedBalanceSen = selectedAccount
    ? selectedAccount.balanceSen + balanceEffectFor(selectedAccount, effectiveAmountSen)
    : null;
  const isOverdrawn = Boolean(
    selectedAccount && !isCredit && projectedBalanceSen !== null && projectedBalanceSen < 0,
  );
  const isDepleted = Boolean(
    selectedAccount &&
      !isCredit &&
      effectiveAmountSen > 0 &&
      projectedBalanceSen !== null &&
      projectedBalanceSen === 0,
  );

  const CORE_CATEGORY_ORDER = [
    'Food',
    'Groceries',
    'Transport',
    'Shopping',
    'Bills',
    'Health',
    'Entertainment',
    'Education',
    'Travel',
    'Gifts',
    'Debt / Repayment',
  ];

  const visibleCategories = [...categories]
    .filter((c) => c.name.toLowerCase() !== 'other')
    .sort((a, b) => {
      const aIdx = CORE_CATEGORY_ORDER.indexOf(a.name);
      const bIdx = CORE_CATEGORY_ORDER.indexOf(b.name);
      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      return a.id - b.id;
    });

  const onValid = (values: ExpenseFormValues) => {
    const amountSen = parseMoneyToSen(values.amount);
    const monthlyRateBp = Math.round(ratePercent * 100);
    const installment =
      isCredit && splitEnabled
        ? { months: splitMonths, monthlyRateBp }
        : undefined;

    const payload: ExpenseInput = {
      amountSen,
      categoryId: values.categoryId,
      accountId: values.accountId,
      date: values.date,
      description: values.description,
      paymentMethod: values.paymentMethod,
    };
    if (installment) {
      payload.installment = installment;
    }

    void Promise.resolve(onSubmit(payload)).then((ok) => {
      if (ok !== false) haptics.paymentSuccess();
    });
  };

  const todayIso = todayLocal();
  const yesterdayIso = yesterdayLocal();

  return (
    <View className="flex-1 gap-4" testID="expense-form">
      {/* 1. HERO AMOUNT CARD */}
      <Controller
        control={control}
        name="amount"
        render={({ field: { value, onChange }, fieldState: { error } }) => (
          <Card
            testID="money-input"
            className={cn(
              'items-center py-5 px-4 gap-2',
              focused && !error && 'border-primary',
              error && 'border-destructive',
            )}
            style={
              focused && !error
                ? { borderColor: colors.accent }
                : error
                  ? { borderColor: colors.danger }
                  : undefined
            }
          >
            <CardLabel>Amount</CardLabel>
            <Pressable
              onPress={() => inputRef.current?.focus()}
              className="flex-row items-baseline justify-center gap-1 mt-0.5 min-h-[52px]"
              accessibilityRole="button"
              accessibilityLabel={`Amount in ringgit, RM${amountDisplay}`}
            >
              <Text
                className="text-[22px] leading-7 font-sans-semibold tabular-nums text-muted-foreground"
                style={{
                  color: colors.textTertiary,
                  fontFamily: geistWeights.semiBold,
                  fontVariant: tabularNumsVariant,
                }}
              >
                RM
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                className={cn(
                  'text-[44px] leading-[52px] font-sans-bold tracking-tight tabular-nums',
                  sen === 0 ? 'text-muted-foreground' : 'text-foreground',
                )}
                style={{
                  color: sen === 0 ? colors.textSecondary : colors.text,
                  fontFamily: geistWeights.bold,
                  fontVariant: tabularNumsVariant,
                  letterSpacing: -0.88,
                }}
                testID="amount-display"
              >
                {amountDisplay}
              </Text>
              {focused ? (
                <Animated.View
                  style={{
                    width: 2.5,
                    height: 38,
                    marginLeft: 2,
                    borderRadius: 1.5,
                    backgroundColor: colors.accent,
                    opacity: caretOpacity,
                  }}
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  testID="amount-caret"
                />
              ) : null}
            </Pressable>

            {/* Hidden TextInput for POS typing */}
            <TextInput
              ref={inputRef}
              style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
              keyboardType="number-pad"
              inputMode="numeric"
              value={String(sen)}
              caretHidden
              autoFocus
              editable={!submitting}
              selection={{ start: String(sen).length, end: String(sen).length }}
              onChangeText={(text) => {
                haptics.keypadPress();
                onChange(formatSenInput(senFromInputText(sen, text)));
              }}
              onFocus={() => {
                setFocused(true);
                onKeyboardFocus();
              }}
              onBlur={() => setFocused(false)}
              accessibilityLabel="Amount in ringgit"
              testID="expense-form-amount"
            />

            {selectedAccount && projectedBalanceSen !== null ? (
              <Badge
                variant={isOverdrawn ? 'destructive' : isDepleted ? 'warning' : 'secondary'}
                icon={isOverdrawn ? 'alert-circle-outline' : 'wallet-outline'}
                className="self-center mt-1"
                label={`${selectedAccount.name}${isCredit ? ' owed' : ''}: ${formatSen(selectedAccount.balanceSen)} → ${formatSen(projectedBalanceSen)}`}
                testID="projected-balance-chip"
              />
            ) : null}

            {error ? (
              <Text
                className="text-xs leading-4 text-destructive text-center mt-1"
                style={{ color: colors.danger }}
              >
                {error.message}
              </Text>
            ) : null}
          </Card>
        )}
      />

      {/* 2. CATEGORY MATRIX */}
      <Controller
        control={control}
        name="categoryId"
        render={({ field: { value, onChange }, fieldState: { error } }) => (
          <View className="gap-2">
            <CardLabel className="px-0.5">Category</CardLabel>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingRight: 4 }}
              testID="category-matrix"
            >
              <View className="gap-2">
                {[0, 1].map((row) => (
                  <View key={row} className="flex-row gap-2">
                    {[...visibleCategories.map((c) => ({ kind: 'cat' as const, c })), { kind: 'add' as const }]
                      .filter((_, i) => i % 2 === row)
                      .map((entry) => {
                        if (entry.kind === 'add') {
                          return (
                            <CategoryChip
                              key="add"
                              label="+ Add"
                              dashed
                              icon="add-circle-outline"
                              onPress={() => setAddOpen(true)}
                              testID="expense-form-category-add"
                            />
                          );
                        }
                        const category = entry.c;
                        const isSelected = value === category.id;
                        const isProtected = category.name.trim().toLowerCase() === 'debt / repayment';
                        const armed = !isProtected && armedDelete?.id === category.id;
                        return (
                          <View key={category.id} className="relative">
                            <CategoryChip
                              label={category.name}
                              categoryId={category.id}
                              icon={category.icon}
                              selected={isSelected}
                              onPress={() => {
                                if (armed) {
                                  setArmedDelete(null);
                                  return;
                                }
                                haptics.categorySelect();
                                onChange(category.id);
                              }}
                              onLongPress={() => {
                                if (isProtected) return;
                                setArmedDelete(armed ? null : category);
                              }}
                              delayLongPress={450}
                              testID={`expense-form-category-${category.id}`}
                            />
                            {armed ? (
                              <Pressable
                                onPress={() => setConfirmDelete(category)}
                                className="absolute -top-1 -right-1 w-6 h-6 rounded-full items-center justify-center z-10 bg-destructive"
                                style={{ backgroundColor: colors.danger }}
                                accessibilityRole="button"
                                accessibilityLabel={`Delete ${category.name}`}
                                testID={`expense-form-category-delete-${category.id}`}
                              >
                                <Ionicons name="remove" size={14} color={colors.onAccent} />
                              </Pressable>
                            ) : null}
                          </View>
                        );
                      })}
                  </View>
                ))}
              </View>
            </ScrollView>
            {error ? (
              <Text className="text-xs leading-4 text-destructive" style={{ color: colors.danger }}>
                {error.message}
              </Text>
            ) : null}
          </View>
        )}
      />

      {/* 3. WALLET & PAYMENT METHOD CARD */}
      <Card className="p-4 gap-3.5">
        <Controller
          control={control}
          name="accountId"
          render={({ field: { value, onChange }, fieldState: { error } }) => (
            <View className="gap-2">
              <CardLabel>Paid with Wallet</CardLabel>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 8 }}
              >
                {accounts.map((acc) => {
                  const isSelected = value === acc.id;
                  return (
                    <OptionTile
                      key={acc.id}
                      name={acc.name}
                      kind={`${formatAccountKind(acc.type)} · ${formatSen(acc.balanceSen)}`}
                      accountType={acc.type as never}
                      shade={shades.get(acc.id)}
                      selected={isSelected}
                      onPress={() => {
                        haptics.categorySelect();
                        onChange(acc.id);
                      }}
                      style={{ minWidth: 160 }}
                      testID={`account-pill-${acc.id}`}
                    />
                  );
                })}
              </ScrollView>
              {error ? (
                <Text className="text-xs leading-4 text-destructive" style={{ color: colors.danger }}>
                  {error.message}
                </Text>
              ) : null}
            </View>
          )}
        />

        <View
          className="border-t border-border pt-3.5 gap-2"
          style={{ borderTopColor: colors.separator }}
        >
          <Controller
            control={control}
            name="paymentMethod"
            render={({ field: { value, onChange } }) => {
              const selectedMethod = value ?? 'Others';
              const target = accountHasDerivedBills(selectedAccount)
                ? null
                : resolvePaymentCommitment(watched.date || todayLocal(), selectedMethod);

              return (
                <View className="gap-2">
                  <CardLabel>Payment method</CardLabel>
                  <View
                    className="flex-row items-center rounded-xl border border-border bg-secondary p-1 gap-1"
                    style={{
                      backgroundColor: colors.segmentTrack,
                      borderColor: colors.separator,
                    }}
                  >
                    {PAYMENT_METHODS.map((method) => {
                      const isSelected = selectedMethod === method;
                      return (
                        <Pressable
                          key={method}
                          onPress={() => {
                            haptics.categorySelect();
                            onChange(method);
                          }}
                          className={cn(
                            'flex-1 min-h-[44px] items-center justify-center rounded-lg border px-2',
                            isSelected
                              ? 'bg-card border-border-strong'
                              : 'bg-transparent border-transparent',
                          )}
                          style={{
                            minHeight: 44,
                            backgroundColor: isSelected ? colors.segmentThumb : 'transparent',
                            borderColor: isSelected ? colors.separatorStrong : 'transparent',
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={method}
                          accessibilityState={{ selected: isSelected }}
                          testID={`payment-method-${method.replace(/\s+/g, '-')}`}
                        >
                          <Text
                            numberOfLines={1}
                            className={cn(
                              'text-[13px] leading-[18px] text-center',
                              isSelected
                                ? 'font-sans-semibold text-foreground'
                                : 'font-sans-medium text-muted-foreground',
                            )}
                            style={{
                              color: isSelected ? colors.text : colors.textSecondary,
                              fontFamily: isSelected ? geistWeights.semiBold : geistWeights.medium,
                            }}
                          >
                            {method}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {target ? (
                    <View
                      className="flex-row items-center gap-2.5 p-3 rounded-xl border border-primary/25 bg-primary/10 mt-1"
                      style={{
                        backgroundColor: colors.selectedBg,
                        borderColor: colors.accent,
                      }}
                      testID="payment-commitment-preview"
                    >
                      <Ionicons name="calendar-outline" size={16} color={colors.accent} />
                      <View className="flex-1 gap-0.5">
                        <Text
                          className="text-[13px] leading-[17px] font-sans-medium text-foreground"
                          style={{ color: colors.text, fontFamily: geistWeights.medium }}
                        >
                          Statement cutoff 21st · Routes to{' '}
                          <Text
                            className="font-sans-bold text-primary"
                            style={{ color: colors.accent, fontFamily: geistWeights.bold }}
                          >
                            {target.commitmentName}
                          </Text>
                        </Text>
                        <Text
                          className="text-xs leading-4 text-muted-foreground tabular-nums"
                          style={{ color: colors.textSecondary, fontVariant: tabularNumsVariant }}
                        >
                          Due {formatDisplayDate(target.dueDate)} · Adds RM {amountDisplay}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            }}
          />
        </View>
      </Card>

      {/* 4. CREDIT SPLIT BLOCK (Only when account is credit_card or paylater) */}
      {isCredit ? (
        <Card className="p-4 gap-3">
          <View className="flex-row items-center justify-between min-h-[48px] gap-3">
            <View className="flex-1 gap-0.5">
              <Text
                className="text-sm leading-[18px] font-sans-semibold text-foreground"
                style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
              >
                Split into months
              </Text>
              <Text
                className="text-xs leading-4 text-muted-foreground"
                style={{ color: colors.textTertiary }}
              >
                Each part lands in a later bill
              </Text>
            </View>
            <Switch
              value={splitEnabled}
              onValueChange={(val) => {
                haptics.categorySelect();
                setSplitEnabled(val);
              }}
              accessibilityLabel="Split into months"
              testID="split-switch"
            />
          </View>

          {splitEnabled ? (
            <View className="gap-3 pt-1">
              {/* Quick Month options: 3 / 6 / 12 mo */}
              <View className="flex-row gap-2">
                {[3, 6, 12].map((m) => {
                  const isSelected = splitMonths === m;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => {
                        haptics.categorySelect();
                        setSplitMonths(m);
                      }}
                      className={cn(
                        'flex-1 min-h-[44px] rounded-xl border items-center justify-center',
                        isSelected ? 'bg-primary border-primary' : 'bg-secondary border-border',
                      )}
                      style={{
                        minHeight: 44,
                        backgroundColor: isSelected ? colors.accent : colors.fillStrong,
                        borderColor: isSelected ? colors.accent : colors.separator,
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      testID={`split-months-${m}`}
                    >
                      <Text
                        className={cn(
                          'text-sm leading-[18px] font-sans-semibold',
                          isSelected ? 'text-primary-foreground' : 'text-foreground',
                        )}
                        style={{
                          color: isSelected ? colors.onAccent : colors.text,
                          fontFamily: geistWeights.semiBold,
                        }}
                      >
                        {m} mo
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Tenure Stepper (2–24m) */}
              <View className="flex-row items-center justify-between min-h-[44px] gap-2">
                <View className="flex-1 gap-0.5">
                  <Text
                    className="text-sm leading-[18px] font-sans-medium text-foreground"
                    style={{ color: colors.text, fontFamily: geistWeights.medium }}
                  >
                    Instalment tenure
                  </Text>
                  <Text
                    className="text-xs leading-4 text-muted-foreground"
                    style={{ color: colors.textTertiary }}
                  >
                    2 to 24 months
                  </Text>
                </View>
                <Stepper
                  value={splitMonths}
                  onChange={(val) => {
                    haptics.categorySelect();
                    setSplitMonths(Math.round(val));
                  }}
                  min={2}
                  max={24}
                  step={1}
                  formatValue={(v) => `${Math.round(v)} mo`}
                  testID="split-months-stepper"
                />
              </View>

              {/* Interest per month Stepper */}
              <View className="flex-row items-center justify-between min-h-[44px] gap-2">
                <View className="flex-1 gap-0.5">
                  <Text
                    className="text-sm leading-[18px] font-sans-medium text-foreground"
                    style={{ color: colors.text, fontFamily: geistWeights.medium }}
                  >
                    Interest per month
                  </Text>
                  <Text
                    className="text-xs leading-4 text-muted-foreground"
                    style={{ color: colors.textTertiary }}
                  >
                    On the price, added to each part
                  </Text>
                </View>
                <Stepper
                  value={ratePercent}
                  onChange={(val) => {
                    haptics.categorySelect();
                    setRatePercent(val);
                  }}
                  min={0}
                  max={5.0}
                  step={0.5}
                  testID="interest-stepper"
                />
              </View>

              {/* Summary Card */}
              <View
                className="border-t border-border pt-2.5 gap-1.5"
                style={{ borderTopColor: colors.separatorStrong }}
              >
                <View className="flex-row items-center justify-between">
                  <Text
                    className="text-sm leading-[18px] text-muted-foreground"
                    style={{ color: colors.textSecondary }}
                  >
                    Per month
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-sm leading-[18px] font-sans-semibold tabular-nums text-warning"
                    style={{
                      color: colors.emphasis,
                      fontFamily: geistWeights.semiBold,
                      fontVariant: tabularNumsVariant,
                    }}
                  >
                    {formatSen(splitResult.monthlyPaymentSen)}
                    {hasRemainder ? ` (last ${formatSen(splitResult.lastPaymentSen)})` : ''}
                  </Text>
                </View>

                <View className="flex-row items-center justify-between">
                  <Text
                    className="text-sm leading-[18px] text-muted-foreground"
                    style={{ color: colors.textSecondary }}
                  >
                    Total payable
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-sm leading-[18px] font-sans-semibold tabular-nums text-foreground"
                    style={{
                      color: colors.text,
                      fontFamily: geistWeights.semiBold,
                      fontVariant: tabularNumsVariant,
                    }}
                  >
                    {formatSen(splitResult.totalPayableSen)}
                  </Text>
                </View>

                <Text
                  className="text-xs leading-4 text-muted-foreground mt-0.5"
                  style={{ color: colors.textTertiary }}
                >
                  {landingFootnote}
                </Text>
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* 5. DATE & NOTE CARD */}
      <Card className="p-4 gap-3">
        <Controller
          control={control}
          name="date"
          render={({ field: { value, onChange } }) => (
            <View className="gap-2">
              <View className="flex-row items-center justify-between gap-2">
                <CardLabel>Date</CardLabel>
                <View className="flex-row items-center gap-1.5">
                  <Chip
                    label="Today"
                    selected={value === todayIso}
                    onPress={() => {
                      haptics.categorySelect();
                      onChange(todayIso);
                    }}
                    disabled={submitting}
                    testID="expense-form-date-today"
                  />
                  <Chip
                    label="Yesterday"
                    selected={value === yesterdayIso}
                    onPress={() => {
                      haptics.categorySelect();
                      onChange(yesterdayIso);
                    }}
                    disabled={submitting}
                    testID="expense-form-date-yesterday"
                  />
                </View>
              </View>

              <Pressable
                onPress={() => setDateOpen(true)}
                disabled={submitting}
                className="min-h-[48px] px-3.5 rounded-xl border border-border bg-secondary flex-row items-center justify-between"
                style={{
                  minHeight: 48,
                  backgroundColor: colors.fill,
                  borderColor: colors.separator,
                }}
                accessibilityRole="button"
                accessibilityLabel={`Date, ${formatDisplayDate(value)}, picked`}
                testID="expense-form-date"
              >
                <View className="flex-row items-center gap-2">
                  <Ionicons name="calendar-outline" size={16} color={colors.accent} />
                  <Text
                    numberOfLines={1}
                    className="text-sm leading-[18px] font-sans-medium text-foreground"
                    style={{
                      color: colors.text,
                      fontFamily: geistWeights.medium,
                    }}
                  >
                    {formatDisplayDate(value)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
              </Pressable>
            </View>
          )}
        />

        <Controller
          control={control}
          name="description"
          render={({ field: { value, onChange } }) => (
            <View className="gap-1.5">
              <CardLabel>Note</CardLabel>
              <Input
                value={value}
                onChangeText={onChange}
                placeholder="Optional (e.g. Nasi lemak, Grab ride)"
                editable={!submitting}
                onFocus={onKeyboardFocus}
                className="bg-secondary"
                style={{
                  color: colors.text,
                  backgroundColor: colors.fill,
                  borderColor: colors.separator,
                }}
                accessibilityLabel="Expense note"
                testID="expense-form-description"
              />
            </View>
          )}
        />
      </Card>

      {/* 6. PRIMARY SAVE BUTTON */}
      <View className="mt-auto pt-2 pb-4">
        <Button
          size="lg"
          label={submitLabel}
          onPress={handleSubmit(onValid)}
          busy={submitting}
          disabled={submitting}
          testID="expense-form-submit"
        />
      </View>

      {/* Calendar picker sheet */}
      <CalendarSheet
        visible={dateOpen}
        title="Select date"
        value={watched.date}
        onSelect={(iso) => {
          setValue('date', iso, { shouldValidate: true });
          setDateOpen(false);
        }}
        onCancel={() => setDateOpen(false)}
      />

      {/* Category add sheet */}
      <CategoryAddSheet
        visible={addOpen}
        onSave={async (name, icon) => {
          const created = await onCreateCategory(name, icon);
          setValue('categoryId', created.id, { shouldValidate: true });
          setAddOpen(false);
        }}
        onCancel={() => setAddOpen(false)}
      />

      {/* Category delete confirm sheet */}
      <ConfirmSheet
        visible={confirmDelete !== null}
        title="Delete category"
        message={
          confirmDelete ? `Delete "${confirmDelete.name}"? Existing expenses will not be deleted.` : ''
        }
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setDeleting(true);
          try {
            await onDeleteCategory(confirmDelete.id);
            if (watched.categoryId === confirmDelete.id) {
              const remaining = categories.filter((c) => c.id !== confirmDelete.id);
              if (remaining[0]) setValue('categoryId', remaining[0].id);
            }
            setConfirmDelete(null);
            setArmedDelete(null);
          } finally {
            setDeleting(false);
          }
        }}
        onCancel={() => setConfirmDelete(null)}
      />
    </View>
  );
}
