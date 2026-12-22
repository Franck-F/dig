import 'server-only';

import { PreferredFormat, Prisma, ResponseTime, SkillLevel } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { isMentorApplicationComplete } from '@/lib/mentora/mentor-application';

export class ProfileServiceError extends Error {
  readonly code: 'notFound' | 'profileExists' | 'profileIncomplete';

  constructor(code: ProfileServiceError['code']) {
    super(code);
    this.code = code;
    this.name = 'ProfileServiceError';
  }
}

export function findMentorProfile(userId: string) {
  return prisma.mentorProfile.findUnique({ where: { userId } });
}

export function createMentorProfile(userId: string, data: Omit<Prisma.MentorProfileUncheckedCreateInput, 'userId'>) {
  return prisma.mentorProfile.create({ data: { ...data, userId }, select: { id: true } });
}

export function updateMentorProfile(profileId: string, data: Prisma.MentorProfileUpdateInput) {
  return prisma.mentorProfile.update({
    where: { id: profileId },
    data,
    select: { id: true, status: true, userId: true },
  });
}

export async function submitMentorApplication(input: {
  userId: string;
  headline: string;
  bio: string;
  yearsExperience: number;
  timezone: string;
  languages: string[];
  supportedFormats: PreferredFormat[];
  photoUrl: string | null;
  linkedinUrl: string | null;
  maxConcurrentMentees: number;
  responseTime: ResponseTime;
  skillSlugs: string[];
  skillLevel: SkillLevel;
  slots: Array<{ dayOfWeek: number; startMinute: number; endMinute: number }>;
}) {
  const existing = await prisma.mentorProfile.findUnique({ where: { userId: input.userId }, select: { id: true } });
  if (existing) throw new ProfileServiceError('profileExists');

  const skills = input.skillSlugs.length
    ? await prisma.skill.findMany({ where: { slug: { in: input.skillSlugs } }, select: { id: true } })
    : [];
  const skillIds = skills.map((skill) => skill.id);
  const readyForReview = isMentorApplicationComplete({
    headline: input.headline,
    bio: input.bio,
    skillCount: skillIds.length,
    slotCount: input.slots.length,
  });

  return prisma.$transaction(async (tx) => {
    const profile = await tx.mentorProfile.create({
      data: {
        userId: input.userId,
        headline: input.headline,
        bio: input.bio,
        yearsExperience: input.yearsExperience,
        hourlyRate: null,
        timezone: input.timezone,
        location: null,
        photoUrl: input.photoUrl,
        linkedinUrl: input.linkedinUrl,
        languages: input.languages,
        supportedFormats: input.supportedFormats,
        maxConcurrentMentees: input.maxConcurrentMentees,
        responseTime: input.responseTime,
        status: readyForReview ? 'PENDING_REVIEW' : 'DRAFT',
      },
      select: { id: true },
    });
    if (skillIds.length) {
      await tx.mentorSkill.createMany({
        data: skillIds.map((skillId) => ({ mentorProfileId: profile.id, skillId, level: input.skillLevel })),
        skipDuplicates: true,
      });
    }
    if (input.slots.length) {
      await tx.availabilityRule.createMany({
        data: input.slots.map((slot) => ({ ...slot, mentorProfileId: profile.id, timezone: input.timezone })),
      });
    }
    return profile;
  });
}

async function lockMentorProfile(tx: Prisma.TransactionClient, profileId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "MentorProfile" WHERE id = ${profileId} FOR UPDATE
  `;
  if (!rows.length) throw new ProfileServiceError('notFound');
}

export async function upsertMentorSkill(input: {
  mentorProfileId: string;
  skillId: string;
  level: Prisma.MentorSkillUncheckedCreateInput['level'];
  yearsOfPractice: number;
  isFeatured: boolean;
}) {
  return prisma.$transaction(async (tx) => {
    await lockMentorProfile(tx, input.mentorProfileId);
    const key = { mentorProfileId_skillId: { mentorProfileId: input.mentorProfileId, skillId: input.skillId } };
    const existing = await tx.mentorSkill.findUnique({ where: key, select: { id: true, isFeatured: true } });
    if (input.isFeatured && !existing?.isFeatured) {
      const featured = await tx.mentorSkill.findMany({
        where: { mentorProfileId: input.mentorProfileId, isFeatured: true },
        orderBy: { id: 'asc' },
        select: { id: true },
      });
      if (featured.length >= 3) {
        await tx.mentorSkill.update({ where: { id: featured[0].id }, data: { isFeatured: false } });
      }
    }
    return tx.mentorSkill.upsert({
      where: key,
      create: {
        mentorProfileId: input.mentorProfileId,
        skillId: input.skillId,
        level: input.level,
        yearsOfPractice: input.yearsOfPractice,
        isFeatured: input.isFeatured,
      },
      update: {
        level: input.level,
        yearsOfPractice: input.yearsOfPractice,
        isFeatured: input.isFeatured,
      },
      select: { id: true },
    });
  });
}

export async function removeMentorSkill(mentorProfileId: string, skillId: string) {
  const deleted = await prisma.mentorSkill.deleteMany({ where: { mentorProfileId, skillId } });
  if (!deleted.count) throw new ProfileServiceError('notFound');
}

export function upsertMenteeProfile(userId: string, data: Omit<Prisma.MenteeProfileUncheckedCreateInput, 'userId'>) {
  return prisma.menteeProfile.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
    select: { id: true },
  });
}

export async function upsertMenteeGoalSkill(input: { userId: string; skillId: string; priority?: number }) {
  const profile = await prisma.menteeProfile.findUnique({ where: { userId: input.userId }, select: { id: true } });
  if (!profile) throw new ProfileServiceError('profileIncomplete');
  return prisma.menteeGoalSkill.upsert({
    where: { menteeProfileId_skillId: { menteeProfileId: profile.id, skillId: input.skillId } },
    create: { menteeProfileId: profile.id, skillId: input.skillId, priority: input.priority ?? 1 },
    update: { priority: input.priority },
    select: { id: true },
  });
}

export async function removeMenteeGoalSkill(userId: string, skillId: string) {
  const profile = await prisma.menteeProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw new ProfileServiceError('profileIncomplete');
  const deleted = await prisma.menteeGoalSkill.deleteMany({
    where: { menteeProfileId: profile.id, skillId },
  });
  if (!deleted.count) throw new ProfileServiceError('notFound');
}
