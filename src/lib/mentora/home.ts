import type { AppShellIconName } from '@/components/icons';

/**
 * Pure helpers behind the Entourage-style Mentorat home (profile completion
 * bar, "Mes derniers messages"). Relative imports only for `node --test`.
 */

const PREVIEW_MAX = 90;
const MENTOR_BIO_MIN = 100;
const MENTEE_GOALS_MIN = 20;

export type GoFurtherTileKey = 'Events' | 'Discover' | 'Community' | 'Charter' | 'Join' | 'Trainings';

export type GoFurtherTile = {
  key: GoFurtherTileKey;
  icon: AppShellIconName;
  /** Plain link; absent for action tiles. */
  href?: string;
  action?: 'joinCommunity';
};

/**
 * "Pour aller plus loin" shortcuts. `/community/**` redirects members
 * without community access to `/app`, so Mentorat-only users get the
 * public events page and a join-community action instead.
 */
export function goFurtherTiles(role: 'mentee' | 'mentor', communityEnabled: boolean): GoFurtherTile[] {
  if (communityEnabled) {
    return role === 'mentee'
      ? [
          { key: 'Events', href: '/community/events', icon: 'calendar' },
          { key: 'Discover', href: '/mentora/discover', icon: 'compass' },
          { key: 'Charter', href: '/community/charte', icon: 'heart' },
        ]
      : [
          { key: 'Events', href: '/community/events', icon: 'calendar' },
          { key: 'Community', href: '/community', icon: 'messages' },
          { key: 'Charter', href: '/community/charte', icon: 'heart' },
        ];
  }
  return role === 'mentee'
    ? [
        { key: 'Events', href: '/events', icon: 'calendar' },
        { key: 'Discover', href: '/mentora/discover', icon: 'compass' },
        { key: 'Join', action: 'joinCommunity', icon: 'messages' },
      ]
    : [
        { key: 'Events', href: '/events', icon: 'calendar' },
        { key: 'Join', action: 'joinCommunity', icon: 'messages' },
        { key: 'Trainings', href: '/mentora/dashboard/resources', icon: 'book' },
      ];
}

/** Home row pointing a mentee at her pending sent requests; hidden at 0. */
export function sentRequestsSummary(count: number): { count: number; href: string } | null {
  return count > 0 ? { count, href: '/mentora/dashboard/requests?tab=sent' } : null;
}

/** Rows must already be sorted newest first; keeps one per mentorship. */
export function pickLatestThreads<T extends { mentorshipId: string }>(rows: readonly T[], limit: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    if (seen.has(row.mentorshipId)) continue;
    seen.add(row.mentorshipId);
    out.push(row);
    if (out.length === limit) break;
  }
  return out;
}

export function truncatePreview(body: string, max = PREVIEW_MAX): string {
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}

export function menteeCompletion(p: {
  goals: string;
  languages: string[];
  timezone: string;
  goalSkillsCount: number;
  location: string | null;
  currentChallenges: string | null;
}): number {
  const signals = [
    p.goals.trim().length >= MENTEE_GOALS_MIN,
    p.languages.length > 0,
    Boolean(p.timezone),
    p.goalSkillsCount > 0,
    Boolean(p.location || p.currentChallenges),
  ];
  return Math.round((signals.filter(Boolean).length / signals.length) * 100);
}

export function mentorCompletion(p: {
  headline: string;
  bio: string;
  photoUrl: string | null;
  linkedinUrl: string | null;
  languages: string[];
  skillsCount: number;
}): number {
  const signals = [
    p.headline.trim().length > 0,
    p.bio.trim().length >= MENTOR_BIO_MIN,
    Boolean(p.photoUrl),
    Boolean(p.linkedinUrl),
    p.languages.length > 0,
    p.skillsCount > 0,
  ];
  return Math.round((signals.filter(Boolean).length / signals.length) * 100);
}
