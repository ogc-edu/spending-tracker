/**
 * PayslipSheet (plan 022) — "Payslip received". The net pay is prefilled
 * from the plan and editable; below it, the split updates live (engine via
 * `draftSplit`) so the user sees exactly what each wallet will receive before
 * confirming. Confirm credits every wallet in one transaction (service).
 */
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { PaycheckPlanView } from '@/services/PayrollService';
import { draftSplit, lineInputOf } from '@/services/PayrollService';
import { formatSen, formatSenInput, parseMoneyToSen } from '@/utils/money';
import { geistWeights, spacing, tabularNumsVariant, typography, useTheme } from '@/theme';
import { MoneyInput } from './MoneyInput';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';

export interface PayslipSheetProps {
  visible: boolean;
  view: PaycheckPlanView;
  onConfirm(netPaySen: number): Promise<void>;
  onCancel(): void;
}

function safeSen(text: string): number {
  try {
    return parseMoneyToSen(text);
  } catch {
    return 0;
  }
}

export function PayslipSheet({ visible, view, onConfirm, onCancel }: PayslipSheetProps) {
  const { colors } = useTheme();
  const [amount, setAmount] = useState(() => formatSenInput(view.plan.netPaySen));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const netPaySen = safeSen(amount);
  const names = useMemo(() => {
    const map = new Map(view.lines.map((l) => [l.account.id, l.account.name]));
    if (view.leftoverAccount) map.set(view.leftoverAccount.id, view.leftoverAccount.name);
    return map;
  }, [view]);
  const split = useMemo(
    () =>
      draftSplit(
        netPaySen,
        view.lines.map((l) => lineInputOf(l.line)),
        view.leftoverAccount?.id ?? null,
      ),
    [netPaySen, view],
  );
  const overAllocated = split.leftoverSen < 0;

  const confirm = async () => {
    if (netPaySen <= 0) {
      setError('Enter the net pay you received');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onConfirm(netPaySen);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onCancel}
      title="Payslip received"
      titleTestID="payslip-title"
      cardTestID="payslip-sheet"
    >
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
        {view.plan.name} · net pay you received
      </Text>
      <MoneyInput
        value={amount}
        onChangeValue={(next) => {
          setAmount(next);
          setError(null);
        }}
        hasError={error !== null || overAllocated}
        editable={!saving}
        variant="hero"
        accessibilityLabel="Net pay in ringgit"
        testID="payslip-amount"
      />

      <View style={styles.list}>
        {split.credits.map((credit) => (
          <View key={credit.accountId} style={styles.row} testID={`payslip-credit-${credit.accountId}`}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {names.get(credit.accountId) ?? 'Account'}
              {credit.leftoverSen > 0 ? (
                <Text style={{ color: colors.textTertiary }}> · leftover</Text>
              ) : null}
            </Text>
            <Text style={[styles.money, { color: colors.text }]}>+{formatSen(credit.amountSen)}</Text>
          </View>
        ))}
        {!view.leftoverAccount && split.leftoverSen > 0 ? (
          <Text style={[styles.note, { color: colors.textTertiary }]}>
            {formatSen(split.leftoverSen)} stays unallocated.
          </Text>
        ) : null}
      </View>

      {overAllocated ? (
        <Text style={[styles.note, { color: colors.danger }]} testID="payslip-over">
          The fixed lines need {formatSen(-split.leftoverSen)} more than this pay.
        </Text>
      ) : null}
      {error ? (
        <Text style={[styles.note, { color: colors.danger }]} testID="payslip-error">
          {error}
        </Text>
      ) : null}

      <Button
        label="Add to wallets"
        variant="primary"
        busy={saving}
        disabled={saving || overAllocated || netPaySen <= 0}
        onPress={() => void confirm()}
        testID="payslip-confirm"
      />
      <Button label="Cancel" variant="secondary" disabled={saving} onPress={onCancel} testID="payslip-cancel" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  subtitle: { fontSize: typography.caption, fontFamily: geistWeights.regular, marginBottom: spacing.sm },
  list: { gap: spacing.sm, marginVertical: spacing.lg },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1, fontSize: typography.body, fontFamily: geistWeights.medium },
  money: { fontSize: typography.body, fontFamily: geistWeights.semiBold, fontVariant: tabularNumsVariant },
  note: { fontSize: typography.caption, fontFamily: geistWeights.regular, marginBottom: spacing.sm },
});
