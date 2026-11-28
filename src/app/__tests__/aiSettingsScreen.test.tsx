/**
 * /settings/ai — the AI provider hub. Against the real screen + real
 * AiConfigService over a better-sqlite3 settings repo, with an in-memory
 * expo-secure-store:
 *  - nothing configured → the "No AI provider configured" empty state;
 *  - a keyed provider can be made active (persisted to `settings`);
 *  - each provider row links to /settings/ai/[provider].
 */
import { describe, expect, it, beforeEach, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import AiSettingsScreen from '@/app/settings/ai';
import { ToastProvider } from '@/components/ToastProvider';
import { createMigratedTestDb } from '@/db/testing';
import { users } from '@/db/schema';
import { DrizzleSettingsRepository } from '@/repositories/drizzle/settingsRepository';
import { AiConfigService } from '@/services/AiConfigService';
import type { CurrentUserSource } from '@/services/AccountService';

const mockReposRef: { current: { settings: object } | null } = { current: null };
const mockAuthRef: { current: CurrentUserSource } = { current: { currentUser: async () => null } };
const mockStore = new Map<string, string>();
const mockPush = jest.fn();

jest.mock('@/db', () => ({
  repositories: () => mockReposRef.current,
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => mockStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockStore.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockStore.delete(key);
  },
}));

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (effect: () => void | (() => void)) => {
      React.useEffect(effect, [effect]);
    },
    useRouter: () => ({ push: mockPush, navigate: jest.fn(), back: jest.fn() }),
  };
});

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ authService: mockAuthRef.current }),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let config!: AiConfigService;

async function setup(): Promise<void> {
  const test = createMigratedTestDb();
  const [user] = await test.db
    .insert(users)
    .values({ email: 'seed@example.com', passwordHash: 'test' })
    .returning();
  mockAuthRef.current = { currentUser: async () => user ?? null };
  const settings = new DrizzleSettingsRepository(test.db as unknown as never);
  mockReposRef.current = { settings };
  config = new AiConfigService(settings, mockAuthRef.current);
}

async function renderScreen(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <ToastProvider>
        <AiSettingsScreen />
      </ToastProvider>,
    );
  });
  return tree;
}

const has = (tree: ReactTestRenderer, testID: string): boolean =>
  tree.root.findAllByProps({ testID }).length > 0;

describe('/settings/ai — active provider picker', () => {
  beforeEach(async () => {
    mockStore.clear();
    mockPush.mockClear();
    await setup();
  });

  it('shows the empty state when no provider has a key', async () => {
    const tree = await renderScreen();
    expect(has(tree, 'ai-active-selector-empty')).toBe(true);
    expect(has(tree, 'ai-settings-provider-gemini')).toBe(true);
    expect(has(tree, 'ai-settings-provider-deepseek')).toBe(true);
  });

  it('lists keyed providers and persists a new active choice', async () => {
    await config.setKey('gemini', 'k1'); // auto-activates gemini (none active)
    await config.setKey('deepseek', 'k2');
    expect(await config.getActiveProvider()).toBe('gemini');

    const tree = await renderScreen();
    expect(has(tree, 'ai-active-tag-gemini')).toBe(true);

    const option = tree.root.find(
      (n) => n.props.testID === 'ai-active-option-deepseek' && typeof n.props.onPress === 'function',
    );
    await act(async () => {
      option.props.onPress();
    });

    expect(await config.getActiveProvider()).toBe('deepseek');
    expect(has(tree, 'ai-active-tag-deepseek')).toBe(true);
    expect(has(tree, 'ai-active-tag-gemini')).toBe(false);
  });

  it('links each provider row to its key + model screen', async () => {
    const tree = await renderScreen();
    const row = tree.root.find(
      (n) => n.props.testID === 'ai-settings-provider-deepseek' && typeof n.props.onPress === 'function',
    );
    await act(async () => {
      row.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/settings/ai/deepseek');
  });
});
