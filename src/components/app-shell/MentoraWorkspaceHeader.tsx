'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from '@/components/icons';
import { usePathname } from 'next/navigation';
import styles from './MentoraWorkspaceHeader.module.css';

const tabs = [
  { href: '/mentora/dashboard', label: 'Aperçu', key: 'overview' },
  { href: '/mentora/dashboard/learning', label: 'Apprentissage', key: 'learning' },
  { href: '/mentora/dashboard/sessions', label: 'Sessions', key: 'sessions' },
  { href: '/mentora/dashboard/help', label: 'Aide et support', key: 'help' },
];

export default function MentoraWorkspaceHeader({
  name,
  role,
  photoUrl,
  headline,
  profileHref,
}: {
  name: string;
  role: string;
  photoUrl?: string | null;
  headline?: string | null;
  profileHref: string;
}) {
  const pathname = usePathname();
  // The dashboard overview already owns its profile hero and section tabs.
  // Rendering this shared header there duplicates both and makes the page
  // feel like two layouts stacked together.
  if (pathname === '/mentora/dashboard') return null;

  const activeTab = pathname?.startsWith('/mentora/dashboard/sessions')
    ? 'sessions'
    : pathname?.startsWith('/mentora/dashboard/learning')
      ? 'learning'
      : pathname?.startsWith('/mentora/dashboard/help')
        ? 'help'
        : pathname === '/mentora/dashboard'
          ? 'overview'
          : null;
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'M';

  return (
    <section className={styles.profile} aria-label="Profil Mentora">
      <div className={styles.identity}>
        <div className={styles.avatar}>
          {photoUrl ? <Image src={photoUrl} alt="" width={72} height={72} unoptimized /> : <span>{initials}</span>}
        </div>
        <div className={styles.details}>
          <span className={styles.role}>{role}</span>
          <h1>{name}</h1>
          <p>{headline || 'Faites avancer votre parcours avec Mentora.'}</p>
        </div>
        <Link className={styles.edit} href={profileHref}>
          Modifier le profil <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <nav className={styles.tabs} aria-label="Espace Mentora">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={activeTab === tab.key ? 'page' : undefined}
            data-active={activeTab === tab.key ? 'true' : 'false'}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    </section>
  );
}
