import React, { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Money } from '@/components/ui/Money';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';
import { WalletCard, type WalletCardLine } from './WalletCard';
import type { AccountCardType } from './AccountSwatch';

export interface WalletCardData {
  id: string;
  name: string;
  kind: string;
  amount: string;
  amountLabel: string;
  accountType: AccountCardType;
  shade?: number;
  lines?: readonly WalletCardLine[] | WalletCardLine[];
}

export interface WalletStackProps {
  cards: readonly WalletCardData[] | WalletCardData[];
  availableAmount?: string;
  headerTitle?: string;
  openCardId?: string | null;
  onOpenCardChange?: (id: string | null) => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function WalletStack({
  cards,
  availableAmount,
  headerTitle = 'Accounts',
  openCardId: controlledOpenId,
  onOpenCardChange,
  className,
  style,
  testID,
}: WalletStackProps) {
  const { colors } = useTheme();
  const [internalOpenId, setInternalOpenId] = useState<string | null>(null);

  const isControlled = controlledOpenId !== undefined;
  const activeOpenId = isControlled ? controlledOpenId : internalOpenId;

  const handleToggle = (id: string) => {
    const next = activeOpenId === id ? null : id;
    if (!isControlled) {
      setInternalOpenId(next);
    }
    onOpenCardChange?.(next);
  };

  return (
    <View className={cn('gap-2.5', className)} style={style} testID={testID}>
      {/* Header row */}
      <View className="flex-row justify-between items-baseline">
        <Text
          className="text-[15px] leading-5 font-sans-semibold text-foreground"
          style={{
            color: colors.text,
            fontFamily: geistWeights.semiBold,
          }}
        >
          {headerTitle}
        </Text>
        {availableAmount ? (
          <View className="flex-row items-baseline gap-1">
            <Text
              className="text-xs leading-4 font-sans text-muted-foreground"
              style={{ color: colors.textSecondary }}
            >
              Available
            </Text>
            <Money
              formatted={availableAmount}
              size="caption"
              color={colors.text}
              className="font-sans-semibold text-foreground"
              style={{
                fontFamily: geistWeights.semiBold,
                fontWeight: '600',
              }}
            />
          </View>
        ) : null}
      </View>

      {/* Stacked cards */}
      <View className="flex-col">
        {cards.map((card, idx) => (
          <WalletCard
            key={card.id}
            id={card.id}
            name={card.name}
            kind={card.kind}
            amount={card.amount}
            amountLabel={card.amountLabel}
            accountType={card.accountType}
            shade={card.shade}
            lines={card.lines}
            isOpen={activeOpenId === card.id}
            onToggle={() => handleToggle(card.id)}
            index={idx}
            testID={testID ? `${testID}-card-${card.id}` : undefined}
          />
        ))}
      </View>
    </View>
  );
}
