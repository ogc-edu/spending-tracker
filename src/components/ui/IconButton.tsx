import React from 'react';
import {
  TouchableOpacity,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { cn } from '@/lib/utils';
import { useTheme } from '@/theme';
import { Glyph, type GlyphName } from './Glyph';

export type IconButtonTone = 'muted' | 'accent' | 'danger' | 'ghost' | 'primary';
export type IconButtonVariant = 'secondary' | 'ghost' | 'primary';

export interface IconButtonProps {
  /** Glyph name for design.jsonc glyphs */
  glyph?: GlyphName;
  name?: GlyphName;
  /** Backward-compatible Ionicons name */
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  accessibilityLabel?: string;
  label?: string;
  tone?: IconButtonTone;
  variant?: IconButtonVariant;
  filled?: boolean;
  disabled?: boolean;
  size?: number;
  glyphSize?: number;
  color?: string;
  bg?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function IconButton({
  glyph,
  name,
  icon,
  onPress,
  accessibilityLabel,
  label,
  tone,
  variant = 'secondary',
  filled,
  disabled = false,
  size = 44,
  glyphSize = 20,
  color,
  bg,
  className,
  style,
  testID,
}: IconButtonProps) {
  const { colors } = useTheme();
  const glyphName = glyph ?? name;
  const a11yLabel = accessibilityLabel ?? label ?? glyphName ?? (icon as string) ?? 'Button';

  const resolvedVariant: IconButtonVariant =
    tone === 'ghost' ? 'ghost' : tone === 'primary' ? 'primary' : variant;

  let iconColor =
    color ?? (resolvedVariant === 'primary' ? colors.onAccent : colors.text);
  let bgColor =
    bg ??
    (resolvedVariant === 'primary'
      ? colors.accent
      : resolvedVariant === 'ghost'
        ? 'transparent'
        : colors.fill);
  let borderColor =
    resolvedVariant === 'primary'
      ? colors.accent
      : resolvedVariant === 'ghost'
        ? 'transparent'
        : colors.separator;

  if (tone === 'accent') {
    iconColor = color ?? colors.accent;
    if (filled) {
      bgColor = bg ?? colors.selectedBg;
      borderColor = colors.accent;
    }
  } else if (tone === 'danger') {
    iconColor = color ?? colors.danger;
  }

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.65}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ disabled }}
      testID={testID}
      className={cn(
        'min-w-[44px] min-h-[44px] items-center justify-center rounded-full border',
        resolvedVariant === 'primary'
          ? 'bg-primary border-primary'
          : resolvedVariant === 'ghost'
            ? 'bg-transparent border-transparent'
            : 'bg-secondary border-border',
        disabled && 'opacity-40',
        className
      )}
      style={[
        {
          width: size,
          height: size,
          minWidth: 44,
          minHeight: 44,
          borderRadius: size / 2,
          borderWidth: 1,
          backgroundColor: bgColor,
          borderColor,
        },
        disabled ? { opacity: 0.4 } : undefined,
        style,
      ]}
    >
      {glyphName ? (
        <Glyph name={glyphName} size={glyphSize} color={iconColor} />
      ) : icon ? (
        <Ionicons name={icon} size={glyphSize} color={iconColor} />
      ) : null}
    </TouchableOpacity>
  );
}
