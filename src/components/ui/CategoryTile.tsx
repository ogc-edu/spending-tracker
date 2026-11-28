import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { categoryPalette, geistWeights, useTheme } from '@/theme';

export interface CategoryTileProps {
  categoryIndex?: number;
  name?: string;
  initial?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  size?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function CategoryTile({
  categoryIndex,
  name,
  initial,
  icon,
  size = 34,
  className,
  style,
  testID,
}: CategoryTileProps) {
  const { scheme, colors } = useTheme();

  let index = 0;
  if (typeof categoryIndex === 'number') {
    index =
      Math.max(0, categoryIndex >= 1 ? categoryIndex - 1 : categoryIndex) %
      categoryPalette.length;
  } else if (name) {
    const found = categoryPalette.findIndex(
      (c) => c.seed.toLowerCase() === name.toLowerCase(),
    );
    index = found >= 0 ? found : 0;
  }

  const palette = categoryPalette[index] ?? categoryPalette[0];

  const isLight = scheme === 'light';
  const bgColor = isLight ? palette.lightTile : colors.fill;
  const fgColor = isLight ? palette.lightFg : palette.darkFg;
  const borderColor = isLight ? 'transparent' : colors.separator;

  const letter = (initial ?? name?.[0] ?? palette.seed[0] ?? '?').toUpperCase();
  const radius = size === 34 ? 9 : Math.round((size * 9) / 34);
  const iconSize = Math.round(size * 0.48);

  return (
    <View
      className={cn(
        'items-center justify-center shrink-0 border',
        className,
      )}
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: bgColor,
          borderColor,
        },
        style,
      ]}
      testID={testID}
    >
      {icon ? (
        <Ionicons name={icon} size={iconSize} color={fgColor} />
      ) : (
        <Text
          numberOfLines={1}
          className="text-[13px] leading-4 font-sans-bold text-center"
          style={{
            color: fgColor,
            fontFamily: geistWeights.bold,
          }}
        >
          {letter}
        </Text>
      )}
    </View>
  );
}
