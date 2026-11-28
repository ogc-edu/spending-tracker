import React from 'react';
import {
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { cn } from '@/lib/utils';
import { useTheme } from '@/theme';

export interface SwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Switch({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel = 'Toggle switch',
  className,
  style,
  testID,
}: SwitchProps) {
  const { colors, scheme } = useTheme();

  const handlePress = () => {
    if (!disabled) {
      onValueChange(!value);
    }
  };

  const thumbColor = scheme === 'dark' ? colors.text : colors.onAccent;

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      activeOpacity={0.85}
      className={cn(
        'min-h-[44px] min-w-[51px] items-center justify-center',
        disabled && 'opacity-40',
        className
      )}
      style={[
        {
          minHeight: 44,
          minWidth: 51,
        },
        disabled ? { opacity: 0.4 } : undefined,
        style,
      ]}
    >
      <View
        testID={testID ? `${testID}-track` : undefined}
        className={cn(
          'w-[51px] h-[31px] rounded-full border p-0.5 justify-center',
          value ? 'bg-primary border-primary' : 'bg-secondary border-border-strong'
        )}
        style={{
          width: 51,
          height: 31,
          borderRadius: 16,
          padding: 2,
          borderWidth: 1,
          backgroundColor: value ? colors.accent : colors.switchOff,
          borderColor: value ? colors.accent : colors.separatorStrong,
        }}
      >
        <View
          className="w-[27px] h-[27px] rounded-full"
          style={{
            width: 27,
            height: 27,
            borderRadius: 13.5,
            backgroundColor: thumbColor,
            transform: [{ translateX: value ? 18 : 0 }],
          }}
        />
      </View>
    </TouchableOpacity>
  );
}
