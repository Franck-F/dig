'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ChevronDown, RotateCcw, Search, SlidersHorizontal } from '@/components/icons';

type Props = {
  channels: { slug: string; name: string }[];
};

/**
 * Client island for the member directory filters. Pushes URL params on
 * submit so the RSC re-renders with the filtered list.
 *
 * Filters: search (handle / displayName / bio) + channel.
 * Note: the role filter was removed per user feedback ("on a pas besoin
 * de la recherche par rôle"). The `role` URL param is still tolerated by
 * the page, but the UI no longer surfaces it.
 */
export default function MemberFilters({ channels }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const t = useTranslations('community.members.filters');

  const [search, setSearch] = useState(sp.get('q') ?? '');
  const [channel, setChannel] = useState(sp.get('channel') ?? '');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional URL searchParams → state sync
    setSearch(sp.get('q') ?? '');
    setChannel(sp.get('channel') ?? '');
  }, [sp]);

  function apply(e: React.FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams();
    if (search.trim()) next.set('q', search.trim());
    if (channel) next.set('channel', channel);
    const qs = next.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  function reset() {
    setSearch('');
    setChannel('');
    router.push(pathname);
  }

  const active = Boolean(search.trim() || channel);

  return (
    <details className="dz-community-member-filters" open={active}>
      <summary>
        <span><SlidersHorizontal size={15} aria-hidden /> {t('search')}</span>
        {active && <span className="dz-community-filter-active">Filtres actifs</span>}
        <ChevronDown size={16} aria-hidden />
      </summary>
      <form onSubmit={apply}>
        <label>
          <span>Nom ou mot-clé</span>
          <span className="dz-community-search-input"><Search size={16} aria-hidden /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('searchPlaceholder')} /></span>
        </label>
        {channels.length > 0 && (
          <label>
            <span>{t('channels')}</span>
            <select value={channel} onChange={(e) => setChannel(e.target.value)}>
              <option value="">{t('anyChannel')}</option>
              {channels.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </label>
        )}
        <div className="dz-community-filter-actions">
          <button type="submit" className="dz-btn dz-btn-primary dz-btn-sm">{t('applyCta')}</button>
          <button type="button" onClick={reset} className="dz-btn dz-btn-ghost dz-btn-sm"><RotateCcw size={14} aria-hidden /> {t('reset')}</button>
        </div>
      </form>
    </details>
  );
}
