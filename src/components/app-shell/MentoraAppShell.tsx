'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowUpRight, BookOpen, CalendarDays, Compass, Home, LogOut, Menu,
  MessageCircle, Search, Settings, Star, Bookmark, X,
} from 'lucide-react';
import NotificationsBell from './NotificationsBell';
import { useTranslations } from 'next-intl';
import type { AppShellNavItem, AppShellProps } from './AppShell';
import styles from './MentoraAppShell.module.css';

type Props = Pick<AppShellProps, 'title' | 'nav' | 'profile' | 'profileHref' | 'hideProfile' | 'searchPlaceholder' | 'notificationsHref' | 'notificationItems' | 'notificationsUnread' | 'notificationsCopy' | 'signOutAction' | 'topbarExtra' | 'children'>;

function iconFor(href: string) {
  if (href === '/mentora' || href === '/mentora/dashboard') return Home;
  if (href.includes('/discover')) return Compass;
  if (href.includes('/messages')) return MessageCircle;
  if (href.includes('/sessions')) return CalendarDays;
  if (href.includes('/mentorships')) return BookOpen;
  if (href.includes('/saved')) return Bookmark;
  if (href.includes('/reviews')) return Star;
  return Settings;
}

export default function MentoraAppShell({ title, nav, profile, profileHref, hideProfile = false, searchPlaceholder, notificationsHref, notificationItems, notificationsUnread, notificationsCopy, signOutAction, topbarExtra, children }: Props) {
  const pathname = usePathname();
  const t = useTranslations('app.shell');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey); };
  }, [open]);

  function isActive(item: AppShellNavItem) {
    if (!pathname) return false;
    return item.matchPrefix ? pathname === item.href || pathname.startsWith(`${item.href}/`) : pathname === item.href;
  }
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    if (query) {
      setOpen(false);
      router.push(`/mentora/discover?q=${encodeURIComponent(query)}`);
    }
  }

  return <div className={styles.shell} data-product="mentora">
    <button className={`${styles.scrim} ${open ? styles.scrimOpen : ''}`} onClick={() => setOpen(false)} aria-label="Fermer la navigation" tabIndex={open ? 0 : -1} />
    <aside className={`${styles.sidebar} ${open ? styles.sidebarOpen : ''}`} aria-label="Navigation Mentora">
      <Link href="/mentora/dashboard" className={styles.brand} aria-label="Mentora, tableau de bord"><span className={styles.brandMark}>M</span><span>Mentora</span></Link>
      <nav className={styles.nav} aria-label="Navigation principale">
        {nav.map((item) => {
          const Icon = iconFor(item.href);
          return <Link key={item.href + item.label} href={item.href} onClick={() => setOpen(false)} className={`${styles.navLink} ${isActive(item) ? styles.active : ''}`} aria-current={isActive(item) ? 'page' : undefined}>
            <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>
            {typeof item.badge === 'number' && item.badge > 0 && <span className={styles.badge}>{item.badge > 99 ? '99+' : item.badge}</span>}
          </Link>;
        })}
      </nav>
      <div className={styles.sidebarFoot}>
        {signOutAction && <form action={signOutAction}><button className={styles.logout} type="submit" aria-label={t('topbar.logout')}><LogOut size={16} /><span>{t('topbar.logout')}</span></button></form>}
      </div>
    </aside>
    <div className={styles.workspace}>
      <header className={styles.topbar}>
        <button className={styles.menu} type="button" aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'} onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
        <form className={styles.search} role="search" onSubmit={submitSearch}>
          <Search size={17} aria-hidden />
          <input type="search" name="q" placeholder={searchPlaceholder ?? 'Search mentors, skills or topics'} aria-label={searchPlaceholder ?? 'Search mentors, skills or topics'} />
          <button type="submit" aria-label="Rechercher"><ArrowUpRight size={15} /></button>
        </form>
        <div className={styles.actions}>
          {topbarExtra}
          {notificationsHref && <NotificationsBell notificationsHref={notificationsHref} ariaLabel={notificationsCopy?.ariaLabel ?? 'Notifications'} items={notificationItems ?? []} unreadCount={notificationsUnread ?? 0} copy={notificationsCopy ?? { title: 'Notifications', empty: 'No notifications yet', seeAll: 'See all', just: 'just now', minutesAgo: '{n}m ago', hoursAgo: '{n}h ago', daysAgo: '{n}d ago' }} />}
          {!hideProfile && (profileHref ? <Link href={profileHref} className={styles.account} aria-label={`${profile.name}, ${title}`}><span className={styles.avatar}>{profile.photoUrl ? <Image src={profile.photoUrl} alt="" width={30} height={30} /> : profile.initial}</span><span className={styles.accountName}>{profile.name}</span><span className={styles.chevron} aria-hidden>⌄</span></Link> : <div className={styles.account}><span className={styles.avatar}>{profile.photoUrl ? <Image src={profile.photoUrl} alt="" width={30} height={30} /> : profile.initial}</span><span className={styles.accountName}>{profile.name}</span></div>)}
        </div>
      </header>
      <main className={styles.content}>{children}</main>
    </div>
  </div>;
}
