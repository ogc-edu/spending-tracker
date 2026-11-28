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
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import {
  PayrollService,
  type PaycheckOverview,
  type PaycheckPlanView,
} from '@/services/PayrollService';
import { useToast } from '@/components/ToastProvider';
import { PayslipSheet } from '@/components/PayslipSheet';
import { AccountSwatch, type AccountCardType } from '@/components/ui/AccountSwatch';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Money } from '@/components/ui/Money';
import { SettingsGroup, SettingsRow } from '@/components/ui/SettingsGroup';
import { Text } from '@/components/ui/text';
import { formatSen } from '@/utils/money';
import { formatBasisPoints } from '@/utils/percent';
import { accountCardColor, accountShades, useTheme } from '@/theme';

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
  const shades = useMemo(
    () => accountShades(overview?.depositAccounts ?? []),
    [overview?.depositAccounts],
  );

  const confirmPayslip = async (netPaySen: number) => {
    if (!receiving) return;
    await service.receivePayslip(receiving.plan.id, netPaySen);
    setReceiving(null);
    toast.show(`${formatSen(netPaySen)} allocated`);
    await load();
  };

  return (
    <View
      className="flex-1 bg-background"
      testID="paycheck-screen"
    >
      <ScrollView
        contentContainerStyle={{
          padding: 16,
          gap: 20,
          paddingBottom: Math.max(insets.bottom, 16) + 32,
        }}
      >
        {error ? (
          <Card tone="danger" className="p-3.5">
            <Text
              className="text-xs leading-4 font-sans-medium text-destructive"
            >
              {error}
            </Text>
          </Card>
        ) : null}

        {overview && !active ? (
          <Card
            className="bg-card border-border rounded-2xl p-2"
          >
            <EmptyState
              headline="No paycheck plan yet"
              caption="A plan splits each payslip across your wallets — fixed amounts, a percentage of your pay, and where the leftover goes."
              icon="wallet-outline"
            />
          </Card>
        ) : null}

        {active ? (
          <ActivePlanCard
            view={active}
            shades={shades}
            onReceive={() => setReceiving(active)}
            onEdit={() => router.push(`/paycheck/${active.plan.id}` as never)}
          />
        ) : null}

        {others.length > 0 ? (
          <SettingsGroup
            title="Other plans"
            footnote="Only the active plan is applied when a payslip arrives. Open a plan to make it active."
          >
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
          variant="outline"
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
  shades,
  onReceive,
  onEdit,
}: {
  view: PaycheckPlanView;
  shades: Map<number, number>;
  onReceive(): void;
  onEdit(): void;
}) {
  const { colors, scheme } = useTheme();
  const { plan, lines, split, leftoverAccount, goal } = view;

  const barMuted = colors.barMuted;
  const barTotal = Math.max(plan.netPaySen, split.allocatedSen, 1);
  const segments = useMemo(() => {
    const list: { key: string; pct: number; color: string }[] = [];
    for (const { line, account, amountSen } of lines) {
      if (amountSen <= 0) continue;
      list.push({
        key: `line-${line.id}`,
        pct: Math.max(2, (amountSen / barTotal) * 100),
        color: accountCardColor(account.type, scheme, shades.get(account.id) ?? 0),
      });
    }
    if (split.leftoverSen > 0) {
      list.push({
        key: 'leftover',
        pct: Math.max(2, (split.leftoverSen / barTotal) * 100),
        color: leftoverAccount
          ? accountCardColor(
              leftoverAccount.type,
              scheme,
              shades.get(leftoverAccount.id) ?? 0,
            )
          : barMuted,
      });
    }
    return list;
  }, [lines, split.leftoverSen, leftoverAccount, barTotal, scheme, shades, barMuted]);

  return (
    <Card
      className="bg-card border-border rounded-2xl p-5 gap-4"
      testID="paycheck-active-plan"
    >
      {/* Header */}
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 min-w-0 gap-1.5">
          <Badge variant="default" label="Active" icon="checkmark-circle-outline" />
          <Text
            numberOfLines={2}
            className="text-xl leading-7 font-sans-bold text-foreground tracking-tight"
          >
            {plan.name}
          </Text>
        </View>
        <Button
          label="Edit"
          variant="ghost"
          size="sm"
          onPress={onEdit}
          testID="paycheck-edit-active"
        />
      </View>

      {/* Usual net pay */}
      <View className="flex-row items-center justify-between gap-2">
        <Text
          className="text-sm font-sans-medium text-muted-foreground"
        >
          Usual net pay
        </Text>
        <Money amountInSen={plan.netPaySen} size="M" />
      </View>

      {/* Multi-segment horizontal allocation bar */}
      {segments.length > 0 ? (
        <View
          className="h-2.5 w-full rounded-full overflow-hidden flex-row bg-secondary gap-0.5"
          accessibilityLabel="Paycheck allocation distribution"
        >
          {segments.map((seg) => (
            <View
              key={seg.key}
              className="h-full"
              style={{
                width: `${seg.pct}%`,
                backgroundColor: seg.color,
              }}
            />
          ))}
        </View>
      ) : null}

      <View
        className="h-px w-full bg-border"
      />

      {/* Allocation lines */}
      <View className="gap-3">
        {lines.map(({ line, account, amountSen }) => (
          <View
            key={line.id}
            className="flex-row items-center justify-between gap-2.5"
            testID={`paycheck-line-${account.id}`}
          >
            <AccountSwatch
              accountType={account.type as AccountCardType}
              shade={shades.get(account.id)}
            />
            <View className="flex-1 min-w-0">
              <Text
                numberOfLines={1}
                className="text-sm leading-5 font-sans-medium text-foreground"
              >
                {account.name}
              </Text>
              {line.kind === 'percent' ? (
                <Text
                  className="text-xs leading-4 font-sans text-muted-foreground"
                >
                  {formatBasisPoints(line.percentBp ?? 0)} of net pay
                </Text>
              ) : null}
            </View>
            <Money amountInSen={amountSen} size="body" />
          </View>
        ))}

        {leftoverAccount ? (
          <View
            className="flex-row items-center justify-between gap-2.5"
            testID="paycheck-leftover"
          >
            <AccountSwatch
              accountType={leftoverAccount.type as AccountCardType}
              shade={shades.get(leftoverAccount.id)}
            />
            <View className="flex-1 min-w-0">
              <Text
                numberOfLines={1}
                className="text-sm leading-5 font-sans-medium text-foreground"
              >
                {leftoverAccount.name}
              </Text>
              <Text
                className="text-xs leading-4 font-sans text-muted-foreground"
              >
                Leftover
              </Text>
            </View>
            <Money amountInSen={Math.max(0, split.leftoverSen)} size="body" />
          </View>
        ) : split.leftoverSen > 0 ? (
          <Text
            className="text-xs leading-4 font-sans text-muted-foreground"
          >
            {formatSen(split.leftoverSen)} stays unallocated.
          </Text>
        ) : null}
      </View>

      {split.leftoverSen < 0 ? (
        <Text
          className="text-xs leading-4 font-sans-medium text-destructive"
        >
          Lines exceed net pay by {formatSen(-split.leftoverSen)}.
        </Text>
      ) : null}

      {/* Savings Goal Progress */}
      {goal ? (
        <View
          className="rounded-xl border border-border bg-secondary p-3.5 gap-2"
          testID="paycheck-goal"
        >
          <View className="flex-row items-center justify-between gap-2">
            <Text
              numberOfLines={1}
              className="flex-1 text-sm font-sans-semibold text-foreground"
            >
              {goal.account.name} goal
            </Text>
            <Badge variant="success" label={`${goal.progress.percent}%`} />
          </View>
          <View
            className="h-2 w-full rounded-full overflow-hidden bg-muted"
          >
            <View
              className="h-full rounded-full bg-primary"
              style={{ width: `${goal.progress.percent}%` }}
            />
          </View>
          <Text
            className="text-xs leading-[17px] font-sans text-muted-foreground"
          >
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
        <Text
          className="text-xs leading-4 font-sans text-muted-foreground"
        >
          Last payslip: {formatSen(plan.lastNetPaySen ?? 0)} on {formatRunDate(plan.lastRunAt)}
        </Text>
      ) : null}

      <Button
        label="Payslip received"
        variant="primary"
        icon="wallet-outline"
        onPress={onReceive}
        testID="paycheck-receive"
      />
    </Card>
  );
}
