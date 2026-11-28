/**
 * Default accounts and initial expenses seed.
 *
 * Configures the user's initial wallet state:
 * - Investment: RM 1,600.00 (160,000 sen)
 * - Food: RM 800.00 (80,000 sen)
 * - Savings: RM 3,221.00 (322,100 sen)
 *   Calculated as: 6,421 - food (800) - investment (1,600) - expense (600 + 200) = 3,221
 * - Two initial expenses: RM 600.00 and RM 200.00
 *
 * ONCE PER USER: runs at every app boot but only seeds users whose
 * `users.accounts_seeded_at` is NULL, then stamps them. Having zero accounts
 * is NOT a reason to seed — a user who deleted every wallet must not get the
 * defaults (or the seed expenses) back. Balances are mutated by
 * expenses/payroll/commitments afterwards; never touch live accounts here.
 * Migration 0006 stamps every user that existed before the marker, so an
 * upgrade never re-seeds anyone.
 */
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { and, eq, isNull } from 'drizzle-orm';
import { accounts, categories, expenses, users } from './schema';
import { toLocalDateString } from '@/utils/dates';

type AnyDb = BaseSQLiteDatabase<'sync' | 'async', unknown, typeof import('./schema')>;

export const DEFAULT_ACCOUNTS = [
  { name: 'Savings', type: 'bank' as const, balanceSen: 322_100 },
  { name: 'Investment', type: 'bank' as const, balanceSen: 160_000 },
  { name: 'Food', type: 'cash' as const, balanceSen: 80_000 },
];

export async function seedDefaultAccounts(db: AnyDb): Promise<void> {
  // Only users never seeded before (new local profiles, or the first-launch default user).
  const userRows = await db
    .select({ id: users.id })
    .from(users)
    .where(isNull(users.accountsSeededAt));

  if (userRows.length === 0) {
    return;
  }

  for (const user of userRows) {
    const userId = user.id;

    // Defensive: an unstamped user who already has accounts (e.g. a seed
    // interrupted mid-way) is live — stamp them and never add defaults.
    const existing = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.userId, userId))
      .limit(1);
    if (existing.length > 0) {
      await markSeeded(db, userId);
      continue;
    }

    let savingsAccountId: number | null = null;

    for (const target of DEFAULT_ACCOUNTS) {
      await db.insert(accounts).values({
        userId,
        name: target.name,
        type: target.type,
        balanceSen: target.balanceSen,
      });

      const inserted = await db
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(accounts.userId, userId), eq(accounts.name, target.name)))
        .limit(1);

      if (target.name === 'Savings' && inserted.length > 0) {
        savingsAccountId = inserted[0].id;
      }
    }

    // Seed the two expenses (RM600 + RM200) if not already present
    const has600 = await db
      .select({ id: expenses.id })
      .from(expenses)
      .where(and(eq(expenses.userId, userId), eq(expenses.amountSen, 60_000)))
      .limit(1);

    const has200 = await db
      .select({ id: expenses.id })
      .from(expenses)
      .where(and(eq(expenses.userId, userId), eq(expenses.amountSen, 20_000)))
      .limit(1);

    const today = toLocalDateString(new Date());
    const catRows = await db.select({ id: categories.id, name: categories.name }).from(categories).limit(12);
    const billsCat = catRows.find((c) => c.name.toLowerCase() === 'bills') ?? catRows[0];
    const otherCat = catRows.find((c) => c.name.toLowerCase() === 'other') ?? catRows[0];

    if (has600.length === 0 && billsCat) {
      await db.insert(expenses).values({
        userId,
        amountSen: 60_000,
        categoryId: billsCat.id,
        description: 'Expense',
        date: today,
        accountId: savingsAccountId,
      });
    }

    if (has200.length === 0 && otherCat) {
      await db.insert(expenses).values({
        userId,
        amountSen: 20_000,
        categoryId: otherCat.id,
        description: 'Expense',
        date: today,
        accountId: savingsAccountId,
      });
    }

    await markSeeded(db, userId);
  }
}

async function markSeeded(db: AnyDb, userId: number): Promise<void> {
  await db.update(users).set({ accountsSeededAt: Date.now() }).where(eq(users.id, userId));
}
