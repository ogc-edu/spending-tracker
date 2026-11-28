import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { cn } from '@/lib/utils';
import { accountCardColor, useTheme, type AccountCardType } from '@/theme';

export type { AccountCardType };

export interface AccountSwatchProps {
  accountType?: AccountCardType;
  /** Shade within the type's family — from `accountShades()`. */
  shade?: number;
  color?: string;
  variant?: 'default' | 'settings';
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function AccountSwatch({
  accountType,
  shade = 0,
  color,
  variant = 'default',
  className,
  style,
  testID,
}: AccountSwatchProps) {
  const { scheme } = useTheme();

  const swatchColor = color ?? accountCardColor(accountType ?? 'bank', scheme, shade);
  const isSettings = variant === 'settings';

  return (
    <View
      testID={testID}
      className={cn(
        'shrink-0',
        isSettings ? 'w-[30px] h-[20px] rounded-[4px]' : 'w-[22px] h-[15px] rounded-[3px]',
        className
      )}
      style={[
        {
          width: isSettings ? 30 : 22,
          height: isSettings ? 20 : 15,
          borderRadius: isSettings ? 4 : 3,
          backgroundColor: swatchColor,
        },
        style,
      ]}
    />
  );
}
