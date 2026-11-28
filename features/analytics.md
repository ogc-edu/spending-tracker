# Analytics

> **Status:** Active · **Plans:** [011](../docs/plans/011-analytics.md), [014](../docs/plans/014-gemini-spending-analysis.md), [020](../docs/plans/020-scope-reset-credit-bills.md) (Phase C: series), [021](../docs/plans/021-new-ui.md)

## What it does
- **Category chips:** a horizontal row of `CategoryChip`s (tinted icon badge + label) with "All" plus every category. Selecting a chip filters the chart and the breakdown.
- **Period switcher:** a `SegmentedControl` with Day / Week / Month. Month is the default.
  - Day = the last 30 days.
  - Week = the last 12 Monday-start weeks.
  - Month = the last 12 calendar months.
  - Every window ends today.
- **Selected-period header:**
  - Left: the period title ("Nov 2026", "Week of 23 Nov", "28 Nov"), the category name when filtered, and the period total.
  - Right: "Average per {day|week|month}".
- **SpendingChartCard** (`ui/SpendingChartCard.tsx`): the header above plus the `BarChart` (dashed gridlines, pill-top bars, active bar highlighted). Zero-filled bars; the highest bar is selected by default, tap another to select. A peak pill reads "Peak: RMx · {period}" (from the service's `highestIndex`) with "tap a bar to compare".
- **Breakdown:** "Breakdown · {period}". It lists one `BreakdownRow` per category with spend in the selected bar, with amount and %, sorted descending. When a category is filtered, it shows a single row at 100%. With no spend: "No expenses for this period".
- Data reloads on focus, on pull-to-refresh, and whenever the granularity or category changes.
- **No AI on this tab today.** `AIAnalysisCard` is not mounted here; see "Changing it".

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/(tabs)/analytics.tsx` (also exports `formatPeriodTitle`, `BreakdownItem` = engine `CategoryShare`) |
| Components | `src/components/ui/SpendingChartCard.tsx`, `src/components/ui/BarChart.tsx`, `src/components/ui/BreakdownRow.tsx` (tint via `categoryColorFor`), `src/components/ui/CategoryChip.tsx`, `src/components/ui/SegmentedControl.tsx`, `src/components/ui/Money.tsx`, `src/components/ui/ScreenTitleBlock.tsx`; `src/components/analytics/index.ts` (re-exports from the screen) |
| Service | `src/services/AnalyticsService.ts` (`spendingBreakdown` for the tab, `spendingSeries`, `analyzePeriod`), `src/services/CategoryService.ts` |
| Engine | `src/engine/spendingSeries.ts`, `src/engine/analytics.ts`, `src/engine/totals.ts` |
| Repository | `src/repositories/drizzle/expenseRepository.ts` (`query`, `listForMonth`), `src/repositories/drizzle/categoryRepository.ts` |
| Tables | `expenses` (`amount_sen`, `date`, `category_id`, `user_id`), `categories` |

## Data model
- `spendingSeries(expenses, {granularity, endDate, count?, categoryId?})` returns:
  - `series[]`: `{periodStart YYYY-MM-DD, label, totalSen, a11yLabel}`
  - `highestIndex`: the first maximum, or 0 when all bars are zero
  - `windowTotal`
  - `averagePerPeriod = floor(windowTotal / count)`
- `AnalyticsService.spendingBreakdown(options)` is what the tab calls (once per load). It returns the `spendingSeries` result plus `breakdowns[]`, where `breakdowns[i]` is the ready-to-render row list for `series[i]`: `{id, name, amountSen, pct}`.
  - Unfiltered: `categoryShares` over every category's total in that period (zero rows dropped, sorted descending, stable on ties).
  - Filtered: one row for the category (`pct` 100 with spend, 0 without — the 0 row is still shown), or no rows if the category no longer exists.
  - It loads the user's expenses and categories once and buckets per category in the engine (no N+1).
- `AnalyticsService.analyzePeriod({month, year})` returns the month `SpendingSnapshot`:
  - `totalSen`, `breakdown`, `previousMonth`, `changeSen`, `changePct`
  - `avgDailySen`, `largest` (top 5, description-stripped), `topCategories` (top 5)
  - `projectionSen`, `elapsedDays`, `daysInMonth`, `monthLabel`
  - Nothing in the current UI calls it. It is the input to `toSpendingSnapshot` for the AI.
- Engine `analytics.ts`:
  - `monthOverMonth`: `changePct` is floored to one decimal, and `null` when the previous month is 0.
  - `avgDaily` (floor), `largestExpenses` (stable), `topCategories`.
  - `projectMonthEnd = floor(spent × daysInMonth / elapsedDays)`.
  - `sharePct(part, total) = Math.round(part / total × 100)`, 0 when total ≤ 0. This whole-percent display share is the one engine percentage that rounds half-up instead of flooring (it is presentation only, never fed into money math).
  - `categoryShares(parts, total)`: drop zero rows, attach `sharePct`, sort by amount descending.

## Rules & invariants
- The engine is pure. `endDate` is always passed in, from `todayLocal()` in the screen. Week and day arithmetic use `Date.UTC` to avoid timezone drift. Weeks start on Monday.
- All divisions floor to the sen. `engine/analytics.ts` has **zero imports** (a test pins this).
- `elapsedDays` is resolved in the service from an injectable clock: today − 1 for the current month, the full month for a past month, 0 for a future month.
- `AnalyticsService.spendingSeries` validates its options with Zod (`granularity` enum, a real `YYYY-MM-DD` `endDate`, positive ints). It loads the user's expenses with `limit: 10000` and buckets them in the engine.
- Privacy (A6): the analytics snapshot never carries `expenses.description`. `largest` is a stripped projection.
- The screen does no breakdown math: it renders `breakdowns[activeBarIndex]` from the service. Selecting a bar needs no further service call.

## Tests
- `src/engine/__tests__/spendingSeries.test.ts`: 30/12/12 zero-filled windows, Monday-start weeks, category filter, all-zero `highestIndex` = 0.
- `src/engine/__tests__/analytics.test.ts`: MoM (null baseline, negative floor), avg daily, largest, top categories, projection, `sharePct` (half-up, zero guard), `categoryShares`, purity.
- `src/engine/__tests__/totals.test.ts`, `src/engine/__tests__/boundaries.test.ts`, `src/engine/__tests__/empty.test.ts`: month boundaries and zero-denominator guards.
- `src/services/__tests__/analyticsService.test.ts`: validation, totals and breakdown, MoM, elapsed days, top-5, projection, user scoping, `spendingSeries`, `spendingBreakdown` (rounded shares, filtered 100%/0% row, unknown category).
- `src/app/__tests__/analyticsScreen.test.tsx`: chips, segmented control (Month default), bars, footnote, breakdown, category filter, grain switch, bar tap.
- `src/services/__tests__/toSpendingSnapshot.test.ts`: the analytics → AI payload mapping.

## Changing it
- Start with `spendingSeries.ts` for window or bucketing changes, and pin them in its test. The screen only maps series items to `BarChartItem` labels: every 5th day label, every 2nd week label.
- To bring back "Analyze my spending" (plan 014): call `analytics.analyzePeriod(month)`, map the result with `toSpendingSnapshot`, call `aiService.analyze('spending', …)`, and render `AIAnalysisCard`. Home's `runAsk` is the pattern to copy (see [ai-assistant](./ai-assistant.md)).
- To change breakdown rows or their %, edit `categoryShares` / `sharePct` (engine) or `spendingBreakdown` (service) and pin it in their tests. Do not compute shares in the screen.
- `src/components/analytics/index.ts` imports from the screen module. Keep exports there stable, or move them into components.
- Related: [expenses](./expenses.md), [categories](./categories.md), [home-dashboard](./home-dashboard.md), [ai-assistant](./ai-assistant.md).
