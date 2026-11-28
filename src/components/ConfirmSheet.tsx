/**
 * ConfirmSheet (plan 016; plan 018 chrome) — the SINGLE destructive-confirm
 * implementation, composed from the shared `Sheet` + `Button` primitives.
 *
 * Contract:
 *  - `onConfirm` runs exactly once per visible session: while `busy` the
 *    confirm button is disabled (native) AND the handler re-checks `busy`.
 *  - The sheet does NOT auto-close — the caller owns `visible`.
 *  - Buttons are ≥48pt (`Button` primitive) with accessible roles/labels.
 */
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { geistWeights, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';

export interface ConfirmSheetProps {
  visible: boolean;
  title: string;
  message: string;
  /** The destructive action label — defaults to "Delete". */
  confirmLabel?: string;
  cancelLabel?: string;
  /** While true (a write is in flight) the confirm button is disabled. */
  busy?: boolean;
  onConfirm(): void;
  onCancel(): void;
}

export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmSheetProps) {
  const { colors } = useTheme();

  return (
    <Sheet
      visible={visible}
      onClose={onCancel}
      closeLabel="Close confirmation"
      cardTestID="confirm-sheet"
    >
      <Text
        className="text-lg font-sans-bold text-foreground mb-2 leading-6"
        style={{ color: colors.text, fontFamily: geistWeights.bold }}
        testID="confirm-sheet-title"
      >
        {title}
      </Text>
      <Text
        className="text-[15px] font-sans text-muted-foreground leading-[22px] mb-6"
        style={{ color: colors.textSecondary, fontFamily: geistWeights.regular }}
        testID="confirm-sheet-message"
      >
        {message}
      </Text>
      <View className="flex-row gap-3">
        <Button
          label={cancelLabel}
          variant="secondary"
          flex
          onPress={onCancel}
          disabled={busy}
          testID="confirm-sheet-cancel"
        />
        <Button
          label={confirmLabel}
          variant="danger"
          flex
          busy={busy}
          disabled={busy}
          onPress={() => {
            if (busy) return;
            haptics.deleteConfirm();
            onConfirm();
          }}
          testID="confirm-sheet-confirm"
        />
      </View>
    </Sheet>
  );
}
