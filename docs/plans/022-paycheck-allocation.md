# 022 — Paycheck allocation

| | |
|---|---|
| **Status** | Implemented 2026-11-28 |
| **Dependencies** | 020 (payroll-in hidden, kept) |

## Objective

Bring payroll-in back as **paycheck plans**: named splits of a payslip across wallets, with fixed
amounts, percentages of net pay, a leftover wallet and an optional savings goal. One plan is active;
"Payslip received" applies it.

## Model

- `payroll_plans` — `name`, `net_pay_sen` (usual take-home, prefilled and editable on receipt),
  `leftover_account_id` (catches the rest; NULL = leave unallocated), `goal_account_id` + `goal_sen`,
  `is_active` (one per user, service-enforced), `last_run_at` / `last_net_pay_sen`.
- `payroll_allocations` — now plan lines: `plan_id` (cascade), `kind` `'fixed' | 'percent'`,
  `amount_sen` (fixed) or `percent_bp` (basis points, 3000 = 30%), `position`. Unique `(plan_id, account_id)`.
- Migration `0005` carries any pre-022 allocations into an inactive "Previous split" plan.
  `settings.payroll_last_run_at` is legacy and no longer written.

## Rules

- Split math is pure: `src/engine/paycheck.ts` (`splitPaycheck`, `goalProgress`). Percent shares are
  **floored** to the sen; the stray sen falls into the leftover, so credits always sum to net pay
  when a leftover wallet is set.
- A plan whose lines exceed net pay cannot be saved, and a payslip smaller than the lines is refused.
- Credit-card and pay-later accounts are never targets (balance = money owed).
- Receiving a payslip credits balances only — no expense or income row (the app models expenses) —
  and credits + plan stamp are one synchronous transaction.

## UI

- `/paycheck` — active plan card (lines, leftover, goal progress with payslips to go, last payslip),
  "Payslip received" → `PayslipSheet` (net pay prefilled, live split preview, "Add to wallets").
  Other plans listed below.
- `/paycheck/[id]` (`new` creates) — name, usual net pay, per-wallet Off / RM / % switch, leftover
  wallet, goal toggle; live allocated/leftover summary; make active; delete.
- Entry points: Home "Payslip received" (`/paycheck?receive=1` opens the sheet), Settings → Paycheck.

## Plan 1 — "Build emergency fund" (user data, 2026-11-28)

Net pay RM3,535.00. Emergency savings 30% (RM1,060.50) · Expense RM1,100 (rent 600 + insurance 200 +
MacBook/PTPTN 300) · Food RM800 · Fun & Guilt-Free RM200 · leftover → Cash (RM374.50).
Goal: Emergency savings RM5,700 = 3 × monthly expenses (600 + 800 + 200 + 300).
Plan 2 to follow once the goal is reached.
