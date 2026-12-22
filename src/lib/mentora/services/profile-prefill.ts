import 'server-only';
import { prisma } from '@/lib/prisma';

export async function mentorProfilePrefill(userId: string) {
  return prisma.mentorProfile.findUnique({
    where: { userId },
    include: { skills: { include: { skill: true } } },
  });
}

export async function menteeProfilePrefill(userId: string) {
  const row = await prisma.menteeProfile.findUnique({
    where: { userId },
    include: { goalSkills: { include: { skill: true } } },
  });
  if (!row) return null;
  return {
    goals: row.goals,
    level: row.level,
    preferredFormat: row.preferredFormat,
    languages: row.languages,
    timezone: row.timezone,
    location: row.location,
    currentChallenges: row.currentChallenges,
    discoveredVia: row.discoveredVia,
    goalSkillSlugs: row.goalSkills.map((goal) => goal.skill.slug),
    photoUrl: row.photoUrl,
  };
}
