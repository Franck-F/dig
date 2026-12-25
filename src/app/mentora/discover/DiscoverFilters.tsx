'use client';

import { useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { mentoraIcons } from '@/components/mentora/iconography';
import { FilterChoice, FilterField } from '@/components/mentora/FilterField';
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
  const [format, setFormat] = useState<Format | ''>(FORMATS.find((f) => f === params.get('format')) ?? '');
  const [minRating, setMinRating] = useState(params.get('minRating') ?? '');
  const activeCount = [category, availableOnly, minExperience, sort !== 'relevance', language, format, minRating].filter(Boolean).length;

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
    startTransition(() => router.push(`/mentora/discover${next.size ? `?${next}` : ''}`));
  };

  const reset = () => {
    setCategory(''); setAvailableOnly(false); setMinExperience(''); setSort('relevance');
    setLanguage(''); setFormat(''); setMinRating(''); setMobileOpen(false);
    startTransition(() => router.push('/mentora/discover'));
  };

  const FilterIcon = mentoraIcons.filters;
  const ResetIcon = mentoraIcons.reset;
  return (
    <aside className={`dz-card ${styles.panel}`} data-mobile-open={mobileOpen ? 'true' : 'false'}>
      <div className={styles.heading}>
        <div className={styles.headingTitle}>
          <span className={styles.headingIcon}><FilterIcon size={18} strokeWidth={2} aria-hidden="true" /></span>
          <h2>{t('title')}</h2>
          {activeCount > 0 && <span className={styles.activeCount}>{activeCount}</span>}
        </div>
        <button type="button" className={styles.mobileToggle} aria-expanded={mobileOpen} aria-controls="mentora-discover-filters" onClick={() => setMobileOpen((open) => !open)}>
          <FilterIcon size={15} aria-hidden="true" />{mobileOpen ? t('mobileHide') : t('mobileShow')}
        </button>
      </div>

      <div id="mentora-discover-filters" className={styles.fields}>
        <FilterField id="filter-sort" label={t('sort')} icon="sort">
          <select id="filter-sort" className={`dz-input ${styles.input}`} value={sort} onChange={(e) => setSort(e.target.value === 'recent' ? 'recent' : 'relevance')}>
            <option value="relevance">{t('sortRelevance')}</option><option value="recent">{t('sortRecent')}</option>
          </select>
        </FilterField>

        <FilterField id="filter-category" label={t('category')} icon="category">
          <select id="filter-category" className={`dz-input ${styles.input}`} value={category} onChange={(e) => setCategory(e.target.value as Category | '')}>
            <option value="">{t('categoryAny')}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{tCat(c)}</option>)}
          </select>
        </FilterField>

        <FilterField id="filter-experience" label={t('experience')} icon="experience">
          <select id="filter-experience" className={`dz-input ${styles.input}`} value={minExperience} onChange={(e) => setMinExperience(e.target.value)}>
            <option value="">{t('experienceAny')}</option><option value="3">{t('experience3')}</option><option value="5">{t('experience5')}</option><option value="8">{t('experience8')}</option><option value="10">{t('experience10')}</option>
          </select>
        </FilterField>

        <FilterField id="filter-availability" label={t('availability')} icon="availability">
          <select id="filter-availability" className={`dz-input ${styles.input}`} value={availableOnly ? 'available' : ''} onChange={(e) => setAvailableOnly(e.target.value === 'available')}>
            <option value="">{t('availabilityAny')}</option><option value="available">{t('availabilityOnly')}</option>
          </select>
        </FilterField>

        <FilterField id="filter-language" label={t('language')} icon="language">
          <input id="filter-language" type="text" className={`dz-input ${styles.input}`} value={language} onChange={(e) => setLanguage(e.target.value)} placeholder={t('languageAny')} maxLength={5} />
        </FilterField>

        <FilterField id="filter-rating" label={t('minRating')} icon="rating">
          <select id="filter-rating" className={`dz-input ${styles.input}`} value={minRating} onChange={(e) => setMinRating(e.target.value)}>
            {RATINGS.map((r) => <option key={r.value} value={r.value}>{t(r.key)}</option>)}
          </select>
        </FilterField>

        <div className={styles.formatField} role="group" aria-label={t('format')}>
          <span className={styles.label}><span className={styles.labelIcon}><FilterIcon size={14} aria-hidden="true" /></span>{t('format')}</span>
          <div className={styles.formatOptions}>
            <FilterChoice label={t('formatAny')} icon="filters" active={format === ''} onClick={() => setFormat('')} />
            {FORMATS.map((f) => <FilterChoice
              key={f}
              label={t(f === 'REMOTE' ? 'formatRemote' : f === 'IN_PERSON' ? 'formatInPerson' : 'formatHybrid')}
              icon={f === 'REMOTE' ? 'remote' : f === 'IN_PERSON' ? 'location' : 'hybrid'}
              active={format === f}
              onClick={() => setFormat(f)}
            />)}
          </div>
        </div>

        <div className={styles.actions}>
          <button type="button" onClick={apply} className={`dz-btn dz-btn-primary ${styles.apply}`} disabled={pending}><FilterIcon size={15} aria-hidden="true" />{t('apply')}</button>
          <button type="button" onClick={reset} className={`dz-btn dz-btn-ghost ${styles.reset}`} disabled={pending}><ResetIcon size={15} aria-hidden="true" />{t('reset')}</button>
        </div>
      </div>
    </aside>
  );
}
