import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { BadgeCheck, CalendarDays, Check, Clock3, MapPin, MessageCircle, ShieldCheck, Star } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { getLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getAvailableSlots } from '@/lib/mentora/scheduling';
import { getMentorBySlug } from '@/lib/actions/mentora/discovery';
import { fmtDate, fmtDateTimeWithWeekday } from '@/lib/mentora/format';
import { breadcrumbJsonLd, jsonLdScriptProps, personJsonLd } from '@/lib/seo/jsonld';
import RequestMentorshipModal from '../_components/RequestMentorshipModal';
import SaveMentorButton from '../_components/SaveMentorButton';
import styles from './profile.module.css';

export const dynamic = 'force-dynamic';
type Params = { slug: string };
type Tab = 'about' | 'teaching' | 'sessions' | 'reviews' | 'availability' | 'verification';
const tabs: Exclude<Tab, 'verification'>[] = ['about', 'teaching', 'sessions', 'reviews', 'availability'];

function fullName(user: { name: string | null; firstName: string | null; lastName: string | null }) {
  return user.name ?? ([user.firstName, user.lastName].filter(Boolean).join(' ') || 'Mentor');
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const t = await getTranslations('mentora.profile');
  const { slug } = await params;
  const mentor = await getMentorBySlug(slug).catch(() => null);
  return { title: mentor ? `${fullName(mentor.user)} — ${t('metaTitleSuffix')}` : t('metaTitleSuffix'), description: mentor?.headline ?? t('metaDescriptionFallback') };
}

export default async function MentorProfilePage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ slug }, query, session, t, locale] = await Promise.all([
    params,
    searchParams,
    auth(),
    getTranslations('mentora.profile'),
    getLocale(),
  ]);
  if (!session?.user?.id) redirect(`/login?next=/mentora/${encodeURIComponent(slug)}`);
  const mentor = await getMentorBySlug(slug);
  if (!mentor || mentor.status !== 'ACTIVE') notFound();
  const tab: Tab = query.tab === 'verification' ? 'verification' : tabs.includes(query.tab as Exclude<Tab, 'verification'>) ? query.tab as Exclude<Tab, 'verification'> : 'about';
  const viewerId = session.user.id;
  const displayName = fullName(mentor.user);
  const isSelf = viewerId === mentor.userId;
  const [mentee, activeMentorship, mentorshipIds, rules, exceptions, booked, upcomingCount, saved] = await Promise.all([
    isSelf ? null : prisma.menteeProfile.findUnique({ where: { userId: viewerId }, select: { id: true } }),
    isSelf ? null : prisma.mentorship.findFirst({ where: { mentorProfileId: mentor.id, menteeProfile: { userId: viewerId }, status: 'ACTIVE' }, select: { id: true } }),
    prisma.mentorship.findMany({ where: { mentorProfileId: mentor.id }, select: { id: true } }),
    prisma.availabilityRule.findMany({ where: { mentorProfileId: mentor.id } }),
    prisma.availabilityException.findMany({ where: { mentorProfileId: mentor.id } }),
    prisma.session.findMany({ where: { mentorProfileId: mentor.id, status: 'SCHEDULED', scheduledAt: { gte: new Date() } }, select: { scheduledAt: true, durationMinutes: true } }),
    prisma.session.count({ where: { mentorProfileId: mentor.id, status: 'SCHEDULED', scheduledAt: { gte: new Date() } } }),
    prisma.savedMentor.findUnique({ where: { userId_mentorProfileId: { userId: viewerId, mentorProfileId: mentor.id } }, select: { id: true } }).catch(() => null),
  ]);
  const mentorshipIdsList = mentorshipIds.map((row) => row.id);
  const [reviews, rating, pastSessions] = await Promise.all([
    mentorshipIdsList.length ? prisma.review.findMany({ where: { mentorshipId: { in: mentorshipIdsList }, isPublic: true }, orderBy: { createdAt: 'desc' }, take: 8, include: { author: { select: { name: true, firstName: true, lastName: true } } } }) : [],
    mentorshipIdsList.length ? prisma.review.aggregate({ where: { mentorshipId: { in: mentorshipIdsList }, isPublic: true }, _avg: { rating: true }, _count: { _all: true } }) : null,
    prisma.session.findMany({ where: { mentorProfileId: mentor.id, status: 'COMPLETED' }, orderBy: { scheduledAt: 'desc' }, take: 8, select: { id: true, scheduledAt: true, durationMinutes: true } }),
  ]);
  const average = rating?._avg.rating;
  const reviewCount = rating?._count._all ?? 0;
  const now = new Date();
  const slots = getAvailableSlots({ mentorTimezone: mentor.timezone, rules, exceptions, bookedSessions: booked, fromUtc: now, toUtc: new Date(now.getTime() + 14 * 86400000), durationMinutes: 45, slotStepMinutes: 30, minNoticeHours: 1 }).slice(0, 8);
  const skills = mentor.skills;
  const tTabs = await getTranslations('mentora.profile.tabs');
  const tFormat = await getTranslations('mentora.discover.filters');
  const tCard = await getTranslations('mentora.discover.card');
  const formatLabel = (format: string) => {
    if (format === 'IN_PERSON') return tFormat('formatInPerson');
    if (format === 'HYBRID') return tFormat('formatHybrid');
    return tFormat('formatRemote');
  };
  const structuredData = personJsonLd({ name: displayName, jobTitle: mentor.headline, description: mentor.bio.slice(0, 500), image: mentor.photoUrl ?? undefined, url: `/mentora/${mentor.userId}`, sameAs: mentor.linkedinUrl ? [mentor.linkedinUrl] : undefined });
  const breadcrumbData = breadcrumbJsonLd([{ name: 'Accueil', url: '/' }, { name: 'Mentorat', url: '/mentora' }, { name: 'Trouver un mentor', url: '/mentora/discover' }, { name: displayName, url: `/mentora/${mentor.userId}` }]);

  return <><script {...jsonLdScriptProps(breadcrumbData)} /><script {...jsonLdScriptProps(structuredData)} /><main className={styles.profile}>
    <Link href="/mentora/discover" className={styles.back}>← {t('back')}</Link>
    <section className={styles.hero}>
      <div className={styles.identity}>
        {mentor.photoUrl ? <Image src={mentor.photoUrl} alt="" width={104} height={104} className={styles.avatar} /> : <div className={styles.avatarFallback}>{displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</div>}
        <div className={styles.identityCopy}>
          <div className={styles.nameLine}><h1>{displayName}</h1><Link className={styles.verified} href={`/mentora/${mentor.userId}?tab=verification`}><BadgeCheck size={17} /> {t('verification.verified')}</Link></div>
          <p className={styles.headline}>{mentor.headline}</p>
          <div className={styles.meta}>
            <span><Star size={15} fill="currentColor" /> {average ? average.toFixed(1) : '—'} <small>({reviewCount})</small></span>
            <span><Clock3 size={15} /> {t('header.yearsLabel', { years: mentor.yearsExperience })}</span>
            {mentor.location && <span><MapPin size={15} /> {mentor.location}</span>}
            <span>{mentor.languages.map((language) => language.toUpperCase()).join(' · ')}</span>
          </div>
        </div>
      </div>
      <div className={styles.heroActions}>
        {isSelf ? <Link className={styles.primary} href="/mentora/dashboard/profile/edit">{t('ctaEditProfile')}</Link> : <>
          {activeMentorship ? <Link className={styles.primary} href={`/mentora/dashboard/sessions/new?mentorshipId=${activeMentorship.id}`}><CalendarDays size={17} /> {t('ctaBookSession')}</Link> : mentor.isAcceptingMentees ? <RequestMentorshipModal mentorProfileId={mentor.id} mentorUserId={mentor.userId} mentorDisplayName={displayName} topicOptions={skills.map((skill) => ({ id: skill.skill.id, name: skill.skill.name }))} isAuthenticated hasMenteeProfile={Boolean(mentee)} /> : <span className={styles.closed}>{t('ctaRequestDisabled')}</span>}
          {activeMentorship && <Link className={styles.secondary} href={`/mentora/dashboard/messages?mentor=${mentor.userId}`}><MessageCircle size={16} /> {t('ctaMessage')}</Link>}
          <SaveMentorButton variant="profile" mentorProfileId={mentor.id} initialSaved={Boolean(saved)} labels={{ save: tCard('save'), remove: tCard('remove') }} />
        </>}
      </div>
    </section>

    <nav className={styles.tabs} aria-label={t('tabsLabel')}>
      {tabs.map((item) => <Link key={item} href={`/mentora/${mentor.userId}?tab=${item}`} aria-current={tab === item ? 'page' : undefined}>{tTabs(item)}</Link>)}
    </nav>

    <div className={styles.contentGrid}>
      <section className={styles.content}>
        {tab === 'about' && <><Section title={t('sections.about')}><p className={styles.body}>{mentor.bio}</p></Section><Section title={t('sections.expertise')}><SkillList skills={skills} /></Section><Section title={t('sections.aboutDetails')}><div className={styles.detailGrid}><Detail label={t('header.timezoneLabel')} value={mentor.timezone} /><Detail label={tTabs('responseTime')} value={tCard(`responseTime.${mentor.responseTime}`)} /><Detail label={t('header.languagesLabel')} value={mentor.languages.map((language) => language.toUpperCase()).join(', ')} /><Detail label={t('header.locationLabel')} value={mentor.location || t('details.remote')} /></div></Section></>}
        {tab === 'teaching' && <><Section title={t('sections.expertise')}><p className={styles.muted}>{t('tabs.teachingIntro')}</p><SkillList skills={skills} detailed /></Section><Section title={t('sections.about')}><p className={styles.body}>{mentor.bio}</p></Section></>}
        {tab === 'sessions' && <Section title={t('tabs.sessionsTitle')}><div className={styles.sessionSummary}><div><strong>{upcomingCount}</strong><span>{t('tabs.upcomingSessions')}</span></div><div><strong>{mentor.supportedFormats.length}</strong><span>{t('tabs.formatsAvailable')}</span></div></div><p className={styles.muted}>{t('tabs.sessionIntro')}</p>{pastSessions.length ? <div className={styles.profileSessions}>{pastSessions.map((item) => <article className={styles.profileSession} key={item.id}><span className={styles.sessionAvatar}><CalendarDays size={17} /></span><span><strong>{t('tabs.sessionLabel')}</strong><small>{fmtDateTimeWithWeekday(item.scheduledAt, { timeZone: mentor.timezone, locale })} · {item.durationMinutes} min</small></span><span className={styles.sessionDone}>{t('tabs.completedSession')}</span></article>)}</div> : <p className={styles.muted}>{t('tabs.noPastSessions')}</p>}{activeMentorship ? <Link className={styles.primary} href={`/mentora/dashboard/sessions/new?mentorshipId=${activeMentorship.id}`}><CalendarDays size={17} /> {t('ctaBookSession')}</Link> : !isSelf && mentor.isAcceptingMentees ? <div className={styles.requestBeforeBooking}><p>{t('tabs.sessionRequiresMentorship')}</p><RequestMentorshipModal mentorProfileId={mentor.id} mentorUserId={mentor.userId} mentorDisplayName={displayName} topicOptions={skills.map((skill) => ({ id: skill.skill.id, name: skill.skill.name }))} isAuthenticated hasMenteeProfile={Boolean(mentee)} /></div> : null}</Section>}
        {tab === 'reviews' && <Section title={t('sections.reviews')}><div className={styles.ratingSummary}><strong>{average ? average.toFixed(1) : '—'}</strong><span><span className={styles.stars}>{'★'.repeat(Math.round(average ?? 0))}{'☆'.repeat(5 - Math.round(average ?? 0))}</span><small>{t('header.ratingCount', { count: reviewCount })}</small></span></div>{reviews.length === 0 ? <p className={styles.muted}>{t('sections.reviewsEmpty')}</p> : <div className={styles.reviewList}>{reviews.map((review) => <article className={styles.review} key={review.id}><div className={styles.reviewTop}><strong>{fullName(review.author)}</strong><span className={styles.stars}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span></div>{review.comment && <p>{review.comment}</p>}</article>)}</div>}</Section>}
        {tab === 'availability' && <Section title={t('sections.availability')}><p className={styles.muted}>{t('tabs.availabilityIntro')}</p>{slots.length ? <div className={styles.slotGrid}>{slots.map((slot) => <div className={styles.slot} key={slot.startUtc.toISOString()}><CalendarDays size={17} /><span><strong>{fmtDateTimeWithWeekday(slot.startUtc, { timeZone: mentor.timezone, locale })}</strong><small>{mentor.timezone}</small></span></div>)}</div> : <div className={styles.noSlots}>{t('tabs.noSlots')}</div>}{activeMentorship && slots.length > 0 && <Link className={styles.primary} href={`/mentora/dashboard/sessions/new?mentorshipId=${activeMentorship.id}`}><CalendarDays size={17} /> {t('ctaBookSession')}</Link>}{!activeMentorship && !isSelf && <p className={styles.muted}>{t('tabs.requestBeforeBooking')}</p>}</Section>}
        {tab === 'verification' && <Section title={t('tabs.verificationTitle')}><div className={styles.verifiedPanel}><ShieldCheck size={25} /><div><strong>{t('verification.verified')}</strong><p>{t('tabs.verificationIntro')}</p></div></div><ul className={styles.checkList}><li><Check size={16} /> {t('tabs.identityChecked')}</li><li><Check size={16} /> {t('tabs.experiencePublished')}</li><li><Check size={16} /> {t('tabs.profileVisible')}</li></ul></Section>}
      </section>
      <aside className={styles.side}>
        <div className={styles.sideCard}><h2>{t('tabs.quickFacts')}</h2><dl className={styles.quickFacts}>
          <Detail label={t('header.languagesLabel')} value={mentor.languages.map((language) => language.toUpperCase()).join(', ')} />
          <Detail label={tTabs('responseTime')} value={tCard(`responseTime.${mentor.responseTime}`)} />
          <Detail label={t('tabs.sessionType')} value={mentor.supportedFormats.map(formatLabel).join(' · ') || t('details.remote')} />
          <Detail label={t('tabs.tools')} value={skills.slice(0, 4).map((skill) => skill.skill.name).join(', ') || '—'} />
          <Detail label={t('header.timezoneLabel')} value={mentor.timezone} />
          <Detail label={t('tabs.mentorSince')} value={fmtDate(mentor.createdAt, { timeZone: mentor.timezone, locale })} />
        </dl></div>
        {!isSelf && <div className={styles.bookingCard}><p className={styles.eyebrow}>{t('tabs.bookingEyebrow')}</p><h2>{activeMentorship ? t('tabs.bookingActiveTitle') : t('tabs.bookingTitle')}</h2><p>{activeMentorship ? t('tabs.bookingActiveCopy') : t('tabs.bookingCopy')}</p>{activeMentorship ? <Link className={styles.primary} href={`/mentora/dashboard/sessions/new?mentorshipId=${activeMentorship.id}`}>{t('ctaBookSession')} <span>→</span></Link> : mentor.isAcceptingMentees ? <RequestMentorshipModal mentorProfileId={mentor.id} mentorUserId={mentor.userId} mentorDisplayName={displayName} topicOptions={skills.map((skill) => ({ id: skill.skill.id, name: skill.skill.name }))} isAuthenticated hasMenteeProfile={Boolean(mentee)} /> : null}<small>{t('tabs.bookingNoPayment')}</small></div>}
      </aside>
    </div>
  </main></>;
}

function Section({ title, children }: { title: string; children: ReactNode }) { return <article className={styles.section}><h2>{title}</h2>{children}</article>; }
function SkillList({ skills, detailed = false }: { skills: Array<{ id: string; level: string; yearsOfPractice: number; skill: { name: string } }>; detailed?: boolean }) { return skills.length ? <div className={detailed ? styles.skillRows : styles.skillList}>{skills.map((item) => <div className={detailed ? styles.skillRow : styles.skill} key={item.id}><strong>{item.skill.name}</strong>{detailed && <span>{item.level.toLowerCase()} · {item.yearsOfPractice} ans</span>}</div>)}</div> : <p className={styles.muted}>—</p>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className={styles.detail}><dt>{label}</dt><dd>{value}</dd></div>; }
