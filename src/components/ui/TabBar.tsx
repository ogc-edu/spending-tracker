import React, { createContext, useContext, useEffect } from 'react';
import {
  Pressable,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, shadows, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { Glyph, type GlyphName } from './Glyph';

/** Height of the bar's content row (excluding the bottom safe-area padding). */
export const TAB_BAR_CONTENT_HEIGHT = 64;

/** Total rendered bar height for a given bottom safe-area inset. */
export function tabBarHeight(insetBottom: number): number {
  return TAB_BAR_CONTENT_HEIGHT + Math.max(insetBottom, 8);
}

/**
 * Lets the mounted TabBar report its height (0 when unmounted/hidden) so
 * overlays such as the toast can sit just above it.
 */
export const TabBarHeightSetterContext = createContext<((h: number) => void) | null>(null);

export interface TabItem {
  route: string;
  label: string;
  glyph: GlyphName;
}

export const TAB_ITEMS: readonly TabItem[] = [
  { route: 'index', label: 'Home', glyph: 'home' },
  { route: 'expenses', label: 'Expenses', glyph: 'expenses' },
  { route: 'commitments', label: 'Due', glyph: 'due' },
  { route: 'analytics', label: 'Analytics', glyph: 'analytics' },
] as const;

export interface TabBarProps {
  currentRoute?: string;
  onNavigate: (route: string) => void;
  onActionPress: () => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function TabBar({
  currentRoute = 'index',
  onNavigate,
  onActionPress,
  className,
  style,
  testID,
}: TabBarProps) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();

  const barHeight = tabBarHeight(insets.bottom);
  const reportHeight = useContext(TabBarHeightSetterContext);
  useEffect(() => {
    if (!reportHeight) return;
    reportHeight(barHeight);
    return () => reportHeight(0);
  }, [reportHeight, barHeight]);

  const isTabActive = (route: string) => {
    if (!currentRoute) return false;
    return currentRoute === route || currentRoute.endsWith(`/${route}`);
  };

  const renderTab = (item: TabItem) => {
    const active = isTabActive(item.route);
    const color = active ? colors.accent : colors.textTertiary;

    return (
      <Pressable
        key={item.route}
        onPress={() => {
          if (!active) haptics.tabSwitch();
          onNavigate(item.route);
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={item.label}
        testID={testID ? `${testID}-tab-${item.route}` : undefined}
        className="flex-1 min-h-[44px] h-full items-center justify-center gap-0.5"
      >
        <View
          className={cn(
            'px-3.5 py-1 rounded-full overflow-hidden items-center justify-center',
            active && 'bg-primary/15'
          )}
          style={{ borderRadius: 999 }}
        >
          <Glyph
            name={item.glyph}
            size={20}
            color={color}
            strokeWidth={active ? 2.1 : 1.8}
          />
        </View>
        <Text
          numberOfLines={1}
          className={cn(
            'text-[11px] leading-[13px] text-center',
            active ? 'font-sans-semibold text-primary' : 'font-sans-medium text-muted-foreground'
          )}
          style={{
            color,
            fontFamily: active ? geistWeights.semiBold : geistWeights.medium,
            fontWeight: active ? '600' : '500',
          }}
        >
          {item.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      accessibilityRole="tablist"
      className={cn('border-t border-border flex-row items-center', className)}
      style={[
        {
          backgroundColor: colors.tabbar,
          borderTopColor: colors.separator,
          paddingBottom: Math.max(insets.bottom, 8),
          height: barHeight,
        },
        style,
      ]}
      testID={testID}
    >
      {/* 1. Home */}
      {renderTab(TAB_ITEMS[0])}

      {/* 2. Expenses */}
      {renderTab(TAB_ITEMS[1])}

      {/* 3. Center Action Button (+) */}
      <View className="flex-1 items-center justify-center">
        <TouchableOpacity
          onPress={onActionPress}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Add expense"
          testID={testID ? `${testID}-action-plus` : undefined}
          className="items-center justify-center rounded-full border border-primary/40"
          style={[
            {
              width: 48,
              height: 48,
              minWidth: 44,
              minHeight: 44,
              borderRadius: 24,
              backgroundColor: colors.accent,
              borderColor: scheme === 'dark' ? 'rgba(52, 211, 153, 0.4)' : 'rgba(4, 120, 87, 0.2)',
            },
            shadows.fab,
          ]}
        >
          <Glyph name="plus" size={24} color={colors.onAccent} strokeWidth={2.2} />
        </TouchableOpacity>
      </View>

      {/* 4. Due */}
      {renderTab(TAB_ITEMS[2])}

      {/* 5. Analytics */}
      {renderTab(TAB_ITEMS[3])}
    </View>
  );
}
