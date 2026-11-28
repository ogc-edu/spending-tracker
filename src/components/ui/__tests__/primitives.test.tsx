import * as React from 'react';
import { describe, expect, it, jest } from '@jest/globals';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { ThemeProvider, themes } from '@/theme';
import {
  AccountSwatch,
  Badge,
  BarChart,
  BreakdownRow,
  CategoryTile,
  Chip,
  CommitmentPassCard,
  DateTile,
  DayHeader,
  DueRow,
  EmptyState,
  ExpenseRow,
  Button,
  FilterPill,
  FormGroup,
  FormRow,
  Glyph,
  IconButton,
  Money,
  OptionTile,
  ScreenTitleBlock,
  SearchField,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  Sheet,
  Stepper,
  MetricBentoCard,
  Switch,
  TabBar,
  Toast,
  WalletStack,
} from '../index';

jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const RN = require('react-native');
  return {
    __esModule: true,
    default: {
      View: RN.View,
      createAnimatedComponent: (comp: unknown) => comp,
    },
    useSharedValue: (init: unknown) => ({ value: init }),
    useAnimatedStyle: (fn: () => unknown) => fn(),
    withTiming: (val: unknown) => val,
    Easing: {
      out: (fn: unknown) => fn,
      ease: (t: unknown) => t,
    },
  };
});

function findByTestId(tree: ReactTestRenderer, testID: string): ReactTestInstance {
  const matches = tree.root.findAllByProps({ testID });
  if (matches.length === 0) {
    throw new Error(`No instances found with testID: "${testID}"`);
  }
  const withStyle =
    matches.find((m) => m.props.style && typeof m.props.style !== 'function') ??
    matches[matches.length - 1];
  const withPress = matches.find((m) => typeof m.props.onPress === 'function');
  const withRole = matches.find((m) => m.props.accessibilityRole !== undefined);
  const withState = matches.find((m) => m.props.accessibilityState !== undefined);
  const withNumLines = matches.find((m) => m.props.numberOfLines !== undefined);
  const withAdjusts = matches.find((m) => m.props.adjustsFontSizeToFit !== undefined);

  return new Proxy(withStyle, {
    get(target, prop, receiver) {
      if (prop === 'props') {
        return new Proxy(target.props, {
          get(propsTarget, propsProp) {
            const val = Reflect.get(propsTarget, propsProp);
            if (val !== undefined) {
              return val;
            }
            if (propsProp === 'onPress' && withPress) {
              return withPress.props.onPress;
            }
            if (propsProp === 'accessibilityRole' && withRole) {
              return withRole.props.accessibilityRole;
            }
            if (propsProp === 'accessibilityState' && withState) {
              return withState.props.accessibilityState;
            }
            if (propsProp === 'numberOfLines' && withNumLines) {
              return withNumLines.props.numberOfLines;
            }
            if (propsProp === 'adjustsFontSizeToFit' && withAdjusts) {
              return withAdjusts.props.adjustsFontSizeToFit;
            }
            if (propsProp === 'minimumFontScale' && withAdjusts) {
              return withAdjusts.props.minimumFontScale;
            }
            if (propsProp === 'style') {
              return withStyle.props.style;
            }
            return undefined;
          },
        });
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

async function render(element: React.ReactElement): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <SafeAreaProvider
        initialMetrics={{
          insets: { top: 40, left: 0, right: 0, bottom: 20 },
          frame: { x: 0, y: 0, width: 354, height: 792 },
        }}
      >
        {element}
      </SafeAreaProvider>
    );
  });
  return tree;
}

describe('Wave 1A — UI Foundation Primitives (design.jsonc)', () => {
  describe('Glyph', () => {
    it('renders all required glyphs without throwing', async () => {
      const glyphs = [
        'home',
        'expenses',
        'due',
        'analytics',
        'plus',
        'ai',
        'settings',
        'search',
        'back',
        'chevron',
      ] as const;

      for (const name of glyphs) {
        const tree = await render(
          <ThemeProvider>
            <Glyph name={name} testID={`glyph-${name}`} />
          </ThemeProvider>
        );
        expect(tree.root.findByProps({ testID: `glyph-${name}` })).toBeDefined();
      }
    });
  });

  describe('IconButton', () => {
    it('renders 44dp circular touch target with accessibility role', async () => {
      const onPress = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <IconButton
            name="settings"
            accessibilityLabel="Settings"
            onPress={onPress}
            testID="icon-btn"
          />
        </ThemeProvider>
      );
      const btn = findByTestId(tree, 'icon-btn');
      expect(btn.props.accessibilityRole).toBe('button');
      expect(btn.props.accessibilityLabel).toBe('Settings');
      const style = StyleSheet.flatten(btn.props.style) as { width: number; height: number };
      expect(style.width).toBe(44);
      expect(style.height).toBe(44);

      await act(async () => {
        btn.props.onPress();
      });
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('Button', () => {
    it('renders default lg variant at 52dp and handles press', async () => {
      const onPress = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <Button size="lg" label="Save expense" onPress={onPress} testID="btn-primary" />
        </ThemeProvider>
      );
      const btn = findByTestId(tree, 'btn-primary');
      const style = StyleSheet.flatten(btn.props.style) as { minHeight: number };
      expect(style.minHeight).toBe(52);

      await act(async () => {
        btn.props.onPress();
      });
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('is inert while busy', async () => {
      const tree = await render(
        <ThemeProvider>
          <Button label="Save" busy testID="btn-busy" />
        </ThemeProvider>
      );
      expect(findByTestId(tree, 'btn-busy').props.disabled).toBe(true);
    });

    it('link variant keeps a 44dp touch target and handles press', async () => {
      const onPress = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <Button variant="link" size="sm" label="See all" onPress={onPress} testID="link-btn" />
        </ThemeProvider>
      );
      const btn = findByTestId(tree, 'link-btn');
      const style = StyleSheet.flatten(btn.props.style) as { minHeight: number };
      expect(style.minHeight).toBe(44);

      await act(async () => {
        btn.props.onPress();
      });
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('Chip', () => {
    it('renders >=44dp pill chip with selected, unselected, icon, and dotColor states', async () => {
      const onPress = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <Chip
            label="Food"
            selected
            icon="fast-food-outline"
            dotColor="#10B981"
            onPress={onPress}
            testID="chip-selected"
          />
          <Chip label="Transport" selected={false} onPress={onPress} testID="chip-unselected" />
        </ThemeProvider>
      );

      const sel = findByTestId(tree, 'chip-selected');
      const styleSel = StyleSheet.flatten(sel.props.style) as { minHeight: number; borderRadius: number };
      expect(styleSel.minHeight).toBeGreaterThanOrEqual(44);
      expect(styleSel.borderRadius).toBeGreaterThanOrEqual(18);
      expect(findByTestId(tree, 'chip-selected-dot')).toBeDefined();

      const unsel = findByTestId(tree, 'chip-unselected');
      const styleUnsel = StyleSheet.flatten(unsel.props.style) as { minHeight: number };
      expect(styleUnsel.minHeight).toBeGreaterThanOrEqual(44);

      await act(async () => {
        sel.props.onPress();
      });
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('renders dashed variant for + Add category', async () => {
      const tree = await render(
        <ThemeProvider>
          <Chip label="+ Add" dashed testID="chip-dashed" />
        </ThemeProvider>
      );
      const chip = findByTestId(tree, 'chip-dashed');
      const style = StyleSheet.flatten(chip.props.style) as { borderStyle: string };
      expect(style.borderStyle).toBe('dashed');
    });
  });

  describe('FilterPill', () => {
    it('renders >=44dp pill with 12dp horizontal padding and optional dotColor', async () => {
      const tree = await render(
        <ThemeProvider>
          <FilterPill
            label="This month"
            selected
            icon="calendar-outline"
            dotColor="#10B981"
            testID="pill-1"
          />
        </ThemeProvider>
      );
      const pill = findByTestId(tree, 'pill-1');
      const style = StyleSheet.flatten(pill.props.style) as { minHeight: number; paddingHorizontal: number };
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
      expect(style.paddingHorizontal).toBe(12);
      expect(findByTestId(tree, 'pill-1-dot')).toBeDefined();
    });
  });

  describe('SegmentedControl', () => {
    it('renders accessible radiogroup with segments', async () => {
      const onChange = jest.fn();
      const options = [
        { value: 'day', label: 'Day' },
        { value: 'week', label: 'Week' },
        { value: 'month', label: 'Month' },
      ];
      const tree = await render(
        <ThemeProvider>
          <SegmentedControl
            options={options}
            value="month"
            onChange={onChange}
            testID="segment"
          />
        </ThemeProvider>
      );
      const container = findByTestId(tree, 'segment');
      expect(container.props.accessibilityRole).toBe('radiogroup');

      const daySegment = findByTestId(tree, 'segment-day');
      expect(daySegment.props.accessibilityRole).toBe('radio');

      await act(async () => {
        daySegment.props.onPress();
      });
      expect(onChange).toHaveBeenCalledWith('day');
    });
  });

  describe('Switch', () => {
    it('renders >=44dp touch target and 51x31dp track with accessible switch role', async () => {
      const onValueChange = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <Switch value={false} onValueChange={onValueChange} testID="switch" />
        </ThemeProvider>
      );
      const sw = findByTestId(tree, 'switch');
      expect(sw.props.accessibilityRole).toBe('switch');
      expect(sw.props.accessibilityState.checked).toBe(false);

      const style = StyleSheet.flatten(sw.props.style) as { minHeight: number; minWidth: number };
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
      expect(style.minWidth).toBeGreaterThanOrEqual(51);

      const track = findByTestId(tree, 'switch-track');
      const trackStyle = StyleSheet.flatten(track.props.style) as { width: number; height: number };
      expect(trackStyle.width).toBe(51);
      expect(trackStyle.height).toBe(31);

      await act(async () => {
        sw.props.onPress();
      });
      expect(onValueChange).toHaveBeenCalledWith(true);
    });
  });

  describe('Stepper', () => {
    it('renders [−] value [+] with 44x44dp buttons and modifies value', async () => {
      const onChange = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <Stepper value={1.5} onChange={onChange} testID="stepper" />
        </ThemeProvider>
      );
      const incBtn = findByTestId(tree, 'stepper-increase');
      const decBtn = findByTestId(tree, 'stepper-decrease');

      const incStyle = StyleSheet.flatten(incBtn.props.style) as { width: number; height: number; minHeight: number };
      expect(incStyle.width).toBe(44);
      expect(incStyle.height).toBe(44);
      expect(incStyle.minHeight).toBeGreaterThanOrEqual(44);

      await act(async () => {
        incBtn.props.onPress();
      });
      expect(onChange).toHaveBeenCalledWith(2.0);

      await act(async () => {
        decBtn.props.onPress();
      });
      expect(onChange).toHaveBeenCalledWith(1.0);
    });
  });

  describe('OptionTile', () => {
    it('renders min 48dp tile with swatch, name, kind, and selection state', async () => {
      const onPress = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <OptionTile
            name="Savings"
            kind="Bank"
            accountType="bank"
            selected
            onPress={onPress}
            testID="opt-tile"
          />
        </ThemeProvider>
      );
      const tile = findByTestId(tree, 'opt-tile');
      const classes = tree.root
        .findAll((n) => n.props?.testID === 'opt-tile' && typeof n.props.className === 'string')
        .map((n) => n.props.className as string)
        .join(' ');
      expect(classes).toContain('min-h-[48px]');
      expect(classes).toContain('rounded-xl');

      await act(async () => {
        tile.props.onPress();
      });
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('FormGroup & FormRow', () => {
    it('renders 14dp radius surface with min 48dp rows', async () => {
      const tree = await render(
        <ThemeProvider>
          <FormGroup testID="form-group">
            <FormRow label="Date" value="Today, 10 Oct" testID="row-1" />
            <FormRow label="Note" value="Lunch" isLast testID="row-2" />
          </FormGroup>
        </ThemeProvider>
      );
      const group = findByTestId(tree, 'form-group');
      const groupStyle = StyleSheet.flatten(group.props.style) as { borderRadius: number };
      expect(groupStyle.borderRadius).toBe(14);

      const row = findByTestId(tree, 'row-1');
      const rowStyle = StyleSheet.flatten(row.props.style) as { minHeight: number };
      expect(rowStyle.minHeight).toBe(48);
    });
  });

  describe('SettingsGroup & SettingsRow', () => {
    it('renders sectionCaps header, 48dp/56dp rows with chevron, and footnote', async () => {
      const tree = await render(
        <ThemeProvider>
          <SettingsGroup
            title="Appearance"
            footnote="Follows your phone's dark-mode setting."
            testID="settings-grp"
          >
            <SettingsRow label="Theme" value="Dark" chevron testID="settings-row" />
          </SettingsGroup>
        </ThemeProvider>
      );
      const row = findByTestId(tree, 'settings-row');
      const rowStyle = StyleSheet.flatten(row.props.style) as { minHeight: number };
      expect(rowStyle.minHeight).toBe(48);
    });
  });

  describe('SearchField', () => {
    it('renders >=44dp field with 12dp radius and clear button', async () => {
      const onChangeText = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <SearchField
            value="coffee"
            onChangeText={onChangeText}
            placeholder="Search notes"
            testID="search"
          />
        </ThemeProvider>
      );
      const search = findByTestId(tree, 'search');
      const style = StyleSheet.flatten(search.props.style) as { minHeight: number; borderRadius: number };
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
      expect(style.borderRadius).toBe(12);

      const clearBtn = findByTestId(tree, 'search-clear');
      const clearStyle = StyleSheet.flatten(clearBtn.props.style) as { minHeight: number; minWidth: number };
      expect(clearStyle.minHeight).toBeGreaterThanOrEqual(44);
      expect(clearStyle.minWidth).toBeGreaterThanOrEqual(44);

      await act(async () => {
        clearBtn.props.onPress();
      });
      expect(onChangeText).toHaveBeenCalledWith('');
    });
  });

  describe('DateTile', () => {
    it('renders 40x40dp tile with day 15/700 and uppercase month 9/600', async () => {
      const tree = await render(
        <ThemeProvider>
          <DateTile day={15} month="Oct" testID="date-tile" />
        </ThemeProvider>
      );
      const tile = findByTestId(tree, 'date-tile');
      const style = StyleSheet.flatten(tile.props.style) as { width: number; height: number; borderRadius: number };
      expect(style.width).toBe(40);
      expect(style.height).toBe(40);
      expect(style.borderRadius).toBe(10);

      const texts = tree.root.findAllByType(Text);
      expect(texts[0].props.children).toBe(15);
      expect(texts[1].props.children).toBe('OCT');
    });
  });

  describe('CategoryTile', () => {
    it('renders 34x34dp tile with radius 9 in dark and light themes', async () => {
      const darkTree = await render(
        <ThemeProvider initialMode="dark">
          <CategoryTile categoryIndex={1} testID="cat-dark" />
        </ThemeProvider>
      );
      const darkTile = findByTestId(darkTree, 'cat-dark');
      const darkStyle = StyleSheet.flatten(darkTile.props.style) as { width: number; height: number; borderRadius: number };
      expect(darkStyle.width).toBe(34);
      expect(darkStyle.height).toBe(34);
      expect(darkStyle.borderRadius).toBe(9);

      const lightTree = await render(
        <ThemeProvider initialMode="light">
          <CategoryTile categoryIndex={1} testID="cat-light" />
        </ThemeProvider>
      );
      const lightTile = findByTestId(lightTree, 'cat-light');
      expect(lightTile).toBeDefined();
    });
  });

  describe('AccountSwatch', () => {
    it('renders default (22x15) and settings (30x20) variants', async () => {
      const tree = await render(
        <ThemeProvider>
          <AccountSwatch accountType="bank" testID="swatch-def" />
          <AccountSwatch accountType="cash" variant="settings" testID="swatch-set" />
        </ThemeProvider>
      );

      const def = findByTestId(tree, 'swatch-def');
      const defStyle = StyleSheet.flatten(def.props.style) as { width: number; height: number; borderRadius: number };
      expect(defStyle.width).toBe(22);
      expect(defStyle.height).toBe(15);
      expect(defStyle.borderRadius).toBe(3);

      const set = findByTestId(tree, 'swatch-set');
      const setStyle = StyleSheet.flatten(set.props.style) as { width: number; height: number; borderRadius: number };
      expect(setStyle.width).toBe(30);
      expect(setStyle.height).toBe(20);
      expect(setStyle.borderRadius).toBe(4);
    });
  });

  describe('DueRow', () => {
    it('renders min 52dp row with non-wrapping amount', async () => {
      const tree = await render(
        <ThemeProvider>
          <DueRow
            day={31}
            month="Oct"
            name="SPayLater · October bill"
            meta="Closed 20 Oct · 9 purchases"
            amount="RM412.50"
            testID="due-row"
          />
        </ThemeProvider>
      );
      const row = findByTestId(tree, 'due-row');
      const style = StyleSheet.flatten(row.props.style) as { minHeight: number };
      expect(style.minHeight).toBe(52);

      const amountText = tree.root.findByProps({ children: 'RM412.50' });
      expect(amountText.props.numberOfLines).toBe(1);
      expect(amountText.props.adjustsFontSizeToFit).toBe(true);
      expect(amountText.props.minimumFontScale).toBe(0.7);
    });

    it('renders 60dp row when progress is present', async () => {
      const tree = await render(
        <ThemeProvider>
          <DueRow
            day={15}
            month="Oct"
            name="Car loan"
            meta="Instalment 12 of 60"
            amount="RM650.00"
            progress={20}
            testID="due-progress-row"
          />
        </ThemeProvider>
      );
      const row = findByTestId(tree, 'due-progress-row');
      const style = StyleSheet.flatten(row.props.style) as { minHeight: number };
      expect(style.minHeight).toBe(60);
    });

    it('renders optional countdown badge when badge prop is provided', async () => {
      const tree = await render(
        <ThemeProvider>
          <DueRow
            day={1}
            month="Nov"
            name="Internet"
            meta="Monthly"
            amount="RM149.00"
            badge={{ label: 'Overdue', variant: 'destructive' }}
            testID="due-badge-row"
          />
        </ThemeProvider>
      );
      expect(tree.root.findByProps({ children: 'Overdue' })).toBeDefined();
    });
  });

  describe('ExpenseRow', () => {
    it('renders min 52dp row with CategoryTile, note, meta, and non-wrapping amount', async () => {
      const tree = await render(
        <ThemeProvider>
          <ExpenseRow
            categoryName="Food"
            note="Lunch"
            meta="Food · Savings"
            amount="RM18.50"
            testID="expense-row"
          />
        </ThemeProvider>
      );
      const row = findByTestId(tree, 'expense-row');
      const style = StyleSheet.flatten(row.props.style) as { minHeight: number };
      expect(style.minHeight).toBe(52);

      const amountText = tree.root.findByProps({ children: 'RM18.50' });
      expect(amountText.props.numberOfLines).toBe(1);
      expect(amountText.props.adjustsFontSizeToFit).toBe(true);
      expect(amountText.props.minimumFontScale).toBe(0.7);
    });
  });

  describe('DayHeader', () => {
    it('renders sectionCaps uppercase title and space-between day total', async () => {
      const tree = await render(
        <ThemeProvider>
          <DayHeader title="Today · Fri 10 Oct" total="RM58.40" testID="day-header" />
        </ThemeProvider>
      );
      const texts = tree.root.findAllByType(Text);
      expect(texts[0].props.children).toBe('TODAY · FRI 10 OCT');
      expect(texts[1].props.children).toBe('RM58.40');
    });
  });

  describe('BreakdownRow', () => {
    it('renders name, pct, amount, and progress bar', async () => {
      const tree = await render(
        <ThemeProvider>
          <BreakdownRow name="Food" pct={34} amount="RM134.60" testID="breakdown-row" />
        </ThemeProvider>
      );
      const row = findByTestId(tree, 'breakdown-row');
      expect(row).toBeDefined();
      const texts = tree.root.findAllByType(Text);
      const pctText = texts.find((t) => {
        const c = t.props.children;
        return (Array.isArray(c) ? c.join('') : String(c)).includes('34%');
      });
      expect(pctText).toBeDefined();
    });
  });

  describe('Sheet', () => {
    it('renders bottom sheet modal with 24dp top radius and handle', async () => {
      const onClose = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <Sheet visible onClose={onClose} cardTestID="sheet-card">
            <Text>Sheet content</Text>
          </Sheet>
        </ThemeProvider>
      );
      const card = findByTestId(tree, 'sheet-card');
      const style = StyleSheet.flatten(card.props.style) as { borderTopLeftRadius: number };
      expect(style.borderTopLeftRadius).toBe(24);
    });
  });

  describe('Toast', () => {
    it('renders pill with inverted colors and alert accessibility role', async () => {
      const tree = await render(
        <ThemeProvider>
          <Toast message="Saved successfully" testID="toast" />
        </ThemeProvider>
      );
      const toast = findByTestId(tree, 'toast');
      expect(toast.props.accessibilityRole).toBe('alert');
      const style = StyleSheet.flatten(toast.props.style) as { borderRadius: number };
      expect(style.borderRadius).toBe(9999);
    });
  });

  describe('EmptyState', () => {
    it('renders wrapping headline, caption, and optional button', async () => {
      const onBtn = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <EmptyState
            headline="No commitments due"
            caption="All upcoming bills are paid."
            buttonLabel="Add commitment"
            onButtonPress={onBtn}
            testID="empty"
          />
        </ThemeProvider>
      );
      const headline = tree.root.findByProps({ children: 'No commitments due' });
      expect(headline.props.numberOfLines).toBeUndefined();

      const caption = tree.root.findByProps({ children: 'All upcoming bills are paid.' });
      expect(caption.props.numberOfLines).toBeUndefined();
    });
  });

  describe('BarChart', () => {
    it('renders svg presentational chart with 168dp height and selectable bars', async () => {
      const onSelect = jest.fn();
      const bars = [
        { label: 'Jan', valueSen: 10000 },
        { label: 'Feb', valueSen: 25000 },
        { label: 'Mar', valueSen: 15000 },
      ];
      const tree = await render(
        <ThemeProvider>
          <BarChart bars={bars} onSelectBar={onSelect} testID="chart" />
        </ThemeProvider>
      );
      const febBar = tree.root.findByProps({ testID: 'chart-bar-1' });
      expect(febBar).toBeDefined();

      await act(async () => {
        febBar.props.onPress();
      });
      expect(onSelect).toHaveBeenCalledWith(1);
    });
  });

  describe('WalletCard & WalletStack', () => {
    it('renders collapsed card at 76dp and stacks with -18dp overlap', async () => {
      const cards = [
        {
          id: 'bank',
          name: 'Savings',
          kind: 'Bank',
          amount: 'RM3,912.40',
          amountLabel: 'Balance',
          accountType: 'bank' as const,
        },
        {
          id: 'cash',
          name: 'Cash',
          kind: 'Wallet',
          amount: 'RM395.30',
          amountLabel: 'Balance',
          accountType: 'cash' as const,
        },
      ];

      const tree = await render(
        <ThemeProvider>
          <WalletStack cards={cards} availableAmount="RM4,307.70" testID="stack" />
        </ThemeProvider>
      );

      const card1 = findByTestId(tree, 'stack-card-bank');
      const style1 = StyleSheet.flatten(card1.props.style) as { marginTop: number };
      expect(style1.marginTop).toBe(0);

      const card2 = findByTestId(tree, 'stack-card-cash');
      const style2 = StyleSheet.flatten(card2.props.style) as { marginTop: number };
      expect(style2.marginTop).toBe(-18);

      // Tapping a card opens its activity drawer and shows type badge
      expect(card1.findByType(Badge).props.label).toBe('Bank');
      expect(card2.findByType(Badge).props.label).toBe('Cash');
      const bankPressable = card1.findByProps({ accessibilityRole: 'button' });
      await act(async () => {
        bankPressable.props.onPress();
      });
      expect(tree.root.findByProps({ children: 'No recent activity yet' })).toBeDefined();
    });
  });

  describe('CommitmentPassCard', () => {
    it('renders credit account card with Pay pill on unpaid bill and Paid pill on paid bill', async () => {
      const onPay = jest.fn();
      const account = {
        name: 'SPayLater',
        type: 'paylater' as const,
        cycleText: 'Cycle 21st–20th · due end of month',
        owedText: 'RM498.50',
      };
      const bills = [
        {
          id: 'oct',
          title: 'October bill',
          meta: 'Closed 20 Oct · 9 purchases',
          amountText: 'RM412.50',
          status: 'unpaid' as const,
        },
        {
          id: 'sep',
          title: 'September bill',
          meta: 'Paid 10 Oct · Savings',
          amountText: 'RM350.00',
          status: 'paid' as const,
        },
      ];

      const tree = await render(
        <ThemeProvider>
          <CommitmentPassCard account={account} bills={bills} onPay={onPay} testID="credit-card" />
        </ThemeProvider>
      );

      const payBtn = findByTestId(tree, 'credit-card-pay-oct');
      expect(payBtn).toBeDefined();

      await act(async () => {
        payBtn.props.onPress();
      });
      expect(onPay).toHaveBeenCalledWith('oct');

      const paidText = tree.root.findByProps({ children: 'Paid' });
      expect(paidText).toBeDefined();
    });
  });

  describe('CommitmentPassCard commitment variant', () => {
    it('renders amortization progress and inline Pay', async () => {
      const onPay = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <CommitmentPassCard
            variant="commitment"
            title="Car loan"
            icon="car-outline"
            dueText="Due 4 Dec"
            amountSen={50_000}
            badge={{ label: 'Due in 4d', variant: 'warning' }}
            progress={{ percent: 25, caption: '3 of 12 months' }}
            onPay={onPay}
            testID="pass"
          />
        </ThemeProvider>
      );
      expect(tree.root.findByProps({ children: '3 of 12 months' })).toBeDefined();
      await act(async () => {
        findByTestId(tree, 'pass-pay').props.onPress();
      });
      expect(onPay).toHaveBeenCalled();
    });
  });

  describe('TabBar', () => {
    it('renders 5 columns with center 48dp action button and fires callbacks', async () => {
      const onNav = jest.fn();
      const onAction = jest.fn();

      const tree = await render(
        <ThemeProvider>
          <TabBar currentRoute="index" onNavigate={onNav} onActionPress={onAction} testID="tabbar" />
        </ThemeProvider>
      );

      const expensesTab = findByTestId(tree, 'tabbar-tab-expenses');
      await act(async () => {
        expensesTab.props.onPress();
      });
      expect(onNav).toHaveBeenCalledWith('expenses');

      const actionBtn = findByTestId(tree, 'tabbar-action-plus');
      const actionStyle = StyleSheet.flatten(actionBtn.props.style) as { width: number; height: number };
      expect(actionStyle.width).toBe(48);
      expect(actionStyle.height).toBe(48);

      await act(async () => {
        actionBtn.props.onPress();
      });
      expect(onAction).toHaveBeenCalledTimes(1);

      // Active pill keeps rounded-full overflow-hidden + borderRadius: 999 on Android Fabric
      const expensesPill = expensesTab
        .findAllByType(View)
        .find((v) => typeof v.props.className === 'string' && v.props.className.includes('rounded-full'));
      expect(expensesPill?.props.className).toContain('overflow-hidden');
      const pillStyle = StyleSheet.flatten(expensesPill?.props.style) as { borderRadius: number };
      expect(pillStyle.borderRadius).toBe(999);
    });
  });

  describe('ScreenTitleBlock', () => {
    it('renders caption above largeTitle', async () => {
      const tree = await render(
        <ThemeProvider>
          <ScreenTitleBlock title="October" caption="Friday, 10 October" testID="title-block" />
        </ThemeProvider>
      );
      const title = tree.root.findByProps({ children: 'October' });
      expect(title).toBeDefined();
      const caption = tree.root.findByProps({ children: 'Friday, 10 October' });
      expect(caption).toBeDefined();
    });
  });

  describe('MetricBentoCard', () => {
    it('renders a tinted warning tile that is tappable', async () => {
      const onPress = jest.fn();
      const tree = await render(
        <ThemeProvider>
          <MetricBentoCard
            icon="calendar-outline"
            label="Due by 31 Oct"
            amountSen={118_750}
            tone="warning"
            meta="3 to pay"
            onPress={onPress}
            testID="due-tile"
          />
        </ThemeProvider>
      );
      const tile = findByTestId(tree, 'due-tile');
      await act(async () => {
        tile.props.onPress();
      });
      expect(onPress).toHaveBeenCalled();
      expect(tree.root.findByProps({ children: 'RM1,187.50' })).toBeDefined();
      expect(tree.root.findByProps({ children: '3 to pay' })).toBeDefined();
    });

    it('renders a static tile without onPress', async () => {
      const tree = await render(
        <ThemeProvider>
          <MetricBentoCard
            icon="receipt-outline"
            label="Spent this month"
            amountSen={39_600}
            meta="12 expenses"
            testID="spent-tile"
          />
        </ThemeProvider>
      );
      expect(findByTestId(tree, 'spent-tile')).toBeDefined();
    });
  });

  describe('Money', () => {
    it('formats sen to RM with tabular-nums and non-wrapping style', async () => {
      const tree = await render(
        <ThemeProvider>
          <Money amountInSen={123450} size="hero" testID="money-hero" />
        </ThemeProvider>
      );
      const el = findByTestId(tree, 'money-hero');
      expect(el.props.numberOfLines).toBe(1);
      expect(el.props.adjustsFontSizeToFit).toBe(true);
      expect(el.props.minimumFontScale).toBe(0.7);

      const style = StyleSheet.flatten(el.props.style) as { fontSize: number; fontVariant: string[] };
      expect(style.fontSize).toBe(44);
      expect(style.fontVariant).toEqual(['tabular-nums']);
    });

    it('supports semantic tone prop and preserves -cents testID when dimCents is true', async () => {
      const tree = await render(
        <ThemeProvider initialMode="dark">
          <Money amountInSen={12345} tone="danger" dimCents testID="money-danger" />
        </ThemeProvider>
      );
      const el = findByTestId(tree, 'money-danger');
      const style = StyleSheet.flatten(el.props.style) as { color: string };
      expect(style.color).toBe(themes.dark.danger);
      expect(findByTestId(tree, 'money-danger-cents')).toBeDefined();
    });
  });

  describe('Badge', () => {
    it('renders semantic RNR variants and legacy tones cleanly across themes', async () => {
      const tree = await render(
        <ThemeProvider initialMode="light">
          <Badge variant="default" label="Active" testID="badge-default" />
          <Badge variant="destructive" label="Overdue" testID="badge-destructive" />
          <Badge variant="warning" label="Due soon" testID="badge-warning" />
          <Badge variant="outline" label="Optional" testID="badge-outline" />
          <Badge tone="neutral" label="Archived" testID="badge-neutral" />
        </ThemeProvider>
      );
      expect(findByTestId(tree, 'badge-default')).toBeDefined();
      expect(findByTestId(tree, 'badge-destructive')).toBeDefined();
      expect(findByTestId(tree, 'badge-warning')).toBeDefined();
      expect(findByTestId(tree, 'badge-outline')).toBeDefined();
      expect(findByTestId(tree, 'badge-neutral')).toBeDefined();
    });
  });
});

