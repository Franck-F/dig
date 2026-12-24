import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, BookOpen, CalendarDays, CircleHelp, LifeBuoy, LockKeyhole, MessageCircle } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/auth';
import styles from './help.module.css';

export const dynamic = 'force-dynamic';

export default async function MentoraHelpPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/help');
  const [t, nav] = await Promise.all([
    getTranslations('mentora.dashboard.home.design'),
    getTranslations('mentora.dashboard.home.design'),
  ]);
  const faqs = ['booking', 'reschedule', 'messages', 'goals', 'privacy', 'mentor'] as const;
  const topics = [
    { href: '/mentora/discover', icon: BookOpen, title: t('support.topics.findTitle'), body: t('support.topics.findBody') },
    { href: '/mentora/dashboard/sessions', icon: CalendarDays, title: t('support.topics.sessionsTitle'), body: t('support.topics.sessionsBody') },
    { href: '/mentora/dashboard/messages', icon: MessageCircle, title: t('support.topics.messagesTitle'), body: t('support.topics.messagesBody') },
    { href: '/mentora/dashboard/settings', icon: LockKeyhole, title: t('support.topics.securityTitle'), body: t('support.topics.securityBody') },
  ];
  return <main className={styles.page}>
    <header className={styles.heading}><p>{t('support.eyebrow')}</p><h1>{t('support.title')}</h1><span>{t('support.subtitle')}</span></header>
    <nav className={styles.tabs} aria-label={nav('homeSections')}><Link href="/mentora/dashboard">{nav('overviewTab')}</Link><Link href="/mentora/dashboard/learning">{nav('learningTab')}</Link><Link href="/mentora/dashboard/sessions">{nav('sessionsTab')}</Link><Link href="/mentora/dashboard/messages">{nav('messagesTab')}</Link><Link href="/mentora/dashboard/help" aria-current="page">{t('helpTab')}</Link></nav>
    <section className={styles.welcome}><span><LifeBuoy size={22} /></span><div><h2>{t('support.welcomeTitle')}</h2><p>{t('support.welcomeBody')}</p></div><Link href="/contact">{t('support.contactCta')} <ArrowRight size={15} /></Link></section>
    <section className={styles.topics} aria-label={t('support.topicsTitle')}>{topics.map(({ href, icon: Icon, title, body }) => <Link className={styles.topic} href={href} key={href}><span><Icon size={19} /></span><div><strong>{title}</strong><p>{body}</p></div><ArrowRight size={16} /></Link>)}</section>
    <section className={styles.faq}><header><div><p>{t('support.faqEyebrow')}</p><h2>{t('support.faqTitle')}</h2></div><CircleHelp size={21} /></header><div className={styles.faqGrid}>{faqs.map((key) => <details className={styles.faqItem} key={key}><summary>{t(`support.faq.${key}.question`)}<span aria-hidden>+</span></summary><p>{t(`support.faq.${key}.answer`)}</p></details>)}</div></section>
    <section className={styles.contact}><div><h2>{t('support.contactTitle')}</h2><p>{t('support.contactBody')}</p></div><Link href="/contact" className={styles.contactButton}>{t('support.contactCta')} <ArrowRight size={15} /></Link></section>
  </main>;
}
