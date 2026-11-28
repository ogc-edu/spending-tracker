/**
 * Financial engine — paycheck split (plan 022).
 *
 * PURE module: no imports from db/, services/, or ai/; no I/O; no clock.
 *
 * A paycheck plan is a list of rules, each sending part of the net pay to one
 * account — either a fixed amount ("RM800 to Food") or a share of net pay
 * ("30% to Emergency savings"). Whatever the rules leave over goes to the
 * plan's leftover account, if it has one.
 *
 * Money stays integer sen. Percentages are basis points (3000 = 30%) and the
 * share is FLOORED to the sen, so rounding never invents money — the stray
 * sen falls into the leftover instead.
 */

export type PaycheckRule =
  | { accountId: number; kind: 'fixed'; amountSen: number }
  | { accountId: number; kind: 'percent'; basisPoints: number };

export interface PaycheckCredit {
  accountId: number;
  /** Total credited to this account by this paycheck (> 0). */
  amountSen: number;
  /** Portion of amountSen that is the plan's leftover (0 if none). */
  leftoverSen: number;
}

export interface PaycheckSplit {
  netPaySen: number;
  /** What the rules take, before the leftover. */
  allocatedSen: number;
  /** netPay − allocated. Negative = the rules ask for more than the pay. */
  leftoverSen: number;
  /** One entry per account receiving money, in rule order; leftover account last if it has no rule. */
  credits: PaycheckCredit[];
}

/** Basis points in 100%. */
export const FULL_BASIS_POINTS = 10_000;

/** The sen a single rule takes from `netPaySen`. */
export function ruleAmountSen(rule: PaycheckRule, netPaySen: number): number {
  if (rule.kind === 'fixed') return rule.amountSen;
  return Math.floor((netPaySen * rule.basisPoints) / FULL_BASIS_POINTS);
}

/**
 * Split `netPaySen` by `rules`, sending any leftover to `leftoverAccountId`.
 * Two rules for the same account are summed. A non-positive leftover credits
 * nothing; the caller decides whether an over-allocated plan may run (it may
 * not — see PayrollService).
 */
export function splitPaycheck(
  netPaySen: number,
  rules: readonly PaycheckRule[],
  leftoverAccountId: number | null,
): PaycheckSplit {
  const byAccount = new Map<number, PaycheckCredit>();
  let allocatedSen = 0;
  for (const rule of rules) {
    const amountSen = ruleAmountSen(rule, netPaySen);
    allocatedSen += amountSen;
    const existing = byAccount.get(rule.accountId);
    if (existing) existing.amountSen += amountSen;
    else byAccount.set(rule.accountId, { accountId: rule.accountId, amountSen, leftoverSen: 0 });
  }

  const leftoverSen = netPaySen - allocatedSen;
  if (leftoverAccountId !== null && leftoverSen > 0) {
    const existing = byAccount.get(leftoverAccountId);
    if (existing) {
      existing.amountSen += leftoverSen;
      existing.leftoverSen = leftoverSen;
    } else {
      byAccount.set(leftoverAccountId, {
        accountId: leftoverAccountId,
        amountSen: leftoverSen,
        leftoverSen,
      });
    }
  }

  return {
    netPaySen,
    allocatedSen,
    leftoverSen,
    credits: [...byAccount.values()].filter((credit) => credit.amountSen > 0),
  };
}

export interface GoalProgress {
  targetSen: number;
  balanceSen: number;
  /** max(0, target − balance). */
  remainingSen: number;
  /** 0..100, floored; 100 once reached. */
  percent: number;
  reached: boolean;
  /**
   * Paychecks still needed at `perPaycheckSen` each (ceil). 0 when reached;
   * null when nothing is being added so the goal is never reached.
   */
  paychecksToGo: number | null;
}

/** Progress of a savings goal held in one account, given what each paycheck adds to it. */
export function goalProgress(balanceSen: number, targetSen: number, perPaycheckSen: number): GoalProgress {
  const remainingSen = Math.max(0, targetSen - balanceSen);
  const reached = remainingSen === 0;
  const percent =
    targetSen <= 0 ? 100 : Math.min(100, Math.floor((Math.max(0, balanceSen) * 100) / targetSen));
  let paychecksToGo: number | null;
  if (reached) paychecksToGo = 0;
  else if (perPaycheckSen <= 0) paychecksToGo = null;
  else paychecksToGo = Math.ceil(remainingSen / perPaycheckSen);
  return { targetSen, balanceSen, remainingSen, percent, reached, paychecksToGo };
}
