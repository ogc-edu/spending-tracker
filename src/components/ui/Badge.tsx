/**
 * Badge — RNR pill badge with NativeWind semantic variants and hairline borders.
 */
import * as React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { cva, type VariantProps } from 'class-variance-authority';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme, type ThemeScheme, type ThemeTokens } from '@/theme';

const badgeVariants = cva(
  'flex-row items-center gap-1 self-start rounded-full border px-2.5 py-0.5',
  {
    variants: {
      variant: {
        default: 'bg-primary/15 border-primary/30',
        secondary: 'bg-secondary border-border',
        outline: 'bg-transparent border-border-strong',
        destructive: 'bg-destructive/15 border-destructive/30',
        warning: 'bg-warning/15 border-warning/30',
        success: 'bg-primary/15 border-primary/30',
        onAccent: 'bg-black/20 border-white/25',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  }
);

const badgeTextVariants = cva('text-xs leading-4 font-sans-semibold tracking-wide', {
  variants: {
    variant: {
      default: 'text-primary',
      secondary: 'text-muted-foreground',
      outline: 'text-foreground',
      destructive: 'text-destructive',
      warning: 'text-warning',
      success: 'text-primary',
      onAccent: 'text-white',
    },
  },
  defaultVariants: {
    variant: 'secondary',
  },
});

export type BadgeVariant = 'default' | 'secondary' | 'outline' | 'destructive' | 'warning' | 'success';
export type BadgeTone = 'accent' | 'danger' | 'warning' | 'neutral' | 'onAccent' | BadgeVariant;

type InternalVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

function resolveVariant(variant?: BadgeVariant, tone?: BadgeTone): InternalVariant {
  const raw = variant ?? tone ?? 'secondary';
  switch (raw) {
    case 'accent':
      return 'default';
    case 'danger':
      return 'destructive';
    case 'neutral':
      return 'secondary';
    default:
      return raw;
  }
}

function resolveColors(
  variant: InternalVariant,
  colors: ThemeTokens,
  scheme: ThemeScheme
): { bg: string; border: string; fg: string } {
  const isDark = scheme === 'dark';
  switch (variant) {
    case 'default':
    case 'success':
      return {
        bg: isDark ? 'rgba(16,185,129,0.15)' : colors.selectedBg,
        border: isDark ? 'rgba(16,185,129,0.3)' : 'rgba(4,120,87,0.25)',
        fg: isDark ? colors.link : colors.accent,
      };
    case 'destructive':
      return {
        bg: isDark ? 'rgba(251,113,133,0.15)' : 'rgba(190,18,60,0.08)',
        border: isDark ? 'rgba(251,113,133,0.3)' : 'rgba(190,18,60,0.25)',
        fg: colors.danger,
      };
    case 'warning':
      return {
        bg: isDark ? 'rgba(245,158,11,0.15)' : 'rgba(180,83,9,0.08)',
        border: isDark ? 'rgba(245,158,11,0.3)' : 'rgba(180,83,9,0.25)',
        fg: colors.emphasis,
      };
    case 'outline':
      return {
        bg: 'transparent',
        border: colors.separatorStrong,
        fg: colors.text,
      };
    case 'onAccent':
      return {
        bg: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)',
        border: isDark ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.25)',
        fg: colors.onAccent,
      };
    case 'secondary':
    default:
      return {
        bg: colors.fill,
        border: colors.separator,
        fg: colors.textSecondary,
      };
  }
}

export interface BadgeProps {
  variant?: BadgeVariant;
  tone?: BadgeTone;
  label?: string;
  children?: React.ReactNode;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Badge({
  variant,
  tone,
  label,
  children,
  icon,
  className,
  style,
  testID,
}: BadgeProps) {
  const { colors, scheme } = useTheme();
  const resolved = resolveVariant(variant, tone);
  const palette = resolveColors(resolved, colors, scheme);
  const content = label ?? children;

  return (
    <View
      className={cn(badgeVariants({ variant: resolved }), className)}
      style={[
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
        },
        style,
      ]}
      testID={testID}
    >
      {icon ? <Ionicons name={icon} size={12} color={palette.fg} /> : null}
      {typeof content === 'string' || typeof content === 'number' ? (
        <Text
          className={cn(badgeTextVariants({ variant: resolved }))}
          style={{
            color: palette.fg,
            fontFamily: geistWeights.semiBold,
          }}
        >
          {content}
        </Text>
      ) : (
        content
      )}
    </View>
  );
}

export { badgeTextVariants, badgeVariants };
