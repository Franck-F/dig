'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { SessionFormat } from '@prisma/client';
import { httpUrlSchema } from '@/lib/mentora/safe-url';
import {
  cancelSession as cancel,
  completeSession as complete,
  markSessionNoShow as markNoShow,
  rescheduleSession as reschedule,
  scheduleSession as schedule,
  scheduleSessionWithMentor as scheduleWithMentor,
  SessionServiceError,
  updateSessionNotes,
} from '@/lib/mentora/services/sessions';
import { type ActionResult, errorResult, handleError, requireUser, successResult } from './_helpers';

const scheduleSchema = z.object({
  mentorshipId: z.string().min(1),
  scheduledAtIso: z.string().min(10),
  durationMinutes: z.number().int().min(15).max(240),
  format: z.nativeEnum(SessionFormat).optional(),
  location: z.string().max(500).optional().nullable(),
  meetingUrl: httpUrlSchema.optional().nullable(),
  agenda: z.string().max(2000).optional().nullable(),
});

function serviceError(error: unknown): ActionResult<never> | null {
  return error instanceof SessionServiceError ? errorResult(error.code) : null;
}

function revalidateSession(sessionId: string, mentorshipId?: string) {
  revalidatePath(`/mentora/dashboard/sessions/${sessionId}`);
  revalidatePath('/mentora/dashboard/sessions');
  if (mentorshipId) revalidatePath(`/mentora/dashboard/mentorships/${mentorshipId}`);
  revalidatePath('/mentora/dashboard');
}

export async function scheduleSession(
  input: z.input<typeof scheduleSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = scheduleSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const scheduledAt = new Date(parsed.data.scheduledAtIso);
    if (Number.isNaN(scheduledAt.getTime())) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await schedule({
      actorUserId: ctx.userId,
      mentorshipId: parsed.data.mentorshipId,
      scheduledAt,
      durationMinutes: parsed.data.durationMinutes,
      format: parsed.data.format ?? 'REMOTE_VIDEO',
      location: parsed.data.location ?? null,
      meetingUrl: parsed.data.meetingUrl ?? null,
      agenda: parsed.data.agenda ?? null,
    });
    revalidateSession(result.id, parsed.data.mentorshipId);
    return successResult(result);
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}

const directBookingSchema = scheduleSchema.omit({ mentorshipId: true, meetingUrl: true }).extend({
  mentorProfileId: z.string().min(1),
});

export async function reserveMentorSession(
  input: z.input<typeof directBookingSchema>,
): Promise<ActionResult<{ id: string; mentorshipId: string }>> {
  try {
    const parsed = directBookingSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const scheduledAt = new Date(parsed.data.scheduledAtIso);
    if (Number.isNaN(scheduledAt.getTime())) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await scheduleWithMentor({
      actorUserId: ctx.userId,
      mentorProfileId: parsed.data.mentorProfileId,
      scheduledAt,
      durationMinutes: parsed.data.durationMinutes,
      format: parsed.data.format ?? 'REMOTE_VIDEO',
      location: parsed.data.location ?? null,
      agenda: parsed.data.agenda ?? null,
    });
    revalidateSession(result.id, result.mentorshipId);
    revalidatePath('/mentora');
    revalidatePath('/mentora/discover');
    return successResult(result);
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}

const cancelSchema = z.object({ sessionId: z.string().min(1), reason: z.string().min(5).max(500) });

export async function cancelSession(input: z.input<typeof cancelSchema>): Promise<ActionResult> {
  try {
    const parsed = cancelSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await cancel({ actorUserId: ctx.userId, ...parsed.data });
    revalidateSession(parsed.data.sessionId, result.mentorshipId);
    return successResult();
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}

const rescheduleSchema = z.object({ sessionId: z.string().min(1), newScheduledAtIso: z.string().min(10) });
export async function rescheduleSession(input: z.input<typeof rescheduleSchema>): Promise<ActionResult> {
  try {
    const parsed = rescheduleSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const scheduledAt = new Date(parsed.data.newScheduledAtIso);
    if (Number.isNaN(scheduledAt.getTime())) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await reschedule({ actorUserId: ctx.userId, sessionId: parsed.data.sessionId, scheduledAt });
    revalidateSession(parsed.data.sessionId, result.mentorshipId);
    return successResult();
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}

const sessionIdSchema = z.object({ sessionId: z.string().min(1) });

export async function completeSession(input: z.input<typeof sessionIdSchema>): Promise<ActionResult> {
  try {
    const parsed = sessionIdSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await complete({ actorUserId: ctx.userId, sessionId: parsed.data.sessionId });
    revalidateSession(parsed.data.sessionId, result.mentorshipId);
    return successResult();
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}

export async function markSessionNoShow(input: z.input<typeof sessionIdSchema>): Promise<ActionResult> {
  try {
    const parsed = sessionIdSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await markNoShow({ actorUserId: ctx.userId, sessionId: parsed.data.sessionId });
    revalidateSession(parsed.data.sessionId, result.mentorshipId);
    return successResult();
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}

const notesSchema = z.object({
  sessionId: z.string().min(1),
  sharedNotes: z.string().max(4000).optional().nullable(),
  mentorNotesPrivate: z.string().max(4000).optional().nullable(),
});

export async function addSessionNotes(input: z.input<typeof notesSchema>): Promise<ActionResult> {
  try {
    const parsed = notesSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const ctx = await requireUser();
    const result = await updateSessionNotes({ actorUserId: ctx.userId, ...parsed.data });
    revalidateSession(parsed.data.sessionId, result.mentorshipId);
    return successResult();
  } catch (error) {
    return serviceError(error) ?? handleError(error);
  }
}
