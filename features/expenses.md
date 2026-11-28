# Expenses

> **Status:** Active · **Plans:** [005](../docs/plans/005-expense-crud.md), [006](../docs/plans/006-expense-history-filters.md), [018](../docs/plans/018-ui-ux-flows.md), [020](../docs/plans/020-scope-reset-credit-bills.md), [021](../docs/plans/021-new-ui.md). Payment methods + `linked_commitment_id` came from commit `77d9e50` and have no plan doc.

## What it does
- Record, view, edit and delete manual expenses: amount, category, account, date, optional description (≤200 chars).
- **Fast entry:** the centre action button of the tab bar opens `/expenses/new`, with the last-used category and account already selected.
- Every write changes the owning account's balance in the same transaction. Cash, bank and e-wallet balances go down; credit-card and pay-later amounts owed go up.
- **Payment method** chip (`SPL` | `Maybank CC` | `Others`). SPL or Maybank CC sends the expense to a statement commitment named like `SPL-Oct` / `MaybankCC-Oct`. The form shows a preview banner: "Statement cutoff 21st · Routes to …".
- **Split into months** (credit accounts only): 2–24 months plus an optional monthly interest %. Each part lands in a later credit bill (see [credit-bills](credit-bills.md)).
- **History tab** (`(tabs)/expenses.tsx`): the list is grouped by day and newest first, with a count and total for everything the filters match. Filters: period (default *This month*), category, account, and a search box (300 ms debounce). Loads 50 rows per page; scrolling to the end loads more.
- Expenses created by marking a commitment paid (`commitment_payment_id` set) are **read-only**. The detail screen hides Edit and Delete and tells the user to un-pay the payment in Due instead.

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/(tabs)/expenses.tsx`, `src/app/expenses/new.tsx`, `src/app/expenses/[id]/index.tsx`, `src/app/expenses/[id]/edit.tsx`, `src/app/expenses/_layout.tsx`, `src/app/(tabs)/_layout.tsx` (tab-bar `onActionPress` → `/expenses/new`) |
| Components | `src/components/ExpenseForm.tsx`, `src/components/ExpenseList.tsx`, `src/components/ui/ExpenseRow.tsx`, `src/components/FilterBar.tsx`, `src/components/ui/FilterPill.tsx`, `src/components/CategoryFilter.tsx` (**unused**: nothing imports it), `src/components/ui/TabBar.tsx` |
| State | `src/store/uiStore.ts` (`expenseFilter`, `lastUsedCategoryId`, `lastUsedAccountId`) |
| Service | `src/services/ExpenseService.ts` (`expenseInputSchema`, `expenseFilterSchema`, `balanceEffectFor`) |
| Engine | `src/engine/paymentCommitment.ts` (`resolvePaymentCommitment`, `STATEMENT_CUTOFF_DAY = 21`), `src/engine/creditBills.ts` (`splitInstallment`, `billCycleForDate`) |
| Repository | `src/repositories/types.ts` (`ExpenseRepository`, `PAYMENT_METHODS`, `ExpenseFilter`, `EXPENSE_LINKED_READ_ONLY_MESSAGE`), `src/repositories/drizzle/expenseRepository.ts` |
| Tables | `expenses`, `expense_installments`; writes to `accounts.balance_sen` and `commitments` |

## Data model
- `expenses`: `amount_sen` (int sen, >0), `category_id`, `account_id` (nullable; only mark-paid expenses can have none), `date` (TEXT `YYYY-MM-DD`), `description` (default `''`), `payment_method` (TEXT, default `'Others'`), `linked_commitment_id` (FK → `commitments`, nullable), `commitment_payment_id` (FK → `commitment_payments`, **UNIQUE**, nullable), `created_at`/`updated_at` (epoch ms).
- `expense_installments` (migration `drizzle/0003_high_kree.sql`): `expense_id` (UNIQUE), `months`, `monthly_rate_bp` (basis points per month), `principal_sen`. Its `id`, `user_id` and `expense_id` are **TEXT** columns that point at integer ids, so callers convert with `Number(inst.expenseId)`.
- For an instalment expense, `expenses.amount_sen` is the **total payable** (principal + all interest). The principal lives only in `expense_installments.principal_sen`.

## Rules & invariants
- **Balance sign:** `balanceEffectFor(account, amount)` returns `+amount` for `credit_card`/`paylater` and `−amount` for every other type. It is the single source of the sign. `CommitmentService` and the form preview both import it.
- **Create** = one transaction: insert the expense, insert the instalment row if any, link or create the statement commitment, then `adjustBalance`.
- **Edit** updates the **same row**. It reverses the old effect on the old account (using the old `amount_sen`) and applies the new effect on the new account. It also deletes and re-inserts the instalment row and moves the commitment link: the same target gets the delta, a different target gets −old there and +new on the new one.
- **Delete** reverses the balance effect, subtracts the amount from the linked commitment (`adjustCommitmentAmounts(−amount)`), removes the instalment row, then removes the expense.
- **Linked expenses** (`commitment_payment_id != null`): `edit` and `delete` throw `EXPENSE_LINKED_READ_ONLY_MESSAGE` (E7). Only `CommitmentService.unPay` removes them.
- Instalments are refused unless the account is a credit account (`'installments only allowed on credit accounts'`). Months must be 2–24 at the service level; the form offers 3/6/12.
- **Payment-method routing** (`resolvePaymentCommitment`):
  - **Skipped on billed credit accounts:** a `credit_card`/`paylater` account with both `statement_day` and `due_day` set already owes the purchase through its derived bill, so `accountHasDerivedBills(account)` (`paymentCommitment.ts`) turns routing off — no statement commitment is created or linked, and the form hides the "Routes to …" banner. Credit accounts *without* a cycle (no bills) and every other account type still route. Editing an expense onto a billed account releases its old statement link.
  - The cutoff is a hard-coded **21**: day < 21 goes to this month's commitment, day ≥ 21 to next month's.
  - The due date is hard-coded to the **10th of the month after the target month**.
  - The lookup is by exact name among *active, unarchived* commitments. If none matches, the service creates a `one_time` commitment with `total = remaining = payment = amount`.
  - `adjustCommitmentAmounts` moves `payment_sen`, `total_sen` and `remaining_sen` together, clamped at 0 by SQL `MAX(0, …)`.
- Validation runs twice. The form schema (`expenseFormSchema`) checks strings; the service schema re-checks the parsed sen values. `src/utils/money.ts` is the only string↔sen converter.
- **Filters:**
  - Search is case-insensitive `LIKE` on `description` only, with `%`/`_` escaped.
  - The date range is inclusive. `from > to` is rejected.
  - `query()` and `sum()` share one predicate builder, so the totals always agree with the list. Order is `date DESC, id DESC`.
- **Filter state:** `uiStore` holds search, category, period and the custom range. It is not persisted. Every setter resets `offset`, but the screen actually tracks its own `offset` and `selectedAccountId` in local state; `setExpenseOffset` is never called.
- **Last-used:** `new.tsx` calls `setLastUsed(category, account)` only after a successful **create**. Edits don't update it, despite the uiStore comment. Mark-paid updates only the account (`setLastUsedAccount`).
- **Privacy:** expense descriptions never go to AI (CLAUDE.md invariant 6).

## Tests
- `src/services/__tests__/expenseService.test.ts`: balance math for create/edit/delete (including the cash↔credit sign flip), same-row edits, rollback, unknown account/category, amount validation. Also instalments and payment-method commitment linking (including no routing on billed credit accounts).
- `src/repositories/drizzle/__tests__/expenseRepository.test.ts`: search, LIKE escaping, category filter, inclusive date bounds, combined filters, pagination order.
- `src/engine/__tests__/paymentCommitment.test.ts`: the 21st cutoff, December/year rollover, due date, `accountHasDerivedBills`.
- `src/engine/__tests__/cashflow.integration.test.ts` ("statement commitments count once"): due once on billed accounts, settlement adds no expense or balance move.
- `src/components/__tests__/expenseFormSchema.test.ts`, `expenseFormPaymentMethod.test.tsx` (chip order SPL/Maybank CC/Others, preview banner, hidden on billed credit accounts), `expenseFormDate.test.tsx`, `expenseFormCategory.test.tsx`, `expenseListGrouping.test.tsx`.
- `src/app/__tests__/expensesScreen.test.tsx`, `src/app/__tests__/fastExpenseEntry.test.tsx` (form test IDs, linked-expense lock).

## Changing it
- Start with `ExpenseService.create/edit/delete`. Any new side effect must live **inside** `this.expenses.transaction` and be reversed in both `edit` and `delete`.
- **Instalment edit gotcha:** `edit.tsx` pre-fills the amount from `installment.principalSen`, not `amount_sen`. Otherwise interest would be added twice on every save. Keep that if you touch the edit screen.
- **Payment-method routing and credit-account bills never both own the same purchase.** A purchase is either in a derived bill (billed credit account) or in an `SPL-…`/`MaybankCC-…` statement commitment (any other account), never both, so it is due once. Paying the statement adds no expense (see [commitments](commitments.md) "statement settlement"), so it is spent once. Gap: giving an existing credit account a billing cycle later does not unlink expenses already routed to a statement commitment; those would then show in both until edited.
- Once an `SPL-Oct` commitment completes (fully paid), later expenses for that cycle create a **second** `SPL-Oct`, because the lookup only matches `status = 'active'`.
- Adding a payment method means changing `PAYMENT_METHODS` in `src/repositories/types.ts`, the prefix map in `paymentCommitment.ts`, and the test that pins the chip order.
- Related: [accounts-wallets](accounts-wallets.md), [categories](categories.md), [commitments](commitments.md), [credit-bills](credit-bills.md), [home-dashboard](home-dashboard.md), [analytics](analytics.md).
