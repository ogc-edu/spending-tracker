# Accounts & wallets

> **Status:** Active · **Plans:** [004](../docs/plans/004-categories-accounts.md), [020](../docs/plans/020-scope-reset-credit-bills.md) (credit/pay-later billing cycle), [021](../docs/plans/021-new-ui.md) (Wallet stack UI), [022](../docs/plans/022-paycheck-allocation.md) (payslip credits)

## What it does
- Each user has accounts of five types: `cash` ("Wallet"), `bank`, `ewallet`, `credit_card`, `paylater`.
- Home shows an Apple-Wallet-style stack of cards, one per account, with "Available" (sum of balances, credit owed subtracted). Tapping a card expands it: liquid accounts list their last 3 expenses; credit accounts show the latest unpaid closed bill + due date and the open bill (or "Set billing cycle").
- Settings → Accounts lists accounts with balance ("Balance" / "Owed"), lets you add an account and edit/delete one via an inline `AccountForm`.
- Credit and pay-later accounts carry a statement day and due day (defaults: credit card 25 / 15, pay later 20 / 31).

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/(tabs)/settings.tsx` (Accounts group), `src/app/(tabs)/index.tsx` (`walletCards` → `WalletStack`) |
| Components | `src/components/AccountForm.tsx` (+ exported `accountFormSchema`), `src/components/accountMeta.ts`, `src/components/ui/WalletStack.tsx`, `src/components/ui/WalletCard.tsx`, `src/components/ui/AccountSwatch.tsx`, `src/components/ui/CommitmentPassCard.tsx` |
| Theme | `accountCardShades`, `accountCardColor`, `accountShades`, `onCard` in `src/theme/colors.ts` |
| Service | `src/services/AccountService.ts`; balance effects in `src/services/ExpenseService.ts` (`balanceEffectFor`), `src/services/CommitmentService.ts`, `src/services/CreditBillService.ts`, `src/services/PayrollService.ts`; "available" via `src/services/CashFlowService.ts` |
| Repository | `src/repositories/drizzle/accountRepository.ts` (`AccountRepository`, `ACCOUNT_TYPES`, `ACCOUNT_DELETE_BLOCKED_MESSAGE`, `ACCOUNT_DELETE_HAS_BILL_PAYMENTS_MESSAGE` in `src/repositories/types.ts`) |
| Seed | `src/db/seedAccounts.ts` |
| Tables | `accounts`, `users.accounts_seeded_at` (seed marker) |

## Data model
`accounts`: `id`, `user_id` (FK users), `name`, `type` (TEXT, one of the five), `balance_sen` (int sen), `statement_day` / `due_day` (1..31, NULL for non-credit), `opening_owed_sen` (int sen, owed at creation), `created_at` / `updated_at` (epoch ms).
- `users.accounts_seeded_at` (epoch ms, NULL = default wallets not yet seeded) is the once-per-user seed marker.
- For `credit_card` / `paylater`, `balance_sen` is the **amount owed** (positive).
- Available = `SUM(CASE WHEN type IN ('credit_card','paylater') THEN -balance_sen ELSE balance_sen END)` — one SQL query in `sumBalances()`.

## Rules & invariants
- Balance deltas are applied as `balance_sen = balance_sen + delta` inside the owning service's transaction:
  - **Expense** create/update/delete (`balanceEffectFor`): liquid account `-amount`, credit account `+amount` (more owed); reversed on delete/re-target. See [expenses](./expenses.md).
  - **Commitment mark-paid** with an account: same effect as an expense; reversed on un-pay. See [commitments](./commitments.md).
  - **Credit bill payment**: credit account `-amount` (less owed) **and** source account `-amount`; reversed on undo. See [credit-bills](./credit-bills.md).
  - **Payslip received**: credits each target account `+amount`; credit/pay-later accounts are refused as targets. See [paycheck-allocation](./paycheck-allocation.md).
- **Edit** (`AccountService.update` → `AccountRepository.update`) saves name, type, balance and billing days in one UPDATE. Same validation as `create` (trimmed non-empty name, known type, integer sen ≥ 0, billing days 1..31). Non-credit types always store a NULL cycle, so switching a credit account to bank/cash/e-wallet clears it. `opening_owed_sen` is never changed by an edit (past bills derive from it). The balance change is a restatement like `setBalance`.
- `create` persists `statementDay` / `dueDay` / `openingOwedSen` for credit accounts (opening owed forced to 0 for other types).
- `setBalance` is a **restatement**, not a transaction: no expense is written, history is untouched.
- Delete is blocked with `"This account has expenses and can't be deleted"` when any expense references it, and with `"This account has credit bill payments and can't be deleted"` (`ACCOUNT_DELETE_HAS_BILL_PAYMENTS_MESSAGE`) when any `credit_bill_payments` row references it as the credit account **or** as the account the bill was paid from. Refusing (not cascading) matches the expense rule: payments are money history and their balance effects are already applied. There is no cascade from `accounts` except: `payroll_allocations.account_id` ON DELETE CASCADE, and `payroll_plans.leftover_account_id` / `goal_account_id` ON DELETE SET NULL.
- Card colors: each type has a hue family; `accountShades()` gives the n-th account of a type (by ascending id) shade n, so adding an account never recolors existing ones. Every shade must keep white text ≥ 6:1 and 0.8-opacity text ≥ 4.5:1 (asserted in tests).
- `seedDefaultAccounts` runs on **every boot** but seeds each user **once**: only users with `users.accounts_seeded_at IS NULL` (first-launch default user, or a newly registered one), which it then stamps. Having zero accounts is *not* a trigger — deleting every wallet never brings the defaults or seed expenses back. An unstamped user who already has accounts is stamped without seeding. Migration `drizzle/0006_magical_mastermind.sql` adds the column and stamps every pre-existing user (`= created_at`), so upgrades never re-seed. It creates Savings (bank, RM 3,221), Investment (bank, RM 1,600), Food (cash, RM 800) plus two "Expense" rows (RM 600 Bills, RM 200 Other) linked to Savings without adjusting balances (the seed balance is already net). Never let it rewrite balances of live accounts.
- All repository methods are `user_id`-scoped.

## Tests
- `src/repositories/drizzle/__tests__/accountRepository.test.ts` — CRUD for all types, user scoping, `sumBalances` with credit negated, FK-blocked delete, `setBalance` as restatement.
- `src/repositories/drizzle/__tests__/accountDeleteBillPayments.test.ts` — delete refused (friendly message, not the FK error) for the paid credit account and the source account; unrelated accounts still delete.
- `src/services/__tests__/accountService.test.ts` — not-signed-in, name/type/balance validation, delegation, `setBalance` rules, `update` (all fields, cycle cleared on non-credit type, billing-day validation, user scoping), `create` persisting the cycle.
- `src/app/__tests__/settingsScreen.test.tsx` — editing an account saves name/type/balance/billing days via the service; a validation error is alerted and nothing changes.
- `src/components/__tests__/accountFormSchema.test.ts` — form schema (≤2 decimals, five types, statement/due day range).
- `src/db/__tests__/seedAccounts.test.ts` — first-run seed; later boots leave balances/expenses untouched; no re-seed after deleting every wallet; new users seeded once; unstamped users with accounts only stamped.
- `src/db/__tests__/migrations.test.ts` ("migration 0006") — upgrade stamps pre-existing users; new users start NULL.
- `src/theme/__tests__/tokens.test.ts` — `accountCardColor` wrapping/fallback, `accountShades`, `onCard` contrast.

## Changing it
- `settings.tsx` writes accounts only through `AccountService` (`create` / `update` / `delete`); validation errors surface in an `Alert` ("Error" / "Cannot delete"). Never call the repository from the screen.
- Home builds card labels (kind line, "Owed"/"Balance") inline in `src/app/(tabs)/index.tsx`; Settings has its own copy of the kind-line logic — keep them in sync.
- New account type: add to `ACCOUNT_TYPES`, `accountMeta.ts`, `accountCardShades` (contrast tests), every `type === 'credit_card' || type === 'paylater'` check, and the `sumBalances` CASE.
- Related: [home-dashboard](./home-dashboard.md), [credit-bills](./credit-bills.md), [paycheck-allocation](./paycheck-allocation.md), [settings-appearance](./settings-appearance.md).
