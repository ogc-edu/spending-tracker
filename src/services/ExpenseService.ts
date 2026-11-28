/**
 * ExpenseService (plan 005 / ARCHITECTURE §2, §10) — business rules for the
 * manual-expense loop: add/edit/delete with DETERMINISTIC account-balance
 * auto-adjustment (D1/ACC-2) inside one SQLite transaction per write, and
 * month-scoped reads. Editing updates the same row — never a duplicate —
 * and produces exactly the balances a single corrected record would (PRD
 * note 6). E7: linked expenses (commitment_payment_id set) are read-only here.
 *
 * Balance sign convention (plan 005 §Technical Design): asset accounts
 * (cash/bank/ewallet) lose `amountSen` on purchase; a credit card's stored
 * balance is the amount OWED (positive), so a purchase INCREASES it. The
 * service computes the signed delta (via balanceEffectFor) and the repository
 * applies it. Balance is never directly editable (ACC-4) — only via expenses.
 *
 * Outline:
 *   create  → txn { insert expense; adjustBalance(account, effect) }
 *   edit    → txn { read old; if account changed: reverse old account, apply new;
 *                   update row (same id) }
 *   delete  → txn { read row; reverse effect; delete row }
 *
 * Validation happens TWICE by design: the form schema (components/ExpenseForm)
 * rejects bad strings before they become sen; this service's Zod boundary
 * re-validates the parsed input — never trust the form (plan §Security).
 */
import { z } from 'zod';
import type { Account, Category, Expense, ExpenseInstallment } from '@/db/schema';
import { DATE_RE, isValidDateStr } from '@/utils/dates';
import { splitInstallment } from '@/engine/creditBills';
import { accountHasDerivedBills, resolvePaymentCommitment } from '@/engine/paymentCommitment';
import {
  EXPENSE_LINKED_READ_ONLY_MESSAGE,
  PAYMENT_METHODS,
  type CategoryRepository,
  type ExpenseFilter,
  type ExpenseInput,
  type ExpenseRepository,
  type ExpenseTotals,
  type PaymentMethod,
} from '@/repositories/types';
import type { CurrentUserSource } from './AccountService';

/** Service-boundary validation (sen already parsed). Rejects 0/negative/non-integer amounts, bad dates, oversize descriptions. */
export const expenseInputSchema = z.object({
  amountSen: z.number({ error: 'Amount required' }).int('Amount must be whole sen').positive('Amount must be greater than 0'),
  categoryId: z.number({ error: 'Category required' }).int().positive('Choose a category'),
  accountId: z.number({ error: 'Account required' }).int().positive('Choose an account'),
  date: z
    .string({ error: 'Date required' })
    .regex(DATE_RE, 'Date must be YYYY-MM-DD')
    .refine(isValidDateStr, 'Enter a real date'),
  description: z
    .string()
    .trim()
    .max(200, 'Description must be 200 characters or fewer')
    .optional()
    .default(''),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().default('Others'),
  installment: z
    .object({
      months: z.number().int().min(2, 'Months must be at least 2').max(24, 'Months must be at most 24'),
      monthlyRateBp: z.number().int().min(0, 'Monthly rate must be non-negative'),
    })
    .optional(),
});

export type ValidatedExpenseInput = z.infer<typeof expenseInputSchema>;

/**
 * Plan 006 filter validation — the service boundary for history queries
 * (never trust the caller): search trimmed/≤200 chars, category positive
 * int, dates real `YYYY-MM-DD` and not inverted (from ≤ to). `custom` range
 * with `from > to` is rejected here AND on the picker (plan §Edge cases).
 */
export const expenseFilterSchema = z
  .object({
    accountId: z.number().int().positive().optional(),
    search: z
      .string()
      .trim()
      .max(200, 'Search must be 200 characters or fewer')
      .optional(),
    categoryId: z.number({ error: 'Invalid category filter' }).int().positive('Invalid category filter').optional(),
    from: z
      .string()
      .regex(DATE_RE, 'From must be YYYY-MM-DD')
      .refine(isValidDateStr, 'From must be a real date')
      .optional(),
    to: z
      .string()
      .regex(DATE_RE, 'To must be YYYY-MM-DD')
      .refine(isValidDateStr, 'To must be a real date')
      .optional(),
    limit: z.number({ error: 'Invalid limit' }).int().positive().optional(),
    offset: z
      .number({ error: 'Invalid offset' })
      .int()
      .nonnegative('Invalid offset')
      .optional(),
  })
  .refine((f) => f.from === undefined || f.to === undefined || f.from <= f.to, {
    message: 'From date must not be after To date',
  });

export type ValidatedExpenseFilter = z.infer<typeof expenseFilterSchema>;

function parseInput(input: ExpenseInput): ValidatedExpenseInput {
  const result = expenseInputSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(issue?.message ?? 'invalid expense input');
  }
  return result.data;
}

function parseFilter(filter: ExpenseFilter): ValidatedExpenseFilter {
  const result = expenseFilterSchema.safeParse(filter);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(issue?.message ?? 'invalid expense filter');
  }
  return result.data;
}

/**
 * The balance effect of an expense on its account (plan 005 sign convention):
 * asset accounts −amount, credit card & paylater +amount (owed increases).
 * Exported for the form's projected-balance preview — the single source of
 * the convention, shared by the service and the UI.
 */
export function balanceEffectFor(account: Pick<Account, 'type'>, amountSen: number): number {
  return account.type === 'credit_card' || account.type === 'paylater' ? +amountSen : -amountSen;
}

export class ExpenseService {
  constructor(
    private readonly expenses: ExpenseRepository,
    private readonly categories: CategoryRepository,
    private readonly auth: CurrentUserSource,
  ) {}

  /** Resolve the signed-in user; reject if none (gate enforced upstream, defended here). */
  private async requireUserId(): Promise<number> {
    const user = await this.auth.currentUser();
    if (!user) throw new Error('not signed in');
    return user.id;
  }

  /**
   * Record an expense and adjust the owning account in ONE transaction.
   * Category/account must exist (stale picker ids → friendly errors); unknown
   * refs would otherwise surface as raw FK errors. Never accepts a
   * commitmentPaymentId — linked expenses are created only by plan 008.
   */
  async create(input: ExpenseInput): Promise<Expense> {
    const userId = await this.requireUserId();
    const data = parseInput(input);
    return this.expenses.transaction((tx) => {
      this.requireCategory(tx.getCategory(data.categoryId));
      const account = this.requireAccount(tx.getAccount(userId, data.accountId));

      const isCredit = account.type === 'credit_card' || account.type === 'paylater';
      if (data.installment && !isCredit) {
        throw new Error('installments only allowed on credit accounts');
      }

      let finalAmountSen = data.amountSen;
      if (data.installment) {
        const split = splitInstallment(
          data.amountSen,
          data.installment.months,
          data.installment.monthlyRateBp,
        );
        finalAmountSen = split.totalPayableSen;
      }

      let linkedCommitmentId: number | null = null;
      // A credit account with a billing cycle already owes this via its
      // derived bill (plan 020) — routing it to a statement commitment too
      // would double-count it in the due totals.
      const target = accountHasDerivedBills(account)
        ? null
        : resolvePaymentCommitment(data.date, data.paymentMethod);
      if (target) {
        const existing = tx.findCommitmentByName(userId, target.commitmentName);
        if (existing) {
          tx.adjustCommitmentAmounts(userId, existing.id, finalAmountSen);
          linkedCommitmentId = existing.id;
        } else {
          const created = tx.insertCommitment({
            userId,
            name: target.commitmentName,
            type: target.commitmentType,
            totalSen: finalAmountSen,
            remainingSen: finalAmountSen,
            paymentSen: finalAmountSen,
            frequency: 'one_time',
            startDate: data.date,
            dueDate: target.dueDate,
          });
          linkedCommitmentId = created.id;
        }
      }

      const expense = tx.insert({
        userId,
        amountSen: finalAmountSen,
        categoryId: data.categoryId,
        accountId: data.accountId,
        date: data.date,
        description: data.description,
        paymentMethod: data.paymentMethod,
        linkedCommitmentId,
      });

      if (data.installment) {
        tx.insertInstallment({
          userId,
          expenseId: expense.id,
          months: data.installment.months,
          monthlyRateBp: data.installment.monthlyRateBp,
          principalSen: data.amountSen,
        });
      }

      tx.adjustBalance(userId, account.id, balanceEffectFor(account, finalAmountSen));
      return expense;
    });
  }

  /**
   * Edit the SAME row (never a duplicate, EXP-2). Balance math: reverse the
   * old expense's effect on its account, apply the new one — handles
   * amount-only changes (net delta), account moves (both sides), and
   * credit-card sign flips in one code path. Linked expenses: blocked (E7).
   */
  async edit(id: number, input: ExpenseInput): Promise<Expense> {
    const userId = await this.requireUserId();
    const data = parseInput(input);
    return this.expenses.transaction((tx) => {
      const old = tx.getById(userId, id);
      if (!old) throw new Error('expense not found');
      this.assertEditable(old);
      this.requireCategory(tx.getCategory(data.categoryId));
      const newAccount = this.requireAccount(tx.getAccount(userId, data.accountId));

      const isCredit = newAccount.type === 'credit_card' || newAccount.type === 'paylater';
      if (data.installment && !isCredit) {
        throw new Error('installments only allowed on credit accounts');
      }

      let finalAmountSen = data.amountSen;
      if (data.installment) {
        const split = splitInstallment(
          data.amountSen,
          data.installment.months,
          data.installment.monthlyRateBp,
        );
        finalAmountSen = split.totalPayableSen;
      }

      if (old.accountId !== null) {
        const oldAccount = tx.getAccount(userId, old.accountId);
        if (oldAccount) {
          tx.adjustBalance(userId, oldAccount.id, -balanceEffectFor(oldAccount, old.amountSen));
        }
      }
      tx.adjustBalance(userId, newAccount.id, balanceEffectFor(newAccount, finalAmountSen));

      const oldInst = tx.getInstallmentByExpenseId(userId, id);
      if (oldInst) {
        tx.deleteInstallmentByExpenseId(userId, id);
      }
      if (data.installment) {
        tx.insertInstallment({
          userId,
          expenseId: id,
          months: data.installment.months,
          monthlyRateBp: data.installment.monthlyRateBp,
          principalSen: data.amountSen,
        });
      }

      // Handle linked commitment adjustments
      let linkedCommitmentId = old.linkedCommitmentId;
      const newTarget = accountHasDerivedBills(newAccount)
        ? null
        : resolvePaymentCommitment(data.date, data.paymentMethod);

      if (old.linkedCommitmentId !== null) {
        const oldCommitment = tx.getCommitmentById(userId, old.linkedCommitmentId);
        const sameTarget =
          newTarget && oldCommitment && oldCommitment.name === newTarget.commitmentName;

        if (sameTarget) {
          const delta = finalAmountSen - old.amountSen;
          if (delta !== 0) {
            tx.adjustCommitmentAmounts(userId, old.linkedCommitmentId, delta);
          }
        } else {
          // Revert old commitment
          tx.adjustCommitmentAmounts(userId, old.linkedCommitmentId, -old.amountSen);
          if (newTarget) {
            const existing = tx.findCommitmentByName(userId, newTarget.commitmentName);
            if (existing) {
              tx.adjustCommitmentAmounts(userId, existing.id, finalAmountSen);
              linkedCommitmentId = existing.id;
            } else {
              const created = tx.insertCommitment({
                userId,
                name: newTarget.commitmentName,
                type: newTarget.commitmentType,
                totalSen: finalAmountSen,
                remainingSen: finalAmountSen,
                paymentSen: finalAmountSen,
                frequency: 'one_time',
                startDate: data.date,
                dueDate: newTarget.dueDate,
              });
              linkedCommitmentId = created.id;
            }
          } else {
            linkedCommitmentId = null;
          }
        }
      } else {
        // Old had no linked commitment (was Others)
        if (newTarget) {
          const existing = tx.findCommitmentByName(userId, newTarget.commitmentName);
          if (existing) {
            tx.adjustCommitmentAmounts(userId, existing.id, finalAmountSen);
            linkedCommitmentId = existing.id;
          } else {
            const created = tx.insertCommitment({
              userId,
              name: newTarget.commitmentName,
              type: newTarget.commitmentType,
              totalSen: finalAmountSen,
              remainingSen: finalAmountSen,
              paymentSen: finalAmountSen,
              frequency: 'one_time',
              startDate: data.date,
              dueDate: newTarget.dueDate,
            });
            linkedCommitmentId = created.id;
          }
        } else {
          linkedCommitmentId = null;
        }
      }

      return tx.update(userId, id, {
        amountSen: finalAmountSen,
        categoryId: data.categoryId,
        accountId: data.accountId,
        date: data.date,
        description: data.description,
        paymentMethod: data.paymentMethod,
        linkedCommitmentId,
      });
    });
  }

  /** Delete the row and reverse its balance effect (EXP-3) in one transaction. Linked: blocked (E7). */
  async delete(id: number): Promise<void> {
    const userId = await this.requireUserId();
    return this.expenses.transaction((tx) => {
      const old = tx.getById(userId, id);
      if (!old) throw new Error('expense not found');
      this.assertEditable(old);
      if (old.accountId !== null) {
        const account = tx.getAccount(userId, old.accountId);
        if (account) {
          tx.adjustBalance(userId, account.id, -balanceEffectFor(account, old.amountSen));
        }
      }
      if (old.linkedCommitmentId !== null) {
        tx.adjustCommitmentAmounts(userId, old.linkedCommitmentId, -old.amountSen);
      }
      const oldInst = tx.getInstallmentByExpenseId(userId, id);
      if (oldInst) {
        tx.deleteInstallmentByExpenseId(userId, id);
      }
      tx.remove(userId, id);
    });
  }

  async getInstallment(expenseId: number): Promise<ExpenseInstallment | null> {
    const userId = await this.requireUserId();
    return this.expenses.getInstallment(userId, expenseId);
  }

  async byId(id: number): Promise<Expense | null> {
    return this.expenses.byId(await this.requireUserId(), id);
  }

  /** Expenses of the current LOCAL calendar month, newest first (listForMonth). */
  async listForMonth(year: number, month: number): Promise<Expense[]> {
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      throw new Error('invalid month');
    }
    return this.expenses.listForMonth(await this.requireUserId(), year, month);
  }

  /**
   * Filtered history (plan 006 / EXP-4, EXP-5): search + category + inclusive
   * date range, AND-composed, newest first, paginated by limit/offset. Empty
   * filter = all rows. Validates at this boundary (never trust the caller).
   */
  async listFiltered(filter: ExpenseFilter = {}): Promise<Expense[]> {
    const userId = await this.requireUserId();
    return this.expenses.query(userId, parseFilter(filter));
  }

  /**
   * { count, totalSen } over the FULL filtered set (plan 006 / EXP-6) — the
   * totals bar never disagrees with the list because query and sum share the
   * repository's one predicate builder. Pagination fields are ignored.
   */
  async sumFiltered(filter: ExpenseFilter = {}): Promise<ExpenseTotals> {
    const userId = await this.requireUserId();
    return this.expenses.sum(userId, parseFilter(filter));
  }

  /** Map stale/unknown ids to friendly messages (plan §Edge cases); FK stays the backstop. */
  private requireCategory(category: Category | null): Category {
    if (!category) throw new Error('unknown category');
    return category;
  }

  private requireAccount(account: Account | null): Account {
    if (!account) throw new Error('unknown account');
    return account;
  }

  /** E7: a linked (auto-created) expense is read-only in the expense UI and service. */
  private assertEditable(expense: Expense): void {
    if (expense.commitmentPaymentId !== null) {
      throw new Error(EXPENSE_LINKED_READ_ONLY_MESSAGE);
    }
  }
}