import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Star } from 'lucide-react';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import { fmtDate } from '../_components/format';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import MentoraEmptyState from '@/components/app-shell/MentoraEmptyState';
import MentoraPageHeader from '@/components/app-shell/MentoraPageHeader';
import styles from '../_components/dashboard-home.module.css';

export default async function MentoraReviewsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/reviews');
  const profile = await getCurrentRoleProfile(session.user.id);
  const isMentor = profile.kind === 'mentor';
  const [t, viewerFormat, reviews] = await Promise.all([
    getTranslations('mentora.dashboard.home.design'),
    getViewerFormat(session.user.id),
    prisma.review.findMany({
      where: isMentor ? { mentorship: { mentorProfileId: profile.kind === 'mentor' ? profile.mentorProfile.id : '' }, isPublic: true } : { authorUserId: session.user.id },
      orderBy: { createdAt: 'desc' }, take: 100,
      include: { author: { select: { name: true, firstName: true, lastName: true } }, mentorship: { include: { mentorProfile: { select: { user: { select: { name: true, firstName: true, lastName: true } } } }, menteeProfile: { select: { user: { select: { name: true, firstName: true, lastName: true } } } } } } },
    }),
  ]);
  const otherName = (review: (typeof reviews)[number]) => isMentor
    ? review.mentorship.menteeProfile.user.name ?? [review.mentorship.menteeProfile.user.firstName, review.mentorship.menteeProfile.user.lastName].filter(Boolean).join(' ')
    : review.mentorship.mentorProfile.user.name ?? [review.mentorship.mentorProfile.user.firstName, review.mentorship.mentorProfile.user.lastName].filter(Boolean).join(' ');
  return <div className={styles.page}>
    <MentoraPageHeader title={t('reviewsTitle')} description={t(isMentor ? 'reviewsReceivedSubtitle' : 'reviewsGivenSubtitle')} />
    {reviews.length ? <div className={styles.reviewList}>{reviews.map((review) => <article className={styles.reviewCard} key={review.id}><div className={styles.reviewTop}><span><strong>{otherName(review) || '—'}</strong><small>{fmtDate(review.createdAt, viewerFormat)}</small></span><span className={styles.reviewRating}><Star size={15} fill="currentColor" /> {review.rating}.0</span></div>{review.comment ? <p>{review.comment}</p> : <p className={styles.reviewNoComment}>{t('reviewNoComment')}</p>}</article>)}</div> : <MentoraEmptyState icon={<Star size={22} />} title={t('reviewsEmptyTitle')} description={t(isMentor ? 'reviewsReceivedEmpty' : 'reviewsGivenEmpty')} />}
  </div>;
}
