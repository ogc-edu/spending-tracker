/**
 * Plan 013 — ProviderRow: one card in the Settings AI Provider section.
 * Shows the provider name + status: "Not configured" (muted) or a masked key
 * suffix (e.g. ••••••••••••ABCD) — never the full credential. Tapping opens
 * the provider's config screen.
 */
import { Ionicons } from '@expo/vector-icons';
import { TouchableOpacity, View } from 'react-native';
import type { ConfigurableAIProvider } from '@/services/AiConfigService';
import { Text } from '@/components/ui/text';
import { tabularNumsVariant, useTheme } from '@/theme';
import { PROVIDER_ICONS, PROVIDER_LABELS } from './providerMeta';

export const MASK_BULLETS = '•'.repeat(12);

/** Mask a key for display: 12 bullets + the last `visible` chars (••••••••••••ABCD). */
export function maskKeySuffix(key: string, visible = 4): string {
  if (key.length <= visible) return '•'.repeat(key.length);
  return MASK_BULLETS + key.slice(-visible);
}

export function ProviderRow({
  provider,
  configured,
  suffix,
  onPress,
}: {
  provider: ConfigurableAIProvider;
  configured: boolean;
  /** Masked key suffix (only meaningful when configured). */
  suffix: string | null;
  onPress: () => void;
}) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      className="flex-row items-center rounded-xl border border-border bg-card min-h-[56px] px-3.5 py-3 mb-2 gap-3"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.separator,
      }}
      accessibilityRole="button"
      accessibilityLabel={`${PROVIDER_LABELS[provider]} settings`}
      testID={`ai-provider-row-${provider}`}
    >
      <Ionicons
        name={PROVIDER_ICONS[provider]}
        size={20}
        color={colors.accent}
      />
      <View className="flex-1 min-w-0 gap-0.5">
        <Text
          numberOfLines={1}
          className="text-[15px] leading-5 font-sans-semibold text-foreground"
        >
          {PROVIDER_LABELS[provider]}
        </Text>
        <Text
          numberOfLines={1}
          className="text-[13px] leading-[18px] font-sans text-muted-foreground"
          style={[
            { color: colors.textSecondary },
            configured && { fontVariant: tabularNumsVariant },
          ]}
          testID={`ai-provider-status-${provider}`}
        >
          {configured && suffix ? suffix : 'Not configured'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
    </TouchableOpacity>
  );
}
