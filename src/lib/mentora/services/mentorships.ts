import 'server-only';

import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { notify } from '@/lib/mentora/notifications';
import { mentorshipTransitionError, type MentorshipLifecycleAction } from '@/lib/mentora/mentorship-rules';

export class MentorshipServiceError extends Error {
  readonly code: 'notFound' | 'forbidden' | 'invalidStatus';

  constructor(code: MentorshipServiceError['code']) {
    super(code);
    this.code = code;
    this.name = 'MentorshipServiceError';
  }
}

function fail(code: MentorshipServiceError['code']): never {
  throw new MentorshipServiceError(code);
}

type Membership = {
  mentorProfile: { userId: string };
  menteeProfile: { userId: string };
};

function actorFor(userId: string, mentorship: Membership): 'mentor' | 'mentee' | 'outsider' {
  if (mentorship.mentorProfile.userId === userId) return 'mentor';
  if (mentorship.menteeProfile.userId === userId) return 'mentee';
  return 'outsider';
}

async function lockMentorship(tx: Prisma.TransactionClient, mentorshipId: string): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Mentorship" WHERE id = ${mentorshipId} FOR UPDATE
  `;
  if (rows.length === 0) fail('notFound');
}

export async function transitionMentorship(input: {
  actorUserId: string;
  mentorshipId: string;
  action: MentorshipLifecycleAction;
  closingNote?: string;
}): Promise<{ id: string }> {
  const outcome = await prisma.$transaction(async (tx) => {
    await lockMentorship(tx, input.mentorshipId);
    const mentorship = await tx.mentorship.findUnique({
      where: { id: input.mentorshipId },
      include: {
        mentorProfile: { select: { userId: true } },
        menteeProfile: { select: { userId: true } },
      },
    });
    if (!mentorship) fail('notFound');

    const actor = actorFor(input.actorUserId, mentorship);
    const refusal = mentorshipTransitionError({
      action: input.action,
      actor,
      status: mentorship.status,
    });
    if (refusal) fail(refusal);

    const status = input.action === 'pause'
      ? 'PAUSED'
      : input.action === 'resume'
        ? 'ACTIVE'
        : input.action === 'complete'
          ? 'COMPLETED'
          : 'TERMINATED';
    const now = new Date();
    const changed = await tx.mentorship.updateMany({
      where: { id: mentorship.id, status: mentorship.status },
      data: {
        status,
        ...(input.action === 'complete' || input.action === 'terminate'
          ? { endedAt: now, closingNote: input.closingNote ?? null }
          : {}),
      },
    });
    if (changed.count !== 1) fail('invalidStatus');

    let cancelledSessions = 0;
    if (input.action === 'complete' || input.action === 'terminate') {
      const cancelled = await tx.session.updateMany({
        where: { mentorshipId: mentorship.id, status: 'SCHEDULED', scheduledAt: { gt: now } },
        data: { status: 'CANCELLED', cancellationReason: 'Mentorat terminé' },
      });
      cancelledSessions = cancelled.count;
    }

    const outcome = {
      id: mentorship.id,
      actor,
      counterpartUserId: actor === 'mentor' ? mentorship.menteeProfile.userId : mentorship.mentorProfile.userId,
      cancelledSessions,
    };
    if (input.action === 'pause') {
      await notify(outcome.counterpartUserId, 'MENTORSHIP_PAUSED', { mentorshipId: outcome.id, counterpartUserId: input.actorUserId }, { tx, dedupeKey: `mentorship-paused:${outcome.id}:${now.toISOString()}` });
    } else if (input.action === 'resume') {
      await notify(outcome.counterpartUserId, 'MENTORSHIP_RESUMED', { mentorshipId: outcome.id, counterpartUserId: input.actorUserId }, { tx, dedupeKey: `mentorship-resumed:${outcome.id}:${now.toISOString()}` });
    } else if (input.action === 'complete') {
      await notify(outcome.counterpartUserId, 'MENTORSHIP_COMPLETED', {
        mentorshipId: outcome.id,
        counterpartUserId: input.actorUserId,
      }, { tx, dedupeKey: `mentorship-completed:${outcome.id}` });
    } else {
      await notify(outcome.counterpartUserId, 'MENTORSHIP_TERMINATED', {
        mentorshipId: outcome.id,
        counterpartUserId: input.actorUserId,
      }, { tx, dedupeKey: `mentorship-terminated:${outcome.id}` });
    }
    return outcome;
  });
  return { id: outcome.id };
}

async function requireActiveMembership(tx: Prisma.TransactionClient, userId: string, mentorshipId: string) {
  await lockMentorship(tx, mentorshipId);
  const mentorship = await tx.mentorship.findUnique({
    where: { id: mentorshipId },
    include: {
      mentorProfile: { select: { userId: true } },
      menteeProfile: { select: { userId: true } },
    },
  });
  if (!mentorship) fail('notFound');
  if (actorFor(userId, mentorship) === 'outsider') fail('forbidden');
  if (mentorship.status === 'COMPLETED' || mentorship.status === 'TERMINATED') fail('invalidStatus');
  return mentorship;
}

export async function addMentorshipGoal(input: {
  actorUserId: string;
  mentorshipId: string;
  description: string;
  skillId?: string;
}): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    const mentorship = await requireActiveMembership(tx, input.actorUserId, input.mentorshipId);
    const goal = await tx.mentorshipGoal.create({
      data: {
        mentorshipId: mentorship.id,
        description: input.description,
        skillId: input.skillId ?? null,
      },
      select: { id: true },
    });
    return goal;
  });
}

export async function toggleMentorshipGoal(input: {
  actorUserId: string;
  goalId: string;
  isAchieved: boolean;
}): Promise<{ id: string; mentorshipId: string }> {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.mentorshipGoal.findUnique({
      where: { id: input.goalId },
      select: { id: true, mentorshipId: true },
    });
    if (!goal) fail('notFound');
    const mentorship = await requireActiveMembership(tx, input.actorUserId, goal.mentorshipId);
    const updated = await tx.mentorshipGoal.update({
      where: { id: goal.id },
      data: { isAchieved: input.isAchieved, achievedAt: input.isAchieved ? new Date() : null },
      select: { id: true },
    });
    return { ...updated, mentorshipId: mentorship.id };
  });
}

export async function deleteMentorshipGoal(input: {
  actorUserId: string;
  goalId: string;
}): Promise<{ mentorshipId: string }> {
  return prisma.$transaction(async (tx) => {
    const goal = await tx.mentorshipGoal.findUnique({
      where: { id: input.goalId },
      select: { id: true, mentorshipId: true },
    });
    if (!goal) fail('notFound');
    const mentorship = await requireActiveMembership(tx, input.actorUserId, goal.mentorshipId);
    await tx.mentorshipGoal.delete({ where: { id: goal.id } });
    return { mentorshipId: mentorship.id };
  });
}
