'use server';

import { z } from 'zod';
import { PreferredFormat, SkillCategory, type ResponseTime } from '@prisma/client';
import {
  type MatchResult,
  type MentorCandidate,
  type MenteeContext,
  rankMentors,
} from '@/lib/mentora/matching';
import { computeMentorBadges, isMentorAvailable, type MentorBadge } from '@/lib/mentora/badges';
import { normaliseQuery } from '@/lib/search/tsquery';
import {
  getCompletedSessionsByProfile,
  getMentorByUserId,
  getPublicMentorMetrics,
  getRecommendationSource,
  searchMentorProfiles,
} from '@/lib/mentora/services/discovery';
import { type ActionResult, errorResult, handleError, requireUser, successResult } from './_helpers';

// ─────────────── Types ────────────────────────────────────────────────────

export type MentorCardData = {
  mentorProfileId: string;
  userId: string;
  name: string | null;
  headline: string;
  photoUrl: string | null;
  yearsExperience: number;
  languages: string[];
  timezone: string;
  averageRating: number | null;
  reviewCount: number;
  topSkills: { id: string; name: string; slug: string }[];
  match?: MatchResult; // present when scoring applied
  responseTime: ResponseTime;
  completedSessions: number;
  activeMentorships: number;
  isAvailable: boolean;
  badges: MentorBadge[];
};

const filtersSchema = z.object({
  q: z.string().max(200).optional(),
  skillSlugs: z.array(z.string()).optional(),
  languages: z.array(z.string()).optional(),
  format: z.nativeEnum(PreferredFormat).optional(),
  minRating: z.number().min(1).max(5).optional(),
  minExperience: z.number().int().min(1).max(50).optional(),
  category: z.nativeEnum(SkillCategory).optional(),
  availableOnly: z.boolean().optional(),
  reactiveOnly: z.boolean().optional(),
  sort: z.enum(['relevance', 'recent']).optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(50).optional(),
});

export type DiscoverFilters = z.input<typeof filtersSchema>;

export async function discoverMentors(
  filters: DiscoverFilters = {},
): Promise<ActionResult<{ items: MentorCardData[]; total: number; page: number; pageSize: number }>> {
  try {
    const parsed = filtersSchema.safeParse(filters);
    if (!parsed.success) return errorResult('invalidInput');
    const page = parsed.data.page ?? 1;
    const pageSize = parsed.data.pageSize ?? 12;
    const tsq = parsed.data.q ? normaliseQuery(parsed.data.q) : null;
    if (parsed.data.q && !tsq) return successResult({ items: [], total: 0, page, pageSize });

    const result = await searchMentorProfiles({
      ...parsed.data,
      tsq,
      sortRecent: parsed.data.sort === 'recent',
      page,
      pageSize,
    });
    const metrics = await getPublicMentorMetrics(result.profiles.map((profile) => profile.id));
    const items: MentorCardData[] = result.profiles.map((profile) => {
      const activeMentorships = profile._count.mentorships;
      const completedSessions = metrics.completedByProfile.get(profile.id) ?? 0;
      return {
        mentorProfileId: profile.id,
        userId: profile.userId,
        name: profile.user.name ?? ([profile.user.firstName, profile.user.lastName].filter(Boolean).join(' ') || null),
        headline: profile.headline,
        photoUrl: profile.photoUrl,
        yearsExperience: profile.yearsExperience,
        languages: profile.languages,
        timezone: profile.timezone,
        averageRating: metrics.averageByProfile.get(profile.id) ?? null,
        reviewCount: metrics.reviewCountByProfile.get(profile.id) ?? 0,
        topSkills: profile.skills.map((skill) => ({ id: skill.skill.id, name: skill.skill.name, slug: skill.skill.slug })),
        responseTime: profile.responseTime,
        completedSessions,
        activeMentorships,
        isAvailable: isMentorAvailable({
          isAcceptingMentees: profile.isAcceptingMentees,
          activeMentorships,
          maxConcurrentMentees: profile.maxConcurrentMentees,
        }),
        badges: computeMentorBadges({ responseTime: profile.responseTime, completedSessions, activeMentorships }),
      };
    });
    return successResult({ items, total: result.total, page, pageSize });
  } catch (err) {
    return handleError(err);
  }
}
// ─────────────── Recommend for current mentee ─────────────────────────────

export async function recommendMentorsForMe(): Promise<ActionResult<MentorCardData[]>> {
  try {
    const ctx = await requireUser();
    const source = await getRecommendationSource(ctx.userId);
    if (!source) return errorResult('profileIncomplete');
    const { mentee, candidates, reviews, sessions30d } = source;

    // Compute supporting metrics (averageRating, reviewCount, sessionsLast30d)
    const mentorshipToProfile = new Map<string, string>();
    for (const c of candidates) for (const m of c.mentorships) mentorshipToProfile.set(m.id, c.id);

    const ratingByProfile = new Map<string, { sum: number; n: number }>();
    for (const r of reviews) {
      const pid = mentorshipToProfile.get(r.mentorshipId);
      if (!pid) continue;
      const cur = ratingByProfile.get(pid) ?? { sum: 0, n: 0 };
      cur.sum += r.rating;
      cur.n += 1;
      ratingByProfile.set(pid, cur);
    }
    const sessionsByProfile = new Map<string, number>();
    for (const s of sessions30d) {
      const pid = mentorshipToProfile.get(s.mentorshipId);
      if (!pid) continue;
      sessionsByProfile.set(pid, (sessionsByProfile.get(pid) ?? 0) + 1);
    }

    const menteeCtx: MenteeContext = {
      menteeId: mentee.id,
      level: mentee.level,
      languages: mentee.languages,
      timezone: mentee.timezone,
      goalSkillIds: mentee.goalSkills.map((g) => g.skillId),
    };

    const candidateInputs: MentorCandidate[] = candidates.map((c) => {
      const ratingAgg = ratingByProfile.get(c.id);
      const activeCount = c.mentorships.filter((m) => m.status === 'ACTIVE').length;
      const alreadyMentoring = c.mentorships.some(
        (m) => m.menteeProfileId === mentee.id && (m.status === 'ACTIVE' || m.status === 'PAUSED'),
      );
      return {
        mentorProfileId: c.id,
        userId: c.userId,
        yearsExperience: c.yearsExperience,
        languages: c.languages,
        timezone: c.timezone,
        responseTime: c.responseTime,
        status: c.status,
        isAcceptingMentees: c.isAcceptingMentees,
        maxConcurrentMentees: c.maxConcurrentMentees,
        activeMenteeCount: activeCount,
        publishedAt: c.publishedAt,
        averageRating: ratingAgg && ratingAgg.n > 0 ? ratingAgg.sum / ratingAgg.n : null,
        reviewCount: ratingAgg?.n ?? 0,
        sessionsLast30d: sessionsByProfile.get(c.id) ?? 0,
        skills: c.skills.map((ms) => ({
          skillId: ms.skillId,
          level: ms.level,
          isFeatured: ms.isFeatured,
        })),
        alreadyMentoringMentee: alreadyMentoring,
      };
    });

    const ranked = rankMentors(menteeCtx, candidateInputs, { limit: 20 });
    const completedByProfile = await getCompletedSessionsByProfile(mentorshipToProfile);

    const profileById = new Map(candidates.map((c) => [c.id, c]));
    const items: MentorCardData[] = ranked.map((r) => {
      const p = profileById.get(r.mentorProfileId)!;
      const ratingAgg = ratingByProfile.get(p.id);
      const activeMentorships = p.mentorships.filter((m) => m.status === 'ACTIVE').length;
      const completedSessions = completedByProfile.get(p.id) ?? 0;
      return {
        mentorProfileId: p.id,
        userId: p.userId,
        name:
          p.user.name ?? ([p.user.firstName, p.user.lastName].filter(Boolean).join(' ') || null),
        headline: p.headline,
        photoUrl: p.photoUrl,
        yearsExperience: p.yearsExperience,
        languages: p.languages,
        timezone: p.timezone,
        averageRating: ratingAgg && ratingAgg.n > 0 ? ratingAgg.sum / ratingAgg.n : null,
        reviewCount: ratingAgg?.n ?? 0,
        topSkills: p.skills
          .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
          .slice(0, 5)
          .map((ms) => ({ id: ms.skill.id, name: ms.skill.name, slug: ms.skill.slug })),
        match: r,
        responseTime: p.responseTime,
        completedSessions,
        activeMentorships,
        isAvailable: isMentorAvailable({
          isAcceptingMentees: p.isAcceptingMentees,
          activeMentorships,
          maxConcurrentMentees: p.maxConcurrentMentees,
        }),
        badges: computeMentorBadges({
          responseTime: p.responseTime,
          completedSessions,
          activeMentorships,
          matchScore: r.total,
        }),
      };
    });
    return successResult(items);
  } catch (err) {
    return handleError(err);
  }
}

// ─────────────── Get mentor by slug (=userId v1) ──────────────────────────

export async function getMentorBySlug(slug: string) {
  return getMentorByUserId(slug);
}
