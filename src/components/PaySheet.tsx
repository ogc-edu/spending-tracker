import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Account } from '@/db/schema';
import { CreditBillService } from '@/services/CreditBillService';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { OptionTile } from '@/components/ui/OptionTile';
import { type AccountCardType } from '@/components/ui/AccountSwatch';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/text';
import { MoneyInput } from '@/components/MoneyInput';
import { useToast } from '@/components/ToastProvider';
import { accountShades, geistWeights, tabularNumsVariant, useTheme } from '@/theme';
import { formatSen, formatSenInput, parseMoneyToSen } from '@/utils/money';
import { todayLocal } from '@/utils/dates';
import { haptics } from '@/utils/haptics';

export interface PaySheetAccount {
  id: number;
  name: string;
  type: string;
}

export interface PaySheetBill {
  year: number;
  month: number;
  label: string;
  outstandingSen: number;
}

export interface PaySheetProps {
  visible: boolean;
  onClose: () => void;
  account: PaySheetAccount | null;
  bill: PaySheetBill | null;
  sourceAccounts: Account[];
  creditBillService?: CreditBillService;
  onPaySuccess?: () => void;
  testID?: string;
}

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function PaySheet({
  visible,
  onClose,
  account,
  bill,
  sourceAccounts,
  creditBillService,
  onPaySuccess,
  testID,
}: PaySheetProps) {
  const { colors } = useTheme();
  const toast = useToast();

  const shades = accountShades(sourceAccounts);
  const nonCreditSources = sourceAccounts.filter(
    (a) => a.type === 'bank' || a.type === 'cash' || a.type === 'ewallet',
  );

  const [selectedSourceId, setSelectedSourceId] = useState<number | null>(
    () => nonCreditSources[0]?.id ?? null,
  );
  const [isEditing, setIsEditing] = useState(false);
  const [amountString, setAmountString] = useState(() =>
    bill ? formatSenInput(bill.outstandingSen) : '',
  );
  const [submitting, setSubmitting] = useState(false);

  // Sync state on open / bill change
  useEffect(() => {
    if (visible && bill) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAmountString(formatSenInput(bill.outstandingSen));
      setIsEditing(false);
      if (nonCreditSources.length > 0) {
        setSelectedSourceId(nonCreditSources[0]!.id);
      } else {
        setSelectedSourceId(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, bill]);

  if (!account || !bill) return null;

  let amountSen = 0;
  try {
    amountSen = parseMoneyToSen(amountString || '0');
  } catch {
    amountSen = 0;
  }

  const exceedsOutstanding = amountSen > bill.outstandingSen;
  const canPay =
    !submitting &&
    selectedSourceId !== null &&
    amountSen > 0 &&
    !exceedsOutstanding &&
    creditBillService != null;

  const handlePay = async () => {
    if (!canPay || !selectedSourceId || !creditBillService) return;
    setSubmitting(true);
    try {
      await creditBillService.payBill({
        accountId: account.id,
        billYear: bill.year,
        billMonth: bill.month,
        amountSen,
        fromAccountId: selectedSourceId,
        paidDate: todayLocal(),
      });
      haptics.paymentSuccess();
      toast.show('Bill paid');
      onPaySuccess?.();
      onClose();
    } catch (error: unknown) {
      toast.show(`Could not pay bill: ${errMsg(error)}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      cardTestID={testID ?? 'pay-sheet'}
    >
      <View className="gap-4">
        {/* Caption */}
        <Text
          numberOfLines={1}
          className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
          style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
          testID="pay-sheet-caption"
        >
          {account.name} · {bill.label}
        </Text>

        {/* Amount */}
        <Card
          className="p-4 gap-2"
          style={{
            backgroundColor: colors.fill,
            borderColor: exceedsOutstanding ? colors.danger : colors.separator,
          }}
        >
          {isEditing ? (
            <View className="gap-1.5">
              <MoneyInput
                value={amountString}
                onChangeValue={(next) => setAmountString(next)}
                autoFocus
                hasError={exceedsOutstanding}
                testID="pay-sheet-money-input"
              />
              {exceedsOutstanding ? (
                <Text
                  className="text-xs leading-4 font-sans-medium text-destructive"
                  style={{ color: colors.danger, fontFamily: geistWeights.medium }}
                >
                  Amount cannot exceed bill total ({formatSen(bill.outstandingSen)})
                </Text>
              ) : null}
            </View>
          ) : (
            <Pressable
              onPress={() => setIsEditing(true)}
              accessibilityRole="button"
              accessibilityLabel={`Amount to pay: ${formatSen(amountSen)}. Tap to edit.`}
              testID="pay-sheet-amount-tap"
              className="min-h-[44px] flex-row items-center justify-between gap-2"
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                className="flex-1 text-[34px] leading-10 font-sans-bold tracking-tight tabular-nums text-foreground"
                style={{
                  color: colors.text,
                  fontFamily: geistWeights.bold,
                  fontVariant: tabularNumsVariant,
                }}
                testID="pay-sheet-amount"
              >
                {formatSen(amountSen)}
              </Text>
              <View
                className="flex-row items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1"
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.separator,
                }}
              >
                <Ionicons name="pencil-outline" size={13} color={colors.textSecondary} />
                <Text
                  className="text-xs leading-4 font-sans-medium text-muted-foreground"
                  style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
                >
                  Edit
                </Text>
              </View>
            </Pressable>
          )}
        </Card>

        {/* Explanation */}
        <Text
          className="text-xs leading-4 text-muted-foreground"
          style={{ color: colors.textTertiary }}
        >
          Moves money from your account to {account.name}. No new expense — the purchases were already counted.
        </Text>

        {/* Pay From section */}
        <View className="gap-2">
          <Text
            className="text-xs leading-4 font-sans-semibold uppercase tracking-wider text-muted-foreground"
            style={{ color: colors.textSecondary, fontFamily: geistWeights.semiBold }}
          >
            Pay from
          </Text>

          <View className="flex-row flex-wrap gap-2">
            {nonCreditSources.length === 0 ? (
              <Text
                className="text-[13px] leading-[18px] text-muted-foreground"
                style={{ color: colors.textTertiary }}
              >
                No bank, cash, or e-wallet account available.
              </Text>
            ) : (
              nonCreditSources.map((src) => (
                <View key={src.id} className="flex-1 min-w-[140px]">
                  <OptionTile
                    name={src.name}
                    kind={formatSen(src.balanceSen)}
                    accountType={src.type as AccountCardType}
                    shade={shades.get(src.id)}
                    selected={selectedSourceId === src.id}
                    onPress={() => setSelectedSourceId(src.id)}
                    testID={`pay-from-account-${src.id}`}
                  />
                </View>
              ))
            )}
          </View>
        </View>

        {/* Buttons row */}
        <View className="flex-row items-center gap-2.5 mt-2">
          <Button
            variant="secondary"
            label="Cancel"
            flex
            onPress={onClose}
            disabled={submitting}
            accessibilityLabel="Cancel"
            testID="pay-sheet-cancel"
          />

          <Button
            variant="default"
            label={submitting ? 'Paying...' : `Pay ${formatSen(amountSen)}`}
            flex
            className="flex-[2]"
            onPress={handlePay}
            disabled={!canPay}
            busy={submitting}
            accessibilityLabel={`Pay ${formatSen(amountSen)}`}
            testID="pay-sheet-confirm"
          />
        </View>
      </View>
    </Sheet>
  );
}
