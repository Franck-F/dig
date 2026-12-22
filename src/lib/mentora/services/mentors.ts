import 'server-only';
import { MentorStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logAdmin } from '@/lib/audit/log';
import { notify } from '@/lib/mentora/notifications';
import { canReactivateMentor } from '@/lib/mentora/mentor-moderation';
import { ROLES_PROMOTED_ON_MENTOR_APPROVAL } from '@/lib/mentora/roles';
import { isMentorApplicationComplete } from '@/lib/mentora/mentor-application';

export class MentorServiceError extends Error {
  readonly code: 'notFound' | 'invalidStatus' | 'alreadySuspended' | 'notSuspended' | 'profileIncomplete';

  constructor(code: MentorServiceError['code']) {
    super(code);
    this.code = code;
    this.name = 'MentorServiceError';
  }
}

function fail(code: ConstructorParameters<typeof MentorServiceError>[0]): never {
  throw new MentorServiceError(code);
}

async function lockProfile(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], id: string) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "MentorProfile" WHERE id = ${id} FOR UPDATE
  `;
  if (!rows.length) fail('notFound');
}

export async function submitMentorForReview(userId: string): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    const profile = await tx.mentorProfile.findUnique({
      where: { userId },
      select: { id: true, status: true, headline: true, bio: true },
    });
    if (!profile) fail('notFound');
    await lockProfile(tx, profile.id);
    if (profile.status !== MentorStatus.DRAFT) fail('invalidStatus');
    const [skillCount, slotCount] = await Promise.all([
      tx.mentorSkill.count({ where: { mentorProfileId: profile.id } }),
      tx.availabilityRule.count({ where: { mentorProfileId: profile.id } }),
    ]);
    if (!isMentorApplicationComplete({ headline: profile.headline, bio: profile.bio, skillCount, slotCount })) {
      fail('profileIncomplete');
    }
    const changed = await tx.mentorProfile.updateMany({
      where: { id: profile.id, status: MentorStatus.DRAFT },
      data: { status: MentorStatus.PENDING_REVIEW },
    });
    if (changed.count !== 1) fail('invalidStatus');
    return { id: profile.id };
  });
}

export async function approveMentor(input: { actorUserId: string; mentorProfileId: string }): Promise<void> {
  const profile = await prisma.$transaction(async (tx) => {
    await lockProfile(tx, input.mentorProfileId);
    const current = await tx.mentorProfile.findUnique({
      where: { id: input.mentorProfileId },
      select: { id: true, userId: true, status: true, publishedAt: true },
    });
    if (!current) fail('notFound');
    if (current.status !== MentorStatus.PENDING_REVIEW) fail('invalidStatus');
    await tx.mentorProfile.update({
      where: { id: current.id },
      data: { status: MentorStatus.ACTIVE, publishedAt: current.publishedAt ?? new Date() },
    });
    await tx.user.updateMany({
      where: { id: current.userId, role: { in: [...ROLES_PROMOTED_ON_MENTOR_APPROVAL] } },
      data: { role: 'MENTOR' },
    });
    await notify(current.userId, 'MENTOR_APPROVED', { mentorProfileId: current.id }, { tx });
    return current;
  });
  await logAdmin(input.actorUserId, {
    action: 'mentor.approve',
    targetType: 'MentorProfile',
    targetId: profile.id,
    payload: { mentorUserId: profile.userId },
  });
}

export async function rejectMentor(input: { actorUserId: string; mentorProfileId: string; reviewNote: string }): Promise<void> {
  const profile = await prisma.$transaction(async (tx) => {
    await lockProfile(tx, input.mentorProfileId);
    const current = await tx.mentorProfile.findUnique({
      where: { id: input.mentorProfileId },
      select: { id: true, userId: true, status: true },
    });
    if (!current) fail('notFound');
    if (current.status !== MentorStatus.PENDING_REVIEW) fail('invalidStatus');
    await tx.mentorProfile.update({
      where: { id: current.id },
      data: { status: MentorStatus.DRAFT, reviewNote: input.reviewNote },
    });
    await notify(current.userId, 'MENTOR_REJECTED', { reviewNote: input.reviewNote }, { tx, email: false });
    return current;
  });
  await logAdmin(input.actorUserId, {
    action: 'mentor.reject',
    targetType: 'MentorProfile',
    targetId: profile.id,
    payload: { mentorUserId: profile.userId, reviewNote: input.reviewNote.slice(0, 500) },
  });
}

export async function suspendMentor(input: { actorUserId: string; mentorProfileId: string }): Promise<void> {
  const profile = await prisma.$transaction(async (tx) => {
    await lockProfile(tx, input.mentorProfileId);
    const current = await tx.mentorProfile.findUnique({
      where: { id: input.mentorProfileId },
      select: { id: true, userId: true, status: true },
    });
    if (!current) fail('notFound');
    if (current.status === MentorStatus.SUSPENDED) fail('alreadySuspended');
    await tx.mentorProfile.update({ where: { id: current.id }, data: { status: MentorStatus.SUSPENDED } });
    await tx.mentorshipRequest.updateMany({
      where: { toMentorId: current.id, status: 'PENDING' },
      data: { status: 'EXPIRED', respondedAt: new Date() },
    });
    await notify(current.userId, 'MENTOR_SUSPENDED', { mentorProfileId: current.id }, { tx });
    return current;
  });
  await logAdmin(input.actorUserId, {
    action: 'mentor.suspend',
    targetType: 'MentorProfile',
    targetId: profile.id,
    payload: { from: profile.status, to: MentorStatus.SUSPENDED },
  });
}

export async function reinstateMentor(input: { actorUserId: string; mentorProfileId: string }): Promise<void> {
  const profile = await prisma.$transaction(async (tx) => {
    await lockProfile(tx, input.mentorProfileId);
    const current = await tx.mentorProfile.findUnique({
      where: { id: input.mentorProfileId },
      select: { id: true, userId: true, status: true },
    });
    if (!current) fail('notFound');
    if (!canReactivateMentor(current.status)) fail('notSuspended');
    await tx.mentorProfile.update({ where: { id: current.id }, data: { status: MentorStatus.ACTIVE } });
    await notify(current.userId, 'MENTOR_REINSTATED', { mentorProfileId: current.id }, { tx });
    return current;
  });
  await logAdmin(input.actorUserId, {
    action: 'mentor.reactivate',
    targetType: 'MentorProfile',
    targetId: profile.id,
    payload: { from: profile.status, to: MentorStatus.ACTIVE },
  });
}
