import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, Compass, Search, UsersRound } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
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
    <form className={styles.search} action="/mentora/discover" role="search">
      <Search size={17} aria-hidden="true" />
      <label className={styles.srOnly} htmlFor="mentor-search">Rechercher un mentor, une compétence ou un sujet</label>
      <input id="mentor-search" type="search" name="q" defaultValue={filters.q ?? ''} placeholder="Rechercher un mentor, une compétence ou un sujet" />
      <button type="submit">Rechercher</button>
    </form>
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
