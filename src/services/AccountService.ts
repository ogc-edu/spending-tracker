/**
 * AccountService (plan 004 / ARCHITECTURE §2 application services) —
 * thin orchestration + validation over AccountRepository. User-scoping comes
 * from the current user resolved via the injected auth handle (AuthService).
 * No SQL, no financial math here — just validation and delegation.
 */
import type { Account, User } from '@/db/schema';
import type { AccountRepository, AccountInput, AccountType } from '@/repositories/types';
import { ACCOUNT_TYPES } from '@/repositories/types';

/** Minimal auth handle the service resolves the current user from (AuthService satisfies this). */
export interface CurrentUserSource {
  currentUser(): Promise<User | null>;
}

export class AccountService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly auth: CurrentUserSource,
  ) {}

  /** Resolve the signed-in user; reject if none (gate enforced upstream, defended here). */
  private async requireUserId(): Promise<number> {
    const user = await this.auth.currentUser();
    if (!user) throw new Error('not signed in');
    return user.id;
  }

  /**
   * Shared validation for create/update: trimmed non-empty name, known type,
   * non-negative integer sen balance, and — for credit accounts only — billing
   * days in 1..31 (NULL for non-credit types, which have no cycle).
   */
  private validate(input: AccountInput): {
    name: string;
    type: AccountType;
    balanceSen: number;
    statementDay: number | null;
    dueDay: number | null;
  } {
    const name = input.name.trim();
    if (!name) throw new Error('account name required');
    if (!(ACCOUNT_TYPES as readonly string[]).includes(input.type)) {
      throw new Error('invalid account type');
    }
    if (!Number.isInteger(input.initialBalanceSen) || input.initialBalanceSen < 0) {
      throw new Error('invalid initial balance');
    }
    const isCredit = input.type === 'credit_card' || input.type === 'paylater';
    const statementDay = isCredit ? (input.statementDay ?? null) : null;
    const dueDay = isCredit ? (input.dueDay ?? null) : null;
    for (const day of [statementDay, dueDay]) {
      if (day !== null && (!Number.isInteger(day) || day < 1 || day > 31)) {
        throw new Error('billing day must be between 1 and 31');
      }
    }
    return { name, type: input.type, balanceSen: input.initialBalanceSen, statementDay, dueDay };
  }

  async create(input: AccountInput): Promise<Account> {
    const userId = await this.requireUserId();
    const v = this.validate(input);
    const isCredit = v.type === 'credit_card' || v.type === 'paylater';
    const openingOwedSen = isCredit ? (input.openingOwedSen ?? 0) : 0;
    if (!Number.isInteger(openingOwedSen) || openingOwedSen < 0) {
      throw new Error('invalid opening owed');
    }
    return this.accounts.create({
      userId,
      name: v.name,
      type: v.type,
      initialBalanceSen: v.balanceSen,
      statementDay: v.statementDay,
      dueDay: v.dueDay,
      openingOwedSen,
    });
  }

  /**
   * Edit an account: name, type, balance (a restatement like setBalance — no
   * expense is written) and, for credit accounts, the billing cycle. Switching
   * to a non-credit type clears the cycle. opening_owed_sen is left as it was:
   * it is the owed amount at creation, which past bills are derived from.
   */
  async update(id: number, input: AccountInput): Promise<Account> {
    const userId = await this.requireUserId();
    const v = this.validate(input);
    return this.accounts.update(userId, id, v);
  }

  async list(): Promise<Account[]> {
    return this.accounts.list(await this.requireUserId());
  }

  /** Available money = sum of balances (credit-card owed negated). */
  async sumBalances(): Promise<number> {
    return this.accounts.sumBalances(await this.requireUserId());
  }

  /**
   * Correct an account's recorded balance (credit_card: the amount owed).
   * This is a restatement of the figure, not a transaction: no expense is
   * written and no other row changes, so past expenses keep their history.
   */
  async setBalance(id: number, balanceSen: number): Promise<Account> {
    const userId = await this.requireUserId();
    if (!Number.isInteger(balanceSen) || balanceSen < 0) {
      throw new Error('invalid balance');
    }
    return this.accounts.setBalance(userId, id, balanceSen);
  }

  /** Deletes only when no expense references the account (FK-protected). */
  async delete(id: number): Promise<void> {
    return this.accounts.delete(await this.requireUserId(), id);
  }
}

export type { AccountType };