/**
 * MoneyInput — POS/cash-terminal style amount entry.
 *
 * The field starts at RM0.00 and reads every keystroke as a sen digit pushed
 * in from the right: 2 → 0 → 0 gives RM0.02 → RM0.20 → RM2.00, and backspace
 * shifts back the same way.
 */
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Text } from '@/components/ui/text';
import {
  formatSen,
  formatSenInput,
  senFromInputText,
  senFromMoneyString,
  spokenMoneyLabel,
} from '@/utils/money';
import { tabularNumsVariant } from '@/theme';
import { haptics } from '@/utils/haptics';
import { cn } from '@/lib/utils';

export interface MoneyInputProps {
  /** Canonical money string, e.g. "" or "2.00". */
  value: string;
  onChangeValue(next: string): void;
  onBlur?(): void;
  onFocus?(): void;
  editable?: boolean;
  autoFocus?: boolean;
  hasError?: boolean;
  accessibilityLabel?: string;
  accessibilityLabelledBy?: string;
  testID?: string;
  containerTestID?: string;
  style?: StyleProp<ViewStyle>;
  className?: string;
  variant?: 'default' | 'hero';
}

export function MoneyInput({
  value,
  onChangeValue,
  onBlur,
  onFocus,
  editable = true,
  autoFocus = false,
  hasError = false,
  accessibilityLabel,
  accessibilityLabelledBy,
  testID,
  containerTestID,
  style,
  className,
  variant = 'default',
}: MoneyInputProps) {
  const inputRef = useRef<TextInput>(null);
  const sen = senFromMoneyString(value);
  const digits = String(sen);
  const empty = sen === 0;
  const [focused, setFocused] = useState(false);

  const [caretOpacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!focused) return;
    const blink = Animated.loop(
      Animated.sequence([
        Animated.timing(caretOpacity, { toValue: 0, duration: 0, delay: 500, useNativeDriver: true }),
        Animated.timing(caretOpacity, { toValue: 1, duration: 0, delay: 500, useNativeDriver: true }),
      ]),
    );
    blink.start();
    return () => {
      blink.stop();
      caretOpacity.setValue(1);
    };
  }, [caretOpacity, focused]);

  const isHero = variant === 'hero';

  return (
    <Pressable
      testID={containerTestID}
      onPress={() => inputRef.current?.focus()}
      disabled={!editable}
      accessible={false}
      className={cn(
        isHero
          ? 'justify-center items-center rounded-2xl bg-card border border-border px-4 py-6 min-h-[96px] w-full'
          : 'justify-center rounded-xl border border-border bg-card px-4 py-3 min-h-[56px]',
        focused && !hasError && 'border-primary',
        hasError && 'border-destructive',
        !editable && 'bg-muted/50 opacity-70',
        className
      )}
      style={style}
      {...({
        onChangeText: (text: string) => {
          onChangeValue(formatSenInput(senFromInputText(sen, text)));
        },
      } as object)}
    >
      <View className={cn('flex-row items-center', isHero && 'justify-center')}>
        <Text
          style={{ fontVariant: tabularNumsVariant }}
          className={cn(
            isHero
              ? 'text-[44px] leading-[52px] font-sans-bold tracking-tight text-center'
              : 'text-[22px] leading-[28px] font-sans-bold',
            !isHero && empty && 'font-sans-semibold',
            empty ? 'text-muted-foreground opacity-60' : 'text-foreground'
          )}
          testID={testID ? `${testID}-display` : undefined}
        >
          {formatSen(sen)}
        </Text>
        {focused ? (
          <Animated.View
            style={{ opacity: caretOpacity }}
            className={cn(
              'bg-primary',
              isHero ? 'w-[3px] h-[44px] ml-1 rounded-[1.5px]' : 'w-0.5 h-[26px] ml-0.5 rounded-[1px]'
            )}
            accessibilityElementsHidden
            importantForAccessibility="no"
            testID={testID ? `${testID}-caret` : undefined}
          />
        ) : null}
      </View>
      <TextInput
        ref={inputRef}
        className="absolute inset-0 p-0 text-[22px] text-transparent opacity-0"
        keyboardType="number-pad"
        inputMode="numeric"
        value={digits}
        caretHidden
        selection={{ start: digits.length, end: digits.length }}
        onChangeText={(text) => {
          haptics.keypadPress();
          onChangeValue(formatSenInput(senFromInputText(sen, text)));
        }}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        onFocus={() => {
          setFocused(true);
          onFocus?.();
        }}
        autoFocus={autoFocus}
        editable={editable}
        autoCorrect={false}
        spellCheck={false}
        selectTextOnFocus={false}
        contextMenuHidden
        accessibilityLabel={accessibilityLabel}
        accessibilityLabelledBy={accessibilityLabelledBy}
        accessibilityValue={{ text: spokenMoneyLabel(sen) }}
        testID={testID}
      />
    </Pressable>
  );
}
