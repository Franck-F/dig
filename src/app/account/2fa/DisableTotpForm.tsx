'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { disableTotp, type TotpDisableState } from '@/lib/actions/two-factor';
import styles from './two-factor.module.css';

export default function DisableTotpForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<TotpDisableState>({ status: 'idle' });
  const [open, setOpen] = useState(false);

  const onSubmit = (formData: FormData) => {
    startTransition(async () => {
      const res = await disableTotp(formData);
      setState(res);
      if (res.status === 'success') {
        router.refresh();
      }
    });
  };

  if (state.status === 'success') {
    return (
      <section className={`${styles.successNotice} ${styles.successText}`}>
        2FA désactivée. Tu peux la réactiver à tout moment depuis cette page.
      </section>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={styles.dangerTrigger}>
        Désactiver la 2FA
      </button>
    );
  }

  const errKey = state.status === 'error' ? state.error : null;

  return (
    <form action={onSubmit} className={styles.dangerForm}>
      <div className={styles.statusLabel}>
        Confirmation requise
      </div>
      <h2 className={styles.dangerHeading}>
        Désactiver la 2FA
      </h2>
      <p className={styles.dangerCopy}>
        Saisis un code à 6 chiffres frais (depuis ton application) pour prouver la possession
        du second facteur. La désactivation supprime aussi tes codes de secours.
      </p>
      <input
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        minLength={6}
        maxLength={6}
        pattern="[0-9]{6}"
        placeholder="123 456"
        className={styles.compactInput}
      />
      {errKey && (
        <div
          role="alert"
          className={styles.formError}
        >
          {errKey === 'invalid_code'
            ? 'Code invalide. Réessaie.'
            : errKey === 'locked'
              ? 'Trop de tentatives. Réessaie dans quelques minutes.'
              : errKey === 'is_admin'
                ? 'Les administrateurs ne peuvent pas désactiver la 2FA eux-mêmes.'
                : errKey === 'not_enabled'
                  ? '2FA déjà désactivée.'
                  : 'Une erreur est survenue.'}
        </div>
      )}
      <div className={styles.formActions}>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setState({ status: 'idle' });
          }}
          disabled={pending}
          className="dz-btn dz-btn-ghost"
        >
          Annuler
        </button>
        <button
          type="submit"
          disabled={pending}
          className="dz-btn dz-btn-primary"
        >
          {pending ? 'Désactivation…' : 'Confirmer la désactivation'}
        </button>
      </div>
    </form>
  );
}
