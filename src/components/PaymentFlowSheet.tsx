import React, { useState } from 'react';
import { View } from 'react-native';
import type { Account } from '@/db/schema';
import type { ScheduledPayment } from '@/engine/commitments';
import type { AccountType } from '@/repositories/types';
import { ACCOUNT_TYPE_LABELS } from './accountMeta';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { OptionTile } from '@/components/ui/OptionTile';
import type { AccountCardType } from '@/components/ui/AccountSwatch';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/text';
import { formatDayLabel } from '@/utils/dates';
import { accountShades, geistWeights, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

export interface PaymentFlowSheetProps {
  visible: boolean;
  slot: ScheduledPayment;
  accounts: Account[];
  /** Prefill: last-used account id from uiStore when present in `accounts`. */
  initialAccountId: number | null;
  busy: boolean;
  onConfirm(accountId: number | null): void;
  onCancel(): void;
}

export function PaymentFlowSheet({
  visible,
  slot,
  accounts,
  initialAccountId,
  busy,
  onConfirm,
  onCancel,
}: PaymentFlowSheetProps) {
  const { colors } = useTheme();
  const [selectedId, setSelectedId] = useState<number | null>(initialAccountId);
  const [prevVisible, setPrevVisible] = useState(visible);

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) setSelectedId(initialAccountId);
  }

  const shades = accountShades(accounts);

  return (
    <Sheet
      visible={visible}
      onClose={onCancel}
      title="Mark payment paid"
      cardTestID="payment-flow-sheet"
    >
      <View className="gap-4">
        <Card
          className="p-4 gap-1"
          style={{
            backgroundColor: colors.fill,
            borderColor: colors.separator,
          }}
        >
          <Money amountInSen={slot.amountSen} size="L" />
          <Text
            className="text-sm leading-[18px] text-muted-foreground"
            style={{ color: colors.textSecondary }}
          >
            Due {formatDayLabel(slot.dueDate)}
          </Text>
        </Card>

        <View className="gap-1.5">
          <Text
            className="text-sm leading-[18px] font-sans-semibold text-foreground"
            style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
          >
            Pay from account (optional)
          </Text>
          <Text
            className="text-xs leading-4 text-muted-foreground"
            style={{ color: colors.textTertiary }}
          >
            No account = no balance change. Credit cards count as owed.
          </Text>
        </View>

        <View className="flex-row flex-wrap gap-2">
          {accounts.map((account) => (
            <View key={account.id} className="flex-1 min-w-[140px]">
              <OptionTile
                name={account.name}
                kind={ACCOUNT_TYPE_LABELS[account.type as AccountType]}
                accountType={account.type as AccountCardType}
                shade={shades.get(account.id)}
                selected={selectedId === account.id}
                onPress={() => setSelectedId(account.id)}
                testID={`payment-flow-account-${account.id}`}
              />
            </View>
          ))}

          <View className="flex-1 min-w-[140px]">
            <OptionTile
              name="No account"
              kind="No balance change"
              swatchColor={colors.fillStrong}
              selected={selectedId === null}
              onPress={() => setSelectedId(null)}
              testID="payment-flow-account-none"
            />
          </View>
        </View>

        <View className="flex-row items-center gap-2.5 mt-2">
          <Button
            variant="secondary"
            label="Cancel"
            flex
            onPress={onCancel}
            disabled={busy}
            accessibilityLabel="Cancel"
            testID="payment-flow-cancel"
          />

          <Button
            variant="default"
            icon="checkmark"
            label="Mark paid"
            flex
            className="flex-[2]"
            onPress={() => {
              haptics.paymentSuccess();
              onConfirm(selectedId);
            }}
            disabled={busy}
            busy={busy}
            accessibilityLabel="Mark paid"
            testID="payment-flow-confirm"
          />
        </View>
      </View>
    </Sheet>
  );
}
