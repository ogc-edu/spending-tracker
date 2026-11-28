# Home dashboard

> **Status:** Active · **Plans:** [010](../docs/plans/010-dashboard.md), [017](../docs/plans/017-ui-ux-refresh.md), [018](../docs/plans/018-ui-ux-flows.md), [019](../docs/plans/019-ask-about-money.md), [020](../docs/plans/020-scope-reset-credit-bills.md), [021](../docs/plans/021-new-ui.md), [022](../docs/plans/022-paycheck-allocation.md)

## What it does
- **Title block:** a date caption ("Saturday, 28 November") and the month name as the title. Two icon buttons on the right: **Ask AI** (opens `AskAiSheet`) and **Settings** (pushes `/settings`).
- **Hero bento** (two `MetricBentoCard` tiles, icon badge + large tabular `Money` + count pill): "Spent this month" (`spentSen`, expense count) and "Due by {last day} {Mon}" (`upcomingSen`, "N to pay"). The due tile is amber-tinted when `upcomingSen > 0` and tapping it opens the Due tab (`home-due-bento`).
- **WalletStack:** one card per account, headed "Accounts", with the **available** total (`availableSen`).
  - Liquid accounts (bank, cash, e-wallet) show their balance and the last 3 expenses.
  - Credit-card and pay-later accounts show "Owed", the oldest closed unpaid bill with its due date, and the open bill. If the billing cycle is missing, they show "Set billing cycle".
- **Quick actions:** "Payslip received" (secondary button, pushes `/paycheck?receive=1`, see [paycheck-allocation](./paycheck-allocation.md)), "Manage wallets" (outline button, pushes `/settings`, where accounts are managed) and a compact + icon button for Add expense (`home-add-expense`).
- **Due list:** the first 5 `upcomingItems` (unpaid commitment slots and credit bills due before next month, overdue included). "See all" goes to the Due tab. Tapping a commitment row opens `/commitments/{id}`. Tapping a credit-bill row opens the Due tab.
- **Empty state:** with no accounts, "No accounts yet" (two-line copy) and an "Add your first account" CTA to Settings replace the strip, wallets and due list.
- Data reloads on focus (`useFocusEffect`) and on pull-to-refresh. `now` is recomputed on every load, so month rollover needs no restart.
- **Navigation shell:** `(tabs)/_layout.tsx` redirects signed-out users to `/login` and renders the custom `TabBar`. The tabs are Home, Expenses, Due (`commitments`), Analytics, plus a center "Add expense" action that pushes `/expenses/new`. Settings is a hidden route (`href: null`), reached from the Home gear.

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/(tabs)/index.tsx`, `src/app/(tabs)/_layout.tsx` |
| Components | `src/components/ui/ScreenTitleBlock.tsx`, `src/components/ui/MetricBentoCard.tsx`, `src/components/ui/CommitmentPassCard.tsx`, `src/components/ui/WalletStack.tsx`, `src/components/ui/WalletCard.tsx`, `src/components/ui/DueRow.tsx`, `src/components/ui/IconButton.tsx`, `src/components/ui/TabBar.tsx`, `src/components/ui/EmptyState.tsx`, `src/components/dashboard/AskAiSheet.tsx` |
| Service | `src/services/CashFlowService.ts` (snapshot); also `ExpenseService` (`listForMonth` for the month's expense count, `listFiltered({accountId, limit: 3})` for each liquid wallet's recent expenses), `AccountService`, `CategoryService`, `CreditBillService` (per-card bills), `AiConfigService` + `toAskSnapshot` (Ask AI) |
| Engine | `src/engine/totals.ts` (`monthlyTotals`, `expenseTotalsByCategory`), `src/engine/commitments.ts` (`upcomingCommitments`), `src/engine/analytics.ts` (`topCategories`), `src/engine/creditBills.ts` (via `CreditBillService`) |
| Repository | `src/repositories/drizzle/accountRepository.ts` (`sumBalances`, `list`), `expenseRepository.ts` (`listForMonth`, `query`), `commitmentRepository.ts` (`list`, `paidPayments`), `creditBillRepository.ts` |
| Tables | `accounts`, `expenses`, `commitments`, `commitment_payments`, `categories` (+ credit-bill tables via `CreditBillService`) |

## Data model
`CashFlowService.snapshot(now)` returns a `CashFlowSnapshot`. All money is integer sen.
- `month {month, year}`: the device-local month of `now`.
- `availableSen`: `SUM(balance_sen)` over the user's accounts, with `credit_card` and `paylater` balances negated (they store the amount *owed*).
- `spentSen`: the sum of expenses dated in the month. Paid commitment payments count because they create expense rows — except statement commitments (`SPL-…`/`MaybankCC-…`), whose purchases are already counted, so paying them adds nothing.
- `upcomingSen` / `upcomingItems`: unpaid commitment slots due before `nextMonthStartDate`, overdue included, plus unpaid credit bills due on or before month end. Sorted by due date ascending. Credit-bill items have `kind: 'credit_bill'` and a synthetic negative `commitmentId`.
- `nextMonthSen` / `nextMonthItems`: the same for the next calendar month. Only the Ask AI payload uses these.
- `categorySummary`: category totals for the month, sorted descending. Only Ask AI uses it now; Home no longer renders it.
- `accountCount`: 0 drives the empty state.

## Rules & invariants
- The screen does no financial math and never calls a repository method: it only wires `repositories()` into service constructors. Every number comes from the snapshot and is formatted with `formatSen`. The only exception is the expense count, which is `ExpenseService.listForMonth(...).length`.
- **No budgets, safety buffer, safe-to-spend or daily allowance** (plan 020). Tests assert that these terms are absent from the snapshot and the UI.
- "Due by end of month" = unpaid slots before next month start, **overdue included**. Marking a slot paid moves its amount from due to spent exactly once.
- Credit-bill rows in `upcomingItems` use `commitmentId = -(accountId*1e6 + year*100 + month)`. Never treat a negative id as a real commitment.
- `CashFlowService` and `ExpenseService` throw when signed out; the load shows the error instead of reading any user's data.
- No caching: each focus re-queries SQLite, which is the source of truth.

## Tests
- `src/engine/__tests__/cashflow.integration.test.ts`: `CashFlowService.snapshot` against migrated in-memory SQLite. Covers hand-computed spent/due/available, overdue included and next month excluded, the paid partition, next-month items, an empty DB, per-user scoping, signed-out rejection, credit bills, and the absence of plan-020 terms.
- `src/engine/__tests__/totals.test.ts`: month totals and per-category totals (leap day, month edges).
- `src/components/dashboard/__tests__/dashboardAi.test.tsx`: the Home layout (ScreenTitleBlock, MetricBentoCard hero tiles, WalletStack; the old bento, category summary and FAB are gone) and the Ask AI flow.
- `src/components/ui/__tests__/primitives.test.tsx`: UI primitives such as MetricBentoCard, CommitmentPassCard and WalletStack.

## Changing it
- To add a new figure, put it on `CashFlowSnapshot`, compute it in the service with engine functions, and pin it in `cashflow.integration.test.ts`. Do not compute it in the screen.
- If the snapshot shape changes, update `src/services/toAskSnapshot.ts` and the `ask` schema in `src/ai/schema.ts` if the AI should see the new field (see [ai-assistant](./ai-assistant.md)).
- Gotcha: the wallet-card labels (account kind, ordinal statement/due days) are built inline in the screen with local `MONTH_NAMES` arrays.
- Related: [accounts-wallets](./accounts-wallets.md), [commitments](./commitments.md), [credit-bills](./credit-bills.md), [expenses](./expenses.md), [paycheck-allocation](./paycheck-allocation.md), [ai-assistant](./ai-assistant.md), [settings-appearance](./settings-appearance.md).
