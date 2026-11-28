# Features

One file per user-facing feature. **Before changing a feature, read its file here**; it says what the
feature does, where every piece of it lives, and which rules a change must keep. After the change,
update that file in the same commit.

These docs describe the code **as it is now**. `docs/plans/NNN-*.md` are the history of how it got
there (some plans describe things later removed). If a feature doc and the code disagree, the code
wins; fix the doc.

## Index

| Feature | What it covers |
|---|---|
| [Auth](auth.md) | Local sign-in gate, PBKDF2 hashing, session in SecureStore |
| [Accounts & wallets](accounts-wallets.md) | Cash/bank/e-wallet/credit/pay-later accounts, balances, wallet stack |
| [Categories](categories.md) | Global expense categories, seeding, add/delete |
| [Expenses](expenses.md) | Expense entry/edit, payment methods, credit charges and installments, history and filters |
| [Commitments](commitments.md) | Recurring/instalment/one-time bills, derived schedule, mark paid, Due tab |
| [Credit bills](credit-bills.md) | Credit card / SPayLater statement cycles, bill payments |
| [Home dashboard](home-dashboard.md) | Home tab: spent this month, due by month end, wallets, navigation shell |
| [Analytics](analytics.md) | Spending by day/week/month and by category |
| [AI assistant](ai-assistant.md) | BYOK Gemini/DeepSeek, spending analysis, cash-flow explanation, "Ask about your money" |
| [Settings & appearance](settings-appearance.md) | Settings screen, theme mode, preferences |
| [Paycheck allocation](paycheck-allocation.md) | Paycheck plans, "Payslip received", savings goal |

**Removed** in [plan 020](../docs/plans/020-scope-reset-credit-bills.md) and not to be revived by
accident: monthly category budgets, safety buffer, safe-to-spend, daily allowance.

## Cross-cutting rules (full detail in [CLAUDE.md](../CLAUDE.md) and [ARCHITECTURE](../docs/ARCHITECTURE.md))
- Layers: Screen → Service → Repository → Drizzle/SQLite; pure engine in `src/engine/`. Screens hold no
  SQL and no money math.
- Money is integer **sen**; dates are local `YYYY-MM-DD` strings; every financial table is
  `user_id`-scoped.
- Schema changes: edit `src/db/schema.ts` → `npm run db:generate` → commit `drizzle/*.sql` +
  `drizzle/migrations.js`.
- Theme tokens via `useTheme()`; no literal colours or magic padding.

## Adding a feature doc
Copy this template to `features/<kebab-name>.md` and add a row to the index above.

```markdown
# <Feature name>

> **Status:** Active | Hidden | Removed · **Plans:** links to docs/plans/NNN-*.md

## What it does
## Where it lives
| Layer | Files |
|---|---|
| Screens | |
| Components | |
| Service | |
| Engine | |
| Repository | |
| Tables | |
## Data model
## Rules & invariants
## Tests
## Changing it
```
