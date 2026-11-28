/**
 * Plan 022 — Paycheck allocation screen against real repositories over the
 * better-sqlite3 harness (same seams as the settings-screen test). Covers:
 * the active plan renders its lines, leftover and goal; "Payslip received"
 * previews the split and confirming credits every wallet.
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import PaycheckScreen from '@/app/paycheck';
import { ToastProvider } from '@/components/ToastProvider';
import { createMigratedTestDb, type TestDb } from '@/db/testing';
import { users, type Account } from '@/db/schema';
import { DrizzleAccountRepository } from '@/repositories/drizzle/accountRepository';
import { DrizzlePayrollRepository } from '@/repositories/drizzle/payrollRepository';
import type { CurrentUserSource } from '@/services/AccountService';

const mockReposRef: { current: { accounts: object; payroll: object } | null } = { current: null };
const mockAuthRef: { current: CurrentUserSource } = { current: { currentUser: async () => null } };

jest.mock('@/db', () => ({
  repositories: () => mockReposRef.current,
}));

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (effect: () => void | (() => void)) => {
      React.useEffect(effect, [effect]);
    },
    useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), back: jest.fn() }),
    useLocalSearchParams: () => ({}),
  };
});

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 1 }, logout: jest.fn(), authService: mockAuthRef.current }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

function textOf(root: ReactTestInstance, testID: string): string {
  const el = root.findAllByProps({ testID })[0];
  if (!el) throw new Error(`no ${testID}`);
  const texts: string[] = [];
  const collect = (node: ReactTestInstance): void => {
    for (const child of node.children) {
      if (typeof child === 'string') texts.push(child);
      else collect(child);
    }
  };
  collect(el);
  return texts.join('');
}

async function press(tree: ReactTestRenderer, testID: string): Promise<void> {
  const el = tree.root.findAll((n) => n.props.testID === testID && typeof n.props.onPress === 'function')[0];
  if (!el) throw new Error(`no pressable ${testID}`);
  await act(async () => {
    el.props.onPress();
  });
}

interface Fixture {
  test: TestDb;
  accounts: DrizzleAccountRepository;
  byName: Record<string, Account>;
}

async function setup(): Promise<Fixture> {
  const test = createMigratedTestDb();
  const [user] = await test.db.insert(users).values({ email: 'seed@example.com', passwordHash: 'h' }).returning();
  mockAuthRef.current = { currentUser: async () => user ?? null };
  const accounts = new DrizzleAccountRepository(test.db as unknown as never);
  const payroll = new DrizzlePayrollRepository(test.db as unknown as never);
  mockReposRef.current = { accounts, payroll };

  const byName: Record<string, Account> = {};
  for (const [name, balance] of [
    ['Emergency savings', 350_100],
    ['Expense', 0],
    ['Food', 0],
    ['Fun & Guilt-Free', 0],
    ['Cash', 0],
  ] as const) {
    byName[name] = await accounts.create({ userId: 1, name, type: 'cash', initialBalanceSen: balance });
  }
  await payroll.createPlan(
    1,
    {
      name: 'Build emergency fund',
      netPaySen: 353_500,
      leftoverAccountId: byName.Cash!.id,
      goalAccountId: byName['Emergency savings']!.id,
      goalSen: 570_000,
    },
    [
      { accountId: byName['Emergency savings']!.id, kind: 'percent', percentBp: 3000 },
      { accountId: byName.Expense!.id, kind: 'fixed', amountSen: 110_000 },
      { accountId: byName.Food!.id, kind: 'fixed', amountSen: 80_000 },
      { accountId: byName['Fun & Guilt-Free']!.id, kind: 'fixed', amountSen: 20_000 },
    ],
  );
  return { test, accounts, byName };
}

async function render(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <ToastProvider>
        <PaycheckScreen />
      </ToastProvider>,
    );
  });
  return tree;
}

describe('Paycheck allocation screen', () => {
  let f: Fixture;
  beforeEach(async () => {
    f = await setup();
  });

  it('renders the active plan with lines, leftover and goal', async () => {
    const tree = await render();
    const id = (name: string) => f.byName[name]!.id;
    expect(textOf(tree.root, `paycheck-line-${id('Emergency savings')}`)).toContain('RM1,060.50');
    expect(textOf(tree.root, `paycheck-line-${id('Expense')}`)).toContain('RM1,100.00');
    expect(textOf(tree.root, 'paycheck-leftover')).toContain('RM374.50');
    expect(textOf(tree.root, 'paycheck-goal')).toContain('61%');
    expect(textOf(tree.root, 'paycheck-goal')).toContain('about 3 more payslips');
  });

  it('applies a payslip to every wallet', async () => {
    const tree = await render();
    await press(tree, 'paycheck-receive');
    expect(textOf(tree.root, `payslip-credit-${f.byName.Cash!.id}`)).toContain('+RM374.50');

    await press(tree, 'payslip-confirm');
    const balances = Object.fromEntries(
      (await f.accounts.list(1)).map((a) => [a.name, a.balanceSen]),
    );
    expect(balances).toEqual({
      'Emergency savings': 350_100 + 106_050,
      Expense: 110_000,
      Food: 80_000,
      'Fun & Guilt-Free': 20_000,
      Cash: 37_450,
    });
    expect(tree.root.findAllByProps({ testID: 'payslip-sheet' })).toHaveLength(0);
    // Unmount so the toast's hide timer can't fire after the test.
    act(() => tree.unmount());
  });
});
