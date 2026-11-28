/**
 * Deleting an account referenced by credit_bill_payments (as the credit
 * account or as the source account) is refused with a friendly message, the
 * same way an account with expenses is — never a raw SQLite FOREIGN KEY error.
 */
import { describe, expect, it } from '@jest/globals';
import { creditBillPayments, users } from '@/db/schema';
import { createMigratedTestDb } from '@/db/testing';
import { DrizzleAccountRepository } from '@/repositories/drizzle/accountRepository';
import { ACCOUNT_DELETE_HAS_BILL_PAYMENTS_MESSAGE } from '@/repositories/types';
import { AccountService } from '@/services/AccountService';

async function fixture() {
  const test = createMigratedTestDb();
  const user = test.db.insert(users).values({ email: 'o@example.com', passwordHash: 'h' }).returning().get();
  const repo = new DrizzleAccountRepository(test.db as unknown as never);
  const card = await repo.create({
    userId: user.id,
    name: 'SPL',
    type: 'paylater',
    initialBalanceSen: 10_000,
    statementDay: 20,
    dueDay: 31,
    openingOwedSen: 10_000,
  });
  const bank = await repo.create({ userId: user.id, name: 'Bank', type: 'bank', initialBalanceSen: 50_000 });
  test.db
    .insert(creditBillPayments)
    .values({
      userId: String(user.id),
      accountId: String(card.id),
      fromAccountId: String(bank.id),
      billYear: 2026,
      billMonth: 10,
      amountSen: 5_000,
      paidDate: '2026-10-25',
    } as never)
    .run();
  return { test, user, repo, card, bank };
}

describe('AccountRepository.delete with credit bill payments', () => {
  it('refuses the credit account with a friendly message', async () => {
    const { repo, user, card } = await fixture();
    await expect(repo.delete(user.id, card.id)).rejects.toThrow(ACCOUNT_DELETE_HAS_BILL_PAYMENTS_MESSAGE);
    expect(await repo.byId(user.id, card.id)).not.toBeNull();
  });

  it('refuses the account a bill was paid from', async () => {
    const { repo, user, bank } = await fixture();
    await expect(repo.delete(user.id, bank.id)).rejects.toThrow(ACCOUNT_DELETE_HAS_BILL_PAYMENTS_MESSAGE);
    expect(await repo.byId(user.id, bank.id)).not.toBeNull();
  });

  it('still deletes an unrelated credit account', async () => {
    const { repo, user } = await fixture();
    const other = await repo.create({ userId: user.id, name: 'CC', type: 'credit_card', initialBalanceSen: 0 });
    await repo.delete(user.id, other.id);
    expect(await repo.byId(user.id, other.id)).toBeNull();
  });

  it('AccountService.delete surfaces the same friendly message', async () => {
    const { repo, user, card } = await fixture();
    const service = new AccountService(repo, { currentUser: async () => user });
    await expect(service.delete(card.id)).rejects.toThrow(
      "This account has credit bill payments and can't be deleted",
    );
  });
});
