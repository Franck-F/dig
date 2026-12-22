'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { MentorshipFrequency } from '@prisma/client';
import {
  acceptMentorshipRequest as acceptRequest,
  createMentorshipRequest,
  declineMentorshipRequest as declineRequest,
  nudgeStaleMentorshipRequests,
  RequestServiceError,
  withdrawMentorshipRequest as withdrawRequest,
} from '@/lib/mentora/services/requests';
import {
  type ActionResult,
  errorResult,
  handleError,
  MentoratError,
  requireAdmin,
  requireUser,
  successResult,
} from './_helpers';

const sendRequestSchema = z.object({
  toMentorId: z.string().min(1),
  message: z.string().min(10).max(1500),
  proposedFrequency: z.nativeEnum(MentorshipFrequency).optional(),
  topicSkillIds: z.array(z.string().min(1)).min(1).max(10),
});

export async function sendMentorshipRequest(
  input: z.input<typeof sendRequestSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireUser();
    const parsed = sendRequestSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    const result = await createMentorshipRequest({
      actorUserId: ctx.userId,
      toMentorId: parsed.data.toMentorId,
      message: parsed.data.message,
      proposedFrequency: parsed.data.proposedFrequency ?? 'MONTHLY',
      topicSkillIds: parsed.data.topicSkillIds,
    });
    revalidatePath('/mentora/dashboard/requests');
    return successResult(result);
  } catch (error) {
    if (error instanceof RequestServiceError) return errorResult(error.code);
    return handleError(error);
  }
}

const idSchema = z.object({ requestId: z.string().min(1) });

export async function acceptMentorshipRequest(
  input: z.input<typeof idSchema>,
): Promise<ActionResult<{ mentorshipId: string }>> {
  try {
    const ctx = await requireUser();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const result = await acceptRequest({ actorUserId: ctx.userId, requestId: parsed.data.requestId });
    revalidatePath('/mentora/dashboard/requests');
    revalidatePath('/mentora/dashboard/mentorships');
    return successResult(result);
  } catch (error) {
    if (error instanceof RequestServiceError) return errorResult(error.code);
    return handleError(error);
  }
}

const declineSchema = idSchema.extend({ reason: z.string().min(5).max(500) });

export async function declineMentorshipRequest(
  input: z.input<typeof declineSchema>,
): Promise<ActionResult> {
  try {
    const ctx = await requireUser();
    const parsed = declineSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    await declineRequest({ actorUserId: ctx.userId, ...parsed.data });
    revalidatePath('/mentora/dashboard/requests');
    return successResult();
  } catch (error) {
    if (error instanceof RequestServiceError) return errorResult(error.code);
    return handleError(error);
  }
}

export async function withdrawMentorshipRequest(
  input: z.input<typeof idSchema>,
): Promise<ActionResult> {
  try {
    const ctx = await requireUser();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    await withdrawRequest({ actorUserId: ctx.userId, requestId: parsed.data.requestId });
    revalidatePath('/mentora/dashboard/requests');
    return successResult();
  } catch (error) {
    if (error instanceof RequestServiceError) return errorResult(error.code);
    return handleError(error);
  }
}

// Re-pings every mentor with a PENDING request older than 48h. Capped at 200
// mentors per call so one slow batch cannot overrun the server action budget.
export async function nudgePendingMentorshipRequests(): Promise<
  | { status: 'success'; nudged: number; skipped: number }
  | { status: 'error'; error: string }
> {
  try {
    try {
      await requireAdmin();
    } catch (error) {
      if (!(error instanceof MentoratError)) throw error;
      return { status: 'error', error: error.code === 'twoFactorRequired' ? 'two_factor_required' : 'unauthorized' };
    }

    return { status: 'success', ...(await nudgeStaleMentorshipRequests()) };
  } catch {
    return { status: 'error', error: 'nudge_failed' };
  }
}

// `expirePendingRequests` remains server-only in `@/lib/mentora/expire-requests`
// and is called exclusively by the authenticated cron route.

export type SendMentorshipRequestState =
  | { status: 'idle' }
  | { status: 'success'; data?: { id: string } }
  | { status: 'error'; error: string; fieldErrors?: Record<string, string> };
