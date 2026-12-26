import { redirect } from 'next/navigation';

import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { hasFreshAdmin2faCookie } from '@/lib/auth/admin-2fa-cookie';
import ChallengeForm from './ChallengeForm';
import styles from '../two-factor.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Vérification 2FA · Digizelle' };

type Search = { next?: string };

function safeNext(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length === 0 || raw.length > 200) return null;
  if (!raw.startsWith('/')) return null;
  if (raw.startsWith('//')) return null;
  if (/[\\\r\n]/.test(raw)) return null;
  return raw;
}

/**
 * Lightweight TOTP challenge page. Lands here whenever an admin enters
 * `/community/admin/*` or `/mentora/admin/*` without a fresh 2FA
 * cookie. Submitting a valid code (or backup code) issues the cookie
 * and bounces back to `?next=`.
 */
export default async function TotpChallengePage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const sp = await searchParams;
  const loginNext = safeNext(sp.next) ?? '/app';
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) {
    redirect(`/login?next=${encodeURIComponent(`/account/2fa/challenge?next=${loginNext}`)}`);
  }

  const me = await prisma.user.findUnique({
    where: { id: userId! },
    select: {
      totpEnabledAt: true,
      role: true,
      mentorProfile: { select: { status: true } },
      menteeProfile: { select: { id: true } },
    },
  });
  if (!me) redirect('/login');
  const defaultNext = me.role === 'ADMIN'
    ? '/mentora/admin'
    : me.mentorProfile?.status === 'ACTIVE' || me.menteeProfile
      ? '/mentora/dashboard'
      : '/community';
  const requestedNext = safeNext(sp.next);
  const next = me.mentorProfile?.status === 'ACTIVE' && requestedNext === '/account/settings'
    ? '/mentora/dashboard'
    : requestedNext ?? defaultNext;
  if (!me.totpEnabledAt) {
    // 2FA not set up — drop them on the setup page with the same `next`.
    redirect(`/account/2fa/setup?required=1&next=${encodeURIComponent(next)}`);
  }
  if (await hasFreshAdmin2faCookie(userId!)) {
    // Cookie still good — skip the prompt.
    redirect(next);
  }

  return (
    <main className={styles.challengePage} data-two-factor="challenge">
      <p className={styles.eyebrow}>
        Confirmation 2FA
      </p>
      <h1 className={styles.title}>
        Saisis ton code à 6 chiffres
      </h1>
      <p className={styles.lead}>
        Confirme ta connexion avec ton application d&apos;authentification. Si tu as perdu ton téléphone,
        tu peux utiliser un code de secours.
      </p>

      <ChallengeForm next={next} />
    </main>
  );
}
