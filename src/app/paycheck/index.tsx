/**
 * Paycheck allocation (plan 022) — /paycheck.
 *
 * The active plan sits on top: each line with what it takes at the usual net
 * pay, the leftover and where it goes, the savings goal's progress, and the
 * one button that matters — "Payslip received". Other plans are listed below
 * and can be made active or edited.
 *
 * Values are re-read on focus (SQLite is the source of truth). All money math
 * is in the service/engine; this screen renders and collects input.
 */
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import { PayrollService, type PaycheckOverview, type PaycheckPlanView } from '@/services/PayrollService';
import { useToast } from '@/components/ToastProvider';
import { PayslipSheet } from '@/components/PayslipSheet';
import { Button } from '@/components/ui/Button';
import { SettingsGroup, SettingsRow } from '@/components/ui/SettingsGroup';
import { formatSen } from '@/utils/money';
import { formatBasisPoints } from '@/utils/percent';
import { geistWeights, radius, spacing, tabularNumsVariant, typography, useTheme } from '@/theme';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatRunDate(epochMs: number): string {
  const d = new Date(epochMs);
  return d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function PaycheckScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ receive?: string }>();
  const insets = useSafeAreaInsets();
  const { authService } = useAuth();
  const toast = useToast();
  const { colors } = useTheme();

  const service = useMemo(() => {
    const repos = repositories();
    return new PayrollService(repos.payroll, repos.accounts, authService);
  }, [authService]);

  const [overview, setOverview] = useState<PaycheckOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receiving, setReceiving] = useState<PaycheckPlanView | null>(null);
  const [openedFromParam, setOpenedFromParam] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await service.overview();
      setOverview(next);
      setError(null);
      return next;
    } catch (err: unknown) {
      setError(errMsg(err));
      return null;
    }
  }, [service]);

  useFocusEffect(
    useCallback(() => {
      void load().then((next) => {
        // Home's "Payslip received" lands here with ?receive=1: open the sheet once.
        if (next && params.receive === '1' && !openedFromParam) {
          setOpenedFromParam(true);
          const active = next.plans.find((p) => p.plan.isActive);
          if (active) setReceiving(active);
        }
      });
    }, [load, params.receive, openedFromParam]),
  );

  const active = overview?.plans.find((p) => p.plan.isActive) ?? null;
  const others = overview?.plans.filter((p) => !p.plan.isActive) ?? [];

  const confirmPayslip = async (netPaySen: number) => {
    if (!receiving) return;
    await service.receivePayslip(receiving.plan.id, netPaySen);
    setReceiving(null);
    toast.show(`${formatSen(netPaySen)} allocated`);
    await load();
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]} testID="paycheck-screen">
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 32 }]}
      >
        {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}

        {overview && !active ? (
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No paycheck plan yet</Text>
            <Text style={[styles.caption, { color: colors.textSecondary }]}>
              A plan splits each payslip across your wallets — fixed amounts, a percentage of your pay, and
              where the leftover goes.
            </Text>
          </View>
        ) : null}

        {active ? (
          <ActivePlanCard
            view={active}
            onReceive={() => setReceiving(active)}
            onEdit={() => router.push(`/paycheck/${active.plan.id}` as never)}
          />
        ) : null}

        {others.length > 0 ? (
          <SettingsGroup title="Other plans" footnote="Only the active plan is applied when a payslip arrives. Open a plan to make it active.">
            {others.map((view, index) => (
              <SettingsRow
                key={view.plan.id}
                label={view.plan.name}
                sublabel={`${view.lines.length} ${view.lines.length === 1 ? 'line' : 'lines'} · net pay ${formatSen(view.plan.netPaySen)}`}
                value="Edit"
                chevron
                isLast={index === others.length - 1}
                onPress={() => router.push(`/paycheck/${view.plan.id}` as never)}
                testID={`paycheck-plan-row-${view.plan.id}`}
              />
            ))}
          </SettingsGroup>
        ) : null}

        <Button
          label="New plan"
          variant="ghost"
          icon="add"
          onPress={() => router.push('/paycheck/new' as never)}
          testID="paycheck-new-plan"
        />
      </ScrollView>

      {receiving ? (
        <PayslipSheet
          visible
          view={receiving}
          onConfirm={confirmPayslip}
          onCancel={() => setReceiving(null)}
        />
      ) : null}
    </View>
  );
}

function ActivePlanCard({
  view,
  onReceive,
  onEdit,
}: {
  view: PaycheckPlanView;
  onReceive(): void;
  onEdit(): void;
}) {
  const { colors } = useTheme();
  const { plan, lines, split, leftoverAccount, goal } = view;

  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separatorStrong }]}
      testID="paycheck-active-plan"
    >
      <View style={styles.cardHeader}>
        <View style={styles.flex}>
          <Text style={[styles.overline, { color: colors.textTertiary }]}>ACTIVE PLAN</Text>
          <Text style={[styles.planName, { color: colors.text }]}>{plan.name}</Text>
        </View>
        <Button label="Edit" variant="ghost" onPress={onEdit} testID="paycheck-edit-active" />
      </View>

      <View style={styles.row}>
        <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>Usual net pay</Text>
        <Text style={[styles.money, { color: colors.text }]}>{formatSen(plan.netPaySen)}</Text>
      </View>

      <View style={[styles.divider, { backgroundColor: colors.separator }]} />

      {lines.map(({ line, account, amountSen }) => (
        <View key={line.id} style={styles.row} testID={`paycheck-line-${account.id}`}>
          <View style={styles.flex}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{account.name}</Text>
            {line.kind === 'percent' ? (
              <Text style={[styles.caption, { color: colors.textTertiary }]}>
                {formatBasisPoints(line.percentBp ?? 0)} of net pay
              </Text>
            ) : null}
          </View>
          <Text style={[styles.money, { color: colors.text }]}>{formatSen(amountSen)}</Text>
        </View>
      ))}

      {leftoverAccount ? (
        <View style={styles.row} testID="paycheck-leftover">
          <View style={styles.flex}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{leftoverAccount.name}</Text>
            <Text style={[styles.caption, { color: colors.textTertiary }]}>Leftover</Text>
          </View>
          <Text style={[styles.money, { color: colors.text }]}>{formatSen(Math.max(0, split.leftoverSen))}</Text>
        </View>
      ) : split.leftoverSen > 0 ? (
        <Text style={[styles.caption, { color: colors.textTertiary }]}>
          {formatSen(split.leftoverSen)} stays unallocated.
        </Text>
      ) : null}

      {split.leftoverSen < 0 ? (
        <Text style={[styles.caption, { color: colors.danger }]}>
          Lines exceed net pay by {formatSen(-split.leftoverSen)}.
        </Text>
      ) : null}

      {goal ? (
        <View style={[styles.goal, { backgroundColor: colors.fill }]} testID="paycheck-goal">
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{goal.account.name} goal</Text>
            <Text style={[styles.caption, { color: colors.textSecondary }]}>{goal.progress.percent}%</Text>
          </View>
          <View style={[styles.track, { backgroundColor: colors.track }]}>
            <View
              style={[styles.fill, { width: `${goal.progress.percent}%`, backgroundColor: colors.chartActive }]}
            />
          </View>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>
            {formatSen(goal.progress.balanceSen)} of {formatSen(goal.progress.targetSen)}
            {goal.progress.reached
              ? ' — goal reached. Time to switch to your next plan.'
              : goal.progress.paychecksToGo !== null
                ? ` · about ${goal.progress.paychecksToGo} more ${goal.progress.paychecksToGo === 1 ? 'payslip' : 'payslips'}`
                : ''}
          </Text>
        </View>
      ) : null}

      {plan.lastRunAt !== null ? (
        <Text style={[styles.caption, { color: colors.textTertiary }]}>
          Last payslip: {formatSen(plan.lastNetPaySen ?? 0)} on {formatRunDate(plan.lastRunAt)}
        </Text>
      ) : null}

      <Button label="Payslip received" variant="primary" onPress={onReceive} testID="paycheck-receive" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.screenX, gap: spacing.sectionGap },
  flex: { flex: 1 },
  error: { fontSize: typography.caption },
  empty: { gap: spacing.sm },
  emptyTitle: { fontSize: typography.emphasis, fontFamily: geistWeights.semiBold },
  card: {
    borderRadius: radius.surface,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.cardPaddingX,
    gap: spacing.rowGap,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  overline: { fontSize: typography.header, fontFamily: geistWeights.semiBold, letterSpacing: 0.6 },
  planName: { fontSize: typography.title, fontFamily: geistWeights.bold },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  rowLabel: { fontSize: typography.body, fontFamily: geistWeights.medium },
  caption: { fontSize: typography.caption, fontFamily: geistWeights.regular, lineHeight: 17 },
  money: { fontSize: typography.body, fontFamily: geistWeights.semiBold, fontVariant: tabularNumsVariant },
  divider: { height: StyleSheet.hairlineWidth },
  goal: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  track: { height: 8, borderRadius: radius.progress, overflow: 'hidden' },
  fill: { height: '100%' },
});
