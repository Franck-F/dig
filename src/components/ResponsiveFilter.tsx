'use client';

import { Filter } from '@/components/icons';
import { useRouter } from 'next/navigation';

export type ResponsiveFilterOption = {
  value: string;
  label: string;
  href?: string;
  count?: number;
};

type Props = {
  options: ResponsiveFilterOption[];
  value: string;
  label: string;
  onChange?: (value: string) => void;
  className?: string;
};

/** Keeps the compact segmented control on desktop and offers one select on mobile. */
export default function ResponsiveFilter({
  options,
  value,
  label,
  onChange,
  className,
}: Props) {
  const router = useRouter();
  const select = (option: ResponsiveFilterOption) => {
    if (option.href) router.push(option.href);
    else onChange?.(option.value);
  };

  return (
    <div className={`dz-responsive-filter${className ? ` ${className}` : ''}`}>
      <div className="dz-seg dz-responsive-filter__segments" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={value === option.value ? '--on' : ''}
            onClick={() => select(option)}
            aria-pressed={value === option.value}
          >
            {option.label}
            {option.count !== undefined && <span className="dz-responsive-filter__count">{option.count}</span>}
          </button>
        ))}
      </div>
      <label className="dz-responsive-filter__mobile">
        <span className="dz-responsive-filter__mobile-label">
          <Filter size={15} strokeWidth={2} aria-hidden="true" />
          {label}
        </span>
        <select
          aria-label={label}
          value={value}
          onChange={(event) => {
            const option = options.find((item) => item.value === event.target.value);
            if (option) select(option);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}{option.count !== undefined ? ` (${option.count})` : ''}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
