'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import {
  addMentorshipGoal as addGoal,
  deleteMentorshipGoal as deleteGoal,
  MentorshipServiceError,
  toggleMentorshipGoal,
  transitionMentorship,
} from '@/lib/mentora/services/mentorships';
import { type ActionResult, errorResult, handleError, requireUser, successResult } from './_helpers';

const idSchema = z.object({ mentorshipId: z.string().min(1) });
const completeSchema = idSchema.extend({ closingNote: z.string().max(1000).optional() });

function revalidateMentorship(mentorshipId: string) {
  revalidatePath(`/mentora/dashboard/mentorships/${mentorshipId}`);
  revalidatePath('/mentora/dashboard/mentorships');
}

function serviceError(error: unknown): ActionResult<never> | null {
  return error instanceof MentorshipServiceError ? errorResult(error.code) : null;
}

async function lifecycleAction(
  input: z.input<typeof completeSchema>,
  action: 'pause' | 'resume' | 'complete' | 'terminate',
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = completeSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await transitionMentorship({
      actorUserId: ctx.userId,
      mentorshipId: parsed.data.mentorshipId,
      action,
      closingNote: parsed.data.closingNote,
    });
    revalidateMentorship(result.id);
    return successResult(result);
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}

export async function pauseMentorship(
  input: z.input<typeof idSchema>,
): Promise<ActionResult<{ id: string }>> {
  return lifecycleAction(input, 'pause');
}

export async function resumeMentorship(
  input: z.input<typeof idSchema>,
): Promise<ActionResult<{ id: string }>> {
  return lifecycleAction(input, 'resume');
}

export async function completeMentorship(
  input: z.input<typeof completeSchema>,
): Promise<ActionResult<{ id: string }>> {
  return lifecycleAction(input, 'complete');
}

export async function terminateMentorship(
  input: z.input<typeof completeSchema>,
): Promise<ActionResult<{ id: string }>> {
  return lifecycleAction(input, 'terminate');
}

const addGoalSchema = z.object({
  mentorshipId: z.string().min(1),
  description: z.string().min(3).max(500),
  skillId: z.string().min(1).optional(),
});

export async function addMentorshipGoal(
  input: z.input<typeof addGoalSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = addGoalSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await addGoal({ actorUserId: ctx.userId, ...parsed.data });
    revalidateMentorship(parsed.data.mentorshipId);
    return successResult(result);
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}

const toggleGoalSchema = z.object({ goalId: z.string().min(1), isAchieved: z.boolean() });

export async function toggleMentorshipGoalAchieved(
  input: z.input<typeof toggleGoalSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = toggleGoalSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await toggleMentorshipGoal({ actorUserId: ctx.userId, ...parsed.data });
    revalidateMentorship(result.mentorshipId);
    return successResult({ id: result.id });
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}

const deleteGoalSchema = z.object({ goalId: z.string().min(1) });

export async function deleteMentorshipGoal(
  input: z.input<typeof deleteGoalSchema>,
): Promise<ActionResult> {
  try {
    const parsed = deleteGoalSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await deleteGoal({ actorUserId: ctx.userId, goalId: parsed.data.goalId });
    revalidateMentorship(result.mentorshipId);
    return successResult();
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}
