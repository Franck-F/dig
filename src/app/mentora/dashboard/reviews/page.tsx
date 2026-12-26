import Link from 'next/link';
import { ArrowRight, MessageSquareText, Star } from '@/components/icons';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import { fmtDate } from '../_components/format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import MentoraEmptyState from '@/components/app-shell/MentoraEmptyState';
import MentoraPageHeader from '@/components/app-shell/MentoraPageHeader';
import styles from './reviews.module.css';

export const dynamic = 'force-dynamic';

export default async function MentoraReviewsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/reviews');
  const userId = session.user.id;
  const profile = await getCurrentRoleProfile(userId);
  const isMentor = profile.kind === 'mentor';
  const [t, viewerFormat, reviews] = await Promise.all([
    getTranslations('mentora.dashboard.home.design'),
    getViewerFormat(userId),
    prisma.review.findMany({
      where: isMentor
        ? { mentorship: { mentorProfileId: profile.kind === 'mentor' ? profile.mentorProfile.id : '' }, isPublic: true }
        : { authorUserId: userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        author: { select: { name: true, firstName: true, lastName: true } },
        mentorship: {
          include: {
            mentorProfile: { select: { user: { select: { name: true, firstName: true, lastName: true } } } },
            menteeProfile: { select: { user: { select: { name: true, firstName: true, lastName: true } } } },
          },
        },
      },
    }),
  ]);

  const average = reviews.length
    ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
    : 0;
  const distribution = [5, 4, 3, 2, 1].map((rating) => ({
    rating,
    count: reviews.filter((review) => review.rating === rating).length,
  }));
  const otherName = (review: (typeof reviews)[number]) => isMentor
    ? review.mentorship.menteeProfile.user.name ?? [review.mentorship.menteeProfile.user.firstName, review.mentorship.menteeProfile.user.lastName].filter(Boolean).join(' ')
    : review.mentorship.mentorProfile.user.name ?? [review.mentorship.mentorProfile.user.firstName, review.mentorship.mentorProfile.user.lastName].filter(Boolean).join(' ');

  return (
    <div className={styles.page}>
      <MentoraPageHeader title={t(isMentor ? 'reviewsReceivedTitle' : 'reviewsGivenTitle')} description={t(isMentor ? 'reviewsReceivedSubtitle' : 'reviewsGivenSubtitle')} actions={isMentor && reviews.length > 0 ? <Link className={styles.moreLink} href="/mentora/dashboard/sessions">{t('reviewsManageSessions')} <ArrowRight size={15} /></Link> : undefined} />
      {reviews.length ? (
        <>
          <section className={styles.summary} aria-label={t('reviewsSummary')}>
            <div className={styles.average}>
              <span className={styles.averageNumber}>{average.toFixed(1)}</span>
              <span className={styles.stars} aria-label={`${average.toFixed(1)} / 5`}>
                {Array.from({ length: 5 }, (_, index) => <Star key={index} size={16} fill={index < Math.round(average) ? 'currentColor' : 'none'} />)}
              </span>
              <span className={styles.muted}>{t('reviewsCount', { count: reviews.length })}</span>
            </div>
            <div className={styles.distribution}>
              {distribution.map(({ rating, count }) => (
                <div className={styles.ratingRow} key={rating}>
                  <span>{rating} <Star size={12} fill="currentColor" /></span>
                  <span className={styles.track}><span style={{ width: `${reviews.length ? (count / reviews.length) * 100 : 0}%` }} /></span>
                  <span className={styles.count}>{count}</span>
                </div>
              ))}
            </div>
          </section>
          <section className={styles.reviewList} aria-label={t('reviewsList')}>
            {reviews.map((review) => (
              <article className={styles.reviewCard} key={review.id}>
                <div className={styles.reviewTop}>
                  <div className={styles.person}>
                    <span className={styles.avatar} aria-hidden="true">{(otherName(review) || 'M').trim().slice(0, 1).toLocaleUpperCase()}</span>
                    <span><strong>{otherName(review) || '—'}</strong><small>{fmtDate(review.createdAt, viewerFormat)}</small></span>
                  </div>
                  <span className={styles.rating}><Star size={15} fill="currentColor" /> {review.rating}/5</span>
                </div>
                {review.comment ? <p>{review.comment}</p> : <p className={styles.noComment}>{t('reviewNoComment')}</p>}
              </article>
            ))}
          </section>
        </>
      ) : (
        <MentoraEmptyState
          icon={<MessageSquareText size={22} />}
          title={t('reviewsEmptyTitle')}
          description={t(isMentor ? 'reviewsReceivedEmpty' : 'reviewsGivenEmpty')}
          actions={isMentor
            ? [{ href: '/mentora/dashboard/sessions', label: t('reviewsManageSessions') }]
            : [{ href: '/mentora/dashboard/mentorships?tab=completed', label: t('reviewsGoToBookings') }]}
        />
      )}
      {reviews.length > 0 && !isMentor && (
        <Link className={styles.moreLink} href="/mentora/dashboard/mentorships?tab=completed">
          {t('reviewsGoToBookings')} <ArrowRight size={15} />
        </Link>
      )}
    </div>
  );
}
