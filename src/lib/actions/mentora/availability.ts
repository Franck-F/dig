'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { AvailabilityExceptionKind } from '@prisma/client';
import {
  addException,
  addRule,
  deleteException,
  deleteRule,
  replaceRules,
  updateRule,
  AvailabilityServiceError,
} from '@/lib/mentora/services/availability';
import {
  type ActionResult,
  errorResult,
  handleError,
  requireMentorOwner,
  successResult,
} from './_helpers';

const ruleShape = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(1440),
});

function serviceError(err: unknown): ActionResult<never> | null {
  if (!(err instanceof AvailabilityServiceError)) return null;
  return errorResult(err.code);
}

export async function addAvailabilityRule(input: z.input<typeof ruleShape>): Promise<ActionResult<{ id: string }>> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const parsed = ruleShape.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const row = await addRule({ ...parsed.data, mentorProfileId: mentorProfile.id, timezone: mentorProfile.timezone });
    revalidatePath('/mentora/dashboard/profile/edit');
    return successResult(row);
  } catch (err) {
    return serviceError(err) ?? handleError(err);
  }
}

const updateRuleSchema = ruleShape.extend({ id: z.string().min(1) });
export async function updateAvailabilityRule(input: z.input<typeof updateRuleSchema>): Promise<ActionResult<{ id: string }>> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const parsed = updateRuleSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const row = await updateRule({ ...parsed.data, mentorProfileId: mentorProfile.id });
    revalidatePath('/mentora/dashboard/profile/edit');
    return successResult(row);
  } catch (err) {
    return serviceError(err) ?? handleError(err);
  }
}

const idSchema = z.object({ id: z.string().min(1) });
export async function deleteAvailabilityRule(input: z.input<typeof idSchema>): Promise<ActionResult> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    await deleteRule({ ...parsed.data, mentorProfileId: mentorProfile.id });
    revalidatePath('/mentora/dashboard/profile/edit');
    return successResult();
  } catch (err) {
    return serviceError(err) ?? handleError(err);
  }
}

const addExceptionSchema = z.object({
  date: z.string(),
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(1440),
  kind: z.nativeEnum(AvailabilityExceptionKind),
  note: z.string().max(500).optional().nullable(),
});
export async function addAvailabilityException(
  input: z.input<typeof addExceptionSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const parsed = addExceptionSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const row = await addException({ ...parsed.data, mentorProfileId: mentorProfile.id });
    revalidatePath('/mentora/dashboard/profile/edit');
    return successResult(row);
  } catch (err) {
    return serviceError(err) ?? handleError(err);
  }
}

const setRulesSchema = z.object({ rules: z.array(ruleShape).max(50) });
export async function setAvailabilityRules(
  input: z.input<typeof setRulesSchema>,
): Promise<ActionResult<{ count: number }>> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const parsed = setRulesSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const result = await replaceRules({
      rules: parsed.data.rules,
      mentorProfileId: mentorProfile.id,
      timezone: mentorProfile.timezone,
    });
    revalidatePath('/mentora/dashboard/profile/edit');
    return successResult(result);
  } catch (err) {
    return serviceError(err) ?? handleError(err);
  }
}

export async function deleteAvailabilityException(input: z.input<typeof idSchema>): Promise<ActionResult> {
  try {
    const { mentorProfile } = await requireMentorOwner();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    await deleteException({ ...parsed.data, mentorProfileId: mentorProfile.id });
    revalidatePath('/mentora/dashboard/profile/edit');
    return successResult();
  } catch (err) {
    return serviceError(err) ?? handleError(err);
  }
}

export const removeAvailabilityException = deleteAvailabilityException;
