import 'server-only';
import { prisma } from '@/lib/prisma';
import { isKnownTrainingSlug } from '@/lib/mentora/trainings';

export async function markTrainingCompleted(userId: string, slug: string): Promise<boolean> {
  if (!isKnownTrainingSlug(slug)) return false;
  await prisma.mentoraTrainingCompletion.upsert({
    where: { userId_moduleSlug: { userId, moduleSlug: slug } },
    create: { userId, moduleSlug: slug },
    update: {},
  });
  return true;
}
