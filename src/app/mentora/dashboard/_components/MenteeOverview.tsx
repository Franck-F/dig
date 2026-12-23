import Link from 'next/link';
import { ArrowRight, CalendarDays, Compass, MessageCircle, Sparkles } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { recommendMentorsForMe, type MentorCardData } from '@/lib/actions/mentora/discovery';
import type { CurrentRoleProfile } from '@/lib/mentora/getCurrentRoleProfile';
import { menteeCompletion, sentRequestsSummary } from '@/lib/mentora/home';
import MentorCard from '../../_components/MentorCard';
import TrainingsPanel from '../resources/formations/TrainingsPanel';
import LatestMessages from './home/LatestMessages';
import { fmtDateTime } from './format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import styles from './dashboard-home.module.css';

export default async function MenteeOverview({ profile }: { profile: Extract<CurrentRoleProfile, { kind: 'mentee' }> }) {
  const user = profile.user;
  const viewerFormat = await getViewerFormat(user.id);
  const mentee = profile.menteeProfile;
  const name = user.firstName || user.name?.split(' ')[0] || user.email.split('@')[0];
  const [t, recommendations, nextSession, pendingSentCount] = await Promise.all([
    getTranslations('mentora.dashboard.home'), safeRecommend(),
    prisma.session.findFirst({
      where: { mentorship: { menteeProfileId: mentee.id }, status: 'SCHEDULED', scheduledAt: { gte: new Date() } },
      orderBy: { scheduledAt: 'asc' },
      select: {
        id: true,
        scheduledAt: true,
        mentorship: { select: { mentorProfile: { select: { user: { select: { name: true, firstName: true, lastName: true } } } } } },
      },
    }).catch(() => null),
    prisma.mentorshipRequest.count({ where: { fromMenteeId: mentee.id, status: 'PENDING' } }).catch(() => 0),
  ]);
  const completion = menteeCompletion({ goals: mentee.goals, languages: mentee.languages, timezone: mentee.timezone, goalSkillsCount: mentee.goalSkills.length, location: mentee.location, currentChallenges: mentee.currentChallenges });
  const nextMentor = nextSession?.mentorship.mentorProfile.user;
  const nextMentorName = nextMentor ? nextMentor.name ?? [nextMentor.firstName, nextMentor.lastName].filter(Boolean).join(' ') : '';
  const requests = sentRequestsSummary(pendingSentCount);

  return <div className={styles.page}>
    <header className={styles.welcome}>
      <div><p className={styles.eyebrow}>MENTORA · ESPACE MENTORÉE</p><h1>Bonjour {name} <Sparkles className={styles.titleIcon} size={22} /></h1><p>Un pas de plus vers vos objectifs commence ici.</p></div>
      <Link href="/mentora/discover" className={styles.primary}><Compass size={17} /> Trouver un mentor <ArrowRight size={16} /></Link>
    </header>

    <div className={styles.layout}>
      <main className={styles.main}>
        {nextSession ? <Link className={styles.session} href={`/mentora/dashboard/sessions/${nextSession.id}`}>
          <div className={styles.sessionIcon}><CalendarDays size={21} /></div><div className={styles.sessionText}><span className={styles.eyebrow}>{t('nextSessionTitle')}</span><strong>{t('nextSessionWith', { date: fmtDateTime(nextSession.scheduledAt, viewerFormat), name: nextMentorName })}</strong><span>Ouvrir les détails de la séance</span></div><ArrowRight className={styles.sessionArrow} size={19} />
        </Link> : <section className={styles.emptySession}><div className={styles.sessionIcon}><CalendarDays size={20} /></div><div><strong>Aucune séance prévue</strong><p>Découvrez des profils et organisez votre première rencontre.</p></div><Link href="/mentora/discover">Découvrir <ArrowRight size={15} /></Link></section>}

        <section className={styles.section}>
          <div className={styles.sectionHead}><div><p className={styles.eyebrow}>SÉLECTION POUR VOUS</p><h3>{t('recommendedTitle')}</h3><p>{t('recommendedSubtitle')}</p></div><Link href="/mentora/discover" className={styles.textLink}>Voir tout <ArrowRight size={15} /></Link></div>
          {recommendations.length ? <div className={styles.mentors}>{recommendations.map((m) => <MentorCard key={m.mentorProfileId} mentor={m} variant="compact" matchScore={m.match?.total} breakdown={m.match?.breakdown} />)}</div> : <div className={styles.empty}><Sparkles size={20} /><span>{t('recommendedEmpty')}</span></div>}
        </section>

        <div className={styles.lowerGrid}><LatestMessages userId={user.id} role="mentee" profileId={mentee.id} /><TrainingsPanel userId={user.id} role="mentee" variant="compact" /></div>
      </main>

      <aside className={styles.rail}>
        <section className={styles.profile}>
          <div className={styles.profileTop}><div className={styles.avatar}>{mentee.photoUrl ? <img src={mentee.photoUrl} alt="" /> : <span>{name.slice(0, 1).toUpperCase()}</span>}</div><div><strong>{user.name || name}</strong>{mentee.location && <span>{mentee.location}</span>}</div></div>
          <div className={styles.progressLabel}><span>Profil complété</span><strong>{completion}%</strong></div><progress className={styles.progress} value={completion} max={100} aria-label={`Profil complété à ${completion}%`} />
          <Link href="/mentora/dashboard/profile/edit" className={styles.secondary}>Compléter mon profil <ArrowRight size={15} /></Link>
        </section>
        <section className={styles.quick}><div className={styles.quickIcon}><MessageCircle size={18} /></div><div><strong>Mes demandes</strong><p>{requests ? t('sentRequests', { count: requests.count }) : 'Suivez vos demandes de mentorat.'}</p></div><Link href={requests?.href ?? '/mentora/dashboard/mentorships'} aria-label="Voir mes demandes"><ArrowRight size={17} /></Link></section>
        <div className={styles.hint}><Sparkles size={17} /><p><strong>Votre progression, à votre rythme.</strong><br />Gardez vos objectifs à jour pour obtenir des recommandations plus pertinentes.</p></div>
      </aside>
    </div>
  </div>;
}

async function safeRecommend(): Promise<MentorCardData[]> {
  try { const result = await recommendMentorsForMe(); return result.status === 'success' && Array.isArray(result.data) ? result.data.slice(0, 3) : []; }
  catch { return []; }
}
