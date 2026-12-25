import Link from 'next/link';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import { CalendarDays, CheckCircle2, Clock3, FileText, Star, Video, MapPin, ArrowRight, Plus } from 'lucide-react';
import MentoraPageHeader from '@/components/app-shell/MentoraPageHeader';
import { getTranslations } from 'next-intl/server';
import type { SessionStatus } from '@prisma/client';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { fmtParts } from '@/lib/mentora/format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import styles from './sessions.module.css';
import ProfileWorkspaceHeader from '../_components/ProfileWorkspaceHeader';

type Tab = 'upcoming' | 'past' | 'cancelled';
const STATUS_KEY: Record<SessionStatus, 'scheduled' | 'inProgress' | 'completed' | 'cancelled' | 'noShow'> = {
  SCHEDULED: 'scheduled', IN_PROGRESS: 'inProgress', COMPLETED: 'completed', CANCELLED: 'cancelled', NO_SHOW: 'noShow',
};
const FORMAT_KEY = { REMOTE_VIDEO: 'remoteVideo', IN_PERSON: 'inPerson', PHONE: 'phone' } as const;

function displayName(user: { name: string | null; firstName: string | null; lastName: string | null; email: string }) {
  return user.name ?? ([user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email);
}
function initials(name: string) { return name.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'M'; }

export default async function SessionsListingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const authSession = await auth();
  if (!authSession?.user?.id) redirect('/login?next=/mentora/dashboard/sessions');
  const userId = authSession.user.id;
  const sp = await searchParams;
  const tab: Tab = sp.tab === 'past' ? 'past' : sp.tab === 'cancelled' ? 'cancelled' : 'upcoming';
  const t = await getTranslations('mentora.sessions');
  const now = new Date();
  const baseWhere = { mentorship: { OR: [{ mentorProfile: { userId } }, { menteeProfile: { userId } }] } };
  const whereFor = (key: Tab) => key === 'upcoming'
    ? { ...baseWhere, status: { in: ['SCHEDULED', 'IN_PROGRESS'] as SessionStatus[] }, scheduledAt: { gte: now } }
    : key === 'cancelled'
      ? { ...baseWhere, status: { in: ['CANCELLED', 'NO_SHOW'] as SessionStatus[] } }
      : { ...baseWhere, OR: [{ status: 'COMPLETED' as const }, { status: 'SCHEDULED' as const, scheduledAt: { lt: now } }] };

  const [upcomingCount, pastCount, cancelledCount, completed, mentorshipCount, goals] = await Promise.all([
    prisma.session.count({ where: whereFor('upcoming') }),
    prisma.session.count({ where: whereFor('past') }),
    prisma.session.count({ where: whereFor('cancelled') }),
    prisma.session.findMany({ where: { ...baseWhere, status: 'COMPLETED' }, select: { durationMinutes: true }, take: 1000 }),
    prisma.mentorship.count({ where: { OR: [{ mentorProfile: { userId } }, { menteeProfile: { userId } }], status: 'ACTIVE' } }),
    prisma.mentorshipGoal.count({ where: { mentorship: { menteeProfile: { userId } }, isAchieved: true } }),
  ]);
  const sessions = await prisma.session.findMany({
    where: whereFor(tab),
    include: {
      reviews: { where: { authorUserId: userId }, select: { id: true, rating: true } },
      mentorship: { include: { mentorProfile: { include: { user: true } }, menteeProfile: { include: { user: true } } } },
    },
    orderBy: { scheduledAt: tab === 'upcoming' ? 'asc' : 'desc' }, take: 60,
  });
  const viewerFormat = await getViewerFormat(userId);
  const counts: Record<Tab, number> = { upcoming: upcomingCount, past: pastCount, cancelled: cancelledCount };
  const totalMinutes = completed.reduce((sum, item) => sum + item.durationMinutes, 0);
  const tKey = tab === 'past' ? 'completed' : tab;

  return <main className={styles.page}>
    <ProfileWorkspaceHeader active="sessions" />
    <MentoraPageHeader title={t('title')} description={t('subtitle')} />
    <div className={styles.tabsRow}>
      <nav className={styles.tabs} aria-label={t('title')}>
        {(['upcoming', 'past', 'cancelled'] as const).map((key) => <Link key={key} href={`/mentora/dashboard/sessions${key === 'upcoming' ? '' : `?tab=${key}`}`} aria-current={tab === key ? 'page' : undefined}>
          {t(`tabs.${key}`)} <span>{counts[key]}</span>
        </Link>)}
      </nav>
      <Link href="/mentora/dashboard/sessions/new" className={styles.newButton}><Plus size={16} /> {t('newSessionCta')}</Link>
    </div>

    {tab === 'past' && <section className={styles.stats} aria-label={t('tabs.past')}>
      <div><span className={styles.statIcon}><CheckCircle2 size={17} /></span><strong>{completed.length}</strong><small>{t('summary.completed')}</small></div>
      <div><span className={styles.statIcon}><Clock3 size={17} /></span><strong>{Math.floor(totalMinutes / 60)} h {totalMinutes % 60} min</strong><small>{t('summary.learningTime')}</small></div>
      <div><span className={styles.statIcon}><FileText size={17} /></span><strong>{goals}</strong><small>{t('summary.goalsDone')}</small></div>
      <div><span className={styles.statIcon}><CalendarDays size={17} /></span><strong>{mentorshipCount}</strong><small>{t('summary.mentorships')}</small></div>
    </section>}

    {sessions.length === 0 ? <section className={styles.empty}>
      <span className={styles.emptyIcon}>{tab === 'cancelled' ? <CalendarDays size={24} /> : tab === 'past' ? <CheckCircle2 size={24} /> : <CalendarDays size={24} />}</span>
      <h2>{tab === 'cancelled' ? t('empty.cancelledTitle') : t('emptyTitle')}</h2>
      <p>{tab === 'cancelled' ? t('empty.cancelled') : tab === 'past' ? t('empty.past') : t('empty.upcoming')}</p>
      {tab !== 'past' && <Link href={tab === 'cancelled' ? '/mentora/dashboard/sessions/new' : '/mentora/discover'}>{tab === 'cancelled' ? t('empty.newCta') : t('summary.findMentor')} <ArrowRight size={15} /></Link>}
    </section> : <section className={styles.sessionList} aria-label={t(`tabs.${tKey}`)}>
      {sessions.map((item) => {
        const iAmMentor = item.mentorship.mentorProfile.userId === userId;
        const otherProfile = iAmMentor ? item.mentorship.menteeProfile : item.mentorship.mentorProfile;
        const name = displayName(otherProfile.user);
        const date = fmtParts(item.scheduledAt, viewerFormat);
        const status = STATUS_KEY[item.status];
        const format = FORMAT_KEY[item.format];
        const review = item.reviews[0];
        const isUpcoming = tab === 'upcoming' && item.status !== 'CANCELLED';
        return <article className={styles.session} key={item.id}>
          <div className={styles.date}><strong>{date.day}</strong><span>{date.month}</span><small>{date.time}</small></div>
          <div className={styles.identity}>
            <span className={styles.avatar}>{otherProfile.photoUrl ? <Image src={otherProfile.photoUrl} alt="" fill unoptimized sizes="48px" /> : initials(name)}</span>
            <div className={styles.identityText}><div className={styles.titleLine}><h2>{item.agenda?.split('\n').map((line) => line.trim()).find(Boolean) ?? t('card.untitled')}</h2><span className={`${styles.status} ${styles[status]}`}>{t(`statusLabels.${status}`)}</span></div>
              <p>{t('card.with', { name })} · {t(`formatLabels.${format}`)} · {t('card.duration', { minutes: item.durationMinutes })}</p>
              <div className={styles.sessionMeta}>{item.format === 'IN_PERSON' ? <MapPin size={14} /> : <Video size={14} />}<span>{item.format === 'IN_PERSON' ? item.location || t(`formatLabels.${format}`) : item.meetingUrl ? t('card.meetingLinkAvailable') : t(`formatLabels.${format}`)}</span></div>
            </div>
          </div>
          <div className={styles.sessionActions}>
            {review ? <div className={styles.rating}><Star size={15} fill="currentColor" /> {review.rating}.0/5 <Link href={`/mentora/dashboard/sessions/${item.id}/review`}>{t('card.viewReview')}</Link></div> : null}
            {isUpcoming && item.meetingUrl ? <a className={styles.join} href={item.meetingUrl} target="_blank" rel="noopener noreferrer"><Video size={15} /> {t('card.joinCta')}</a> : null}
            <Link className={isUpcoming ? styles.outline : styles.details} href={`/mentora/dashboard/sessions/${item.id}`}>{isUpcoming ? t('card.openCta') : t('card.detailsCta')} <ArrowRight size={14} /></Link>
          </div>
        </article>;
      })}
    </section>}

    {tab === 'upcoming' && <p className={styles.notice}><CalendarDays size={16} /> {t('reservationPolicy')}</p>}
  </main>;
}
