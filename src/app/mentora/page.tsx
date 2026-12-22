import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import Frame from '@/components/Frame';
import {
  breadcrumbJsonLd,
  jsonLdScriptProps,
  serviceJsonLd,
} from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/page-metadata';

import FeaturedMentors from './_components/FeaturedMentors';
import styles from './MentoraLanding.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('mentora');
  return pageMetadata({
    path: '/mentora',
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

const steps = [0, 1, 2, 3] as const;

export default async function MentoratPage() {
  const t = await getTranslations('mentora');
  const session = await auth();
  const isAuthed = Boolean(session?.user);
  const findMentorHref = isAuthed ? '/mentora/discover' : '/mentora/onboarding';
  const findMentorLabel = isAuthed
    ? t('landing.ctas.findMentorAuthed')
    : t('landing.ctas.findMentor');

  return (
    <Frame active="mentora">
      <script
        {...jsonLdScriptProps(
          serviceJsonLd({
            name: 'Mentorat — programme de mentorat 1-to-1 Digizelle',
            description: t('metaDescription'),
            url: '/mentora',
            serviceType: 'Programme de mentorat',
          }),
        )}
      />
      <script
        {...jsonLdScriptProps(
          breadcrumbJsonLd([
            { name: 'Accueil', url: '/' },
            { name: 'Mentorat', url: '/mentora' },
          ]),
        )}
      />

      <div className={styles.page}>
        <section className={styles.hero} aria-labelledby="mentora-title">
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>{t('eyebrow')}</p>
            <h1 id="mentora-title" className={styles.title}>
              {t('title')} <span>{t('titleHighlight')}</span>
            </h1>
            <p className={styles.intro}>{t('body')}</p>
            <div className={styles.actions}>
              <Link href={findMentorHref} className="dz-btn dz-btn-primary dz-btn-lg">
                {findMentorLabel}
              </Link>
              <Link href="/mentora/become-a-mentor" className="dz-btn dz-btn-ghost dz-btn-lg">
                {t('landing.ctas.becomeMentor')}
              </Link>
            </div>
            <div className={styles.trustLine}>
              <span className={styles.trustMark} aria-hidden="true" />
              <strong>{t('stats.mentors')}</strong> {t('stats.mentorsLabel')}
              <span aria-hidden="true">·</span>
              <strong>{t('stats.duration')}</strong> {t('stats.durationLabel')}
            </div>
          </div>

          <div className={styles.preview} aria-labelledby="mentora-preview-title">
            <div className={styles.previewTop}>
              <div>
                <span className={styles.previewKicker} aria-hidden="true" />
                <h2 id="mentora-preview-title">{t('appPreview.greeting')}</h2>
              </div>
              <div className={styles.previewAvatar} aria-hidden="true" />
            </div>
            <p className={styles.previewText}>{t('appPreview.matchOfDay')}</p>
            <ol className={styles.stepList}>
              {steps.map((step) => (
                <li key={step}>
                  <span className={styles.stepNumber}>{step + 1}</span>
                  <span>{t(`landing.howItWorks.steps.${step}.title`)}</span>
                  <span className={styles.stepArrow} aria-hidden="true" />
                </li>
              ))}
            </ol>
            <div className={styles.previewFooter}>
              <span className={styles.verifiedDot} aria-hidden="true" />
              <span>{t('landing.howItWorks.title')}</span>
            </div>
          </div>
        </section>

        <section className={styles.mentorSection} aria-labelledby="featured-mentors">
          <FeaturedMentors limit={4} />
        </section>

        <section className={styles.features} aria-labelledby="mentora-features">
          <div className={styles.sectionHeading}>
            <p className={styles.eyebrow}>{t('landing.howItWorks.eyebrow')}</p>
            <h2 id="mentora-features">{t('landing.howItWorks.title')} {t('landing.howItWorks.titleHighlight')}</h2>
          </div>
          <div className={styles.featureGrid}>
            {steps.map((step) => (
              <article className={styles.feature} key={step}>
                <span className={styles.featureNumber}>{String(step + 1).padStart(2, '0')}</span>
                <h3>{t(`landing.howItWorks.steps.${step}.title`)}</h3>
                <p>{t(`landing.howItWorks.steps.${step}.desc`)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.finalCta}>
          <div>
            <h2>{t('finalCta.title')} {t('finalCta.titleHighlight')}</h2>
            <p>{t('finalCta.body')}</p>
          </div>
          <Link href={findMentorHref} className="dz-btn dz-btn-primary dz-btn-lg">
            {findMentorLabel}
          </Link>
        </section>
      </div>
    </Frame>
  );
}
