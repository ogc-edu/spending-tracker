/**
 * Drizzle PayrollRepository against the better-sqlite3 harness. Covers: a plan
 * and its lines saved as one unit, line replacement on update, exactly one
 * active plan, the FK cascades (account → line, plan → lines), user scoping,
 * and the payslip transaction — every account credited, the plan stamped, and
 * a full rollback (no partial credit) when anything inside it fails.
 */
import { describe, expect, it } from '@jest/globals';
import { payrollAllocations, users } from '@/db/schema';
import { createMigratedTestDb, type TestDb } from '@/db/testing';
import { DrizzleAccountRepository } from '@/repositories/drizzle/accountRepository';
import { DrizzlePayrollRepository } from '@/repositories/drizzle/payrollRepository';
import type { PayrollPlanInput } from '@/repositories/types';
import type { Account } from '@/db/schema';

interface Fixture {
  test: TestDb;
  userId: number;
  otherUserId: number;
  accounts: DrizzleAccountRepository;
  payroll: DrizzlePayrollRepository;
}

function fixture(): Fixture {
  const test = createMigratedTestDb();
  const userId = Number(
    test.db.insert(users).values({ email: 'owner@example.com', passwordHash: 'h' }).run().lastInsertRowid,
  );
  const otherUserId = Number(
    test.db.insert(users).values({ email: 'other@example.com', passwordHash: 'h' }).run().lastInsertRowid,
  );
  return {
    test,
    userId,
    otherUserId,
    accounts: new DrizzleAccountRepository(test.db as unknown as never),
    payroll: new DrizzlePayrollRepository(test.db as unknown as never),
  };
}

const account = (f: Fixture, userId: number, name: string, balanceSen: number): Promise<Account> =>
  f.accounts.create({ userId, name, type: 'bank', initialBalanceSen: balanceSen });

const planInput = (over: Partial<PayrollPlanInput> = {}): PayrollPlanInput => ({
  name: 'Plan',
  netPaySen: 300_000,
  leftoverAccountId: null,
  goalAccountId: null,
  goalSen: null,
  ...over,
});

describe('PayrollRepository — plans', () => {
  it('creates a plan with its lines, the first one active', async () => {
    const f = fixture();
    const food = await account(f, f.userId, 'Food', 0);
    const ef = await account(f, f.userId, 'Emergency', 0);
    const first = await f.payroll.createPlan(f.userId, planInput({ name: 'A' }), [
      { accountId: ef.id, kind: 'percent', percentBp: 3000 },
      { accountId: food.id, kind: 'fixed', amountSen: 80_000 },
    ]);
    const second = await f.payroll.createPlan(f.userId, planInput({ name: 'B' }), []);

    expect(first.isActive).toBe(true);
    expect(second.isActive).toBe(false);
    const lines = await f.payroll.lines(f.userId, first.id);
    expect(lines.map((l) => [l.accountId, l.kind, l.amountSen, l.percentBp, l.position])).toEqual([
      [ef.id, 'percent', 0, 3000, 0],
      [food.id, 'fixed', 80_000, null, 1],
    ]);
  });

  it('replaces lines on update', async () => {
    const f = fixture();
    const food = await account(f, f.userId, 'Food', 0);
    const cash = await account(f, f.userId, 'Cash', 0);
    const plan = await f.payroll.createPlan(f.userId, planInput(), [
      { accountId: food.id, kind: 'fixed', amountSen: 80_000 },
    ]);
    const updated = await f.payroll.updatePlan(f.userId, plan.id, planInput({ name: 'Renamed' }), [
      { accountId: cash.id, kind: 'fixed', amountSen: 10_000 },
    ]);
    expect(updated.name).toBe('Renamed');
    const lines = await f.payroll.lines(f.userId, plan.id);
    expect(lines.map((l) => l.accountId)).toEqual([cash.id]);
  });

  it('keeps exactly one plan active', async () => {
    const f = fixture();
    const a = await f.payroll.createPlan(f.userId, planInput({ name: 'A' }), []);
    const b = await f.payroll.createPlan(f.userId, planInput({ name: 'B' }), []);
    await f.payroll.setActive(f.userId, b.id);
    const plans = await f.payroll.listPlans(f.userId);
    expect(plans.find((p) => p.id === a.id)?.isActive).toBe(false);
    expect(plans.find((p) => p.id === b.id)?.isActive).toBe(true);
  });

  it('cannot update or activate another user\'s plan', async () => {
    const f = fixture();
    const theirs = await f.payroll.createPlan(f.otherUserId, planInput({ name: 'Theirs' }), []);
    await expect(f.payroll.updatePlan(f.userId, theirs.id, planInput(), [])).rejects.toThrow('Plan not found');
    await expect(f.payroll.setActive(f.userId, theirs.id)).rejects.toThrow('Plan not found');
    expect(await f.payroll.listPlans(f.userId)).toEqual([]);
  });

  it('drops a line when its account is deleted, and all lines with the plan', async () => {
    const f = fixture();
    const food = await account(f, f.userId, 'Food', 0);
    const cash = await account(f, f.userId, 'Cash', 0);
    const plan = await f.payroll.createPlan(f.userId, planInput({ leftoverAccountId: cash.id }), [
      { accountId: food.id, kind: 'fixed', amountSen: 1_000 },
      { accountId: cash.id, kind: 'fixed', amountSen: 1_000 },
    ]);
    await f.accounts.delete(f.userId, cash.id);
    expect((await f.payroll.lines(f.userId, plan.id)).map((l) => l.accountId)).toEqual([food.id]);
    expect((await f.payroll.planById(f.userId, plan.id))?.leftoverAccountId).toBeNull();

    await f.payroll.deletePlan(f.userId, plan.id);
    expect(f.test.db.select().from(payrollAllocations).all()).toEqual([]);
  });
});

describe('PayrollRepository — applying a payslip', () => {
  it('credits every account and stamps the plan', async () => {
    const f = fixture();
    const food = await account(f, f.userId, 'Food', 5_000);
    const cash = await account(f, f.userId, 'Cash', 0);
    const plan = await f.payroll.createPlan(f.userId, planInput(), []);

    const credited = await f.payroll.applyPayslip(
      f.userId,
      plan.id,
      [
        { accountId: food.id, amountSen: 80_000 },
        { accountId: cash.id, amountSen: 20_000 },
      ],
      100_000,
      42,
    );
    expect(credited.map((a) => [a.name, a.balanceSen]).sort()).toEqual([
      ['Cash', 20_000],
      ['Food', 85_000],
    ]);
    const stamped = await f.payroll.planById(f.userId, plan.id);
    expect(stamped?.lastRunAt).toBe(42);
    expect(stamped?.lastNetPaySen).toBe(100_000);
  });

  it('rolls back every credit when an account is missing', async () => {
    const f = fixture();
    const food = await account(f, f.userId, 'Food', 5_000);
    const theirs = await account(f, f.otherUserId, 'Theirs', 0);
    const plan = await f.payroll.createPlan(f.userId, planInput(), []);

    await expect(
      f.payroll.applyPayslip(
        f.userId,
        plan.id,
        [
          { accountId: food.id, amountSen: 80_000 },
          { accountId: theirs.id, amountSen: 20_000 }, // not this user's
        ],
        100_000,
        1,
      ),
    ).rejects.toThrow('Account not found');

    expect((await f.accounts.byId(f.userId, food.id))?.balanceSen).toBe(5_000);
    expect((await f.accounts.byId(f.otherUserId, theirs.id))?.balanceSen).toBe(0);
    expect((await f.payroll.planById(f.userId, plan.id))?.lastRunAt).toBeNull();
  });

  it('rolls back the credits when the plan stamp fails', async () => {
    const f = fixture();
    const food = await account(f, f.userId, 'Food', 5_000);
    await expect(
      f.payroll.applyPayslip(f.userId, 9_999, [{ accountId: food.id, amountSen: 80_000 }], 80_000, 1),
    ).rejects.toThrow('Plan not found');
    expect((await f.accounts.byId(f.userId, food.id))?.balanceSen).toBe(5_000);
  });
});
