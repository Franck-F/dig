'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { handleError, requireUser, successResult, type ActionResult } from './_helpers';

const schema = z.object({ mentorProfileId: z.string().min(1).max(100) });

/** Toggle a verified, active mentor in the signed-in member's private list. */
export async function toggleSavedMentor(input: { mentorProfileId: string }): Promise<ActionResult<{ saved: boolean }>> {
  try {
    const parsed = schema.safeParse(input);
    if (!parsed.success) return { status: 'error', error: 'mentora.errors.invalidInput' };
    const { userId } = await requireUser();
    const mentor = await prisma.mentorProfile.findUnique({ where: { id: parsed.data.mentorProfileId }, select: { id: true, userId: true, status: true } });
    if (!mentor || mentor.status !== 'ACTIVE' || mentor.userId === userId) return { status: 'error', error: 'mentora.errors.notFound' };
    const existing = await prisma.savedMentor.findUnique({ where: { userId_mentorProfileId: { userId, mentorProfileId: mentor.id } }, select: { id: true } });
    if (existing) {
      await prisma.savedMentor.delete({ where: { id: existing.id } });
      revalidatePath('/mentora/dashboard/saved');
      revalidatePath('/mentora/dashboard');
      return successResult({ saved: false });
    }
    await prisma.savedMentor.create({ data: { userId, mentorProfileId: mentor.id } });
    revalidatePath('/mentora/dashboard/saved');
    revalidatePath('/mentora/dashboard');
    return successResult({ saved: true });
  } catch (error) {
    return handleError(error);
  }
}
