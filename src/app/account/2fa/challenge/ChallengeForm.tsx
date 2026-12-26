'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { verifyTotpChallenge, type TotpChallengeState } from '@/lib/actions/two-factor';
import styles from '../two-factor.module.css';

export default function ChallengeForm({ next }: { next: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<TotpChallengeState>({ status: 'idle' });
  const [mode, setMode] = useState<'totp' | 'backup'>('totp');

  const onSubmit = (formData: FormData) => {
    startTransition(async () => {
      const res = await verifyTotpChallenge(formData);
      setState(res);
      if (res.status === 'success') {
        router.push(next);
        router.refresh();
      }
    });
  };

  const errKey = state.status === 'error' ? state.error : null;

  return (
    <form
      action={onSubmit}
      className={styles.challengePanel}
    >
      <input type="hidden" name="mode" value={mode} />
      <label htmlFor="totp-code" className="dz-label">
        {mode === 'totp' ? 'Code à 6 chiffres' : 'Code de secours'}
      </label>
      <input
        id="totp-code"
        name="code"
        inputMode={mode === 'totp' ? 'numeric' : 'text'}
        autoComplete="one-time-code"
        required
        autoFocus
        placeholder={mode === 'totp' ? '123 456' : 'xxxxx-xxxxx'}
        className={styles.challengeInput}
      />

      {errKey && (
        <div
          role="alert"
          className={styles.formError}
        >
          {errKey === 'invalid_code'
            ? 'Code incorrect. Vérifie l\'horloge ou utilise un code de secours.'
            : errKey === 'locked'
              ? 'Trop de tentatives. Réessaie dans quelques minutes.'
              : errKey === 'not_enabled'
                ? '2FA non configurée. Termine d\'abord la configuration.'
                : 'Une erreur est survenue. Réessaie.'}
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="dz-btn dz-btn-primary dz-btn-lg"
        style={{ width: '100%', marginTop: 14, opacity: pending ? 0.7 : 1 }}
      >
        {pending ? 'Vérification…' : 'Confirmer'}
      </button>

      <button
        type="button"
        onClick={() => {
          setMode((m) => (m === 'totp' ? 'backup' : 'totp'));
          setState({ status: 'idle' });
        }}
        className={styles.textButton}
      >
        {mode === 'totp' ? 'Utiliser un code de secours →' : '← Revenir au code TOTP'}
      </button>
    </form>
  );
}
