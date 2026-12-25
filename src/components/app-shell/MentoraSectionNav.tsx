'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import styles from './MentoraSectionNav.module.css';

type Role = 'mentee' | 'mentor';

export default function MentoraSectionNav({ role }: { role: Role }) {
  const pathname = usePathname() ?? '/mentora/dashboard';
  const t = useTranslations('mentora.dashboard.home.design');
  const visible = role === 'mentee'
    ? pathname === '/mentora/dashboard'
      || pathname.startsWith('/mentora/dashboard/learning')
      || pathname.startsWith('/mentora/dashboard/sessions')
      || pathname.startsWith('/mentora/dashboard/messages')
      || pathname.startsWith('/mentora/dashboard/help')
    : pathname === '/mentora/dashboard'
      || pathname.startsWith('/mentora/dashboard/sessions')
      || pathname.startsWith('/mentora/dashboard/messages')
      || pathname.startsWith('/mentora/dashboard/profile')
      || pathname.startsWith('/mentora/dashboard/help');
  if (!visible) return null;
  const items = role === 'mentee'
    ? [
        { href: '/mentora/dashboard', label: t('overviewTab'), active: pathname === '/mentora/dashboard' },
        { href: '/mentora/dashboard/learning', label: t('learningTab'), active: pathname.startsWith('/mentora/dashboard/learning') },
        { href: '/mentora/dashboard/sessions', label: t('sessionsTab'), active: pathname.startsWith('/mentora/dashboard/sessions') },
        { href: '/mentora/dashboard/messages', label: t('messagesTab'), active: pathname.startsWith('/mentora/dashboard/messages') },
        { href: '/mentora/dashboard/help', label: t('helpTab'), active: pathname.startsWith('/mentora/dashboard/help') },
      ]
    : [
        { href: '/mentora/dashboard', label: t('overviewTab'), active: pathname === '/mentora/dashboard' },
        { href: '/mentora/dashboard/sessions', label: t('sessionsTab'), active: pathname.startsWith('/mentora/dashboard/sessions') },
        { href: '/mentora/dashboard/messages', label: t('messagesTab'), active: pathname.startsWith('/mentora/dashboard/messages') },
        { href: '/mentora/dashboard/profile/edit', label: t('manageProfile'), active: pathname.startsWith('/mentora/dashboard/profile') },
        { href: '/mentora/dashboard/help', label: t('helpTab'), active: pathname.startsWith('/mentora/dashboard/help') },
      ];

  return (
    <nav className={styles.nav} aria-label={t('homeSections')}>
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
