import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  TouchableOpacity,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { cva, type VariantProps } from 'class-variance-authority';
import { Text, TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useTheme, type ThemeScheme, type ThemeTokens } from '@/theme';

const buttonVariants = cva(
  cn(
    'group shrink-0 flex-row items-center justify-center gap-2 rounded-xl border border-transparent shadow-none',
    Platform.select({
      web: "focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive whitespace-nowrap outline-none transition-all focus-visible:ring-[3px] disabled:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
    })
  ),
  {
    variants: {
      variant: {
        default: 'bg-primary active:opacity-90',
        primary: 'bg-primary active:opacity-90',
        destructive: 'bg-destructive active:opacity-90',
        danger: 'bg-destructive active:opacity-90',
        outline: 'border border-border bg-card active:bg-accent',
        secondary: 'border border-border bg-secondary active:opacity-80',
        ghost: 'bg-transparent active:bg-accent',
        link: 'bg-transparent',
      },
      size: {
        default: 'min-h-[48px] px-5 py-3',
        sm: 'min-h-[44px] px-3.5 py-2 rounded-lg',
        lg: 'min-h-[52px] px-7 py-3.5 rounded-xl',
        icon: 'min-h-[44px] min-w-[44px] p-2 rounded-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

const buttonTextVariants = cva(
  cn(
    'text-sm font-sans-semibold',
    Platform.select({ web: 'pointer-events-none transition-colors' })
  ),
  {
    variants: {
      variant: {
        default: 'text-primary-foreground',
        primary: 'text-primary-foreground',
        destructive: 'text-destructive-foreground',
        danger: 'text-destructive-foreground',
        outline: 'text-foreground',
        secondary: 'text-secondary-foreground',
        ghost: 'text-foreground',
        link: 'text-primary',
      },
      size: {
        default: 'text-base font-sans-semibold',
        sm: 'text-sm font-sans-semibold',
        lg: 'text-[16px] font-sans-bold',
        icon: '',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export type ButtonVariant = VariantProps<typeof buttonVariants>['variant'];
export type ButtonSize = VariantProps<typeof buttonVariants>['size'];

export interface ButtonProps
  extends Omit<React.ComponentProps<typeof TouchableOpacity>, 'style'>,
    VariantProps<typeof buttonVariants> {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  busy?: boolean;
  flex?: boolean;
  style?: StyleProp<ViewStyle>;
}

function resolveForegroundColor(
  variant: ButtonVariant,
  colors: ThemeTokens,
  scheme: ThemeScheme
): string {
  switch (variant) {
    case 'destructive':
    case 'danger':
      // onAccent: near-black on dark's light rose, white on light's deep rose
      return colors.onAccent;
    case 'secondary':
    case 'outline':
    case 'ghost':
      return colors.text;
    case 'link':
      return colors.link;
    case 'default':
    case 'primary':
    default:
      return colors.onAccent;
  }
}

function Button({
  className,
  variant = 'default',
  size = 'default',
  label,
  icon,
  busy = false,
  disabled = false,
  flex = false,
  children,
  style,
  testID,
  ...props
}: ButtonProps) {
  const { colors, scheme } = useTheme();
  const inactive = disabled || busy;

  const textColorClass = buttonTextVariants({ variant, size });
  const fgColor = resolveForegroundColor(variant, colors, scheme);
  const minHeight = size === 'sm' || size === 'icon' ? 44 : size === 'lg' ? 52 : 48;

  return (
    <TextClassContext.Provider value={textColorClass}>
      {/* TouchableOpacity + static style array, not Pressable's style function: NativeWind's
          css-interop drops function styles on Android (fill, border and height vanish). */}
      <TouchableOpacity
        testID={testID}
        disabled={inactive}
        className={cn(
          buttonVariants({ variant, size }),
          flex && 'flex-1',
          inactive && 'opacity-50',
          className
        )}
        activeOpacity={0.85}
        style={[
          { minHeight },
          size === 'icon' ? { minWidth: 44 } : undefined,
          flex ? { flex: 1 } : undefined,
          inactive ? { opacity: 0.55 } : undefined,
          style,
        ]}
        accessibilityRole="button"
        accessibilityState={{ disabled: inactive, busy }}
        {...props}
      >
        {busy ? (
          <ActivityIndicator size="small" color={fgColor} />
        ) : label !== undefined ? (
          <>
            {icon ? <Ionicons name={icon} size={18} color={fgColor} /> : null}
            <Text className={cn(textColorClass, 'text-center')}>{label}</Text>
          </>
        ) : (
          children
        )}
      </TouchableOpacity>
    </TextClassContext.Provider>
  );
}

export { Button, buttonTextVariants, buttonVariants };
