import Link from 'next/link';
import { ArrowRight, Bookmark } from '@/components/icons';
import { getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { isMentorAvailable, computeMentorBadges } from '@/lib/mentora/badges';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import { getPublicMentorMetrics } from '@/lib/mentora/services/discovery';
import MentorDirectoryCard from '../../_components/MentorDirectoryCard';
import MentoraEmptyState from '@/components/app-shell/MentoraEmptyState';
import MentoraPageHeader from '@/components/app-shell/MentoraPageHeader';
import styles from './saved.module.css';

export default async function SavedMentorsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/saved');
  const userId = session.user.id;
  const [role, rows, t] = await Promise.all([
    getCurrentRoleProfile(userId),
    prisma.savedMentor.findMany({
      where: { userId, mentorProfile: { status: 'ACTIVE', userId: { not: userId } } },
      orderBy: { createdAt: 'desc' }, take: 60,
      include: {
        mentorProfile: {
          include: {
            user: { select: { name: true, firstName: true, lastName: true } },
            skills: { include: { skill: { select: { id: true, name: true, slug: true } } }, orderBy: { isFeatured: 'desc' }, take: 4 },
          },
        },
      },
    }),
    getTranslations('mentora.dashboard.home.design'),
  ]);
  const isMentor = role.kind === 'mentor';
  const mentorIds = rows.map((row) => row.mentorProfile.id);
  const [metrics, activeRows] = await Promise.all([
    getPublicMentorMetrics(mentorIds),
    mentorIds.length ? prisma.mentorship.groupBy({ by: ['mentorProfileId'], where: { mentorProfileId: { in: mentorIds }, status: 'ACTIVE' }, _count: { _all: true } }) : Promise.resolve([]),
  ]);
  const activeByMentor = new Map(activeRows.map((row) => [row.mentorProfileId, row._count._all]));
  const mentors = rows.map(({ mentorProfile: mentor }) => {
    const active = activeByMentor.get(mentor.id) ?? 0;
    return {
      mentorProfileId: mentor.id,
      userId: mentor.userId,
      name: mentor.user.name ?? ([mentor.user.firstName, mentor.user.lastName].filter(Boolean).join(' ') || null),
      headline: mentor.headline,
      photoUrl: mentor.photoUrl,
      yearsExperience: mentor.yearsExperience,
      languages: mentor.languages,
      timezone: mentor.timezone,
      averageRating: metrics.averageByProfile.get(mentor.id) ?? null,
      reviewCount: metrics.reviewCountByProfile.get(mentor.id) ?? 0,
      topSkills: mentor.skills.map((item) => item.skill),
      responseTime: mentor.responseTime,
      completedSessions: metrics.completedByProfile.get(mentor.id) ?? 0,
      activeMentorships: active,
      isAvailable: isMentorAvailable({ isAcceptingMentees: mentor.isAcceptingMentees, activeMentorships: active, maxConcurrentMentees: mentor.maxConcurrentMentees }),
      badges: computeMentorBadges({ responseTime: mentor.responseTime, completedSessions: metrics.completedByProfile.get(mentor.id) ?? 0, activeMentorships: active }),
    };
  });
  return <div className={styles.page}>
    <MentoraPageHeader title={t(isMentor ? 'savedMentorTitle' : 'savedTitle')} description={t(isMentor ? 'savedMentorSubtitle' : 'savedSubtitle')} actions={<Link href="/mentora/discover" className={styles.primary}>{t('exploreMentors')} <ArrowRight size={15} /></Link>} />
    {mentors.length ? <div className={styles.mentorGrid}>{mentors.map((mentor) => <MentorDirectoryCard key={mentor.mentorProfileId} mentor={mentor} initialSaved />)}</div> : <MentoraEmptyState icon={<Bookmark size={22} />} title={t(isMentor ? 'savedMentorEmptyTitle' : 'savedEmptyTitle')} description={t(isMentor ? 'savedMentorEmptyBody' : 'savedEmptyBody')} actions={[{ href: '/mentora/discover', label: t('exploreMentors') }]} />}
  </div>;
}
