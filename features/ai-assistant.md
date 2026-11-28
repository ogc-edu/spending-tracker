# AI assistant

> **Status:** Active (Ask about your money). The spending-analysis and debt contexts exist in the AI layer but have no UI entry point. · **Plans:** [012](../docs/plans/012-ai-service-abstraction.md), [013](../docs/plans/013-ai-providers-byok.md), [014](../docs/plans/014-gemini-spending-analysis.md), [015](../docs/plans/015-cashflow-explanation.md), [019](../docs/plans/019-ask-about-money.md), [020](../docs/plans/020-scope-reset-credit-bills.md)

## What it does
- **Ask about your money** (Home → AI icon): `AskAiSheet` offers 4 suggestion chips plus a free-text input of at most 500 chars. The answer (a summary plus up to 5 points) renders in `AIAnalysisCard` with pending, typed-error + Retry, and result states. A double-submit while pending is dropped.
- **BYOK provider config** (Settings → AI → "API key"): `/settings/ai/[provider]` is the screen for Gemini or DeepSeek. It lets the user:
  - paste and save a key (masked suffix shown)
  - remove the key
  - discover models (`listModels`) or enter one manually
  - Test Connection, with live steps and a Stop button
- **Contexts** (`AIContext`): `ask` (used by Home), `spending` (plan 014 "Analyze my spending"), and `debt`. Neither `spending` nor `debt` is called from any screen today. Plan 015's cashflow/allowance explanation was removed with the `allowance` context in plan 020.
- AI output is presentation-only and never written to SQLite or merged into financial state.

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/(tabs)/index.tsx` (ask flow: `runAsk`), `src/app/settings/ai/_layout.tsx`, `src/app/settings/ai/[provider].tsx`, `src/app/(tabs)/settings.tsx` (AI group) |
| Components | `src/components/dashboard/AskAiSheet.tsx`, `src/components/AIAnalysisCard.tsx`, `src/components/ai/ProviderConfigScreen.tsx`, `ModelPicker.tsx`, `TestResultBadge.tsx`, `ProviderRow.tsx` (`maskKeySuffix`), `ActiveProviderSelector.tsx`, `providerMeta.ts` |
| AI layer | `src/ai/AIService.ts` (facade, `SYSTEM_PROMPTS`), `src/ai/types.ts`, `src/ai/schema.ts`, `src/ai/errors.ts`, `src/ai/providers/gemini.ts`, `deepseek.ts`, `fake.ts`, `http.ts` |
| Service | `src/services/AiConfigService.ts` (+ `aiServiceOptions`), `src/services/toAskSnapshot.ts`, `src/services/toSpendingSnapshot.ts`, `src/services/CashFlowService.ts` (ask input), `src/services/AnalyticsService.ts` (`analyzePeriod`, spending input) |
| Repository | `src/repositories/drizzle/settingsRepository.ts` (`aiPrefs`, `setAiPrefs`) |
| Tables | `settings` (`ai_active_provider`, `ai_model_gemini`, `ai_model_deepseek`); keys live in SecureStore, not SQLite |

## Data model
- **Keys:** SecureStore item `key_{provider}_{userId}`. The separators are underscores because expo-secure-store rejects `:`. Docs elsewhere write `key:{provider}:{userId}`.
- **Prefs:** a `settings` row per user. `ai_active_provider` holds `'gemini' | 'deepseek' | NULL`; `NULL` means "No AI provider configured", with no fallback. The selected model per provider is also stored here.
- **`AskSnapshot`** (from `toAskSnapshot(CashFlowSnapshot, categories)`): `month` (YYYY-MM), `monthLabel`, `availableSen`, `spentSen`, `upcomingThisMonthSen` + `upcomingThisMonth[]`, `nextMonthSen` + `nextMonth[]` (`{name, dueDate, amountSen}`), and `topCategories[] {name, amountSen}`. A dangling category id maps to "Uncategorized".
- **`SpendingSnapshot`** (AI side, from `toSpendingSnapshot`): month totals, MoM, `avgDailySen`, `projectionSen`, and top and largest categories, all as category-name + amount.
- **`AIResult`:** `{summary ≤ 2000 chars, points ≤ 5}`. Longer `points` arrays are truncated, and a string is wrapped into an array before Zod validation.

## Rules & invariants
- **Privacy (A6):** payloads carry aggregates plus category and commitment **names** only. A raw `expenses.description` must never cross the boundary. Note that `analyze()` validates the snapshot with non-strict `z.object` but then sends `JSON.stringify(snapshot)` (the original object, not the parsed one). Extra fields are **not** stripped, so the mappers are the real guard.
- **Prompt-injection safety:** `SYSTEM_PROMPTS[context]` is fixed and never interpolated. `question` is trimmed, capped at `MAX_QUESTION_CHARS` = 500 (it throws above that), and sent as a distinct field.
  - Gemini sends it as a separate `parts` entry after the snapshot, with `systemInstruction` holding the prompt.
  - DeepSeek appends it to the user message after the snapshot JSON, with the prompt as the system message.
  - The `ask` prompt tells the model to treat the question as data.
- **Money in prompts** is integer sen. The model may only convert sen to RM and must not recalculate.
- **Errors:** every failure becomes `AIUnavailableError(reason)` with one of `offline | timeout | http | invalidKey | modelUnavailable | invalidResponse | unknown`. HTTP 401/403 map to `invalidKey` and 404 to `modelUnavailable`. The UI shows fixed `AI_ERROR_LABELS`, never the provider's text, except for `unknown`.
- **Dispatch:** `analyze` resolves the persisted active provider through `aiServiceOptions(AiConfigService)`. It throws when none is set (`unknown` "No AI provider configured"), when the key is missing (`invalidKey`), or when the model is missing (`modelUnavailable`). Screens call `createAIService('fake', {}, options)`; the `'fake'` argument is only the in-memory fallback, which the resolver overrides.
- Removing the active provider's key clears `ai_active_provider`, so the app never switches provider silently.
- Base URLs are hardcoded: `generativelanguage.googleapis.com/v1beta` and `api.deepseek.com`. Timeouts are 20 s for test/list and 60 s for generate. Responses go through tolerant JSON extraction (code-fence stripping, first `{…}` block), and Gemini drops `thought` parts.
- Keys never go to SQLite, Zustand, logs or error messages.

## Tests
- `src/ai/__tests__/service.test.ts`: prompt registry, factory, analyze happy path, question field (distinct and capped), tolerant parsing, fake failure modes, config resolvers.
- `src/ai/__tests__/schema.test.ts`, `src/ai/__tests__/errors.test.ts`: result and snapshot schemas; error mapping.
- `src/ai/providers/__tests__/gemini.test.ts`, `deepseek.test.ts`, `http.test.ts`: model discovery filtering, testConnection, analyze request shape, fence/JSON extraction, timeouts.
- `src/services/__tests__/aiConfigService.test.ts`: per-user SecureStore keys, active provider and model prefs, signed-out behavior, `aiServiceOptions`.
- `src/services/__tests__/toAskSnapshot.test.ts`, `toSpendingSnapshot.test.ts`: mappings, with no descriptions.
- `src/components/dashboard/__tests__/dashboardAi.test.tsx`: ask flow, suggestions, next-month total, no plan-020 terms, double-submit guard.
- `src/components/__tests__/aiAnalysisCard.test.tsx`, `src/components/ai/__tests__/aiConfigUI.test.tsx`, `providerMeta.test.ts`: UI states and the config screen.

## Changing it
- **New context:** add it to `AIContext`, `AIContextSnapshotMap`, `SYSTEM_PROMPTS`, `AIContextSnapshotSchema`, and a pure `to*Snapshot` mapper in `src/services/`. Add a test that no description leaks.
- **New provider:** implement `AIProvider` in `src/ai/providers/` using `requestJson` from `http.ts`, then register it in `KNOWN_PROVIDERS`/`createAIService`, `AI_PROVIDERS`, `providerMeta.ts`, and a `settings.ai_model_*` column (migration via `npm run db:generate`).
- **Known gap:** nothing in the current UI calls `AiConfigService.setActiveProvider`. `ActiveProviderSelector` has only been rendered in tests since the new UI (commit `e0d2e8a`). Settings' "Provider" row pushes `/settings/ai`, which has no index route (only `[provider].tsx`). A fresh install can save a key but cannot activate a provider, so Ask AI fails with "No AI provider configured".
- Related: [home-dashboard](./home-dashboard.md), [analytics](./analytics.md), [settings-appearance](./settings-appearance.md), [auth](./auth.md).
