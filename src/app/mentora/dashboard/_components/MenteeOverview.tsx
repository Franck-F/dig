import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, BookOpenCheck, CalendarDays, Compass, MessageCircle, Sparkles, Target } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { recommendMentorsForMe, type MentorCardData } from '@/lib/actions/mentora/discovery';
import type { CurrentRoleProfile } from '@/lib/mentora/getCurrentRoleProfile';
import MentorDirectoryCard from '../../_components/MentorDirectoryCard';
import { fmtDateTime } from './format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import { MENTORA_NOTIFICATION_TYPES } from '@/lib/mentora/notification-types';
import styles from './dashboard-home.module.css';
import TrainingsPanel from '../resources/formations/TrainingsPanel';

type Activity = { id: string; title: string; body: string; at: Date };

export default async function MenteeOverview({ profile }: { profile: Extract<CurrentRoleProfile, { kind: 'mentee' }> }) {
  const user = profile.user;
  const mentee = profile.menteeProfile;
  const firstName = user.firstName || user.name?.split(' ')[0] || user.email.split('@')[0];
  const viewerFormat = await getViewerFormat(user.id);
  const [t, recommendations, upcomingSessions, mentorshipCount, learningMentorships, completedSessionCount, notifications, notificationsText, savedRows] = await Promise.all([
    getTranslations('mentora.dashboard.home.design'),
    safeRecommend(),
    prisma.session.findMany({
      where: { mentorship: { menteeProfileId: mentee.id }, status: 'SCHEDULED', scheduledAt: { gte: new Date() } },
      orderBy: { scheduledAt: 'asc' }, take: 1,
      select: {
        id: true,
        scheduledAt: true,
        durationMinutes: true,
        format: true,
        mentorship: { select: { mentorProfile: { select: { photoUrl: true, user: { select: { name: true, firstName: true, lastName: true } } } } } },
      },
    }).catch(() => []),
    prisma.mentorship.count({ where: { menteeProfileId: mentee.id } }).catch(() => 0),
    prisma.mentorship.findMany({
      where: { menteeProfileId: mentee.id, status: 'ACTIVE' },
      take: 10,
      select: { id: true, goals: { select: { isAchieved: true } } },
    }).catch(() => []),
    prisma.session.count({ where: { menteeProfileId: mentee.id, status: 'COMPLETED' } }).catch(() => 0),
    prisma.notification.findMany({ where: { userId: user.id, type: { in: [...MENTORA_NOTIFICATION_TYPES] } }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, type: true, createdAt: true } }).catch(() => []),
    getTranslations('mentora.notifications'),
    prisma.savedMentor.findMany({ where: { userId: user.id }, select: { mentorProfileId: true } }).catch(() => []),
  ]);
  const savedIds = new Set(savedRows.map((row) => row.mentorProfileId));
  const goalTotal = learningMentorships.reduce((sum, mentorship) => sum + mentorship.goals.length, 0);
  const goalDone = learningMentorships.reduce((sum, mentorship) => sum + mentorship.goals.filter((goal) => goal.isAchieved).length, 0);
  const learningPercent = goalTotal ? Math.round((goalDone / goalTotal) * 100) : 0;
  const isNew = mentorshipCount === 0 && upcomingSessions.length === 0;
  const activity: Activity[] = notifications.map((item) => ({
    id: item.id,
    title: safeTranslate(notificationsText, `types.${item.type}`) || t('activity'),
    body: safeTranslate(notificationsText, `bodies.${item.type}`),
    at: item.createdAt,
  }));

  return <div className={styles.page}>
    <section className={styles.welcome}>
      <div className={styles.welcomeCopy}><p className={styles.kicker}>MENTORA</p><h1>{isNew ? t('newWelcome', { name: firstName }) : t('returnWelcome', { name: firstName })}</h1><p>{isNew ? t('newSubtitle') : t('returnSubtitle')}</p><Link href="/mentora/discover" className={styles.primary}>{t('exploreMentors')} <ArrowRight size={16} /></Link></div>
      <div className={styles.welcomeArt} aria-hidden="true"><div className={styles.artHalo} /><div className={styles.artDesk}><span /><BookOpenCheck size={52} strokeWidth={1.3} /></div><div className={styles.artPlant}><i /><i /><i /><i /></div><Sparkles className={styles.artSparkle} size={22} /></div>
    </section>

    <nav className={styles.homeTabs} aria-label={t('homeSections')}>
      <Link href="/mentora/dashboard" aria-current="page">{t('overviewTab')}</Link>
      <Link href="/mentora/dashboard/learning">{t('learningTab')}</Link>
      <Link href="/mentora/dashboard/sessions">{t('sessionsTab')}</Link>
      <Link href="/mentora/dashboard/messages">{t('messagesTab')}</Link>
      <Link href="/mentora/dashboard/help">{t('helpTab')}</Link>
    </nav>

    <div className={styles.dashboardColumns}>
      <div className={styles.dashboardMain}>
    {isNew ? <section className={styles.start} aria-labelledby="getting-started-title">
      <div className={styles.sectionHeading}><div><p className={styles.kicker}>VOTRE PARCOURS</p><h2 id="getting-started-title">{t('gettingStarted')}</h2></div></div>
      <div className={styles.steps}>
        <Link className={styles.step} href="/mentora/discover"><span className={styles.stepNumber}>01</span><span className={styles.stepIcon}><Compass size={20} /></span><span className={styles.stepText}><strong>{t('stepExplore')}</strong><small>{t('stepExploreBody')}</small></span><ArrowRight size={16} className={styles.stepArrow} /></Link>
        <Link className={styles.step} href="/mentora/discover"><span className={styles.stepNumber}>02</span><span className={styles.stepIcon}><CalendarDays size={20} /></span><span className={styles.stepText}><strong>{t('stepBook')}</strong><small>{t('stepBookBody')}</small></span><ArrowRight size={16} className={styles.stepArrow} /></Link>
        <Link className={styles.step} href="/mentora/dashboard/resources"><span className={styles.stepNumber}>03</span><span className={styles.stepIcon}><BookOpenCheck size={20} /></span><span className={styles.stepText}><strong>{t('stepTrack')}</strong><small>{t('stepTrackBody')}</small></span><ArrowRight size={16} className={styles.stepArrow} /></Link>
      </div>
    </section> : <section className={styles.upcoming} aria-labelledby="upcoming-title">
      <div className={styles.sectionHeading}><div><p className={styles.kicker}>VOTRE AGENDA</p><h2 id="upcoming-title">{t('upcoming')}</h2></div><Link href="/mentora/dashboard/sessions" className={styles.sectionLink}>{t('viewAll')} <ArrowRight size={14} /></Link></div>
      {upcomingSessions.length ? <div className={styles.sessions}>{upcomingSessions.map((session) => {
        const mentor = session.mentorship.mentorProfile;
        const mentorName = mentor.user.name ?? [mentor.user.firstName, mentor.user.lastName].filter(Boolean).join(' ');
        return <Link key={session.id} className={styles.session} href={`/mentora/dashboard/sessions/${session.id}`}>
          {mentor.photoUrl ? <Image className={styles.sessionAvatar} src={mentor.photoUrl} alt="" width={48} height={48} /> : <span className={styles.sessionAvatarFallback}>{mentorName.slice(0, 1)}</span>}
          <span className={styles.sessionPerson}><strong>{mentorName}</strong><small>{fmtDateTime(session.scheduledAt, viewerFormat)} · {session.durationMinutes} min</small></span>
          <span className={styles.sessionFormat}>{session.format === 'REMOTE_VIDEO' ? t('remote') : session.format === 'IN_PERSON' ? t('inPerson') : t('phone')}</span>
          <span className={styles.sessionCta}>{t('viewSession')} <ArrowRight size={14} /></span>
        </Link>;
      })}</div> : <div className={styles.emptySessions}><CalendarDays size={21} /><div><strong>{t('noSession')}</strong><p>{t('noSessionBody')}</p></div><Link href="/mentora/discover">{t('exploreMentors')} <ArrowRight size={14} /></Link></div>}
    </section>}

    <section className={styles.recommendations} aria-labelledby="recommendations-title">
      <div className={styles.sectionHeading}><div><p className={styles.kicker}>MATCHING PERSONNALISÉ</p><h2 id="recommendations-title">{t('recommended')}</h2></div><Link href="/mentora/discover" className={styles.sectionLink}>{t('viewAll')} <ArrowRight size={14} /></Link></div>
      {recommendations.length ? <div className={styles.mentorGrid}>{recommendations.map((mentor) => <MentorDirectoryCard key={mentor.mentorProfileId} mentor={mentor} initialSaved={savedIds.has(mentor.mentorProfileId)} />)}</div> : <div className={styles.noRecommendations}><Compass size={20} /><p>{t('recommendedEmpty')}</p><Link href="/mentora/discover">{t('exploreMentors')} <ArrowRight size={14} /></Link></div>}
    </section>

    {!isNew && <section className={styles.activity} aria-labelledby="activity-title">
      <div className={styles.sectionHeading}><div><p className={styles.kicker}>MISES À JOUR</p><h2 id="activity-title">{t('activity')}</h2></div><Link href="/mentora/dashboard/notifications" className={styles.sectionLink}>{t('viewAll')} <ArrowRight size={14} /></Link></div>
      {activity.length ? <ol className={styles.activityList}>{activity.map((item) => <li className={styles.activityItem} key={item.id}><span className={styles.activityIcon}><MessageCircle size={15} /></span><span className={styles.activityCopy}><strong>{item.title}</strong>{item.body && <small>{item.body}</small>}</span><time>{fmtDateTime(item.at, viewerFormat)}</time></li>)}</ol> : <p className={styles.emptyActivity}>{t('activityEmpty')}</p>}
    </section>}

    {isNew && <section className={styles.ready}><div><span className={styles.readyIcon}><Sparkles size={20} /></span><div><h2>{t('readyTitle')}</h2><p>{t('readyBody')}</p></div></div><Link href="/mentora/discover" className={styles.readyLink}>{t('browseMentors')} <ArrowRight size={15} /></Link></section>}
      </div>

      <aside className={styles.dashboardAside} aria-label={t('learningTitle')}>
        <section className={styles.learningCard} aria-labelledby="learning-summary-title">
          <div className={styles.learningHeading}>
            <span className={styles.learningIcon}><Target size={18} /></span>
            <div><p className={styles.kicker}>{t('learningEyebrow')}</p><h2 id="learning-summary-title">{t('learningTitle')}</h2></div>
          </div>
          <div className={styles.learningStats}>
            <div><strong>{goalDone}<span>/{goalTotal}</span></strong><small>{t('goalsProgress')}</small></div>
            <div><strong>{completedSessionCount}</strong><small>{t('sessionsCompleted')}</small></div>
          </div>
          <div className={styles.progressTrack} role="progressbar" aria-label={t('goalsProgress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={learningPercent}>
            <span style={{ width: `${learningPercent}%` }} />
          </div>
          <p className={styles.progressCaption}>{goalTotal ? t('progressPercent', { percent: learningPercent }) : t('progressEmpty')}</p>
          <Link className={styles.learningLink} href="/mentora/dashboard/learning">
            {t('viewLearning')} <ArrowRight size={14} />
          </Link>
        </section>
        <TrainingsPanel userId={user.id} role="mentee" variant="compact" />
      </aside>
    </div>
  </div>;
}

async function safeRecommend(): Promise<MentorCardData[]> {
  try { const result = await recommendMentorsForMe(); return result.status === 'success' && Array.isArray(result.data) ? result.data.slice(0, 4) : []; }
  catch { return []; }
}

function safeTranslate(t: Awaited<ReturnType<typeof getTranslations>>, key: string): string {
  try {
    const value = t(key as Parameters<typeof t>[0]);
    return value.startsWith('mentora.notifications.') ? '' : value;
  } catch { return ''; }
}
