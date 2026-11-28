import React from 'react';
import {
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { Ionicons } from '@expo/vector-icons';
import { Badge } from '@/components/ui/Badge';
import { Money } from '@/components/ui/Money';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';
import { CategoryTile } from './CategoryTile';

export interface ExpenseRowProps {
  categoryIndex?: number;
  categoryName?: string;
  categoryIcon?: keyof typeof Ionicons.glyphMap;
  note?: string;
  meta: string;
  amount: string;
  linked?: boolean;
  isLast?: boolean;
  onPress?: () => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function ExpenseRow({
  categoryIndex,
  categoryName,
  categoryIcon,
  note,
  meta,
  amount,
  linked = false,
  isLast = false,
  onPress,
  className,
  style,
  testID,
}: ExpenseRowProps) {
  const { colors } = useTheme();

  const title = note && note.trim().length > 0 ? note : categoryName ?? 'Expense';

  const content = (
    <View
      className={cn(
        'min-h-[52px] px-3.5 py-2.5 flex-row items-center gap-3',
        !isLast && 'border-b border-border',
        className,
      )}
      style={[
        { minHeight: 52 },
        !isLast && { borderBottomColor: colors.separator, borderBottomWidth: 1 },
        style,
      ]}
      testID={testID}
    >
      <CategoryTile
        categoryIndex={categoryIndex}
        name={categoryName}
        icon={categoryIcon}
      />

      <View className="flex-1 min-w-0 justify-center gap-0.5">
        <View className="flex-row items-center gap-1.5 min-w-0">
          <Text
            numberOfLines={1}
            className="text-sm leading-[18px] font-sans-medium text-foreground shrink"
            style={{
              color: colors.text,
              fontFamily: geistWeights.medium,
            }}
          >
            {title}
          </Text>
          {linked ? (
            <Badge
              variant="secondary"
              label="Linked"
              icon="link-outline"
              className="px-1.5 py-0"
            />
          ) : null}
        </View>
        <Text
          numberOfLines={1}
          className="text-xs leading-4 font-sans text-muted-foreground"
          style={{
            color: colors.textTertiary,
            fontFamily: geistWeights.regular,
          }}
        >
          {meta}
        </Text>
      </View>

      <View className="items-end justify-center shrink-0">
        <Money formatted={amount} size="body" />
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        accessibilityRole="button"
        activeOpacity={0.7}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}
