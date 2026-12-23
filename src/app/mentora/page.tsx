import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import AppShell, { type AppShellNavItem } from '@/components/app-shell/AppShell';
import { auth } from '@/auth';
import { discoverMentors, type MentorCardData } from '@/lib/actions/mentora/discovery';
import { breadcrumbJsonLd, jsonLdScriptProps, serviceJsonLd } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/page-metadata';
import MentorDirectoryCard from './_components/MentorDirectoryCard';
import styles from './MentoraLanding.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('mentora');
  return pageMetadata({ path: '/mentora', title: t('metaTitle'), description: t('metaDescription') });
}

export default async function MentoraPage() {
  const session = await auth();
  if (session?.user) redirect('/mentora/dashboard');

  const t = await getTranslations('mentora.landing.finalDesign');
  let mentors: MentorCardData[] = [];
  try {
    const result = await discoverMentors({ page: 1, pageSize: 4 });
    if (result.status === 'success' && result.data) mentors = result.data.items;
  } catch {
    mentors = [];
  }

  const loginHref = '/login?next=/mentora/dashboard';
  const nav: AppShellNavItem[] = [
    { href: '/mentora', label: t('nav.dashboard'), icon: 'home' },
    { href: '/mentora/discover', label: t('nav.explore'), icon: 'compass', matchPrefix: true },
    { href: '/mentora/dashboard/messages', label: t('nav.messages'), icon: 'messages', matchPrefix: true },
    { href: '/mentora/dashboard/sessions', label: t('nav.sessions'), icon: 'calendar', matchPrefix: true },
    { href: '/mentora/dashboard/mentorships', label: t('nav.bookings'), icon: 'book', matchPrefix: true },
    { href: '/mentora/dashboard/saved', label: t('nav.saved'), icon: 'saved', matchPrefix: true },
    { href: '/mentora/dashboard/reviews', label: t('nav.reviews'), icon: 'star', matchPrefix: true },
    { href: loginHref, label: t('nav.settings'), icon: 'settings' },
  ];

  return (
    <>
      <script {...jsonLdScriptProps(serviceJsonLd({ name: 'Mentora', description: t('subtitle'), url: '/mentora', serviceType: 'Verified mentoring platform' }))} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Accueil', url: '/' }, { name: 'Mentora', url: '/mentora' }]))} />
      <AppShell
        title="Mentora"
        nav={nav}
        profile={{ name: '', sub: '', initial: '', color: '#3b35ac' }}
        hideProfile
        searchPlaceholder={t('search')}
        topbarExtra={<div className={styles.topActions}><Link href={loginHref} className={styles.login}>{t('login')}</Link><Link href="/mentora/onboarding" className={styles.signup}>{t('signup')}</Link></div>}
      >
        <main className={styles.page}>
          <section className={styles.hero} aria-labelledby="mentora-title">
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>{t('eyebrow')}</p>
              <h1 id="mentora-title">{t('title')}</h1>
              <p>{t('subtitle')}</p>
            </div>
            <aside className={styles.learningCard}>
              <div><p className={styles.cardEyebrow}>{t('learningEyebrow')}</p><h2>{t('learningTitle')}</h2><p>{t('learningBody')}</p><Link href="/mentora/onboarding">{t('findMentor')}</Link></div>
              <div className={styles.learningArt} aria-hidden="true"><span /><span /><span /><i /></div>
            </aside>
          </section>

          <section className={styles.featured} aria-labelledby="featured-title">
            <div className={styles.sectionHeading}>
              <div><p className={styles.eyebrow}>{t('featuredEyebrow')}</p><h2 id="featured-title">{t('featuredTitle')}</h2><p>{t('featuredBody')}</p></div>
              <Link href="/mentora/discover" className={styles.viewAll}>{t('viewAll')} <span aria-hidden>→</span></Link>
            </div>
            {mentors.length ? <div className={styles.grid}>{mentors.map((mentor) => <MentorDirectoryCard key={mentor.mentorProfileId} mentor={mentor} showSave={false} />)}</div> : <div className={styles.empty}>{t('empty')}</div>}
          </section>
        </main>
      </AppShell>
    </>
  );
}
