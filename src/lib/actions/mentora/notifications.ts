'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import {
  markAllNotificationsRead as markAll,
  markNotificationRead as markOne,
  MentoraNotificationServiceError,
} from '@/lib/mentora/services/notifications';
import { type ActionResult, errorResult, handleError, requireUser, successResult } from './_helpers';

const idSchema = z.object({ notificationId: z.string().min(1) });
function serviceError(err: unknown): ActionResult<never> | null {
  return err instanceof MentoraNotificationServiceError ? errorResult(err.code) : null;
}
function revalidateNotificationSurfaces() {
  revalidatePath('/mentora/dashboard/notifications');
  revalidatePath('/community/notifications');
}

export async function markNotificationRead(input: z.input<typeof idSchema>): Promise<ActionResult> {
  try {
    const ctx = await requireUser();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return errorResult('invalidInput');
    await markOne(ctx.userId, parsed.data.notificationId);
    revalidateNotificationSurfaces();
    return successResult();
  } catch (err) {
    return serviceError(err) ?? handleError(err);
  }
}

export async function markAllNotificationsRead(): Promise<ActionResult<{ updated: number }>> {
  try {
    const ctx = await requireUser();
    const updated = await markAll(ctx.userId);
    revalidateNotificationSurfaces();
    return successResult({ updated });
  } catch (err) {
    return handleError(err);
  }
}
