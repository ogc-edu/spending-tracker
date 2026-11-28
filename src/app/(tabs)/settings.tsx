import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { Account, Category } from '@/db/schema';
import { AccountService } from '@/services/AccountService';
import { CategoryService } from '@/services/CategoryService';
import { SettingsService, type ThemeMode } from '@/services/SettingsService';
import { AiConfigService, type ConfigurableAIProvider } from '@/services/AiConfigService';
import type { AccountInput } from '@/repositories/types';
import type { AIProviderName } from '@/ai/types';
import { AccountForm } from '@/components/AccountForm';
import { CategoryAddSheet } from '@/components/CategoryAddSheet';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { CategoryChip } from '@/components/ui/CategoryChip';
import { useToast } from '@/components/ToastProvider';
import { accountShades, geistWeights, useTheme } from '@/theme';

import { AccountSwatch, type AccountCardType } from '@/components/ui/AccountSwatch';
import { Button } from '@/components/ui/Button';
import { Glyph } from '@/components/ui/Glyph';
import { Money } from '@/components/ui/Money';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SettingsGroup, SettingsRow } from '@/components/ui/SettingsGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/text';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const THEME_HELPERS: Record<ThemeMode, string> = {
  system: 'Follows your phone’s dark-mode setting.',
  light: 'Always light, whatever your phone is set to.',
  dark: 'Always dark, whatever your phone is set to.',
};

export default function SettingsScreen() {
  const router = useRouter();
  const { user, logout, authService } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { colors } = theme;

  const services = useMemo(() => {
    const repos = repositories();
    return {
      accounts: new AccountService(repos.accounts, authService),
      categories: new CategoryService(repos.categories),
      settings: new SettingsService(repos.settings, authService),
      ai: new AiConfigService(repos.settings, authService),
    };
  }, [authService]);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Categories management
  const [isEditingCats, setIsEditingCats] = useState(false);
  const [selectedCats, setSelectedCats] = useState<Set<number>>(new Set());
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [confirmDeleteCats, setConfirmDeleteCats] = useState(false);

  // AI configuration
  const [aiSuffixes, setAiSuffixes] = useState<
    Partial<Record<ConfigurableAIProvider, string | null>>
  >({});
  const [activeAiProvider, setActiveAiProvider] = useState<AIProviderName | null>(null);

  const loadTheme = useCallback(async () => {
    try {
      const mode = await services.settings.getThemeMode();
      if (mode && mode !== theme.mode) {
        theme.setMode(mode);
      }
    } catch {
      // Non-fatal
    }
  }, [services.settings, theme]);

  const loadAccounts = useCallback(async () => {
    try {
      setAccounts(await services.accounts.list());
    } catch {
      // Non-fatal
    }
  }, [services.accounts]);

  const loadCategories = useCallback(async () => {
    try {
      setCategories(await services.categories.list());
    } catch {
      // Non-fatal
    }
  }, [services.categories]);

  const loadAi = useCallback(async () => {
    try {
      const [geminiKey, deepseekKey, active] = await Promise.all([
        services.ai.getKey('gemini'),
        services.ai.getKey('deepseek'),
        services.ai.getActiveProvider(),
      ]);
      setAiSuffixes({ gemini: geminiKey, deepseek: deepseekKey });
      setActiveAiProvider(active);
    } catch {
      // Non-fatal
    }
  }, [services.ai]);

  useFocusEffect(
    useCallback(() => {
      void loadTheme();
      void loadAccounts();
      void loadCategories();
      void loadAi();
    }, [loadTheme, loadAccounts, loadCategories, loadAi]),
  );

  const handleThemeChange = async (nextValue: string) => {
    const nextMode = nextValue as ThemeMode;
    theme.setMode(nextMode);
    try {
      await services.settings.setThemeMode(nextMode);
    } catch (err: unknown) {
      console.error('Failed to save theme mode:', err);
    }
  };

  const handleSaveAccount = async (input: AccountInput) => {
    setSubmitting(true);
    try {
      // Through AccountService (validation + current-user scoping); never the repository directly.
      if (editingAccount) {
        await services.accounts.update(editingAccount.id, input);
        toast.show('Account updated');
      } else {
        await services.accounts.create(input);
        toast.show('Account created');
      }
      setEditingAccount(null);
      setShowAddForm(false);
      await loadAccounts();
    } catch (err: unknown) {
      Alert.alert('Error', errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEditingAccount = async () => {
    if (!editingAccount) return;
    setSubmitting(true);
    try {
      await services.accounts.delete(editingAccount.id);
      toast.show('Account deleted');
      setEditingAccount(null);
      await loadAccounts();
    } catch (err: unknown) {
      Alert.alert('Cannot delete', errMsg(err));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleCategorySelection = (catId: number) => {
    setSelectedCats((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  const handleDeleteSelectedCategories = async () => {
    try {
      for (const catId of selectedCats) {
        await services.categories.delete(catId);
      }
      setSelectedCats(new Set());
      setIsEditingCats(false);
      setConfirmDeleteCats(false);
      await loadCategories();
      toast.show('Categories updated');
    } catch (err: unknown) {
      Alert.alert('Error', errMsg(err));
    }
  };

  const handleAddCategory = async (name: string, icon: string) => {
    await services.categories.create(name, icon);
    await loadCategories();
    toast.show('Category added');
  };

  const userName = user?.email ? user.email.split('@')[0] ?? 'User' : 'User';
  const activeProviderLabel = activeAiProvider
    ? activeAiProvider === 'gemini'
      ? 'Gemini'
      : 'DeepSeek'
    : 'None';
  const hasActiveKey = activeAiProvider
    ? Boolean(aiSuffixes[activeAiProvider as ConfigurableAIProvider])
    : false;

  const shades = accountShades(accounts);
  const accountSheetVisible = showAddForm || Boolean(editingAccount);

  return (
    <View
      className="flex-1 bg-background"
      style={{ backgroundColor: colors.bg }}
      testID="settings-screen"
    >
      {/* Top Bar */}
      <View
        className="flex-row items-center justify-between px-4 pb-3 border-b border-border"
        style={{
          paddingTop: Math.max(insets.top, 16) + 4,
          borderBottomColor: colors.separator,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
          className="flex-row items-center gap-1 min-h-[44px] min-w-[64px]"
          testID="settings-back-button"
        >
          <Glyph name="back" size={18} color={colors.link} strokeWidth={2.2} />
          <Text
            className="text-[15px] leading-5 font-sans-medium"
            style={{ color: colors.link, fontFamily: geistWeights.medium }}
          >
            Home
          </Text>
        </Pressable>

        <Text
          numberOfLines={1}
          className="text-[15px] leading-5 font-sans-semibold text-foreground text-center"
          style={{ color: colors.text, fontFamily: geistWeights.semiBold }}
        >
          Settings
        </Text>

        <View className="min-w-[64px]" />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          gap: 20,
          paddingBottom: Math.max(insets.bottom, 24) + 24,
        }}
      >
        {/* APPEARANCE SECTION */}
        <SettingsGroup title="Appearance">
          <View className="p-3.5 gap-2.5">
            <SegmentedControl
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
              value={theme.mode}
              onChange={handleThemeChange}
              testID="settings-theme-segmented"
            />
            <Text
              className="text-xs leading-4 font-sans text-muted-foreground"
              style={{ color: colors.textTertiary }}
            >
              {THEME_HELPERS[theme.mode]}
            </Text>
          </View>
        </SettingsGroup>

        {/* ACCOUNTS SECTION */}
        <View testID="accounts-stack">
          <SettingsGroup
            title="Accounts"
            footnote="Credit card and pay-later balances are amounts owed. Set the statement and due day on each."
            testID="settings-accounts-list"
          >
            {accounts.map((acc) => {
              const isCredit = acc.type === 'credit_card' || acc.type === 'paylater';

              let kindLine = 'Account';
              if (acc.type === 'bank') kindLine = 'Bank';
              else if (acc.type === 'cash') kindLine = 'Wallet';
              else if (acc.type === 'ewallet') kindLine = 'E-wallet';
              else if (acc.type === 'credit_card' || acc.type === 'paylater') {
                const sDay = acc.statementDay ?? 20;
                const dDay = acc.dueDay === 31 ? 'month-end' : (acc.dueDay ?? 'month-end');
                kindLine = `Statement ${sDay} · due ${dDay}`;
              }

              return (
                <SettingsRow
                  key={acc.id}
                  minHeight={56}
                  left={
                    <AccountSwatch
                      accountType={acc.type as AccountCardType}
                      shade={shades.get(acc.id)}
                      variant="settings"
                    />
                  }
                  label={acc.name}
                  sublabel={kindLine}
                  value={
                    <View className="items-end gap-0.5">
                      <Money
                        amountInSen={acc.balanceSen}
                        size="body"
                        testID={`account-balance-${acc.id}`}
                      />
                      <Text
                        numberOfLines={1}
                        className="text-[11px] leading-[14px] font-sans text-muted-foreground"
                        style={{ color: colors.textSecondary }}
                      >
                        {isCredit ? 'Owed' : 'Balance'}
                      </Text>
                    </View>
                  }
                  chevron
                  onPress={() => {
                    setEditingAccount(acc);
                    setShowAddForm(false);
                  }}
                  testID={`account-row-${acc.id}`}
                />
              );
            })}

            <SettingsRow
              label="+ Add account"
              minHeight={48}
              isLast
              onPress={() => {
                setShowAddForm(true);
                setEditingAccount(null);
              }}
              testID="settings-add-account"
            />
          </SettingsGroup>
        </View>

        {/* CATEGORIES SECTION */}
        <SettingsGroup
          title="Categories"
          headerRight={
            <Button
              variant="link"
              size="sm"
              label={isEditingCats ? 'Done' : 'Edit'}
              onPress={() => {
                setIsEditingCats(!isEditingCats);
                if (isEditingCats) setSelectedCats(new Set());
              }}
              testID="settings-categories-edit-toggle"
            />
          }
          footnote={
            isEditingCats
              ? 'Tap categories to select them for deletion.'
              : undefined
          }
        >
          <View className="p-3.5 gap-3">
            <View className="flex-row flex-wrap gap-2">
              {categories.map((cat) => {
                const isSelected = selectedCats.has(cat.id);
                return (
                  <CategoryChip
                    key={cat.id}
                    label={cat.name}
                    categoryId={cat.id}
                    icon={cat.icon}
                    selected={isSelected}
                    onPress={() => {
                      if (isEditingCats) {
                        toggleCategorySelection(cat.id);
                      }
                    }}
                    testID={`settings-category-${cat.id}`}
                  />
                );
              })}

              <CategoryChip
                label="+ Add"
                dashed
                icon="add-circle-outline"
                onPress={() => setAddCatOpen(true)}
                testID="settings-categories-add"
              />
            </View>

            {isEditingCats && selectedCats.size > 0 ? (
              <Button
                label={`Delete selected (${selectedCats.size})`}
                variant="destructive"
                size="sm"
                icon="trash-outline"
                onPress={() => setConfirmDeleteCats(true)}
                className="self-start"
                testID="settings-categories-delete-btn"
              />
            ) : null}
          </View>
        </SettingsGroup>

        {/* PAYCHECK SECTION (plan 022) */}
        <SettingsGroup title="Paycheck">
          <SettingsRow
            label="Paycheck allocation"
            sublabel="Split each payslip across your wallets"
            chevron
            isLast
            onPress={() => router.push('/paycheck' as never)}
            testID="settings-paycheck-row"
          />
        </SettingsGroup>

        {/* AI SECTION */}
        <View testID="ai-config-section">
          <SettingsGroup title="AI">
            <SettingsRow
              label="Provider"
              value={activeProviderLabel}
              chevron
              onPress={() => router.push('/settings/ai' as never)}
              testID="settings-ai-provider-row"
            />
            <SettingsRow
              label="API key"
              value={hasActiveKey ? 'Saved' : 'Not set'}
              chevron
              isLast
              onPress={() => {
                const provider = activeAiProvider ?? 'gemini';
                router.push(`/settings/ai/${provider}` as never);
              }}
              testID="settings-ai-key-row"
            />
          </SettingsGroup>

          {/* Per-provider key status */}
          <View className="mx-1 mt-2 gap-0.5">
            <Text
              className="text-xs leading-4 font-sans-medium"
              style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
              testID="settings-ai-status-gemini"
            >
              {aiSuffixes.gemini ? 'Gemini · key configured' : 'Gemini · key not configured'}
            </Text>
            <Text
              className="text-xs leading-4 font-sans-medium"
              style={{ color: colors.textSecondary, fontFamily: geistWeights.medium }}
              testID="settings-ai-status-deepseek"
            >
              {aiSuffixes.deepseek ? 'DeepSeek · key configured' : 'DeepSeek · key not configured'}
            </Text>
          </View>
        </View>

        {/* SIGNED IN SECTION */}
        <SettingsGroup title="Signed in">
          <SettingsRow
            label={userName}
            value="This phone only"
            testID="settings-user-row"
          />
          <SettingsRow
            label="Log out"
            destructive
            isLast
            onPress={() => void logout()}
            testID="settings-logout"
          />
        </SettingsGroup>
      </ScrollView>

      {/* Account Add / Edit Sheet */}
      <Sheet
        visible={accountSheetVisible}
        onClose={() => {
          if (submitting) return;
          setShowAddForm(false);
          setEditingAccount(null);
        }}
        title={editingAccount ? 'Edit account' : 'Add account'}
        showClose
        cardTestID="account-form-sheet"
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 540 }}
        >
          <AccountForm
            key={editingAccount?.id ?? 'new'}
            initialAccount={editingAccount}
            hideHeading
            onSubmit={handleSaveAccount}
            submitting={submitting}
            onCancel={() => {
              setShowAddForm(false);
              setEditingAccount(null);
            }}
            onDelete={editingAccount ? handleDeleteEditingAccount : undefined}
          />
        </ScrollView>
      </Sheet>

      {/* Category Add Sheet */}
      <CategoryAddSheet
        visible={addCatOpen}
        onCancel={() => setAddCatOpen(false)}
        onSave={handleAddCategory}
      />

      {/* Delete Categories Confirm Sheet */}
      <ConfirmSheet
        visible={confirmDeleteCats}
        title={`Delete ${selectedCats.size} categories?`}
        message="Past expenses will keep their category ID, but the category will no longer appear in pickers."
        confirmLabel="Delete"
        onConfirm={handleDeleteSelectedCategories}
        onCancel={() => setConfirmDeleteCats(false)}
      />
    </View>
  );
}
