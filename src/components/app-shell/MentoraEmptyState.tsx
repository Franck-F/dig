import type { ReactNode } from 'react';
import Link from 'next/link';
import styles from './MentoraEmptyState.module.css';

type Action = { href: string; label: string; secondary?: boolean };

export default function MentoraEmptyState({
  icon,
  title,
  description,
  actions = [],
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  actions?: Action[];
}) {
  return (
    <section className={styles.empty} aria-labelledby="mentora-empty-title">
      <span className={styles.icon} aria-hidden="true">{icon}</span>
      <h2 className={styles.title} id="mentora-empty-title">{title}</h2>
      {description && <p className={styles.description}>{description}</p>}
      {actions.length > 0 && (
        <div className={styles.actions}>
          {actions.map((action) => (
            <Link key={`${action.href}-${action.label}`} href={action.href} className={action.secondary ? styles.secondary : styles.primary}>
              {action.label}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
