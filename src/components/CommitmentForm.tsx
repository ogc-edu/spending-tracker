/**
 * CommitmentForm (plan 008 UI) — create/edit a commitment. React Hook Form + Zod.
 *
 * Three shapes (fixed XOR ongoing XOR one-time, D4):
 *   - Installments (fixed monthly): total + payment + start date (+ optional
 *     end date). The engine derives N = ceil(total/payment) slots, last
 *     absorbs the remainder.
 *   - Ongoing monthly (rent/subscription): payment + start date. Infinite
 *     series derived within any query window.
 *   - One-time: payment + due date. A single slot on the due date.
 *
 * The commitment TYPE selector is the semantic category (PRD COM-1:
 * credit-card repayment, installment, BNPL, …); the shape selector above is
 * separate. Money fields are decimal strings converted to sen via
 * parseMoneyToSen on submit; the Zod schema is the single source of form
 * validation and is exported so tests can `safeParse` it.
 */
import { useState } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { z } from 'zod';
import { COMMITMENT_TYPES, type CommitmentInput } from '@/repositories/types';
import { formatDDMMYYYY, isValidDateStr } from '@/utils/dates';
import { parseMoneyToSen } from '@/utils/money';
import { geistWeights, useTheme } from '@/theme';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Card, CardLabel } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useKeyboardAwareFocus } from '@/components/KeyboardAwareScrollView';
import { CalendarSheet } from './CalendarSheet';
import { COMMITMENT_TYPE_ICONS, COMMITMENT_TYPE_LABELS } from './commitmentMeta';

/** Matches parseMoneyToSen's MONEY_RE: whole ringgit, ≤2 decimal sen. */
const MONEY_RE = /^\d+(\.\d{1,2})?$/;

export const COMMITMENT_KINDS = ['fixed', 'ongoing', 'one_time'] as const;
export type CommitmentKind = (typeof COMMITMENT_KINDS)[number];

export const commitmentFormSchema = z
  .object({
    name: z
      .string({ error: 'Name required' })
      .trim()
      .min(1, 'Name required')
      .max(100, 'Name must be 100 characters or fewer'),
    type: z.enum(COMMITMENT_TYPES, { error: 'Choose a type' }),
    kind: z.enum(COMMITMENT_KINDS, { error: 'Choose a schedule' }),
    total: z.string({ error: 'Total required' }),
    payment: z.string({ error: 'Payment required' }),
    startDate: z.string(),
    endDate: z.string(),
    dueDate: z.string(),
  })
  .superRefine((values, ctx) => {
    /** Attach an issue only if the field doesn't already have one (zod v4 runs all checks). */
    const addIssue = (path: string, message: string) => {
      if (!ctx.issues.some((i) => i.path?.[0] === path)) {
        ctx.addIssue({ code: 'custom', path: [path], message });
      }
    };
    const asSen = (value: string): number | null => {
      try {
        return parseMoneyToSen(value);
      } catch {
        return null;
      }
    };

    // Payment is required for every shape.
    if (!MONEY_RE.test(values.payment)) {
      addIssue('payment', 'Enter a valid payment amount (up to 2 decimal places)');
    } else if ((asSen(values.payment) ?? 0) <= 0) {
      addIssue('payment', 'Payment must be greater than 0');
    }

    if (values.kind === 'fixed') {
      if (!MONEY_RE.test(values.total)) {
        addIssue('total', 'Enter a valid total (up to 2 decimal places)');
      } else if ((asSen(values.total) ?? 0) <= 0) {
        addIssue('total', 'Total must be greater than 0');
      }
    }

    if (values.kind === 'fixed' || values.kind === 'ongoing') {
      if (!values.startDate) {
        addIssue('startDate', 'Start date required');
      } else if (!isValidDateStr(values.startDate)) {
        addIssue('startDate', 'Enter a real start date (YYYY-MM-DD)');
      }
    }

    if (values.kind === 'fixed' && values.endDate) {
      if (!isValidDateStr(values.endDate)) {
        addIssue('endDate', 'Enter a real end date (YYYY-MM-DD)');
      } else if (values.startDate && values.endDate < values.startDate) {
        addIssue('endDate', 'End date must not be before the start date');
      }
    }

    if (values.kind === 'one_time') {
      if (!values.dueDate) {
        addIssue('dueDate', 'Due date required');
      } else if (!isValidDateStr(values.dueDate)) {
        addIssue('dueDate', 'Enter a real due date (YYYY-MM-DD)');
      }
    }
  });

export type CommitmentFormValues = z.infer<typeof commitmentFormSchema>;

export const KIND_LABELS: Record<CommitmentKind, string> = {
  fixed: 'Installments',
  ongoing: 'Ongoing monthly',
  one_time: 'One-time',
};

export interface CommitmentFormProps {
  submitLabel?: string;
  onSubmit(input: CommitmentInput): Promise<void>;
  submitting: boolean;
  onCancel(): void;
  /** Partial prefill — the edit screen maps the commitment row to form values. */
  defaults?: Partial<CommitmentFormValues>;
}

function buildInput(values: CommitmentFormValues): CommitmentInput {
  const paymentSen = parseMoneyToSen(values.payment);
  const monthly = values.kind !== 'one_time';
  return {
    name: values.name,
    type: values.type,
    totalSen: values.kind === 'fixed' ? parseMoneyToSen(values.total) : null,
    paymentSen,
    frequency: monthly ? 'monthly' : 'one_time',
    // The service re-derives anchors: monthly → startDate; one-time → dueDate.
    startDate: monthly ? values.startDate : values.dueDate,
    endDate: values.kind === 'fixed' && values.endDate ? values.endDate : null,
    dueDate: monthly ? values.startDate : values.dueDate,
  };
}

export function CommitmentForm({
  submitLabel = 'Add commitment',
  onSubmit,
  submitting,
  onCancel,
  defaults,
}: CommitmentFormProps) {
  const { colors } = useTheme();
  const onKeyboardFocus = useKeyboardAwareFocus();

  const { control, handleSubmit, getValues, setValue } = useForm<CommitmentFormValues>({
    resolver: zodResolver(commitmentFormSchema),
    defaultValues: {
      type: 'installment',
      kind: 'fixed',
      total: '',
      payment: '',
      startDate: '',
      endDate: '',
      dueDate: '',
      ...defaults,
    },
  });

  const watchedKind = useWatch({ control, name: 'kind' });

  /** The date field whose CalendarSheet is open (calendar pick, no typing → the keyboard never covers the input). */
  const [dateField, setDateField] = useState<'startDate' | 'endDate' | 'dueDate' | null>(null);

  const onValid = (values: CommitmentFormValues) => {
    void onSubmit(buildInput(values));
  };

  const renderField = (
    name: keyof CommitmentFormValues,
    label: string,
    props: { keyboardType?: 'decimal-pad' | 'default'; placeholder: string; optional?: boolean },
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
        <View className="gap-1.5">
          <Text
            className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
            style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
          >
            {label}
            {props.optional ? ' (optional)' : ''}
          </Text>
          <Input
            keyboardType={props.keyboardType ?? 'default'}
            placeholder={props.placeholder}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            onFocus={onKeyboardFocus}
            editable={!submitting}
            className={cn(error && 'border-destructive')}
            style={{
              backgroundColor: colors.fill,
              borderColor: error ? colors.danger : colors.separator,
              color: colors.text,
            }}
            testID={`commitment-form-${name}`}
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
  );

  /**
   * Calendar date field — a pressable row showing the picked date as
   * DD-MM-YYYY that opens the CalendarSheet. No TextInput: tapping opens
   * the calendar instead of the keyboard, so the soft keyboard can never
   * cover the field (plan 016 follow-up).
   */
  const renderDateField = (
    name: 'startDate' | 'endDate' | 'dueDate',
    label: string,
    props: { optional?: boolean; placeholder?: string },
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { value }, fieldState: { error } }) => {
        const minDate = name === 'endDate' && getValues('startDate') ? getValues('startDate') : undefined;
        return (
          <View className="gap-1.5">
            <Text
              className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
              style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
            >
              {label}
              {props.optional ? ' (optional)' : ''}
            </Text>
            <TouchableOpacity
              onPress={() => setDateField(name)}
              disabled={submitting}
              activeOpacity={0.75}
              className={cn(
                'min-h-[48px] flex-row items-center gap-2.5 rounded-xl border px-3.5 py-3',
                error ? 'border-destructive' : 'border-border',
              )}
              style={{
                backgroundColor: colors.fill,
                borderColor: error ? colors.danger : colors.separator,
              }}
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${value ? `${formatDDMMYYYY(value)}, picked` : 'not picked'}`}
              testID={`commitment-form-${name}`}
            >
              <Ionicons name="calendar-outline" size={18} color={colors.textTertiary} />
              <Text
                className="flex-1 text-sm leading-[18px] font-sans-medium"
                style={{
                  color: value ? colors.text : colors.textTertiary,
                  fontFamily: geistWeights.medium,
                }}
              >
                {value ? formatDDMMYYYY(value) : (props.placeholder ?? 'Select a date')}
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.textTertiary} />
            </TouchableOpacity>
            {minDate ? (
              <Text
                className="text-xs leading-4 text-muted-foreground"
                style={{ color: colors.textTertiary }}
              >
                Earliest: {formatDDMMYYYY(minDate)}
              </Text>
            ) : null}
            {error ? (
              <Text
                className="text-xs leading-4 font-sans-medium text-destructive"
                style={{ color: colors.danger, fontFamily: geistWeights.medium }}
              >
                {error.message}
              </Text>
            ) : null}
          </View>
        );
      }}
    />
  );

  const renderChips = (
    name: 'type' | 'kind',
    options: { value: string; label: string; icon?: string }[],
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange }, fieldState: { error } }) => (
        <View className="gap-2">
          <View className="flex-row flex-wrap gap-2">
            {options.map((option) => {
              const selected = value === option.value;
              return (
                <Chip
                  key={option.value}
                  label={option.label}
                  icon={option.icon as never}
                  selected={selected}
                  onPress={() => onChange(option.value)}
                  testID={`commitment-form-${name}-${option.value}`}
                />
              );
            })}
          </View>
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
  );

  return (
    <View className="gap-4" testID="commitment-form">
      {/* Schedule Kind */}
      <Card
        className="p-4 gap-3"
        style={{ backgroundColor: colors.surface, borderColor: colors.separator }}
      >
        <CardLabel>Schedule</CardLabel>
        {renderChips(
          'kind',
          COMMITMENT_KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] })),
        )}
      </Card>

      {/* Name & Type */}
      <Card
        className="p-4 gap-4"
        style={{ backgroundColor: colors.surface, borderColor: colors.separator }}
      >
        <CardLabel>Details</CardLabel>
        {renderField('name', 'Name', { placeholder: 'e.g. Phone installment' })}
        <View className="gap-1.5">
          <Text
            className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
            style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
          >
            Type
          </Text>
          {renderChips(
            'type',
            COMMITMENT_TYPES.map((t) => ({
              value: t,
              label: COMMITMENT_TYPE_LABELS[t],
              icon: COMMITMENT_TYPE_ICONS[t],
            })),
          )}
        </View>
      </Card>

      {/* Amounts */}
      <Card
        className="p-4 gap-4"
        style={{ backgroundColor: colors.surface, borderColor: colors.separator }}
      >
        <CardLabel>Amounts</CardLabel>
        {watchedKind === 'fixed'
          ? renderField('total', 'Total amount (RM)', {
              keyboardType: 'decimal-pad',
              placeholder: '0.00',
            })
          : null}
        {renderField('payment', 'Payment amount (RM)', {
          keyboardType: 'decimal-pad',
          placeholder: '0.00',
        })}
      </Card>

      {/* Dates */}
      <Card
        className="p-4 gap-4"
        style={{ backgroundColor: colors.surface, borderColor: colors.separator }}
      >
        <CardLabel>Dates</CardLabel>
        {watchedKind !== 'one_time'
          ? renderDateField('startDate', 'Start date', { placeholder: 'Select a date' })
          : null}
        {watchedKind === 'fixed'
          ? renderDateField('endDate', 'End date', {
              optional: true,
              placeholder: 'Optional — select a date',
            })
          : null}
        {watchedKind === 'one_time'
          ? renderDateField('dueDate', 'Due date', { placeholder: 'Select a date' })
          : null}
      </Card>

      {/* Actions */}
      <View className="flex-row items-center gap-3 mt-1">
        <Button
          variant="secondary"
          label="Cancel"
          flex
          onPress={onCancel}
          disabled={submitting}
          testID="commitment-form-cancel"
        />

        <Button
          variant="default"
          label={submitting ? 'Saving…' : submitLabel}
          flex
          className="flex-[2]"
          onPress={handleSubmit(onValid)}
          disabled={submitting}
          busy={submitting}
          testID="commitment-form-submit"
        />
      </View>

      <CalendarSheet
        // Remount per open so the mount-time anchor re-reads the current value.
        key={dateField ?? 'closed'}
        visible={dateField !== null}
        title={
          dateField === 'endDate'
            ? 'Select end date'
            : dateField === 'dueDate'
              ? 'Select due date'
              : 'Select start date'
        }
        value={
          dateField === 'endDate'
            ? getValues('endDate') || getValues('startDate') || null
            : dateField
              ? getValues(dateField)
              : null
        }
        minDate={
          dateField === 'endDate' && getValues('startDate') ? getValues('startDate') : undefined
        }
        onSelect={(iso) => {
          if (!dateField) return;
          setValue(dateField, iso, { shouldValidate: true });
          setDateField(null);
        }}
        onCancel={() => setDateField(null)}
      />
    </View>
  );
}
