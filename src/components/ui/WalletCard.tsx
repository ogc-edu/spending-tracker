import React, { useEffect } from 'react';
import {
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import {
  accountCardColor,
  geistWeights,
  onCard,
  tabularNumsVariant,
  useTheme,
} from '@/theme';
import type { AccountCardType } from './AccountSwatch';

export interface WalletCardLine {
  label: string;
  value: string;
}

export interface WalletCardProps {
  id: string;
  name: string;
  kind: string;
  amount: string;
  amountLabel: string; // 'Balance' | 'Owed'
  accountType: AccountCardType;
  /** Shade within the type's family — from `accountShades()`. */
  shade?: number;
  lines?: readonly WalletCardLine[] | WalletCardLine[];
  isOpen: boolean;
  onToggle: () => void;
  index?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const COLLAPSED_HEIGHT = 76;
const EXPANDED_HEIGHT = 186;
const EXPANDED_EMPTY_HEIGHT = 134;
const ANIMATION_DURATION = 220;

const ACCOUNT_TYPE_BADGE: Record<AccountCardType, string> = {
  bank: 'Bank',
  cash: 'Cash',
  ewallet: 'E-wallet',
  credit_card: 'Credit',
  paylater: 'Pay later',
};

export function WalletCard({
  id,
  name,
  kind,
  amount,
  amountLabel,
  accountType,
  shade = 0,
  lines = [],
  isOpen,
  onToggle,
  index = 0,
  className,
  style,
  testID,
}: WalletCardProps) {
  const { scheme, colors } = useTheme();

  const cardBg = accountCardColor(accountType, scheme, shade);
  const expandedHeight = lines.length > 0 ? EXPANDED_HEIGHT : EXPANDED_EMPTY_HEIGHT;
  const heightValue = useSharedValue(isOpen ? expandedHeight : COLLAPSED_HEIGHT);

  useEffect(() => {
    heightValue.value = withTiming(isOpen ? expandedHeight : COLLAPSED_HEIGHT, {
      duration: ANIMATION_DURATION,
      easing: Easing.out(Easing.ease),
    });
  }, [isOpen, expandedHeight, heightValue]);

  const animatedStyle = useAnimatedStyle(() => ({
    height: heightValue.value,
  }));

  const isDark = scheme === 'dark';
  const badgeLabel = ACCOUNT_TYPE_BADGE[accountType] ?? 'Account';

  return (
    <Animated.View
      className={cn('rounded-2xl overflow-hidden', className)}
      style={[
        {
          borderRadius: 16,
          overflow: 'hidden',
          marginTop: index === 0 ? 0 : -18,
          zIndex: index + 1,
          backgroundColor: cardBg,
          shadowColor: colors.bg,
          shadowOffset: { width: 0, height: isDark ? -6 : -4 },
          shadowOpacity: isDark ? 0.55 : 0.12,
          shadowRadius: isDark ? 14 : 12,
          elevation: isDark ? 6 : 4,
        },
        animatedStyle,
        style,
      ]}
      testID={testID}
    >
      {/* Subtle top inner specular highlight hairline */}
      <View
        pointerEvents="none"
        className="absolute top-0 left-0 right-0 h-[1px]"
        style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}
      />

      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${kind}, ${amount} ${amountLabel}`}
        accessibilityState={{ expanded: isOpen }}
        className="flex-1 py-3.5 px-4"
      >
        {/* Top summary row */}
        <View className="flex-row justify-between items-start gap-2">
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-2 min-w-0">
              <Text
                numberOfLines={1}
                className="shrink text-[15px] leading-5 font-sans-semibold text-white"
                style={{ color: onCard.text, fontFamily: geistWeights.semiBold }}
              >
                {name}
              </Text>
              <Badge
                tone="onAccent"
                label={badgeLabel}
                className="px-2 py-0"
              />
            </View>
            <Text
              numberOfLines={1}
              className="text-xs leading-4 font-sans text-white/80 mt-0.5"
              style={{ color: onCard.text, opacity: onCard.textSoftOpacity }}
            >
              {kind}
            </Text>
          </View>

          <View className="items-end">
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              className="text-[17px] leading-[22px] font-sans-bold tabular-nums text-white"
              style={{
                color: onCard.text,
                fontFamily: geistWeights.bold,
                fontVariant: tabularNumsVariant,
              }}
            >
              {amount}
            </Text>
            <View className="flex-row items-center gap-1 mt-0.5">
              <Text
                numberOfLines={1}
                className="text-xs leading-4 font-sans text-white/80"
                style={{ color: onCard.text, opacity: onCard.textSoftOpacity }}
              >
                {amountLabel}
              </Text>
              <Ionicons
                name={isOpen ? 'chevron-up' : 'chevron-down'}
                size={12}
                color={onCard.text}
                style={{ opacity: onCard.textSoftOpacity }}
              />
            </View>
          </View>
        </View>

        {/* Expanded activity drawer */}
        {isOpen ? (
          <Card
            className="mt-2.5 rounded-xl border p-2.5 gap-1.5"
            style={{
              backgroundColor: 'rgba(0,0,0,0.22)',
              borderColor: onCard.hairline,
            }}
          >
            {lines.length > 0 ? (
              lines.slice(0, 3).map((line, idx) => (
                <View
                  key={`${id}-line-${idx}`}
                  className="flex-row justify-between items-center gap-2"
                >
                  <Text
                    numberOfLines={1}
                    className="flex-1 text-[13px] leading-[17px] font-sans text-white/90"
                    style={{ color: onCard.text, opacity: 0.9 }}
                  >
                    {line.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className="text-[13px] leading-[17px] font-sans-semibold tabular-nums text-white"
                    style={{
                      color: onCard.text,
                      fontFamily: geistWeights.semiBold,
                      fontVariant: tabularNumsVariant,
                    }}
                  >
                    {line.value}
                  </Text>
                </View>
              ))
            ) : (
              <Text
                numberOfLines={1}
                className="text-[13px] leading-[17px] font-sans text-white/80"
                style={{ color: onCard.text, opacity: onCard.textSoftOpacity }}
              >
                No recent activity yet
              </Text>
            )}
          </Card>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}
