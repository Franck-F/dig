import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, BookOpenCheck, CalendarCheck2, CheckCircle2, Target } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import TrainingsPanel from '../resources/formations/TrainingsPanel';
import styles from './learning.module.css';

export const dynamic = 'force-dynamic';

export default async function LearningPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/learning');
  const userId = session.user.id;
  const [profile, t] = await Promise.all([
    getCurrentRoleProfile(userId),
    getTranslations('mentora.dashboard.home.design'),
  ]);
  if (profile.kind === 'mentee') {
    const [mentorships, completedCount] = await Promise.all([
      prisma.mentorship.findMany({ where: { menteeProfileId: profile.menteeProfile.id, status: 'ACTIVE' }, orderBy: { startedAt: 'desc' }, include: { mentorProfile: { select: { id: true, headline: true, user: { select: { name: true, firstName: true, lastName: true } } } }, goals: { orderBy: { createdAt: 'asc' }, include: { skill: { select: { name: true } } } } } }),
      prisma.session.count({ where: { menteeProfileId: profile.menteeProfile.id, status: 'COMPLETED' } }),
    ]);
    const goals = mentorships.flatMap((mentorship) => mentorship.goals.map((goal) => ({ ...goal, mentorshipId: mentorship.id, mentorName: mentorship.mentorProfile.user.name ?? [mentorship.mentorProfile.user.firstName, mentorship.mentorProfile.user.lastName].filter(Boolean).join(' ') })));
    const achieved = goals.filter((goal) => goal.isAchieved).length;
    const percent = goals.length ? Math.round((achieved / goals.length) * 100) : 0;
    return <main className={styles.page}>
      <header className={styles.heading}><p>{t('eyebrow')}</p><h1>{t('title')}</h1><span>{t('subtitle')}</span></header>
      <nav className={styles.tabs} aria-label={t('navigation')}><Link href="/mentora/dashboard">{t('overview')}</Link><Link href="/mentora/dashboard/learning" aria-current="page">{t('title')}</Link><Link href="/mentora/dashboard/sessions">{t('sessions')}</Link><Link href="/mentora/dashboard/messages">{t('messages')}</Link><Link href="/mentora/dashboard/help">{t('helpTab')}</Link></nav>
      <section className={styles.summary}>
        <div className={styles.summaryTitle}><span><Target size={19} /></span><div><h2>{t('progressTitle')}</h2><p>{t('progressIntro')}</p></div></div>
        <div className={styles.stats}><div><strong>{achieved}<small>/{goals.length}</small></strong><span>{t('goalsDone')}</span></div><div><strong>{completedCount}</strong><span>{t('sessionsDone')}</span></div><div><strong>{percent}%</strong><span>{t('overall')}</span></div></div>
        <div className={styles.progress}><span style={{ width: `${percent}%` }} /></div>
      </section>
      <section className={styles.goalsSection}><div className={styles.sectionHeading}><div><p>{t('roadmapEyebrow')}</p><h2>{t('goalsTitle')}</h2></div><span className={styles.count}>{goals.length}</span></div>
        {goals.length ? <div className={styles.goalList}>{goals.map((goal) => <Link className={styles.goal} href={`/mentora/dashboard/mentorships/${goal.mentorshipId}?tab=goals`} key={goal.id}><span className={goal.isAchieved ? styles.goalDone : styles.goalIcon}>{goal.isAchieved ? <CheckCircle2 size={19} /> : <Target size={18} />}</span><span className={styles.goalCopy}><strong>{goal.description}</strong><small>{goal.skill?.name ? `${goal.skill.name} · ` : ''}{goal.mentorName}</small></span><span className={goal.isAchieved ? styles.statusDone : styles.status}>{goal.isAchieved ? t('completed') : t('inProgress')}</span><ArrowRight size={16} /></Link>)}</div> : <div className={styles.empty}><Target size={22} /><div><strong>{t('noGoalsTitle')}</strong><p>{t('noGoalsBody')}</p></div>{mentorships[0] ? <Link href={`/mentora/dashboard/mentorships/${mentorships[0].id}?tab=goals`}>{t('createGoals')} <ArrowRight size={14} /></Link> : <Link href="/mentora/discover">{t('findMentor')} <ArrowRight size={14} /></Link>}</div>}
      </section>
      <section className={styles.trainingSection}><div className={styles.sectionHeading}><div><p>{t('resourcesEyebrow')}</p><h2>{t('resourcesTitle')}</h2></div><BookOpenCheck size={19} /></div><TrainingsPanel userId={userId} role="mentee" variant="full" /></section>
      <Link className={styles.sessionsLink} href="/mentora/dashboard/sessions"><CalendarCheck2 size={18} /> {t('sessionHistory')} <ArrowRight size={16} /></Link>
    </main>;
  }
  if (profile.kind === 'mentor') redirect('/mentora/dashboard/sessions');
  redirect('/mentora/onboarding');
}
