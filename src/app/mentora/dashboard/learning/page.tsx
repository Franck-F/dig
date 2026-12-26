import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, BookOpenCheck, CalendarCheck2, CheckCircle2, Target, UsersRound } from '@/components/icons';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import { fmtDate } from '@/lib/mentora/format';
import TrainingsPanel from '../resources/formations/TrainingsPanel';
import { computeTrainingProgress, trainingsFor } from '@/lib/mentora/trainings';
import ProfileWorkspaceHeader from '../_components/ProfileWorkspaceHeader';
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
    return <main className={styles.page}><ProfileWorkspaceHeader active="learning" />
      <header className={styles.heading}><p>{t('eyebrow')}</p><h1>{t('title')}</h1><span>{t('subtitle')}</span></header>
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
  if (profile.kind === 'mentor') {
    const [mentorships, completedCount, completions] = await Promise.all([
      prisma.mentorship.findMany({
        where: { mentorProfileId: profile.mentorProfile.id, status: 'ACTIVE' },
        orderBy: { startedAt: 'desc' },
        include: { menteeProfile: { select: { id: true, user: { select: { name: true, firstName: true, lastName: true } } } } },
      }),
      prisma.session.count({ where: { mentorProfileId: profile.mentorProfile.id, status: 'COMPLETED' } }),
      prisma.mentoraTrainingCompletion.findMany({ where: { userId }, select: { moduleSlug: true } }),
    ]);
    const modules = trainingsFor('mentor');
    const progress = computeTrainingProgress(modules, completions.map((row) => row.moduleSlug));
    const upcomingCount = await prisma.session.count({
      where: { mentorProfileId: profile.mentorProfile.id, status: 'SCHEDULED', scheduledAt: { gte: new Date() } },
    });
    return <main className={styles.page}><ProfileWorkspaceHeader active="learning" />
      <header className={styles.heading}><p>VOTRE PARCOURS</p><h1>Mon apprentissage</h1><span>Retrouvez vos formations et suivez votre progression comme mentor.</span></header>
      <section className={styles.summary}>
        <div className={styles.summaryTitle}><span><Target size={19} /></span><div><h2>Progression mentor</h2><p>Des repères concrets pour accompagner les mentoré·es avec confiance.</p></div></div>
        <div className={styles.stats}><div><strong>{progress.done}<small>/{progress.total}</small></strong><span>Modules terminés</span></div><div><strong>{completedCount}</strong><span>Sessions réalisées</span></div><div><strong>{upcomingCount}</strong><span>Sessions à venir</span></div></div>
        <div className={styles.progress}><span style={{ width: `${progress.percent}%` }} /></div>
      </section>
      <section className={styles.goalsSection}>
        <div className={styles.sectionHeading}><div><p>VOS MENTORÉ·ES</p><h2>Relations actives</h2></div><span className={styles.count}>{mentorships.length}</span></div>
        {mentorships.length ? <div className={styles.goalList}>{mentorships.map((mentorship) => {
          const name = mentorship.menteeProfile.user.name || [mentorship.menteeProfile.user.firstName, mentorship.menteeProfile.user.lastName].filter(Boolean).join(' ') || 'Mentoré·e';
          return <Link className={styles.goal} href={`/mentora/dashboard/mentorships/${mentorship.id}`} key={mentorship.id}><span className={styles.goalIcon}><UsersRound size={18} /></span><span className={styles.goalCopy}><strong>{name}</strong><small>Mentorat actif depuis le {fmtDate(mentorship.startedAt)}</small></span><span className={styles.status}>Voir le mentorat</span><ArrowRight size={16} /></Link>;
        })}</div> : <div className={styles.empty}><UsersRound size={22} /><div><strong>Aucune relation active</strong><p>Vos mentorats actifs apparaîtront ici.</p></div><Link href="/mentora/dashboard/sessions">Voir mes sessions <ArrowRight size={14} /></Link></div>}
      </section>
      <section className={styles.trainingSection}><div className={styles.sectionHeading}><div><p>FORMATIONS MENTOR</p><h2>Renforcer sa pratique</h2></div><BookOpenCheck size={19} /></div><TrainingsPanel userId={userId} role="mentor" variant="full" /></section>
      <Link className={styles.sessionsLink} href="/mentora/dashboard/sessions"><CalendarCheck2 size={18} /> Gérer mes sessions <ArrowRight size={16} /></Link>
    </main>;
  }
  redirect('/mentora/onboarding');
}
