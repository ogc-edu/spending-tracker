/**
 * KeyboardScreen (plan 016 iOS parity) — wraps a form screen in a
 * KeyboardAvoidingView so the keyboard never covers focused inputs on
 * iOS (Android resizes the window natively). Applied to every screen with
 * a TextInput: expense form, commitment form, provider config, login,
 * register. Behavior is Platform-gated: 'padding' on iOS, undefined on
 * Android (the system adjustResize does the work).
 */
import { KeyboardAvoidingView, Platform } from 'react-native';
import { useTheme } from '@/theme';

export function KeyboardScreen({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {children}
    </KeyboardAvoidingView>
  );
}
