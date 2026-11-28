/**
 * ToastProvider (plan 016 / ARCH §11 "Write failures → user-visible toast")
 * — the ONE transient error/feedback surface for writes.
 * Properties: transient ≈2.5 s, non-modal (pointerEvents="none"), one at a time,
 * anchored `barHeight + 12` when the TabBar is mounted (it reports its own
 * height, which already includes the bottom inset), else `insets.bottom + 12`.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Toast, type ToastTone } from '@/components/ui/Toast';
import { TabBarHeightSetterContext } from '@/components/ui/TabBar';

export const TOAST_DURATION_MS = 2500;

export interface ToastApi {
  /** Show a transient toast, replacing any visible one. */
  show(message: string, tone?: ToastTone): void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** The visible toast; id lets a rapid second show replace the first cleanly. */
interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

function inferTone(message: string, explicitTone?: ToastTone): ToastTone {
  if (explicitTone) return explicitTone;
  const lower = message.trim().toLowerCase();
  if (lower.startsWith('could not') || lower.startsWith('failed') || lower.startsWith('error')) {
    return 'error';
  }
  return 'default';
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [tabBarH, setTabBarH] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(0);
  // useState initializer creates the Animated.Value once, stably (the
  // react-compiler refs rule forbids reading useRef().current during render).
  const [opacity] = useState(() => new Animated.Value(0));

  const show = useCallback((message: string, tone?: ToastTone) => {
    idRef.current += 1;
    setToast({ id: idRef.current, message, tone: inferTone(message, tone) });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setToast(null), TOAST_DURATION_MS);
  }, []);

  // Fade in on appearance (system-minimal, no extra animation libs).
  useEffect(() => {
    if (toast) {
      opacity.setValue(0);
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    }
  }, [toast, opacity]);

  // Clear the pending dismissal timer when the provider unmounts.
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <ToastContext.Provider value={{ show }}>
      <TabBarHeightSetterContext.Provider value={setTabBarH}>{children}</TabBarHeightSetterContext.Provider>
      {toast ? (
        <Animated.View
          pointerEvents="none"
          className="absolute left-4 right-4 items-center z-50"
          style={{ bottom: (tabBarH > 0 ? tabBarH : insets.bottom) + 12, opacity }}
          testID="toast-message"
        >
          <Toast message={toast.message} tone={toast.tone} />
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used within a ToastProvider');
  return api;
}
