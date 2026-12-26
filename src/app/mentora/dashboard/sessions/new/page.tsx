import Link from 'next/link';
import Image from 'next/image';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { BadgeCheck, CalendarDays, Clock3, MapPin, Video } from '@/components/icons';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getAvailableSlots } from '@/lib/mentora/scheduling';
import { getViewerFormat } from '@/lib/mentora/viewer-format';
import SlotPicker from './SlotPicker';
import styles from './reservation.module.css';

/**
 * "Schedule a session" page.
 *
 * Two-pane layout:
 *  Left  — list of the user's ACTIVE mentorships, click to select.
 *  Right — slot picker for the chosen mentorship (server-rendered list of
 *           availability windows over the next 14 days).
 *
 * Selection is propagated via the `mentorshipId` query string. Default
 * duration is 45 min (matches Prisma `Session.durationMinutes` default).
 */
export default async function NewSessionPage({
  searchParams,
}: {
  searchParams: Promise<{ mentorshipId?: string; mentorProfileId?: string; duration?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/sessions/new');

  const t = await getTranslations('mentora.sessions.new');

  const sp = await searchParams;
  const userId = session.user.id;
  const durationMinutes = clampDuration(parseInt(sp.duration ?? '45', 10) || 45);

  // Single round-trip: pull active mentorships AND the viewer's role
  // profiles so the empty-state copy can speak to "no active mentees"
  // (mentor) vs "no mentor yet" (mentee). Without this we'd default to
  // a generic "rien à afficher" which the user flagged as confusing.
  const [mentorships, viewer, format] = await Promise.all([
    prisma.mentorship.findMany({
      where: {
        status: 'ACTIVE',
        OR: [
          { mentorProfile: { userId } },
          { menteeProfile: { userId } },
        ],
      },
      include: {
        mentorProfile: { include: { user: true } },
        menteeProfile: { include: { user: true } },
      },
      orderBy: { startedAt: 'desc' },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        mentorProfile: { select: { id: true } },
        menteeProfile: { select: { id: true } },
      },
    }),
    getViewerFormat(userId),
  ]);

  const viewerIsMentor = Boolean(viewer?.mentorProfile);

  if (sp.mentorProfileId) {
    const mentor = await prisma.mentorProfile.findUnique({
      where: { id: sp.mentorProfileId },
      select: { id: true, userId: true, status: true, isAcceptingMentees: true, timezone: true, headline: true, yearsExperience: true, location: true, photoUrl: true, supportedFormats: true, user: { select: { name: true, firstName: true, lastName: true } } },
    });
    if (!mentor || mentor.status !== 'ACTIVE' || !mentor.isAcceptingMentees || mentor.userId === userId) redirect('/mentora/discover');
    const mentorName = mentor.user.name ?? ([mentor.user.firstName, mentor.user.lastName].filter(Boolean).join(' ').trim() || t('noMentorshipsMentee'));
    if (!viewer?.menteeProfile) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="dz-card" style={{ padding: 24 }}>
            <h1 className="dz-h2" style={{ fontSize: 24 }}>{t('title')}</h1>
            <p className="dz-body" style={{ marginTop: 6 }}>{t('subtitle')}</p>
          </div>
          <div className="dz-card" style={{ padding: 32, textAlign: 'center' }}>
            <h2 style={{ marginTop: 0 }}>{t('menteeProfileRequired')}</h2>
            <p className="dz-body">{t('menteeProfileRequiredBody')}</p>
            <Link className="dz-btn dz-btn-primary" href="/mentora/onboarding">{t('menteeProfileRequiredCta')}</Link>
          </div>
        </div>
      );
    }
    const [rules, exceptions, bookedSessions] = await Promise.all([
      prisma.availabilityRule.findMany({ where: { mentorProfileId: mentor.id } }),
      prisma.availabilityException.findMany({ where: { mentorProfileId: mentor.id } }),
      prisma.session.findMany({ where: { mentorProfileId: mentor.id, status: 'SCHEDULED', scheduledAt: { lt: new Date(Date.now() + 14 * 86400_000) }, endsAt: { gt: new Date() } }, select: { scheduledAt: true, durationMinutes: true } }),
    ]);
    const slots = getAvailableSlots({
      mentorTimezone: mentor.timezone,
      rules,
      exceptions,
      bookedSessions,
      fromUtc: new Date(),
      toUtc: new Date(Date.now() + 14 * 86400_000),
      durationMinutes,
      slotStepMinutes: 15,
      minNoticeHours: 1,
    }).map((slot) => ({ startsAt: slot.startUtc.toISOString(), endsAt: slot.endUtc.toISOString() }));

    return (
      <main className={styles.page}>
        <Link className={styles.back} href={`/mentora/${mentor.userId}`}>← {t('backToMentor')}</Link>
        <header className={styles.heading}>
          <div><p>{t('reservationEyebrow')}</p><h1>{t('title')}</h1><span>{t('reserveWithMentor', { name: mentorName })}</span></div>
          <div className={styles.secure}><BadgeCheck size={17} />{t('reservationNoPayment')}</div>
        </header>
        <div className={styles.layout}>
          <aside className={styles.mentorCard}>
            <div className={styles.mentorIdentity}>
              <span className={styles.avatar}>
                {mentor.photoUrl ? <Image src={mentor.photoUrl} alt="" fill sizes="76px" unoptimized /> : mentorName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
              </span>
              <div><span className={styles.verified}><BadgeCheck size={14} />{t('verifiedMentor')}</span><h2>{mentorName}</h2><p>{mentor.headline}</p></div>
            </div>
            <dl className={styles.facts}>
              <div><dt><Clock3 size={15} />{t('mentorExperience')}</dt><dd>{t('yearsExperience', { years: mentor.yearsExperience })}</dd></div>
              {mentor.location && <div><dt><MapPin size={15} />{t('mentorLocation')}</dt><dd>{mentor.location}</dd></div>}
              <div><dt><Video size={15} />{t('formatLabel')}</dt><dd>{mentor.supportedFormats.map((item) => item === 'REMOTE' ? t('formatRemote') : item === 'IN_PERSON' ? t('formatInPerson') : t('formatHybrid')).join(' · ')}</dd></div>
            </dl>
            <div className={styles.bookingNote}><CalendarDays size={17} /><span>{t('reservationNote')}</span></div>
          </aside>
          <section className={styles.booking} aria-label={t('slotsTitle')}>
            <div className={styles.bookingHeading}><span>1</span><div><h2>{t('chooseSlotTitle')}</h2><p>{t('chooseSlotBody')}</p></div></div>
            <SlotPicker mentorProfileId={mentor.id} durationMinutes={durationMinutes} slots={slots} iAmMentor={false} viewerFormat={format} allowedFormats={[
              ...(mentor.supportedFormats.some((item) => item === 'REMOTE' || item === 'HYBRID') ? ['REMOTE_VIDEO' as const, 'PHONE' as const] : []),
              ...(mentor.supportedFormats.some((item) => item === 'IN_PERSON' || item === 'HYBRID') ? ['IN_PERSON' as const] : []),
            ]} />
          </section>
        </div>
      </main>
    );
  }

  const selectedId = sp.mentorshipId ?? mentorships[0]?.id ?? null;
  const selected = mentorships.find((m) => m.id === selectedId) ?? null;
  const iAmMentor = selected ? selected.mentorProfile.userId === userId : false;

  let slots: { startsAt: string; endsAt: string }[] = [];
  if (selected) {
    try {
      const now = new Date();
      const toUtc = new Date(now.getTime() + 14 * 86400_000);
      const [rules, exceptions, bookedSessions] = await Promise.all([
        prisma.availabilityRule.findMany({ where: { mentorProfileId: selected.mentorProfileId } }),
        prisma.availabilityException.findMany({ where: { mentorProfileId: selected.mentorProfileId } }),
        prisma.session.findMany({
          where: { mentorProfileId: selected.mentorProfileId, status: 'SCHEDULED', scheduledAt: { lt: toUtc }, endsAt: { gt: now } },
          select: { scheduledAt: true, durationMinutes: true },
        }),
      ]);
      const available = getAvailableSlots({
        mentorTimezone: selected.mentorProfile.timezone,
        rules,
        exceptions,
        bookedSessions,
        fromUtc: now,
        toUtc,
        durationMinutes,
        slotStepMinutes: 15,
        minNoticeHours: 1,
      });
      slots = available.map((slot) => ({ startsAt: slot.startUtc.toISOString(), endsAt: slot.endUtc.toISOString() }));
    } catch {
      slots = [];
    }
  }

  // ── Zero-mentorship empty state ──────────────────────────────────────
  // Replaces the previous two-pane "Rien à afficher" + "Sélectionnez un
  // mentorat" split (which said different things about the same situation
  // and didn't suggest a next step). One focused message, role-adapted,
  // with a CTA to the page that unblocks the user.
  if (mentorships.length === 0) {
    const headline = viewerIsMentor
      ? t('noMentorshipsMentor')
      : t('noMentorshipsMentee');
    const sub = viewerIsMentor
      ? t('noMentorshipsMentorSub')
      : t('noMentorshipsMenteeSub');
    const ctaHref = viewerIsMentor
      ? '/mentora/dashboard/requests'
      : '/mentora/discover';
    const ctaLabel = viewerIsMentor
      ? t('noMentorshipsMentorCta')
      : t('noMentorshipsMenteeCta');

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div className="dz-card" style={{ padding: 24 }}>
          <h1 className="dz-h2" style={{ fontSize: 24 }}>
            {t('title')}
          </h1>
          <p className="dz-body" style={{ marginTop: 6 }}>
            {t('subtitle')}
          </p>
        </div>
        <div
          className="dz-card"
          style={{
            padding: '48px 24px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 14,
          }}
        >
          <div
            aria-hidden
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: 'rgba(59,53,172,0.10)',
              border: '1px solid rgba(59,53,172,0.18)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 26,
              color: 'var(--brand-violet-action)',
            }}
          >
            ✦
          </div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: '#1a1f3a' }}>
            {headline}
          </h2>
          <p
            className="dz-small"
            style={{ margin: 0, fontSize: 13, maxWidth: 420, lineHeight: 1.55 }}
          >
            {sub}
          </p>
          <Link
            href={ctaHref}
            style={{
              marginTop: 6,
              padding: '10px 18px',
              borderRadius: 10,
              background: "var(--brand-violet-action)",
              color: 'white',
              fontSize: 13,
              fontWeight: 700,
              textDecoration: 'none',
              boxShadow: '0 8px 18px rgba(115,1,255,0.25)',
            }}
          >
            {ctaLabel}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="dz-card" style={{ padding: 24 }}>
        <h1 className="dz-h2" style={{ fontSize: 24 }}>{t('title')}</h1>
        <p className="dz-body" style={{ marginTop: 6 }}>{t('subtitle')}</p>
      </div>

      <div
        className="dz-new-session-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 280px) minmax(0, 1fr)',
          gap: 16,
        }}
      >
        {/* Mentorship picker */}
        <aside className="dz-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <strong style={{ fontSize: 13 }}>{t('mentorshipLabel')}</strong>
          {mentorships.map((m) => {
            const iAmMentor = m.mentorProfile.userId === userId;
            const otherUser = iAmMentor ? m.menteeProfile.user : m.mentorProfile.user;
            const otherName =
              otherUser.name ??
              ([otherUser.firstName, otherUser.lastName].filter(Boolean).join(' ').trim() ||
                otherUser.email);
            const active = selectedId === m.id;
            return (
              <Link
                key={m.id}
                href={`/mentora/dashboard/sessions/new?mentorshipId=${m.id}&duration=${durationMinutes}`}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: active ? 'rgba(115,1,255,0.10)' : 'transparent',
                  color: active ? '#7301FF' : 'inherit',
                  fontWeight: active ? 700 : 500,
                  textDecoration: 'none',
                  fontSize: 14,
                }}
              >
                {otherName}
              </Link>
            );
          })}
        </aside>

        {/* Slots */}
        <section className="dz-card" style={{ padding: 24 }}>
          {!selected ? (
            <p className="dz-body" style={{ margin: 0 }}>
              {t('mentorshipMissing')}
            </p>
          ) : (
            <SlotPicker
              mentorshipId={selected.id}
              durationMinutes={durationMinutes}
              slots={slots}
              iAmMentor={iAmMentor}
              viewerFormat={format}
            />
          )}
        </section>
      </div>
      <style>{`
        @media (max-width: 760px) {
          .dz-new-session-grid { grid-template-columns: minmax(0, 1fr) !important; }
        }
      `}</style>
    </div>
  );
}

function clampDuration(d: number) {
  if (![30, 45, 60, 90].includes(d)) return 45;
  return d;
}
