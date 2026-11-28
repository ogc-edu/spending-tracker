import * as React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { colorScheme } from 'nativewind';
import { ThemeProvider, themes, useTheme, type ThemeContextValue, type ThemeMode } from '@/theme';

jest.mock('nativewind', () => ({
  colorScheme: {
    set: jest.fn(),
  },
}));

describe('ThemeProvider NativeWind colorScheme sync', () => {
  const mockSet = colorScheme.set as jest.MockedFunction<typeof colorScheme.set>;

  beforeEach(() => {
    mockSet.mockClear();
  });

  it('syncs NativeWind colorScheme on mount and whenever mode changes', () => {
    let latest: ThemeContextValue | undefined;

    function Consumer() {
      latest = useTheme();
      return null;
    }

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ThemeProvider initialMode="dark">
          <Consumer />
        </ThemeProvider>,
      );
    });

    expect(mockSet).toHaveBeenCalledWith('dark');
    expect(latest?.scheme).toBe('dark');
    expect(latest?.colors).toEqual(themes.dark);

    act(() => {
      latest?.setMode('light');
    });

    expect(mockSet).toHaveBeenLastCalledWith('light');
    expect(latest?.scheme).toBe('light');
    expect(latest?.colors).toEqual(themes.light);

    act(() => {
      latest?.setMode('system');
    });

    expect(mockSet).toHaveBeenLastCalledWith('system');
    expect(latest?.mode).toBe('system');

    act(() => {
      renderer.unmount();
    });
  });

  it('calls onModeChange and stays resilient if colorScheme.set throws', () => {
    mockSet.mockImplementationOnce(() => {
      throw new Error('NativeWind unavailable');
    });
    const onModeChange = jest.fn<(mode: ThemeMode) => void>();
    let latest: ThemeContextValue | undefined;

    function Consumer() {
      latest = useTheme();
      return null;
    }

    let renderer!: ReactTestRenderer;
    expect(() => {
      act(() => {
        renderer = create(
          <ThemeProvider initialMode="light" onModeChange={onModeChange}>
            <Consumer />
          </ThemeProvider>,
        );
      });
    }).not.toThrow();

    act(() => {
      latest?.setMode('dark');
    });

    expect(onModeChange).toHaveBeenCalledWith('dark');
    expect(mockSet).toHaveBeenLastCalledWith('dark');
    expect(latest?.scheme).toBe('dark');

    act(() => {
      renderer.unmount();
    });
  });
});
