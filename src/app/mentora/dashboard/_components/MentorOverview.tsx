import Link from 'next/link';
import { ArrowRight, CalendarDays, Check, Clock3, MessageCircle, Sparkles, UsersRound } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { prisma } from '@/lib/prisma';
import type { CurrentRoleProfile } from '@/lib/mentora/getCurrentRoleProfile';
import { isMentorAvailable } from '@/lib/mentora/badges';
import { mentorCompletion, truncatePreview } from '@/lib/mentora/home';
import LatestMessages from './home/LatestMessages';
import TrainingsPanel from '../resources/formations/TrainingsPanel';
import { fmtDate, fmtDateTime } from './format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import styles from './dashboard-home.module.css';

type PersonName = { name: string | null; firstName: string | null; lastName: string | null };
function displayName(u: PersonName): string { return u.name ?? ([u.firstName, u.lastName].filter(Boolean).join(' ').trim() || '—'); }

export default async function MentorOverview({ profile }: { profile: Extract<CurrentRoleProfile, { kind: 'mentor' }> }) {
  const user = profile.user; const viewerFormat = await getViewerFormat(user.id); const mentor = profile.mentorProfile;
  const [t, pendingRequests, upcomingSessions, activeMentorships] = await Promise.all([
    getTranslations('mentora.dashboard.home'),
    prisma.mentorshipRequest.findMany({ where: { toMentorId: mentor.id, status: 'PENDING' }, orderBy: { createdAt: 'desc' }, take: 3, select: { id: true, message: true, createdAt: true, fromMentee: { select: { user: { select: { name: true, firstName: true, lastName: true } } } } } }).catch(() => []),
    prisma.session.findMany({ where: { mentorship: { mentorProfileId: mentor.id }, status: 'SCHEDULED', scheduledAt: { gte: new Date() } }, orderBy: { scheduledAt: 'asc' }, take: 3, select: { id: true, scheduledAt: true, mentorship: { select: { menteeProfile: { select: { user: { select: { name: true, firstName: true, lastName: true } } } } } } } }).catch(() => []),
    prisma.mentorship.count({ where: { mentorProfileId: mentor.id, status: 'ACTIVE' } }).catch(() => 0),
  ]);
  const completion = mentorCompletion({ headline: mentor.headline, bio: mentor.bio, photoUrl: mentor.photoUrl, linkedinUrl: mentor.linkedinUrl, languages: mentor.languages, skillsCount: mentor.skills.length });
  const name = user.firstName || user.name?.split(' ')[0] || user.email.split('@')[0];
  const available = isMentorAvailable({ isAcceptingMentees: mentor.isAcceptingMentees, activeMentorships, maxConcurrentMentees: mentor.maxConcurrentMentees });

  return <div className={styles.page}>
    <header className={styles.welcome}><div><p className={styles.eyebrow}>MENTORA · ESPACE MENTOR</p><h1>Bonjour {name} <Sparkles className={styles.titleIcon} size={22} /></h1><p>Votre accompagnement fait la différence. Voici votre activité.</p></div><Link href="/mentora/dashboard/profile/edit" className={styles.primary}>Gérer mon profil <ArrowRight size={16} /></Link></header>
    <div className={styles.layout}><main className={styles.main}>
      <div className={styles.stats}>
        <Link href="/mentora/dashboard/requests" className={styles.stat}><div className={styles.statIcon}><UsersRound size={20} /></div><div><span>Demandes en attente</span><strong>{pendingRequests.length}</strong><small>À examiner</small></div><ArrowRight size={16} /></Link>
        <Link href="/mentora/dashboard/mentorships" className={styles.stat}><div className={styles.statIcon}><Check size={20} /></div><div><span>Mentorats actifs</span><strong>{activeMentorships}</strong><small>Accompagnements</small></div><ArrowRight size={16} /></Link>
        <Link href="/mentora/dashboard/sessions" className={styles.stat}><div className={styles.statIcon}><CalendarDays size={20} /></div><div><span>Prochaines séances</span><strong>{upcomingSessions.length}</strong><small>À venir</small></div><ArrowRight size={16} /></Link>
      </div>
      <section className={styles.section}><div className={styles.sectionHead}><div><p className={styles.eyebrow}>À TRAITER</p><h3>{t('requestsTitle')}</h3></div><Link href="/mentora/dashboard/requests" className={styles.textLink}>{t('requestsCta')} <ArrowRight size={15} /></Link></div>
        {pendingRequests.length ? <div className={styles.requestList}>{pendingRequests.map((r) => <article className={styles.request} key={r.id}><div className={styles.requestAvatar}>{displayName(r.fromMentee.user).slice(0, 1).toUpperCase()}</div><div className={styles.requestBody}><div className={styles.requestTop}><strong>{displayName(r.fromMentee.user)}</strong><time>{fmtDate(r.createdAt, viewerFormat)}</time></div><p>{truncatePreview(r.message)}</p></div><Link href="/mentora/dashboard/requests" className={styles.requestAction}>Examiner <ArrowRight size={14} /></Link></article>)}</div> : <div className={styles.empty}><UsersRound size={20} /><span>{t('requestsEmpty')}</span></div>}
      </section>
      <section className={styles.section}><div className={styles.sectionHead}><div><p className={styles.eyebrow}>AGENDA</p><h3>{t('sessionsTitle')}</h3></div><Link href="/mentora/dashboard/sessions" className={styles.textLink}>{t('sessionsCta')} <ArrowRight size={15} /></Link></div>
        {upcomingSessions.length ? <div className={styles.sessionList}>{upcomingSessions.map((s) => <Link className={styles.sessionRow} key={s.id} href={`/mentora/dashboard/sessions/${s.id}`}><div className={styles.sessionDateIcon}><CalendarDays size={18} /></div><div><strong>{displayName(s.mentorship.menteeProfile.user)}</strong><span>{fmtDateTime(s.scheduledAt, viewerFormat)}</span></div><Clock3 size={17} /></Link>)}</div> : <div className={styles.empty}><CalendarDays size={20} /><span>{t('sessionsEmpty')}</span></div>}
      </section>
      <div className={styles.lowerGrid}><LatestMessages userId={user.id} role="mentor" profileId={mentor.id} /><TrainingsPanel userId={user.id} role="mentor" variant="compact" /></div>
    </main>
    <aside className={styles.rail}><section className={styles.profile}><div className={styles.profileTop}><div className={styles.avatar}>{mentor.photoUrl ? <img src={mentor.photoUrl} alt="" /> : <span>{name.slice(0, 1).toUpperCase()}</span>}</div><div><strong>{user.name || name}</strong><span>{mentor.location || 'Mentor Mentora'}</span><span className={available ? styles.available : styles.unavailable}>{available ? 'Disponible' : 'Indisponible'}</span></div></div><div className={styles.progressLabel}><span>Profil complété</span><strong>{completion}%</strong></div><progress className={styles.progress} value={completion} max={100} aria-label={`Profil complété à ${completion}%`} /><Link href="/mentora/dashboard/profile/edit" className={styles.secondary}>Mettre à jour mon profil <ArrowRight size={15} /></Link></section>
      <Link href="/mentora/dashboard/messages" className={styles.quick}><div className={styles.quickIcon}><MessageCircle size={18} /></div><div><strong>Messages</strong><p>Échangez avec vos mentorées</p></div><ArrowRight size={17} /></Link>
      <div className={styles.hint}><UsersRound size={17} /><p><strong>Un accompagnement de qualité.</strong><br />Des objectifs clairs et des points réguliers aident chaque mentorée à avancer.</p></div>
    </aside></div>
  </div>;
}
