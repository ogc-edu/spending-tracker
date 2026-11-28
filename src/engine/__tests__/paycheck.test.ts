import { describe, expect, it } from '@jest/globals';
import { goalProgress, ruleAmountSen, splitPaycheck, type PaycheckRule } from '@/engine/paycheck';

const EMERGENCY = 1;
const EXPENSE = 2;
const FOOD = 3;
const FUN = 4;
const CASH = 5;

describe('splitPaycheck', () => {
  it('splits the plan-1 paycheck: 30% emergency, fixed lines, leftover to cash', () => {
    const rules: PaycheckRule[] = [
      { accountId: EMERGENCY, kind: 'percent', basisPoints: 3000 },
      { accountId: EXPENSE, kind: 'fixed', amountSen: 110_000 },
      { accountId: FOOD, kind: 'fixed', amountSen: 80_000 },
      { accountId: FUN, kind: 'fixed', amountSen: 20_000 },
    ];
    const split = splitPaycheck(353_500, rules, CASH);
    expect(split.allocatedSen).toBe(316_050);
    expect(split.leftoverSen).toBe(37_450);
    expect(split.credits).toEqual([
      { accountId: EMERGENCY, amountSen: 106_050, leftoverSen: 0 },
      { accountId: EXPENSE, amountSen: 110_000, leftoverSen: 0 },
      { accountId: FOOD, amountSen: 80_000, leftoverSen: 0 },
      { accountId: FUN, amountSen: 20_000, leftoverSen: 0 },
      { accountId: CASH, amountSen: 37_450, leftoverSen: 37_450 },
    ]);
    const total = split.credits.reduce((sum, c) => sum + c.amountSen, 0);
    expect(total).toBe(353_500);
  });

  it('floors percentages so the stray sen lands in the leftover', () => {
    expect(ruleAmountSen({ accountId: 1, kind: 'percent', basisPoints: 3333 }, 1_001)).toBe(333);
    const split = splitPaycheck(1_001, [{ accountId: 1, kind: 'percent', basisPoints: 3333 }], 2);
    expect(split.credits.reduce((s, c) => s + c.amountSen, 0)).toBe(1_001);
  });

  it('merges the leftover into an account that also has a rule', () => {
    const split = splitPaycheck(10_000, [{ accountId: CASH, kind: 'fixed', amountSen: 4_000 }], CASH);
    expect(split.credits).toEqual([{ accountId: CASH, amountSen: 10_000, leftoverSen: 6_000 }]);
  });

  it('sums two rules for the same account', () => {
    const split = splitPaycheck(
      10_000,
      [
        { accountId: FOOD, kind: 'fixed', amountSen: 1_000 },
        { accountId: FOOD, kind: 'percent', basisPoints: 1000 },
      ],
      null,
    );
    expect(split.credits).toEqual([{ accountId: FOOD, amountSen: 2_000, leftoverSen: 0 }]);
  });

  it('keeps the leftover unallocated when there is no leftover account', () => {
    const split = splitPaycheck(10_000, [{ accountId: FOOD, kind: 'fixed', amountSen: 3_000 }], null);
    expect(split.leftoverSen).toBe(7_000);
    expect(split.credits).toHaveLength(1);
  });

  it('reports a negative leftover and credits no leftover when over-allocated', () => {
    const split = splitPaycheck(10_000, [{ accountId: FOOD, kind: 'fixed', amountSen: 12_000 }], CASH);
    expect(split.leftoverSen).toBe(-2_000);
    expect(split.credits).toEqual([{ accountId: FOOD, amountSen: 12_000, leftoverSen: 0 }]);
  });

  it('drops zero-amount credits', () => {
    const split = splitPaycheck(0, [{ accountId: EMERGENCY, kind: 'percent', basisPoints: 3000 }], CASH);
    expect(split.credits).toEqual([]);
  });
});

describe('goalProgress', () => {
  it('counts paychecks to go, rounding up', () => {
    const g = goalProgress(322_100, 570_000, 106_050);
    expect(g.remainingSen).toBe(247_900);
    expect(g.percent).toBe(56);
    expect(g.reached).toBe(false);
    expect(g.paychecksToGo).toBe(3);
  });

  it('is reached at or above target', () => {
    const g = goalProgress(600_000, 570_000, 106_050);
    expect(g).toMatchObject({ remainingSen: 0, percent: 100, reached: true, paychecksToGo: 0 });
  });

  it('never reaches the goal when nothing is added', () => {
    expect(goalProgress(0, 570_000, 0).paychecksToGo).toBeNull();
  });
});
