/**
 * Plan 013 — ActiveProviderSelector: the "Active AI Provider" picker.
 * Options are CONFIGURED providers only; nothing configured renders the
 * "No AI provider configured" empty state. No automatic fallback — the user
 * picks the active provider explicitly, one tap to switch.
 */
import { TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AIProviderName } from '@/ai/types';
import type { ConfigurableAIProvider } from '@/services/AiConfigService';
import { Badge } from '@/components/ui/Badge';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';
import { PROVIDER_ICONS, PROVIDER_LABELS } from './providerMeta';

export function ActiveProviderSelector({
  configured,
  active,
  onSelect,
}: {
  configured: ConfigurableAIProvider[];
  active: AIProviderName | null;
  onSelect: (provider: ConfigurableAIProvider) => void;
}) {
  const { colors, scheme } = useTheme();

  if (configured.length === 0) {
    return (
      <View
        className="flex-row items-center gap-3 rounded-xl border border-border bg-secondary px-3.5 py-3 mb-4"
        style={{
          backgroundColor: colors.fill,
          borderColor: colors.separator,
        }}
        testID="ai-active-selector-empty"
      >
        <Ionicons name="sparkles-outline" size={18} color={colors.textTertiary} />
        <View className="flex-1 min-w-0 gap-0.5">
          <Text
            numberOfLines={1}
            className="text-sm leading-[18px] font-sans-semibold text-foreground"
          >
            No AI provider configured
          </Text>
          <Text
            numberOfLines={1}
            className="text-xs leading-4 font-sans text-muted-foreground"
          >
            Configure Gemini or DeepSeek to enable AI analysis.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View className="gap-2 mb-4" testID="ai-active-selector">
      {configured.map((provider) => {
        const isActive = active === provider;
        return (
          <TouchableOpacity
            key={provider}
            onPress={() => onSelect(provider)}
            activeOpacity={0.75}
            className={cn(
              'flex-row items-center gap-2.5 rounded-xl border min-h-[48px] px-3.5 py-3',
              isActive
                ? 'border-primary bg-primary/10'
                : 'border-border bg-secondary/50'
            )}
            style={{
              backgroundColor: isActive
                ? scheme === 'dark'
                  ? 'rgba(16,185,129,0.12)'
                  : colors.selectedBg
                : colors.fill,
              borderColor: isActive ? colors.accent : colors.separator,
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: isActive }}
            testID={`ai-active-option-${provider}`}
          >
            <Ionicons
              name={PROVIDER_ICONS[provider]}
              size={18}
              color={isActive ? colors.accent : colors.textTertiary}
            />
            <Text
              numberOfLines={1}
              className={cn(
                'flex-1 text-sm leading-[18px] font-sans-semibold',
                isActive ? 'text-primary' : 'text-foreground'
              )}
              style={{
                color: isActive ? colors.accent : colors.text,
                fontFamily: geistWeights.semiBold,
              }}
            >
              {PROVIDER_LABELS[provider]}
            </Text>
            {isActive ? (
              <Badge
                variant="default"
                label="Active"
                testID={`ai-active-tag-${provider}`}
              />
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
