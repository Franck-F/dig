import type { ReactNode } from 'react';
import { mentoraIcons, type MentoraIconName } from './iconography';

export function FilterField({
  id,
  label,
  icon,
  children,
  className,
}: {
  id: string;
  label: string;
  icon: MentoraIconName;
  children: ReactNode;
  className?: string;
}) {
  const Icon = mentoraIcons[icon];
  return (
    <div className={`mentora-filter-field${className ? ` ${className}` : ''}`}>
      <label className="mentora-filter-label" htmlFor={id}>
        <span className="mentora-filter-label-icon" aria-hidden="true"><Icon size={14} strokeWidth={2} /></span>
        {label}
      </label>
      {children}
    </div>
  );
}

export function FilterChoice({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: MentoraIconName;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = mentoraIcons[icon];
  return (
    <button type="button" className="mentora-filter-choice" aria-pressed={active} onClick={onClick}>
      <Icon size={14} strokeWidth={2} aria-hidden="true" />
      {label}
    </button>
  );
}
