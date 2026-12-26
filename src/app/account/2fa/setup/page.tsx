import Link from 'next/link';
import { redirect } from 'next/navigation';

import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { startTotpSetup } from '@/lib/actions/two-factor';
import SetupForm from './SetupForm';
import styles from '../two-factor.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '2FA · Configuration · Digizelle' };

type Search = { required?: string; next?: string };

function safeNext(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length < 1 || raw.length > 200) return null;
  if (!raw.startsWith('/') || raw.startsWith('//') || /[\\\r\n]/.test(raw)) return null;
  return raw;
}

/**
 * Two-factor setup landing. Generates a fresh secret + provisioning URI
 * server-side and hands them to the client form. The page layout is
 * deliberately compact and structured around three steps so the user
 * sees the whole flow at a glance — no scrolling between QR and code.
 */
export default async function TotpSetupPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect('/login?next=/account/2fa/setup');

  const me = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      totpEnabledAt: true,
      role: true,
      mentorProfile: { select: { status: true } },
      menteeProfile: { select: { id: true } },
    },
  });
  if (!me) redirect('/login');
  if (me.totpEnabledAt) redirect('/account/2fa');

  const sp = await searchParams;
  const required = sp.required === '1';
  // Keep the user's intended destination when the dashboard initiated the
  // security gate. Direct visits to the setup page should still return a
  // mentor to Mentora instead of unexpectedly dropping them in Community.
  const defaultNext = me.role === 'ADMIN'
    ? '/mentora/admin'
    : me.mentorProfile?.status === 'ACTIVE' || me.menteeProfile
      ? '/mentora/dashboard'
      : '/community';
  const requestedNext = safeNext(sp.next);
  const nextPath = me.mentorProfile?.status === 'ACTIVE' && requestedNext === '/account/settings'
    ? '/mentora/dashboard'
    : requestedNext ?? defaultNext;

  const initial = await startTotpSetup();
  if (initial.status !== 'pending') {
    redirect('/account/2fa');
  }

  return (
    <main
      className={styles.page}
      data-two-factor="setup"
    >
      {!required && (
        <Link href="/account/2fa" className={styles.back}>
          <span aria-hidden style={{ fontSize: 14 }}>←</span>
          Sécurité du compte
        </Link>
      )}

      <header className={styles.hero}>
        <p className={styles.eyebrow}>Sécurité du compte · 2FA</p>
        <h1 className={styles.title}>Active la double authentification</h1>
        <p className={styles.lead}>
          Une étape supplémentaire à la connexion qui rend ton compte beaucoup plus difficile à
          compromettre, même si ton mot de passe fuite. La configuration prend une minute.
        </p>
      </header>

      {required && (
        <div
          role="alert"
          className={styles.requiredNotice}
        >
          <div>
            <strong>
              Configuration requise
            </strong>
            La double authentification est requise pour accéder à cet espace. Termine la configuration
            pour reprendre ton parcours.
          </div>
        </div>
      )}

      <div className={styles.steps} aria-label="Étapes de configuration">
        <span className={`${styles.step} ${styles.stepActive}`}><span className={styles.stepDot}>1</span>Scanner le QR</span>
        <span className={styles.step}><span className={styles.stepDot}>2</span>Confirmer le code</span>
        <span className={styles.step}><span className={styles.stepDot}>3</span>Garder les codes de secours</span>
      </div>

      <SetupForm
        secret={initial.secret}
        otpauthUri={initial.otpauthUri}
        nextPath={nextPath}
      />

      <p
        className={styles.appHint}
      >
        Apps recommandées&nbsp;: 1Password, Google Authenticator, Authy, Microsoft Authenticator,
        Bitwarden. Toutes lisent le QR de la même façon.
      </p>
    </main>
  );
}
