/**
 * Paycheck plan editor (plan 022) — /paycheck/[id], id "new" creates a plan.
 *
 * Every cash/bank/e-wallet account is listed with a three-way switch: Off,
 * RM (a fixed amount each payslip) or % (a share of net pay). Below that the
 * leftover account and an optional savings goal. A live summary shows the
 * split at the usual net pay (engine via `draftSplit`), so an over-allocated
 * plan is visible before saving; the service refuses to save one anyway.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { Account } from '@/db/schema';
import type { PayrollLineInput } from '@/repositories/types';
import { draftSplit, lineInputOf, PayrollService } from '@/services/PayrollService';
import { ACCOUNT_TYPE_LABELS } from '@/components/accountMeta';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { KeyboardAwareScrollView } from '@/components/KeyboardAwareScrollView';
import { MoneyInput } from '@/components/MoneyInput';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { useToast } from '@/components/ToastProvider';
import { AccountSwatch, type AccountCardType } from '@/components/ui/AccountSwatch';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/input';
import { OptionTile } from '@/components/ui/OptionTile';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/text';
import { formatSen, formatSenInput, parseMoneyToSen } from '@/utils/money';
import { formatBasisPointsInput, parsePercentToBasisPoints } from '@/utils/percent';
import { accountShades, useTheme } from '@/theme';

type Mode = 'off' | 'fixed' | 'percent';
interface LineDraft {
  mode: Mode;
  amount: string;
  percent: string;
}

const MODE_OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: 'fixed', label: 'RM' },
  { value: 'percent', label: '%' },
] as const;

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function trySen(text: string): number | null {
  try {
    return parseMoneyToSen(text);
  } catch {
    return null;
  }
}

function tryBp(text: string): number | null {
  try {
    return parsePercentToBasisPoints(text);
  } catch {
    return null;
  }
}

export default function PaycheckPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const planId = isNew ? null : Number(id);
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { authService } = useAuth();
  const toast = useToast();
  const { colors } = useTheme();

  const service = useMemo(() => {
    const repos = repositories();
    return new PayrollService(repos.payroll, repos.accounts, authService);
  }, [authService]);

  const [loaded, setLoaded] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [isActive, setIsActive] = useState(false);
  const [name, setName] = useState('');
  const [netPay, setNetPay] = useState('');
  const [drafts, setDrafts] = useState<Record<number, LineDraft>>({});
  const [leftoverAccountId, setLeftoverAccountId] = useState<number | null>(null);
  const [goalOn, setGoalOn] = useState(false);
  const [goalAccountId, setGoalAccountId] = useState<number | null>(null);
  const [goalAmount, setGoalAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: isNew ? 'New plan' : 'Edit plan' });
  }, [navigation, isNew]);

  const load = useCallback(async () => {
    try {
      const overview = await service.overview();
      setAccounts(overview.depositAccounts);
      const next: Record<number, LineDraft> = {};
      for (const account of overview.depositAccounts) {
        next[account.id] = { mode: 'off', amount: '', percent: '' };
      }
      const view = planId !== null ? overview.plans.find((p) => p.plan.id === planId) : undefined;
      if (view) {
        setName(view.plan.name);
        setNetPay(formatSenInput(view.plan.netPaySen));
        setIsActive(view.plan.isActive);
        for (const { line } of view.lines) {
          const input = lineInputOf(line);
          next[line.accountId] =
            input.kind === 'percent'
              ? { mode: 'percent', amount: '', percent: formatBasisPointsInput(input.percentBp) }
              : { mode: 'fixed', amount: formatSenInput(input.amountSen), percent: '' };
        }
        setLeftoverAccountId(view.plan.leftoverAccountId);
        setGoalOn(view.plan.goalSen !== null);
        setGoalAccountId(view.plan.goalAccountId);
        setGoalAmount(view.plan.goalSen !== null ? formatSenInput(view.plan.goalSen) : '');
      }
      setDrafts(next);
      setLoaded(true);
    } catch (err: unknown) {
      setError(errMsg(err));
    }
  }, [service, planId]);

  // Load once on first focus; re-focusing must not wipe edits in progress.
  useFocusEffect(
    useCallback(() => {
      if (!loaded) void load();
    }, [load, loaded]),
  );

  const updateDraft = (accountId: number, patch: Partial<LineDraft>) => {
    setDrafts((prev) => ({ ...prev, [accountId]: { ...prev[accountId]!, ...patch } }));
    setError(null);
  };

  /** Lines that parse cleanly — what the live summary shows. */
  const previewLines = useMemo(() => {
    const lines: PayrollLineInput[] = [];
    for (const account of accounts) {
      const draft = drafts[account.id];
      if (!draft || draft.mode === 'off') continue;
      if (draft.mode === 'fixed') {
        const sen = trySen(draft.amount);
        if (sen !== null && sen > 0) lines.push({ accountId: account.id, kind: 'fixed', amountSen: sen });
      } else {
        const bp = tryBp(draft.percent);
        if (bp !== null && bp > 0) lines.push({ accountId: account.id, kind: 'percent', percentBp: bp });
      }
    }
    return lines;
  }, [accounts, drafts]);

  const netPaySen = trySen(netPay) ?? 0;
  const split = useMemo(
    () => draftSplit(netPaySen, previewLines, leftoverAccountId),
    [netPaySen, previewLines, leftoverAccountId],
  );
  const shades = useMemo(() => accountShades(accounts), [accounts]);
  const nameOf = (accountId: number | null) => accounts.find((a) => a.id === accountId)?.name;

  const overAllocated = split.leftoverSen < 0;
  const allocatedPct =
    netPaySen > 0
      ? Math.round((split.allocatedSen / netPaySen) * 100)
      : split.allocatedSen > 0
        ? 101
        : 0;
  const barWidthPct = Math.max(0, Math.min(100, allocatedPct));

  const save = async () => {
    // Strict parse for saving: a line switched on must have a valid value.
    const lines: PayrollLineInput[] = [];
    for (const account of accounts) {
      const draft = drafts[account.id];
      if (!draft || draft.mode === 'off') continue;
      try {
        lines.push(
          draft.mode === 'fixed'
            ? { accountId: account.id, kind: 'fixed', amountSen: parseMoneyToSen(draft.amount) }
            : { accountId: account.id, kind: 'percent', percentBp: parsePercentToBasisPoints(draft.percent) },
        );
      } catch (err: unknown) {
        setError(`${account.name}: ${errMsg(err)}`);
        return;
      }
    }
    let goalSen: number | null = null;
    if (goalOn) {
      goalSen = trySen(goalAmount);
      if (goalSen === null || goalSen <= 0) {
        setError('Enter a goal amount');
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      await service.savePlan(
        planId,
        { name, netPaySen, leftoverAccountId, goalAccountId: goalOn ? goalAccountId : null, goalSen },
        lines,
      );
      toast.show(isNew ? 'Plan created' : 'Plan saved');
      router.back();
    } catch (err: unknown) {
      setError(errMsg(err));
      setSaving(false);
    }
  };

  const activate = async () => {
    if (planId === null) return;
    try {
      await service.activate(planId);
      setIsActive(true);
      toast.show('Plan is now active');
    } catch (err: unknown) {
      setError(errMsg(err));
    }
  };

  const remove = async () => {
    if (planId === null) return;
    setSaving(true);
    try {
      await service.deletePlan(planId);
      toast.show('Plan deleted');
      router.back();
    } catch (err: unknown) {
      setError(errMsg(err));
      setSaving(false);
      setConfirmDelete(false);
    }
  };

  if (!loaded) {
    return (
      <View className="flex-1 bg-background p-4">
        {error ? (
          <Text
            className="text-xs font-sans-medium text-destructive"
          >
            {error}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <KeyboardScreen>
      <KeyboardAwareScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(insets.bottom, 24) + 32,
          gap: 20,
        }}
        testID="paycheck-plan-screen"
      >
        <View className="gap-2">
          <Text
            className="text-xs font-sans-semibold tracking-wider text-muted-foreground uppercase"
          >
            PLAN NAME
          </Text>
          <Input
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            placeholder="e.g. Build emergency fund"
            testID="paycheck-plan-name"
          />
        </View>

        <View className="gap-2">
          <Text
            className="text-xs font-sans-semibold tracking-wider text-muted-foreground uppercase"
          >
            USUAL NET PAY
          </Text>
          <MoneyInput
            value={netPay}
            onChangeValue={(next) => {
              setNetPay(next);
              setError(null);
            }}
            accessibilityLabel="Usual net pay in ringgit"
            testID="paycheck-plan-netpay"
          />
          <Text
            className="text-xs leading-4 font-sans text-muted-foreground"
          >
            Prefilled when a payslip arrives; you can change it each time.
          </Text>
        </View>

        {/* Live Allocation Meter */}
        <Card
          tone={overAllocated ? 'danger' : 'plain'}
          className="rounded-2xl p-4 gap-3"
          testID="paycheck-plan-summary"
        >
          <View className="flex-row items-center justify-between gap-2">
            <Text
              className="text-xs font-sans-semibold uppercase tracking-wider text-muted-foreground"
            >
              ALLOCATION METER
            </Text>
            <Badge
              variant={overAllocated ? 'destructive' : allocatedPct === 100 ? 'success' : 'secondary'}
              label={overAllocated ? `${allocatedPct}% · Over 100%` : `${allocatedPct}%`}
            />
          </View>

          <View
            className="h-2 w-full rounded-full overflow-hidden bg-secondary"
          >
            <View
              className={overAllocated ? 'h-full rounded-full bg-destructive' : 'h-full rounded-full bg-primary'}
              style={{ width: `${barWidthPct}%` }}
            />
          </View>

          <View className="gap-1.5">
            <View className="flex-row items-center justify-between gap-2">
              <Text
                className="text-sm font-sans-medium text-muted-foreground"
              >
                Allocated
              </Text>
              <Text
                className="text-sm font-sans-semibold text-foreground tabular-nums"
              >
                {formatSen(split.allocatedSen)} of {formatSen(netPaySen)}
              </Text>
            </View>
            <View className="flex-row items-center justify-between gap-2">
              <Text
                className="text-sm font-sans-medium text-muted-foreground"
              >
                Leftover{leftoverAccountId !== null ? ` → ${nameOf(leftoverAccountId) ?? ''}` : ''}
              </Text>
              <Text
                className={
                  overAllocated
                    ? 'text-sm font-sans-semibold tabular-nums text-destructive'
                    : 'text-sm font-sans-semibold tabular-nums text-foreground'
                }
              >
                {formatSen(split.leftoverSen)}
              </Text>
            </View>
          </View>
        </Card>

        {/* Per-wallet split cards */}
        <View className="gap-2.5">
          <Text
            className="text-xs font-sans-semibold tracking-wider text-muted-foreground uppercase"
          >
            SPLIT
          </Text>
          {accounts.map((account) => {
            const draft = drafts[account.id] ?? { mode: 'off', amount: '', percent: '' };
            const credit = split.credits.find((c) => c.accountId === account.id);
            const lineSen = credit ? credit.amountSen - credit.leftoverSen : 0;
            return (
              <Card
                key={account.id}
                className="bg-card border-border rounded-2xl p-4 gap-3"
                testID={`paycheck-plan-line-${account.id}`}
              >
                <View className="flex-row items-center justify-between gap-2.5">
                  <AccountSwatch
                    accountType={account.type as AccountCardType}
                    shade={shades.get(account.id)}
                  />
                  <Text
                    className="flex-1 text-sm font-sans-semibold text-foreground"
                    numberOfLines={1}
                  >
                    {account.name}
                  </Text>
                  {draft.mode === 'percent' && lineSen > 0 ? (
                    <Text
                      className="text-xs font-sans-medium text-muted-foreground tabular-nums"
                    >
                      {formatSen(lineSen)}
                    </Text>
                  ) : null}
                </View>

                <SegmentedControl
                  options={MODE_OPTIONS}
                  value={draft.mode}
                  onChange={(mode) => updateDraft(account.id, { mode: mode as Mode })}
                  accessibilityLabel={`${account.name} allocation type`}
                  testID={`paycheck-plan-mode-${account.id}`}
                />

                {draft.mode === 'fixed' ? (
                  <MoneyInput
                    value={draft.amount}
                    onChangeValue={(amount) => updateDraft(account.id, { amount })}
                    accessibilityLabel={`${account.name} amount in ringgit`}
                    testID={`paycheck-plan-amount-${account.id}`}
                  />
                ) : null}

                {draft.mode === 'percent' ? (
                  <View className="flex-row items-center gap-2.5">
                    <Input
                      value={draft.percent}
                      onChangeText={(percent) => updateDraft(account.id, { percent })}
                      keyboardType="decimal-pad"
                      placeholder="30"
                      className="flex-1"
                      accessibilityLabel={`${account.name} percentage of net pay`}
                      testID={`paycheck-plan-percent-${account.id}`}
                    />
                    <Text
                      className="text-sm font-sans-medium text-muted-foreground"
                    >
                      % of net pay
                    </Text>
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>

        {/* Leftover Wallet OptionTiles */}
        <View className="gap-2">
          <Text
            className="text-xs font-sans-semibold tracking-wider text-muted-foreground uppercase"
          >
            LEFTOVER GOES TO
          </Text>
          <View className="gap-2">
            <OptionTile
              name="Keep unallocated"
              kind="Stays unassigned"
              swatchColor={colors.barMuted}
              selected={leftoverAccountId === null}
              onPress={() => setLeftoverAccountId(null)}
              testID="paycheck-plan-leftover-none"
            />
            {accounts.map((account) => (
              <OptionTile
                key={account.id}
                name={account.name}
                kind={ACCOUNT_TYPE_LABELS[account.type as keyof typeof ACCOUNT_TYPE_LABELS] ?? account.type}
                accountType={account.type as AccountCardType}
                shade={shades.get(account.id)}
                selected={leftoverAccountId === account.id}
                onPress={() => setLeftoverAccountId(account.id)}
                testID={`paycheck-plan-leftover-${account.id}`}
              />
            ))}
          </View>
        </View>

        {/* Savings Goal Toggle */}
        <Card
          className="bg-card border-border rounded-2xl p-4 gap-3"
        >
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 min-w-0">
              <Text
                className="text-xs font-sans-semibold tracking-wider text-muted-foreground uppercase"
              >
                SAVINGS GOAL
              </Text>
              <Text
                className="text-xs font-sans text-muted-foreground mt-0.5"
              >
                Track target balance progress in one wallet
              </Text>
            </View>
            <Switch
              value={goalOn}
              onValueChange={(on: boolean) => {
                setGoalOn(on);
                if (on && goalAccountId === null) {
                  setGoalAccountId(previewLines[0]?.accountId ?? accounts[0]?.id ?? null);
                }
              }}
              accessibilityLabel="Savings goal"
              testID="paycheck-plan-goal-switch"
            />
          </View>

          {goalOn ? (
            <View className="gap-3 pt-1">
              <View className="gap-2">
                {accounts.map((account) => (
                  <OptionTile
                    key={account.id}
                    name={account.name}
                    kind={ACCOUNT_TYPE_LABELS[account.type as keyof typeof ACCOUNT_TYPE_LABELS] ?? account.type}
                    accountType={account.type as AccountCardType}
                    shade={shades.get(account.id)}
                    selected={goalAccountId === account.id}
                    onPress={() => setGoalAccountId(account.id)}
                    testID={`paycheck-plan-goal-account-${account.id}`}
                  />
                ))}
              </View>
              <MoneyInput
                value={goalAmount}
                onChangeValue={(next) => {
                  setGoalAmount(next);
                  setError(null);
                }}
                accessibilityLabel="Goal amount in ringgit"
                testID="paycheck-plan-goal-amount"
              />
            </View>
          ) : null}
        </Card>

        {error ? (
          <Text
            className="text-xs font-sans-medium text-destructive"
            testID="paycheck-plan-error"
          >
            {error}
          </Text>
        ) : null}

        <View className="gap-2.5">
          <Button
            label={isNew ? 'Create plan' : 'Save plan'}
            variant="primary"
            busy={saving}
            disabled={saving}
            onPress={() => void save()}
            testID="paycheck-plan-save"
          />
          {!isNew && !isActive ? (
            <Button
              label="Make this the active plan"
              variant="secondary"
              disabled={saving}
              onPress={() => void activate()}
              testID="paycheck-plan-activate"
            />
          ) : null}
          {!isNew ? (
            <Button
              label="Delete plan"
              variant="ghost"
              disabled={saving}
              onPress={() => setConfirmDelete(true)}
              testID="paycheck-plan-delete"
            />
          ) : null}
        </View>
      </KeyboardAwareScrollView>

      <ConfirmSheet
        visible={confirmDelete}
        title="Delete this plan?"
        message="Wallet balances stay as they are; only the plan is removed."
        busy={saving}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </KeyboardScreen>
  );
}
