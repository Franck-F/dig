import Link from 'next/link';
import { Inbox } from '@/components/icons';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import MentoraEmptyState from '@/components/app-shell/MentoraEmptyState';
import MentoraPageHeader from '@/components/app-shell/MentoraPageHeader';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import StatusPill from '../_components/StatusPill';
import { fmtDateTime } from '../_components/format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import type { FormatOptions } from '@/lib/mentora/format';
import RequestActions from './RequestActions';

type Tab = 'received' | 'sent';

/**
 * Requests dashboard.
 *
 * - Mentor sees received requests (mentees → me).
 * - Mentee sees sent requests (me → mentors).
 * - Users with both profiles get a tab switcher; default tab follows their
 *   primary kind (mentor first since accepting/declining is more urgent).
 */
export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/requests');

  const profile = await getCurrentRoleProfile(session.user.id);
  const viewerFormat = await getViewerFormat(session.user.id);
  const t = await getTranslations('mentora.requests');
  const tShared = await getTranslations('mentora.dashboard.shared');

  const isMentor = profile.kind === 'mentor';
  const isMentee = profile.kind === 'mentee';

  // Profile rows for mentor + mentee may both exist; fetch directly to avoid
  // assumptions about which one `getCurrentRoleProfile` resolved.
  const [mentorRow, menteeRow] = await Promise.all([
    prisma.mentorProfile.findUnique({ where: { userId: session.user.id } }),
    prisma.menteeProfile.findUnique({ where: { userId: session.user.id } }),
  ]);
  const hasReceived = !!mentorRow;
  const hasSent = !!menteeRow;

  const sp = await searchParams;
  const requestedTab = sp.tab === 'received' || sp.tab === 'sent' ? sp.tab : null;
  const tab: Tab = requestedTab ?? (isMentor ? 'received' : 'sent');

  const [received, sent] = await Promise.all([
    hasReceived
      ? prisma.mentorshipRequest.findMany({
          where: { toMentorId: mentorRow!.id },
          include: {
            fromMentee: { include: { user: true } },
            topics: { include: { skill: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        })
      : Promise.resolve([]),
    hasSent
      ? prisma.mentorshipRequest.findMany({
          where: { fromMenteeId: menteeRow!.id },
          include: {
            toMentor: { include: { user: true } },
            topics: { include: { skill: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        })
      : Promise.resolve([]),
  ]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <MentoraPageHeader title={t('title')} description={t('subtitle')} />

      {hasReceived && hasSent && (
        <nav className="dz-mentora-filter-pills" aria-label={t('title')}>
          <Link
            href="/mentora/dashboard/requests?tab=received"
            data-active={tab === 'received' ? 'true' : 'false'}
          >
            {t('tabs.received')}
          </Link>
          <Link
            href="/mentora/dashboard/requests?tab=sent"
            data-active={tab === 'sent' ? 'true' : 'false'}
          >
            {t('tabs.sent')}
          </Link>
        </nav>
      )}

      {tab === 'received' && hasReceived ? (
        <RequestList items={received} side="received" viewerFormat={viewerFormat} />
      ) : tab === 'sent' && hasSent ? (
        <RequestList items={sent} side="sent" viewerFormat={viewerFormat} />
      ) : (
        <MentoraEmptyState icon={<Inbox size={24} strokeWidth={1.8} />} title={tShared('empty')} />
      )}
    </div>
  );
}

/* ---------- Inline list component (server) ---------- */

type ReceivedItem = {
  id: string;
  status: string;
  message: string;
  proposedFrequency: string;
  createdAt: Date;
  expiresAt: Date;
  respondedAt: Date | null;
  declineReason: string | null;
  fromMentee: { user: { id: string; name: string | null; firstName: string | null; lastName: string | null; email: string } };
  topics: { skill: { name: string } }[];
};
type SentItem = Omit<ReceivedItem, 'fromMentee'> & {
  toMentor: { userId: string; user: ReceivedItem['fromMentee']['user'] };
};

async function RequestList({
  items,
  side,
  viewerFormat,
}: {
  items: ReceivedItem[] | SentItem[];
  side: 'received' | 'sent';
  viewerFormat: FormatOptions;
}) {
  const t = await getTranslations('mentora.requests');

  if (items.length === 0) {
    return (
      <MentoraEmptyState
        icon={<Inbox size={24} strokeWidth={1.8} />}
        title={side === 'received' ? t('empty.received') : t('empty.sent')}
        actions={side === 'sent' ? [{ href: '/mentora/discover', label: t('empty.discoverCta') }] : []}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {items.map((r) => {
        const otherUser = side === 'received'
          ? (r as ReceivedItem).fromMentee.user
          : (r as SentItem).toMentor.user;
        const name =
          otherUser.name ??
          ([otherUser.firstName, otherUser.lastName].filter(Boolean).join(' ').trim() ||
            otherUser.email);
        const statusKey = r.status.toLowerCase() as 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired';
        return (
          <article key={r.id} className="dz-card" style={{ padding: 20 }}>
            <header style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <strong>
                {side === 'received'
                  ? t('card.from', { name })
                  : t('card.to', { name })}
              </strong>
              <StatusPill status={r.status} label={t(`statusLabels.${statusKey}`)} />
              <span style={{ flex: 1 }} />
              <span className="dz-small">{t('card.sentAt', { date: fmtDateTime(r.createdAt, viewerFormat) })}</span>
            </header>

            <div className="dz-small" style={{ marginTop: 8 }}>
              {t('card.frequency', {
                value: t(`frequency.${r.proposedFrequency}`),
              })}
              {r.status === 'PENDING' && (
                <>
                  {' · '}
                  {t('card.expiresAt', { date: fmtDateTime(r.expiresAt, viewerFormat) })}
                </>
              )}
            </div>

            {r.topics.length > 0 && (
              <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <span className="dz-small" style={{ fontWeight: 600 }}>{t('card.topics')} :</span>
                {r.topics.map((tp, i) => (
                  <span key={i} className="dz-chip">{tp.skill.name}</span>
                ))}
              </div>
            )}

            <div style={{ marginTop: 12 }}>
              <div className="dz-small" style={{ fontWeight: 600 }}>{t('card.messageLabel')}</div>
              <p className="dz-body" style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{r.message}</p>
            </div>

            {r.status === 'DECLINED' && r.declineReason && (
              <div style={{ marginTop: 8 }}>
                <div className="dz-small" style={{ fontWeight: 600 }}>{t('declineDialog.reasonLabel')}</div>
                <p className="dz-body" style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{r.declineReason}</p>
              </div>
            )}

            {r.status === 'PENDING' && (
              <div style={{ marginTop: 14 }}>
                <RequestActions requestId={r.id} side={side} />
              </div>
            )}

            {side === 'sent' && (r as SentItem).toMentor && (
              <div style={{ marginTop: 12 }}>
                <Link
                  href={`/mentora/${(r as SentItem).toMentor.userId}`}
                  className="dz-small"
                  style={{ color: '#7301FF', fontWeight: 600 }}
                >
                  {t('card.viewProfile')}
                </Link>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
