import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Redirect } from 'expo-router';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { z } from 'zod';
import { useAuth } from '@/auth/AuthProvider';
import {
  KeyboardAwareScrollView,
  useKeyboardAwareFocus,
} from '@/components/KeyboardAwareScrollView';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { InlineError } from '@/components/ui/InlineError';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { DEFAULT_USER_EMAIL, DEFAULT_USER_PASSWORD } from '@/db/seedUser';
import { useTheme } from '@/theme';
import { cn } from '@/lib/utils';

const schema = z.object({
  email: z.string().trim().min(1, 'Email required').email('Invalid email'),
  password: z.string().min(1, 'Password required'),
});

type FormValues = z.infer<typeof schema>;

function AuthInputField({
  label,
  icon,
  error,
  right,
  children,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
  right?: React.ReactNode;
  children: (onFocus: () => void) => React.ReactNode;
}) {
  const { colors } = useTheme();
  const revealFocusedInput = useKeyboardAwareFocus();

  return (
    <View className="gap-1.5">
      <Text
        className="text-xs font-sans-semibold uppercase tracking-wider text-muted-foreground"
      >
        {label}
      </Text>
      <View
        className={cn(
          'flex-row items-center rounded-xl border bg-input px-3 min-h-[48px]',
          error ? 'border-destructive' : 'border-border'
        )}
      >
        <Ionicons name={icon} size={18} color={colors.textTertiary} />
        {children(revealFocusedInput)}
        {right}
      </View>
      {error ? (
        <Text
          className="text-xs font-sans-medium text-destructive"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export default function LoginScreen() {
  const { status, login } = useAuth();
  const { colors } = useTheme();
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: DEFAULT_USER_EMAIL, password: DEFAULT_USER_PASSWORD },
  });

  if (status === 'signedIn') {
    return <Redirect href={"/(tabs)" as never} />;
  }

  if (status === 'loading') {
    return (
      <View
        className="flex-1 items-center justify-center bg-background"
      >
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const onSubmit = async (values: FormValues) => {
    setFormError(null);
    try {
      await login(values.email, values.password);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setFormError(message);
    }
  };

  return (
    <SafeAreaView
      className="flex-1 bg-background"
      edges={['top', 'bottom']}
    >
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <KeyboardAwareScrollView
          className="bg-background"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            paddingHorizontal: 24,
            paddingVertical: 32,
          }}
        >
          {/* Centered App Icon & Header */}
          <View className="items-center mb-8">
            <View className="w-16 h-16 rounded-2xl border border-primary/25 bg-primary/10 items-center justify-center mb-4">
              <Ionicons name="wallet-outline" size={30} color={colors.accent} />
            </View>
            <Text
              className="text-[28px] leading-[34px] font-sans-bold tracking-[-0.02em] text-foreground text-center"
            >
              Spending Tracker
            </Text>
            <Text
              className="text-sm leading-5 font-sans-medium text-muted-foreground text-center mt-1"
            >
              Sign in to manage your finances
            </Text>
          </View>

          {/* Form */}
          <View className="gap-4">
            <Card className="p-5 gap-4">
              <Controller
                control={control}
                name="email"
                render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
                  <AuthInputField label="Email" icon="mail-outline" error={error?.message}>
                    {(onFieldFocus) => (
                      <Input
                        className="flex-1 min-h-[44px] border-0 bg-transparent px-2.5 py-2 text-base text-foreground"
                       
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        textContentType="emailAddress"
                        autoComplete="email"
                        placeholder="you@example.com"
                        accessibilityLabel="Email address"
                        value={value}
                        onChangeText={onChange}
                        onFocus={onFieldFocus}
                        onBlur={onBlur}
                        editable={!isSubmitting}
                        testID="login-email"
                      />
                    )}
                  </AuthInputField>
                )}
              />

              <Controller
                control={control}
                name="password"
                render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
                  <AuthInputField
                    label="Password"
                    icon="lock-closed-outline"
                    error={error?.message}
                    right={
                      <TouchableOpacity
                        onPress={() => setShowPassword((prev) => !prev)}
                        accessibilityRole="button"
                        accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                        hitSlop={6}
                        testID="login-toggle-password"
                        className="min-w-[44px] min-h-[44px] items-center justify-center -mr-1.5"
                      >
                        <Ionicons
                          name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                          color={colors.textTertiary}
                        />
                      </TouchableOpacity>
                    }
                  >
                    {(onFieldFocus) => (
                      <Input
                        className="flex-1 min-h-[44px] border-0 bg-transparent px-2.5 py-2 text-base text-foreground"
                       
                        autoCapitalize="none"
                        autoCorrect={false}
                        secureTextEntry={!showPassword}
                        textContentType="password"
                        autoComplete="password"
                        placeholder="Password"
                        accessibilityLabel="Password"
                        value={value}
                        onChangeText={onChange}
                        onFocus={onFieldFocus}
                        onBlur={onBlur}
                        editable={!isSubmitting}
                        testID="login-password"
                      />
                    )}
                  </AuthInputField>
                )}
              />
            </Card>

            {formError ? (
              <InlineError message={formError} className="mx-0 mb-0" testID="login-error" />
            ) : null}

            <Button
              label="Sign in"
              variant="default"
              size="lg"
              busy={isSubmitting}
              onPress={handleSubmit(onSubmit)}
              testID="login-submit"
            />

            <View className="flex-row justify-center items-center mt-1">
              <Text
                className="text-sm leading-5 font-sans text-muted-foreground"
              >
                Don’t have an account?{' '}
              </Text>
              <Link href={"/register" as never} asChild>
                <Pressable
                  className="min-h-[44px] justify-center px-1.5"
                  accessibilityRole="link"
                  testID="login-register-link"
                >
                  <Text
                    className="text-sm leading-5 font-sans-semibold text-primary"
                  >
                    Sign up
                  </Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </KeyboardAwareScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
