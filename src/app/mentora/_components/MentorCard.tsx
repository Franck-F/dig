import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ResponseTime } from '@prisma/client';
import { AppShellIcon, type AppShellIconName } from '@/components/icons';

import type { MentorBadge } from '@/lib/mentora/badges';

import WhyMatchTooltip, { type MatchBreakdown } from './WhyMatchTooltip';

/**
 * Minimal mentor shape consumed by the public preview card. Mirrors the
 * fields produced by `discoverMentors` (`MentorCardData` from
 * `@/lib/actions/mentora/discovery`) but accepts arbitrary providers so the
 * landing page can adapt other shapes without coupling.
 */
export type MentorCardData = {
  mentorProfileId: string;
  userId: string;
  name: string | null;
  headline: string;
  photoUrl: string | null;
  yearsExperience: number;
  languages: string[];
  averageRating: number | null;
  reviewCount: number;
  topSkills: { id: string; name: string; slug?: string }[];
  responseTime?: ResponseTime;
  /** Absent for providers that don't compute capacity (e.g. landing shapes). */
  isAvailable?: boolean;
  badges?: MentorBadge[];
};

const BADGE_STYLE: Record<MentorBadge, { icon: AppShellIconName; className: string }> = {
  engaged: { icon: 'badge', className: 'dz-mentor-badge--engaged' },
  reactive: { icon: 'zap', className: 'dz-mentor-badge--reactive' },
  complementary: { icon: 'sparkles', className: 'dz-mentor-badge--complementary' },
};

type Props = {
  mentor: MentorCardData;
  breakdown?: MatchBreakdown;
  matchScore?: number;
  variant?: 'compact' | 'full';
};

const palettes = ['var(--brand-violet-action)', 'var(--brand-navy-light)', 'var(--brand-navy)'] as const;

function avatarColors(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return palettes[h % palettes.length];
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default async function MentorCard({
  mentor,
  breakdown,
  matchScore,
  variant = 'full',
}: Props) {
  const t = await getTranslations('mentora.discover.card');
  const tBadges = await getTranslations('mentora.badges');
  const badges = (mentor.badges ?? []).slice(0, 2);
  const avatarColor = avatarColors(mentor.userId);
  const displayName = mentor.name ?? 'Mentor';
  const responseLabel = mentor.responseTime ? t(`responseTime.${mentor.responseTime}`) : null;
  const profileUrl = `/mentora/${mentor.userId}`;

  return (
    <article
      className="dz-card"
      style={{
        padding: 22,
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        position: 'relative',
        minWidth: 0,
      }}
    >
      {/* In the flow (not absolute) so it never overlaps the name on the
          narrow 3-up home grid. */}
      {typeof matchScore === 'number' && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 4,
            marginBottom: -6,
          }}
        >
          <span className="dz-chip" style={{ fontSize: 11 }}>
            {t('matchScore', { score: Math.round(matchScore) })}
          </span>
          {breakdown && <WhyMatchTooltip breakdown={breakdown} />}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        {mentor.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={mentor.photoUrl}
            alt=""
            width={56}
            height={56}
            style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover' }}
          />
        ) : (
          <div
            aria-hidden
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: avatarColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              fontWeight: 700,
              fontSize: 18,
            }}
          >
            {initials(displayName)}
          </div>
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 16 }}>{displayName}</div>
          <div
            className="dz-small"
            style={{
              marginTop: 2,
              overflow: 'hidden',
              // Two lines, then ellipsis. A single nowrap line made the card
              // as wide as the headline and pushed it off a phone screen.
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
            }}
            title={mentor.headline}
          >
            {mentor.headline}
          </div>
        </div>
      </div>

      {(typeof mentor.isAvailable === 'boolean' || badges.length > 0) && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {typeof mentor.isAvailable === 'boolean' && (
            <span className={`dz-mentor-badge ${mentor.isAvailable ? 'dz-mentor-badge--available' : 'dz-mentor-badge--full'}`}>
              <span className="dz-mentor-badge__dot" />
              {mentor.isAvailable ? tBadges('available') : tBadges('full')}
            </span>
          )}
          {badges.map((b) => (
            <span key={b} title={tBadges(`${b}Hint`)} className={`dz-mentor-badge ${BADGE_STYLE[b].className}`}>
              <AppShellIcon name={BADGE_STYLE[b].icon} size={13} /> {tBadges(b)}
            </span>
          ))}
        </div>
      )}

      {variant === 'full' && mentor.topSkills.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {mentor.topSkills.slice(0, 4).map((s) => (
            <span key={s.id} className="dz-chip" style={{ fontSize: 11 }}>
              {s.name}
            </span>
          ))}
        </div>
      )}

      <div
        className="dz-small"
        // Wrapping row rather than a 2-col grid: the global mobile rule
        // collapses inline grids to one column with 14px gaps, which turned
        // four short facts into a tall list.
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '4px 14px',
        }}
      >
        <span>{t('yearsLabel', { years: mentor.yearsExperience })}</span>
        <span>
          {mentor.reviewCount === 0
            ? t('noRating')
            : t('ratingLabel', {
                rating: (mentor.averageRating ?? 0).toFixed(1),
                count: mentor.reviewCount,
              })}
        </span>
        <span>
          {t('languagesLabel')}: {mentor.languages.join(', ').toUpperCase() || '—'}
        </span>
        {responseLabel && (
          <span>{t('responseLabel', { time: responseLabel })}</span>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
        <Link
          href={profileUrl}
          className="dz-btn dz-btn-primary dz-btn-sm"
          style={{ flex: 1, textAlign: 'center' }}
        >
          {t('viewProfile')}
        </Link>
      </div>
    </article>
  );
}
