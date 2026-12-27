import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, CalendarDays, Clock3, MapPin, Plus, Video } from '@/components/icons';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { fmtParts } from '../_components/format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import MentoraPageHeader from '@/components/app-shell/MentoraPageHeader';
import ProfileWorkspaceHeader from '../_components/ProfileWorkspaceHeader';
import styles from './sessions.module.css';

function displayName(user: { name: string | null; firstName: string | null; lastName: string | null; email: string }) {
  return user.name ?? ([user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email);
}
function initials(name: string) { return name.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'M'; }

/** A focused upcoming-session agenda; completed and cancelled bookings live in My bookings. */
export default async function SessionsListingPage() {
  const authSession = await auth();
  if (!authSession?.user?.id) redirect('/login?next=/mentora/dashboard/sessions');
  const userId = authSession.user.id;
  const role = await getCurrentRoleProfile(userId);
  const isMentor = role.kind === 'mentor';
  const [t, viewerFormat, sessions] = await Promise.all([
    getTranslations('mentora.sessions'),
    getViewerFormat(userId),
    prisma.session.findMany({
      where: {
        status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
        scheduledAt: { gte: new Date() },
        mentorship: { OR: [{ mentorProfile: { userId } }, { menteeProfile: { userId } }] },
      },
      include: { mentorship: { include: { mentorProfile: { include: { user: true } }, menteeProfile: { include: { user: true } } } } },
      orderBy: { scheduledAt: 'asc' }, take: 80,
    }),
  ]);

  return <main className={styles.page}>
    <ProfileWorkspaceHeader active="sessions" />
    <MentoraPageHeader title={isMentor ? 'Mes sessions de mentorat' : 'Mes sessions'} description={isMentor ? 'Préparez vos prochains échanges et retrouvez les mentoré·es que vous accompagnez.' : 'Votre agenda de mentorat : retrouvez les prochaines sessions et rejoignez-les en un clic.'} />
    <div className={styles.agendaHeading}><div><span><CalendarDays size={16} /> {sessions.length} session{sessions.length > 1 ? 's' : ''} à venir</span></div><Link href={isMentor ? '/mentora/dashboard/mentorships' : '/mentora/dashboard/sessions/new'} className={styles.newButton}>{isMentor ? <CalendarDays size={16} /> : <Plus size={16} />} {isMentor ? 'Voir mes réservations' : 'Réserver une session'}</Link></div>
    {sessions.length === 0 ? <section className={styles.empty}>
      <span className={styles.emptyIcon}><CalendarDays size={24} /></span>
      <h2>{t('emptyTitle')}</h2>
      <p>{t('empty.upcoming')}</p>
      <Link href={isMentor ? '/mentora/dashboard/requests?tab=received' : '/mentora/discover'}>{isMentor ? 'Examiner les demandes' : 'Trouver un mentor'} <ArrowRight size={15} /></Link>
    </section> : <section className={styles.sessionList} aria-label="Sessions à venir">
      {sessions.map((item) => {
        const iAmMentor = item.mentorship.mentorProfile.userId === userId;
        const profile = iAmMentor ? item.mentorship.menteeProfile : item.mentorship.mentorProfile;
        const name = displayName(profile.user);
        const date = fmtParts(item.scheduledAt, viewerFormat);
        const title = item.agenda?.split('\n').map((line) => line.trim()).find(Boolean) ?? t('card.untitled');
        return <article className={styles.session} key={item.id}>
          <div className={styles.date}><strong>{date.day}</strong><span>{date.month}</span><small>{date.time}</small></div>
          <div className={styles.identity}>
            <span className={styles.avatar}>{profile.photoUrl ? <Image src={profile.photoUrl} alt="" fill unoptimized sizes="48px" /> : initials(name)}</span>
            <div className={styles.identityText}><div className={styles.titleLine}><h2>{title}</h2><span className={`${styles.status} ${item.status === 'IN_PROGRESS' ? styles.inProgress : ''}`}>{item.status === 'IN_PROGRESS' ? t('statusLabels.inProgress') : t('statusLabels.scheduled')}</span></div>
              <p>{iAmMentor ? 'Mentoré·e' : 'Mentor'} · {name}</p>
              <div className={styles.sessionMeta}>{item.format === 'IN_PERSON' ? <MapPin size={14} /> : <Video size={14} />}<span>{item.format === 'IN_PERSON' ? item.location || t('formatLabels.inPerson') : item.format === 'PHONE' ? t('formatLabels.phone') : t('formatLabels.remoteVideo')} · <Clock3 size={13} /> {t('card.duration', { minutes: item.durationMinutes })}</span></div>
            </div>
          </div>
          <div className={styles.sessionActions}>
            {item.meetingUrl ? <Link className={styles.join} href={`/mentora/dashboard/sessions/${item.id}/live`}><Video size={15} /> {t('card.joinCta')}</Link> : null}
            <Link className={styles.details} href={`/mentora/dashboard/sessions/${item.id}`}>{t('card.detailsCta')} <ArrowRight size={14} /></Link>
          </div>
        </article>;
      })}
    </section>}
    <p className={styles.notice}><CalendarDays size={16} /> {t('reservationPolicy')}</p>
  </main>;
}
