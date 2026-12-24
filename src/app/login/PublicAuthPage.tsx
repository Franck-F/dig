import Image from 'next/image';
import { oauthEnabled } from '@/auth';
import Header from '@/components/Header';
import LoginForm from './LoginForm';
import styles from './PublicAuth.module.css';

export default async function PublicAuthPage({
  mode,
  nextPath,
}: {
  mode: 'login' | 'signup';
  nextPath?: string;
}) {
  const illustration = mode === 'login'
    ? '/mentora/auth-login-illustration.svg'
    : '/mentora/auth-signup-illustration.svg';

  return (
    <>
      <Header />
      <main id="main-content" className={styles.page}>
        <a className={styles.skipLink} href="#auth-form">Aller au formulaire</a>
        <section className={styles.layout} aria-label={mode === 'login' ? 'Connexion à Mentora' : 'Inscription à Mentora'}>
          <aside className={styles.illustrationPanel} aria-hidden="true">
            <Image
              className={styles.illustration}
              src={illustration}
              alt=""
              width={mode === 'login' ? 793 : 800}
              height={mode === 'login' ? 552 : 459}
              priority
              sizes="(max-width: 760px) 90vw, 48vw"
            />
          </aside>
          <section className={styles.formPanel} aria-label={mode === 'login' ? 'Formulaire de connexion' : 'Formulaire d’inscription'}>
            <div className={styles.formInner} id="auth-form">
              <LoginForm oauthEnabled={oauthEnabled} initialMode={mode} />
            </div>
          </section>
        </section>
      </main>
    </>
  );
}
