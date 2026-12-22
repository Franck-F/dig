'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import ResponsiveFilter from '@/components/ResponsiveFilter';

export type CalendarRange = 'month' | 'quarter';

type Props = {
  onChange?: (value: CalendarRange) => void;
};

/**
 * Tiny client island for the Mois/Trimestre segmented control. State is local
 * and notifies the optional `onChange` consumer; the surrounding card list
 * is happy to remain server-rendered.
 */
export default function CalendarRangeToggle({ onChange }: Props) {
  const t = useTranslations('programs.calendar');
  const tCommon = useTranslations('common');
  const [value, setValue] = useState<CalendarRange>('month');

  const select = (v: CalendarRange) => {
    setValue(v);
    onChange?.(v);
  };

  return (
    <ResponsiveFilter
      label={tCommon('filter')}
      value={value}
      options={[
        { value: 'month', label: t('month') },
        { value: 'quarter', label: t('quarter') },
      ]}
      onChange={(next) => select(next as CalendarRange)}
    />
  );
}
