import Link from 'next/link';
import Image from 'next/image';
import { BookOpen, Compass } from 'lucide-react';
import MentoraEmptyState from '@/components/app-shell/MentoraEmptyState';
import MentoraPageHeader from '@/components/app-shell/MentoraPageHeader';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import StatusPill from '../_components/StatusPill';
import { fmtDate } from '../_components/format';

/**
 * Mentorships listing — every mentorship the current user belongs to
 * (mentor side OR mentee side). Designed against the `mentora-mentee-tabs`
 * "Mes mentors" mockup: cards with a coloured gradient header strip,
 * initials avatar overlapping the strip, status pill, frequency / format
 * line, next-session readout and a footer CTA.
 *
 * Order: ACTIVE first, then PAUSED, then COMPLETED / TERMINATED, most
 * recent within each group.
 */
const ACCENT_PALETTE = ['var(--brand-violet-action)'] as const;

function initialsFor(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '??';
  const parts = cleaned.split(/\s+/).slice(0, 2);
  const out = parts.map((p) => p[0]?.toUpperCase() ?? '').join('');
  return out || cleaned.slice(0, 2).toUpperCase();
}

export default async function MentorshipsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/mentorships');

  const t = await getTranslations('mentora.mentorships');
  const params = await searchParams;
  const activeFilter = ['ACTIVE', 'PAUSED', 'ENDED'].includes(params.status ?? '')
    ? params.status!
    : 'ALL';

  const userId = session.user.id;

  const mentorships = await prisma.mentorship.findMany({
    where: {
      OR: [{ mentorProfile: { userId } }, { menteeProfile: { userId } }],
    },
    include: {
      mentorProfile: { include: { user: true } },
      menteeProfile: { include: { user: true } },
      // Pull the next upcoming SCHEDULED session per mentorship so we
      // can surface "Prochaine session" right on the card without a
      // second round trip per row.
      sessions: {
        where: { status: 'SCHEDULED', scheduledAt: { gte: new Date() } },
        orderBy: { scheduledAt: 'asc' },
        take: 1,
        select: { id: true, scheduledAt: true, durationMinutes: true },
      },
      _count: { select: { sessions: true } },
    },
    orderBy: [{ status: 'asc' }, { startedAt: 'desc' }],
  });

  // Counts stay scoped to the signed-in user's mentorships and drive the
  // server-side filter links below.
  const statusCounts = mentorships.reduce(
    (acc, m) => {
      acc[m.status] = (acc[m.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );
  const visibleMentorships = mentorships.filter((m) =>
    activeFilter === 'ALL' ||
    (activeFilter === 'ENDED' ? m.status === 'COMPLETED' || m.status === 'TERMINATED' : m.status === activeFilter),
  );
  const filters = [
    { key: 'ALL', label: t('filter.all'), count: mentorships.length },
    { key: 'ACTIVE', label: t('statusLabels.active'), count: statusCounts.ACTIVE ?? 0 },
    { key: 'PAUSED', label: t('statusLabels.paused'), count: statusCounts.PAUSED ?? 0 },
    { key: 'ENDED', label: t('statusLabels.completed'), count: (statusCounts.COMPLETED ?? 0) + (statusCounts.TERMINATED ?? 0) },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <MentoraPageHeader title={t('title')} description={t('subtitle')} />
      <nav className="dz-mentora-filter-pills" aria-label={t('title')}>
        {filters.map((f) => {
          const active = f.key === activeFilter;
          if (f.key !== 'ALL' && f.count === 0 && !active) return null;
          return (
            <Link
              key={f.key}
              href={f.key === 'ALL' ? '/mentora/dashboard/mentorships' : `/mentora/dashboard/mentorships?status=${f.key}`}
              aria-current={active ? 'page' : undefined}
              data-active={active ? 'true' : 'false'}
            >
              {f.label}<span>{f.count}</span>
            </Link>
          );
        })}
      </nav>

      {mentorships.length === 0 ? (
        <MentoraEmptyState
          icon={<BookOpen size={24} strokeWidth={1.8} />}
          title={t('emptyTitle')}
          description={t('empty')}
          actions={[{ href: '/mentora/discover', label: t('emptyAction') }]}
        />
      ) : visibleMentorships.length === 0 ? (
        <MentoraEmptyState
          icon={<Compass size={24} strokeWidth={1.8} />}
          title={t('filter.empty')}
          actions={[{ href: '/mentora/dashboard/mentorships', label: t('filter.all'), secondary: true }]}
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
            gap: 16,
          }}
        >
          {visibleMentorships.map((m, idx) => {
            const iAmMentor = m.mentorProfile.userId === userId;
            const otherUser = iAmMentor ? m.menteeProfile.user : m.mentorProfile.user;
            const otherPhotoUrl = iAmMentor ? m.menteeProfile.photoUrl : m.mentorProfile.photoUrl;
            const otherName =
              otherUser.name ??
              ([otherUser.firstName, otherUser.lastName].filter(Boolean).join(' ').trim() ||
                otherUser.email);
            const initials = initialsFor(otherName);
            const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
            const statusKey = m.status.toLowerCase() as
              | 'active'
              | 'paused'
              | 'completed'
              | 'terminated';
            const headline = iAmMentor
              ? t('card.withMentee', { name: otherName })
              : t('card.withMentor', { name: otherName });
            const subtitle = iAmMentor
              ? m.menteeProfile.goals.split('\n')[0].slice(0, 80)
              : m.mentorProfile.headline;
            const nextSession = m.sessions[0];

            return (
              <Link
                key={m.id}
                href={`/mentora/dashboard/mentorships/${m.id}`}
                className="dz-card"
                style={{
                  padding: 0,
                  textDecoration: 'none',
                  color: 'inherit',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  transition: 'transform 120ms',
                }}
              >
                {/* Coloured header band — sets the row's accent identity */}
                <div
                  aria-hidden
                  style={{
                    height: 70,
                    background: accent,
                    position: 'relative',
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      top: 12,
                      right: 12,
                    }}
                  >
                    <StatusPill status={m.status} label={t(`statusLabels.${statusKey}`)} />
                  </span>
                </div>
                <div style={{ padding: '0 20px 20px' }}>
                  {/* Avatar overlapping the band */}
                  <div
                    aria-hidden
                    translate="no"
                    title={otherName}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 16,
                      background: accent,
                      color: 'white',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: 18,
                      marginTop: -28,
                      border: '4px solid white',
                      boxShadow: '0 8px 18px rgba(36,18,80,0.18)',
                    }}
                  >
                    {otherPhotoUrl ? <Image src={otherPhotoUrl} alt="" width={56} height={56} unoptimized /> : initials}
                  </div>

                  <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{headline}</div>
                    {subtitle && (
                      <div
                        className="dz-small"
                        style={{
                          marginTop: 2,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {subtitle}
                      </div>
                    )}
                  </div>

                  <div className="dz-small" style={{ marginTop: 12, lineHeight: 1.6 }}>
                    {t('card.startedAt', { date: fmtDate(m.startedAt) })}
                    {m.endedAt && (
                      <>
                        <br />
                        {t('card.endedAt', { date: fmtDate(m.endedAt) })}
                      </>
                    )}
                  </div>
                  <div className="dz-small" style={{ marginTop: 4 }}>
                    {t('card.frequency', { value: m.agreedFrequency })} ·{' '}
                    {t('card.format', { value: t(`format.${m.agreedFormat}`) })}
                  </div>

                  {/* Next-session strip + footer CTA */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginTop: 14,
                      paddingTop: 12,
                      borderTop: '1px solid rgba(115,1,255,0.08)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="dz-small" style={{ fontSize: 11 }}>
                        {t('card.nextSessionLabel')}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 700 }}>
                        {nextSession
                          ? `${fmtDate(nextSession.scheduledAt)} · ${nextSession.durationMinutes} min`
                          : t('card.noUpcomingSession')}
                      </div>
                    </div>
                    <span
                      className="dz-small"
                      style={{
                        color: accent,
                        fontWeight: 700,
                        fontSize: 12,
                        flexShrink: 0,
                        marginLeft: 8,
                      }}
                    >
                      {t('card.openCta')}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
