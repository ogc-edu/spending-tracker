/**
 * Drizzle schema — single source of truth (ARCHITECTURE §4, plan 002).
 *
 * Conventions:
 * - Money is integer sen everywhere (`*_sen` columns) — never floats.
 * - Timestamps are integer unix milliseconds (Date.now()).
 * - `expenses.date` / commitment dates are TEXT `YYYY-MM-DD` (local calendar;
 *   month/year are derived in the engine, feature 009).
 * - All financial tables carry a `user_id` FK + index (A10 user scoping);
 *   `categories` is global (no user_id).
 * - This module imports ONLY `drizzle-orm/sqlite-core` so the Node-side Jest
 *   harness (better-sqlite3) can load it without expo-sqlite (plan 002 §Node harness).
 */

import {
  index,
  integer,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core';

/** Users — local accounts. Seeded default user lands in feature 003 (needs the Argon2 hasher). */
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /**
   * UNIQUE + COLLATE NOCASE: case-insensitive email identity.
   * Drizzle's sqlite builder has no `collate()` — the COLLATE NOCASE clause is
   * applied to this column in the committed generated migration (drizzle/0000_*.sql).
   */
  email: text('email').notNull().unique(),
  /** Argon2id encoded string (feature 003). */
  passwordHash: text('password_hash').notNull(),
  /**
   * Epoch ms when the default wallets were seeded for this user (NULL = not
   * yet). seedDefaultAccounts seeds only NULL users and stamps them, so
   * deleting every wallet never brings the defaults back. Migration 0006
   * stamps every pre-existing user so an upgrade never re-seeds.
   */
  accountsSeededAt: integer('accounts_seeded_at'),
  createdAt: integer('created_at')
    .notNull()
    .$defaultFn(() => Date.now()),
});

export const categories = sqliteTable('categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  icon: text('icon').notNull(),
  /** 'expense' | 'income' — all 12 seeds are 'expense'; validation lives in services (004+). */
  type: text('type').notNull().default('expense'),
  createdAt: integer('created_at')
    .notNull()
    .$defaultFn(() => Date.now()),
});

export const accounts = sqliteTable(
  'accounts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    name: text('name').notNull(),
    /** 'cash' | 'bank' | 'ewallet' | 'credit_card' | 'paylater'. */
    type: text('type').notNull(),
    /** Credit-card / paylater balance_sen = amount owed (positive), counted negatively in "available". */
    balanceSen: integer('balance_sen').notNull().default(0),
    /** Statement close day of month (1..31, clamped). Credit accounts only. */
    statementDay: integer('statement_day'),
    /** Due day of month (1..31, clamped). Credit accounts only. */
    dueDay: integer('due_day'),
    /** Opening amount owed when the credit account was created. */
    openingOwedSen: integer('opening_owed_sen').notNull().default(0),
    createdAt: integer('created_at')
      .notNull()
      .$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at')
      .notNull()
      .$defaultFn(() => Date.now()),
  },
  (t) => [index('accounts_user_id_idx').on(t.userId)],
);

export const commitments = sqliteTable(
  'commitments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    name: text('name').notNull(),
    /** 'credit_card' | 'installment' | 'bnpl' | 'bill' | 'subscription' | 'rent' | 'phone' | 'owed' | 'other' (COM-1). */
    type: text('type').notNull(),
    /** NULL = ongoing recurring (rent/subscription); set = fixed installments. */
    totalSen: integer('total_sen'),
    remainingSen: integer('remaining_sen').notNull(),
    paymentSen: integer('payment_sen').notNull(),
    /** 'monthly' | 'one_time'. */
    frequency: text('frequency').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date'),
    dueDate: text('due_date').notNull(),
    /** 'active' | 'completed' | 'cancelled'. */
    status: text('status').notNull().default('active'),
    /** Soft-delete (C1, plan 008): NULL = not archived. */
    archivedAt: integer('archived_at'),
    createdAt: integer('created_at')
      .notNull()
      .$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at')
      .notNull()
      .$defaultFn(() => Date.now()),
  },
  (t) => [
    index('commitments_user_id_idx').on(t.userId),
    index('commitments_status_idx').on(t.status),
  ],
);

/** Stores only PAID records (A3); the pending schedule is derived, not materialized. */
export const commitmentPayments = sqliteTable(
  'commitment_payments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    commitmentId: integer('commitment_id')
      .notNull()
      .references(() => commitments.id),
    amountSen: integer('amount_sen').notNull(),
    dueDate: text('due_date').notNull(),
    paidDate: text('paid_date'),
    /** 'paid'. */
    status: text('status').notNull().default('paid'),
    createdAt: integer('created_at')
      .notNull()
      .$defaultFn(() => Date.now()),
  },
  (t) => [
    index('commitment_payments_user_id_idx').on(t.userId),
    index('commitment_payments_commitment_id_idx').on(t.commitmentId),
  ],
);

export const expenses = sqliteTable(
  'expenses',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    amountSen: integer('amount_sen').notNull(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    description: text('description').notNull().default(''),
    /** TEXT `YYYY-MM-DD` (local calendar). */
    date: text('date').notNull(),
    accountId: integer('account_id').references(() => accounts.id),
    /** 'SPL' | 'Maybank CC' | 'Others' */
    paymentMethod: text('payment_method').notNull().default('Others'),
    /** Linked commitment for statement settlement (SPL / Maybank CC) */
    linkedCommitmentId: integer('linked_commitment_id').references(() => commitments.id),
    /** Unique link enforces D3 idempotency: a commitment payment's expense is created exactly once. */
    commitmentPaymentId: integer('commitment_payment_id')
      .references(() => commitmentPayments.id)
      .unique(),
    createdAt: integer('created_at')
      .notNull()
      .$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at')
      .notNull()
      .$defaultFn(() => Date.now()),
  },
  (t) => [
    index('expenses_user_id_idx').on(t.userId),
    index('expenses_date_idx').on(t.date),
    index('expenses_category_id_idx').on(t.categoryId),
    index('expenses_linked_commitment_id_idx').on(t.linkedCommitmentId),
  ],
);

export const expenseInstallments = sqliteTable(
  'expense_installments',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    expenseId: text('expense_id')
      .notNull()
      .unique()
      .references(() => expenses.id),
    months: integer('months').notNull(),
    monthlyRateBp: integer('monthly_rate_bp').notNull(),
    principalSen: integer('principal_sen').notNull(),
    createdAt: text('created_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (t) => [
    index('expense_installments_user_id_idx').on(t.userId),
    index('expense_installments_expense_id_idx').on(t.expenseId),
  ],
);

export const creditBillPayments = sqliteTable(
  'credit_bill_payments',
  {
    id: text('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    accountId: text('account_id')
      .notNull()
      .references(() => accounts.id),
    billYear: integer('bill_year').notNull(),
    billMonth: integer('bill_month').notNull(),
    amountSen: integer('amount_sen').notNull(),
    paidDate: text('paid_date').notNull(),
    fromAccountId: text('from_account_id')
      .notNull()
      .references(() => accounts.id),
    createdAt: text('created_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (t) => [
    index('credit_bill_payments_user_id_idx').on(t.userId),
    index('credit_bill_payments_account_id_idx').on(t.accountId),
  ],
);

/**
 * Paycheck plans (plan 022): named ways of splitting a payslip across
 * accounts — "Build emergency fund", later something else. Exactly one plan is
 * active at a time; "Payslip received" applies the active plan.
 *
 * net_pay_sen is the usual take-home, prefilled (and editable) when a payslip
 * is applied; percentage lines are a share of the net pay actually entered.
 * leftover_account_id catches whatever the lines leave over (NULL = leave it
 * unallocated). goal_* is an optional savings target held in one account.
 */
export const payrollPlans = sqliteTable(
  'payroll_plans',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    name: text('name').notNull(),
    netPaySen: integer('net_pay_sen').notNull().default(0),
    leftoverAccountId: integer('leftover_account_id').references(() => accounts.id, {
      onDelete: 'set null',
    }),
    goalAccountId: integer('goal_account_id').references(() => accounts.id, {
      onDelete: 'set null',
    }),
    /** Target balance for the goal account; NULL = no goal. */
    goalSen: integer('goal_sen'),
    /** 1 = the plan "Payslip received" applies. At most one per user (service-enforced). */
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(false),
    /** Epoch ms of the last payslip applied with this plan; NULL = never. */
    lastRunAt: integer('last_run_at'),
    /** Net pay of that last payslip. */
    lastNetPaySen: integer('last_net_pay_sen'),
    createdAt: integer('created_at')
      .notNull()
      .$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at')
      .notNull()
      .$defaultFn(() => Date.now()),
  },
  (t) => [index('payroll_plans_user_id_idx').on(t.userId)],
);

/**
 * Payroll allocations: the lines of a paycheck plan — "30% to Emergency
 * savings", "RM800 to Food". One line per account per plan.
 *
 * This is CONFIGURATION, not history. The cascades mean deleting an account
 * drops its line, and deleting a plan drops all of its lines.
 */
export const payrollAllocations = sqliteTable(
  'payroll_allocations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    planId: integer('plan_id')
      .notNull()
      .references(() => payrollPlans.id, { onDelete: 'cascade' }),
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    /** 'fixed' (amount_sen) | 'percent' (percent_bp of net pay). */
    kind: text('kind').notNull().default('fixed'),
    /** Fixed lines: credited each payslip, > 0. Percent lines: 0. */
    amountSen: integer('amount_sen').notNull().default(0),
    /** Percent lines: basis points of net pay (3000 = 30%), 1..10000. Fixed lines: NULL. */
    percentBp: integer('percent_bp'),
    /** Ordering within the plan. */
    position: integer('position').notNull().default(0),
    createdAt: integer('created_at')
      .notNull()
      .$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at')
      .notNull()
      .$defaultFn(() => Date.now()),
  },
  (t) => [
    unique('payroll_allocations_plan_account_unique').on(t.planId, t.accountId),
    index('payroll_allocations_user_id_idx').on(t.userId),
  ],
);

/**
 * User preferences (folded into this initial migration set — plan 010/016).
 * NEVER secrets: AI keys live in SecureStore (plan 013); only provider/model
 * selections persist here.
 */
export const settings = sqliteTable('settings', {
  userId: integer('user_id')
    .primaryKey()
    .references(() => users.id),
  /** 'gemini' | 'deepseek' | NULL = none configured (no fallback). */
  aiActiveProvider: text('ai_active_provider'),
  aiModelGemini: text('ai_model_gemini'),
  aiModelDeepseek: text('ai_model_deepseek'),
  /** Legacy (pre-plan 022) payroll-in stamp; superseded by payroll_plans.last_run_at. */
  payrollLastRunAt: integer('payroll_last_run_at'),
  /** 'system' | 'light' | 'dark' appearance theme preference. */
  themeMode: text('theme_mode').notNull().default('dark'),
  updatedAt: integer('updated_at')
    .notNull()
    .$defaultFn(() => Date.now()),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;
export type Commitment = typeof commitments.$inferSelect;
export type NewCommitment = typeof commitments.$inferInsert;
export type CommitmentPayment = typeof commitmentPayments.$inferSelect;
export type NewCommitmentPayment = typeof commitmentPayments.$inferInsert;
export type Expense = typeof expenses.$inferSelect;
export type NewExpense = typeof expenses.$inferInsert;
export type ExpenseInstallment = typeof expenseInstallments.$inferSelect;
export type NewExpenseInstallment = typeof expenseInstallments.$inferInsert;
export type CreditBillPayment = typeof creditBillPayments.$inferSelect;
export type NewCreditBillPayment = typeof creditBillPayments.$inferInsert;
export type Settings = typeof settings.$inferSelect;
export type NewSettings = typeof settings.$inferInsert;
export type PayrollPlan = typeof payrollPlans.$inferSelect;
export type NewPayrollPlan = typeof payrollPlans.$inferInsert;
export type PayrollAllocation = typeof payrollAllocations.$inferSelect;
export type NewPayrollAllocation = typeof payrollAllocations.$inferInsert;