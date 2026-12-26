'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import ProgramsFilter, { type ProgramFilter } from './ProgramsFilter';
import ProgramDetailsModal, { type ProgramKey } from './ProgramDetailsModal';
import { AppShellIcon, type AppShellIconName } from '@/components/icons';

type ProgramMeta = {
  key: ProgramKey;
  icon: AppShellIconName;
  color: string;
  featured?: boolean;
};

const programs: ProgramMeta[] = [
  { key: 'atelier', icon: 'settings', color: 'var(--brand-violet-action)' },
  { key: 'masterclass', icon: 'graduation', color: 'var(--brand-violet-light)', featured: true },
  { key: 'hackathon', icon: 'zap', color: 'var(--brand-pink)' },
  { key: 'mentora', icon: 'sparkles', color: 'var(--brand-navy)' },
];

const tagToFilter: Record<ProgramMeta['key'], ProgramFilter> = {
  atelier: 'workshop',
  masterclass: 'masterclass',
  hackathon: 'hackathon',
  mentora: 'mentora',
};

/**
 * Client list — renders the four program cards and listens to the program
 * filter to hide non-matching ones. Card-level state is local-only; this lets
 * the parent server component keep all translation lookups static.
 */
export default function ProgramsList() {
  const t = useTranslations('programs');
  const tCommon = useTranslations('common');
  const [filter, setFilter] = useState<ProgramFilter>('all');
  const [openKey, setOpenKey] = useState<ProgramKey | null>(null);

  useEffect(() => {
    const onFilterChange = (event: Event) => {
      const detail = (event as CustomEvent<ProgramFilter>).detail;
      if (detail) setFilter(detail);
    };
    window.addEventListener('digizelle:programs-filter', onFilterChange);
    return () => window.removeEventListener('digizelle:programs-filter', onFilterChange);
  }, []);

  const visible = programs.filter(
    (p) => filter === 'all' || tagToFilter[p.key] === filter,
  );

  return (
    <>
      <div className="dz-seg-wrap" style={{ marginTop: 32 }}>
        <ProgramsFilter onChange={setFilter} />
      </div>

      <section className="dz-section" style={{ paddingTop: 32 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 24 }}>
          {visible.map((p) => {
            const bullets = t.raw(`items.${p.key}.bullets`) as string[];
            return (
              <div
                key={p.key}
                id={p.key}
                className={`dz-card dz-program-card ${p.featured ? 'dz-card-feature dz-program-featured' : ''}`}
                style={{ padding: 36, position: 'relative', overflow: 'hidden', scrollMarginTop: 96 }}
              >
                <div style={{ position: 'relative' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div className={`dz-program-icon dz-program-icon--${p.key}`}>
                      <AppShellIcon name={p.icon} size={24} />
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <span className={`dz-chip ${p.featured ? '--white' : ''}`}>{t(`items.${p.key}.tag`)}</span>
                      <span className={`dz-chip ${p.featured ? '--white' : '--navy'}`}>{t(`items.${p.key}.duration`)}</span>
                    </div>
                  </div>
                  <h3
                    className="dz-h2 dz-program-card__title"
                    style={{ fontSize: 32, marginTop: 22 }}
                  >
                    {t(`items.${p.key}.title`)}
                  </h3>
                  <p
                    className="dz-body dz-program-card__body"
                    style={{ marginTop: 10 }}
                  >
                    {t(`items.${p.key}.desc`)}
                  </p>
                  <ul
                    style={{
                      listStyle: 'none',
                      padding: 0,
                      margin: '20px 0 0',
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 10,
                    }}
                  >
                    {bullets.map((b, j) => (
                      <li
                        key={j}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          fontSize: 14,
                        }}
                      >
                        <AppShellIcon className="dz-program-card__bullet-icon" name="check" size={14} />
                        {b}
                      </li>
                    ))}
                  </ul>
                  <div style={{ display: 'flex', gap: 10, marginTop: 28 }}>
                    {/* "S'inscrire" routes to /login (the user lands back on
                        the program after auth via the `next` param). The
                        previous /contact link didn't actually open anything
                        actionable. */}
                    <Link
                      href={`/login?next=/programs%23${p.key}`}
                      className={`dz-btn dz-btn-sm ${p.featured ? 'dz-program-register' : 'dz-btn-primary'}`}
                    >
                      {tCommon('register')}
                    </Link>
                    {/* "Détails" pops the modal — replaces the in-page
                        anchor jump that used to trigger nothing visible. */}
                    <button
                      type="button"
                      onClick={() => setOpenKey(p.key)}
                      className={`dz-btn dz-btn-ghost dz-btn-sm ${p.featured ? 'dz-program-details' : ''}`}
                    >
                      {tCommon('details')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <ProgramDetailsModal
        programKey={openKey}
        color={
          openKey
            ? programs.find((p) => p.key === openKey)?.color ?? 'var(--brand-violet-action)'
            : 'var(--brand-violet-action)'
        }
        onClose={() => setOpenKey(null)}
      />
    </>
  );
}
