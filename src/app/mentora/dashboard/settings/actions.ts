'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

function clean(value: FormDataEntryValue | null, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export async function addMentorEducation(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, error: 'Connectez-vous pour continuer.' };
  const profile = await prisma.mentorProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } });
  if (!profile) return { ok: false, error: 'Le profil mentor est introuvable.' };
  const institution = clean(formData.get('institution'), 120);
  const degree = clean(formData.get('degree'), 120);
  const fieldOfStudy = clean(formData.get('fieldOfStudy'), 120);
  const startYear = Number(formData.get('startYear'));
  const isCurrent = formData.get('isCurrent') === 'on';
  const endYearRaw = Number(formData.get('endYear'));
  const endYear = isCurrent ? null : endYearRaw;
  const yearNow = new Date().getFullYear();
  if (!institution || !degree || !fieldOfStudy || !Number.isInteger(startYear) || startYear < 1950 || startYear > yearNow || (!isCurrent && (endYear === null || !Number.isInteger(endYear) || endYear < startYear || endYear > yearNow))) {
    return { ok: false, error: 'Vérifiez les champs et les années de formation.' };
  }
  await prisma.mentorEducation.create({ data: { mentorProfileId: profile.id, institution, degree, fieldOfStudy, startYear, endYear, isCurrent } });
  revalidatePath('/mentora/dashboard/settings');
  return { ok: true };
}

export async function deleteMentorEducation(id: string) {
  const session = await auth();
  if (!session?.user?.id || !id || id.length > 40) return { ok: false };
  await prisma.mentorEducation.deleteMany({ where: { id, mentorProfile: { userId: session.user.id } } });
  revalidatePath('/mentora/dashboard/settings');
  return { ok: true };
}
