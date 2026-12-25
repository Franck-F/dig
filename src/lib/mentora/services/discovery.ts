import 'server-only';

import { PreferredFormat, Prisma, SkillCategory } from '@prisma/client';
import { prisma } from '@/lib/prisma';

const profileInclude = {
  user: { select: { id: true, name: true, firstName: true, lastName: true } },
  skills: {
    include: { skill: true },
    orderBy: [{ isFeatured: 'desc' as const }],
    take: 5,
  },
  _count: { select: { mentorships: { where: { status: 'ACTIVE' as const } } } },
} satisfies Prisma.MentorProfileInclude;

export type DiscoveryFilters = {
  q?: string;
  tsq: string | null;
  skillSlugs?: string[];
  languages?: string[];
  format?: PreferredFormat;
  minRating?: number;
  minExperience?: number;
  category?: SkillCategory;
  availableOnly?: boolean;
  reactiveOnly?: boolean;
  sortRecent: boolean;
  page: number;
  pageSize: number;
};

export async function searchMentorProfiles(input: DiscoveryFilters) {
  const where: Prisma.MentorProfileWhereInput = {
    status: 'ACTIVE',
    isAcceptingMentees: true,
    deletedAt: null,
  };
  if (input.languages?.length) where.languages = { hasSome: input.languages };
  if (input.format) where.supportedFormats = { has: input.format };
  if (input.minExperience) where.yearsExperience = { gte: input.minExperience };
  const and: Prisma.MentorProfileWhereInput[] = [];
  if (input.skillSlugs?.length) {
    and.push({ skills: { some: { skill: { slug: { in: input.skillSlugs } } } } });
  }
  if (input.category) and.push({ skills: { some: { skill: { category: input.category } } } });
  if (and.length) where.AND = and;
  if (input.reactiveOnly) where.responseTime = { in: ['WITHIN_HOUR', 'WITHIN_DAY'] };

  let rankedIds: string[] | null = null;
  let totalForQuery: number | null = null;
  if (input.tsq || input.sortRecent || input.minRating || input.format || input.availableOnly) {
    const langOverlap = input.languages?.length
      ? Prisma.sql`AND mp."languages" && ${input.languages}::text[]`
      : Prisma.empty;
    const skillJoin = input.skillSlugs?.length
      ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM "MentorSkill" ms JOIN "Skill" s ON s.id = ms."skillId"
          WHERE ms."mentorProfileId" = mp.id AND s.slug = ANY(${input.skillSlugs}::text[])
        )`
      : Prisma.empty;
    const categoryJoin = input.category
      ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM "MentorSkill" ms JOIN "Skill" s ON s.id = ms."skillId"
          WHERE ms."mentorProfileId" = mp.id AND s.category = ${input.category}::"SkillCategory"
        )`
      : Prisma.empty;
    const reactiveFilter = input.reactiveOnly
      ? Prisma.sql`AND mp."responseTime" IN ('WITHIN_HOUR', 'WITHIN_DAY')`
      : Prisma.empty;
    const formatFilter = input.format
      ? Prisma.sql`AND ${input.format}::"PreferredFormat" = ANY(mp."supportedFormats")`
      : Prisma.empty;
    const tsFilter = input.tsq
      ? Prisma.sql`AND mp."searchTsv" @@ to_tsquery('french', ${input.tsq})`
      : Prisma.empty;
    const ratingFilter = input.minRating
      ? Prisma.sql`AND mp.id IN (
          SELECT ms."mentorProfileId" FROM "Mentorship" ms JOIN "Review" r ON r."mentorshipId" = ms.id
          WHERE r."isPublic" = true GROUP BY ms."mentorProfileId"
          HAVING AVG(r.rating)::float >= ${input.minRating}
        )`
      : Prisma.empty;
    const experienceFilter = input.minExperience
      ? Prisma.sql`AND mp."yearsExperience" >= ${input.minExperience}`
      : Prisma.empty;
    const availabilityFilter = input.availableOnly
      ? Prisma.sql`AND mp."maxConcurrentMentees" > (
          SELECT COUNT(*) FROM "Mentorship" active_ms
          WHERE active_ms."mentorProfileId" = mp.id AND active_ms.status = 'ACTIVE'
        )`
      : Prisma.empty;
    const rankExpr = input.tsq
      ? Prisma.sql`ts_rank(mp."searchTsv", to_tsquery('french', ${input.tsq}))`
      : Prisma.sql`0`;
    const orderBy = input.sortRecent
      ? Prisma.sql`ORDER BY
          CASE
            WHEN u."lastLoginAt" >= NOW() - INTERVAL '7 days' THEN 0
            WHEN u."lastLoginAt" >= NOW() - INTERVAL '30 days' THEN 1
            ELSE 2
          END ASC, rank DESC, mp."publishedAt" DESC NULLS LAST`
      : Prisma.sql`ORDER BY rank DESC, mp."publishedAt" DESC NULLS LAST`;
    const offset = (input.page - 1) * input.pageSize;
    const [countRow, idRows] = await Promise.all([
      prisma.$queryRaw<Array<{ total: bigint }>>`
        SELECT COUNT(*)::bigint AS total FROM "MentorProfile" mp
        WHERE mp.status = 'ACTIVE' AND mp."isAcceptingMentees" = true AND mp."deletedAt" IS NULL
          ${tsFilter} ${langOverlap} ${skillJoin} ${categoryJoin} ${reactiveFilter} ${formatFilter} ${ratingFilter} ${experienceFilter} ${availabilityFilter}`,
      prisma.$queryRaw<Array<{ id: string; rank: number }>>`
        SELECT mp.id, ${rankExpr} AS rank FROM "MentorProfile" mp
        JOIN "User" u ON u.id = mp."userId"
        WHERE mp.status = 'ACTIVE' AND mp."isAcceptingMentees" = true AND mp."deletedAt" IS NULL
          ${tsFilter} ${langOverlap} ${skillJoin} ${categoryJoin} ${reactiveFilter} ${formatFilter} ${ratingFilter} ${experienceFilter} ${availabilityFilter}
        ${orderBy} LIMIT ${input.pageSize} OFFSET ${offset}`,
    ]);
    totalForQuery = Number(countRow[0]?.total ?? 0);
    rankedIds = idRows.map((row) => row.id);
  }

  let total: number;
  let profiles: Prisma.MentorProfileGetPayload<{ include: typeof profileInclude }>[];
  if (rankedIds === null) {
    const [count, rows] = await Promise.all([
      prisma.mentorProfile.count({ where }),
      prisma.mentorProfile.findMany({
        where,
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
        orderBy: [{ publishedAt: 'desc' }],
        include: profileInclude,
      }),
    ]);
    total = count;
    profiles = rows;
  } else {
    total = totalForQuery ?? 0;
    if (!rankedIds.length) profiles = [];
    else {
      const fetched = await prisma.mentorProfile.findMany({ where: { id: { in: rankedIds } }, include: profileInclude });
      const order = new Map(rankedIds.map((id, index) => [id, index]));
      fetched.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      profiles = fetched;
    }
  }
  return { total, profiles };
}

export async function getPublicMentorMetrics(profileIds: string[]) {
  if (!profileIds.length) return { averageByProfile: new Map<string, number>(), reviewCountByProfile: new Map<string, number>(), completedByProfile: new Map<string, number>() };
  const [ratings, mentorships] = await Promise.all([
    prisma.review.groupBy({
      by: ['mentorshipId'],
      where: { isPublic: true, mentorship: { mentorProfileId: { in: profileIds } } },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.mentorship.findMany({ where: { mentorProfileId: { in: profileIds } }, select: { id: true, mentorProfileId: true } }),
  ]);
  const profileByMentorship = new Map(mentorships.map((row) => [row.id, row.mentorProfileId]));
  const sums = new Map<string, { sum: number; count: number }>();
  for (const rating of ratings) {
    const profileId = profileByMentorship.get(rating.mentorshipId);
    if (!profileId) continue;
    const current = sums.get(profileId) ?? { sum: 0, count: 0 };
    const count = rating._count._all;
    current.sum += (rating._avg.rating ?? 0) * count;
    current.count += count;
    sums.set(profileId, current);
  }
  const completedByProfile = await getCompletedSessionsByProfile(profileByMentorship);
  return {
    averageByProfile: new Map([...sums].map(([id, value]) => [id, value.count ? value.sum / value.count : 0])),
    reviewCountByProfile: new Map([...sums].map(([id, value]) => [id, value.count])),
    completedByProfile,
  };
}

export async function getCompletedSessionsByProfile(mentorshipToProfile: Map<string, string>) {
  const counts = new Map<string, number>();
  if (!mentorshipToProfile.size) return counts;
  const rows = await prisma.session.groupBy({
    by: ['mentorshipId'],
    where: { status: 'COMPLETED', mentorshipId: { in: [...mentorshipToProfile.keys()] } },
    _count: { _all: true },
  });
  for (const row of rows) {
    const profileId = mentorshipToProfile.get(row.mentorshipId);
    if (profileId) counts.set(profileId, (counts.get(profileId) ?? 0) + row._count._all);
  }
  return counts;
}

export async function getRecommendationSource(userId: string) {
  const mentee = await prisma.menteeProfile.findUnique({
    where: { userId },
    include: { goalSkills: { orderBy: { priority: 'asc' } } },
  });
  if (!mentee) return null;
  const candidates = await prisma.mentorProfile.findMany({
    where: { status: 'ACTIVE', isAcceptingMentees: true },
    include: {
      user: { select: { id: true, name: true, firstName: true, lastName: true } },
      skills: { include: { skill: true } },
      mentorships: { select: { id: true, status: true, menteeProfileId: true } },
    },
    take: 200,
  });
  const profileIds = candidates.map((candidate) => candidate.id);
  const since = new Date(Date.now() - 30 * 86400 * 1000);
  const [reviews, sessions30d] = await Promise.all([
    prisma.review.findMany({
      where: { isPublic: true, mentorship: { mentorProfileId: { in: profileIds } } },
      select: { rating: true, mentorshipId: true },
    }),
    prisma.session.findMany({
      where: {
        mentorship: { mentorProfileId: { in: profileIds } },
        status: { in: ['COMPLETED', 'IN_PROGRESS', 'SCHEDULED'] },
        scheduledAt: { gte: since },
      },
      select: { mentorshipId: true },
    }),
  ]);
  return { mentee, candidates, reviews, sessions30d };
}

export async function getMentorByUserId(userId: string) {
  return prisma.mentorProfile.findFirst({
    where: { userId, status: 'ACTIVE' },
    include: {
      user: { select: { id: true, name: true, firstName: true, lastName: true, image: true } },
      skills: { include: { skill: true } },
      rules: true,
    },
  });
}
