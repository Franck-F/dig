import Link from 'next/link';
import Image from 'next/image';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  ArrowUpRight, BookOpen, CalendarDays, CheckCircle2, Clock3,
  ExternalLink, FileText, MessageCircle, Video,
} from '@/components/icons';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import { fmtDate, fmtDateTime } from '../../_components/format';
import StatusPill from '../../_components/StatusPill';
import { trainingsFor, computeTrainingProgress } from '@/lib/mentora/trainings';
import SessionActions from './SessionActions';
import styles from './session.module.css';

function displayName(user: { name: string | null; firstName: string | null; lastName: string | null; email: string }) {
  return user.name ?? ([user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email);
}
function initials(name: string) { return name.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'M'; }

export default async function SessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, userSession] = await Promise.all([params, auth()]);
  if (!userSession?.user?.id) redirect(`/login?next=/mentora/dashboard/sessions/${id}`);
  const userId = userSession.user.id;
  const [viewerFormat, t, tShared] = await Promise.all([
    getViewerFormat(userId),
    getTranslations('mentora.sessions.detail'),
    getTranslations('mentora.sessions'),
  ]);
  const s = await prisma.session.findUnique({
    where: { id },
    include: { mentorship: { include: {
      mentorProfile: { include: { user: true } },
      menteeProfile: { include: { user: true } },
      goals: { orderBy: { createdAt: 'asc' }, include: { skill: { select: { name: true } } } },
    } } },
  });
  if (!s) notFound();
  const iAmMentor = s.mentorship.mentorProfile.userId === userId;
  const iAmMentee = s.mentorship.menteeProfile.userId === userId;
  if (!iAmMentor && !iAmMentee) notFound();

  const mentor = s.mentorship.mentorProfile;
  const mentorName = displayName(mentor.user);
  const otherProfile = iAmMentor ? s.mentorship.menteeProfile : mentor;
  const otherName = displayName(otherProfile.user);
  const statusKey = ({ SCHEDULED: 'scheduled', IN_PROGRESS: 'inProgress', COMPLETED: 'completed', CANCELLED: 'cancelled', NO_SHOW: 'noShow' } as const)[s.status];
  const formatKey = ({ REMOTE_VIDEO: 'remoteVideo', IN_PERSON: 'inPerson', PHONE: 'phone' } as const)[s.format];
  const sessionTitle = s.agenda?.split('\n').map((line) => line.trim()).find(Boolean) ?? tShared('card.untitled');
  const myReview = iAmMentee ? await prisma.review.findFirst({ where: { sessionId: s.id, authorUserId: userId }, select: { id: true, rating: true } }) : null;
  const canComplete = iAmMentor && s.status === 'SCHEDULED' && s.scheduledAt.getTime() < Date.now();
  const canReview = iAmMentee && s.status === 'COMPLETED' && !myReview;
  const next = s.status === 'SCHEDULED' || s.status === 'IN_PROGRESS'
    ? s
    : await prisma.session.findFirst({
        where: { mentorshipId: s.mentorshipId, id: { not: s.id }, status: { in: ['SCHEDULED', 'IN_PROGRESS'] }, scheduledAt: { gte: new Date() } },
        orderBy: { scheduledAt: 'asc' },
      });
  const trainings = trainingsFor(iAmMentor ? 'mentor' : 'mentee');
  const completedTrainings = await prisma.mentoraTrainingCompletion.findMany({ where: { userId }, select: { moduleSlug: true } });
  const completedSlugs = new Set(completedTrainings.map((row) => row.moduleSlug));
  const progress = computeTrainingProgress(trainings, completedSlugs);
  const nextTraining = trainings.find((item) => !completedSlugs.has(item.slug)) ?? trainings[0];
  const resources = await prisma.resource.findMany({
    where: { audience: { in: ['MENTORA', 'BOTH'] }, archivedAt: null },
    orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
    take: 3,
    select: { id: true, title: true, url: true, kind: true, category: true },
  });

  const statusLabel = tShared(`statusLabels.${statusKey}`);
  const formatLabel = tShared(`formatLabels.${formatKey}`);
  const liveHref = `/mentora/dashboard/sessions/${s.id}/live`;
  return <main className={styles.page}>
    <Link href="/mentora/dashboard/sessions" className={styles.back}>← {t('backToSessions')}</Link>

    <section className={styles.sessionBar} aria-label={t('title')}>
      <div className={styles.sessionIdentity}>
        <span className={styles.avatar}>{otherProfile.photoUrl ? <Image src={otherProfile.photoUrl} alt="" fill unoptimized sizes="44px" /> : initials(otherName)}</span>
        <div className={styles.sessionName}><div className={styles.titleLine}><h1>{tShared('card.with', { name: otherName })}</h1><StatusPill status={s.status} label={statusLabel} /></div><p>{sessionTitle} · {tShared('card.duration', { minutes: s.durationMinutes })}</p></div>
      </div>
      <div className={styles.barMeta}><CalendarDays size={15} /><span>{fmtDate(s.scheduledAt, viewerFormat)}</span></div>
      <div className={styles.barMeta}><Clock3 size={15} /><span>{fmtDateTime(s.scheduledAt, viewerFormat).split('·').pop()?.trim()} · {tShared('card.duration', { minutes: s.durationMinutes })}</span></div>
      {next?.meetingUrl && <a className={styles.detailsLink} href={next.meetingUrl} target="_blank" rel="noopener noreferrer">{t('joinCta')} <ArrowUpRight size={14} /></a>}
    </section>

    <div className={styles.columns}>
      <div className={styles.mainColumn}>
        <section className={styles.panel} id="notes">
          <header className={styles.panelHeader}><div className={styles.sectionTitle}><FileText size={16} /><h2>{t('notesTitle')}</h2></div><span className={styles.visibility}>{iAmMentor ? t('notesPrivate') : t('notesShared')}</span></header>
          <SessionActions sessionId={s.id} status={s.status} isMentor={iAmMentor} isMentee={iAmMentee} canComplete={canComplete} canReview={canReview} sharedNotes={s.sharedNotes ?? ''} privateNotes={s.mentorNotesPrivate ?? ''} meetingUrl={s.meetingUrl} />
        </section>

        <section className={styles.panel}>
          <header className={styles.panelHeader}><div className={styles.sectionTitle}><BookOpen size={16} /><h2>Ressources utiles</h2></div><Link href="/mentora/dashboard/resources">Toute la bibliothèque <ArrowUpRight size={14} /></Link></header>
          {resources.length ? <ul className={styles.resourceList}>{resources.map((resource) => <li key={resource.id}><span className={styles.resourceIcon}><FileText size={15} /></span><span className={styles.resourceCopy}><strong>{resource.title}</strong><small>{resource.category.replaceAll('_', ' ')} · {resource.kind}</small></span><a href={resource.url} target="_blank" rel="noopener noreferrer" aria-label={`Ouvrir ${resource.title}`}><ExternalLink size={15} /></a></li>)}</ul> : <p className={styles.emptyInline}>Aucune ressource disponible pour le moment.</p>}
        </section>

        <section className={styles.panel}>
          <header className={styles.panelHeader}><div className={styles.sectionTitle}><CheckCircle2 size={16} /><h2>Objectifs du mentorat</h2></div><Link href={`/mentora/dashboard/mentorships/${s.mentorshipId}?tab=goals`}>Voir le mentorat <ArrowUpRight size={14} /></Link></header>
          {s.mentorship.goals.length ? <div className={styles.goalGrid}>{s.mentorship.goals.slice(0, 3).map((goal) => <article className={styles.goal} key={goal.id}><strong>{goal.description}</strong><span>{goal.isAchieved ? 'Atteint' : 'À poursuivre'}{goal.skill ? ` · ${goal.skill.name}` : ''}</span></article>)}</div> : <p className={styles.emptyInline}>{t('goalsEmpty')}</p>}
        </section>
        <p className={styles.footnote}><CheckCircle2 size={15} /> Vous pourrez retrouver vos notes dans l’historique de cette session.</p>
      </div>

      <aside className={styles.sideColumn}>
        <section className={styles.sideCard}>
          <header className={styles.panelHeader}><div className={styles.sectionTitle}><CalendarDays size={16} /><h2>Prochaine session</h2></div></header>
          {next ? <>
            <div className={styles.mentorMini}><span className={styles.avatar}>{mentor.photoUrl ? <Image src={mentor.photoUrl} alt="" fill unoptimized sizes="42px" /> : initials(mentorName)}</span><div><strong>{mentorName}</strong><small>{mentor.headline || formatLabel}</small></div><span className={styles.upcomingPill}>{next.id === s.id ? 'Session' : 'À venir'}</span></div>
            <div className={styles.sideMeta}><CalendarDays size={14} /><span>{fmtDate(next.scheduledAt, viewerFormat)}</span></div><div className={styles.sideMeta}><Clock3 size={14} /><span>{fmtDateTime(next.scheduledAt, viewerFormat).split('·').pop()?.trim()} · {tShared('card.duration', { minutes: next.durationMinutes })}</span></div>
            <div className={styles.sideMeta}><Video size={14} /><span>{next.format === 'IN_PERSON' ? next.location || tShared('formatLabels.inPerson') : next.format === 'PHONE' ? tShared('formatLabels.phone') : 'Visio'}</span></div>
            {next.meetingUrl && <a className={styles.meetingLink} href={next.meetingUrl} target="_blank" rel="noopener noreferrer"><Video size={15} /><span><strong>Rejoindre la visio</strong><small>Ouvrir le lien de la session</small></span><ArrowUpRight size={14} /></a>}
            <div className={styles.sideActions}>{next.meetingUrl && <Link className={styles.primaryAction} href={liveHref}><Video size={14} /> Rejoindre</Link>}<Link className={styles.secondaryAction} href={`/mentora/dashboard/sessions/${next.id}`}>Détails</Link></div>
          </> : <p className={styles.emptyInline}>Aucune autre session planifiée.</p>}
        </section>

        <section className={styles.sideCard}>
          <header className={styles.panelHeader}><div className={styles.sectionTitle}><StarIcon /><h2>Votre avis</h2></div></header>
          {canReview ? <><p className={styles.sideCopy}>Votre retour aide les autres mentoré·es à trouver le bon mentor.</p><Link className={styles.primaryAction} href={`/mentora/dashboard/sessions/${s.id}/review`}><MessageCircle size={14} /> Partager mon avis</Link></> : myReview ? <p className={styles.sideCopy}>Votre note : <strong className={styles.reviewRating}>★ {myReview.rating}/5</strong></p> : <p className={styles.sideCopy}>{s.status === 'COMPLETED' ? 'Un avis sera possible après une session avec votre mentor.' : 'Vous pourrez partager votre avis une fois la session terminée.'}</p>}
        </section>

        <section className={styles.sideCard}>
          <header className={styles.panelHeader}><div className={styles.sectionTitle}><BookOpen size={16} /><h2>Continuer votre parcours</h2></div></header>
          <div className={styles.learningProgress}><div><strong>{progress.percent}%</strong><span>du parcours réalisé</span></div><div className={styles.progressTrack}><span style={{ width: `${progress.percent}%` }} /></div></div>
          {nextTraining && <div className={styles.nextTraining}><span className={styles.resourceIcon}><BookOpen size={15} /></span><div><strong>{nextTraining.title}</strong><small>{progress.done}/{progress.total} modules terminés · {nextTraining.durationMin} min</small></div></div>}
          <Link className={styles.secondaryAction} href="/mentora/dashboard/resources">Ouvrir mon parcours <ArrowUpRight size={14} /></Link>
        </section>
      </aside>
    </div>
  </main>;
}

function StarIcon() { return <span aria-hidden="true" className={styles.starIcon}>★</span>; }
