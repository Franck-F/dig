import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, Trophy } from '@/components/icons';

import { auth } from '@/auth';
import { breadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo/jsonld';
import { prisma } from '@/lib/prisma';

import ChallengeCard, { type ChallengeCardData } from './_components/ChallengeCard';

export const dynamic = 'force-dynamic';
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('community.challenges');
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  };
}

/**
 * `/community/challenges` — public list of all visible challenges grouped into
 * three sections: Active (currently OPEN or VOTING), Upcoming (still DRAFT
 * with a future submissionOpensAt — so admins can preview; we filter to
 * non-DRAFT only here per spec), and Past (CLOSED).
 *
 * Spec §4.1 says "all challenges grouped by status". We filter out DRAFT for
 * the public route — DRAFT is admin-only via `/community/admin/challenges`.
 */
export default async function ChallengesIndexPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/community/challenges');

  const t = await getTranslations('community.challenges');

  const all = await prisma.challenge.findMany({
    where: { status: { in: ['OPEN', 'VOTING', 'CLOSED'] } },
    orderBy: [{ submissionOpensAt: 'desc' }],
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      prize: true,
      coverImageUrl: true,
      status: true,
      submissionOpensAt: true,
      submissionClosesAt: true,
      votingClosesAt: true,
      _count: { select: { submissions: true } },
    },
  });

  const now = new Date();
  const map = (c: (typeof all)[number]): ChallengeCardData => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    description: c.description,
    prize: c.prize,
    coverImageUrl: c.coverImageUrl,
    status: c.status,
    submissionOpensAt: c.submissionOpensAt,
    submissionClosesAt: c.submissionClosesAt,
    votingClosesAt: c.votingClosesAt,
    submissionsCount: c._count.submissions,
  });

  const active = all.filter((c) => c.status === 'OPEN' || c.status === 'VOTING').map(map);
  const upcoming = all
    .filter((c) => c.status === 'OPEN' && c.submissionOpensAt > now)
    .map(map);
  const past = all.filter((c) => c.status === 'CLOSED').map(map);

  // Active should not double-list the upcoming (which haven't opened yet).
  const upcomingIds = new Set(upcoming.map((c) => c.id));
  const activeFinal = active.filter((c) => !upcomingIds.has(c.id));

  return (
    <>
      <script
        {...jsonLdScriptProps(
          breadcrumbJsonLd([
            { name: 'Accueil', url: '/' },
            { name: 'Communauté', url: '/community' },
            { name: t('metaTitle'), url: '/community/challenges' },
          ]),
        )}
      />

      <section className="dz-section dz-community-page" style={{ paddingTop: 22 }}>
        <header className="dz-community-page-heading">
          <div>
            <p className="dz-community-eyebrow"><Trophy size={15} aria-hidden /> Communauté · Participer</p>
            <h1 className="dz-h1">Défis de la communauté</h1>
            <p className="dz-body">{t('intro')}</p>
          </div>
          <Link href="/community/channels" className="dz-btn dz-btn-ghost dz-btn-sm">Trouver une équipe <ArrowRight size={15} aria-hidden /></Link>
        </header>

        <div className="dz-community-stat-row" aria-label="Résumé des défis">
          <div><Clock3 size={17} aria-hidden /><strong>{activeFinal.length}</strong><span>En cours</span></div>
          <div><CalendarDays size={17} aria-hidden /><strong>{upcoming.length}</strong><span>À venir</span></div>
          <div><CheckCircle2 size={17} aria-hidden /><strong>{past.length}</strong><span>Terminés</span></div>
        </div>

        <div className="dz-community-challenge-sections">
          <ChallengeGroup title={t('tabs.active')} items={activeFinal} emptyLabel={all.length === 0 ? null : t('empty')} />
          {upcoming.length > 0 && <ChallengeGroup title={t('tabs.upcoming')} items={upcoming} emptyLabel={null} />}
          {past.length > 0 && <ChallengeGroup title={t('tabs.past')} items={past} emptyLabel={null} />}
          {all.length === 0 && (
            <aside className="dz-community-empty-help">
              <div className="dz-community-empty-icon"><Trophy size={22} aria-hidden /></div>
              <div><h2>Les prochains défis se préparent</h2><p>En attendant, rejoignez un salon pour trouver des idées, partager vos projets et former une équipe.</p></div>
              <Link href="/community/channels" className="dz-btn dz-btn-primary dz-btn-sm">Découvrir les salons <ArrowRight size={15} aria-hidden /></Link>
            </aside>
          )}
        </div>
      </section>
    </>
  );
}

async function ChallengeGroup({
  title,
  items,
  emptyLabel,
}: {
  title: string;
  items: ChallengeCardData[];
  emptyLabel: string | null;
}) {
  return (
    <div>
      <h2 className="dz-h2" style={{ fontSize: 22, marginBottom: 16 }}>
        {title}
      </h2>
      {items.length === 0 ? (
        emptyLabel ? (
          <p className="dz-small" style={{ fontSize: 14 }}>{emptyLabel}</p>
        ) : null
      ) : (
        <div className="dz-community-challenge-grid">
          {items.map((c) => (
            <ChallengeCard key={c.id} challenge={c} />
          ))}
        </div>
      )}
    </div>
  );
}
