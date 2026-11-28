/**
 * Plan 005 — ExpenseService (balance math, transactions, validation, scoping,
 * E7). Uses the better-sqlite3 harness + Drizzle repositories with a stubbed
 * CurrentUserSource. Covers, per plan §Tests:
 *  - create adjusts balance: cash −amount, credit +owed (to the sen)
 *  - edit of amount/account moves money correctly (old out, new in, across
 *    accounts, both sign directions, net delta on same account)
 *  - delete reverses the effect
 *  - transaction atomicity (a failing step rolls back EVERY write)
 *  - invalid input rejected (0/negative/3-decimals/unset account/bad date/
 *    oversize description)
 *  - month boundary (prev/next-month dates not in the list; 1st/last day in)
 *  - linked expense (commitment_payment_id) edit/delete blocked + no balance
 *    side effects
 *  - user scoping (A10) — another user can neither see nor mutate the row
 */
import { describe, expect, it } from '@jest/globals';
import {
  categories as categoriesTable,
  commitmentPayments,
  commitments,
  expenses as expensesTable,
  users,
  type Account,
  type Category,
  type Commitment,
  type CommitmentPayment,
  type Expense,
  type User,
} from '@/db/schema';
import { createMigratedTestDb, type TestDb } from '@/db/testing';
import { insertDefaultCategoriesIfEmpty } from '@/db/seed';
import { DrizzleAccountRepository } from '@/repositories/drizzle/accountRepository';
import { DrizzleCategoryRepository } from '@/repositories/drizzle/categoryRepository';
import { DrizzleExpenseRepository } from '@/repositories/drizzle/expenseRepository';
import type { CurrentUserSource } from '@/services/AccountService';
import { ExpenseService } from '@/services/ExpenseService';
import { EXPENSE_LINKED_READ_ONLY_MESSAGE, type ExpenseInput } from '@/repositories/types';

interface Fixture {
  test: TestDb;
  user: User;
  categories: Category[];
  cash: Account;
  credit: Account;
  accounts: DrizzleAccountRepository;
  repo: DrizzleExpenseRepository;
  service: ExpenseService;
}

/** Fresh migrated DB: one user, the 12 seeded categories, cash (RM1000) + credit card (owed RM500). */
async function makeFixture({ signedIn = true, user }: { signedIn?: boolean; user?: User } = {}): Promise<Fixture> {
  const test = createMigratedTestDb();
  test.db.insert(users).values({ email: 'owner@example.com', passwordHash: 'hash' }).run();
  const u = test.db.select().from(users).get() as User;
  await insertDefaultCategoriesIfEmpty(test.db);
  const categories = test.db.select().from(categoriesTable).all() as Category[];
  const accounts = new DrizzleAccountRepository(test.db as unknown as never);
  const cash = await accounts.create({ userId: u.id, name: 'Cash', type: 'cash', initialBalanceSen: 100000 });
  const credit = await accounts.create({ userId: u.id, name: 'Card', type: 'credit_card', initialBalanceSen: 50000 });
  const repo = new DrizzleExpenseRepository(test.db as unknown as never);
  const catRepo = new DrizzleCategoryRepository(test.db as unknown as never);
  const auth: CurrentUserSource = { currentUser: async () => (signedIn ? (user ?? u) : null) };
  return { test, user: u, categories, cash, credit, accounts, repo, service: new ExpenseService(repo, catRepo, auth) };
}

/** Minimal valid input; `over` patches win. */
function input(fixture: Fixture, over: Partial<ExpenseInput> = {}): ExpenseInput {
  return {
    amountSen: 1000,
    categoryId: fixture.categories[0]!.id,
    accountId: fixture.cash.id,
    date: '2026-09-05',
    ...over,
  };
}

async function balanceOf(fixture: Fixture, account: Account): Promise<number> {
  const row = await fixture.accounts.byId(fixture.user.id, account.id);
  if (!row) throw new Error('account vanished');
  return row.balanceSen;
}

describe('ExpenseService user resolution', () => {
  it('rejects every operation when not signed in', async () => {
    const fixture = await makeFixture({ signedIn: false });
    await expect(fixture.service.create(input(fixture))).rejects.toThrow('not signed in');
    await expect(fixture.service.edit(1, input(fixture))).rejects.toThrow('not signed in');
    await expect(fixture.service.delete(1)).rejects.toThrow('not signed in');
    await expect(fixture.service.listForMonth(2026, 9)).rejects.toThrow('not signed in');
    await expect(fixture.service.byId(1)).rejects.toThrow('not signed in');
  });
});

describe('ExpenseService.create — D1 balance adjustment', () => {
  it('debits a cash account to the sen', async () => {
    const fixture = await makeFixture();
    const expense = await fixture.service.create(input(fixture, { amountSen: 12345 }));
    expect(expense.userId).toBe(fixture.user.id);
    expect(expense.amountSen).toBe(12345);
    expect(expense.date).toBe('2026-09-05');
    expect(expense.accountId).toBe(fixture.cash.id);
    expect(expense.commitmentPaymentId).toBeNull();
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000 - 12345);
  });

  it('increases a credit card owed amount (sign convention flip)', async () => {
    const fixture = await makeFixture();
    await fixture.service.create(input(fixture, { amountSen: 9876, accountId: fixture.credit.id }));
    expect(await balanceOf(fixture, fixture.credit)).toBe(50000 + 9876);
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000); // untouched
  });

  it('stores a trimmed description, defaulting to empty', async () => {
    const fixture = await makeFixture();
    const withDesc = await fixture.service.create(input(fixture, { description: '  lunch with team  ' }));
    expect(withDesc.description).toBe('lunch with team');
    const without = await fixture.service.create(input(fixture));
    expect(without.description).toBe('');
  });
});

describe('ExpenseService.edit — deterministic balance deltas', () => {
  it('amount-only change nets the delta on the same account (no double adjustment)', async () => {
    const fixture = await makeFixture();
    const { id } = await fixture.service.create(input(fixture, { amountSen: 10000 }));
    expect(await balanceOf(fixture, fixture.cash)).toBe(90000);
    // 10000 → 25000: net −15000 → balance 75000. Neither −10000-then−25000 nor −25000 twice.
    await fixture.service.edit(id, input(fixture, { amountSen: 25000 }));
    expect(await balanceOf(fixture, fixture.cash)).toBe(75000);
  });

  it('moves money between accounts (cash → credit): old reversed, new applied', async () => {
    const fixture = await makeFixture();
    const { id } = await fixture.service.create(input(fixture, { amountSen: 5000 }));
    expect(await balanceOf(fixture, fixture.cash)).toBe(95000);
    await fixture.service.edit(id, input(fixture, { amountSen: 5000, accountId: fixture.credit.id }));
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000); // old effect removed
    expect(await balanceOf(fixture, fixture.credit)).toBe(55000); // new effect applied (+owed)
  });

  it('moves money the other way (credit → cash) with the sign flip', async () => {
    const fixture = await makeFixture();
    const { id } = await fixture.service.create(input(fixture, { amountSen: 7000, accountId: fixture.credit.id }));
    expect(await balanceOf(fixture, fixture.credit)).toBe(57000);
    await fixture.service.edit(id, input(fixture, { amountSen: 7000, accountId: fixture.cash.id }));
    expect(await balanceOf(fixture, fixture.credit)).toBe(50000); // owed reversed
    expect(await balanceOf(fixture, fixture.cash)).toBe(93000); // debited
  });

  it('amount + account in ONE edit adjusts both sides exactly once', async () => {
    const fixture = await makeFixture();
    const { id } = await fixture.service.create(input(fixture, { amountSen: 10000 }));
    expect(await balanceOf(fixture, fixture.cash)).toBe(90000);
    await fixture.service.edit(id, input(fixture, { amountSen: 30000, accountId: fixture.credit.id }));
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000);
    expect(await balanceOf(fixture, fixture.credit)).toBe(80000); // owe 30000 + initial 50000
  });

  it('keeps the SAME row id (edit never duplicates, PRD note 6)', async () => {
    const fixture = await makeFixture();
    const created = await fixture.service.create(input(fixture));
    const edited = await fixture.service.edit(created.id, input(fixture, { amountSen: 2500, date: '2026-09-12' }));
    expect(edited.id).toBe(created.id);
    const rows = await fixture.test.db.select().from(expensesTable).all();
    expect(rows).toHaveLength(1);

    // End-state equals a single corrected record on a fresh DB.
    const fresh = await makeFixture();
    await fresh.service.create(input(fresh, { amountSen: 2500, date: '2026-09-12' }));
    const rowA = fixture.test.db.select().from(expensesTable).all()[0]!;
    const rowB = fresh.test.db.select().from(expensesTable).all()[0]!;
    expect(rowA.amountSen).toBe(rowB.amountSen);
    expect(rowA.date).toBe(rowB.date);
    expect(rowA.categoryId).toBe(rowB.categoryId);
    expect(rowA.accountId).toBe(rowB.accountId);
    expect(await balanceOf(fixture, fixture.cash)).toBe(await balanceOf(fresh, fresh.cash));
  });

  it('chains multiple sequential edits to the same exact final balance', async () => {
    const fixture = await makeFixture();
    const { id } = await fixture.service.create(input(fixture, { amountSen: 1000 }));
    const e1 = await fixture.service.edit(id, input(fixture, { amountSen: 25000 }));
    const e2 = await fixture.service.edit(e1.id, input(fixture, { amountSen: 900, date: '2026-09-20' }));
    expect(e2.id).toBe(id);
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000 - 900);

    const fresh = await makeFixture();
    await fresh.service.create(input(fresh, { amountSen: 900, date: '2026-09-20' }));
    expect(await balanceOf(fresh, fresh.cash)).toBe(100000 - 900);
  });
});

describe('ExpenseService.delete — reverses the balance effect', () => {
  it('restores a cash balance exactly', async () => {
    const fixture = await makeFixture();
    const { id } = await fixture.service.create(input(fixture, { amountSen: 4321 }));
    expect(await balanceOf(fixture, fixture.cash)).toBe(95679);
    await fixture.service.delete(id);
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000);
  });

  it('restores a credit card owed amount exactly', async () => {
    const fixture = await makeFixture();
    const { id } = await fixture.service.create(input(fixture, { amountSen: 9876, accountId: fixture.credit.id }));
    expect(await balanceOf(fixture, fixture.credit)).toBe(59876);
    await fixture.service.delete(id);
    expect(await balanceOf(fixture, fixture.credit)).toBe(50000);
  });

  it('deleting the last expense reverts to the initial balance (no special case needed)', async () => {
    const fixture = await makeFixture();
    const a = await fixture.service.create(input(fixture, { amountSen: 100 }));
    const b = await fixture.service.create(input(fixture, { amountSen: 200 }));
    await fixture.service.delete(a.id);
    expect(await balanceOf(fixture, fixture.cash)).toBe(99800); // only a's 100 restored
    await fixture.service.delete(b.id);
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000);
  });
});

describe('ExpenseService.transaction atomicity', () => {
  it('a failing step rolls back EVERY statement (insert + balance adjust)', async () => {
    const fixture = await makeFixture();
    await expect(
      fixture.repo.transaction((tx) => {
        tx.insert({
          userId: fixture.user.id,
          amountSen: 5000,
          categoryId: fixture.categories[0]!.id,
          accountId: fixture.cash.id,
          date: '2026-09-01',
          description: '',
        });
        tx.adjustBalance(fixture.user.id, fixture.cash.id, -5000);
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(fixture.test.db.select().from(expensesTable).all()).toHaveLength(0);
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000);
  });

  it('rejects an unknown account before anything is written (friendly FK mapping)', async () => {
    const fixture = await makeFixture();
    await expect(fixture.service.create(input(fixture, { accountId: 99999 }))).rejects.toThrow('unknown account');
    expect(fixture.test.db.select().from(expensesTable).all()).toHaveLength(0);
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000);
  });

  it('rejects an unknown category (stale picker) before anything is written', async () => {
    const fixture = await makeFixture();
    await expect(fixture.service.create(input(fixture, { categoryId: 99999 }))).rejects.toThrow('unknown category');
    expect(fixture.test.db.select().from(expensesTable).all()).toHaveLength(0);
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000);
  });
});

describe('ExpenseService input validation (service boundary)', () => {
  it('rejects zero and negative amounts', async () => {
    const fixture = await makeFixture();
    await expect(fixture.service.create(input(fixture, { amountSen: 0 }))).rejects.toThrow('Amount must be greater than 0');
    await expect(fixture.service.create(input(fixture, { amountSen: -5 }))).rejects.toThrow('Amount must be greater than 0');
  });

  it('rejects non-integer sen (3-decimal amounts arrive as fractions)', async () => {
    const fixture = await makeFixture();
    await expect(fixture.service.create(input(fixture, { amountSen: 12.345 }))).rejects.toThrow('Amount must be whole sen');
  });

  it('requires an account (empty/unset account rejected)', async () => {
    const fixture = await makeFixture();
    await expect(
      fixture.service.create({ ...input(fixture), accountId: undefined as unknown as number }),
    ).rejects.toThrow('Account required');
  });

  it('rejects malformed and impossible dates', async () => {
    const fixture = await makeFixture();
    await expect(fixture.service.create(input(fixture, { date: '2026-13-01' }))).rejects.toThrow('Enter a real date');
    await expect(fixture.service.create(input(fixture, { date: '2026-02-30' }))).rejects.toThrow('Enter a real date');
    await expect(fixture.service.create(input(fixture, { date: '2026-9-1' }))).rejects.toThrow('YYYY-MM-DD');
  });

  it('caps the description at 200 characters', async () => {
    const fixture = await makeFixture();
    await expect(
      fixture.service.create(input(fixture, { description: 'x'.repeat(201) })),
    ).rejects.toThrow('Description must be 200 characters or fewer');
    const ok = await fixture.service.create(input(fixture, { description: 'x'.repeat(200) }));
    expect(ok.description).toHaveLength(200);
  });

  it('validates the month argument of listForMonth', async () => {
    const fixture = await makeFixture();
    await expect(fixture.service.listForMonth(2026, 0)).rejects.toThrow('invalid month');
    await expect(fixture.service.listForMonth(2026, 13)).rejects.toThrow('invalid month');
    await expect(fixture.service.listForMonth(2026, 1.5)).rejects.toThrow('invalid month');
  });
});

describe('ExpenseService.listForMonth — month boundaries', () => {
  it('includes 1st/last day, excludes previous/next month (test year: Sep 2026)', async () => {
    const fixture = await makeFixture();
    const prev = await fixture.service.create(input(fixture, { date: '2026-08-31' }));
    const first = await fixture.service.create(input(fixture, { date: '2026-09-01' }));
    const last = await fixture.service.create(input(fixture, { date: '2026-09-30' }));
    const next = await fixture.service.create(input(fixture, { date: '2026-10-01' }));

    const sep = await fixture.service.listForMonth(2026, 9);
    expect(sep.map((e) => e.id)).toEqual([last.id, first.id]); // newest first
    expect(sep.map((e) => e.id)).not.toContain(prev.id);
    expect(sep.map((e) => e.id)).not.toContain(next.id);

    expect((await fixture.service.listForMonth(2026, 8)).map((e) => e.id)).toEqual([prev.id]);
    expect((await fixture.service.listForMonth(2026, 10)).map((e) => e.id)).toEqual([next.id]);
  });
});

describe('ExpenseService E7 — linked expenses are read-only', () => {
  it('blocks edit AND delete (auto-created from a commitment payment), with no balance side effects', async () => {
    const fixture = await makeFixture();
    const [commitment] = (await (fixture.test.db
      .insert(commitments)
      .values({
        userId: fixture.user.id,
        name: 'Loan',
        type: 'other',
        totalSen: 100000,
        remainingSen: 90000,
        paymentSen: 10000,
        frequency: 'monthly',
        startDate: '2026-01-01',
        dueDate: '2026-09-01',
      })
      .returning() as unknown as Promise<Commitment[]>)) as Commitment[];
    const [payment] = (await (fixture.test.db
      .insert(commitmentPayments)
      .values({
        userId: fixture.user.id,
        commitmentId: commitment!.id,
        amountSen: 10000,
        dueDate: '2026-09-01',
        paidDate: '2026-09-01',
      })
      .returning() as unknown as Promise<CommitmentPayment[]>)) as CommitmentPayment[];
    const [linked] = (await (fixture.test.db
      .insert(expensesTable)
      .values({
        userId: fixture.user.id,
        amountSen: 10000,
        categoryId: fixture.categories[0]!.id,
        description: 'auto-created',
        date: '2026-09-05',
        accountId: fixture.cash.id,
        commitmentPaymentId: payment!.id,
      })
      .returning() as unknown as Promise<Expense[]>)) as Expense[];

    await expect(fixture.service.edit(linked!.id, input(fixture))).rejects.toThrow(
      EXPENSE_LINKED_READ_ONLY_MESSAGE,
    );
    await expect(fixture.service.delete(linked!.id)).rejects.toThrow(EXPENSE_LINKED_READ_ONLY_MESSAGE);

    // Blocked before any write: the row survives and no balance moved.
    expect(fixture.test.db.select().from(expensesTable).all()).toHaveLength(1);
    expect(await balanceOf(fixture, fixture.cash)).toBe(100000);

    // The row is still LISTED (it is a real expense — the UI shows the badge).
    const listed = await fixture.service.listForMonth(2026, 9);
    expect(listed.map((e) => e.id)).toContain(linked!.id);
  });
});

describe('ExpenseService.listFiltered/sumFiltered — plan 006 filter boundary', () => {
  it('rejects every filter op when not signed in', async () => {
    const fixture = await makeFixture({ signedIn: false });
    await expect(fixture.service.listFiltered({})).rejects.toThrow('not signed in');
    await expect(fixture.service.sumFiltered({})).rejects.toThrow('not signed in');
  });

  it('rejects an inverted custom range (from > to)', async () => {
    const fixture = await makeFixture();
    await expect(fixture.service.listFiltered({ from: '2026-09-30', to: '2026-09-01' })).rejects.toThrow(
      'From date must not be after To date',
    );
    await expect(fixture.service.sumFiltered({ from: '2026-09-30', to: '2026-09-01' })).rejects.toThrow(
      'From date must not be after To date',
    );
  });

  it('rejects malformed filters before they reach SQL', async () => {
    const fixture = await makeFixture();
    await expect(fixture.service.listFiltered({ from: '2026-13-01' })).rejects.toThrow('From must be a real date');
    await expect(fixture.service.listFiltered({ to: 'not-a-date' })).rejects.toThrow('To must be YYYY-MM-DD');
    await expect(fixture.service.listFiltered({ categoryId: 0 })).rejects.toThrow('Invalid category filter');
    await expect(fixture.service.listFiltered({ search: 'x'.repeat(201) })).rejects.toThrow(
      'Search must be 200 characters or fewer',
    );
    await expect(fixture.service.listFiltered({ limit: 0 })).rejects.toThrow();
    await expect(fixture.service.listFiltered({ offset: -1 })).rejects.toThrow('Invalid offset');
  });

  it('trims search and treats empty search as "no predicate"', async () => {
    const fixture = await makeFixture();
    await fixture.service.create(input(fixture, { description: '  Lunch run  ' }));
    const all = await fixture.service.listFiltered({ search: '' });
    expect(all).toHaveLength(1);
    const padded = await fixture.service.listFiltered({ search: '  lunch  ' });
    expect(padded).toHaveLength(1); // trimmed before LIKE
    const empty = await fixture.service.listFiltered({ search: '   ' });
    expect(empty).toHaveLength(1); // whitespace-only → no predicate
  });

  it('listFiltered + sumFiltered agree and delegate pagination', async () => {
    const fixture = await makeFixture();
    const a = await fixture.service.create(input(fixture, { amountSen: 1000, date: '2026-09-01' }));
    const b = await fixture.service.create(input(fixture, { amountSen: 2000, date: '2026-09-02' }));
    const c = await fixture.service.create(input(fixture, { amountSen: 3000, date: '2026-09-03' }));

    const totals = await fixture.service.sumFiltered({ from: '2026-09-01', to: '2026-09-30' });
    expect(totals).toEqual({ count: 3, totalSen: 6000 });

    const page1 = await fixture.service.listFiltered({ limit: 2, offset: 0 });
    expect(page1.map((e) => e.id)).toEqual([c.id, b.id]); // newest first
    const page2 = await fixture.service.listFiltered({ limit: 2, offset: 2 });
    expect(page2.map((e) => e.id)).toEqual([a.id]);
    // sum is pagination-blind — still the whole filtered set
    expect(await fixture.service.sumFiltered({ limit: 2, offset: 2 })).toEqual(totals);
  });
});

describe('ExpenseService user scoping (A10)', () => {
  it('another user can neither see nor mutate the row', async () => {
    const fixture = await makeFixture();
    const { id } = await fixture.service.create(input(fixture, { amountSen: 5000 }));

    // Second user in the SAME database (autoincrement ids must not collide).
    fixture.test.db.insert(users).values({ email: 'other@example.com', passwordHash: 'hash' }).run();
    const other = fixture.test.db.select().from(users).all().find((u) => u.email === 'other@example.com') as User;
    expect(other.id).not.toBe(fixture.user.id);
    const accounts2 = new DrizzleAccountRepository(fixture.test.db as unknown as never);
    await accounts2.create({ userId: other.id, name: 'Other cash', type: 'cash', initialBalanceSen: 0 });
    // Same repositories, but user-scoped by the OTHER user id (A10).
    const repo2 = new DrizzleExpenseRepository(fixture.test.db as unknown as never);
    const catRepo2 = new DrizzleCategoryRepository(fixture.test.db as unknown as never);
    const service2 = new ExpenseService(repo2, catRepo2, {
      currentUser: async () => other,
    });

    expect(await service2.byId(id)).toBeNull();
    expect(await service2.listForMonth(2026, 9)).toHaveLength(0);
    await expect(service2.edit(id, input(fixture))).rejects.toThrow('expense not found');
    await expect(service2.delete(id)).rejects.toThrow('expense not found');
    expect(await balanceOf(fixture, fixture.cash)).toBe(95000); // owner's balance untouched
  });
});

describe('ExpenseService installments (Wave 1B)', () => {
  it('creates an installment expense, adjusts credit balance by total payable, and stores installment record', async () => {
    const fixture = await makeFixture();
    // 120000 principal (RM1200), 12 months at 100 bp (1% per month = RM12/mo = RM144 total interest)
    // totalPayableSen = 120000 + 12 * 1200 = 134400 sen.
    const created = await fixture.service.create(
      input(fixture, {
        amountSen: 120000,
        accountId: fixture.credit.id,
        installment: {
          months: 12,
          monthlyRateBp: 100,
        },
      }),
    );

    expect(created.amountSen).toBe(134400);
    expect(await balanceOf(fixture, fixture.credit)).toBe(50000 + 134400);

    const inst = await fixture.service.getInstallment(created.id);
    expect(inst).not.toBeNull();
    expect(inst?.months).toBe(12);
    expect(inst?.monthlyRateBp).toBe(100);
    expect(inst?.principalSen).toBe(120000);
  });

  it('rejects installment plans on cash accounts', async () => {
    const fixture = await makeFixture();
    await expect(
      fixture.service.create(
        input(fixture, {
          amountSen: 50000,
          accountId: fixture.cash.id,
          installment: {
            months: 6,
            monthlyRateBp: 0,
          },
        }),
      ),
    ).rejects.toThrow('installments only allowed on credit accounts');
  });

  it('updates installment details and balance when edited with new installment params', async () => {
    const fixture = await makeFixture();
    const created = await fixture.service.create(
      input(fixture, {
        amountSen: 60000,
        accountId: fixture.credit.id,
        installment: { months: 6, monthlyRateBp: 0 },
      }),
    );
    expect(created.amountSen).toBe(60000);
    expect(await balanceOf(fixture, fixture.credit)).toBe(50000 + 60000);

    // Edit to 12 months with 50 bp
    // principal: 60000, interest: 60000 * 50 / 10000 = 300 sen/mo * 12 = 3600 sen => 63600 sen
    const updated = await fixture.service.edit(
      created.id,
      input(fixture, {
        amountSen: 60000,
        accountId: fixture.credit.id,
        installment: { months: 12, monthlyRateBp: 50 },
      }),
    );

    expect(updated.amountSen).toBe(63600);
    expect(await balanceOf(fixture, fixture.credit)).toBe(50000 + 63600);

    const inst = await fixture.service.getInstallment(created.id);
    expect(inst?.months).toBe(12);
    expect(inst?.monthlyRateBp).toBe(50);
  });

  it('cleans up installment row and adjusts balance when edited to non-installment', async () => {
    const fixture = await makeFixture();
    const created = await fixture.service.create(
      input(fixture, {
        amountSen: 10000,
        accountId: fixture.credit.id,
        installment: { months: 3, monthlyRateBp: 100 },
      }),
    );
    const instBefore = await fixture.service.getInstallment(created.id);
    expect(instBefore).not.toBeNull();

    // Edit to non-installment with plain amount 10000
    const updated = await fixture.service.edit(
      created.id,
      input(fixture, {
        amountSen: 10000,
        accountId: fixture.credit.id,
      }),
    );
    expect(updated.amountSen).toBe(10000);
    expect(await balanceOf(fixture, fixture.credit)).toBe(50000 + 10000);

    const instAfter = await fixture.service.getInstallment(created.id);
    expect(instAfter).toBeNull();
  });

  it('deletes installment row and reverses balance when deleted', async () => {
    const fixture = await makeFixture();
    const created = await fixture.service.create(
      input(fixture, {
        amountSen: 30000,
        accountId: fixture.credit.id,
        installment: { months: 3, monthlyRateBp: 100 },
      }),
    );
    expect(await fixture.service.getInstallment(created.id)).not.toBeNull();

    await fixture.service.delete(created.id);

    expect(await fixture.service.getInstallment(created.id)).toBeNull();
    expect(await balanceOf(fixture, fixture.credit)).toBe(50000);
  });
});

describe('ExpenseService payment method & statement cutoff commitment linking', () => {
  it('Others does not create or link any commitment, only deducts wallet balance', async () => {
    const fixture = await makeFixture();
    const initialCash = await balanceOf(fixture, fixture.cash);

    const expense = await fixture.service.create(
      input(fixture, {
        amountSen: 5000,
        paymentMethod: 'Others',
        date: '2026-10-15',
      }),
    );

    expect(expense.paymentMethod).toBe('Others');
    expect(expense.linkedCommitmentId).toBeNull();
    expect(await balanceOf(fixture, fixture.cash)).toBe(initialCash - 5000);

    const allCommitments = fixture.test.db.select().from(commitments).all();
    expect(allCommitments).toHaveLength(0);
  });

  it('SPL before 21st auto-creates SPL-Oct commitment and deducts wallet balance', async () => {
    const fixture = await makeFixture();
    const initialCash = await balanceOf(fixture, fixture.cash);

    const expense = await fixture.service.create(
      input(fixture, {
        amountSen: 7500,
        paymentMethod: 'SPL',
        date: '2026-10-18',
      }),
    );

    expect(expense.paymentMethod).toBe('SPL');
    expect(expense.linkedCommitmentId).not.toBeNull();
    expect(await balanceOf(fixture, fixture.cash)).toBe(initialCash - 7500);

    const allCommitments = fixture.test.db.select().from(commitments).all();
    expect(allCommitments).toHaveLength(1);
    const comm = allCommitments[0]!;
    expect(comm.id).toBe(expense.linkedCommitmentId);
    expect(comm.name).toBe('SPL-Oct');
    expect(comm.type).toBe('bnpl');
    expect(comm.frequency).toBe('one_time');
    expect(comm.totalSen).toBe(7500);
    expect(comm.remainingSen).toBe(7500);
    expect(comm.paymentSen).toBe(7500);
    expect(comm.dueDate).toBe('2026-11-10');
  });

  it('SPL on or after 21st rolls to next month SPL-Nov commitment', async () => {
    const fixture = await makeFixture();
    const expense = await fixture.service.create(
      input(fixture, {
        amountSen: 3200,
        paymentMethod: 'SPL',
        date: '2026-10-21',
      }),
    );

    expect(expense.linkedCommitmentId).not.toBeNull();
    const comm = fixture.test.db
      .select()
      .from(commitments)
      .where(commitments.id.getSQL().mapWith(Number))
      .all()[0]!;
    expect(comm.name).toBe('SPL-Nov');
    expect(comm.dueDate).toBe('2026-12-10');
    expect(comm.paymentSen).toBe(3200);
  });

  it('Maybank CC creates MaybankCC-<MMM> commitment with type credit_card', async () => {
    const fixture = await makeFixture();
    const expense = await fixture.service.create(
      input(fixture, {
        amountSen: 12000,
        paymentMethod: 'Maybank CC',
        date: '2026-10-10',
      }),
    );

    const comm = fixture.test.db.select().from(commitments).all()[0]!;
    expect(comm.name).toBe('MaybankCC-Oct');
    expect(comm.type).toBe('credit_card');
    expect(comm.paymentSen).toBe(12000);
  });

  it('second expense in the same cycle increments existing commitment', async () => {
    const fixture = await makeFixture();
    const exp1 = await fixture.service.create(
      input(fixture, {
        amountSen: 4000,
        paymentMethod: 'SPL',
        date: '2026-10-05',
      }),
    );
    const exp2 = await fixture.service.create(
      input(fixture, {
        amountSen: 6000,
        paymentMethod: 'SPL',
        date: '2026-10-19',
      }),
    );

    expect(exp1.linkedCommitmentId).toBe(exp2.linkedCommitmentId);

    const allCommitments = fixture.test.db.select().from(commitments).all();
    expect(allCommitments).toHaveLength(1);
    const comm = allCommitments[0]!;
    expect(comm.totalSen).toBe(10000);
    expect(comm.remainingSen).toBe(10000);
    expect(comm.paymentSen).toBe(10000);
  });

  it('deleting an expense decrements the linked commitment', async () => {
    const fixture = await makeFixture();
    const exp = await fixture.service.create(
      input(fixture, {
        amountSen: 8000,
        paymentMethod: 'SPL',
        date: '2026-10-10',
      }),
    );

    let comm = fixture.test.db.select().from(commitments).all()[0]!;
    expect(comm.paymentSen).toBe(8000);

    await fixture.service.delete(exp.id);

    comm = fixture.test.db.select().from(commitments).all()[0]!;
    expect(comm.paymentSen).toBe(0);
    expect(comm.remainingSen).toBe(0);
    expect(comm.totalSen).toBe(0);
  });

  it('editing expense amount adjusts the linked commitment delta', async () => {
    const fixture = await makeFixture();
    const exp = await fixture.service.create(
      input(fixture, {
        amountSen: 5000,
        paymentMethod: 'SPL',
        date: '2026-10-10',
      }),
    );

    await fixture.service.edit(
      exp.id,
      input(fixture, {
        amountSen: 9000,
        paymentMethod: 'SPL',
        date: '2026-10-10',
      }),
    );

    const comm = fixture.test.db.select().from(commitments).all()[0]!;
    expect(comm.paymentSen).toBe(9000);
    expect(comm.totalSen).toBe(9000);
  });

  it('editing expense across cutoff moves commitment allocation', async () => {
    const fixture = await makeFixture();
    const exp = await fixture.service.create(
      input(fixture, {
        amountSen: 5000,
        paymentMethod: 'SPL',
        date: '2026-10-10', // SPL-Oct
      }),
    );

    // Edit date to 2026-10-25 -> rolls to SPL-Nov
    await fixture.service.edit(
      exp.id,
      input(fixture, {
        amountSen: 5000,
        paymentMethod: 'SPL',
        date: '2026-10-25',
      }),
    );

    const all = fixture.test.db.select().from(commitments).all();
    const oct = all.find((c) => c.name === 'SPL-Oct')!;
    const nov = all.find((c) => c.name === 'SPL-Nov')!;

    expect(oct.paymentSen).toBe(0);
    expect(nov.paymentSen).toBe(5000);
  });

  it('does not route to a statement commitment on a credit account that has its own billing cycle', async () => {
    const fixture = await makeFixture();
    const spl = await fixture.accounts.create({
      userId: fixture.user.id,
      name: 'SPayLater',
      type: 'paylater',
      initialBalanceSen: 0,
      statementDay: 20,
      dueDay: 30,
    });
    const exp = await fixture.service.create(
      input(fixture, { amountSen: 5000, accountId: spl.id, paymentMethod: 'SPL', date: '2026-10-10' }),
    );
    expect(exp.linkedCommitmentId).toBeNull();
    expect(fixture.test.db.select().from(commitments).all()).toHaveLength(0);
    // The purchase still raises the pay-later amount owed (the bill path).
    expect(await balanceOf(fixture, spl)).toBe(5000);
  });

  it('editing an SPL expense onto a billed credit account releases its statement commitment', async () => {
    const fixture = await makeFixture();
    const spl = await fixture.accounts.create({
      userId: fixture.user.id,
      name: 'SPayLater',
      type: 'paylater',
      initialBalanceSen: 0,
      statementDay: 20,
      dueDay: 30,
    });
    const exp = await fixture.service.create(
      input(fixture, { amountSen: 5000, paymentMethod: 'SPL', date: '2026-10-10' }),
    );
    expect(exp.linkedCommitmentId).not.toBeNull();

    const edited = await fixture.service.edit(
      exp.id,
      input(fixture, { amountSen: 5000, accountId: spl.id, paymentMethod: 'SPL', date: '2026-10-10' }),
    );
    expect(edited.linkedCommitmentId).toBeNull();
    const oct = fixture.test.db.select().from(commitments).all().find((c) => c.name === 'SPL-Oct')!;
    expect(oct.paymentSen).toBe(0);
  });
});