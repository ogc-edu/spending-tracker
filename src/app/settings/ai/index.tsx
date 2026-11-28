/**
 * /settings/ai — the AI provider hub (Settings → AI → Provider).
 *
 * Picks the ACTIVE provider among the CONFIGURED ones (those with a saved
 * key — no automatic fallback, plan 013) and links to each provider's BYOK
 * screen (/settings/ai/[provider]) where the key and model are set.
 * Values are re-read on focus: SecureStore + the `settings` row are the
 * source of truth, so returning from a provider screen refreshes the list.
 */
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { AIProviderName } from '@/ai/types';
import {
  AI_PROVIDERS,
  AiConfigService,
  type ConfigurableAIProvider,
} from '@/services/AiConfigService';
import { ActiveProviderSelector } from '@/components/ai/ActiveProviderSelector';
import { PROVIDER_LABELS } from '@/components/ai/providerMeta';
import { useToast } from '@/components/ToastProvider';
import { SettingsGroup, SettingsRow } from '@/components/ui/SettingsGroup';
import { spacing, typography, useTheme } from '@/theme';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface ProviderStatus {
  hasKey: boolean;
  model: string | null;
}

export default function AiSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { authService } = useAuth();
  const toast = useToast();
  const { colors } = useTheme();

  const config = useMemo(
    () => new AiConfigService(repositories().settings, authService),
    [authService],
  );

  const [configured, setConfigured] = useState<ConfigurableAIProvider[]>([]);
  const [active, setActive] = useState<AIProviderName | null>(null);
  const [status, setStatus] = useState<Partial<Record<ConfigurableAIProvider, ProviderStatus>>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [withKeys, current, ...perProvider] = await Promise.all([
        config.configuredProviders(),
        config.getActiveProvider(),
        ...AI_PROVIDERS.map((p) => config.getModelId(p)),
      ]);
      setConfigured(withKeys);
      setActive(current);
      setStatus(
        Object.fromEntries(
          AI_PROVIDERS.map((p, i) => [
            p,
            { hasKey: withKeys.includes(p), model: perProvider[i] ?? null },
          ]),
        ),
      );
      setError(null);
    } catch (err: unknown) {
      setError(errMsg(err));
    }
  }, [config]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const select = async (provider: ConfigurableAIProvider) => {
    if (provider === active) return;
    try {
      await config.setActiveProvider(provider);
      setActive(provider);
      toast.show(`${PROVIDER_LABELS[provider]} is now the active provider`);
    } catch (err: unknown) {
      toast.show(errMsg(err));
    }
  };

  const activeMissingModel =
    active === 'gemini' || active === 'deepseek' ? !status[active]?.model : false;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]} testID="ai-settings-screen">
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.xl },
        ]}
      >
        {error ? (
          <Text style={[styles.note, { color: colors.danger }]} testID="ai-settings-error">
            {error}
          </Text>
        ) : null}

        <SettingsGroup
          title="Active provider"
          footnote={
            activeMissingModel
              ? 'Pick a model for the active provider before asking AI.'
              : 'Only providers with a saved API key can be made active.'
          }
        >
          <View style={styles.selector}>
            <ActiveProviderSelector
              configured={configured}
              active={active}
              onSelect={(p) => void select(p)}
            />
          </View>
        </SettingsGroup>

        <SettingsGroup title="Providers">
          {AI_PROVIDERS.map((provider, i) => {
            const s = status[provider];
            return (
              <SettingsRow
                key={provider}
                label={PROVIDER_LABELS[provider]}
                sublabel={s?.model ? `Model · ${s.model}` : 'No model selected'}
                value={s?.hasKey ? 'Key saved' : 'Not set'}
                chevron
                isLast={i === AI_PROVIDERS.length - 1}
                onPress={() => router.push(`/settings/ai/${provider}` as never)}
                testID={`ai-settings-provider-${provider}`}
              />
            );
          })}
        </SettingsGroup>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.screenX, gap: spacing.sectionGap },
  selector: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  note: { fontSize: typography.caption },
});
