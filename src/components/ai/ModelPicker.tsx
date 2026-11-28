/**
 * Plan 013 — ModelPicker: the discovered-model selector, or the manual model-ID
 * field shown when discovery failed but the key is valid (plan §Edge cases,
 * AI-8). No model ids are hardcoded anywhere — the list comes from discovery;
 * manual entry carries whatever the user types.
 */
import { TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ModelInfo } from '@/ai/types';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';

export function ModelPicker({
  models,
  selected,
  onSelect,
  manual,
  manualValue,
  onManualChange,
}: {
  models: ModelInfo[];
  /** The persisted selection (highlighted when still discoverable). */
  selected: string | null;
  onSelect: (modelId: string) => void;
  /** Discovery failed → show the manual-ID entry instead of the list. */
  manual: boolean;
  manualValue: string;
  onManualChange: (text: string) => void;
}) {
  const { colors, scheme } = useTheme();

  if (manual) {
    return (
      <View className="gap-2.5 my-1" testID="ai-model-manual">
        <Text
          numberOfLines={1}
          className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
        >
          Model ID (manual)
        </Text>
        <Input
          value={manualValue}
          onChangeText={onManualChange}
          placeholder="Enter a model ID"
          autoCapitalize="none"
          autoCorrect={false}
          testID="ai-model-manual-input"
        />
        <Text
          className="text-xs leading-4 font-sans text-muted-foreground"
        >
          Discovery failed — enter the model ID manually (must be valid for the test to pass).
        </Text>
        <Button
          label="Use this model"
          variant="primary"
          size="sm"
          disabled={!manualValue.trim()}
          onPress={() => manualValue.trim() && onSelect(manualValue.trim())}
          className="self-start"
          testID="ai-model-manual-use"
        />
      </View>
    );
  }

  if (models.length === 0) {
    return (
      <View className="py-1" testID="ai-model-empty">
        <Text
          className="text-xs leading-4 font-sans text-muted-foreground"
        >
          Test the connection to discover available models.
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-2 my-1" testID="ai-model-list">
      <Text
        numberOfLines={1}
        className="text-[13px] leading-[18px] font-sans-medium text-muted-foreground"
      >
        Model
      </Text>
      {models.map((m) => {
        const active = m.id === selected;
        return (
          <TouchableOpacity
            key={m.id}
            onPress={() => onSelect(m.id)}
            activeOpacity={0.75}
            className={cn(
              'flex-row items-center gap-2.5 rounded-xl border min-h-[48px] px-3 py-2.5',
              active
                ? 'border-primary bg-primary/10'
                : 'border-border bg-secondary'
            )}
            style={{
              borderColor: active ? colors.accent : colors.separator,
              backgroundColor: active
                ? scheme === 'dark'
                  ? 'rgba(16,185,129,0.12)'
                  : colors.selectedBg
                : colors.fill,
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            testID={`ai-model-option-${m.id}`}
          >
            <Ionicons
              name={active ? 'radio-button-on' : 'radio-button-off'}
              size={18}
              color={active ? colors.accent : colors.textTertiary}
            />
            <View className="flex-1 min-w-0">
              <Text
                numberOfLines={1}
                className={cn(
                  'text-sm leading-[18px] font-sans-semibold',
                  active ? 'text-primary' : 'text-foreground'
                )}
                style={{
                  color: active ? colors.accent : colors.text,
                  fontFamily: geistWeights.semiBold,
                }}
              >
                {m.id}
              </Text>
              {m.label && m.label !== m.id ? (
                <Text
                  numberOfLines={1}
                  className="text-xs leading-4 font-sans text-muted-foreground mt-0.5"
                >
                  {m.label}
                </Text>
              ) : null}
            </View>
            {active ? <Badge variant="default" label="Selected" /> : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
