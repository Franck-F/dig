'use client';

import { useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import styles from './DiscoverFilters.module.css';

const FORMATS = ['REMOTE', 'IN_PERSON', 'HYBRID'] as const;
type Format = (typeof FORMATS)[number];

const CATEGORIES = ['TECHNICAL', 'SOFT', 'CAREER', 'BUSINESS', 'CREATIVE'] as const;
type Category = (typeof CATEGORIES)[number];

const RATINGS: Array<{ value: string; key: string }> = [
  { value: '', key: 'ratingAny' },
  { value: '4', key: 'rating4' },
  { value: '4.5', key: 'rating4_5' },
];

/**
 * Filter sidebar for /mentora/discover. Uses search-params as the source of
 * truth so server-side filtering stays cacheable. Pushes a new URL on Apply,
 * which triggers a server re-render of the parent RSC.
 */
export default function DiscoverFilters() {
  const params = useSearchParams();
  const searchKey = params.toString();
  return <FilterControls key={searchKey} searchKey={searchKey} />;
}

function FilterControls({ searchKey }: { searchKey: string }) {
  const t = useTranslations('mentora.discover.filters');
  const tCat = useTranslations('mentora.skillCategories');
  const router = useRouter();
  const params = new URLSearchParams(searchKey);
  const [pending, startTransition] = useTransition();
  const [mobileOpen, setMobileOpen] = useState(false);

  const [category, setCategory] = useState<Category | ''>(
    (CATEGORIES as readonly string[]).includes(params.get('category') ?? '')
      ? (params.get('category') as Category)
      : '',
  );
  const [availableOnly, setAvailableOnly] = useState(params.get('available') === '1');
  const [minExperience, setMinExperience] = useState(params.get('experience') ?? '');
  const [sort, setSort] = useState(params.get('sort') === 'recent' ? 'recent' : 'relevance');
  const [language, setLanguage] = useState(params.get('language') ?? '');
  const initialFormat = params.get('format');
  const [format, setFormat] = useState<Format | ''>(
    FORMATS.find((f) => f === initialFormat) ?? '',
  );
  const [minRating, setMinRating] = useState(params.get('minRating') ?? '');

  const apply = () => {
    const next = new URLSearchParams();
    const q = params.get('q');
    if (q) next.set('q', q);
    if (category) next.set('category', category);
    if (availableOnly) next.set('available', '1');
    if (minExperience) next.set('experience', minExperience);
    if (sort === 'recent') next.set('sort', 'recent');
    if (language.trim()) next.set('language', language.trim().toLowerCase());
    if (format) next.set('format', format);
    if (minRating) next.set('minRating', minRating);
    setMobileOpen(false);
    startTransition(() => {
      router.push(`/mentora/discover?${next.toString()}`);
    });
  };

  const reset = () => {
    setCategory('');
    setAvailableOnly(false);
    setMinExperience('');
    setSort('relevance');
    setLanguage('');
    setFormat('');
    setMinRating('');
    setMobileOpen(false);
    startTransition(() => {
      router.push('/mentora/discover');
    });
  };

  return (
    <aside
      className={`dz-glass ${styles.sidebar}`}
      data-mobile-open={mobileOpen ? 'true' : 'false'}
    >
      <h2 className={`dz-h3 ${styles.title}`}>
        {t('title')}
      </h2>

      <div className={styles.mobileHeader}>
        <h2 className={styles.mobileTitle}>{t('title')}</h2>
        <button
          type="button"
          className="dz-btn dz-btn-ghost dz-btn-sm"
          aria-expanded={mobileOpen}
          aria-controls="mentora-discover-filters"
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? t('mobileHide') : t('mobileShow')}
        </button>
      </div>

      <div id="mentora-discover-filters" className={styles.filtersBody}>
        <div>
        <label htmlFor="filter-sort" className="dz-label">{t('sort')}</label>
        <select
          id="filter-sort"
          className="dz-input"
          value={sort}
          onChange={(e) => setSort(e.target.value === 'recent' ? 'recent' : 'relevance')}
        >
          <option value="relevance">{t('sortRelevance')}</option>
          <option value="recent">{t('sortRecent')}</option>
        </select>
      </div>

      <div>
        <label htmlFor="filter-category" className="dz-label">{t('category')}</label>
        <select
          id="filter-category"
          className="dz-input"
          value={category}
          onChange={(e) => setCategory(e.target.value as Category | '')}
        >
          <option value="">{t('categoryAny')}</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{tCat(c)}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="filter-availability" className="dz-label">{t('availability')}</label>
        <select id="filter-availability" className="dz-input" value={availableOnly ? 'available' : ''} onChange={(e) => setAvailableOnly(e.target.value === 'available')}>
          <option value="">{t('availabilityAny')}</option>
          <option value="available">{t('availabilityOnly')}</option>
        </select>
      </div>

      <div>
        <label htmlFor="filter-experience" className="dz-label">{t('experience')}</label>
        <select id="filter-experience" className="dz-input" value={minExperience} onChange={(e) => setMinExperience(e.target.value)}>
          <option value="">{t('experienceAny')}</option>
          <option value="3">{t('experience3')}</option>
          <option value="5">{t('experience5')}</option>
          <option value="8">{t('experience8')}</option>
          <option value="10">{t('experience10')}</option>
        </select>
      </div>

      <div>
        <label htmlFor="filter-language" className="dz-label">{t('language')}</label>
        <input
          id="filter-language"
          type="text"
          className="dz-input"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          placeholder={t('languageAny')}
          maxLength={5}
        />
      </div>

      <div>
        <span className="dz-label" id="filter-format-label">{t('format')}</span>
        <div className={styles.formatOptions}>
          <button
            type="button"
            aria-pressed={format === ''}
            aria-labelledby="filter-format-label"
            onClick={() => setFormat('')}
            className={`dz-btn dz-btn-sm ${format === '' ? 'dz-btn-primary' : 'dz-btn-ghost'}`}
          >
            {t('formatAny')}
          </button>
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={format === f}
              aria-labelledby="filter-format-label"
              onClick={() => setFormat(f)}
              className={`dz-btn dz-btn-sm ${format === f ? 'dz-btn-primary' : 'dz-btn-ghost'}`}
            >
              {t(
                f === 'REMOTE'
                  ? 'formatRemote'
                  : f === 'IN_PERSON'
                    ? 'formatInPerson'
                    : 'formatHybrid',
              )}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="filter-rating" className="dz-label">{t('minRating')}</label>
        <select
          id="filter-rating"
          className="dz-input"
          value={minRating}
          onChange={(e) => setMinRating(e.target.value)}
        >
          {RATINGS.map((r) => (
            <option key={r.value} value={r.value}>{t(r.key)}</option>
          ))}
        </select>
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          onClick={apply}
          className={`dz-btn dz-btn-primary ${styles.apply}`}
          disabled={pending}
        >
          {t('apply')}
        </button>
        <button
          type="button"
          onClick={reset}
          className={`dz-btn dz-btn-ghost ${styles.reset}`}
          disabled={pending}
        >
          {t('reset')}
        </button>
      </div>
      </div>
    </aside>
  );
}
