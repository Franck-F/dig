import Link from 'next/link';
import Image from 'next/image';
import { MessageCircle } from '@/components/icons';
import MentoraEmptyState from '@/components/app-shell/MentoraEmptyState';
import MentoraPageHeader from '@/components/app-shell/MentoraPageHeader';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { fmtDate, type FormatOptions } from '@/lib/mentora/format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import MessagePane from './MessagePane';
import styles from './messages.module.css';

export const dynamic = 'force-dynamic';

const ACCENT_PALETTE = ['var(--brand-violet-action)'] as const;

function initialsFor(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '??';
  const parts = cleaned.split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || cleaned.slice(0, 2).toUpperCase();
}

function relativeTime(d: Date, t: ReturnType<typeof getTranslations> extends Promise<infer T> ? T : never, format: FormatOptions): string {
  const now = Date.now();
  const diffMin = Math.round((now - d.getTime()) / 60000);
  if (diffMin < 1) return t('justNow');
  if (diffMin < 60) return t('minutesAgo', { n: diffMin });
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return t('hoursAgo', { n: diffH });
  const diffD = Math.round(diffH / 24);
  if (diffD === 1) return t('yesterday');
  if (diffD < 7) return t('daysAgo', { n: diffD });
  return fmtDate(d, format);
}

/**
 * Two-pane messaging inbox — designed against the
 * `mentora-mentee-tabs.jsx#Messages` mockup.
 *
 *   - LEFT (320 px): Conversations card with a header (title + total
 *     unread badge), a search-style input (UI-only — no client filter
 *     yet), then a scrollable list of conversation rows. Each row is
 *     an avatar + name + last-message excerpt + relative timestamp +
 *     coloured left border on the active conversation, plus a small
 *     unread dot when there are pending replies.
 *   - RIGHT (1 fr): Active thread card with a header (avatar + name
 *     + on-line dot + "Ouvrir le mentorat" link) and the existing
 *     `MessagesTab` chat island below. When no conversation is
 *     selected, an empty-state pane invites the user to pick one.
 *
 * The active conversation is driven by `?c=<mentorshipId>`. We also
 * default to the most-recent conversation on first load so the user
 * always lands on something clickable.
 */
export default async function MessagesInboxPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; q?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/messages');

  const userId = session.user.id;
  const [t, format] = await Promise.all([
    getTranslations('mentora.messages'),
    getViewerFormat(userId),
  ]);
  const sp = await searchParams;
  const requestedThreadId = sp.c ?? null;
  const query = sp.q?.trim().toLocaleLowerCase() ?? '';

  const mentorships = await prisma.mentorship.findMany({
    where: {
      OR: [{ mentorProfile: { userId } }, { menteeProfile: { userId } }],
    },
    include: {
      mentorProfile: { include: { user: true } },
      menteeProfile: { include: { user: true } },
      messages: { orderBy: { sentAt: 'desc' }, take: 1 },
    },
  });

  // Per-mentorship unread count in ONE groupBy (was N+1: a count() per
  // mentorship). Unread = messages the *other* party sent that this user
  // hasn't read yet.
  const unreadGroups = await prisma.mentorshipMessage.groupBy({
    by: ['mentorshipId'],
    where: {
      mentorshipId: { in: mentorships.map((m) => m.id) },
      senderUserId: { not: userId },
      readByOtherAt: null,
    },
    _count: { _all: true },
  });
  const unreadByMentorship = new Map(
    unreadGroups.map((g) => [g.mentorshipId, g._count._all]),
  );
  const enriched = mentorships.map((m) => ({
    mentorship: m,
    unread: unreadByMentorship.get(m.id) ?? 0,
  }));
  enriched.sort((a, b) => {
    const aT = a.mentorship.messages[0]?.sentAt.getTime() ?? a.mentorship.startedAt.getTime();
    const bT = b.mentorship.messages[0]?.sentAt.getTime() ?? b.mentorship.startedAt.getTime();
    return bT - aT;
  });

  const totalUnread = enriched.reduce((acc, e) => acc + e.unread, 0);

  const visibleThreads = query
    ? enriched.filter(({ mentorship }) => {
        const iAmMentor = mentorship.mentorProfile.userId === userId;
        const otherUser = iAmMentor ? mentorship.menteeProfile.user : mentorship.mentorProfile.user;
        const otherName = otherUser.name ??
          ([otherUser.firstName, otherUser.lastName].filter(Boolean).join(' ').trim() || otherUser.email);
        const lastMessage = mentorship.messages[0]?.body ?? '';
        return `${otherName} ${otherUser.email} ${lastMessage}`.toLocaleLowerCase().includes(query);
      })
    : enriched;

  // Pick the active conversation. If the URL points at a valid one,
  // honour it. Otherwise default to the first row so the right pane
  // is never empty when conversations exist.
  const activeRow =
    visibleThreads.find((e) => e.mentorship.id === requestedThreadId) ?? visibleThreads[0] ?? null;
  const activeMentorship = activeRow?.mentorship ?? null;

  // Compute the "other party" for the active conversation header.
  let activeOther: {
    name: string;
    initials: string;
    accent: string;
    photoUrl: string | null;
  } | null = null;
  let activeIsLocked = false;
  if (activeMentorship) {
    const iAmMentor = activeMentorship.mentorProfile.userId === userId;
    const u = iAmMentor
      ? activeMentorship.menteeProfile.user
      : activeMentorship.mentorProfile.user;
    const photoUrl = iAmMentor
      ? activeMentorship.menteeProfile.photoUrl
      : activeMentorship.mentorProfile.photoUrl;
    const name =
      u.name ??
      ([u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.email);
    const idx = enriched.findIndex((e) => e.mentorship.id === activeMentorship.id);
    activeOther = {
      name,
      initials: initialsFor(name),
      accent: ACCENT_PALETTE[Math.max(0, idx) % ACCENT_PALETTE.length],
      photoUrl,
    };
    activeIsLocked = activeMentorship.status === 'TERMINATED';
  }

  return (
      <div className={styles.page}>
      <MentoraPageHeader title={t('title')} description={t('subtitle')} />

      {enriched.length === 0 ? (
        <MentoraEmptyState
          icon={<MessageCircle size={24} strokeWidth={1.8} />}
          title={t('emptyTitle')}
          description={t('empty')}
          actions={[{ href: '/mentora/discover', label: t('emptyAction'), secondary: false }]}
        />
      ) : (
        <div
          className="dz-messages-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: '320px minmax(0, 1fr)',
            gap: 18,
            alignItems: 'stretch',
          }}
        >
          {/* LEFT — conversations list */}
          <aside
            className="dz-card"
            style={{
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              minHeight: 560,
            }}
          >
            <header
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                {t('conversationsTitle')}
              </h2>
              {totalUnread > 0 && (
                <span
                  style={{
                    padding: '3px 8px',
                    borderRadius: 999,
                background: 'var(--brand-violet-action)',
                    color: 'white',
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  {t('totalUnread', { count: totalUnread })}
                </span>
              )}
            </header>
            <form action="/mentora/dashboard/messages" role="search">
              <input
                type="search"
                name="q"
                defaultValue={sp.q ?? ''}
                placeholder={t('searchPlaceholder')}
                aria-label={t('searchPlaceholder')}
                style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid rgba(115,1,255,0.10)',
                background: '#faf7ff',
                fontSize: 13,
                color: '#545b7a',
                outline: 'none',
                }}
              />
            </form>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                overflowY: 'auto',
                margin: '0 -6px',
                padding: '0 6px',
              }}
            >
              {visibleThreads.length === 0 ? (
                <p className="dz-small" style={{ padding: '8px 6px' }}>{t('noSearchResults')}</p>
              ) : visibleThreads.map(({ mentorship, unread }, idx) => {
                const iAmMentor = mentorship.mentorProfile.userId === userId;
                const otherUser = iAmMentor
                  ? mentorship.menteeProfile.user
                  : mentorship.mentorProfile.user;
                const photoUrl = iAmMentor
                  ? mentorship.menteeProfile.photoUrl
                  : mentorship.mentorProfile.photoUrl;
                const otherName =
                  otherUser.name ??
                  ([otherUser.firstName, otherUser.lastName]
                    .filter(Boolean)
                    .join(' ')
                    .trim() || otherUser.email);
                const initials = initialsFor(otherName);
                const accent = ACCENT_PALETTE[idx % ACCENT_PALETTE.length];
                const last = mentorship.messages[0];
                const isActive = activeMentorship?.id === mentorship.id;

                return (
                  <Link
                    key={mentorship.id}
                    href={`/mentora/dashboard/messages?c=${mentorship.id}${query ? `&q=${encodeURIComponent(sp.q ?? '')}` : ''}`}
                    style={{
                      display: 'flex',
                      gap: 10,
                      padding: 12,
                      borderRadius: 12,
                      borderLeft: isActive ? `3px solid ${accent}` : '3px solid transparent',
                      background: isActive ? 'rgba(115,1,255,0.06)' : 'transparent',
                      textDecoration: 'none',
                      color: 'inherit',
                      transition: 'background 120ms ease',
                    }}
                  >
                    <div
                      aria-hidden
                      translate="no"
                      title={otherName}
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: '50%',
                        background: accent,
                        color: 'white',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: 12,
                        flexShrink: 0,
                      }}
                    >
                      {photoUrl ? <Image src={photoUrl} alt="" width={36} height={36} unoptimized /> : initials}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'baseline',
                          gap: 6,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 13,
                            fontWeight: unread > 0 ? 700 : 600,
                            color: '#1a1f3a',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {otherName}
                        </span>
                        <span style={{ fontSize: 11, color: '#8b91ad', flexShrink: 0 }}>
                          {last ? relativeTime(last.sentAt, t, format) : ''}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: unread > 0 ? '#1a1f3a' : '#8b91ad',
                          fontWeight: unread > 0 ? 600 : 400,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          marginTop: 2,
                        }}
                      >
                        {last ? last.body : t('threadEmpty')}
                      </div>
                    </div>
                    {unread > 0 && (
                      <span
                        aria-label={t('unread', { count: unread })}
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: 'var(--brand-violet-action)',
                          alignSelf: 'center',
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          </aside>

          {/* RIGHT — active thread or empty state */}
          <section
            className="dz-card"
            style={{
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              minHeight: 560,
              overflow: 'hidden',
            }}
          >
            {activeMentorship && activeOther ? (
              <>
                <header
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '16px 22px',
                    borderBottom: '1px solid rgba(115,1,255,0.08)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    aria-hidden
                    translate="no"
                    title={activeOther.name}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      background: activeOther.accent,
                      color: 'white',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      fontSize: 14,
                      flexShrink: 0,
                    }}
                  >
                    {activeOther.photoUrl ? <Image src={activeOther.photoUrl} alt="" width={40} height={40} unoptimized /> : activeOther.initials}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#1a1f3a' }}>
                      {activeOther.name}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                      color: 'var(--brand-violet-action)',
                        fontWeight: 600,
                        marginTop: 2,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <span
                        aria-hidden
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: 'var(--brand-violet-action)',
                        }}
                      />
                      {t('activeRelationship')}
                    </div>
                  </div>
                  <Link
                    href={`/mentora/dashboard/mentorships/${activeMentorship.id}`}
                    style={{
                      padding: '7px 14px',
                      borderRadius: 9,
                      border: '1px solid rgba(115,1,255,0.20)',
                      background: 'transparent',
                      color: '#7301FF',
                      fontSize: 12,
                      fontWeight: 700,
                      textDecoration: 'none',
                      flexShrink: 0,
                    }}
                  >
                    {t('openMentorshipCta')}
                  </Link>
                </header>
                <div style={{ flex: 1, padding: 18, display: 'flex', flexDirection: 'column' }}>
                  <MessagePane
                    mentorshipId={activeMentorship.id}
                    myUserId={userId}
                    isLocked={activeIsLocked}
                  />
                </div>
              </>
            ) : (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 40,
                  textAlign: 'center',
                  color: '#8b91ad',
                }}
              >
                <div
                  aria-hidden
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 18,
                    background: 'rgba(59,53,172,0.10)',
                    color: 'var(--brand-violet-action)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 28,
                    marginBottom: 14,
                  }}
                >
                  ✦
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#1a1f3a' }}>
                  {t('selectThreadTitle')}
                </div>
                <div style={{ fontSize: 13, marginTop: 6, maxWidth: 360 }}>
                  {t('selectThreadBody')}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Mobile fallback — stack columns under 900px so the chat takes
          the full viewport width when active. */}
      <style>{`
        @media (max-width: 900px) {
          .dz-messages-grid {
            grid-template-columns: 1fr !important;
          }
          /* Stacked, the list no longer needs desktop height: a single
             conversation was followed by ~400px of empty card. */
          .dz-messages-grid > aside {
            min-height: 0 !important;
          }
        }
      `}</style>
    </div>
  );
}
