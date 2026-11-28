/**
 * New commitment screen (plan 008 / COM-1) — push screen at /commitments/new.
 * RHF + Zod CommitmentForm with the three shapes (fixed / ongoing / one-time);
 * on success the derived schedule exists implicitly (A3 — nothing else is
 * written; remaining_sen = total for fixed) and we return to the tab whose
 * list refreshes on focus (SQLite is the source of truth, A4).
 */
import { useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { repositories } from '@/db';
import { CommitmentService } from '@/services/CommitmentService';
import { CommitmentForm } from '@/components/CommitmentForm';
import { KeyboardAwareScrollView } from '@/components/KeyboardAwareScrollView';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import { useToast } from '@/components/ToastProvider';
import type { CommitmentInput } from '@/repositories/types';

function errMsg(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export default function NewCommitmentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { authService } = useAuth();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);

  const service = useMemo(() => {
    const repos = repositories();
    return new CommitmentService(repos.commitments, authService);
  }, [authService]);

  const handleSubmit = async (input: CommitmentInput) => {
    setSubmitting(true);
    try {
      await service.create(input);
      toast.show('Commitment added');
      router.back();
    } catch (error: unknown) {
      toast.show(`Could not add commitment: ${errMsg(error)}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardScreen>
      <KeyboardAwareScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(32, insets.bottom + 16),
        }}
        testID="new-commitment-screen"
      >
        <CommitmentForm
          submitLabel="Add commitment"
          onSubmit={handleSubmit}
          submitting={submitting}
          onCancel={() => router.back()}
        />
      </KeyboardAwareScrollView>
    </KeyboardScreen>
  );
}
