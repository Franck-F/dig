import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { oauthEnabled } from '@/auth';
import LoginForm from './LoginForm';
import styles from './PublicAuth.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('login');
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    robots: { index: false, follow: false },
  };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; mode?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextPath = Array.isArray(params.next) ? params.next[0] : params.next;
  const mode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const [t, tMentora] = await Promise.all([
    getTranslations('login'),
    getTranslations('mentora'),
  ]);

  return (
    <main id="main-content" className={styles.page}>
      <a className={styles.skipLink} href="#auth-form">Aller au formulaire</a>
      <section className={styles.layout} aria-label="Authentification Mentora">
        <aside className={styles.visualPanel} aria-label="Mentorat et accompagnement">
          <Link className={styles.brand} href="/" aria-label="Mentora, accueil Digizelle">
            <Image src="/images/robot-mascotte-brand.webp" alt="" width={38} height={38} priority />
            <span>Mentora</span>
          </Link>
          <div className={styles.visualCopy}>
            <p className={styles.eyebrow}>MENTORA · DIGIZELLE</p>
            <h1>
              {tMentora('authVisual.titleLine1')} {tMentora('authVisual.titleLine2')}
            </h1>
            <p>{tMentora('authVisual.body')}</p>
          </div>
          <div className={styles.imageStage} aria-hidden="true">
            <Image
              className={styles.loginImage}
              src="/mentora/mentoring-session.webp"
              alt=""
              fill
              priority
              sizes="(max-width: 760px) 90vw, 46vw"
            />
            <Image
              className={styles.signupImage}
              src="/mentora/business-meeting.webp"
              alt=""
              fill
              priority={mode === 'signup'}
              sizes="(max-width: 760px) 90vw, 46vw"
            />
          </div>
          <div className={styles.trust}>
            <span>{t('side.secure')}</span>
            <span>{t('side.rgpd')}</span>
            <span>{t('side.noSpam')}</span>
          </div>
        </aside>

        <section className={styles.formPanel} aria-label="Connexion ou inscription">
          <div className={styles.formInner} id="auth-form">
            <LoginForm oauthEnabled={oauthEnabled} initialMode={mode === 'signup' ? 'signup' : 'login'} />
          </div>
        </section>
      </section>
    </main>
  );
}
