import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { AppShellIcon } from '@/components/icons';

import { getProductAccess } from '@/lib/access/product-access';
import { goFurtherTiles } from '@/lib/mentora/home';
import JoinCommunityButton from './JoinCommunityButton';

/**
 * Entourage-style "Pour aller plus loin" block: three shortcuts, adapted to
 * whether the member has Community access (see `goFurtherTiles`).
 */
export default async function GoFurtherTiles({ role }: { role: 'mentee' | 'mentor' }) {
  const [t, access] = await Promise.all([getTranslations('mentora.dashboard.home'), getProductAccess()]);
  const tiles = goFurtherTiles(role, access.community || access.isAdmin);

  return (
    <section className="dz-card dz-home-further">
      <h2 className="dz-h3 dz-home-further__title">{t('goFurtherTitle')}</h2>
      <div className="dz-home-tiles">
        {tiles.map((tile) => (
          <div key={tile.key} className="dz-home-tile">
            <AppShellIcon className="dz-home-tile__icon" name={tile.icon} size={24} />
            <div className="dz-home-tile__title">{t(`tile${tile.key}Title`)}</div>
            <p className="dz-small dz-home-tile__description">{t(`tile${tile.key}Body`)}</p>
            {tile.action === 'joinCommunity' ? (
              <JoinCommunityButton />
            ) : (
              <Link href={tile.href ?? '/mentora/dashboard'} className="dz-btn dz-btn-ghost dz-btn-sm">
                {t(`tile${tile.key}Cta`)}
              </Link>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
