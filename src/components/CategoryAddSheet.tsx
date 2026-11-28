import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/input';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';
import { CATEGORY_ICON_CHOICES } from './categoryMeta';

export interface CategoryAddSheetProps {
  visible: boolean;
  /** Called with the validated (trimmed, non-empty) name + chosen icon. */
  onSave(name: string, icon: string): Promise<void> | void;
  onCancel(): void;
}

export function CategoryAddSheet({ visible, onSave, onCancel }: CategoryAddSheetProps) {
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string>(CATEGORY_ICON_CHOICES[0] ?? 'grid-outline');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reset = (): void => {
    setName('');
    setIcon(CATEGORY_ICON_CHOICES[0] ?? 'grid-outline');
    setError(null);
    setSaving(false);
  };

  const onClose = (): void => {
    reset();
    onCancel();
  };

  const onSavePress = async (): Promise<void> => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a category name');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(trimmed, icon);
      reset();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  };

  if (!visible) return null;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Add category"
      titleTestID="category-add-title"
      closeLabel="Close"
      cardTestID="category-add-sheet"
    >
      <Text
        className="text-sm leading-[18px] font-sans-semibold text-foreground mt-3 mb-1.5"
        style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
        nativeID="category-add-label-name"
      >
        Name
      </Text>
      <Input
        className={cn(
          'bg-secondary',
          error ? 'border-destructive' : 'border-border',
        )}
        style={{
          color: colors.text,
          backgroundColor: colors.fill,
          borderColor: error ? colors.danger : colors.separator,
        }}
        value={name}
        onChangeText={setName}
        placeholder="e.g. Pets"
        placeholderTextColor={colors.textTertiary}
        maxLength={24}
        autoFocus
        editable={!saving}
        accessibilityLabel="New category name"
        accessibilityLabelledBy="category-add-label-name"
        testID="category-add-name"
      />
      {error ? (
        <Text
          className="mt-1 text-xs leading-4 text-destructive"
          style={{ color: colors.danger, fontFamily: geistWeights.regular }}
          testID="category-add-error"
        >
          {error}
        </Text>
      ) : null}

      <Text
        className="text-sm leading-[18px] font-sans-semibold text-foreground mt-4 mb-2"
        style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
      >
        Icon
      </Text>
      <View className="flex-row flex-wrap gap-2 mb-4">
        {CATEGORY_ICON_CHOICES.map((choice) => {
          const selected = icon === choice;
          return (
            <Pressable
              key={choice}
              onPress={() => setIcon(choice)}
              className={cn(
                'w-11 h-11 min-w-[44px] min-h-[44px] rounded-[10px] border items-center justify-center',
                selected
                  ? 'bg-primary border-primary'
                  : 'bg-secondary border-border',
              )}
              style={{
                width: 44,
                height: 44,
                backgroundColor: selected ? colors.accent : colors.fill,
                borderColor: selected ? colors.accent : colors.separator,
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${choice} icon${selected ? ', selected' : ''}`}
              testID={`category-add-icon-${choice}`}
            >
              <Ionicons
                name={choice as never}
                size={20}
                color={selected ? colors.onAccent : colors.textTertiary}
              />
            </Pressable>
          );
        })}
      </View>

      <View className="gap-2 mt-2 pb-2">
        <Button
          label="Save category"
          variant="primary"
          busy={saving}
          disabled={saving || name.trim() === ''}
          onPress={() => void onSavePress()}
          testID="category-add-save"
        />
        <Button
          label="Cancel"
          variant="secondary"
          disabled={saving}
          onPress={onClose}
          testID="category-add-cancel"
        />
      </View>
    </Sheet>
  );
}
