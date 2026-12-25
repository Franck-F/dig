import Link from 'next/link';
import Image from 'next/image';
import { redirect, notFound } from 'next/navigation';
import { CalendarDays, Clock3, MessageCircle, Star } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import { fmtDateTime } from '../../../_components/format';
import ReviewForm from './ReviewForm';
import styles from './review.module.css';

export default async function SessionReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, userSession, t] = await Promise.all([params, auth(), getTranslations('mentora.reviews')]);
  if (!userSession?.user?.id) redirect(`/login?next=/mentora/dashboard/sessions/${id}/review`);
  const viewerFormat = await getViewerFormat(userSession.user.id);

  const session = await prisma.session.findUnique({
    where: { id },
    include: { mentorship: { include: { mentorProfile: { include: { user: true } }, menteeProfile: { select: { userId: true } } } } },
  });
  if (!session || session.mentorship.menteeProfile.userId !== userSession.user.id) notFound();
  if (session.status !== 'COMPLETED') redirect(`/mentora/dashboard/sessions/${id}`);
  const existing = await prisma.review.findFirst({ where: { sessionId: id, authorUserId: userSession.user.id }, select: { id: true } });
  if (existing) redirect(`/mentora/dashboard/sessions/${id}`);

  const mentorUser = session.mentorship.mentorProfile.user;
  const mentorName = mentorUser.name ?? ([mentorUser.firstName, mentorUser.lastName].filter(Boolean).join(' ').trim() || mentorUser.email);
  return <main className={styles.page}>
    <Link className={styles.back} href={`/mentora/dashboard/sessions/${id}`}>← {t('backToSession')}</Link>
    <header className={styles.heading}><div><p>{t('eyebrow')}</p><h1>{t('pageTitle', { name: mentorName })}</h1><span>{t('pageSubtitle')}</span></div><div className={styles.headingIcon}><Star size={24} /></div></header>
    <div className={styles.layout}>
      <section className={styles.formCard}>
        <div className={styles.formHeader}><span className={styles.icon}><MessageCircle size={19} /></span><div><h2>{t('rateTitle')}</h2><p>{t('rateSubtitle')}</p></div></div>
        <ReviewForm sessionId={id} labels={{ rateLabel: t('rateLabel'), starsAria: t('starsAria', { count: 5 }), commentLabel: t('commentLabel'), commentPlaceholder: t('commentPlaceholder'), isPublicLabel: t('isPublicLabel'), skip: t('skip'), submit: t('submit'), submitting: t('submitting') }} />
      </section>
      <aside className={styles.summary}>
        <p className={styles.summaryEyebrow}>{t('sessionSummary')}</p>
        <div className={styles.mentor}><span className={styles.avatar}>{session.mentorship.mentorProfile.photoUrl ? <Image src={session.mentorship.mentorProfile.photoUrl} alt="" fill sizes="52px" unoptimized /> : mentorName.slice(0, 1).toUpperCase()}</span><div><strong>{mentorName}</strong><span>{session.mentorship.mentorProfile.headline}</span></div></div>
        <div className={styles.meta}><CalendarDays size={16} /><span>{fmtDateTime(session.scheduledAt, viewerFormat)}</span></div>
        <div className={styles.meta}><Clock3 size={16} /><span>{t('duration', { minutes: session.durationMinutes })}</span></div>
        <div className={styles.completed}><span>✓</span><div><strong>{t('completedTitle')}</strong><small>{t('completedBody')}</small></div></div>
      </aside>
    </div>
    <p className={styles.privacy}><span>i</span>{t('privacyHint')}</p>
  </main>;
}
