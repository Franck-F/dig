import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Compass, UsersRound } from '@/components/icons';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import { breadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo/jsonld';
import { discoverMentors, type MentorCardData } from '@/lib/actions/mentora/discovery';
import { buildDiscoverHref, parseDiscoverParams } from '@/lib/mentora/discover-params';
import MentorDirectoryCard from '../_components/MentorDirectoryCard';
import DiscoverFilters from './DiscoverFilters';
import styles from './DiscoverPage.module.css';

export const dynamic = 'force-dynamic';
const PAGE_SIZE = 12;
type SearchParams = Record<string, string | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('mentora.discover');
  return { title: t('metaTitle'), description: t('metaDescription') };
}

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/discover');
  const roleProfile = await getCurrentRoleProfile(session.user.id);
  if (roleProfile.kind === 'mentor') {
    const mentor = roleProfile.mentorProfile;
    const [pendingRequests, activeMentees, upcomingSessions, availabilityRules, tMentor] = await Promise.all([
      prisma.mentorshipRequest.count({ where: { toMentorId: mentor.id, status: 'PENDING' } }).catch(() => 0),
      prisma.mentorship.count({ where: { mentorProfileId: mentor.id, status: 'ACTIVE' } }).catch(() => 0),
      prisma.session.count({ where: { mentorProfileId: mentor.id, status: 'SCHEDULED', scheduledAt: { gte: new Date() } } }).catch(() => 0),
      prisma.availabilityRule.count({ where: { mentorProfileId: mentor.id } }).catch(() => 0),
      getTranslations('mentora.discover.mentorHome'),
    ]);
    const firstName = roleProfile.user.firstName || roleProfile.user.name?.split(/\s+/)[0] || roleProfile.user.email.split('@')[0];
    const accepting = mentor.isAcceptingMentees;

    return <main className={`${styles.page} ${styles.mentorHome}`}>
      <header className={styles.mentorWelcome}>
        <div><p className={styles.kicker}><Compass size={14} /> {tMentor('eyebrow')}</p><h1>{tMentor('greeting', { name: firstName })}</h1><p>{tMentor('intro')}</p></div>
        <span className={`${styles.availabilityBadge} ${accepting ? styles.accepting : styles.paused}`}><i />{accepting ? tMentor('accepting') : tMentor('notAccepting')}</span>
      </header>
      <section className={styles.mentorStats} aria-label={tMentor('overview')}>
        <Link href="/mentora/dashboard/requests" className={styles.mentorStat}><span className={styles.mentorStatIcon}><UsersRound size={19} /></span><span><strong>{pendingRequests}</strong><small>{tMentor('requests')}</small></span><ArrowRight size={16} /></Link>
        <Link href="/mentora/dashboard/mentorships" className={styles.mentorStat}><span className={styles.mentorStatIcon}><UsersRound size={19} /></span><span><strong>{activeMentees}</strong><small>{tMentor('mentees')}</small></span><ArrowRight size={16} /></Link>
        <Link href="/mentora/dashboard/sessions" className={styles.mentorStat}><span className={styles.mentorStatIcon}><Compass size={19} /></span><span><strong>{upcomingSessions}</strong><small>{tMentor('sessions')}</small></span><ArrowRight size={16} /></Link>
      </section>
      <section className={styles.mentorActions} aria-labelledby="mentor-actions-title">
        <div className={styles.mentorSectionHeading}><div><p className={styles.kicker}>{tMentor('workspace')}</p><h2 id="mentor-actions-title">{tMentor('manageTitle')}</h2></div></div>
        <div className={styles.mentorActionGrid}>
          <Link href={`/mentora/${mentor.userId}`} className={styles.mentorAction}><span className={styles.mentorStatIcon}><UsersRound size={20} /></span><span><strong>{tMentor('publicProfile')}</strong><small>{tMentor('publicProfileBody')}</small></span><ArrowRight size={17} /></Link>
          <Link href="/mentora/dashboard/requests" className={styles.mentorAction}><span className={styles.mentorStatIcon}><ArrowRight size={20} /></span><span><strong>{tMentor('reviewRequests')}</strong><small>{pendingRequests ? tMentor('pendingRequestsBody', { count: pendingRequests }) : tMentor('noRequestsBody')}</small></span><ArrowRight size={17} /></Link>
          <Link href="/mentora/dashboard/profile/edit#disponibilites" className={styles.mentorAction}><span className={styles.mentorStatIcon}><Compass size={20} /></span><span><strong>{tMentor('availability')}</strong><small>{availabilityRules ? tMentor('availabilityReady', { count: availabilityRules }) : tMentor('availabilityMissing')}</small></span><ArrowRight size={17} /></Link>
          <Link href="/mentora/dashboard/sessions" className={styles.mentorAction}><span className={styles.mentorStatIcon}><UsersRound size={20} /></span><span><strong>{tMentor('sessionsTitle')}</strong><small>{upcomingSessions ? tMentor('upcomingSessionsBody', { count: upcomingSessions }) : tMentor('noSessionsBody')}</small></span><ArrowRight size={17} /></Link>
        </div>
      </section>
      <section className={styles.mentorTip}><div><p className={styles.kicker}>{tMentor('nextStep')}</p><h2>{accepting ? tMentor('acceptingTitle') : tMentor('pausedTitle')}</h2><p>{accepting ? tMentor('acceptingBody') : tMentor('pausedBody')}</p></div><Link href="/mentora/dashboard/profile/edit">{tMentor('editProfile')} <ArrowRight size={15} /></Link></section>
    </main>;
  }
  const [t, sp] = await Promise.all([getTranslations('mentora.discover'), searchParams]);
  const filters = parseDiscoverParams(sp);
  let mentors: MentorCardData[] = [];
  let totalCount = 0;
  try {
    const result = await discoverMentors({ ...filters, pageSize: PAGE_SIZE });
    if (result.status === 'success' && result.data) { mentors = result.data.items; totalCount = result.data.total; }
  } catch { mentors = []; }
  const savedRows = await prisma.savedMentor.findMany({ where: { userId: session.user.id }, select: { mentorProfileId: true } }).catch(() => []);
  const savedIds = new Set(savedRows.map((row) => row.mentorProfileId));
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const skillChips = [...new Map(mentors.flatMap((mentor) => mentor.topSkills).map((skill) => [skill.id, skill])).values()].slice(0, 8);
  const pageHref = (page: number) => buildDiscoverHref(filters, { page });

  return <div className={styles.page}>
    <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Accueil', url: '/' }, { name: 'Mentora', url: '/mentora' }, { name: t('breadcrumb'), url: '/mentora/discover' }]))} />
    <header className={styles.header}>
      <div><p className={styles.kicker}><Compass size={14} /> {t('breadcrumb')}</p><h1>{t('title')} {t('titleHighlight')}</h1><p className={styles.subtitle}>{t('subtitle')}</p></div>
      <div className={styles.count}><UsersRound size={17} /><strong>{totalCount}</strong><span>{t('resultsCount', { count: totalCount })}</span></div>
    </header>
    {skillChips.length > 0 && <div className={styles.skillChips} aria-label={t('filters.category')}>
      {skillChips.map((skill) => <Link key={skill.id} href={`/mentora/discover?q=${encodeURIComponent(skill.name)}`}>{skill.name}</Link>)}
    </div>}
    <DiscoverFilters />
    {mentors.length ? <section className={styles.results} aria-label={t('breadcrumb')}>
      <div className={styles.grid}>{mentors.map((mentor) => <MentorDirectoryCard key={mentor.mentorProfileId} mentor={mentor} initialSaved={savedIds.has(mentor.mentorProfileId)} />)}</div>
      {pageCount > 1 && <nav className={styles.pagination} aria-label={t('pagination.page', { page: filters.page, total: pageCount })}>
        {filters.page > 1 ? <Link href={pageHref(filters.page - 1)}>{t('pagination.prev')}</Link> : <span aria-disabled>{t('pagination.prev')}</span>}
        <span>{t('pagination.page', { page: filters.page, total: pageCount })}</span>
        {filters.page < pageCount ? <Link href={pageHref(filters.page + 1)}>{t('pagination.next')}</Link> : <span aria-disabled>{t('pagination.next')}</span>}
      </nav>}
    </section> : <section className={styles.empty}><span><Compass size={22} /></span><h2>{t('empty.title')}</h2><p>{t('empty.body')}</p><Link href="/mentora/discover">{t('empty.reset')} <ArrowRight size={15} /></Link></section>}
  </div>;
}
