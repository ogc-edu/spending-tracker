import React from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { View } from 'react-native';
import { z } from 'zod';
import type { Account } from '@/db/schema';
import { ACCOUNT_TYPES, type AccountInput, type AccountType } from '@/repositories/types';
import { parseMoneyToSen } from '@/utils/money';
import { ACCOUNT_TYPE_LABELS } from './accountMeta';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/input';
import { Stepper } from '@/components/ui/Stepper';
import { Text } from '@/components/ui/text';
import { geistWeights, tabularNumsVariant, useTheme } from '@/theme';

const MONEY_RE = /^\d+(\.\d{1,2})?$/;

export const accountFormSchema = z.object({
  name: z.string().trim().min(1, 'Name required'),
  type: z.enum(ACCOUNT_TYPES),
  initialBalance: z
    .string()
    .regex(MONEY_RE, 'Enter a valid amount (up to 2 decimal places)'),
  statementDay: z.number().int().min(1).max(31).optional().nullable(),
  dueDay: z.number().int().min(1).max(31).optional().nullable(),
});

export type AccountFormValues = z.infer<typeof accountFormSchema>;

export interface AccountFormProps {
  initialAccount?: Account | null;
  onSubmit: (input: AccountInput) => Promise<void>;
  submitting: boolean;
  onCancel: () => void;
  onDelete?: () => void;
  hideHeading?: boolean;
}

export function AccountForm({
  initialAccount,
  onSubmit,
  submitting,
  onCancel,
  onDelete,
  hideHeading = false,
}: AccountFormProps) {
  const { colors } = useTheme();

  const isEditing = Boolean(initialAccount);
  const initialType: AccountType = (initialAccount?.type as AccountType) ?? 'cash';
  const initialBalanceStr = initialAccount
    ? (initialAccount.balanceSen / 100).toFixed(2).replace(/\.00$/, '')
    : '0';

  const {
    control,
    handleSubmit,
    setValue,
  } = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema) as never,
    defaultValues: {
      name: initialAccount?.name ?? '',
      type: initialType,
      initialBalance: initialBalanceStr,
      statementDay: initialAccount?.statementDay ?? (initialType === 'paylater' ? 20 : 25),
      dueDay: initialAccount?.dueDay ?? (initialType === 'paylater' ? 31 : 15),
    },
  });

  const selectedType = useWatch({ control, name: 'type' });
  const isCredit = selectedType === 'credit_card' || selectedType === 'paylater';

  const onValid = (values: AccountFormValues) => {
    const initialBalanceSen = parseMoneyToSen(values.initialBalance);
    const statementDay = isCredit
      ? (values.statementDay ?? (values.type === 'paylater' ? 20 : 25))
      : null;
    const dueDay = isCredit
      ? (values.dueDay ?? (values.type === 'paylater' ? 31 : 15))
      : null;

    void onSubmit({
      name: values.name,
      type: values.type,
      initialBalanceSen,
      openingOwedSen: isCredit ? initialBalanceSen : 0,
      statementDay,
      dueDay,
    });
  };

  return (
    <View className="gap-4" testID="account-form">
      {!hideHeading ? (
        <Text
          className="text-base leading-[22px] font-sans-semibold text-foreground"
          style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
        >
          {isEditing ? 'Edit account' : 'Add account'}
        </Text>
      ) : null}

      {/* Name Field */}
      <Controller
        control={control}
        name="name"
        render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
          <View className="gap-1.5">
            <Text
              className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
              style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
            >
              Name
            </Text>
            <Input
              placeholder="e.g. Maybank, Wallet, SPayLater"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              editable={!submitting}
              style={error ? { borderColor: colors.danger } : undefined}
              testID="account-form-name"
            />
            {error ? (
              <Text
                className="text-xs leading-4 font-sans-medium text-destructive"
                style={{ color: colors.danger, fontFamily: geistWeights.medium }}
              >
                {error.message}
              </Text>
            ) : null}
          </View>
        )}
      />

      {/* Type Selector */}
      <Controller
        control={control}
        name="type"
        render={({ field: { value, onChange } }) => (
          <View className="gap-1.5">
            <Text
              className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
              style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
            >
              Type
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {ACCOUNT_TYPES.map((type) => {
                const selected = value === type;
                return (
                  <Chip
                    key={type}
                    label={ACCOUNT_TYPE_LABELS[type]}
                    selected={selected}
                    onPress={() => {
                      onChange(type);
                      if (type === 'paylater') {
                        setValue('statementDay', 20);
                        setValue('dueDay', 31);
                      } else if (type === 'credit_card') {
                        setValue('statementDay', 25);
                        setValue('dueDay', 15);
                      }
                    }}
                    testID={`account-form-type-${type}`}
                  />
                );
              })}
            </View>
          </View>
        )}
      />

      {/* Balance or Owed Now */}
      <Controller
        control={control}
        name="initialBalance"
        render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
          <View className="gap-1.5">
            <Text
              className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
              style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
            >
              {isCredit ? 'Owed now (RM)' : 'Initial balance (RM)'}
            </Text>
            <Input
              keyboardType="decimal-pad"
              placeholder="0.00"
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              editable={!submitting}
              style={[
                {
                  fontFamily: geistWeights.medium,
                  fontVariant: tabularNumsVariant,
                },
                error ? { borderColor: colors.danger } : undefined,
              ]}
              testID="account-form-balance"
            />
            {error ? (
              <Text
                className="text-xs leading-4 font-sans-medium text-destructive"
                style={{ color: colors.danger, fontFamily: geistWeights.medium }}
              >
                {error.message}
              </Text>
            ) : null}
          </View>
        )}
      />

      {/* Billing Cycle Steppers for Credit Accounts */}
      {isCredit ? (
        <View
          className="border-t border-border pt-3 gap-2.5"
          style={{ borderTopColor: colors.separator }}
        >
          <Text
            className="text-sm leading-[19px] font-sans-semibold text-foreground"
            style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
          >
            Billing cycle
          </Text>

          <Controller
            control={control}
            name="statementDay"
            render={({ field: { value, onChange } }) => (
              <View className="flex-row items-center justify-between py-1 gap-3">
                <View className="flex-1 min-w-0 gap-0.5">
                  <Text
                    className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
                    style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
                  >
                    Statement day
                  </Text>
                  <Text
                    className="text-[11px] leading-[15px] font-sans text-muted-foreground"
                    style={{ color: colors.textTertiary }}
                  >
                    Day of month bill closes
                  </Text>
                </View>
                <Stepper
                  value={value ?? 20}
                  onChange={(v) => onChange(Math.round(v))}
                  min={1}
                  max={31}
                  step={1}
                  formatValue={(v) => String(Math.round(v))}
                  testID="account-form-statement-day"
                />
              </View>
            )}
          />

          <Controller
            control={control}
            name="dueDay"
            render={({ field: { value, onChange } }) => (
              <View className="flex-row items-center justify-between py-1 gap-3">
                <View className="flex-1 min-w-0 gap-0.5">
                  <Text
                    className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
                    style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
                  >
                    Due day
                  </Text>
                  <Text
                    className="text-[11px] leading-[15px] font-sans text-muted-foreground"
                    style={{ color: colors.textTertiary }}
                  >
                    31 = end of month
                  </Text>
                </View>
                <Stepper
                  value={value ?? 31}
                  onChange={(v) => onChange(Math.round(v))}
                  min={1}
                  max={31}
                  step={1}
                  formatValue={(v) => (Math.round(v) === 31 ? '31 (end)' : String(Math.round(v)))}
                  testID="account-form-due-day"
                />
              </View>
            )}
          />
        </View>
      ) : null}

      {/* Actions */}
      <View className="gap-2.5 pt-1">
        <Button
          label={isEditing ? 'Save changes' : 'Add account'}
          variant="primary"
          busy={submitting}
          disabled={submitting}
          onPress={handleSubmit(onValid)}
          testID="account-form-submit"
        />
        <View className="flex-row items-center gap-2.5">
          <Button
            label="Cancel"
            variant="secondary"
            flex
            disabled={submitting}
            onPress={onCancel}
            testID="account-form-cancel"
          />
          {isEditing && onDelete ? (
            <Button
              label="Delete account"
              variant="destructive"
              flex
              disabled={submitting}
              onPress={onDelete}
              testID="account-form-delete"
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}
