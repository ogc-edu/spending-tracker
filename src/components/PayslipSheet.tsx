/**
 * PayslipSheet (plan 022) — "Payslip received". The net pay is prefilled
 * from the plan and editable; below it, the split updates live (engine via
 * `draftSplit`) so the user sees exactly what each wallet will receive before
 * confirming. Confirm credits every wallet in one transaction (service).
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { PaycheckPlanView } from '@/services/PayrollService';
import { draftSplit, lineInputOf } from '@/services/PayrollService';
import { formatSen, formatSenInput, parseMoneyToSen } from '@/utils/money';
import { accountShades } from '@/theme';
import { MoneyInput } from './MoneyInput';
import { AccountSwatch, type AccountCardType } from '@/components/ui/AccountSwatch';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/text';
import { haptics } from '@/utils/haptics';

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
  const [amount, setAmount] = useState(() => formatSenInput(view.plan.netPaySen));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const netPaySen = safeSen(amount);

  const accountMap = useMemo(() => {
    const map = new Map(view.lines.map((l) => [l.account.id, l.account]));
    if (view.leftoverAccount) map.set(view.leftoverAccount.id, view.leftoverAccount);
    return map;
  }, [view]);

  const shades = useMemo(
    () => accountShades(Array.from(accountMap.values())),
    [accountMap],
  );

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
      haptics.paymentSuccess();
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
      showClose
      titleTestID="payslip-title"
      cardTestID="payslip-sheet"
    >
      <Text
        className="text-xs leading-4 font-sans text-muted-foreground mb-3"
      >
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

      <Card
        className="bg-secondary/60 border-border rounded-2xl p-4 gap-2.5 my-4"
      >
        {split.credits.map((credit) => {
          const acc = accountMap.get(credit.accountId);
          return (
            <View
              key={credit.accountId}
              className="flex-row items-center justify-between gap-2.5"
              testID={`payslip-credit-${credit.accountId}`}
            >
              {acc ? (
                <AccountSwatch
                  accountType={acc.type as AccountCardType}
                  shade={shades.get(acc.id)}
                />
              ) : null}
              <Text
                className="flex-1 text-sm font-sans-medium text-foreground"
                numberOfLines={1}
              >
                {acc?.name ?? 'Account'}
                {credit.leftoverSen > 0 ? (
                  <Text
                    className="text-xs font-sans text-muted-foreground"
                  >
                    {' '}
                    · leftover
                  </Text>
                ) : null}
              </Text>
              <Text
                className="text-sm font-sans-semibold text-primary tabular-nums"
              >
                +{formatSen(credit.amountSen)}
              </Text>
            </View>
          );
        })}

        {!view.leftoverAccount && split.leftoverSen > 0 ? (
          <Text
            className="text-xs leading-4 font-sans text-muted-foreground"
          >
            {formatSen(split.leftoverSen)} stays unallocated.
          </Text>
        ) : null}
      </Card>

      {overAllocated ? (
        <Text
          className="text-xs leading-4 font-sans-medium text-destructive mb-3"
          testID="payslip-over"
        >
          The fixed lines need {formatSen(-split.leftoverSen)} more than this pay.
        </Text>
      ) : null}

      {error ? (
        <Text
          className="text-xs leading-4 font-sans-medium text-destructive mb-3"
          testID="payslip-error"
        >
          {error}
        </Text>
      ) : null}

      <View className="gap-2.5">
        <Button
          label="Add to wallets"
          variant="primary"
          busy={saving}
          disabled={saving || overAllocated || netPaySen <= 0}
          onPress={() => void confirm()}
          testID="payslip-confirm"
        />
        <Button
          label="Cancel"
          variant="secondary"
          disabled={saving}
          onPress={onCancel}
          testID="payslip-cancel"
        />
      </View>
    </Sheet>
  );
}
