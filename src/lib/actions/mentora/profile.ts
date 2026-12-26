'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { MenteeLevel, PreferredFormat, ResponseTime, SkillCategory, SkillLevel, DiscoveredVia } from '@prisma/client';
import {
  type ActionResult,
  errorResult,
  handleError,
  requireAdmin,
  requireMentorOwner,
  requireMentee,
  requireUser,
  successResult,
} from './_helpers';
import { httpUrlSchema } from '@/lib/mentora/safe-url';
import {
  MentorServiceError,
  approveMentor,
  rejectMentor,
  submitMentorForReview as submitForReview,
} from '@/lib/mentora/services/mentors';
import { isValidSlot } from '@/lib/mentora/mentor-application';
import {
  createMentorProfile as createProfile,
  findMentorProfile,
  ProfileServiceError,
  removeMentorSkill as removeSkill,
  removeMenteeGoalSkill as removeGoalSkill,
  submitMentorApplication as submitApplication,
  updateMentorProfile as updateProfile,
  upsertMentorSkill,
  upsertMenteeGoalSkill,
  upsertMenteeProfile,
} from '@/lib/mentora/services/profiles';
import { validateImageDataUri, imageReasonToErrorCode, IMAGE_CAPS } from '@/lib/images/validate';

function handleProfileError(err: unknown): ActionResult<never> {
  if (err instanceof ProfileServiceError) {
    if (err.code === 'profileExists') return errorResult('duplicateRequest');
    if (err.code === 'profileIncomplete') return errorResult('profileIncomplete');
    return errorResult('notFound');
  }
  return handleError(err);
}

// ─────────────── Mentor profile ───────────────────────────────────────────

// `photoUrl` accepts an http(s) URL or a `data:image/...;base64,...` data URI
// (the form's file picker compresses uploads via canvas → JPEG data URL, see
// `src/app/mentora/dashboard/profile/edit/MentorProfileForm.tsx`). The
// previous `.url()` check rejected every uploaded photo.
const photoUrlSchema = z
  .string()
  .max(1_000_000)
  .refine(
    (s) =>
      s.startsWith('https://') ||
      s.startsWith('http://') ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s),
    { message: 'photoUrlInvalid' },
  );

const createMentorProfileSchema = z.object({
  headline: z.string().min(5).max(120),
  // No user-facing minimum / maximum on the bio — mentors and mentees
  // should be free to write as much (or as little) as they want. The
  // 50_000-char ceiling is purely a DB-safety guard against accidental
  // megabyte pastes; nothing in the UI advertises it.
  bio: z.string().min(1).max(50_000),
  yearsExperience: z.number().int().min(0).max(60),
  // hourlyRate is no longer surfaced in the UI (Digizelle mentors are all
  // volunteers — the user explicitly asked for the field to be removed).
  // The schema still accepts it for backwards-compat with API consumers
  // that might post the field; we coerce to null on persist.
  hourlyRate: z.number().int().min(0).optional().nullable(),
  timezone: z.string().min(1),
  location: z.string().max(200).optional().nullable(),
  photoUrl: photoUrlSchema.optional().nullable(),
  linkedinUrl: httpUrlSchema.optional().nullable(),
  languages: z.array(z.string().min(2).max(5)).min(1),
  supportedFormats: z.array(z.nativeEnum(PreferredFormat)).min(1).optional(),
  maxConcurrentMentees: z.number().int().min(1).max(20).optional(),
  responseTime: z.nativeEnum(ResponseTime).optional(),
});

export async function createMentorProfile(
  input: z.input<typeof createMentorProfileSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireUser();
    const parsed = createMentorProfileSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    const existing = await findMentorProfile(ctx.userId);
    if (existing) return errorResult('duplicateRequest');

    if (parsed.data.photoUrl?.startsWith('data:')) {
      const r = validateImageDataUri(parsed.data.photoUrl, IMAGE_CAPS.mentorPhoto);
      if (!r.ok) return errorResult(imageReasonToErrorCode(r.reason));
    }

    const created = await createProfile(ctx.userId, {
        headline: parsed.data.headline,
        bio: parsed.data.bio,
        yearsExperience: parsed.data.yearsExperience,
        hourlyRate: parsed.data.hourlyRate ?? null,
        timezone: parsed.data.timezone,
        location: parsed.data.location ?? null,
        photoUrl: parsed.data.photoUrl ?? null,
        linkedinUrl: parsed.data.linkedinUrl ?? null,
        languages: parsed.data.languages,
        supportedFormats: parsed.data.supportedFormats ?? ['REMOTE'],
        maxConcurrentMentees: parsed.data.maxConcurrentMentees ?? 5,
        responseTime: parsed.data.responseTime ?? 'WITHIN_WEEK',
        status: 'DRAFT',
    });
    revalidatePath('/mentora/dashboard');
    return successResult(created);
  } catch (err) {
    return handleProfileError(err);
  }
}

const updateMentorProfileSchema = createMentorProfileSchema.partial().extend({
  isAcceptingMentees: z.boolean().optional(),
});

export async function updateMentorProfile(
  input: z.input<typeof updateMentorProfileSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const parsed = updateMentorProfileSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    if (parsed.data.photoUrl?.startsWith('data:')) {
      const r = validateImageDataUri(parsed.data.photoUrl, IMAGE_CAPS.mentorPhoto);
      if (!r.ok) return errorResult(imageReasonToErrorCode(r.reason));
    }

    const updated = await updateProfile(mentorProfile.id, {
        ...parsed.data,
        // strip undefined keys that are also nullable
    });
    if (updated.status === 'ACTIVE') {
      revalidatePath(`/mentora/${updated.userId}`);
    }
    revalidatePath('/mentora/dashboard');
    return successResult({ id: updated.id });
  } catch (err) {
    return handleProfileError(err);
  }
}

export async function submitMentorForReview(): Promise<ActionResult<{ id: string }>> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const updated = await submitForReview(mentorProfile.userId);
    revalidatePath('/mentora/dashboard');
    return successResult(updated);
  } catch (err) {
    if (err instanceof MentorServiceError) {
      return errorResult(err.code === 'notFound' ? 'notFound' : err.code === 'profileIncomplete' ? 'profileIncomplete' : 'invalidStatus');
    }
    return handleProfileError(err);
  }
}

// ─────────────── Atomic onboarding submission ─────────────────────────────

const submitMentorApplicationSchema = z.object({
  headline: z.string().min(5).max(120),
  bio: z.string().min(1).max(50_000),
  yearsExperience: z.number().int().min(0).max(60),
  timezone: z.string().min(1),
  languages: z.array(z.string().min(2).max(5)).min(1),
  supportedFormats: z.array(z.nativeEnum(PreferredFormat)).min(1).optional(),
  photoUrl: photoUrlSchema.optional().nullable(),
  linkedinUrl: httpUrlSchema.optional().nullable(),
  maxConcurrentMentees: z.number().int().min(1).max(20).optional(),
  responseTime: z.nativeEnum(ResponseTime).optional(),
  skillSlugs: z.array(z.string().min(1).max(64)).max(50),
  skillLevel: z.nativeEnum(SkillLevel),
  slots: z
    .array(
      z
        .object({
          dayOfWeek: z.number().int().min(0).max(6),
          startMinute: z.number().int().min(0).max(1440),
          endMinute: z.number().int().min(0).max(1440),
        })
        .refine(isValidSlot),
    )
    .max(40),
});

/**
 * Submit the full mentor application in ONE server round-trip / one DB
 * transaction: create the DRAFT MentorProfile, attach skills, persist
 * availability rules. Replaces the previous wizard flow that issued
 * ~10 sequential server actions (profile create + N skills + M
 * availabilities), which took ~15 s of "Envoi…" on cold-start Vercel
 * functions because each round-trip paid its own latency.
 *
 * Atomicity: if anything fails inside the transaction (e.g. unique
 * constraint on `[mentorProfileId, skillId]`), the whole submission
 * rolls back — no orphan MentorProfile in DRAFT with half the skills.
 */
export async function submitMentorApplication(
  input: z.input<typeof submitMentorApplicationSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireUser();
    const parsed = submitMentorApplicationSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    const created = await submitApplication({
      userId: ctx.userId,
      headline: parsed.data.headline,
      bio: parsed.data.bio,
      yearsExperience: parsed.data.yearsExperience,
      timezone: parsed.data.timezone,
      languages: parsed.data.languages,
      supportedFormats: parsed.data.supportedFormats ?? ['REMOTE'],
      photoUrl: parsed.data.photoUrl ?? null,
      linkedinUrl: parsed.data.linkedinUrl ?? null,
      maxConcurrentMentees: parsed.data.maxConcurrentMentees ?? 5,
      responseTime: parsed.data.responseTime ?? ResponseTime.WITHIN_WEEK,
      skillSlugs: parsed.data.skillSlugs,
      skillLevel: parsed.data.skillLevel,
      slots: parsed.data.slots,
    });
    revalidatePath('/mentora/dashboard');
    return successResult(created);
  } catch (err) {
    return handleProfileError(err);
  }
}

// ─────────────── Mentor skills ────────────────────────────────────────────

const addMentorSkillSchema = z.object({
  skillId: z.string().min(1),
  level: z.nativeEnum(SkillLevel).optional(),
  yearsOfPractice: z.number().int().min(0).max(60).optional(),
  isFeatured: z.boolean().optional(),
});

export async function addMentorSkill(
  input: z.input<typeof addMentorSkillSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const parsed = addMentorSkillSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    const row = await upsertMentorSkill({
      mentorProfileId: mentorProfile.id,
      skillId: parsed.data.skillId,
      level: parsed.data.level ?? 'INTERMEDIATE',
      yearsOfPractice: parsed.data.yearsOfPractice ?? 0,
      isFeatured: parsed.data.isFeatured ?? false,
    });
    revalidatePath('/mentora/dashboard/profile/edit');
    revalidatePath('/mentora/dashboard/settings');
    return successResult(row);
  } catch (err) {
    return handleProfileError(err);
  }
}

const removeMentorSkillSchema = z.object({ skillId: z.string().min(1) });

export async function removeMentorSkill(
  input: z.input<typeof removeMentorSkillSchema>,
): Promise<ActionResult> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const parsed = removeMentorSkillSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    await removeSkill(mentorProfile.id, parsed.data.skillId);
    revalidatePath('/mentora/dashboard/profile/edit');
    revalidatePath('/mentora/dashboard/settings');
    return successResult();
  } catch (err) {
    return handleProfileError(err);
  }
}

// ─────────────── Mentee profile ───────────────────────────────────────────

const upsertMenteeProfileSchema = z.object({
  // No user-facing maximum on free-text fields — mentees can write as
  // much as they want. 50_000-char ceilings are pure DB-safety guards.
  goals: z.string().min(1).max(50_000),
  level: z.nativeEnum(MenteeLevel).optional(),
  languages: z.array(z.string().min(2).max(5)).min(1),
  timezone: z.string().min(1),
  location: z.string().max(200).optional().nullable(),
  currentChallenges: z.string().max(50_000).optional().nullable(),
  preferredFormat: z.nativeEnum(PreferredFormat).optional(),
  discoveredVia: z.nativeEnum(DiscoveredVia).optional(),
  // Optional avatar — data URI from the onboarding photo step (resized
  // to 320×320 client-side, ~250KB cap enforced in the wizard). Stored
  // as-is on MenteeProfile.photoUrl to mirror MentorProfile.photoUrl.
  // Capped at 600KB worth of base64 (≈ 800KB chars) to defend against
  // a client that bypasses the resize helper.
  photoUrl: z.string().max(800_000).optional().nullable(),
});

export async function updateMenteeProfile(
  input: z.input<typeof upsertMenteeProfileSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireUser();
    const parsed = upsertMenteeProfileSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    const data = {
      goals: parsed.data.goals,
      level: parsed.data.level ?? 'BEGINNER',
      languages: parsed.data.languages,
      timezone: parsed.data.timezone,
      location: parsed.data.location ?? null,
      currentChallenges: parsed.data.currentChallenges ?? null,
      preferredFormat: parsed.data.preferredFormat ?? 'REMOTE',
      discoveredVia: parsed.data.discoveredVia ?? 'SEARCH',
      // photoUrl is intentionally treated as "set when provided, leave
      // alone when undefined". null clears the field; missing key keeps
      // the existing value on update — important so a user editing
      // languages doesn't accidentally wipe their photo.
      ...(parsed.data.photoUrl !== undefined ? { photoUrl: parsed.data.photoUrl } : {}),
    };

    const row = await upsertMenteeProfile(ctx.userId, data);
    revalidatePath('/mentora/dashboard');
    revalidatePath('/mentora/dashboard/profile/edit');
    return successResult(row);
  } catch (err) {
    return handleProfileError(err);
  }
}

const updatePersonalInfoSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  location: z.string().trim().max(200).nullable(),
  timezone: z.string().trim().min(1).max(100),
  photoUrl: z.string().max(600_000).nullable().optional(),
});

/** Update the account identity and the location/timezone shown in Mentora. */
export async function updateMentoraPersonalInfo(
  input: z.input<typeof updatePersonalInfoSchema>,
): Promise<ActionResult> {
  try {
    const ctx = await requireUser();
    const parsed = updatePersonalInfoSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    if (parsed.data.photoUrl?.startsWith('data:')) {
      const validation = validateImageDataUri(parsed.data.photoUrl, IMAGE_CAPS.avatar);
      if (!validation.ok) return errorResult(imageReasonToErrorCode(validation.reason));
    } else if (parsed.data.photoUrl != null) {
      return errorResult('invalidInput');
    }
    try { new Intl.DateTimeFormat('fr-FR', { timeZone: parsed.data.timezone }); }
    catch { return errorResult('invalidInput'); }

    const displayName = `${parsed.data.firstName} ${parsed.data.lastName}`.trim();
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: ctx.userId },
        data: { firstName: parsed.data.firstName, lastName: parsed.data.lastName, name: displayName },
      });
      await tx.menteeProfile.updateMany({
        where: { userId: ctx.userId },
        data: {
          location: parsed.data.location || null,
          timezone: parsed.data.timezone,
          ...(parsed.data.photoUrl !== undefined ? { photoUrl: parsed.data.photoUrl } : {}),
        },
      });
      await tx.mentorProfile.updateMany({
        where: { userId: ctx.userId },
        data: {
          location: parsed.data.location || null,
          timezone: parsed.data.timezone,
          ...(parsed.data.photoUrl !== undefined ? { photoUrl: parsed.data.photoUrl } : {}),
        },
      });
    });
    revalidatePath('/mentora/dashboard/settings');
    revalidatePath('/mentora/dashboard');
    return successResult();
  } catch (err) {
    return handleProfileError(err);
  }
}

const addMenteeGoalSkillSchema = z.object({
  skillId: z.string().min(1),
  priority: z.number().int().min(1).max(5).optional(),
});

export async function addMenteeGoalSkill(
  input: z.input<typeof addMenteeGoalSkillSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireUser();
    const parsed = addMenteeGoalSkillSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    const row = await upsertMenteeGoalSkill({
      userId: ctx.userId,
      skillId: parsed.data.skillId,
      priority: parsed.data.priority,
    });
    revalidatePath('/mentora/dashboard/profile/edit');
    revalidatePath('/mentora/dashboard/settings');
    return successResult(row);
  } catch (err) {
    return handleProfileError(err);
  }
}

const createMenteeGoalSkillSchema = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.nativeEnum(SkillCategory),
});

function skillSlug(name: string) {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
    .replace(/-$/g, '');
}

/** Create a catalogue skill when needed and attach it to the current mentee. */
export async function createAndAddMenteeGoalSkill(
  input: z.input<typeof createMenteeGoalSkillSchema>,
): Promise<ActionResult<{ skillId: string; slug: string; name: string }>> {
  try {
    const ctx = await requireMentee();
    const parsed = createMenteeGoalSkillSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    const name = parsed.data.name.replace(/\s+/g, ' ');
    const slug = skillSlug(name);
    if (slug.length < 2) return errorResult('invalidInput');

    const skill = await prisma.$transaction(async (tx) => {
      const row = await tx.skill.upsert({
        where: { slug },
        update: {},
        create: { name, slug, category: parsed.data.category },
        select: { id: true, slug: true, name: true },
      });
      await tx.menteeGoalSkill.upsert({
        where: { menteeProfileId_skillId: { menteeProfileId: ctx.menteeProfile.id, skillId: row.id } },
        update: {},
        create: { menteeProfileId: ctx.menteeProfile.id, skillId: row.id },
      });
      return row;
    });

    revalidatePath('/mentora/dashboard/profile/edit');
    revalidatePath('/mentora/dashboard/settings');
    return successResult({ skillId: skill.id, slug: skill.slug, name: skill.name });
  } catch (err) {
    return handleProfileError(err);
  }
}

const removeMenteeGoalSkillSchema = z.object({ skillId: z.string().min(1) });

export async function removeMenteeGoalSkill(
  input: z.input<typeof removeMenteeGoalSkillSchema>,
): Promise<ActionResult> {
  try {
    const ctx = await requireUser();
    const parsed = removeMenteeGoalSkillSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    await removeGoalSkill(ctx.userId, parsed.data.skillId);
    revalidatePath('/mentora/dashboard/profile/edit');
    revalidatePath('/mentora/dashboard/settings');
    return successResult();
  } catch (err) {
    return handleProfileError(err);
  }
}

// Admin approval (minimal — admin UI out of scope, action documented in spec)
export async function adminApproveMentor(input: { mentorProfileId: string }): Promise<ActionResult> {
  try {
    const ctx = await requireAdmin();
    await approveMentor({ actorUserId: ctx.userId, mentorProfileId: input.mentorProfileId });
    revalidatePath('/mentora/discover');
    return successResult();
  } catch (err) {
    if (err instanceof MentorServiceError) return errorResult(err.code === 'notFound' ? 'notFound' : 'invalidStatus');
    return handleProfileError(err);
  }
}

export async function adminRejectMentor(input: { mentorProfileId: string; reviewNote: string }): Promise<ActionResult> {
  try {
    const ctx = await requireAdmin();
    if (!input.reviewNote || input.reviewNote.length < 5) return errorResult('invalidInput');
    await rejectMentor({ actorUserId: ctx.userId, mentorProfileId: input.mentorProfileId, reviewNote: input.reviewNote });
    return successResult();
  } catch (err) {
    if (err instanceof MentorServiceError) return errorResult(err.code === 'notFound' ? 'notFound' : 'invalidStatus');
    return handleProfileError(err);
  }
}
