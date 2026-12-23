import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, BriefcaseBusiness, Code2, HeartHandshake, Palette, Sparkles, Star, UsersRound } from 'lucide-react';
import { SkillCategory } from '@prisma/client';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { discoverMentors, type MentorCardData } from '@/lib/actions/mentora/discovery';
import { breadcrumbJsonLd, jsonLdScriptProps, serviceJsonLd } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/page-metadata';
import Frame from '@/components/Frame';
import LandingFaq from './_components/LandingFaq';
import LandingCarousel from './_components/LandingCarousel';
import styles from './MentoraLanding.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('mentora');
  return pageMetadata({ path: '/mentora', title: t('metaTitle'), description: t('metaDescription') });
}

const categoryIcons = {
  TECHNICAL: Code2,
  SOFT: HeartHandshake,
  CAREER: BriefcaseBusiness,
  BUSINESS: UsersRound,
  CREATIVE: Palette,
} as const;

export default async function MentoraPage() {
  const session = await auth();
  if (session?.user) redirect('/mentora/dashboard');

  const t = await getTranslations('mentora.landing.publicPage');
  let mentors: MentorCardData[] = [];
  try {
    const result = await discoverMentors({ page: 1, pageSize: 8 });
    if (result.status === 'success' && result.data) mentors = result.data.items;
  } catch {
    mentors = [];
  }

  const [reviews, activeMentorCount, categories] = await Promise.all([
    prisma.review.findMany({
      where: { isPublic: true, rating: { gte: 4 }, comment: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: {
        id: true,
        rating: true,
        comment: true,
        author: { select: { name: true, firstName: true, lastName: true, image: true, menteeProfile: { select: { photoUrl: true } } } },
      },
    }).catch(() => []),
    prisma.mentorProfile.count({ where: { status: 'ACTIVE', deletedAt: null } }).catch(() => 0),
    Promise.all(Object.values(SkillCategory).map(async (category) => {
      const [count, imageProfile] = await Promise.all([
        prisma.mentorProfile.count({ where: { status: 'ACTIVE', deletedAt: null, skills: { some: { skill: { category } } } } }).catch(() => 0),
        prisma.mentorProfile.findFirst({
          where: { status: 'ACTIVE', deletedAt: null, photoUrl: { not: null }, skills: { some: { skill: { category } } } },
          orderBy: { publishedAt: 'desc' },
          select: { photoUrl: true },
        }).catch(() => null),
      ]);
      return { category, count, photoUrl: imageProfile?.photoUrl ?? null };
    })),
  ]);

  const reviewCards = reviews.map((review) => ({
    id: review.id,
    quote: compactQuote(review.comment ?? ''),
    rating: review.rating,
    name: review.author.name ?? ([review.author.firstName, review.author.lastName].filter(Boolean).join(' ') || t('anonymous')),
    photoUrl: review.author.menteeProfile?.photoUrl ?? null,
  }));
  const searchHref = '/mentora/discover';

  return (
    <Frame active="mentora">
    <div className={styles.page}>
      <script {...jsonLdScriptProps(serviceJsonLd({ name: 'Mentora', description: t('hero.subtitle'), url: '/mentora', serviceType: 'Verified mentoring platform' }))} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd([{ name: 'Accueil', url: '/' }, { name: 'Mentora', url: '/mentora' }]))} />

      <section className={styles.hero} aria-labelledby="mentora-title">
        <div className={styles.heroStage}>
          <div className={`${styles.orbitAvatar} ${styles.avatarOne}`}>{mentors[0]?.photoUrl ? <Image src={mentors[0].photoUrl} alt="" fill sizes="56px" /> : <span>M</span>}</div>
          <div className={`${styles.orbitAvatar} ${styles.avatarTwo}`}>{mentors[1]?.photoUrl ? <Image src={mentors[1].photoUrl} alt="" fill sizes="56px" /> : <span>A</span>}</div>
          <div className={`${styles.orbitAvatar} ${styles.avatarThree}`}>{mentors[2]?.photoUrl ? <Image src={mentors[2].photoUrl} alt="" fill sizes="56px" /> : <span>S</span>}</div>
          <div className={`${styles.orbitAvatar} ${styles.avatarFour}`}>{mentors[3]?.photoUrl ? <Image src={mentors[3].photoUrl} alt="" fill sizes="56px" /> : <span>J</span>}</div>
          <div className={`${styles.orbitAvatar} ${styles.avatarFive}`}>{mentors[4]?.photoUrl ? <Image src={mentors[4].photoUrl} alt="" fill sizes="56px" /> : <span>L</span>}</div>
          <span className={`${styles.dot} ${styles.dotOne}`} /><span className={`${styles.dot} ${styles.dotTwo}`} /><span className={`${styles.dot} ${styles.dotThree}`} /><span className={`${styles.dot} ${styles.dotFour}`} />
          <div className={styles.heroContent}>
            <p className={styles.eyebrow}>{t('hero.eyebrow')}</p>
            <h1 id="mentora-title">{t('hero.title')} <span>{t('hero.highlight')}</span></h1>
            <p className={styles.heroSubtitle}>{t('hero.subtitle')}</p>
            <form className={styles.searchForm} action={searchHref} method="get">
              <label className={styles.categorySelect}><span className={styles.srOnly}>{t('hero.categoryLabel')}</span><select name="category" defaultValue="TECHNICAL">{Object.values(SkillCategory).map((category) => <option key={category} value={category}>{t(`categories.${category}`)}</option>)}</select></label>
              <label className={styles.searchInput}><span className={styles.srOnly}>{t('hero.searchLabel')}</span><input name="q" type="search" placeholder={t('hero.searchPlaceholder')} /></label>
              <button type="submit">{t('hero.searchButton')}</button>
            </form>
            <p className={styles.searchTip}>{t('hero.searchTip')}</p>
            <Link href={searchHref} className={styles.browseLink}>{t('hero.browse')} <ArrowRight size={17} /></Link>
          </div>
        </div>
      </section>

      {reviewCards.length > 0 && <section className={styles.testimonials} aria-labelledby="testimonials-title">
        <div className={styles.sectionTitle}><span className={styles.heart} aria-hidden>♥</span><h2 id="testimonials-title">{t('testimonials.title')}</h2><p>{t('testimonials.subtitle')}</p></div>
        <LandingCarousel className={styles.testimonialTrack} label={t('testimonials.title')}>
          {reviewCards.map((review, index) => <article className={`${styles.testimonialCard} ${styles[`testimonialTone${index % 4}`]}`} key={review.id}>
            <div className={styles.quoteRating} aria-label={`${review.rating} / 5`}>{Array.from({ length: review.rating }, (_, star) => <Star key={star} size={12} fill="currentColor" />)}</div>
            <blockquote>“{review.quote}”</blockquote>
            <div className={styles.reviewer}>{review.photoUrl ? <Image src={review.photoUrl} alt="" width={42} height={42} /> : <span>{review.name.slice(0, 1).toUpperCase()}</span>}<div><strong>{review.name}</strong><small>{t('testimonials.role')}</small></div></div>
          </article>)}
        </LandingCarousel>
      </section>}

      <section className={styles.howItWorks} aria-labelledby="how-title">
        <div className={styles.sectionTitle}><h2 id="how-title">{t('how.title')}</h2></div>
        <div className={styles.steps}>
          {[0, 1, 2].map((step) => <article className={styles.step} key={step}>
            <div className={`${styles.stepVisual} ${styles[`stepVisual${step}`]}`} aria-hidden>
              <div className={styles.mockWindow}><span className={styles.mockBar}>{t(`how.steps.${step}.visualTitle`)}</span><div className={styles.mockBody}><i /><span /><span /><span /></div></div>
              <span className={styles.mockToast}>{t(`how.steps.${step}.callout`)}</span>
            </div>
            <h3>{step + 1}. {t(`how.steps.${step}.title`)}</h3><p>{t(`how.steps.${step}.body`)}</p>
            <Link href={step === 0 ? '/mentora/onboarding' : step === 2 ? (reviewCards.length ? '#testimonials-title' : searchHref) : searchHref}>{t(`how.steps.${step}.cta`)}</Link>
          </article>)}
        </div>
      </section>

      <section className={styles.entryCards} aria-label={t('entry.title')}>
        <Link href="/mentora/onboarding" className={styles.entryCard}>
          {mentors[0]?.photoUrl ? <Image src={mentors[0].photoUrl} alt="" fill sizes="(max-width: 700px) 100vw, 460px" /> : <span className={`${styles.entryPlaceholder} ${styles.menteePlaceholder}`} aria-hidden />}
          <span className={styles.entryOverlay}><strong>{t('entry.menteeTitle')}</strong><span>{t('entry.menteeSubtitle')}</span></span><ArrowRight size={20} />
        </Link>
        <Link href="/mentora/become-a-mentor" className={styles.entryCard}>
          {mentors[1]?.photoUrl ? <Image src={mentors[1].photoUrl} alt="" fill sizes="(max-width: 700px) 100vw, 460px" /> : <span className={`${styles.entryPlaceholder} ${styles.mentorPlaceholder}`} aria-hidden />}
          <span className={styles.entryOverlay}><strong>{t('entry.mentorTitle')}</strong><span>{t('entry.mentorSubtitle')}</span></span><ArrowRight size={20} />
        </Link>
      </section>

      <section className={styles.faqSection} aria-labelledby="faq-title">
        <div className={styles.sectionTitle}><h2 id="faq-title">{t('faq.title')}</h2></div>
        <LandingFaq tabs={[
          { id: 'general', label: t('faq.tabs.general'), items: [0, 1].map((i) => ({ q: t(`faq.general.${i}.q`), a: t(`faq.general.${i}.a`) })) },
          { id: 'mentees', label: t('faq.tabs.mentees'), items: [0, 1].map((i) => ({ q: t(`faq.mentees.${i}.q`), a: t(`faq.mentees.${i}.a`) })) },
          { id: 'mentors', label: t('faq.tabs.mentors'), items: [0, 1].map((i) => ({ q: t(`faq.mentors.${i}.q`), a: t(`faq.mentors.${i}.a`) })) },
        ]} />
      </section>

      <section className={styles.categories} aria-labelledby="categories-title">
        <div className={styles.sectionTitle}><h2 id="categories-title">{t('categories.title')}</h2></div>
        <LandingCarousel className={styles.categoryTrack} label={t('categories.title')}>
          {categories.map(({ category, count, photoUrl }) => {
            const Icon = categoryIcons[category];
            return <Link className={styles.categoryCard} key={category} href={`${searchHref}?category=${category}`}>
              {photoUrl ? <Image src={photoUrl} alt="" fill sizes="260px" /> : <span className={styles.categoryPlaceholder}><Icon size={34} /></span>}
              <span className={styles.categoryMeta}><strong>{t(`categories.${category}`)}</strong><small>{t('categories.mentorCount', { count })}</small></span><ArrowRight size={16} />
            </Link>;
          })}
        </LandingCarousel>
      </section>

      <section className={styles.finalCta}>
        <div className={styles.ctaPortraits}>{mentors.slice(0, 4).map((mentor, i) => <span className={`${styles.ctaPortrait} ${styles[`ctaPortrait${i}`]}`} key={mentor.mentorProfileId}>{mentor.photoUrl ? <Image src={mentor.photoUrl} alt="" fill sizes="46px" /> : mentor.name?.slice(0, 1)}</span>)}</div>
        <p className={styles.eyebrow}>{t('cta.eyebrow')}</p><h2>{t('cta.title', { count: activeMentorCount })}</h2><p>{t('cta.subtitle')}</p><Link href={searchHref}>{t('cta.button')} <ArrowRight size={16} /></Link>
      </section>
    </div>
    </Frame>
  );
}

function compactQuote(value: string): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > 178 ? `${clean.slice(0, 175).trimEnd()}…` : clean;
}
