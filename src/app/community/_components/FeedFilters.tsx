'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import ResponsiveFilter from '@/components/ResponsiveFilter';

type Channel = {
  slug: string;
  name: string;
  emoji: string | null;
  coverColor: string | null;
};

/**
 * Top-of-feed channel chips. Lets the viewer filter by a single channel.
 * Pushes ?channel=slug to the URL so the RSC handles the actual query.
 */
export default function FeedFilters({
  channels,
  current,
}: {
  channels: Channel[];
  current: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const t = useTranslations('community.feed');

  function setChannel(slug: string | null) {
    const next = new URLSearchParams(sp.toString());
    if (slug) next.set('channel', slug);
    else next.delete('channel');
    next.delete('cursor');
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  return (
    <ResponsiveFilter
      label={t('filters.channelLabel')}
      value={current ?? ''}
      options={[
        { value: '', label: t('filters.all') },
        ...channels.map((channel) => ({ value: channel.slug, label: channel.name })),
      ]}
      onChange={(slug) => setChannel(slug || null)}
    />
  );
}
