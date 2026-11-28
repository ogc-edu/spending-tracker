/**
 * CalendarGrid (plan 016 follow-up) — the reusable month-grid calendar:
 * weekday header (Monday-first, plan 006) + responsive day cells. Consumed
 * by CalendarSheet (and any future inline picker). Pure presentation +
 * the exported `monthGrid` math; no modal, no navigation chrome.
 */
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { geistWeights, useTheme } from '@/theme';
import { daysInMonth, formatMonthLabel, todayLocal } from '@/utils/dates';

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** One column's width share — 7 columns → 100/7%. */
const COLUMN_WIDTH = `${100 / 7}%` as const;

/**
 * The month grid as a flat `YYYY-MM-DD` array with null leading/trailing
 * cells so the first of the month lands on Monday's column and the row count
 * is a whole number of weeks. Pure — tests pin the layout.
 */
export function monthGrid(year: number, month: number): (string | null)[] {
  const firstDow = new Date(year, month - 1, 1).getDay(); // 0 = Sun
  const lead = (firstDow + 6) % 7; // Monday-start offset (Sun gets 6)
  const dim = daysInMonth(year, month);
  const pad = (n: number): string => String(n).padStart(2, '0');
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= dim; day += 1) {
    cells.push(`${year}-${pad(month)}-${pad(day)}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export interface CalendarGridProps {
  year: number;
  month: number;
  /** Currently selected ISO date (highlighted when it is in view). */
  value?: string | null;
  /** ISO `YYYY-MM-DD`; days before this are disabled. */
  minDate?: string;
  /** ISO `YYYY-MM-DD`; days after this are disabled. */
  maxDate?: string;
  /** Called with the picked `YYYY-MM-DD`. */
  onSelect(iso: string): void;
}

export function CalendarGrid({ year, month, value, minDate, maxDate, onSelect }: CalendarGridProps) {
  const { colors } = useTheme();
  const todayIso = todayLocal();
  const monthLabel = formatMonthLabel(year, month);

  const isToday = (iso: string): boolean => iso === todayIso;
  const isSelected = (iso: string): boolean => iso === value;
  const isDisabled = (iso: string): boolean =>
    (minDate !== undefined && iso < minDate) || (maxDate !== undefined && iso > maxDate);

  const cells = monthGrid(year, month);

  return (
    <View>
      <View className="flex-row mb-1">
        {WEEKDAY_LABELS.map((label) => (
          <Text
            key={label}
            className="text-center text-xs leading-4 font-sans-bold text-muted-foreground"
            style={{
              width: COLUMN_WIDTH,
              color: colors.textSecondary,
              fontFamily: geistWeights.bold,
            }}
          >
            {label}
          </Text>
        ))}
      </View>
      <View className="flex-row flex-wrap">
        {cells.map((iso, index) =>
          iso === null ? (
            <View
              key={`blank-${index}`}
              className="min-h-[44px] items-center justify-center rounded-full"
              style={{ width: COLUMN_WIDTH, aspectRatio: 1, minHeight: 44 }}
            />
          ) : (
            <Pressable
              key={iso}
              onPress={() => onSelect(iso)}
              disabled={isDisabled(iso)}
              className={cn(
                'min-h-[44px] items-center justify-center rounded-full',
                isToday(iso) && 'border-[1.5px] border-primary',
                isSelected(iso) && 'bg-primary',
              )}
              style={[
                {
                  width: COLUMN_WIDTH,
                  aspectRatio: 1,
                  minHeight: 44,
                  borderRadius: 9999,
                },
                isToday(iso) && { borderWidth: 1.5, borderColor: colors.accent },
                isSelected(iso) && { backgroundColor: colors.daySelectedBg },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${Number(iso.slice(8, 10))} ${monthLabel}`}
              accessibilityState={{ selected: isSelected(iso), disabled: isDisabled(iso) }}
              testID={`calendar-day-${iso}`}
            >
              <Text
                className={cn(
                  'text-[15px] leading-5',
                  isToday(iso) || isSelected(iso)
                    ? 'font-sans-bold'
                    : isDisabled(iso)
                      ? 'font-sans'
                      : 'font-sans-semibold',
                )}
                style={[
                  {
                    color: colors.text,
                    fontFamily: geistWeights.semiBold,
                  },
                  isToday(iso) && {
                    color: colors.accent,
                    fontFamily: geistWeights.bold,
                    fontWeight: '700',
                  },
                  isSelected(iso) && {
                    color: colors.onDaySelected,
                    fontFamily: geistWeights.bold,
                    fontWeight: '700',
                  },
                  isDisabled(iso) && {
                    color: colors.handle,
                    fontFamily: geistWeights.regular,
                    fontWeight: '400',
                  },
                ]}
              >
                {Number(iso.slice(8, 10))}
              </Text>
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}
