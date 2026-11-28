/**
 * Plan 013 — TestResultBadge: the inline Test Connection outcome (AI-7).
 * Distinct, user-addressable failure labels per reason — never the raw
 * credential and never raw error text from the provider.
 */
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme';
import type { TestResult, TestResultReason } from '@/ai/types';

export const TEST_RESULT_LABELS: Record<TestResultReason, string> = {
  invalidKey: 'Invalid API key — check it and try again',
  quota: 'Quota or rate limit reached — try again later',
  modelUnavailable: 'Model unavailable — pick another model',
  network: 'Network error — check your connection',
  unknown: 'Unexpected error — try again',
};

export function TestResultBadge({
  result,
  providerLabel,
}: {
  result: TestResult | null;
  providerLabel: string;
}) {
  const { colors, scheme } = useTheme();

  if (!result) return null;

  if (result.ok) {
    return (
      <View
        className="rounded-xl border border-primary/40 bg-primary/15 px-3 py-2.5 my-1"
        style={{
          backgroundColor:
            scheme === 'dark' ? 'rgba(16,185,129,0.15)' : colors.selectedBg,
          borderColor: colors.accent,
        }}
        testID="ai-test-result-ok"
      >
        <Text
          numberOfLines={1}
          className="text-sm leading-[18px] font-sans-semibold text-primary"
        >
          ✓ {providerLabel} connection successful
        </Text>
      </View>
    );
  }

  return (
    <View
      className="rounded-xl border border-destructive/40 bg-destructive/15 px-3 py-2.5 my-1"
      style={{
        backgroundColor:
          scheme === 'dark' ? 'rgba(251,113,133,0.15)' : 'rgba(190,18,60,0.08)',
        borderColor: colors.danger,
      }}
      testID={`ai-test-result-${result.reason}`}
    >
      <Text
        numberOfLines={1}
        className="text-sm leading-[18px] font-sans-semibold text-destructive"
      >
        ✕ {TEST_RESULT_LABELS[result.reason]}
      </Text>
    </View>
  );
}
