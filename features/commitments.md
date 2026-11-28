# Commitments

> **Status:** Active · **Plans:** [008](../docs/plans/008-commitments-payments.md), [009](../docs/plans/009-financial-engine.md), [016](../docs/plans/016-polish-hardening.md) (edit), [017](../docs/plans/017-ui-ux-refresh.md), [020](../docs/plans/020-scope-reset-credit-bills.md), [021](../docs/plans/021-new-ui.md) (Due tab redesign)

## What it does
- Track recurring money obligations in three shapes:
  - **Fixed installments:** total + monthly payment + start date, optional end date.
  - **Ongoing monthly:** payment + start date; no total, never ends (rent, subscriptions).
  - **One-time:** payment + due date.
- Each commitment also has a semantic **type**: credit card repayment, installment, BNPL, bill, subscription, rent, phone, owed or other (`src/components/commitmentMeta.ts`).
- **Due tab** (`(tabs)/commitments.tsx`, titled "Due"):
  - A summary bento of two `MetricBentoCard`s: "Due by <last day of month>" (amber when > 0) and "<Next month> so far", both taken from `CashFlowService.snapshot`.
  - A **Credit & PayLater bills** section: one `CommitmentPassCard` (account variant) per account with its bills (see [credit-bills](credit-bills.md)).
  - An **Active commitments** list of `CommitmentPassCard`s (commitment variant) ordered by next unpaid due date: overdue first, fully paid last. Each shows the type icon, a countdown pill (Overdue / Due today / Due in Nd / Paid), the amount, an "X of Y months" amortization bar for fixed-term loans, and an inline **Pay** (opens `PaymentFlowSheet`, same `markPaid` path as the detail screen) on subscriptions.
  - A collapsible **Archived** list with a Restore button on each row.
- **Detail** (`commitments/[id]`) shows a hero summary card, then *Upcoming* slots (first few, expandable) and *Paid history*, each in one grouped card of divided `ScheduleRow`s (`grouped` prop).
  - **Mark paid** opens `PaymentFlowSheet`, an account picker pre-selected with the last-used account. Choosing no account is allowed.
  - **Un-pay** asks for confirmation, then reverses everything.
- **Delete** does one of two things. If the commitment has no paid payments, it is deleted permanently. If it has any, it is **archived** instead, and Restore brings it back.
- **Edit** (`commitments/[id]/edit`) reuses `CommitmentForm`. Cancelled or archived commitments can't be edited.

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/(tabs)/commitments.tsx`, `src/app/commitments/new.tsx`, `src/app/commitments/[id]/index.tsx`, `src/app/commitments/[id]/edit.tsx`, `src/app/commitments/_layout.tsx` |
| Components | `src/components/CommitmentForm.tsx` (`commitmentFormSchema`, `COMMITMENT_KINDS`), `src/components/PaymentFlowSheet.tsx`, `src/components/ScheduleRow.tsx`, `src/components/ui/DueRow.tsx`, `src/components/ui/MetricBentoCard.tsx`, `src/components/ui/CommitmentPassCard.tsx`, `src/components/ConfirmSheet.tsx`, `src/components/commitmentMeta.ts` |
| Service | `src/services/CommitmentService.ts`; `src/services/CashFlowService.ts` (Due-strip totals) |
| Engine | `src/engine/commitments.ts` (`commitmentSchedule`, `commitmentSlotAt`, `upcomingCommitments`, `remainingAfterPaid`, `compareByNextDue`), `src/engine/paymentCommitment.ts` (auto-created statement commitments, see [expenses](expenses.md)) |
| Repository | `src/repositories/types.ts` (`CommitmentRepository`, `COMMITMENT_TYPES`, `COMMITMENT_FREQUENCIES`), `src/repositories/drizzle/commitmentRepository.ts` |
| Tables | `commitments`, `commitment_payments`, `expenses` (linked rows), `accounts`, `categories` |

## Data model
- `commitments`:
  - `total_sen`: NULL means ongoing or one-time; set means fixed.
  - `remaining_sen`, `payment_sen`: int sen.
  - `frequency`: `'monthly'` | `'one_time'`.
  - `start_date`, `end_date`, `due_date`: `YYYY-MM-DD`.
  - `status`: `'active'` | `'completed'` | `'cancelled'`.
  - `archived_at`: epoch ms; NULL means not archived.
  - `type`: one of the 9 `COMMITMENT_TYPES`.
- `commitment_payments` stores **only paid rows**: `commitment_id`, `amount_sen`, `due_date` (the slot's date, which is what identifies the slot), `paid_date`, `status = 'paid'`.
- `expenses.commitment_payment_id` is **UNIQUE**, so each paid row has exactly one linked expense in the `Debt / Repayment` category.

## Rules & invariants
- **The schedule is derived, never stored** (`commitmentSchedule`).
  - Fixed: `N = min(ceil(total/payment), months start→end)` slots at `start + k months`, with the day clamped to the month (31 Jan → 28 Feb). The **last slot absorbs the remainder**.
  - Ongoing: an infinite series. The schedule call **throws without a `to` bound**; the service defaults it to today + 12 months.
  - One-time: a single slot on `due_date`.
  - Windows are `[from, to)`: the end date is exclusive everywhere.
- **Create/update shape normalisation** (service):
  - For monthly commitments, `start_date` and `due_date` both equal the anchor (start date). For one-time, both equal the due date.
  - `end_date` is kept only for fixed commitments.
  - `remaining_sen` starts at `total` for fixed and `0` otherwise.
  - On update, remaining is recomputed from paid history as `max(0, newTotal − Σpaid)`, and a completed commitment that now owes money reopens.
- **`markPaid`** is a single transaction (D3):
  1. Find the slot with `commitmentSlotAt` (rejects dates off the schedule).
  2. Refuse if that slot is already paid. This blocks double-taps; the UNIQUE FK is the database-level backstop.
  3. Adjust the chosen account's balance by `balanceEffectFor` (skipped when no account is chosen).
  4. Look up the `Debt / Repayment` category, creating it if missing.
  5. Insert the payment row with `paid_date = todayLocal()`.
  6. Insert the linked expense, dated today with `description = commitment name`.
  7. Fixed commitments only: decrement `remaining_sen`; if it reaches 0, set status to `completed`.
  - Cancelled and archived commitments are rejected.
  - **Statement settlement:** if any expense points at the commitment through `expenses.linked_commitment_id` (`tx.countLinkedExpenses > 0`, i.e. an `SPL-…`/`MaybankCC-…` statement built from purchases), steps 3, 4 and 6 are skipped. The purchases are already expenses and were already charged to their accounts, so the payment only records the paid row and draws `remaining_sen` down. The chosen account is validated but its balance is not moved. `unPay` needs no special case: with no linked repayment expense it only deletes the payment and restores remaining.
- **`unPay`** is the exact inverse in one transaction: reverse the balance using the linked expense's account and amount, delete the expense, delete the payment, restore remaining. If the commitment was completed and now owes money, it reopens. Any paid slot can be un-paid, not just the latest.
- **No cancel path:** the `'cancelled'` status still exists (legacy rows are rejected by `markPaid`/`update` and excluded from upcoming), but nothing sets it; the unused `CommitmentService.cancel` was removed. Use Delete (archive) instead.
- **Delete (C1):** if any paid payments exist it sets `archived_at`; otherwise it hard-deletes.
  - **In progress (uncommitted):** `delete` will first call `tx.unlinkExpenses`, which sets `expenses.linked_commitment_id = NULL`. Without it, the foreign key blocks deleting a statement commitment such as `SPL-Oct` that expenses point to.
- **Upcoming / "due by end of month"** = every unpaid slot with `dueDate < windowEnd` (the start of next month), including overdue slots. Cancelled and archived commitments are excluded. A paid slot counts as spent (an expense), never as upcoming, so nothing is counted twice *within commitments*.
- `list()` excludes archived rows and returns any status. Ordering is `compareByNextDue`: compares ISO dates as strings, then name, then id.
- Mark-paid uses `todayLocal()` in the service, but the engine stays pure: dates are always passed in.

## Tests
- `src/engine/__tests__/commitments.test.ts`: remainder slot, day clamping (including leap years), end-date cap, window bounds, ongoing schedules requiring a `to`, `commitmentSlotAt` lookups, `remainingAfterPaid`, `upcomingCommitments`, `compareByNextDue`.
- `src/services/__tests__/commitmentService.test.ts`: create shapes and validation, markPaid (balance signs, null account, recreating the category, idempotency, cancelled/archived, auto-complete), unPay reversal and re-pay, schedule bound, delete-vs-archive (plus the in-progress unlink test), upcoming, user isolation, update.
- `src/repositories/drizzle/__tests__/commitmentRepository.test.ts`: user scoping, archived split, transaction rollback, only paid rows stored.
- `src/components/__tests__/commitmentFormSchema.test.ts`, `src/components/__tests__/scheduleRow.test.tsx`, `src/app/__tests__/commitmentsScreen.test.tsx` (ordering, row test IDs).
- `src/engine/__tests__/cashflow.integration.test.ts`: "due by end of month" totals; "statement commitments count once" (settlement adds no expense or balance move, ordinary commitments still do).

## Changing it
- Schedule math lives in `src/engine/commitments.ts` only. Screens call `commitmentSchedule` directly for display (`scheduleFor` in the Due tab) and must keep passing a `to` bound for ongoing commitments.
- Any change to `markPaid` needs the mirror-image change in `unPay`. Keep both inside `this.commitments.transaction`.
- **Statement commitments created from expenses** (`SPL-Mon` / `MaybankCC-Mon`, see [expenses](expenses.md)) are `one_time` *with* a `total_sen`. `CommitmentService` never creates that shape itself; the form schema rejects a one-time commitment with a total.
  - Editing one in the UI turns it into an ordinary one-time commitment (`total_sen` NULL, remaining 0).
  - Marking it paid writes **no** Debt/Repayment expense and moves no balance (statement settlement above), so its money is counted once in spent. Keep it that way: plan 020 S7 exists to avoid exactly that double count.
- `UpcomingSnapshotItem.commitmentId` is **negative** for credit-bill rows that `CashFlowService` merges in. Don't treat it as a real commitment id.
- Related: [credit-bills](credit-bills.md), [expenses](expenses.md), [home-dashboard](home-dashboard.md), [accounts-wallets](accounts-wallets.md), [categories](categories.md) (`Debt / Repayment`).
