import React, { useRef } from 'react';
import {
  Modal,
  Pressable,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { MIN_TOUCH_TARGET, geistWeights, useTheme } from '@/theme';
import { useKeyboardInset } from '../keyboardInset';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  showClose?: boolean;
  closeLabel?: string;
  titleTestID?: string;
  closeButtonTestID?: string;
  children: React.ReactNode;
  cardTestID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function Sheet({
  visible,
  onClose,
  title,
  showClose = false,
  closeLabel = 'Close',
  titleTestID,
  closeButtonTestID,
  children,
  cardTestID,
  className,
  style,
}: SheetProps) {
  const { colors } = useTheme();
  const overlayRef = useRef<View>(null);
  const keyboardInset = useKeyboardInset(overlayRef);

  if (!visible) return null;

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <View
        ref={overlayRef}
        collapsable={false}
        className="flex-1 justify-end"
        style={{
          backgroundColor: colors.scrim,
          paddingBottom: keyboardInset,
        }}
      >
        <Pressable
          className="absolute inset-0"
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
        />
        <View
          className={cn(
            'bg-popover border-t border-border-strong rounded-t-3xl px-5 pt-2.5 pb-8',
            className
          )}
          style={[
            {
              backgroundColor: colors.sheet,
              borderColor: colors.separatorStrong,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
            },
            style,
          ]}
          testID={cardTestID}
        >
          <View
            className="self-center w-10 h-1 rounded-full mb-4 bg-muted-foreground/30"
            style={{ backgroundColor: colors.handle }}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
          {title ? (
            <View className="flex-row items-center justify-between mb-4 gap-3">
              <Text
                className="text-[17px] leading-[22px] font-sans-semibold text-foreground flex-1"
                style={{
                  color: colors.text,
                  fontFamily: geistWeights.semiBold,
                }}
                testID={titleTestID}
              >
                {title}
              </Text>
              {showClose ? (
                <Pressable
                  onPress={onClose}
                  className="w-11 h-11 rounded-full items-center justify-center bg-secondary/80 border border-border -mr-1.5"
                  style={{
                    width: MIN_TOUCH_TARGET,
                    height: MIN_TOUCH_TARGET,
                    minWidth: MIN_TOUCH_TARGET,
                    minHeight: MIN_TOUCH_TARGET,
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={closeLabel}
                  testID={closeButtonTestID}
                >
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}
