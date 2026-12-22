'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { postSessionReview as createReview, ReviewServiceError } from '@/lib/mentora/services/reviews';
import { type ActionResult, errorResult, handleError, requireUser, successResult } from './_helpers';

const postReviewSchema = z.object({
  sessionId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(2000).optional().nullable(),
  isPublic: z.boolean().optional(),
});

export async function postSessionReview(
  input: z.input<typeof postReviewSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireUser();
    const parsed = postReviewSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    const result = await createReview({ userId: user.userId, ...parsed.data });
    revalidatePath(`/mentora/dashboard/sessions/${parsed.data.sessionId}`);
    revalidatePath(`/mentora/${result.mentorUserId}`);
    return successResult({ id: result.id });
  } catch (err) {
    if (err instanceof ReviewServiceError) return errorResult(err.code);
    return handleError(err);
  }
}
