import React from 'react';
import { type StyleProp, type TextStyle } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, tabularNumsVariant, typeScale, useTheme } from '@/theme';
import { spokenMoneyLabel } from '@/utils/money';

export type MoneySize = 'hero' | 'sheet' | 'L' | 'M' | 'S' | 'body' | 'caption';
export type MoneyTone = 'default' | 'primary' | 'warning' | 'danger' | 'muted';

export interface MoneyProps {
  amountInSen?: number;
  formatted?: string;
  size?: MoneySize;
  tone?: MoneyTone;
  emphasis?: boolean;
  dimCents?: boolean;
  color?: string;
  prefix?: string;
  className?: string;
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

const SCALE_MAP: Record<MoneySize, keyof typeof typeScale> = {
  hero: 'amountHero',
  sheet: 'amountSheet',
  L: 'amountL',
  M: 'amountM',
  S: 'amountS',
  body: 'body',
  caption: 'caption',
};

const TONE_CLASSES: Record<MoneyTone, string> = {
  default: 'text-foreground',
  primary: 'text-primary',
  warning: 'text-warning',
  danger: 'text-destructive',
  muted: 'text-muted-foreground',
};

export function Money({
  amountInSen,
  formatted,
  size = 'body',
  tone,
  emphasis = false,
  dimCents = false,
  color,
  prefix = 'RM',
  className,
  style,
  accessibilityLabel,
  testID,
}: MoneyProps) {
  const { colors } = useTheme();

  let sign = '';
  let ringgitStr = '0';
  let centsStr = '00';

  if (typeof amountInSen === 'number') {
    const absSen = Math.abs(amountInSen);
    ringgitStr = Math.floor(absSen / 100).toLocaleString('en-MY');
    centsStr = (absSen % 100).toString().padStart(2, '0');
    if (amountInSen < 0) {
      sign = '-';
    }
  }

  const scaleKey = SCALE_MAP[size] ?? 'body';
  const scale = typeScale[scaleKey];

  const resolvedTone: MoneyTone = tone ?? (emphasis ? 'warning' : 'default');
  const toneColor =
    resolvedTone === 'primary'
      ? colors.accent
      : resolvedTone === 'warning'
        ? colors.emphasis
        : resolvedTone === 'danger'
          ? colors.danger
          : resolvedTone === 'muted'
            ? colors.textSecondary
            : colors.text;

  const textColor = color ?? toneColor;
  const a11y =
    accessibilityLabel ??
    (typeof amountInSen === 'number' ? spokenMoneyLabel(amountInSen) : formatted);
  const weightClass =
    scale.fontWeight === '700' ? 'font-sans-bold' : 'font-sans-semibold';

  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
      accessibilityLabel={a11y}
      testID={testID}
      className={cn(
        'tabular-nums',
        weightClass,
        TONE_CLASSES[resolvedTone],
        className
      )}
      style={[
        {
          fontVariant: tabularNumsVariant,
          fontSize: scale.fontSize,
          lineHeight: scale.lineHeight,
          fontWeight: scale.fontWeight,
          fontFamily: scale.fontFamily ?? geistWeights.semiBold,
          letterSpacing: scale.letterSpacing,
          color: textColor,
        },
        style,
      ]}
    >
      {formatted ? (
        formatted
      ) : (
        <>
          {sign}
          {prefix}
          {ringgitStr}
          {dimCents ? (
            <Text
              className="opacity-60"
              style={{ opacity: 0.6 }}
              testID={testID ? `${testID}-cents` : undefined}
            >
              .{centsStr}
            </Text>
          ) : (
            `.${centsStr}`
          )}
        </>
      )}
    </Text>
  );
}
