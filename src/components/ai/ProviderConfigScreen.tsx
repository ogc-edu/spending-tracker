/**
 * Plan 013 — ProviderConfigScreen: per-provider BYOK configuration (PRD AI-6..10).
 * Restyled to RNR primitives + NativeWind + useTheme for new UI design system.
 *
 * Flow: masked key field (paste/add/replace) → Test Connection (distinct
 * ✓/✕ results, never the raw credential) → discovered model picker, or a
 * manual model-ID entry when discovery fails but the key is valid. The active
 * provider is chosen on the Settings screen, among configured providers only.
 *
 * Keys live ONLY in component state while editing and are written straight to
 * SecureStore on save (plan §Requirements). The stored key is held transiently
 * in memory for test/discovery calls — never rendered, never logged.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import type { AIService } from '@/ai/AIService';
import type { ModelInfo, TestResult, TestStep } from '@/ai/types';
import type { AiConfigService, ConfigurableAIProvider } from '@/services/AiConfigService';
import { KeyboardAwareScrollView } from '@/components/KeyboardAwareScrollView';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/input';
import { SettingsGroup } from '@/components/ui/SettingsGroup';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme';
import { maskKeySuffix } from './ProviderRow';
import { PROVIDER_LABELS } from './providerMeta';
import { ModelPicker } from './ModelPicker';
import { TestResultBadge } from './TestResultBadge';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Human label for a live Test Connection step (why it can take a while). */
function stepLabel(step: TestStep): string {
  switch (step.phase) {
    case 'discovering':
      return 'Discovering available models…';
    case 'testing':
      return `Testing ${step.modelId}…`;
    case 'unavailable':
      return `${step.modelId} unavailable — trying next…`;
  }
}

export function ProviderConfigScreen({
  provider,
  config,
  service,
}: {
  provider: ConfigurableAIProvider;
  config: AiConfigService;
  /** The AIService facade — the UI never calls providers directly (plan ¶10). */
  service: Pick<AIService, 'testConnection' | 'listModels'>;
}) {
  const { colors } = useTheme();

  const [keyText, setKeyText] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [storedKey, setStoredKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [testStep, setTestStep] = useState<TestStep | null>(null);
  const [testStopped, setTestStopped] = useState(false);
  const testAbortRef = useRef<AbortController | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [discoveryFailed, setDiscoveryFailed] = useState(false);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [model, setModel] = useState<string | null>(null);
  const [manualId, setManualId] = useState('');
  const [removing, setRemoving] = useState(false);
  const [ready, setReady] = useState(false);

  const providerLabel = PROVIDER_LABELS[provider];
  /** Discovery failure only degrades to manual entry when the key itself tested OK. */
  const showManual = discoveryFailed && testResult?.ok === true;

  /** Refresh the discovered model list with the given key. */
  const discover = useCallback(
    async (key: string) => {
      setDiscoveryLoading(true);
      setDiscoveryFailed(false);
      try {
        const list = await service.listModels(provider, key);
        setModels(list);
      } catch {
        setModels([]);
        setDiscoveryFailed(true);
      } finally {
        setDiscoveryLoading(false);
      }
    },
    [provider, service],
  );

  // Mount: load key presence (+ masked suffix), persisted model, and when a
  // key exists run discovery so the picker is populated immediately.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const key = await config.getKey(provider);
      const prefs = await config.getModelId(provider);
      if (cancelled) return;
      if (key) {
        setHasKey(true);
        setStoredKey(key);
        setModel(prefs);
        setDiscoveryLoading(true);
        try {
          const list = await service.listModels(provider, key);
          if (!cancelled) setModels(list);
        } catch {
          if (!cancelled) {
            setModels([]);
            setDiscoveryFailed(true);
          }
        } finally {
          if (!cancelled) setDiscoveryLoading(false);
        }
      } else {
        setModel(prefs);
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [config, provider, service]);

  // Abort any in-flight test when leaving the screen (unmount).
  useEffect(() => () => testAbortRef.current?.abort(), []);

  const effectiveKey = keyText.trim() || storedKey;

  const runTest = async () => {
    if (!effectiveKey) return;
    const controller = new AbortController();
    testAbortRef.current = controller;
    setTesting(true);
    setTestResult(null);
    setTestStopped(false);
    setTestStep({ phase: 'discovering' });
    try {
      const result = await service.testConnection(provider, effectiveKey, {
        signal: controller.signal,
        onStep: setTestStep,
      });
      if (controller.signal.aborted) return;
      setTestResult(result);
      if (result.ok) await discover(effectiveKey);
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      setTestResult({ ok: false, reason: 'unknown' });
      Alert.alert('Test Connection', errMsg(error));
    } finally {
      if (controller.signal.aborted) {
        setTestStep(null);
        setTestStopped(true);
      }
      setTesting(false);
      testAbortRef.current = null;
    }
  };

  /** Stop the in-flight test: aborts the request and ignores its outcome. */
  const stopTest = () => {
    testAbortRef.current?.abort();
  };

  const saveKey = async () => {
    const key = keyText.trim();
    if (!key) return;
    setSaving(true);
    try {
      await config.setKey(provider, key);
      setHasKey(true);
      setStoredKey(key);
      setKeyText('');
      setTestResult(null);
      void discover(key);
    } catch (error: unknown) {
      Alert.alert('Save key', errMsg(error));
    } finally {
      setSaving(false);
    }
  };

  /** Persist the selected model immediately (non-secret settings pref). */
  const selectModel = async (modelId: string) => {
    setModel(modelId);
    try {
      await config.setModelId(provider, modelId);
    } catch (error: unknown) {
      Alert.alert('Select model', errMsg(error));
    }
  };

  const removeKey = () => {
    Alert.alert(
      'Remove key',
      `Remove your ${providerLabel} key? If ${providerLabel} is the active provider, the active choice is cleared too.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setRemoving(true);
            try {
              await config.removeKey(provider);
              setHasKey(false);
              setStoredKey(null);
              setKeyText('');
              setModels([]);
              setDiscoveryFailed(false);
              setTestResult(null);
              setModel(await config.getModelId(provider));
            } catch (error: unknown) {
              Alert.alert('Remove key', errMsg(error));
            } finally {
              setRemoving(false);
            }
          },
        },
      ],
    );
  };

  if (!ready) {
    return (
      <View
        className="flex-1 items-center justify-center bg-background"
      >
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  return (
    <KeyboardAwareScrollView
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 48,
        gap: 20,
      }}
      testID="provider-config-screen"
    >
      <View className="gap-1">
        <Text
          className="text-2xl leading-[30px] font-sans-bold text-foreground"
        >
          {providerLabel}
        </Text>
        <Text
          className="text-[13px] leading-[18px] font-sans text-muted-foreground"
        >
          Bring your own {providerLabel} API key. The key is stored securely on this device and sent
          only to {providerLabel}.
        </Text>
      </View>

      {/* API Key Group */}
      <SettingsGroup title="API key">
        <View className="p-3.5 gap-3">
          <Input
            value={keyText}
            onChangeText={setKeyText}
            placeholder={
              hasKey ? 'Enter a new key to replace the current one' : 'Paste your API key'
            }
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            testID="ai-key-input"
          />

          {hasKey && storedKey ? (
            <Text
              numberOfLines={1}
              className="text-xs leading-4 font-sans-medium text-muted-foreground"
              testID="ai-key-masked"
            >
              Current key: {maskKeySuffix(storedKey)}
            </Text>
          ) : null}

          <View className="flex-row items-center gap-2">
            <Button
              label={hasKey ? 'Replace key' : 'Save key'}
              variant="primary"
              size="sm"
              flex
              busy={saving}
              disabled={!keyText.trim() || saving}
              onPress={() => void saveKey()}
              testID="ai-save-key-button"
            />

            {hasKey ? (
              <Button
                label="Remove"
                variant="outline"
                size="sm"
                icon="trash-outline"
                disabled={removing}
                onPress={removeKey}
                testID="ai-remove-key-button"
              />
            ) : null}
          </View>
        </View>
      </SettingsGroup>

      {/* Connection Group */}
      <SettingsGroup title="Connection">
        <View className="p-3.5 gap-3">
          <View className="flex-row items-center gap-2">
            <Button
              label={testing ? 'Testing…' : 'Test Connection'}
              variant="secondary"
              size="sm"
              flex
              busy={testing}
              icon={testing ? undefined : 'sparkles-outline'}
              disabled={!effectiveKey || testing}
              onPress={() => void runTest()}
              testID="ai-test-button"
            />

            {testing ? (
              <Button
                label="Stop"
                variant="destructive"
                size="sm"
                icon="stop-circle-outline"
                onPress={stopTest}
                testID="ai-stop-test-button"
              />
            ) : null}
          </View>

          {testing && testStep ? (
            <View className="flex-row items-center gap-2" testID="ai-test-step">
              <View
                className="w-1.5 h-1.5 rounded-full bg-primary"
                style={{ backgroundColor: colors.accent }}
              />
              <Text
                numberOfLines={1}
                className="flex-1 text-xs leading-4 font-sans text-muted-foreground"
              >
                {stepLabel(testStep)}
              </Text>
            </View>
          ) : null}

          {testStopped ? (
            <Text
              numberOfLines={1}
              className="text-xs leading-4 font-sans text-muted-foreground"
              testID="ai-test-stopped"
            >
              Connection test stopped.
            </Text>
          ) : null}

          {!effectiveKey ? (
            <Text
              numberOfLines={1}
              className="text-xs leading-4 font-sans text-muted-foreground"
            >
              Enter a key to test the connection.
            </Text>
          ) : null}

          <TestResultBadge result={testResult} providerLabel={providerLabel} />
        </View>
      </SettingsGroup>

      {/* Model Selection Group */}
      <SettingsGroup title="Model">
        <View className="p-3.5 gap-3">
          {discoveryLoading ? (
            <ActivityIndicator
              className="self-center py-4"
              color={colors.accent}
              testID="ai-model-loading"
            />
          ) : (
            <ModelPicker
              models={models}
              selected={model}
              onSelect={selectModel}
              manual={showManual}
              manualValue={manualId}
              onManualChange={setManualId}
            />
          )}
        </View>
      </SettingsGroup>
    </KeyboardAwareScrollView>
  );
}
