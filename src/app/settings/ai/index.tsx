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
import { ScrollView, View } from 'react-native';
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
import { Card } from '@/components/ui/Card';
import { SettingsGroup, SettingsRow } from '@/components/ui/SettingsGroup';
import { Text } from '@/components/ui/text';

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
    <View
      className="flex-1 bg-background"
      testID="ai-settings-screen"
    >
      <ScrollView
        contentContainerStyle={{
          padding: 16,
          gap: 20,
          paddingBottom: Math.max(insets.bottom, 16) + 24,
        }}
      >
        {error ? (
          <Card tone="danger" className="p-3.5" testID="ai-settings-error">
            <Text
              className="text-xs leading-4 font-sans-medium text-destructive"
            >
              {error}
            </Text>
          </Card>
        ) : null}

        <SettingsGroup
          title="Active provider"
          footnote={
            activeMissingModel
              ? 'Pick a model for the active provider before asking AI.'
              : 'Only providers with a saved API key can be made active.'
          }
        >
          <View className="px-3.5 pt-3.5">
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
