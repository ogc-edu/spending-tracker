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
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import type { Account } from '@/db/schema';
import type { PayrollLineInput } from '@/repositories/types';
import { draftSplit, lineInputOf, PayrollService } from '@/services/PayrollService';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { MoneyInput } from '@/components/MoneyInput';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { useToast } from '@/components/ToastProvider';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { formatSen, formatSenInput, parseMoneyToSen } from '@/utils/money';
import { formatBasisPointsInput, parsePercentToBasisPoints } from '@/utils/percent';
import { geistWeights, radius, spacing, tabularNumsVariant, typography, useTheme } from '@/theme';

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
  const nameOf = (accountId: number | null) => accounts.find((a) => a.id === accountId)?.name;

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
      <View style={[styles.screen, { backgroundColor: colors.bg }]}>
        {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
      </View>
    );
  }

  const inputStyle = [
    styles.textInput,
    { backgroundColor: colors.fill, color: colors.text, borderColor: colors.chipBorder },
  ];

  return (
    <KeyboardScreen>
      <ScrollView
        style={[styles.screen, { backgroundColor: colors.bg }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="paycheck-plan-screen"
      >
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>PLAN NAME</Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            placeholder="e.g. Build emergency fund"
            placeholderTextColor={colors.textTertiary}
            style={inputStyle}
            testID="paycheck-plan-name"
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>USUAL NET PAY</Text>
          <MoneyInput
            value={netPay}
            onChangeValue={(next) => {
              setNetPay(next);
              setError(null);
            }}
            accessibilityLabel="Usual net pay in ringgit"
            testID="paycheck-plan-netpay"
          />
          <Text style={[styles.hint, { color: colors.textTertiary }]}>
            Prefilled when a payslip arrives; you can change it each time.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>SPLIT</Text>
          {accounts.map((account) => {
            const draft = drafts[account.id] ?? { mode: 'off', amount: '', percent: '' };
            const credit = split.credits.find((c) => c.accountId === account.id);
            const lineSen = credit ? credit.amountSen - credit.leftoverSen : 0;
            return (
              <View
                key={account.id}
                style={[styles.lineCard, { backgroundColor: colors.surface, borderColor: colors.separator }]}
                testID={`paycheck-plan-line-${account.id}`}
              >
                <View style={styles.lineHeader}>
                  <Text style={[styles.lineName, { color: colors.text }]} numberOfLines={1}>
                    {account.name}
                  </Text>
                  {draft.mode === 'percent' && lineSen > 0 ? (
                    <Text style={[styles.lineAmount, { color: colors.textSecondary }]}>{formatSen(lineSen)}</Text>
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
                  <View style={styles.percentRow}>
                    <TextInput
                      value={draft.percent}
                      onChangeText={(percent) => updateDraft(account.id, { percent })}
                      keyboardType="decimal-pad"
                      placeholder="30"
                      placeholderTextColor={colors.textTertiary}
                      style={[inputStyle, styles.flex]}
                      accessibilityLabel={`${account.name} percentage of net pay`}
                      testID={`paycheck-plan-percent-${account.id}`}
                    />
                    <Text style={[styles.percentSign, { color: colors.textSecondary }]}>% of net pay</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>LEFTOVER GOES TO</Text>
          <View style={styles.chips}>
            <Chip
              label="Keep unallocated"
              selected={leftoverAccountId === null}
              onPress={() => setLeftoverAccountId(null)}
              testID="paycheck-plan-leftover-none"
            />
            {accounts.map((account) => (
              <Chip
                key={account.id}
                label={account.name}
                selected={leftoverAccountId === account.id}
                onPress={() => setLeftoverAccountId(account.id)}
                testID={`paycheck-plan-leftover-${account.id}`}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.lineHeader}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>SAVINGS GOAL</Text>
            <Switch
              value={goalOn}
              onValueChange={(on: boolean) => {
                setGoalOn(on);
                if (on && goalAccountId === null) setGoalAccountId(previewLines[0]?.accountId ?? accounts[0]?.id ?? null);
              }}
              accessibilityLabel="Savings goal"
              testID="paycheck-plan-goal-switch"
            />
          </View>
          {goalOn ? (
            <>
              <View style={styles.chips}>
                {accounts.map((account) => (
                  <Chip
                    key={account.id}
                    label={account.name}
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
            </>
          ) : null}
        </View>

        <View style={[styles.summary, { backgroundColor: colors.fill }]} testID="paycheck-plan-summary">
          <View style={styles.lineHeader}>
            <Text style={[styles.summaryText, { color: colors.textSecondary }]}>Allocated</Text>
            <Text style={[styles.summaryMoney, { color: colors.text }]}>
              {formatSen(split.allocatedSen)} of {formatSen(netPaySen)}
            </Text>
          </View>
          <View style={styles.lineHeader}>
            <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
              Leftover{leftoverAccountId !== null ? ` → ${nameOf(leftoverAccountId) ?? ''}` : ''}
            </Text>
            <Text
              style={[styles.summaryMoney, { color: split.leftoverSen < 0 ? colors.danger : colors.text }]}
            >
              {formatSen(split.leftoverSen)}
            </Text>
          </View>
        </View>

        {error ? (
          <Text style={[styles.error, { color: colors.danger }]} testID="paycheck-plan-error">
            {error}
          </Text>
        ) : null}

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
      </ScrollView>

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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.screenX, paddingBottom: spacing.xxl * 2, gap: spacing.sectionGap },
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  label: { fontSize: typography.sectionCaps, fontFamily: geistWeights.semiBold, letterSpacing: 0.6 },
  hint: { fontSize: typography.caption, fontFamily: geistWeights.regular },
  textInput: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    fontSize: typography.bodyLarge,
    fontFamily: geistWeights.regular,
  },
  lineCard: {
    borderRadius: radius.group,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.sm,
  },
  lineHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  lineName: { flex: 1, fontSize: typography.body, fontFamily: geistWeights.semiBold },
  lineAmount: { fontSize: typography.caption, fontFamily: geistWeights.medium, fontVariant: tabularNumsVariant },
  percentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  percentSign: { fontSize: typography.body, fontFamily: geistWeights.medium },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.chipGap },
  summary: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  summaryText: { fontSize: typography.body, fontFamily: geistWeights.medium },
  summaryMoney: { fontSize: typography.body, fontFamily: geistWeights.semiBold, fontVariant: tabularNumsVariant },
  error: { fontSize: typography.caption, fontFamily: geistWeights.regular },
});
