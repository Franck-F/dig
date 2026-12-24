import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import PublicAuthPage from '@/app/login/PublicAuthPage';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('login');
  return {
    title: `Inscription · ${t('metaTitle')}`,
    description: t('metaDescription'),
    robots: { index: false, follow: false },
  };
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const nextPath = Array.isArray(params.next) ? params.next[0] : params.next;
  return <PublicAuthPage mode="signup" nextPath={nextPath} />;
}
