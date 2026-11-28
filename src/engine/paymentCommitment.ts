import { SHORT_MONTHS } from '@/utils/dates';
import type { CommitmentType, PaymentMethod } from '@/repositories/types';

export const STATEMENT_CUTOFF_DAY = 21;

/** The account fields that decide whether plan 020 derives bills for it. */
export interface BillableAccountLike {
  type: string;
  statementDay: number | null;
  dueDay: number | null;
}

/**
 * True when the account already produces derived credit bills (plan 020): a
 * credit_card / paylater account with a billing cycle. A purchase on such an
 * account is already "due" through its bill, so it must NOT also be routed to
 * an SPL-/MaybankCC- statement commitment — that would count the same money
 * twice in the Due tab and Home's "due by end of month".
 */
export function accountHasDerivedBills(account: BillableAccountLike | null | undefined): boolean {
  if (!account) return false;
  const isCredit = account.type === 'credit_card' || account.type === 'paylater';
  return isCredit && account.statementDay != null && account.dueDay != null;
}

export interface TargetStatementCycle {
  targetYear: number;
  targetMonth: number; // 1-12
  monthLabel: string; // e.g. 'Oct'
  commitmentName: string; // e.g. 'SPL-Oct' or 'MaybankCC-Oct'
  commitmentType: CommitmentType; // 'bnpl' or 'credit_card'
  dueDate: string; // e.g. '2026-11-10'
}

/**
 * Resolves the destination commitment statement cycle based on the expense date and payment method.
 * Statement cutoff is 21st:
 * - date day < 21: rolls into current month's commitment (e.g. 'SPL-Oct' / 'MaybankCC-Oct')
 * - date day >= 21: rolls into next month's commitment (e.g. 'SPL-Nov' / 'MaybankCC-Nov')
 * For 'Others', returns null (no commitment linking).
 */
export function resolvePaymentCommitment(
  dateStr: string,
  paymentMethod: PaymentMethod,
  cutoffDay: number = STATEMENT_CUTOFF_DAY,
): TargetStatementCycle | null {
  if (paymentMethod === 'Others') {
    return null;
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  let targetYear = year;
  let targetMonth = month;

  if (day >= cutoffDay) {
    if (month === 12) {
      targetYear = year + 1;
      targetMonth = 1;
    } else {
      targetMonth = month + 1;
    }
  }

  const monthLabel = SHORT_MONTHS[targetMonth - 1] ?? '';
  const prefix = paymentMethod === 'SPL' ? 'SPL' : 'MaybankCC';
  const commitmentName = `${prefix}-${monthLabel}`;
  const commitmentType: CommitmentType = paymentMethod === 'SPL' ? 'bnpl' : 'credit_card';

  // Due date is next month after statement close (default 10th of next month)
  const dueYear = targetMonth === 12 ? targetYear + 1 : targetYear;
  const dueMonth = targetMonth === 12 ? 1 : targetMonth + 1;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const dueDate = `${dueYear}-${pad2(dueMonth)}-10`;

  return {
    targetYear,
    targetMonth,
    monthLabel,
    commitmentName,
    commitmentType,
    dueDate,
  };
}
