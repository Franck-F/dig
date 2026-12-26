import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, CalendarDays, MessageCircle, UsersRound } from '@/components/icons';
import { getLocale, getTranslations } from 'next-intl/server';
import { prisma } from '@/lib/prisma';
import type { CurrentRoleProfile } from '@/lib/mentora/getCurrentRoleProfile';
import { truncatePreview } from '@/lib/mentora/home';
import { fmtDate, fmtDateTime } from './format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import styles from './dashboard-home.module.css';

type PersonName = { name: string | null; firstName: string | null; lastName: string | null };
function displayName(user: PersonName): string { return user.name ?? ([user.firstName, user.lastName].filter(Boolean).join(' ').trim() || '—'); }

export default async function MentorOverview({ profile }: { profile: Extract<CurrentRoleProfile, { kind: 'mentor' }> }) {
  const user = profile.user; const mentor = profile.mentorProfile;
  const firstName = user.firstName || user.name?.split(' ')[0] || user.email.split('@')[0];
  const viewerFormat = await getViewerFormat(user.id);
  const [t, locale, sessions, requests, messages, mentorshipCount] = await Promise.all([
    getTranslations('mentora.dashboard.home.design'),
    getLocale(),
    prisma.session.findMany({ where: { mentorship: { mentorProfileId: mentor.id }, status: 'SCHEDULED', scheduledAt: { gte: new Date() } }, orderBy: { scheduledAt: 'asc' }, take: 3, select: { id: true, scheduledAt: true, durationMinutes: true, mentorship: { select: { menteeProfile: { select: { photoUrl: true, user: { select: { name: true, firstName: true, lastName: true } } } } } } } }).catch(() => []),
    prisma.mentorshipRequest.findMany({ where: { toMentorId: mentor.id, status: 'PENDING' }, orderBy: { createdAt: 'desc' }, take: 3, select: { id: true, message: true, createdAt: true, fromMentee: { select: { photoUrl: true, user: { select: { name: true, firstName: true, lastName: true } } } } } }).catch(() => []),
    prisma.mentorshipMessage.findMany({ where: { mentorship: { mentorProfileId: mentor.id } }, orderBy: { sentAt: 'desc' }, take: 3, select: { id: true, body: true, sentAt: true, mentorship: { select: { menteeProfile: { select: { user: { select: { name: true, firstName: true, lastName: true } } } } } } } }).catch(() => []),
    prisma.mentorship.count({ where: { mentorProfileId: mentor.id, status: 'ACTIVE' } }).catch(() => 0),
  ]);
  const requestsTitle = t('requestsTitle');
  const requestsEmpty = t('requestsEmpty');
  const visibleRequestsTitle = requestsTitle.startsWith('mentora.dashboard.home.design.')
    ? locale === 'fr' ? 'Demandes en attente' : 'Pending requests'
    : requestsTitle;
  const visibleRequestsEmpty = requestsEmpty.startsWith('mentora.dashboard.home.design.')
    ? locale === 'fr' ? 'Aucune demande en attente.' : 'No pending requests.'
    : requestsEmpty;
  const isNew = mentorshipCount === 0 && sessions.length === 0 && requests.length === 0;

  return <div className={styles.page}>
    <section className={styles.welcome}>
      <div className={styles.welcomeCopy}><p className={styles.kicker}>MENTORA</p><h1>{t('mentorWelcome', { name: firstName })}</h1><p>{t('mentorSubtitle')}</p><Link href="/mentora/dashboard/profile/edit" className={styles.primary}>{t('manageProfile')} <ArrowRight size={16} /></Link></div>
      <div className={styles.welcomeArt} aria-hidden="true"><div className={styles.artHalo} /><div className={styles.artDesk}><span /><UsersRound size={52} strokeWidth={1.3} /></div><div className={styles.artPlant}><i /><i /><i /><i /></div></div>
    </section>

    {isNew && <section className={styles.start} aria-labelledby="getting-started-title"><div className={styles.sectionHeading}><div><p className={styles.kicker}>MENTORA</p><h2 id="getting-started-title">{t('mentorGettingStarted')}</h2></div></div><div className={styles.steps}>
      <Link className={styles.step} href="/mentora/dashboard/profile/edit"><span className={styles.stepNumber}>01</span><span className={styles.stepIcon}><UsersRound size={20} /></span><span className={styles.stepText}><strong>{t('mentorStepProfile')}</strong><small>{t('mentorStepProfileBody')}</small></span><ArrowRight size={16} className={styles.stepArrow} /></Link>
      <Link className={styles.step} href="/mentora/dashboard/requests"><span className={styles.stepNumber}>02</span><span className={styles.stepIcon}><MessageCircle size={20} /></span><span className={styles.stepText}><strong>{t('mentorStepRequests')}</strong><small>{t('mentorStepRequestsBody')}</small></span><ArrowRight size={16} className={styles.stepArrow} /></Link>
      <Link className={styles.step} href="/mentora/dashboard/sessions"><span className={styles.stepNumber}>03</span><span className={styles.stepIcon}><CalendarDays size={20} /></span><span className={styles.stepText}><strong>{t('mentorStepSessions')}</strong><small>{t('mentorStepSessionsBody')}</small></span><ArrowRight size={16} className={styles.stepArrow} /></Link>
    </div></section>}

    <section className={styles.upcoming} aria-labelledby="upcoming-title"><div className={styles.sectionHeading}><div><p className={styles.kicker}>AGENDA</p><h2 id="upcoming-title">{t('upcoming')}</h2></div><Link href="/mentora/dashboard/sessions" className={styles.sectionLink}>{t('viewAll')} <ArrowRight size={14} /></Link></div>
      {sessions.length ? <div className={styles.sessions}>{sessions.map((session) => { const mentee = session.mentorship.menteeProfile; const menteeName = displayName(mentee.user); return <Link key={session.id} className={styles.session} href={`/mentora/dashboard/sessions/${session.id}`}>
        {mentee.photoUrl ? <Image className={styles.sessionAvatar} src={mentee.photoUrl} alt="" width={48} height={48} /> : <span className={styles.sessionAvatarFallback}>{menteeName.slice(0, 1)}</span>}
        <span className={styles.sessionPerson}><strong>{menteeName}</strong><small>{fmtDateTime(session.scheduledAt, viewerFormat)} · {session.durationMinutes} min</small></span><span className={styles.sessionFormat}>{t('session')}</span><ArrowRight size={16} />
      </Link>; })}</div> : <div className={styles.emptySessions}><CalendarDays size={21} /><div><strong>{t('noSession')}</strong><p>{t('mentorNoSessionBody')}</p></div></div>}
    </section>

    <section className={styles.activity} aria-labelledby="requests-title"><div className={styles.sectionHeading}><div><p className={styles.kicker}>À EXAMINER</p><h2 id="requests-title">{visibleRequestsTitle}</h2></div><Link href="/mentora/dashboard/requests" className={styles.sectionLink}>{t('viewAll')} <ArrowRight size={14} /></Link></div>
      {requests.length ? <ol className={styles.activityList}>{requests.map((request) => { const menteeName = displayName(request.fromMentee.user); return <li className={styles.activityItem} key={request.id}><span className={styles.activityIcon}><UsersRound size={15} /></span><span className={styles.activityCopy}><strong>{menteeName}</strong><small>{truncatePreview(request.message)}</small></span><time>{fmtDate(request.createdAt, viewerFormat)}</time><Link href="/mentora/dashboard/requests" className={styles.activityAction}>{t('reviewRequest')} <ArrowRight size={13} /></Link></li>; })}</ol> : <p className={styles.emptyActivity}>{visibleRequestsEmpty}</p>}
    </section>

    {!isNew && <section className={styles.activity} aria-labelledby="activity-title"><div className={styles.sectionHeading}><div><p className={styles.kicker}>MISES À JOUR</p><h2 id="activity-title">{t('activity')}</h2></div><Link href="/mentora/dashboard/messages" className={styles.sectionLink}>{t('viewAll')} <ArrowRight size={14} /></Link></div>
      {messages.length ? <ol className={styles.activityList}>{messages.map((message) => <li className={styles.activityItem} key={message.id}><span className={styles.activityIcon}><MessageCircle size={15} /></span><span className={styles.activityCopy}><strong>{displayName(message.mentorship.menteeProfile.user)}</strong><small>{truncatePreview(message.body)}</small></span><time>{fmtDate(message.sentAt, viewerFormat)}</time></li>)}</ol> : <p className={styles.emptyActivity}>{t('activityEmpty')}</p>}
    </section>}
  </div>;
}
