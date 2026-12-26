import Link from 'next/link';
import { redirect } from 'next/navigation';

import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getDpoEmail } from '@/lib/contact';
import DisableTotpForm from './DisableTotpForm';
import RegenerateBackupCodesForm from './RegenerateBackupCodesForm';
import styles from './two-factor.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Double authentification · Digizelle' };

/** Account security overview for the user's TOTP setup and recovery options. */
export default async function TwoFactorPage() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect('/login?next=/account/2fa');

  const me = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      totpEnabledAt: true,
      totpBackupCodeHashes: true,
      communityMember: { select: { isModerator: true } },
      mentorProfile: { select: { status: true } },
    },
  });
  if (!me) redirect('/login');

  const isAdmin = me.role === 'ADMIN';
  const isModerator = Boolean(me.communityMember?.isModerator);
  const isActiveMentor = me.mentorProfile?.status === 'ACTIVE';
  const isPrivileged = isAdmin || isModerator || isActiveMentor;
  const enabled = Boolean(me.totpEnabledAt);
  const roleLabel = isAdmin
    ? 'les administrateurs'
    : isModerator
      ? 'les modérateurs et modératrices'
      : 'les mentors actifs';

  return (
    <main className={styles.page} data-two-factor="overview">
      <Link href="/account/settings" className={styles.back}>
        <span aria-hidden>←</span> Paramètres
      </Link>

      <header className={styles.hero}>
        <p className={styles.eyebrow}>Sécurité du compte</p>
        <h1 className={styles.title}>Double authentification</h1>
        <p className={styles.lead}>
          Ajoute une confirmation par application à la connexion pour mieux protéger ton compte.
          {isPrivileged && ` Elle est obligatoire pour ${roleLabel}.`}
        </p>
      </header>

      <div className={styles.stateGrid}>
        <section className={`${styles.statusPanel} ${enabled ? styles.statusPanelActive : styles.statusPanelInactive}`}>
          <div className={styles.stateIcon} aria-hidden>{enabled ? '✓' : '!'}</div>
          <div className={styles.statusTop}>
            <div>
              <p className={styles.statusLabel}>État de protection</p>
              <h2 className={styles.statusTitle}>{enabled ? 'La 2FA est activée' : 'La 2FA est désactivée'}</h2>
              <p className={styles.statusCopy}>
                {enabled
                  ? `Activée le ${new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(me.totpEnabledAt!)}.`
                  : 'Utilise une application d’authentification pour générer un code à chaque connexion.'}
              </p>
            </div>
            <span className={styles.statusPill}>{enabled ? 'Protégé' : 'À configurer'}</span>
          </div>
          {enabled ? (
            <div className={styles.statusMeta}>
              Codes de secours encore disponibles
              <strong className={styles.backupCount}>{me.totpBackupCodeHashes.length} sur 10</strong>
            </div>
          ) : (
            <Link href="/account/2fa/setup" className="dz-btn dz-btn-primary" style={{ display: 'inline-flex', marginTop: 18 }}>
              Configurer la 2FA <span aria-hidden>→</span>
            </Link>
          )}
        </section>

        {enabled ? (
          <section className={styles.statusPanel}>
            <p className={styles.statusLabel}>Récupération du compte</p>
            <h2 className={styles.statusTitle}>Codes de secours</h2>
            <p className={styles.statusCopy}>
              Chaque code ne peut être utilisé qu’une seule fois. Régénère-les si tu les as perdus ou s’ils ne sont plus sûrs.
            </p>
            <RegenerateBackupCodesForm remaining={me.totpBackupCodeHashes.length} />
          </section>
        ) : (
          <section className={styles.statusPanel}>
            <p className={styles.statusLabel}>À prévoir</p>
            <h2 className={styles.statusTitle}>Garde un accès de secours</h2>
            <p className={styles.statusCopy}>
              Après la configuration, sauvegarde les codes de secours hors de ton téléphone. Ils permettent de récupérer l’accès si tu changes d’appareil.
            </p>
          </section>
        )}
      </div>

      {enabled && (isPrivileged ? (
        <section className={`${styles.lockedNotice} ${styles.dangerPanel}`}>
          <strong>Protection requise pour {roleLabel}.</strong> Pour la désactiver ou réinitialiser l’accès, contacte un·e administrateur·rice ou {getDpoEmail()}.
        </section>
      ) : <DisableTotpForm />)}
    </main>
  );
}
