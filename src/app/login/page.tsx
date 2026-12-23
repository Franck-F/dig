import type { Metadata } from 'next';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import Frame from '@/components/Frame';
import { oauthEnabled } from '@/auth';
import LoginForm from './LoginForm';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('login');
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    // Auth surfaces don't belong in search results. Marking the page
    // noindex also tells Lighthouse to skip a chunk of SEO audits that
    // don't apply to a sign-in form (tap targets on form fields, etc.).
    robots: { index: false, follow: false },
  };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextPath = Array.isArray(params.next) ? params.next[0] : params.next;
  const isMentoraLogin = nextPath?.startsWith('/mentora') ?? false;
  const [t, tMentora] = await Promise.all([
    getTranslations('login'),
    getTranslations('mentora'),
  ]);

  return (
    <Frame active="login" hideFooter>
      {/* Visually hidden h1 for accessibility — there was no top-level
          heading for the route until now. */}
      <h1 className="dz-sr-only">{t('title')}</h1>
      <section className="dz-section dz-login-section">
        <div className="dz-login-grid">
          <div
            className="dz-card dz-login-side"
            style={{
              padding: 0,
              overflow: 'hidden',
              position: 'relative',
              background: 'linear-gradient(160deg, #7301FF 0%, #A34BF5 50%, #F46FB1 100%)',
              color: '#202020',
            }}
          >
            <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'radial-gradient(60% 60% at 20% 20%, rgba(255,255,255,0.30), transparent 70%)' }} />
              <div aria-hidden className="dz-login-grid-overlay" />
            <div style={{ position: 'relative', padding: '36px 36px 28px', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', minHeight: 540, textAlign: 'center' }}>
              <div>
                {isMentoraLogin && (
                  <div className="dz-mentora-brand dz-login-brand" aria-label="Mentora">
                    <span className="dz-mentora-brand-mark" aria-hidden="true">M</span>
                    <span>Mentora</span>
                  </div>
                )}
                <span className="dz-chip --white dz-login-side-chip">
                  {isMentoraLogin ? tMentora('authVisual.chip') : t('side.chip')}
                </span>
                <h2 className="dz-h2 dz-login-side-title" style={{ color: 'white', marginTop: 12, fontSize: 30, letterSpacing: '-0.01em' }}>
                  {isMentoraLogin ? tMentora('authVisual.titleLine1') : t('side.titleLine1')}
                  <br />
                  {isMentoraLogin ? tMentora('authVisual.titleLine2') : t('side.titleLine2')}
                </h2>
                <p className="dz-login-side-body" style={{ color: 'rgba(255,255,255,0.85)', marginTop: 10, fontSize: 14.5, maxWidth: 380, lineHeight: 1.55 }}>
                  {isMentoraLogin ? tMentora('authVisual.body') : t('side.body')}
                </p>
              </div>
              <div className="dz-login-quiet-space">
                <div className="dz-login-security-visual">
                  <Image
                    src="/mentora/login-security.webp"
                    alt=""
                    fill
                    priority
                    sizes="(max-width: 700px) 90vw, 460px"
                  />
                </div>
              </div>
              <div className="dz-login-trust" style={{ display: 'flex', gap: 14, fontSize: 12, color: 'rgba(255,255,255,0.85)', flexWrap: 'wrap' }}>
                <div>● {t('side.secure')}</div>
                <div>● {t('side.rgpd')}</div>
                <div>● {t('side.noSpam')}</div>
              </div>
            </div>
          </div>

          {/* Right pane scrolls internally so the left brand card stays
              pinned to the viewport. The wrapper carries the overflow
              + flex-column treatment so LoginForm itself doesn't have
              to know about the layout. */}
          <div className="dz-login-form-pane">
            <LoginForm oauthEnabled={oauthEnabled} />
          </div>
        </div>
      </section>
    </Frame>
  );
}
