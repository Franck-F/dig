import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import PublicAuthPage from './PublicAuthPage';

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
  return <PublicAuthPage mode={mode === 'signup' ? 'signup' : 'login'} nextPath={nextPath} />;
}
