/**
 * AI config stack (plan 013) — per-provider BYOK screens pushed over the
 * tabs with their own headers + back buttons. Routes: /settings/ai (active
 * provider picker + provider list) and /settings/ai/[provider] (gemini |
 * deepseek key + model), reachable only while signed in (the (tabs) gate
 * covers the Settings tab that links here).
 */
import { Stack } from 'expo-router';
import { geistWeights, useTheme } from '@/theme';

export default function AiSettingsLayout() {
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
      <Stack.Screen name="index" options={{ title: 'AI' }} />
      <Stack.Screen name="[provider]" options={{ title: 'AI Provider' }} />
    </Stack>
  );
}
