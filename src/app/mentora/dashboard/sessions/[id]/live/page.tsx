import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, CalendarDays, Clock3, MessageCircle, NotebookPen, Video } from '@/components/icons';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import { fmtDateTime } from '../../../_components/format';
import LiveSessionNotes from './LiveSessionNotes';
import styles from './live.module.css';

function nameOf(user: { name: string | null; firstName: string | null; lastName: string | null; email: string }) {
  return user.name ?? ([user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email);
}
function safeJitsiEmbed(value: string | null) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === 'https:' && url.hostname === 'meet.jit.si' ? url.toString() : null; }
  catch { return null; }
}

export default async function LiveSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, userSession] = await Promise.all([params, auth()]);
  if (!userSession?.user?.id) redirect(`/login?next=/mentora/dashboard/sessions/${id}/live`);
  const userId = userSession.user.id;
  const [session, viewerFormat] = await Promise.all([
    prisma.session.findUnique({
      where: { id },
      include: {
        mentorship: {
          include: {
            mentorProfile: { include: { user: true } },
            menteeProfile: { include: { user: true } },
          },
        },
      },
    }),
    getViewerFormat(userId),
  ]);
  if (!session) notFound();
  const isMentor = session.mentorship.mentorProfile.userId === userId;
  const isMentee = session.mentorship.menteeProfile.userId === userId;
  if (!isMentor && !isMentee) notFound();
  if (session.status === 'CANCELLED' || session.status === 'NO_SHOW') redirect(`/mentora/dashboard/sessions/${id}`);
  const mentor = session.mentorship.mentorProfile;
  const other = isMentor ? session.mentorship.menteeProfile : mentor;
  const otherName = nameOf(other.user);
  const embedUrl = safeJitsiEmbed(session.meetingUrl);
  const now = Date.now();
  const isLive = session.status === 'IN_PROGRESS' || (session.scheduledAt.getTime() <= now && session.endsAt.getTime() > now);

  return <main className={styles.page}>
    <Link href={`/mentora/dashboard/sessions/${id}`} className={styles.back}><ArrowLeft size={14} /> Retour aux détails de la session</Link>
    <header className={styles.header}><div><span className={isLive ? styles.liveBadge : styles.scheduledBadge}><i />{isLive ? 'Session en direct' : 'Session de mentorat'}</span><h1>{session.agenda?.split('\n').map((line) => line.trim()).find(Boolean) || `Session avec ${otherName}`}</h1><p>{otherName} · {session.durationMinutes} min</p></div><div className={styles.headerMeta}><span><CalendarDays size={15} />{fmtDateTime(session.scheduledAt, viewerFormat)}</span><Link href={`/mentora/dashboard/messages?c=${session.mentorshipId}`}><MessageCircle size={15} /> Ouvrir les messages</Link></div></header>
    <div className={styles.layout}>
      <section className={styles.callCard}>
        {embedUrl ? <iframe className={styles.callFrame} src={embedUrl} title={`Visioconférence avec ${otherName}`} allow="camera; microphone; fullscreen; display-capture; autoplay; clipboard-write" referrerPolicy="strict-origin-when-cross-origin" /> : <div className={styles.callFallback}><span><Video size={28} /></span><h2>Ouvrez votre visioconférence</h2><p>Le lien de la session s’ouvrira dans un nouvel onglet.</p>{session.meetingUrl ? <a href={session.meetingUrl} target="_blank" rel="noopener noreferrer">Rejoindre la visio <Video size={15} /></a> : <p>Aucun lien de visioconférence n’a été ajouté à cette session.</p>}</div>}
        <div className={styles.callControls}><span><Video size={15} />{embedUrl ? 'Visioconférence' : 'Lien externe'}</span>{session.meetingUrl && <a href={session.meetingUrl} target="_blank" rel="noopener noreferrer">Ouvrir dans un nouvel onglet <ArrowLeft size={13} /></a>}</div>
      </section>
      <aside className={styles.side}>
        <section className={styles.sideCard}><h2><NotebookPen size={16} /> Notes</h2><p>Vos notes sont enregistrées dans le détail de la session.</p><LiveSessionNotes sessionId={id} initialNotes={session.sharedNotes ?? ''} isMentor={isMentor} initialPrivateNotes={session.mentorNotesPrivate ?? ''} /></section>
        <section className={styles.sideCard}><h2><MessageCircle size={16} /> Échanger après la session</h2><p>Retrouvez les messages de votre mentorat dans votre espace.</p><Link className={styles.messageLink} href={`/mentora/dashboard/messages?c=${session.mentorshipId}`}>Ouvrir la conversation <MessageCircle size={14} /></Link></section>
        <section className={styles.partner}><span className={styles.avatar}>{other.photoUrl ? <Image src={other.photoUrl} alt="" fill unoptimized sizes="42px" /> : otherName.slice(0, 1).toUpperCase()}</span><div><strong>{otherName}</strong><small>{mentor.headline || 'Mentorat Digizelle'}</small></div><span className={styles.duration}><Clock3 size={13} />{session.durationMinutes} min</span></section>
      </aside>
    </div>
  </main>;
}
