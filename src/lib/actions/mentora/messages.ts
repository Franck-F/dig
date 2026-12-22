'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import {
  markMentorshipMessageRead,
  markMentorshipThreadRead,
  MessageServiceError,
  sendMentorshipMessage,
} from '@/lib/mentora/services/messages';
import { httpUrlSchema } from '@/lib/mentora/safe-url';
import {
  type ActionResult,
  errorResult,
  handleError,
  requireUser,
  successResult,
} from './_helpers';

const sendMessageSchema = z.object({
  mentorshipId: z.string().min(1),
  body: z.string().min(1).max(4000),
  attachmentUrl: httpUrlSchema.optional().nullable(),
});

export async function sendMessage(
  input: z.input<typeof sendMessageSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = sendMessageSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    const user = await requireUser();
    const created = await sendMentorshipMessage({
      userId: user.userId,
      mentorshipId: parsed.data.mentorshipId,
      body: parsed.data.body,
      attachmentUrl: parsed.data.attachmentUrl ?? null,
    });
    revalidatePath(`/mentora/dashboard/mentorships/${parsed.data.mentorshipId}`);
    revalidatePath('/mentora/dashboard/messages');
    return successResult(created);
  } catch (err) {
    if (err instanceof MessageServiceError) {
      if (err.code === 'invalidStatus') return errorResult('cannotMessageTerminated');
      if (err.code === 'invalidCursor') return errorResult('invalidInput');
      return errorResult(err.code);
    }
    return handleError(err);
  }
}

const markReadSchema = z.object({ messageId: z.string().min(1) });

export async function markMessageRead(
  input: z.input<typeof markReadSchema>,
): Promise<ActionResult> {
  try {
    const parsed = markReadSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');

    const user = await requireUser();
    await markMentorshipMessageRead({ userId: user.userId, messageId: parsed.data.messageId });
    revalidatePath('/mentora/dashboard/messages');
    return successResult();
  } catch (err) {
    if (err instanceof MessageServiceError) return errorResult(err.code === 'invalidCursor' ? 'invalidInput' : err.code);
    return handleError(err);
  }
}

const markThreadReadSchema = z.object({ mentorshipId: z.string().min(1) });

export async function markThreadRead(
  input: z.input<typeof markThreadReadSchema>,
): Promise<ActionResult<{ updated: number }>> {
  try {
    const parsed = markThreadReadSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const user = await requireUser();
    const updated = await markMentorshipThreadRead({ userId: user.userId, mentorshipId: parsed.data.mentorshipId });
    revalidatePath('/mentora/dashboard/messages');
    return successResult({ updated });
  } catch (err) {
    if (err instanceof MessageServiceError) return errorResult(err.code === 'invalidCursor' ? 'invalidInput' : err.code);
    return handleError(err);
  }
}
