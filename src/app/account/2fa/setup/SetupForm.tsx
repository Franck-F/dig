'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { confirmTotpSetup, type TotpSetupState } from '@/lib/actions/two-factor';
import styles from '../two-factor.module.css';

export default function SetupForm({
  secret,
  otpauthUri,
  nextPath,
}: {
  secret: string;
  otpauthUri: string;
  nextPath: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<TotpSetupState>({ status: 'idle' });
  const [acked, setAcked] = useState(false);
  const [secretCopied, setSecretCopied] = useState(false);
  const [codesCopied, setCodesCopied] = useState(false);

  const onSubmit = (formData: FormData) => {
    startTransition(async () => setState(await confirmTotpSetup(formData)));
  };

  if (state.status === 'enabled') {
    const codes = state.backupCodes ?? [];
    return (
      <section className={styles.panel} aria-label="2FA activée">
        <div className={styles.statusTop}>
          <div>
            <p className={styles.eyebrow}>Authentification active</p>
            <h2 className={styles.panelHeading}>Sauvegarde tes codes de secours</h2>
            <p className={styles.panelCopy}>
              Chaque code ne fonctionne qu’une fois. Garde-les dans un endroit sûr : ils te permettront
              d’accéder à ton compte si tu perds ton téléphone. Ils ne seront plus affichés après cette étape.
            </p>
          </div>
          <span className={styles.statusPill}>Activée</span>
        </div>

        <div className={styles.backupCodes} aria-label="Codes de secours">
          {codes.map((code) => <span key={code}>{code}</span>)}
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => {
              void navigator.clipboard?.writeText(codes.join('\n'));
              setCodesCopied(true);
              setTimeout(() => setCodesCopied(false), 2000);
            }}
          >
            {codesCopied ? 'Liste copiée' : 'Copier les codes'}
          </button>
          <span className={styles.panelCopy}>10 codes · à usage unique</span>
        </div>

        <label className={styles.acknowledgement}>
          <input type="checkbox" checked={acked} onChange={(event) => setAcked(event.target.checked)} />
          <span>J’ai sauvegardé ces codes en lieu sûr et compris qu’ils ne seront plus affichés.</span>
        </label>
        <button
          type="button"
          disabled={!acked}
          onClick={() => { router.push(nextPath); router.refresh(); }}
          className={styles.primaryButton}
        >
          Continuer
        </button>
      </section>
    );
  }

  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(otpauthUri)}`;
  const errKey = state.status === 'error' ? state.error : null;

  return (
    <div className={styles.setupGrid}>
      <section className={styles.panel} aria-label="Scanner le QR code">
        <div className={styles.qrLayout}>
          {/* Per-user QR codes are generated at runtime; explicit dimensions prevent layout shift. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.qrImage} src={qrSrc} alt="Code QR pour l’application d’authentification" width={180} height={180} />
          <div>
            <p className={styles.eyebrow}>Étape 1</p>
            <h2 className={styles.panelHeading}>Scanne ce QR avec ton application</h2>
            <p className={styles.panelCopy}>
              Ouvre Google Authenticator ou une application compatible, puis choisis « Ajouter un compte ».
              Tu peux aussi saisir cette clé manuellement.
            </p>
            <code className={styles.secret}>{secret}</code>
            <button
              type="button"
              className={styles.copyButton}
              onClick={() => {
                void navigator.clipboard?.writeText(secret);
                setSecretCopied(true);
                setTimeout(() => setSecretCopied(false), 2000);
              }}
            >
              {secretCopied ? 'Clé copiée' : 'Copier la clé'}
            </button>
          </div>
        </div>
      </section>

      <form action={onSubmit} className={styles.panel} aria-label="Confirmer avec le code">
        <input type="hidden" name="secret" value={secret} />
        <p className={styles.eyebrow}>Étape 2</p>
        <h2 className={styles.panelHeading}>Confirme la configuration</h2>
        <p className={styles.panelCopy}>
          Saisis le code à 6 chiffres affiché dans ton application. Il change régulièrement.
        </p>
        <label htmlFor="totp-code" className={styles.fieldLabel}>Code à 6 chiffres</label>
        <input
          id="totp-code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          minLength={6}
          maxLength={6}
          pattern="[0-9]{6}"
          placeholder="000000"
          className={styles.codeInput}
        />
        {errKey && (
          <div role="alert" className={styles.errorNotice}>
            {errKey === 'invalid_code'
              ? "Code invalide. Vérifie l'heure de ton téléphone et réessaie."
              : errKey === 'already_enabled'
                ? 'La 2FA est déjà activée pour ce compte.'
                : 'Une erreur est survenue. Réessaie.'}
          </div>
        )}
        <button type="submit" disabled={pending} className={styles.primaryButton}>
          {pending ? 'Vérification…' : 'Activer la double authentification'}
        </button>
      </form>
    </div>
  );
}
