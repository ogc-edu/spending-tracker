# Settings & appearance

> **Status:** Active · **Plans:** [010](../docs/plans/010-dashboard.md) (settings table), [013](../docs/plans/013-ai-providers-byok.md) (AI prefs), [016](../docs/plans/016-polish-hardening.md) (a11y/touch targets), [017](../docs/plans/017-ui-ux-refresh.md), [020](../docs/plans/020-scope-reset-credit-bills.md) (removed safety buffer; added theme mode), [021](../docs/plans/021-new-ui.md) (dual themes)

## What it does
- Settings is a hidden tab route (`href: null`), opened from the Home header gear, with a back button to Home.
- Groups, top to bottom:
  1. **Appearance**: System / Light / Dark segmented control plus a helper line.
  2. **Accounts**: list, add, edit (name, type, balance, billing days), delete — all through `AccountService`. See [accounts-wallets](./accounts-wallets.md).
  3. **Categories**: chips, "+ Add", and Edit for multi-select delete. See [categories](./categories.md).
  4. **Paycheck**: a row to `/paycheck`. See [paycheck-allocation](./paycheck-allocation.md).
  5. **AI**: Provider row (`/settings/ai`: pick the active provider, open each provider's config) and API key row (`/settings/ai/[provider]` for the active provider, Gemini when none). See [ai-assistant](./ai-assistant.md).
  6. **Signed in**: email local-part, "This phone only", and Log out. See [auth](./auth.md).
- Theme choice applies immediately and persists per user across restarts.

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/(tabs)/settings.tsx`, `src/app/settings/ai/_layout.tsx`, `src/app/settings/ai/index.tsx`, `src/app/settings/ai/[provider].tsx`, boot-time theme load in `src/app/_layout.tsx` (`useStoredThemeMode`) |
| Components | `src/components/ui/SettingsGroup.tsx` (`SettingsGroup`, `SettingsRow`), `src/components/ui/SegmentedControl.tsx`, `src/components/ConfirmSheet.tsx` |
| Theme | `src/theme/ThemeProvider.tsx`, `src/theme/colors.ts` (`themes.dark` / `themes.light`), `src/theme/spacing.ts`, `src/theme/typography.ts`, `src/theme/touch.ts`, barrel `src/theme/index.ts` |
| Service | `src/services/SettingsService.ts` (theme), `src/services/AiConfigService.ts` (AI prefs, same table) |
| Repository | `src/repositories/drizzle/settingsRepository.ts` (`SettingsRepository` in `src/repositories/types.ts`) |
| Tables | `settings` |

## Data model
`settings`: one row per user (PK `user_id`, FK users). The row is created lazily by the first upsert.
- `theme_mode` TEXT NOT NULL DEFAULT `'dark'` (`'system' | 'light' | 'dark'`). Added in `drizzle/0003_high_kree.sql`.
- `ai_active_provider` (`'gemini' | 'deepseek' | NULL`), `ai_model_gemini`, `ai_model_deepseek`. Non-secret.
- `payroll_last_run_at` (epoch ms) is legacy and superseded by `payroll_plans.last_run_at`.
- `updated_at` (epoch ms).
- **Never store secrets here.** API keys live in SecureStore.

## Rules & invariants
- `SettingsService.setThemeMode` Zod-validates the mode (`themeModeSchema`) and requires a signed-in user; `getThemeMode` returns `'dark'` for a rowless user.
- Repository writes are upserts (`onConflictDoUpdate` on `user_id`). `setAiPrefs` only touches patched fields and rejects an empty patch.
- `ThemeProvider` (wraps the whole app in `src/app/_layout.tsx`) holds `mode` in React state, default `'dark'`. `scheme` resolves `system` via `useColorScheme()` (anything not `'light'` → dark). It exposes `{ mode, scheme, colors, setMode }`.
- Persistence is **not** inside the provider. The Settings screen calls `theme.setMode()` and then `SettingsService.setThemeMode()`. The root layout's `useStoredThemeMode` loads the saved mode after sign-in and holds the loading screen until it is applied. Settings also re-reads it on focus.
- The root layout syncs `SystemUI` background and `StatusBar` style to the current scheme.
- Token rules (CLAUDE.md): components read colors via `useTheme().colors` and use `@/theme` tokens (`spacing`, `radius`, `shadows`, `typography`, `MIN_TOUCH_TARGET` = 44). No literal hex in components. Money uses Geist with `tabularNumsVariant` / `moneyFontVariant`.
- Both themes must pass WCAG AA (≥ 4.5:1) for the asserted text/background pairs. The legacy static `colors` export (Porcelain/Obsidian aliases) still exists for older code and tests.

## Tests
- `src/services/__tests__/settingsService.test.ts` — not-signed-in, invalid mode rejected, default dark → light/system, per-user scoping.
- `src/repositories/drizzle/__tests__/settingsRepository.test.ts` — AI prefs defaults, upsert, partial patch, explicit null clears, coexists with the payroll stamp, empty patch rejected.
- `src/app/__tests__/settingsScreen.test.tsx` — AI key status lines; safety buffer and old payroll section gone; accounts, categories, AI and logout render; account edit saves every field via `AccountService` and alerts validation errors.
- `src/theme/__tests__/tokens.test.ts` — dark/light tokens, contrast for both themes and `onCard`, 44 pt touch target, spacing/typography scale, and `moneyFontVariant === ['tabular-nums']` (which pins Jest to the ios preset).

## Changing it
- New preference: add a column in `src/db/schema.ts` → `npm run db:generate` → commit `drizzle/*.sql` and `drizzle/migrations.js`. Then add repository get/set (upsert), a service method with validation, and UI in a `SettingsGroup`.
- New color token: add it to **both** `darkTheme` and `lightTheme` (the `ThemeTokens` type is derived from dark). Add contrast assertions if it is text-on-background.
- If a pref must apply before first paint, follow the `useStoredThemeMode` pattern in `src/app/_layout.tsx`.
- `settings.tsx` is large (~630 lines) and still uses some literal padding numbers; prefer tokens in new code.
- `ThemeProvider` accepts `initialMode` / `onModeChange`, but the app passes neither.
