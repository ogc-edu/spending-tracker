import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { CommitmentPayment } from '@/db/schema';
import type { ScheduledPayment } from '@/engine/commitments';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { formatDayLabel } from '@/utils/dates';
import { formatSen, spokenMoneyLabel } from '@/utils/money';
import { geistWeights, tabularNumsVariant, useTheme } from '@/theme';

export interface ScheduleRowProps {
  slot: ScheduledPayment;
  /** Paid record when this slot has been paid (null = upcoming). */
  payment?: CommitmentPayment;
  /** Display name of the paying account (from the linked expense). */
  accountName?: string;
  /** dueDate is in the past (UI-side flag — the engine never knows "today"). */
  overdue: boolean;
  /** Mark-paid is enabled only for active, non-cancelled, non-archived commitments. */
  canMarkPaid: boolean;
  busy: boolean;
  onMarkPaid(slot: ScheduledPayment): void;
  onUnPay(payment: CommitmentPayment): void;
  /** Render as a divided row inside a parent grouped Card instead of a standalone Card. */
  grouped?: boolean;
  /** Last row of a grouped Card (no bottom divider). */
  isLast?: boolean;
}

interface ShellProps {
  grouped: boolean;
  isLast: boolean;
  danger: boolean;
  testID: string;
  children: React.ReactNode;
}

function RowShell({ grouped, isLast, danger, testID, children }: ShellProps) {
  const { colors } = useTheme();
  if (grouped) {
    return (
      <View
        className={cn(
          'p-3.5 flex-row items-center gap-3',
          danger && 'bg-destructive/10',
        )}
        style={
          isLast ? undefined : { borderBottomColor: colors.separator, borderBottomWidth: 1 }
        }
        testID={testID}
      >
        {children}
      </View>
    );
  }
  return (
    <Card
      tone={danger ? 'danger' : 'plain'}
      className="p-3.5 mb-2.5 flex-row items-center gap-3"
      style={{
        backgroundColor: colors.surface,
        borderColor: danger ? colors.danger : colors.separator,
      }}
      testID={testID}
    >
      {children}
    </Card>
  );
}

export function ScheduleRow({
  slot,
  payment,
  accountName,
  overdue,
  canMarkPaid,
  busy,
  onMarkPaid,
  onUnPay,
  grouped = false,
  isLast = false,
}: ScheduleRowProps) {
  const { colors } = useTheme();

  if (payment) {
    return (
      <RowShell grouped={grouped} isLast={isLast} danger={false} testID="schedule-row-paid">
        <View
          className="w-9 h-9 rounded-full items-center justify-center border border-primary/25 bg-primary/15"
          style={{ backgroundColor: colors.selectedBg, borderColor: colors.accent }}
        >
          <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
        </View>

        <View className="flex-1 min-w-0 gap-0.5">
          <View className="flex-row items-center gap-2">
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              accessibilityLabel={`Payment, ${spokenMoneyLabel(payment.amountSen)}`}
              className="text-[15px] leading-5 font-sans-bold tabular-nums text-foreground"
              style={{
                color: colors.text,
                fontFamily: geistWeights.bold,
                fontVariant: tabularNumsVariant,
              }}
            >
              {formatSen(payment.amountSen)}
            </Text>
            <Badge variant="success" label="Paid" className="px-2 py-0" />
          </View>
          <Text
            numberOfLines={1}
            className="text-xs leading-4 text-muted-foreground"
            style={{ color: colors.textTertiary }}
          >
            {formatDayLabel(payment.dueDate)} · paid {formatDayLabel(payment.paidDate ?? payment.dueDate)}
            {accountName ? ` · ${accountName}` : ''}
          </Text>
        </View>

        <Button
          variant="outline"
          size="sm"
          onPress={() => onUnPay(payment)}
          disabled={busy}
          accessibilityLabel="Un-pay"
          testID="schedule-row-unpay"
          className="min-h-[44px] px-3 rounded-xl border-destructive/40"
          style={{ borderColor: colors.danger }}
        >
          <View className="flex-row items-center gap-1">
            <Ionicons name="arrow-undo-outline" size={14} color={colors.danger} />
            <Text
              className="text-xs leading-4 font-sans-bold text-destructive"
              style={{ color: colors.danger, fontFamily: geistWeights.bold }}
            >
              Un-pay
            </Text>
          </View>
        </Button>
      </RowShell>
    );
  }

  return (
    <RowShell grouped={grouped} isLast={isLast} danger={overdue} testID="schedule-row-upcoming">
      <View
        className={cn(
          'w-9 h-9 rounded-full items-center justify-center border',
          overdue ? 'bg-destructive/15 border-destructive/30' : 'bg-secondary border-border',
        )}
        style={{
          backgroundColor: colors.fill,
          borderColor: overdue ? colors.danger : colors.separator,
        }}
      >
        <Ionicons
          name="calendar-outline"
          size={18}
          color={overdue ? colors.danger : colors.textSecondary}
        />
      </View>

      <View className="flex-1 min-w-0 gap-1">
        <View className="flex-row items-center gap-2">
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            accessibilityLabel={`Payment, ${spokenMoneyLabel(slot.amountSen)}`}
            className="text-[15px] leading-5 font-sans-bold tabular-nums text-foreground"
            style={{
              color: colors.text,
              fontFamily: geistWeights.bold,
              fontVariant: tabularNumsVariant,
            }}
          >
            {formatSen(slot.amountSen)}
          </Text>
          <Text
            numberOfLines={1}
            className={cn(
              'text-xs leading-4',
              overdue ? 'font-sans-bold text-destructive' : 'font-sans-semibold text-muted-foreground',
            )}
            style={{
              color: overdue ? colors.danger : colors.textSecondary,
              fontFamily: overdue ? geistWeights.bold : geistWeights.semiBold,
            }}
          >
            {formatDayLabel(slot.dueDate)}
          </Text>
        </View>

        {overdue ? (
          <Badge variant="destructive" label="Overdue" className="px-2 py-0" testID="schedule-row-overdue" />
        ) : null}
      </View>

      <Button
        variant="default"
        size="sm"
        onPress={() => onMarkPaid(slot)}
        disabled={busy || !canMarkPaid}
        accessibilityLabel="Mark paid"
        testID="mark-paid-button"
        className="min-h-[44px] px-3.5 rounded-xl"
      >
        <View testID="schedule-row-mark-paid" className="flex-row items-center gap-1">
          <Ionicons name="checkmark" size={14} color={colors.onAccent} />
          <Text
            className="text-xs leading-4 font-sans-bold"
            style={{ color: colors.onAccent, fontFamily: geistWeights.bold }}
          >
            Mark paid
          </Text>
        </View>
      </Button>
    </RowShell>
  );
}
