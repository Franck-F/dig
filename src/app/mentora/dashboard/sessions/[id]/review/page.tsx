import Link from 'next/link';
import Image from 'next/image';
import { redirect, notFound } from 'next/navigation';
import { CalendarDays, CheckCircle2, Clock3, MessageCircle } from '@/components/icons';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import { fmtDate, fmtDateTime } from '../../../_components/format';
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
  const existing = await prisma.review.findFirst({ where: { sessionId: id, authorUserId: userSession.user.id }, select: { id: true, rating: true, comment: true, isPublic: true, createdAt: true } });

  const mentor = session.mentorship.mentorProfile;
  const mentorUser = mentor.user;
  const mentorName = mentorUser.name ?? ([mentorUser.firstName, mentorUser.lastName].filter(Boolean).join(' ').trim() || mentorUser.email);
  return <main className={styles.page}>
    <Link className={styles.back} href={`/mentora/dashboard/sessions/${id}`}><span aria-hidden="true">←</span> {t('backToSession')}</Link>
    <header className={styles.heading}><div><p>{t('eyebrow')}</p><h1>{t('pageTitle', { name: mentorName })}</h1><span>{t('pageSubtitle')}</span></div></header>
    <div className={styles.layout}>
      <section className={styles.formCard}>
        <div className={styles.formHeader}><span className={styles.icon}><MessageCircle size={17} /></span><div><h2>{existing ? 'Votre avis' : t('rateTitle')}</h2><p>{existing ? `Publié le ${fmtDate(existing.createdAt, viewerFormat)}` : t('rateSubtitle')}</p></div></div>
        {existing ? <div className={styles.readReview}>
          <div className={styles.readRating} aria-label={`${existing.rating} / 5`}>{Array.from({ length: 5 }, (_, index) => <span key={index} aria-hidden="true" className={index < existing.rating ? styles.starActive : styles.star}>★</span>)}<strong>{existing.rating}/5</strong></div>
          {existing.comment ? <p className={styles.readComment}>{existing.comment}</p> : <p className={styles.readComment}>{t('noComment')}</p>}
          <p className={styles.readVisibility}><CheckCircle2 size={15} />{existing.isPublic ? t('isPublicLabel') : t('privateReview')}</p>
        </div> : <ReviewForm sessionId={id} labels={{
          rateLabel: t('rateLabel'), starsAria: t('starsAria', { count: 5 }), commentLabel: t('commentLabel'),
          commentPlaceholder: t('commentPlaceholder'), isPublicLabel: t('isPublicLabel'), skip: t('skip'), submit: t('submit'),
          submitting: t('submitting'), appreciated: t('appreciated'), categories: [t('categories.expertise'), t('categories.communication'), t('categories.structure'), t('categories.guidance'), t('categories.other')],
          ratingLabels: [t('ratingLabels.poor'), t('ratingLabels.fair'), t('ratingLabels.good'), t('ratingLabels.veryGood'), t('ratingLabels.excellent')],
        }} />}
      </section>
      <aside className={styles.summary}>
        <p className={styles.summaryEyebrow}>{t('sessionSummary')}</p>
        <div className={styles.mentor}><span className={styles.avatar}>{mentor.photoUrl ? <Image src={mentor.photoUrl} alt="" fill sizes="46px" unoptimized /> : mentorName.slice(0, 1).toUpperCase()}</span><div><strong>{mentorName}</strong><span>{mentor.headline}</span></div></div>
        <div className={styles.meta}><CalendarDays size={15} /><span>{fmtDateTime(session.scheduledAt, viewerFormat)}</span></div>
        <div className={styles.meta}><Clock3 size={15} /><span>{t('duration', { minutes: session.durationMinutes })}</span></div>
        <div className={styles.completed}><CheckCircle2 size={16} /><div><strong>{t('completedTitle')}</strong><small>{t('completedBody')}</small></div></div>
      </aside>
    </div>
    <p className={styles.privacy}><span>i</span>{t('privacyHint')}</p>
  </main>;
}
