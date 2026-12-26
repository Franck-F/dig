import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { ArrowRight, BookOpen, CalendarDays, CheckCircle2, Clock3, FileText, MapPin, Plus, Star, Video, XCircle } from '@/components/icons';
import { getTranslations } from 'next-intl/server';
import type { SessionStatus } from '@prisma/client';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import { fmtParts } from '../_components/format';
import MentoraPageHeader from '@/components/app-shell/MentoraPageHeader';
import styles from './bookings.module.css';

type BookingTab = 'upcoming' | 'completed' | 'cancelled';
const STATUS_KEY = {
  SCHEDULED: 'scheduled', IN_PROGRESS: 'inProgress', COMPLETED: 'completed', CANCELLED: 'cancelled', NO_SHOW: 'noShow',
} as const;

function displayName(user: { name: string | null; firstName: string | null; lastName: string | null; email: string }) {
  return user.name ?? ([user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email);
}
function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'M';
}

/** Reservation hub: all booked mentor sessions, grouped by their real status. */
export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const authSession = await auth();
  if (!authSession?.user?.id) redirect('/login?next=/mentora/dashboard/mentorships');
  const userId = authSession.user.id;
  const role = await getCurrentRoleProfile(userId);
  const isMentor = role.kind === 'mentor';
  const params = await searchParams;
  const tab: BookingTab = params.tab === 'completed' ? 'completed' : params.tab === 'cancelled' ? 'cancelled' : 'upcoming';
  const now = new Date();
  const viewerFormat = await getViewerFormat(userId);
  const tb = await getTranslations('mentora.bookings');
  const [t, sessions, counts, completedRows, activeMentorships, achievedGoals, pendingRequests] = await Promise.all([
    getTranslations('mentora.sessions'),
    prisma.session.findMany({
      where: {
        mentorship: { OR: [{ mentorProfile: { userId } }, { menteeProfile: { userId } }] },
        ...(tab === 'upcoming'
          ? { status: { in: ['SCHEDULED', 'IN_PROGRESS'] as SessionStatus[] }, scheduledAt: { gte: now } }
          : tab === 'cancelled'
            ? { status: { in: ['CANCELLED', 'NO_SHOW'] as SessionStatus[] } }
            : { status: 'COMPLETED' as SessionStatus }),
      },
      include: {
        reviews: { where: { authorUserId: userId }, select: { id: true, rating: true } },
        mentorship: { include: { mentorProfile: { include: { user: true } }, menteeProfile: { include: { user: true } } } },
      },
      orderBy: { scheduledAt: tab === 'upcoming' ? 'asc' : 'desc' },
      take: 80,
    }),
    Promise.all((['upcoming', 'completed', 'cancelled'] as const).map((key) => {
      const where = key === 'upcoming'
        ? { status: { in: ['SCHEDULED', 'IN_PROGRESS'] as SessionStatus[] }, scheduledAt: { gte: now } }
        : key === 'cancelled'
          ? { status: { in: ['CANCELLED', 'NO_SHOW'] as SessionStatus[] } }
          : { status: 'COMPLETED' as SessionStatus };
      return prisma.session.count({ where: { ...where, mentorship: { OR: [{ mentorProfile: { userId } }, { menteeProfile: { userId } }] } } });
    })),
    prisma.session.findMany({ where: { status: 'COMPLETED', mentorship: isMentor ? { mentorProfile: { userId } } : { menteeProfile: { userId } } }, select: { durationMinutes: true } }),
    prisma.mentorship.count({ where: { ...(isMentor ? { mentorProfile: { userId } } : { menteeProfile: { userId } }), status: 'ACTIVE' } }),
    prisma.mentorshipGoal.count({ where: { mentorship: { menteeProfile: { userId } }, isAchieved: true } }),
    role.kind === 'mentor' ? prisma.mentorshipRequest.count({ where: { toMentorId: role.mentorProfile.id, status: 'PENDING' } }) : Promise.resolve(0),
  ]);

  const [upcomingCount, completedCount, cancelledCount] = counts;
  const totalMinutes = completedRows.reduce((sum, item) => sum + item.durationMinutes, 0);
  const tabItems: { key: BookingTab; label: string; count: number }[] = [
    { key: 'upcoming', label: t('tabs.upcoming'), count: upcomingCount },
    { key: 'completed', label: t('tabs.past'), count: completedCount },
    { key: 'cancelled', label: t('tabs.cancelled'), count: cancelledCount },
  ];

  return <main className={styles.page}>
    <MentoraPageHeader title={tb(isMentor ? 'mentorTitle' : 'title')} description={tb(isMentor ? 'mentorSubtitle' : 'subtitle')} />
    <div className={styles.controls}>
      <nav className={styles.tabs} aria-label={tb('tabsLabel')}>
        {tabItems.map((item) => <Link key={item.key} href={`/mentora/dashboard/mentorships${item.key === 'upcoming' ? '' : `?tab=${item.key}`}`} aria-current={tab === item.key ? 'page' : undefined}>
          {item.label}<span>{item.count}</span>
        </Link>)}
      </nav>
      <Link href={isMentor ? '/mentora/dashboard/sessions' : '/mentora/dashboard/sessions/new'} className={styles.primary}>{isMentor ? <CalendarDays size={16} /> : <Plus size={16} />} {tb(isMentor ? 'manageSessions' : 'reserve')}</Link>
    </div>

    {tab === 'completed' && <section className={styles.stats} aria-label="Résumé des sessions terminées">
      <Stat icon={<CheckCircle2 size={18} />} value={completedCount} label={tb('stats.completed')} />
      <Stat icon={<Clock3 size={18} />} value={tb('hoursMinutes', { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 })} label={tb('stats.time')} />
      {isMentor
        ? <><Stat icon={<BookOpen size={18} />} value={activeMentorships} label={tb('stats.mentees')} /><Stat icon={<FileText size={18} />} value={pendingRequests} label={tb('stats.requests')} /></>
        : <><Stat icon={<FileText size={18} />} value={achievedGoals} label={tb('stats.goals')} /><Stat icon={<BookOpen size={18} />} value={activeMentorships} label={tb('stats.mentorships')} /></>}
    </section>}

    {sessions.length === 0 ? <section className={styles.empty}>
      <span className={styles.emptyIcon}>{tab === 'cancelled' ? <XCircle size={25} /> : tab === 'completed' ? <CheckCircle2 size={25} /> : <CalendarDays size={25} />}</span>
      <h2>{tb(`empty.${tab === 'cancelled' ? 'cancelledTitle' : tab === 'completed' ? 'completedTitle' : isMentor ? 'mentorUpcomingTitle' : 'upcomingTitle'}`)}</h2>
      <p>{tb(`empty.${tab === 'cancelled' ? 'cancelledBody' : tab === 'completed' ? 'completedBody' : isMentor ? 'mentorUpcomingBody' : 'upcomingBody'}`)}</p>
      {tab !== 'completed' && <Link href={isMentor ? (tab === 'cancelled' ? '/mentora/dashboard/sessions' : '/mentora/dashboard/requests?tab=received') : (tab === 'cancelled' ? '/mentora/dashboard/sessions/new' : '/mentora/discover')}>{isMentor ? tb(tab === 'cancelled' ? 'manageSessions' : 'reviewRequests') : (tab === 'cancelled' ? tb('reserve') : tb('empty.findMentor'))} <ArrowRight size={15} /></Link>}
    </section> : <section className={styles.list} aria-label={tabItems.find((item) => item.key === tab)?.label}>
      {sessions.map((item) => {
        const iAmMentor = item.mentorship.mentorProfile.userId === userId;
        const profile = iAmMentor ? item.mentorship.menteeProfile : item.mentorship.mentorProfile;
        const name = displayName(profile.user);
        const date = fmtParts(item.scheduledAt, viewerFormat);
        const status = STATUS_KEY[item.status];
        const title = item.agenda?.split('\n').map((line) => line.trim()).find(Boolean) ?? t('card.untitled');
        const review = item.reviews[0];
        return <article className={styles.booking} key={item.id}>
          <div className={styles.date}><strong>{date.day}</strong><span>{date.month}</span><small>{date.time}</small></div>
          <div className={styles.person}>
            <span className={styles.avatar}>{profile.photoUrl ? <Image src={profile.photoUrl} alt="" fill unoptimized sizes="48px" /> : initials(name)}</span>
            <div className={styles.personCopy}><div className={styles.titleLine}><h2>{title}</h2><span className={`${styles.status} ${styles[status]}`}>{t(`statusLabels.${status}`)}</span></div>
              <p>{iAmMentor ? tb('mentee') : tb('mentor')} · {name}</p>
              <div className={styles.meta}>{item.format === 'IN_PERSON' ? <MapPin size={14} /> : <Video size={14} />}<span>{item.format === 'IN_PERSON' ? item.location || t('formatLabels.inPerson') : item.format === 'PHONE' ? t('formatLabels.phone') : t('formatLabels.remoteVideo')} · {item.durationMinutes} min</span></div>
            </div>
          </div>
          {tab === 'upcoming' && item.meetingUrl ? <a className={styles.meeting} href={item.meetingUrl} target="_blank" rel="noopener noreferrer"><Video size={15} /> {tb('join')}</a> : null}
          {tab === 'completed' && review ? <span className={styles.rating}><Star size={15} fill="currentColor" /> {review.rating}/5</span> : null}
          <div className={styles.actions}>
            {tab === 'completed' && !review && !iAmMentor && <Link className={styles.secondary} href={`/mentora/dashboard/sessions/${item.id}/review`}>{tb('leaveReview')}</Link>}
            <Link className={styles.secondary} href={`/mentora/dashboard/sessions/${item.id}`}>{tb('details')} <ArrowRight size={14} /></Link>
          </div>
        </article>;
      })}
    </section>}

    {tab === 'upcoming' && <p className={styles.notice}><CalendarDays size={16} /> {tb('notice')}</p>}
    {tab === 'completed' && <section className={styles.nextStep}><div><strong>{tb(isMentor ? 'mentorContinueTitle' : 'continueTitle')}</strong><p>{tb(isMentor ? 'mentorContinueBody' : 'continueBody')}</p></div><Link href={isMentor ? '/mentora/dashboard/reviews' : '/mentora/dashboard/learning'}>{tb(isMentor ? 'viewReviews' : 'continueCta')} <ArrowRight size={15} /></Link></section>}
    {tab === 'cancelled' && <section className={styles.cancelInfo}><div><XCircle size={19} /><div><strong>{tb('cancelTitle')}</strong><p>{tb('cancelBody')}</p></div></div><Link href={isMentor ? '/mentora/dashboard/sessions' : '/mentora/dashboard/sessions/new'}>{tb(isMentor ? 'manageSessions' : 'newBooking')} <ArrowRight size={14} /></Link></section>}
  </main>;
}

function Stat({ icon, value, label }: { icon: ReactNode; value: ReactNode; label: string }) {
  return <div className={styles.stat}><span>{icon}</span><strong>{value}</strong><small>{label}</small></div>;
}
