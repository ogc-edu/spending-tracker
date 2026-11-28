# Credit bills (credit cards & pay-later)

> **Status:** Active · **Plans:** [020](../docs/plans/020-scope-reset-credit-bills.md) (Phase B), [021](../docs/plans/021-new-ui.md) (Due-tab cards, PaySheet)

## What it does
- `credit_card` and `paylater` accounts ("credit accounts") can have a **billing cycle**: `statement_day` (the day the cycle closes) and `due_day`.
  - Defaults in `AccountForm`: pay-later closes on the 20th and is due on the 31st; credit card closes on the 25th and is due on the 15th.
  - The amount owed when the account is created becomes `opening_owed_sen`.
- A purchase is **one normal expense** on the credit account; the bill is derived from those expenses.
  - The month's bill covers the day after last month's statement day through this month's statement day.
  - Example: a pay-later cycle runs 21 Sep – 20 Oct; that is the October bill, due 31 Oct.
- Split purchases (see [expenses](expenses.md)) put one part in each of the next N bills.
- The **Due tab** shows one card per credit account, in the "Credit & PayLater bills" section (`CommitmentPassCard`, account variant). Each card shows the cycle text, total owed, and these bills:
  - Every **unpaid** closed bill, each with a **Pay** pill.
  - If there are none, the most recent **paid** bill.
  - The **open** bill, labelled "Open · closes <date>".
- **PaySheet:** pay a closed bill from a bank, cash or e-wallet account. The amount defaults to the outstanding balance and can be edited down for a partial payment.
  - Paying is a **transfer**: no expense is created.
  - It lowers both the credit account's amount owed and the source account's balance.
- Home's **"due by end of month"** and the Due tab's summary strip include bills that still owe money and are due by the end of this month (overdue included).

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/(tabs)/commitments.tsx` (Due tab: `buildCreditBillItems`, `formatCycleText`, `handleOpenPay`), `src/app/(tabs)/index.tsx` (Home account cards call `listBillsForAccount`) |
| Components | `src/components/PaySheet.tsx`, `src/components/ui/CommitmentPassCard.tsx`, `src/components/AccountForm.tsx` (cycle fields), `src/components/ExpenseForm.tsx` (split block and "Lands in the X – Y bills" footnote) |
| Service | `src/services/CreditBillService.ts` (`listBillsForAccount`, `getBillsDueBefore`, `payBill`), `src/services/CashFlowService.ts` (merges bills into upcoming totals) |
| Engine | `src/engine/creditBills.ts` (`deriveCreditBills`, `billCycleForDate`, `billCloseDate`, `billStartDate`, `billDueDate`, `splitInstallment`, `monthShift`) |
| Repository | `src/repositories/types.ts` (`CreditBillRepository`, `CreditBillTx`), `src/repositories/drizzle/creditBillRepository.ts`; expenses and instalments come through `ExpenseRepository` |
| Tables | `credit_bill_payments`, `accounts` (`statement_day`, `due_day`, `opening_owed_sen`, `balance_sen`), `expenses`, `expense_installments` |

## Data model
- `accounts`:
  - `statement_day`, `due_day`: integers 1–31, clamped to the month's length. NULL means no cycle, so no bills.
  - `opening_owed_sen`: int sen.
  - `balance_sen`: for credit accounts this is the **total owed**, including future instalment parts.
- `credit_bill_payments` (migration `drizzle/0003_high_kree.sql`): `id` (UUID text), `user_id`, `account_id`, `from_account_id`, `bill_year`, `bill_month`, `amount_sen`, `paid_date` (`YYYY-MM-DD`), `created_at` (ISO text).
  - `user_id`, `account_id` and `from_account_id` are **TEXT** columns that point at integer ids. The repository writes `String(id)` and compares against `String(userId)`; the service reads them back with `Number(...)`.
- **Bills themselves are never stored.** The `CreditBill` shape includes `amountSen` (after carry-over), `originalAmountSen`, `paidSen`, `outstandingSen`, `carryOverInSen`/`carryOverOutSen`, `status`, `startDate`/`closeDate`/`dueDate`, and `chargesCount`.

## Rules & invariants
- **Cycle membership** (`billCycleForDate`): a purchase on or before the clamped statement day belongs to this month's bill; after it, to next month's.
- **Due date** (`billDueDate`): if `due_day > statement_day` the bill is due in the closing month; otherwise the following month. The due day is clamped to the month's length.
- **Status:**
  - `open` while `referenceDate <= closeDate`.
  - After close: `unpaid` if outstanding > 0, else `paid`.
- **Opening owed** is charged to the bill whose cycle contains the account's `created_at`.
- **Instalments** (`splitInstallment`):
  - Principal per part = `floor(principal / N)`; the last part takes the remainder.
  - Interest per part = `floor(principal × monthly_rate_bp / 10000)`. This is a **flat** rate on the full principal, not on the reducing balance.
  - Part k goes into the bill k months after the purchase's bill.
  - Total payable = principal + N × interest, which equals the expense's stored `amount_sen`.
- **Overpayment carries forward:** anything paid beyond a bill's amount reduces the next bill (`carryOverOutSen` becomes the next bill's `carryOverInSen`).
- **`payBill`** runs in one transaction:
  - Rejects `amount ≤ 0`, a target that isn't a credit account, a target with no cycle, and a source that **is** a credit account.
  - Re-derives the bills inside the transaction, using `paidDate` as the reference date.
  - **Refuses to overpay:** throws if `amount > bill.outstandingSen`. PaySheet also disables Pay in that case.
  - Inserts the payment row, then applies `adjustBalance(credit, −amount)` and `adjustBalance(source, −amount)`.
  - **Writes no expense.** Spending was already counted when the purchase was recorded.
- **No undo:** a bill payment cannot be reversed from the app (the unused `undoPayment` was removed). `CreditBillTx.getPaymentById` / `deletePayment` remain in the repository for a future undo.
- An account referenced by any payment row (as the credit account or the source) **cannot be deleted**: `AccountRepository.delete` refuses with `"This account has credit bill payments and can't be deleted"`. See [accounts-wallets](accounts-wallets.md).
- **`getBillsDueBefore(ref, end)`** returns bills that are `unpaid` **or `open`**, with `outstanding > 0` and `dueDate ≤ end`, sorted by due date.
  - `CashFlowService` sorts those into this month (`dueDate ≤ month end`) and next month.
  - Bill rows get a synthetic **negative** `commitmentId` and `kind: 'credit_bill'`.
- Intended invariant from the plan: `owed = opening owed + Σ credit-account expenses − Σ bill payments`. Expense create/edit/delete and `payBill` each move `balance_sen` by matching amounts to keep this true.
- In the UI only closed (`unpaid`) bills get a Pay pill. The service itself would accept a payment against an open bill.

## Tests
- `src/engine/__tests__/creditBills.test.ts`: the SPL 21 Sep – 20 Oct → due 31 Oct example, `due_day` vs `statement_day` rollover, December→January, day-31/February/leap clamping, instalment split and interest flooring, aggregating charges into cycles, instalment parts in later bills, opening balance, status rules, overpayment carry-forward.
- `src/services/__tests__/creditBillService.test.ts`: listing (empty when no cycle is set), `payBill` balance changes / no expense / overpayment refusal, `getBillsDueBefore`.
- `src/engine/__tests__/cashflow.integration.test.ts` ("credit bills (Plan 020 Phase B)"): bills in the Home snapshot.
- `src/components/__tests__/paySheet.test.tsx`: only non-credit source accounts are offered, partial amount editing, calls `payBill`.

## Changing it
- All bill math belongs in `src/engine/creditBills.ts` and must stay pure: no dates computed inside it, `referenceDate` is passed in.
  - `listBillsForAccount` and `payBill` each convert expense and instalment rows into the engine's input shape; keep those two conversions identical.
- `listBillsForAccount` loads expenses with `limit: 10000`. Accounts with more than that would silently drop charges.
- **This is separate from the payment-method statement commitments** (`SPL-Oct`, `MaybankCC-Oct` in `src/engine/paymentCommitment.ts`).
  - Those use a fixed 21st cutoff and 10th due date and ignore the account's cycle settings.
  - They never overlap: on a credit account with a billing cycle, `ExpenseService` skips payment-method routing (`accountHasDerivedBills`), so the purchase is due only through the bill.
  - See [expenses](expenses.md) and [commitments](commitments.md) before touching either path.
- A bank→credit payment is not an expense and must never create one (plan 020, "Why credit accounts, not commitments").
- Related: [accounts-wallets](accounts-wallets.md) (cycle settings, how amounts owed count against "available"), [home-dashboard](home-dashboard.md), [commitments](commitments.md), [expenses](expenses.md), [paycheck-allocation](paycheck-allocation.md) (refuses credit accounts as targets).
