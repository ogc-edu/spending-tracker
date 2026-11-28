/**
 * Financial engine — analytics math (plan 009 / ARCHITECTURE §6, PRD §7.5
 * AN-1..4, §8.2).
 *
 * PURE module: no imports at all (not even from db/, services/, ai/ or other
 * engine modules) — every function takes plain numbers/rows and an explicit
 * denominator, so each calculation is deterministic and unit-testable against
 * hand-computed fixtures. Month selection and date counts are resolved by the
 * CALLER (service layer, 011) and passed in as plain numbers.
 *
 * Rounding policy (ARCH §6): every division FLOORS — never rounds. Sen
 * values floor to the sen; percentages floor at one decimal via
 * `floor(n × 1000 / d) / 10` (deterministic, integer-sen input). For negative
 * change (MoM down), floor keeps the conservative direction:
 * floor(−12.4) = −13 → −1.3%. One documented exception: `sharePct`, a
 * whole-percent DISPLAY share for the breakdown, rounds half-up.
 *
 * Zero-denominator guards are TOTAL: every function with a denominator
 * returns a sentinel (0 / null) instead of NaN/Infinity — see empty.test.ts.
 */

export interface MonthOverMonthResult {
  /** current − previous, in sen (negative when spending fell). */
  changeSen: number;
  /**
   * Percentage change at one decimal, floored (ARCH §6); NULL when the
   * baseline (previous) is 0 — the UI's "—" (undefined change, PRD AN-1).
   */
  changePct: number | null;
}

/**
 * Month-over-month vs the PREVIOUS calendar month (PRD AN-4). `current` /
 * `previous` are already-resolved month totals (sen). pct is null when
 * previous === 0 — a division by zero AND a genuinely undefined change.
 */
export function monthOverMonth(current: number, previous: number): MonthOverMonthResult {
  const changeSen = current - previous;
  const changePct =
    previous === 0 ? null : Math.floor((changeSen * 1000) / previous) / 10;
  return { changeSen, changePct };
}

/** Average daily spend to date (PRD AN-2): floor(spent / elapsedDays). */
export function avgDaily(spent: number, elapsedDays: number): number {
  if (elapsedDays <= 0) return 0;
  return Math.floor(spent / elapsedDays);
}

/** Structural row for largest-expense ordering — anything with a sen amount. */
export interface AmountRowLike {
  amountSen: number;
  [key: string]: unknown;
}

/**
 * The `n` largest expenses by amount, descending (PRD AN-2). Ties keep input
 * order (stable sort); the input array is NOT mutated. n ≤ 0 → [].
 */
export function largestExpenses(rows: readonly AmountRowLike[], n: number): AmountRowLike[] {
  return [...rows].sort((a, b) => b.amountSen - a.amountSen).slice(0, Math.max(0, n));
}

/**
 * The `n` highest-spending categories from a per-category breakdown
 * (005's expenseTotalsByCategory map), as [categoryId, totalSen] pairs,
 * descending by total (PRD AN-2). Ties keep insertion order. n ≤ 0 → [].
 */
export function topCategories(
  breakdown: ReadonlyMap<number, number>,
  n: number,
): [number, number][] {
  return [...breakdown.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.max(0, n));
}

/**
 * Month-end projection (PRD AN-3): `spent ÷ elapsedDays × daysInMonth`,
 * floored to the sen. The product `spent × daysInMonth` is computed FIRST
 * (exact integer arithmetic), then floored — no float drift in the sen
 * result. elapsedDays ≤ 0 → 0 (nothing can be projected before the month
 * starts; also the division-by-zero guard).
 */
export function projectMonthEnd(
  spentSen: number,
  elapsedDays: number,
  daysInMonth: number,
): number {
  if (elapsedDays <= 0) return 0;
  return Math.floor((spentSen * daysInMonth) / elapsedDays);
}

/**
 * Whole-percent share of a total, for display beside a sen amount (the
 * Analytics breakdown). This is the ONE percentage in the engine that rounds
 * half-up instead of flooring: it is a presentation share (the rows of a
 * breakdown read best when they sum close to 100), never fed back into money
 * math. total ≤ 0 → 0 (zero-denominator guard).
 */
export function sharePct(partSen: number, totalSen: number): number {
  if (totalSen <= 0) return 0;
  return Math.round((partSen / totalSen) * 100);
}

/** One category's spend inside a period, ready to render. */
export interface CategoryShare {
  id: number;
  name: string;
  amountSen: number;
  /** Whole percent of the period total (sharePct). */
  pct: number;
}

/**
 * Per-category breakdown of one period: drops categories with no spend,
 * attaches each one's share of `totalSen`, and sorts by amount descending.
 * Ties keep input order (stable sort); the input array is NOT mutated.
 */
export function categoryShares(
  parts: readonly { id: number; name: string; amountSen: number }[],
  totalSen: number,
): CategoryShare[] {
  return parts
    .filter((p) => p.amountSen > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      amountSen: p.amountSen,
      pct: sharePct(p.amountSen, totalSen),
    }))
    .sort((a, b) => b.amountSen - a.amountSen);
}
