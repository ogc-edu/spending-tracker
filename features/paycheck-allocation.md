# Paycheck allocation

> **Status:** Active · **Plans:** [022](../docs/plans/022-paycheck-allocation.md) (replaces the
> payroll-in split hidden by [020](../docs/plans/020-scope-reset-credit-bills.md))

## What it does
- Named **plans** that split a payslip across wallets. Each line is either a **fixed RM amount** or a
  **percentage of net pay**; a **leftover wallet** catches whatever the lines leave (or it stays
  unallocated).
- Optional **savings goal** on a plan: target balance in one wallet, shown as a progress bar with
  "about N more payslips".
- Exactly **one plan is active**. **Payslip received** (Home button, or the active plan card) opens a
  sheet with the plan's usual net pay prefilled and editable, a live per-wallet preview, and
  **Add to wallets**, which credits every wallet at once.
- Plan editor: name, usual net pay, per-wallet **Off / RM / %** switch, leftover wallet, goal toggle,
  live "Allocated / Leftover" summary, make active, delete.

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/paycheck/_layout.tsx`, `src/app/paycheck/index.tsx` (overview + receive), `src/app/paycheck/[id].tsx` (editor; `new` creates) |
| Entry points | `src/app/(tabs)/index.tsx` (Home "Payslip received" → `/paycheck?receive=1`), `src/app/(tabs)/settings.tsx` (Settings → Paycheck) |
| Components | `src/components/PayslipSheet.tsx` |
| Service | `src/services/PayrollService.ts` (`overview`, `preview`, `savePlan`, `deletePlan`, `activate`, `receivePayslip`; helpers `draftSplit`, `lineInputOf`) |
| Engine | `src/engine/paycheck.ts` (`splitPaycheck`, `ruleAmountSen`, `goalProgress`) |
| Repository | `src/repositories/drizzle/payrollRepository.ts`; interface `PayrollRepository` in `src/repositories/types.ts` |
| Utils | `src/utils/percent.ts` (percent string ↔ basis points) |
| Tables | `payroll_plans`, `payroll_allocations` (migration `drizzle/0005_sad_korath.sql`) |

## Data model
- `payroll_plans`: `name`, `net_pay_sen` (usual take-home), `leftover_account_id` (FK, SET NULL),
  `goal_account_id` (FK, SET NULL), `goal_sen` (NULL = no goal), `is_active` (bool),
  `last_run_at` (epoch ms), `last_net_pay_sen`.
- `payroll_allocations` (= plan lines): `plan_id` (FK, CASCADE), `account_id` (FK, CASCADE),
  `kind` `'fixed' | 'percent'`, `amount_sen` (fixed; 0 for percent), `percent_bp` (basis points,
  3000 = 30%; NULL for fixed), `position`. UNIQUE `(plan_id, account_id)`.
- `settings.payroll_last_run_at` is **legacy** (pre-022) and no longer written.

## Rules & invariants
- **Credits balances only.** The app models expenses, not income: a payslip writes no expense row and
  never touches the engine's spending totals.
- Percent share = `floor(net × bp / 10000)`; the stray sen falls into the leftover, so with a leftover
  wallet the credits always sum exactly to net pay.
- Percentages are relative to the **net pay entered on receipt**, not the plan's saved net pay.
- **Over-allocation is refused**: a plan whose lines exceed its net pay can't be saved, and a payslip
  smaller than the lines can't be applied.
- **Credit-card and pay-later accounts are never targets** (line, leftover or goal): their balance is
  money owed.
- One line per wallet per plan. The first plan created becomes active; deleting the active plan
  promotes the oldest remaining one.
- Every multi-write is a **synchronous** Drizzle transaction (expo-sqlite's `transaction` does not
  await an async callback): plan + lines are saved together; all credits + plan stamp are one unit,
  and a missing account or plan rolls everything back.
- Migration 0005 moved any pre-022 allocations into an inactive "Previous split" plan.

## Tests
- `src/engine/__tests__/paycheck.test.ts`: split math, flooring, merging, over-allocation, goal progress.
- `src/repositories/drizzle/__tests__/payrollRepository.test.ts`: plans + lines, single active plan,
  cascades, user scoping, payslip transaction and rollback.
- `src/services/__tests__/payrollService.test.ts`: validation, overview, receive end-to-end.
- `src/app/__tests__/paycheckScreen.test.tsx`: active-plan card and the receive flow.
- `src/utils/__tests__/percent.test.ts`, `src/app/__tests__/stackTitles.test.tsx` (route titles).

## Changing it
- New line types (e.g. "fill goal first, then X") belong in `PaycheckRule` + `splitPaycheck`, the
  service validation, and the editor's mode switch.
- Screens must not do money math. Previews go through `draftSplit`; percent parsing goes through
  `src/utils/percent.ts`.
- Payslip history isn't stored (only last run per plan). Add a table if an undo or history view is
  needed; don't write expense rows.
- Related: [accounts-wallets](accounts-wallets.md) (balances being credited),
  [home-dashboard](home-dashboard.md) (entry button).
- The user's own plans: Plan 1 "Build emergency fund" (30% Emergency savings, RM1,100 Expense,
  RM800 Food, RM200 Fun & Guilt-Free, leftover → Cash, goal RM5,700). Plan 2 is still to come.
