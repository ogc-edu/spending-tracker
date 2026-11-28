/**
 * PayrollService (plan 022) — paycheck plans and "Payslip received".
 *
 * A plan splits a payslip across accounts: fixed amounts ("RM800 to Food"),
 * shares of net pay ("30% to Emergency savings"), and a leftover account that
 * catches the rest. One plan is active; receiving a payslip applies it.
 *
 * What it deliberately is NOT: income history. The app tracks expenses, not
 * income (PRD scope), so a payslip moves balances and nothing else — no
 * expense row, no engine change.
 *
 * Credit and pay-later accounts are never targets: their balance is money
 * OWED, so "depositing" into one would silently mean "take on more debt".
 *
 * The split itself is pure engine math (src/engine/paycheck.ts); this layer
 * validates, scopes to the signed-in user and orchestrates.
 */
import type { Account, PayrollAllocation, PayrollPlan } from '@/db/schema';
import {
  FULL_BASIS_POINTS,
  goalProgress,
  splitPaycheck,
  type GoalProgress,
  type PaycheckRule,
  type PaycheckSplit,
} from '@/engine/paycheck';
import type {
  AccountRepository,
  PayrollLineInput,
  PayrollPlanInput,
  PayrollRepository,
} from '@/repositories/types';
import type { CurrentUserSource } from './AccountService';

export const PAYROLL_CREDIT_CARD_MESSAGE =
  'Pay can only go into cash, bank or e-wallet accounts — a credit or pay-later account tracks money owed.';

export const PAYROLL_OVER_ALLOCATED_MESSAGE = 'The lines add up to more than the net pay.';

/** A plan line joined with its account, and what it takes at the plan's net pay. */
export interface PaycheckLineView {
  line: PayrollAllocation;
  account: Account;
  amountSen: number;
}

export interface PaycheckPlanView {
  plan: PayrollPlan;
  lines: PaycheckLineView[];
  /** The split at the plan's saved net pay. */
  split: PaycheckSplit;
  leftoverAccount: Account | null;
  goal: { account: Account; progress: GoalProgress } | null;
}

export interface PaycheckOverview {
  plans: PaycheckPlanView[];
  /** Accounts that can receive pay (credit and pay-later excluded). */
  depositAccounts: Account[];
}

const isCreditAccount = (account: Account): boolean =>
  account.type === 'credit_card' || account.type === 'paylater';

const toRule = (line: PayrollAllocation): PaycheckRule =>
  line.kind === 'percent'
    ? { accountId: line.accountId, kind: 'percent', basisPoints: line.percentBp ?? 0 }
    : { accountId: line.accountId, kind: 'fixed', amountSen: line.amountSen };

const inputToRule = (line: PayrollLineInput): PaycheckRule =>
  line.kind === 'percent'
    ? { accountId: line.accountId, kind: 'percent', basisPoints: line.percentBp }
    : { accountId: line.accountId, kind: 'fixed', amountSen: line.amountSen };

const isPositiveInt = (n: number): boolean => Number.isInteger(n) && n > 0;

/** A saved line in the shape the editor and `savePlan` use. */
export function lineInputOf(line: PayrollAllocation): PayrollLineInput {
  return line.kind === 'percent'
    ? { accountId: line.accountId, kind: 'percent', percentBp: line.percentBp ?? 0 }
    : { accountId: line.accountId, kind: 'fixed', amountSen: line.amountSen };
}

/**
 * Split for an unsaved draft — what the plan editor and the payslip sheet
 * preview while the user types. Pure delegation to the engine (screens do no
 * money math).
 */
export function draftSplit(
  netPaySen: number,
  lines: readonly PayrollLineInput[],
  leftoverAccountId: number | null,
): PaycheckSplit {
  return splitPaycheck(netPaySen, lines.map(inputToRule), leftoverAccountId);
}

export class PayrollService {
  constructor(
    private readonly payroll: PayrollRepository,
    private readonly accounts: AccountRepository,
    private readonly auth: CurrentUserSource,
  ) {}

  /** Resolve the signed-in user; reject if none (gate enforced upstream, defended here). */
  private async requireUserId(): Promise<number> {
    const user = await this.auth.currentUser();
    if (!user) throw new Error('not signed in');
    return user.id;
  }

  private buildView(plan: PayrollPlan, lines: PayrollAllocation[], byId: Map<number, Account>): PaycheckPlanView {
    // Lines whose account vanished are skipped (the FK cascade normally removes them first).
    const live = lines.filter((line) => byId.has(line.accountId));
    const leftoverAccount =
      plan.leftoverAccountId !== null ? (byId.get(plan.leftoverAccountId) ?? null) : null;
    const split = splitPaycheck(plan.netPaySen, live.map(toRule), leftoverAccount?.id ?? null);
    const creditFor = (accountId: number): number =>
      split.credits.find((c) => c.accountId === accountId)?.amountSen ?? 0;

    let goal: PaycheckPlanView['goal'] = null;
    const goalAccount = plan.goalAccountId !== null ? byId.get(plan.goalAccountId) : undefined;
    if (goalAccount && plan.goalSen !== null && plan.goalSen > 0) {
      goal = {
        account: goalAccount,
        progress: goalProgress(goalAccount.balanceSen, plan.goalSen, creditFor(goalAccount.id)),
      };
    }

    return {
      plan,
      lines: live.map((line) => ({
        line,
        account: byId.get(line.accountId) as Account,
        amountSen: splitPaycheck(plan.netPaySen, [toRule(line)], null).allocatedSen,
      })),
      split,
      leftoverAccount,
      goal,
    };
  }

  /** Every plan (active first), each with its split at its saved net pay. */
  async overview(): Promise<PaycheckOverview> {
    const userId = await this.requireUserId();
    const [plans, accounts] = await Promise.all([
      this.payroll.listPlans(userId),
      this.accounts.list(userId),
    ]);
    const byId = new Map(accounts.map((account) => [account.id, account]));
    const views = await Promise.all(
      plans.map(async (plan) => this.buildView(plan, await this.payroll.lines(userId, plan.id), byId)),
    );
    views.sort((a, b) => Number(b.plan.isActive) - Number(a.plan.isActive) || a.plan.id - b.plan.id);
    return { plans: views, depositAccounts: accounts.filter((a) => !isCreditAccount(a)) };
  }

  /** How a payslip of `netPaySen` would split under a plan — nothing is written. */
  async preview(planId: number, netPaySen: number): Promise<PaycheckSplit> {
    const userId = await this.requireUserId();
    const plan = await this.payroll.planById(userId, planId);
    if (!plan) throw new Error('Plan not found');
    const accounts = await this.accounts.list(userId);
    const byId = new Map(accounts.map((account) => [account.id, account]));
    return this.buildView({ ...plan, netPaySen }, await this.payroll.lines(userId, planId), byId).split;
  }

  private async validate(userId: number, input: PayrollPlanInput, lines: readonly PayrollLineInput[]) {
    if (input.name.trim().length === 0) throw new Error('Give the plan a name');
    if (!Number.isInteger(input.netPaySen) || input.netPaySen < 0) throw new Error('Enter a valid net pay');

    const ownedAccount = async (accountId: number): Promise<Account> => {
      const account = await this.accounts.byId(userId, accountId);
      if (!account) throw new Error('Account not found');
      if (isCreditAccount(account)) throw new Error(PAYROLL_CREDIT_CARD_MESSAGE);
      return account;
    };

    const seen = new Set<number>();
    for (const line of lines) {
      if (seen.has(line.accountId)) throw new Error('Each account can appear only once in a plan');
      seen.add(line.accountId);
      await ownedAccount(line.accountId);
      if (line.kind === 'fixed' && !isPositiveInt(line.amountSen)) {
        throw new Error('Enter an amount greater than 0');
      }
      if (line.kind === 'percent' && (!isPositiveInt(line.percentBp) || line.percentBp > FULL_BASIS_POINTS)) {
        throw new Error('Enter a percentage between 0.01 and 100');
      }
    }
    if (input.leftoverAccountId !== null) await ownedAccount(input.leftoverAccountId);

    if (input.goalSen !== null) {
      if (!isPositiveInt(input.goalSen)) throw new Error('Enter a goal greater than 0');
      if (input.goalAccountId === null) throw new Error('Choose the account that holds the goal');
    }
    if (input.goalAccountId !== null) await ownedAccount(input.goalAccountId);

    const split = splitPaycheck(input.netPaySen, lines.map(inputToRule), null);
    if (split.leftoverSen < 0) throw new Error(PAYROLL_OVER_ALLOCATED_MESSAGE);
  }

  /** Create (planId null) or replace a plan and its lines. */
  async savePlan(
    planId: number | null,
    input: PayrollPlanInput,
    lines: readonly PayrollLineInput[],
  ): Promise<PayrollPlan> {
    const userId = await this.requireUserId();
    const clean: PayrollPlanInput = {
      ...input,
      name: input.name.trim(),
      goalAccountId: input.goalSen === null ? null : input.goalAccountId,
    };
    await this.validate(userId, clean, lines);
    return planId === null
      ? this.payroll.createPlan(userId, clean, lines)
      : this.payroll.updatePlan(userId, planId, clean, lines);
  }

  async deletePlan(planId: number): Promise<void> {
    const userId = await this.requireUserId();
    const plan = await this.payroll.planById(userId, planId);
    if (!plan) return;
    await this.payroll.deletePlan(userId, planId);
    // Keep "Payslip received" usable: promote the oldest remaining plan.
    if (plan.isActive) {
      const [next] = await this.payroll.listPlans(userId);
      if (next) await this.payroll.setActive(userId, next.id);
    }
  }

  async activate(planId: number): Promise<void> {
    await this.payroll.setActive(await this.requireUserId(), planId);
  }

  /**
   * "Payslip received": split `netPaySen` by the plan and credit every account
   * in one transaction. `now` is passed in (never derived below the service)
   * so the run time is the caller's reference date.
   */
  async receivePayslip(
    planId: number,
    netPaySen: number,
    now: Date = new Date(),
  ): Promise<{ split: PaycheckSplit; accounts: Account[] }> {
    const userId = await this.requireUserId();
    if (!isPositiveInt(netPaySen)) throw new Error('Enter the net pay you received');
    const split = await this.preview(planId, netPaySen);
    if (split.leftoverSen < 0) throw new Error(PAYROLL_OVER_ALLOCATED_MESSAGE);
    if (split.credits.length === 0) throw new Error('This plan has nothing to allocate');
    const accounts = await this.payroll.applyPayslip(
      userId,
      planId,
      split.credits.map(({ accountId, amountSen }) => ({ accountId, amountSen })),
      netPaySen,
      now.getTime(),
    );
    return { split, accounts };
  }
}
