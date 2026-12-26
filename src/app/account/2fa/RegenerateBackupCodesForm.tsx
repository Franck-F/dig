'use client';

import { useState, useTransition } from 'react';

import { regenerateBackupCodes, type TotpRegenerateBackupState } from '@/lib/actions/two-factor';
import styles from './two-factor.module.css';

/**
 * Lets the user mint a new set of 10 backup codes after proving
 * possession of the second factor with a fresh TOTP code. Any
 * remaining old codes are invalidated unconditionally — we don't
 * keep a "rolling pool" because the user explicitly asked to
 * regenerate (typically because the old list was lost or leaked).
 */
export default function RegenerateBackupCodesForm({
  remaining,
}: {
  remaining: number;
}) {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<TotpRegenerateBackupState>({ status: 'idle' });
  const [acked, setAcked] = useState(false);

  if (state.status === 'success') {
    const codes = state.backupCodes;
    return (
      <section className={styles.codesPanel}>
        <div className={styles.eyebrow}>
          Nouveaux codes de secours
        </div>
        <h3 className={styles.codesHeading}>
          ✅ 10 nouveaux codes générés
        </h3>
        <p className={styles.codesCopy}>
          Conserve-les en lieu sûr. Tes anciens codes sont définitivement invalidés.
        </p>
        <pre className={styles.backupCodes}>
          {codes.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </pre>
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(codes.join('\n'))}
          className="dz-btn dz-btn-ghost"
        >
          Copier la liste
        </button>
        <label className={styles.confirmationLabel}>
          <input
            type="checkbox"
            checked={acked}
            onChange={(e) => setAcked(e.target.checked)}
            style={{ marginTop: 3 }}
          />
          <span>
            J&apos;ai sauvegardé ces codes en lieu sûr.
          </span>
        </label>
        <button
          type="button"
          disabled={!acked}
          onClick={() => {
            setOpen(false);
            setState({ status: 'idle' });
            setAcked(false);
          }}
          className="dz-btn dz-btn-primary"
          style={{ opacity: acked ? 1 : 0.5, cursor: acked ? 'pointer' : 'not-allowed' }}
        >
          Fermer
        </button>
      </section>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={styles.secondaryButton}>
        Régénérer mes codes de secours
      </button>
    );
  }

  return (
    <form
      action={(formData) => {
        startTransition(async () => {
          const res = await regenerateBackupCodes(formData);
          setState(res);
        });
      }}
      className={styles.codesPanel}
    >
      <div className={styles.eyebrow}>
        Confirmation
      </div>
      <h3 className={styles.codesHeading}>
        Régénérer 10 nouveaux codes
      </h3>
      <p className={styles.codesCopy}>
        Saisis un code à 6 chiffres frais (depuis ton appli) pour confirmer la régénération.
        {remaining > 0
          ? ` Les ${remaining} code${remaining > 1 ? 's' : ''} de secours actuel${remaining > 1 ? 's' : ''} ${remaining > 1 ? 'seront' : 'sera'} invalidé${remaining > 1 ? 's' : ''}.`
          : ' Tous tes codes de secours actuels seront invalidés.'}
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
      {state.status === 'error' && (
        <div
          role="alert"
          className={styles.formError}
        >
          {state.error === 'invalid_code' && 'Code invalide. Vérifie l\'horloge ou réessaie.'}
          {state.error === 'locked' && 'Trop de tentatives. Réessaie dans quelques minutes.'}
          {state.error === 'not_enabled' && '2FA non activée — rien à régénérer.'}
          {(state.error === 'unauthenticated' || state.error === 'unknown') && "Erreur. Réessaie."}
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
          style={{ opacity: pending ? 0.7 : 1 }}
        >
          {pending ? 'Régénération…' : 'Confirmer'}
        </button>
      </div>
    </form>
  );
}
