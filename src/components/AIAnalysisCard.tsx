/**
 * AIAnalysisCard — SHARED result surface for every contextual AI action
 * (plans 013–015 / PRD AI-2, AI-4).
 *
 * Three states, all non-blocking:
 *  - pending: a request is in flight (ActivityIndicator + caption);
 *  - typed error: an AIUnavailableError rendered inline with a Retry action;
 *  - result: a Zod-validated AIResult (summary + points).
 *
 * Renders nothing when idle so callers can mount it unconditionally.
 * Preserves test contracts:
 *  - testID="ai-analysis-card"
 *  - testID="ai-analysis-label"
 *  - testID="ai-analysis-pending"
 *  - testID="ai-analysis-error"
 *  - testID="ai-analysis-error-message"
 *  - testID="ai-analysis-retry"
 *  - testID="ai-analysis-result"
 *  - testID="ai-analysis-summary"
 *  - testID="ai-analysis-point-{index}"
 */
import { ActivityIndicator, View } from 'react-native';
import type { AIErrorReason, AIResult } from '@/ai/types';
import { AIUnavailableError } from '@/ai/errors';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme';

/** Fixed user-facing message per typed failure reason — never raw provider text. */
export const AI_ERROR_LABELS: Record<AIErrorReason, string> = {
  offline: "You're offline — check your connection and try again.",
  timeout: 'The request timed out — please retry.',
  http: 'The provider returned an error — please retry.',
  invalidKey: 'The API key was rejected — check it in Settings.',
  modelUnavailable: 'The selected model is unavailable — pick another in Settings.',
  invalidResponse: 'The AI returned an unexpected response — please retry.',
  unknown: 'Something went wrong — please retry.',
};

/** Label for a typed error: fixed per reason; `unknown` may carry context. */
function errorMessage(error: AIUnavailableError): string {
  if (error.reason === 'unknown' && error.message) return error.message;
  return AI_ERROR_LABELS[error.reason];
}

/** One analysis action's UI state — owned by the caller, driven by AIService. */
export interface AIAnalysisState {
  /** A request is in flight; callers must ignore further taps while true. */
  pending: boolean;
  /** Typed failure (AI-4) — rendered inline with Retry, nothing else blocks. */
  error: AIUnavailableError | null;
  /** Validated provider output (summary + points) — presentation only. */
  result: AIResult | null;
  /** Re-run the analysis (clears the error, starts a fresh request). */
  onRetry(): void;
}

/**
 * Shared analysis card. Returns null when idle.
 * `label` is an optional small header (e.g. the analyzed month).
 */
export function AIAnalysisCard({
  pending,
  error,
  result,
  onRetry,
  label = null,
}: AIAnalysisState & { label?: string | null }) {
  const { colors } = useTheme();
  if (!pending && !error && !result) return null;

  return (
    <Card
      tone={error ? 'danger' : 'tint'}
      className={error ? 'mt-3 p-4 gap-2.5 rounded-2xl' : 'mt-3 p-4 gap-2.5 rounded-2xl border-primary/40'}
      testID="ai-analysis-card"
    >
      {label ? (
        <Badge
          variant="secondary"
          label={label}
          testID="ai-analysis-label"
        />
      ) : null}

      {pending ? (
        <View className="flex-row items-center gap-2.5 py-1" testID="ai-analysis-pending">
          <ActivityIndicator color={colors.accent} />
          <Text
            className="text-sm font-sans-medium text-muted-foreground"
          >
            Analyzing…
          </Text>
        </View>
      ) : null}

      {error ? (
        <View className="gap-2.5" testID="ai-analysis-error">
          <Text
            className="text-sm font-sans-medium text-destructive leading-5"
            testID="ai-analysis-error-message"
          >
            {errorMessage(error)}
          </Text>
          <Button
            variant="outline"
            size="sm"
            label="Retry"
            icon="refresh-outline"
            onPress={onRetry}
            accessibilityLabel="Retry the analysis"
            className="self-start"
            testID="ai-analysis-retry"
          />
        </View>
      ) : null}

      {!pending && !error && result ? (
        <View className="gap-2" testID="ai-analysis-result">
          <Text
            className="text-sm font-sans-semibold text-foreground leading-5"
            testID="ai-analysis-summary"
          >
            {result.summary}
          </Text>
          {result.points.map((point, index) => (
            <View
              key={index}
              className="flex-row items-start gap-2.5"
              testID={`ai-analysis-point-${index}`}
            >
              <View
                className="w-1.5 h-1.5 rounded-full bg-primary mt-2"
              />
              <Text
                className="flex-1 text-sm font-sans text-muted-foreground leading-5"
              >
                {point}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
