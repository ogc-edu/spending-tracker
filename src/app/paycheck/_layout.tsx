/**
 * Paycheck stack (plan 022) — /paycheck (plans + "Payslip received") and
 * /paycheck/[id] (edit a plan; id "new" creates one). Pushed over the tabs
 * with their own headers, reachable only while signed in.
 */
import { Stack } from 'expo-router';
import { geistWeights, useTheme } from '@/theme';

export default function PaycheckLayout() {
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTintColor: colors.text,
        headerTitleStyle: {
          color: colors.text,
          fontFamily: geistWeights.semiBold,
          fontSize: 17,
        },
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Paycheck allocation' }} />
      <Stack.Screen name="[id]" options={{ title: 'Edit plan' }} />
    </Stack>
  );
}
