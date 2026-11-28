/**
 * PayrollService — paycheck plans end-to-end against the real repositories
 * over the Node harness: validation (credit accounts refused, amounts and
 * percentages bounded, no over-allocation), the overview the UI renders
 * (split + goal progress), activation, and "Payslip received".
 */
import { describe, expect, it } from '@jest/globals';
import { users } from '@/db/schema';
import { createMigratedTestDb, type TestDb } from '@/db/testing';
import { DrizzleAccountRepository } from '@/repositories/drizzle/accountRepository';
import { DrizzlePayrollRepository } from '@/repositories/drizzle/payrollRepository';
import { AccountService, type CurrentUserSource } from '@/services/AccountService';
import {
  PayrollService,
  PAYROLL_CREDIT_CARD_MESSAGE,
  PAYROLL_OVER_ALLOCATED_MESSAGE,
} from '@/services/PayrollService';
import type { AccountType, PayrollLineInput, PayrollPlanInput } from '@/repositories/types';
import type { Account, User } from '@/db/schema';

interface Fixture {
  test: TestDb;
  user: User;
  accounts: AccountService;
  service: PayrollService;
}

function makeService({ signedIn = true } = {}): Fixture {
  const test = createMigratedTestDb();
  test.db.insert(users).values({ email: 'owner@example.com', passwordHash: 'h' }).run();
  const user = test.db.select().from(users).get() as User;
  const accountRepo = new DrizzleAccountRepository(test.db as unknown as never);
  const payrollRepo = new DrizzlePayrollRepository(test.db as unknown as never);
  const auth: CurrentUserSource = { currentUser: async () => (signedIn ? user : null) };
  return {
    test,
    user,
    accounts: new AccountService(accountRepo, auth),
    service: new PayrollService(payrollRepo, accountRepo, auth),
  };
}

const addAccount = (f: Fixture, name: string, type: AccountType, balanceSen: number) =>
  f.accounts.create({ name, type, initialBalanceSen: balanceSen });

/** The user's real plan 1 shape. */
async function planOne(f: Fixture) {
  const emergency = await addAccount(f, 'Emergency savings', 'bank', 322_100);
  const expense = await addAccount(f, 'Expense', 'bank', 0);
  const food = await addAccount(f, 'Food', 'cash', 0);
  const fun = await addAccount(f, 'Fun & Guilt-Free', 'bank', 0);
  const cash = await addAccount(f, 'Cash', 'bank', 0);
  const input: PayrollPlanInput = {
    name: 'Build emergency fund',
    netPaySen: 353_500,
    leftoverAccountId: cash.id,
    goalAccountId: emergency.id,
    goalSen: 570_000,
  };
  const lines: PayrollLineInput[] = [
    { accountId: emergency.id, kind: 'percent', percentBp: 3000 },
    { accountId: expense.id, kind: 'fixed', amountSen: 110_000 },
    { accountId: food.id, kind: 'fixed', amountSen: 80_000 },
    { accountId: fun.id, kind: 'fixed', amountSen: 20_000 },
  ];
  const plan = await f.service.savePlan(null, input, lines);
  return { plan, input, lines, emergency, expense, food, fun, cash };
}

const balances = async (f: Fixture): Promise<Record<string, number>> =>
  Object.fromEntries((await f.accounts.list()).map((a: Account) => [a.name, a.balanceSen]));

describe('PayrollService — plans', () => {
  it('builds the overview with split and goal progress', async () => {
    const f = makeService();
    const { emergency } = await planOne(f);
    const { plans, depositAccounts } = await f.service.overview();
    expect(depositAccounts).toHaveLength(5);
    const view = plans[0]!;
    expect(view.plan.isActive).toBe(true);
    expect(view.lines.map((l) => [l.account.name, l.amountSen])).toEqual([
      ['Emergency savings', 106_050],
      ['Expense', 110_000],
      ['Food', 80_000],
      ['Fun & Guilt-Free', 20_000],
    ]);
    expect(view.leftoverAccount?.name).toBe('Cash');
    expect(view.split.leftoverSen).toBe(37_450);
    expect(view.goal?.account.id).toBe(emergency.id);
    expect(view.goal?.progress).toMatchObject({ remainingSen: 247_900, percent: 56, paychecksToGo: 3 });
  });

  it('refuses credit and pay-later accounts anywhere in a plan', async () => {
    const f = makeService();
    const card = await addAccount(f, 'Card', 'credit_card', 0);
    const later = await addAccount(f, 'SPayLater', 'paylater', 0);
    const base: PayrollPlanInput = {
      name: 'P',
      netPaySen: 100_000,
      leftoverAccountId: null,
      goalAccountId: null,
      goalSen: null,
    };
    await expect(
      f.service.savePlan(null, base, [{ accountId: card.id, kind: 'fixed', amountSen: 1 }]),
    ).rejects.toThrow(PAYROLL_CREDIT_CARD_MESSAGE);
    await expect(f.service.savePlan(null, { ...base, leftoverAccountId: later.id }, [])).rejects.toThrow(
      PAYROLL_CREDIT_CARD_MESSAGE,
    );
  });

  it('validates amounts, percentages, duplicates and over-allocation', async () => {
    const f = makeService();
    const a = await addAccount(f, 'A', 'bank', 0);
    const b = await addAccount(f, 'B', 'bank', 0);
    const base: PayrollPlanInput = {
      name: 'P',
      netPaySen: 100_000,
      leftoverAccountId: null,
      goalAccountId: null,
      goalSen: null,
    };
    const save = (lines: PayrollLineInput[], over: Partial<PayrollPlanInput> = {}) =>
      f.service.savePlan(null, { ...base, ...over }, lines);

    await expect(save([], { name: '  ' })).rejects.toThrow('Give the plan a name');
    await expect(save([{ accountId: a.id, kind: 'fixed', amountSen: 0 }])).rejects.toThrow('greater than 0');
    await expect(save([{ accountId: a.id, kind: 'fixed', amountSen: 1.5 }])).rejects.toThrow('greater than 0');
    await expect(save([{ accountId: a.id, kind: 'percent', percentBp: 10_001 }])).rejects.toThrow('percentage');
    await expect(
      save([
        { accountId: a.id, kind: 'fixed', amountSen: 1 },
        { accountId: a.id, kind: 'fixed', amountSen: 2 },
      ]),
    ).rejects.toThrow('only once');
    await expect(
      save([
        { accountId: a.id, kind: 'percent', percentBp: 6000 },
        { accountId: b.id, kind: 'fixed', amountSen: 50_000 },
      ]),
    ).rejects.toThrow(PAYROLL_OVER_ALLOCATED_MESSAGE);
    await expect(save([], { goalSen: 10_000 })).rejects.toThrow('holds the goal');
  });

  it('promotes another plan when the active one is deleted', async () => {
    const f = makeService();
    const { plan } = await planOne(f);
    const second = await f.service.savePlan(
      null,
      { name: 'Second', netPaySen: 0, leftoverAccountId: null, goalAccountId: null, goalSen: null },
      [],
    );
    await f.service.deletePlan(plan.id);
    const { plans } = await f.service.overview();
    expect(plans.map((p) => [p.plan.id, p.plan.isActive])).toEqual([[second.id, true]]);
  });

  it('requires a signed-in user', async () => {
    const f = makeService({ signedIn: false });
    await expect(f.service.overview()).rejects.toThrow('not signed in');
  });
});

describe('PayrollService — payslip received', () => {
  it('credits every wallet by the split and stamps the plan', async () => {
    const f = makeService();
    const { plan } = await planOne(f);
    const now = new Date(2026, 10, 28, 9, 0);

    const { split } = await f.service.receivePayslip(plan.id, 353_500, now);
    expect(split.leftoverSen).toBe(37_450);
    expect(await balances(f)).toEqual({
      'Emergency savings': 322_100 + 106_050,
      Expense: 110_000,
      Food: 80_000,
      'Fun & Guilt-Free': 20_000,
      Cash: 37_450,
    });
    const { plans } = await f.service.overview();
    expect(plans[0]?.plan.lastRunAt).toBe(now.getTime());
    expect(plans[0]?.plan.lastNetPaySen).toBe(353_500);
  });

  it('splits the amount actually received, not the saved net pay', async () => {
    const f = makeService();
    const { plan } = await planOne(f);
    await f.service.receivePayslip(plan.id, 400_000);
    const b = await balances(f);
    expect(b['Emergency savings']).toBe(322_100 + 120_000);
    expect(b.Cash).toBe(400_000 - 120_000 - 110_000 - 80_000 - 20_000);
  });

  it('refuses a payslip smaller than the fixed lines, writing nothing', async () => {
    const f = makeService();
    const { plan } = await planOne(f);
    const before = await balances(f);
    await expect(f.service.receivePayslip(plan.id, 200_000)).rejects.toThrow(PAYROLL_OVER_ALLOCATED_MESSAGE);
    expect(await balances(f)).toEqual(before);
  });

  it('refuses a zero or fractional payslip', async () => {
    const f = makeService();
    const { plan } = await planOne(f);
    await expect(f.service.receivePayslip(plan.id, 0)).rejects.toThrow('net pay');
    await expect(f.service.receivePayslip(plan.id, 10.5)).rejects.toThrow('net pay');
  });
});
