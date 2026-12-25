import Link from 'next/link';
import Image from 'next/image';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import StatusPill from '../../_components/StatusPill';
import { fmtDateTime } from '../../_components/format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import SessionActions from './SessionActions';
import { CalendarDays, CheckCircle2, Clock3, MapPin, Video, ArrowRight } from 'lucide-react';
import styles from './session.module.css';
import AddToCalendar from './AddToCalendar';

/**
 * Session detail page.
 *
 * Auth check: caller must be the mentor or the mentee on the parent
 * mentorship — anything else → notFound().
 *
 * The page renders summary info + (when applicable) the join button, then
 * defers all mutating UI (cancel, reschedule, complete, notes, review CTA)
 * to the `SessionActions` client island.
 */
export default async function SessionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/sessions');

  const { id } = await params;
  const userId = session.user.id;
  const viewerFormat = await getViewerFormat(userId);
  const t = await getTranslations('mentora.sessions.detail');
  const tShared = await getTranslations('mentora.sessions');

  const s = await prisma.session.findUnique({
    where: { id },
    include: {
      mentorship: {
        include: {
          mentorProfile: { include: { user: true } },
          menteeProfile: { include: { user: true } },
          goals: { orderBy: { createdAt: 'asc' }, include: { skill: { select: { name: true } } } },
        },
      },
    },
  });
  if (!s) notFound();

  const iAmMentor = s.mentorship.mentorProfile.userId === userId;
  const iAmMentee = s.mentorship.menteeProfile.userId === userId;
  if (!iAmMentor && !iAmMentee) notFound();

  // Has the mentee already left a review for this session?
  const myReview = iAmMentee
    ? await prisma.review.findFirst({
        where: { sessionId: s.id, authorUserId: userId },
        select: { id: true },
      })
    : null;

  const otherUser = iAmMentor ? s.mentorship.menteeProfile.user : s.mentorship.mentorProfile.user;
  const otherName =
    otherUser.name ??
    ([otherUser.firstName, otherUser.lastName].filter(Boolean).join(' ').trim() ||
      otherUser.email);
  const statusKey = mapStatus(s.status);
  const formatKey = mapFormat(s.format);
  const isPast = new Date(s.scheduledAt).getTime() < Date.now();
  const canMarkComplete = iAmMentor && s.status === 'SCHEDULED' && isPast;
  const canReview = iAmMentee && s.status === 'COMPLETED' && !myReview;
  const mentor = s.mentorship.mentorProfile;
  const otherProfilePhoto = iAmMentor ? s.mentorship.menteeProfile.photoUrl : mentor.photoUrl;
  const nextSession = s.status === 'SCHEDULED' ? null : await prisma.session.findFirst({
    where: { mentorshipId: s.mentorshipId, status: 'SCHEDULED', scheduledAt: { gte: new Date() }, id: { not: s.id } },
    orderBy: { scheduledAt: 'asc' }, select: { id: true, scheduledAt: true, agenda: true },
  });
  const initials = otherName.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase();
  const formatLabel = tShared(`formatLabels.${formatKey}`);
  const mentorName = mentor.user.name ?? ([mentor.user.firstName, mentor.user.lastName].filter(Boolean).join(' ').trim() || mentor.user.email);
  const sessionTitle = s.agenda?.split('\n').map((line) => line.trim()).find(Boolean) ?? tShared('card.untitled');

  return (
    <main className={styles.page}>
      <Link href="/mentora/dashboard/sessions" className={styles.back}>← {t('backToSessions')}</Link>
      {s.status === 'SCHEDULED' && <section className={styles.confirmation}>
        <span><CheckCircle2 size={22} /></span><div><h1>Réservation confirmée</h1><p>Votre session avec {mentorName} est enregistrée. Aucun paiement n’est demandé.</p></div>
        <div className={styles.confirmActions}><AddToCalendar title={sessionTitle} startIso={s.scheduledAt.toISOString()} durationMinutes={s.durationMinutes} location={s.meetingUrl ?? s.location ?? formatLabel} />{s.meetingUrl && <a className={styles.primary} href={s.meetingUrl} target="_blank" rel="noopener noreferrer"><Video size={15} />{t('joinCta')}</a>}</div>
      </section>}
      <header className={styles.hero}>
        <div className={styles.person}>
          <span className={styles.avatar}>{otherProfilePhoto ? <Image src={otherProfilePhoto} alt="" fill unoptimized sizes="56px" /> : initials || 'M'}</span>
          <div><p>{t('sessionWith')}</p><h1>{otherName}</h1><span>{mentor.headline}</span></div>
        </div>
        <div className={styles.heroStatus}><StatusPill status={s.status} label={tShared(`statusLabels.${statusKey}`)} /><span>{sessionTitle}</span></div>
        <div className={styles.heroActions}><Link href={`/mentora/dashboard/mentorships/${s.mentorshipId}?tab=sessions`} className={styles.secondary}>{t('mentorshipLink')} <ArrowRight size={14} /></Link></div>
      </header>
      <nav className={styles.tabs} aria-label={t('sectionsLabel')}><a href="#overview" aria-current="page">{t('overviewTab')}</a><a href="#notes">{t('notesTab')}</a><a href="#goals">{t('goalsTab')}</a><a href="#actions">{t('actionsTab')}</a></nav>
      <section className={styles.meta} id="overview">
        <div><CalendarDays size={17} /><span><small>{t('whenLabel')}</small><strong>{fmtDateTime(s.scheduledAt, viewerFormat)}</strong></span></div>
        <div><Clock3 size={17} /><span><small>{t('durationLabel')}</small><strong>{tShared('card.duration', { minutes: s.durationMinutes })}</strong></span></div>
        <div>{s.format === 'IN_PERSON' ? <MapPin size={17} /> : <Video size={17} />}<span><small>{t('formatLabel')}</small><strong>{formatLabel}{s.location ? ` · ${s.location}` : ''}</strong></span></div>
      </section>
      <div className={styles.columns}>
        <div className={styles.mainColumn}>
          <section className={styles.card}><header><div><p>{t('agendaEyebrow')}</p><h2>{t('agendaLabel')}</h2></div></header><p className={styles.agenda}>{s.agenda || t('agendaEmpty')}</p>{s.status === 'CANCELLED' ? <p className={styles.notice}>{t('cancelledHint')}</p> : null}{s.status === 'COMPLETED' ? <p className={styles.notice}>{t('completedHint')}</p> : null}</section>
          <section className={styles.card} id="notes"><header><div><p>{t('notesEyebrow')}</p><h2>{t('notesTitle')}</h2></div></header><SessionActions sessionId={s.id} status={s.status} isMentor={iAmMentor} isMentee={iAmMentee} canComplete={canMarkComplete} canReview={canReview} sharedNotes={s.sharedNotes ?? ''} privateNotes={s.mentorNotesPrivate ?? ''} meetingUrl={s.meetingUrl} /></section>
        </div>
        <aside className={styles.sideColumn}>
          <section className={styles.card} id="goals"><header><div><p>{t('progressEyebrow')}</p><h2>{t('goalsTab')}</h2></div></header>{s.mentorship.goals.length ? <ul className={styles.goals}>{s.mentorship.goals.map((goal) => <li key={goal.id}><span className={goal.isAchieved ? styles.goalDone : styles.goalIcon}>{goal.isAchieved ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}</span><span><strong>{goal.description}</strong>{goal.skill ? <small>{goal.skill.name}</small> : null}</span></li>)}</ul> : <p className={styles.muted}>{t('goalsEmpty')}</p>}</section>
          {nextSession ? <section className={styles.next}><p>{t('nextSessionEyebrow')}</p><h2>{nextSession.agenda?.split('\n')[0] || t('title')}</h2><span>{fmtDateTime(nextSession.scheduledAt, viewerFormat)}</span><Link href={`/mentora/dashboard/sessions/${nextSession.id}`}>{t('nextSessionCta')} →</Link></section> : null}
        </aside>
      </div>
      <div id="actions" className={styles.actionFooter}><Link href={`/mentora/dashboard/mentorships/${s.mentorshipId}?tab=sessions`}>← {t('mentorshipLink')}</Link></div>
    </main>
  );
}

function mapStatus(s: string) {
  switch (s) {
    case 'SCHEDULED': return 'scheduled';
    case 'IN_PROGRESS': return 'inProgress';
    case 'COMPLETED': return 'completed';
    case 'CANCELLED': return 'cancelled';
    case 'NO_SHOW': return 'noShow';
    default: return 'scheduled';
  }
}
function mapFormat(f: string) {
  switch (f) {
    case 'REMOTE_VIDEO': return 'remoteVideo';
    case 'IN_PERSON': return 'inPerson';
    case 'PHONE': return 'phone';
    default: return 'remoteVideo';
  }
}
