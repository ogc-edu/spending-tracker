import React, { useState } from 'react';
import {
  Keyboard,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { MAX_QUESTION_CHARS } from '@/ai/types';
import { AIAnalysisCard, type AIAnalysisState } from '@/components/AIAnalysisCard';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme';

export const ASK_SUGGESTIONS = [
  'What do I need to pay by the end of this month?',
  'Explain my next month commitment',
  'Where is most of my money going?',
  'How does my spending compare to what is due?',
] as const;

export interface AskAiSheetProps {
  visible: boolean;
  onClose: () => void;
  ai: AIAnalysisState;
  label?: string | null;
  onSubmit: (question: string) => void;
  disabled?: boolean;
}

const LABEL_MAX_CHARS = 90;

function displayLabel(label: string | null): string | null {
  if (!label) return null;
  return label.length > LABEL_MAX_CHARS ? `${label.slice(0, LABEL_MAX_CHARS - 1)}…` : label;
}

export function AskAiSheet({
  visible,
  onClose,
  ai,
  label = null,
  onSubmit,
  disabled = false,
}: AskAiSheetProps) {
  const { colors } = useTheme();
  const [text, setText] = useState('');

  const canSend = text.trim().length > 0 && !ai.pending && !disabled;

  const submit = (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || ai.pending || disabled) return;
    setText('');
    Keyboard.dismiss();
    onSubmit(trimmed);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Ask about your money"
      showClose
      titleTestID="ask-ai-sheet-title"
      cardTestID="ask-ai-sheet"
    >
      <View testID="ai-daily-insight" className="gap-3">
        <View testID="ask-ai-card" className="gap-2.5">
          <Text
            numberOfLines={1}
            className="text-xs leading-4 font-sans-medium text-muted-foreground"
          >
            Private: only totals and category names are shared, never your notes.
          </Text>

          {/* Suggestions row — bleed horizontally inside sheet so last chip never clips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            className="-mx-5 grow-0"
            contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 4, gap: 8 }}
            testID="ask-ai-suggestions"
          >
            {ASK_SUGGESTIONS.map((suggestion, index) => (
              <Chip
                key={suggestion}
                label={suggestion}
                disabled={ai.pending || disabled}
                onPress={() => submit(suggestion)}
                className="shrink-0"
                testID={`ask-ai-suggestion-${index}`}
              />
            ))}
          </ScrollView>

          {/* Bordered rounded-2xl input bar with embedded emerald send IconButton */}
          <View
            className="flex-row items-center rounded-full border border-border bg-secondary pl-4 pr-1.5 py-1 min-h-[54px] mt-1 gap-2"
          >
            <TextInput
              value={text}
              onChangeText={setText}
              onSubmitEditing={() => submit(text)}
              placeholder="Ask a question about your money…"
              placeholderTextColor={colors.textTertiary}
              className="flex-1 text-sm font-sans-medium py-2.5 text-foreground"
              maxLength={MAX_QUESTION_CHARS}
              returnKeyType="send"
              editable={!disabled}
              accessibilityLabel="Ask a question about your money"
              testID="ask-ai-input"
            />
            <IconButton
              icon={ai.pending ? 'hourglass-outline' : 'arrow-up'}
              variant={canSend ? 'primary' : 'secondary'}
              disabled={!canSend}
              onPress={() => submit(text)}
              accessibilityLabel="Send question"
              size={44}
              glyphSize={18}
              testID="ask-ai-send"
            />
          </View>

          {/* Shared AI Analysis Result */}
          <AIAnalysisCard label={displayLabel(label)} {...ai} />
        </View>
      </View>
    </Sheet>
  );
}
