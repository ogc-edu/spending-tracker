import React from 'react';
import { Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { cn } from '@/lib/utils';
import { AccountSwatch, type AccountCardType } from './AccountSwatch';

export interface OptionTileProps {
  name: string;
  kind: string;
  selected?: boolean;
  onPress?: () => void;
  accountType?: AccountCardType;
  swatchColor?: string;
  shade?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function OptionTile({
  name,
  kind,
  selected = false,
  onPress,
  accountType,
  swatchColor,
  shade,
  disabled = false,
  style,
  testID,
}: OptionTileProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      testID={testID}
      className={cn(
        'min-h-[48px] flex-row items-center gap-[10px] rounded-xl border-[1.5px] px-3 py-1.5',
        selected ? 'border-primary bg-accent' : 'border-muted bg-muted',
        disabled && 'opacity-40'
      )}
      style={style}
    >
      <AccountSwatch accountType={accountType} shade={shade} color={swatchColor} />
      <View className="min-w-0 flex-1 justify-center">
        <Text numberOfLines={1} className="font-sans-semibold text-[14px] leading-[18px] text-foreground">
          {name}
        </Text>
        <Text numberOfLines={1} className="font-sans text-[11px] leading-[14px] text-muted-foreground">
          {kind}
        </Text>
      </View>
    </TouchableOpacity>
  );
}
