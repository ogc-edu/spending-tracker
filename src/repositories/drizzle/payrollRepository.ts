/**
 * Drizzle PayrollRepository — paycheck plans, their lines, and applying a
 * payslip. Compatible with both the app's expo-sqlite AppDatabase and the
 * Node harness (reads are awaited; a plain value awaits fine).
 *
 * EVERY MULTI-WRITE IS A SYNCHRONOUS TRANSACTION, for the same reason as
 * DrizzleExpenseRepository's: drizzle 0.45's expo-sqlite `transaction(fn)`
 * runs `begin → fn → commit` without awaiting the callback, so an async
 * callback would commit before its writes landed. A plan and its lines are
 * saved as one unit, and a payslip credits every account plus stamps the plan
 * as one unit — a half-applied payslip is not reachable.
 *
 * No money math here: the service computes the credits with the engine and
 * hands them over. All queries are user-scoped (A10).
 */
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import {
  accounts,
  payrollAllocations,
  payrollPlans,
  type Account,
  type PayrollAllocation,
  type PayrollPlan,
} from '@/db/schema';
import type { PayrollLineInput, PayrollPlanInput, PayrollRepository } from '../types';

type AnyDb = BaseSQLiteDatabase<'sync' | 'async', unknown, typeof import('@/db/schema')>;
type AnyTx = Parameters<Parameters<AnyDb['transaction']>[0]>[0];

export class DrizzlePayrollRepository implements PayrollRepository {
  constructor(private readonly db: AnyDb) {}

  private syncTx<T>(fn: (tx: AnyTx) => T): T {
    const db = this.db as unknown as { transaction(fn: (tx: AnyTx) => T): T };
    return db.transaction(fn);
  }

  async listPlans(userId: number): Promise<PayrollPlan[]> {
    return (await this.db
      .select()
      .from(payrollPlans)
      .where(eq(payrollPlans.userId, userId))
      .orderBy(asc(payrollPlans.id))) as unknown as PayrollPlan[];
  }

  async planById(userId: number, planId: number): Promise<PayrollPlan | null> {
    const rows = (await this.db
      .select()
      .from(payrollPlans)
      .where(and(eq(payrollPlans.userId, userId), eq(payrollPlans.id, planId)))) as unknown as PayrollPlan[];
    return rows[0] ?? null;
  }

  async lines(userId: number, planId: number): Promise<PayrollAllocation[]> {
    return (await this.db
      .select()
      .from(payrollAllocations)
      .where(and(eq(payrollAllocations.userId, userId), eq(payrollAllocations.planId, planId)))
      .orderBy(asc(payrollAllocations.position), asc(payrollAllocations.id))) as unknown as PayrollAllocation[];
  }

  private writeLines(tx: AnyTx, userId: number, planId: number, lines: readonly PayrollLineInput[], now: number) {
    tx.delete(payrollAllocations)
      .where(and(eq(payrollAllocations.userId, userId), eq(payrollAllocations.planId, planId)))
      .run();
    lines.forEach((line, position) => {
      tx.insert(payrollAllocations)
        .values({
          userId,
          planId,
          accountId: line.accountId,
          kind: line.kind,
          amountSen: line.kind === 'fixed' ? line.amountSen : 0,
          percentBp: line.kind === 'percent' ? line.percentBp : null,
          position,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    });
  }

  async createPlan(
    userId: number,
    input: PayrollPlanInput,
    lines: readonly PayrollLineInput[],
  ): Promise<PayrollPlan> {
    const now = Date.now();
    return this.syncTx((tx) => {
      const hasActive =
        (tx
          .select({ id: payrollPlans.id })
          .from(payrollPlans)
          .where(and(eq(payrollPlans.userId, userId), eq(payrollPlans.isActive, true)))
          .all() as unknown[]).length > 0;
      const rows = tx
        .insert(payrollPlans)
        .values({
          userId,
          name: input.name,
          netPaySen: input.netPaySen,
          leftoverAccountId: input.leftoverAccountId,
          goalAccountId: input.goalAccountId,
          goalSen: input.goalSen,
          // The first plan becomes active, so "Payslip received" works right away.
          isActive: !hasActive,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .all() as unknown as PayrollPlan[];
      const plan = rows[0];
      if (!plan) throw new Error('Plan write failed');
      this.writeLines(tx, userId, plan.id, lines, now);
      return plan;
    });
  }

  async updatePlan(
    userId: number,
    planId: number,
    input: PayrollPlanInput,
    lines: readonly PayrollLineInput[],
  ): Promise<PayrollPlan> {
    const now = Date.now();
    return this.syncTx((tx) => {
      const rows = tx
        .update(payrollPlans)
        .set({
          name: input.name,
          netPaySen: input.netPaySen,
          leftoverAccountId: input.leftoverAccountId,
          goalAccountId: input.goalAccountId,
          goalSen: input.goalSen,
          updatedAt: now,
        })
        .where(and(eq(payrollPlans.userId, userId), eq(payrollPlans.id, planId)))
        .returning()
        .all() as unknown as PayrollPlan[];
      const plan = rows[0];
      if (!plan) throw new Error('Plan not found');
      this.writeLines(tx, userId, planId, lines, now);
      return plan;
    });
  }

  async deletePlan(userId: number, planId: number): Promise<void> {
    // Lines go with it (FK cascade).
    await this.db
      .delete(payrollPlans)
      .where(and(eq(payrollPlans.userId, userId), eq(payrollPlans.id, planId)));
  }

  async setActive(userId: number, planId: number): Promise<void> {
    const now = Date.now();
    this.syncTx((tx) => {
      const found = tx
        .update(payrollPlans)
        .set({ isActive: true, updatedAt: now })
        .where(and(eq(payrollPlans.userId, userId), eq(payrollPlans.id, planId)))
        .returning({ id: payrollPlans.id })
        .all() as unknown[];
      if (found.length === 0) throw new Error('Plan not found');
      tx.update(payrollPlans)
        .set({ isActive: false, updatedAt: now })
        .where(and(eq(payrollPlans.userId, userId), ne(payrollPlans.id, planId)))
        .run();
    });
  }

  /**
   * Credit each account by its amount and stamp the plan — one transaction,
   * all or nothing. Returns the credited accounts as they now stand.
   */
  async applyPayslip(
    userId: number,
    planId: number,
    credits: readonly { accountId: number; amountSen: number }[],
    netPaySen: number,
    runAt: number,
  ): Promise<Account[]> {
    return this.syncTx((tx) => {
      for (const credit of credits) {
        const updated = tx
          .update(accounts)
          .set({
            // balance_sen = balance_sen + amount (single statement — atomic)
            balanceSen: sql`${accounts.balanceSen} + ${credit.amountSen}`,
            updatedAt: runAt,
          })
          .where(and(eq(accounts.id, credit.accountId), eq(accounts.userId, userId)))
          .returning({ id: accounts.id })
          .all() as unknown[];
        // A vanished account must abort the whole payslip, not skip silently.
        if (updated.length === 0) throw new Error('Account not found');
      }

      const stamped = tx
        .update(payrollPlans)
        .set({ lastRunAt: runAt, lastNetPaySen: netPaySen, updatedAt: runAt })
        .where(and(eq(payrollPlans.userId, userId), eq(payrollPlans.id, planId)))
        .returning({ id: payrollPlans.id })
        .all() as unknown[];
      if (stamped.length === 0) throw new Error('Plan not found');

      if (credits.length === 0) return [];
      return tx
        .select()
        .from(accounts)
        .where(
          and(
            eq(accounts.userId, userId),
            inArray(
              accounts.id,
              credits.map((c) => c.accountId),
            ),
          ),
        )
        .all() as unknown as Account[];
    });
  }
}
