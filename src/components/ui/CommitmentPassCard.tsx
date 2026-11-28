import React from 'react';
import { TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AccountSwatch, type AccountCardType } from '@/components/ui/AccountSwatch';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Money } from '@/components/ui/Money';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import {
  accountCardColor,
  geistWeights,
  tabularNumsVariant,
  useTheme,
} from '@/theme';

export interface CreditBillItem {
  id: string;
  title: string;
  meta: string;
  amountText: string;
  status: 'unpaid' | 'paid' | 'open';
  badge?: {
    label: string;
    variant?: BadgeVariant;
  };
}

export interface CommitmentPassBadge {
  label: string;
  variant?: BadgeVariant;
}

/** Statement-cycle pass for a credit card / PayLater account, with its bills. */
export interface AccountPassProps {
  variant?: 'account';
  account: {
    name: string;
    type: AccountCardType;
    /** Shade within the type's family — from `accountShades()`. */
    shade?: number;
    cycleText?: string;
    owedText: string;
  };
  bills: readonly CreditBillItem[] | CreditBillItem[];
  onPay?: (billId: string) => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Pass for a loan / subscription / one-time commitment. */
export interface CommitmentItemPassProps {
  variant: 'commitment';
  title: string;
  /** Ionicons name of the commitment's category/type icon. */
  icon: keyof typeof Ionicons.glyphMap;
  /** Secondary line, e.g. "Due 4 Dec". */
  dueText: string;
  /** Muted suffix after the due text, e.g. the type label. */
  typeLabel?: string;
  amountSen: number;
  /** Countdown pill: Overdue / Due in 4d / Paid. */
  badge: CommitmentPassBadge;
  state?: 'normal' | 'overdue' | 'settled';
  /** Amortization bar for fixed-term loans ("X of Y months"). */
  progress?: {
    /** 0–100 */
    percent: number;
    caption: string;
    trailing?: string;
  };
  /** Inline Pay (subscriptions). Hidden when settled. */
  onPay?: () => void;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Pressable root. */
  testID?: string;
  /** The Card itself (kind-specific id). */
  cardTestID?: string;
  nameTestID?: string;
  dueTestID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export type CommitmentPassCardProps = AccountPassProps | CommitmentItemPassProps;

const ACCOUNT_TYPE_BADGE: Record<AccountCardType, string> = {
  bank: 'Bank',
  cash: 'Cash',
  ewallet: 'E-wallet',
  credit_card: 'Credit',
  paylater: 'Pay later',
};

export function CommitmentPassCard(props: CommitmentPassCardProps) {
  if (props.variant === 'commitment') return <CommitmentItemPass {...props} />;
  return <AccountPass {...props} />;
}

function AccountPass({
  account,
  bills,
  onPay,
  className,
  style,
  testID,
}: AccountPassProps) {
  const { scheme, colors } = useTheme();
  const accentColor = accountCardColor(account.type, scheme, account.shade ?? 0);
  const typeLabel = ACCOUNT_TYPE_BADGE[account.type] ?? 'Credit';

  return (
    <Card
      className={cn('p-0 overflow-hidden', className)}
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: colors.separator,
        },
        style,
      ]}
      testID={testID}
    >
      {/* Colored digital-pass top accent bar */}
      <View
        className="h-[3px] w-full"
        style={{ backgroundColor: accentColor }}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />

      {/* Header */}
      <View className="px-4 pt-3.5 pb-3 flex-row items-start justify-between gap-3">
        <View className="flex-1 min-w-0 gap-1">
          <View className="flex-row items-center gap-2 min-w-0">
            <AccountSwatch
              accountType={account.type}
              shade={account.shade ?? 0}
              variant="settings"
            />
            <Text
              numberOfLines={1}
              className="shrink text-[15px] leading-5 font-sans-semibold text-foreground"
              style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
            >
              {account.name}
            </Text>
            <Badge
              variant="secondary"
              label={typeLabel}
              className="px-2 py-0"
            />
          </View>

          {account.cycleText ? (
            <Text
              numberOfLines={1}
              className="text-xs leading-4 font-sans text-muted-foreground"
              style={{ color: colors.textSecondary }}
            >
              {account.cycleText}
            </Text>
          ) : null}
        </View>

        <View className="items-end">
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            className="text-[17px] leading-[22px] font-sans-bold tabular-nums text-foreground"
            style={{
              color: colors.text,
              fontFamily: geistWeights.bold,
              fontVariant: tabularNumsVariant,
            }}
          >
            {account.owedText}
          </Text>
          <Text
            numberOfLines={1}
            className="text-xs leading-4 font-sans text-muted-foreground mt-0.5"
            style={{ color: colors.textTertiary }}
          >
            Owed
          </Text>
        </View>
      </View>

      {/* Bill Rows */}
      <View>
        {bills.map((bill) => (
          <View
            key={bill.id}
            className="min-h-[60px] px-4 py-2.5 border-t border-border flex-row items-center gap-3"
            style={{ borderTopColor: colors.separator, borderTopWidth: 1 }}
          >
            <View className="flex-1 min-w-0 justify-center gap-1">
              <View className="flex-row items-center gap-2 min-w-0">
                <Text
                  numberOfLines={1}
                  className="shrink text-sm leading-[18px] font-sans-semibold text-foreground"
                  style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
                >
                  {bill.title}
                </Text>
                {bill.badge && bill.status !== 'paid' ? (
                  <Badge
                    variant={bill.badge.variant ?? 'secondary'}
                    label={bill.badge.label}
                    className="px-2 py-0"
                  />
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                className="text-xs leading-4 font-sans text-muted-foreground"
                style={{ color: colors.textSecondary }}
              >
                {bill.meta}
              </Text>
            </View>

            <View className="flex-row items-center gap-2.5">
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                className="text-[15px] leading-5 font-sans-semibold tabular-nums text-foreground"
                style={{
                  color: colors.text,
                  fontFamily: geistWeights.semiBold,
                  fontVariant: tabularNumsVariant,
                }}
              >
                {bill.amountText}
              </Text>

              {bill.status === 'unpaid' ? (
                <Button
                  variant="default"
                  size="sm"
                  label="Pay"
                  onPress={() => onPay?.(bill.id)}
                  accessibilityLabel={`Pay ${bill.title}`}
                  testID={testID ? `${testID}-pay-${bill.id}` : undefined}
                  className="min-h-[44px] min-w-[64px] px-4 rounded-xl"
                />
              ) : bill.status === 'paid' ? (
                <Badge variant="success" label="Paid" />
              ) : null}
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

function CommitmentItemPass({
  title,
  icon,
  dueText,
  typeLabel,
  amountSen,
  badge,
  state = 'normal',
  progress,
  onPay,
  onPress,
  accessibilityLabel,
  testID,
  cardTestID,
  nameTestID,
  dueTestID,
  className,
  style,
}: CommitmentItemPassProps) {
  const { colors } = useTheme();
  const overdue = state === 'overdue';
  const settled = state === 'settled';
  const percent = progress ? Math.max(0, Math.min(100, progress.percent)) : 0;

  const card = (
    <Card
      tone={overdue ? 'danger' : 'plain'}
      className={cn('p-4 gap-3', className)}
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: overdue ? colors.danger : colors.separator,
        },
        style,
      ]}
      testID={cardTestID}
    >
      <View className="flex-row items-center gap-3">
        <View
          className={cn(
            'w-10 h-10 rounded-xl items-center justify-center border',
            overdue
              ? 'bg-destructive/15 border-destructive/30'
              : settled
                ? 'bg-primary/15 border-primary/25'
                : 'bg-secondary border-border',
          )}
        >
          <Ionicons
            name={icon}
            size={18}
            color={overdue ? colors.danger : colors.accent}
          />
        </View>

        <View className="flex-1 min-w-0 gap-0.5">
          <Text
            numberOfLines={1}
            className="text-[15px] leading-5 font-sans-semibold text-foreground"
            style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
            testID={nameTestID}
          >
            {title}
          </Text>
          <View className="flex-row items-center gap-1.5 min-w-0">
            <Text
              numberOfLines={1}
              className={cn(
                'text-xs leading-4',
                overdue ? 'font-sans-semibold text-destructive' : 'text-muted-foreground',
              )}
              style={{
                color: overdue ? colors.danger : colors.textSecondary,
                fontFamily: overdue ? geistWeights.semiBold : geistWeights.regular,
              }}
              testID={dueTestID}
            >
              {dueText}
            </Text>
            {typeLabel ? (
              <Text
                numberOfLines={1}
                className="text-xs leading-4 text-muted-foreground"
                style={{ color: colors.textTertiary }}
              >
                · {typeLabel}
              </Text>
            ) : null}
          </View>
        </View>

        <View className="items-end gap-1">
          <Money amountInSen={amountSen} size="S" className="text-right" />
          <Badge
            variant={badge.variant ?? 'secondary'}
            label={badge.label}
            className="px-2 py-0"
          />
        </View>
      </View>

      {progress ? (
        <View
          className="pt-2.5 border-t border-border gap-1.5"
          style={{ borderTopColor: colors.separator, borderTopWidth: 1 }}
        >
          <View
            className="h-1.5 rounded-full overflow-hidden bg-muted"
            style={{ backgroundColor: colors.track }}
          >
            <View
              className="h-full rounded-full"
              style={{ backgroundColor: colors.accent, width: `${percent}%` }}
            />
          </View>
          <View className="flex-row items-center justify-between gap-2">
            <Text
              numberOfLines={1}
              className="shrink text-xs leading-4 text-muted-foreground"
              style={{ color: colors.textSecondary }}
            >
              {progress.caption}
            </Text>
            {progress.trailing ? (
              <Text
                numberOfLines={1}
                className="text-xs leading-4 font-sans-medium text-muted-foreground"
                style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
              >
                {progress.trailing}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {onPay && !settled ? (
        <Button
          variant={overdue ? 'default' : 'secondary'}
          size="sm"
          label="Pay"
          onPress={onPay}
          accessibilityLabel={`Pay ${title}`}
          testID={testID ? `${testID}-pay` : undefined}
          className="min-h-[44px] rounded-xl"
        />
      ) : null}
    </Card>
  );

  if (!onPress) return card;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      testID={testID}
    >
      {card}
    </TouchableOpacity>
  );
}
