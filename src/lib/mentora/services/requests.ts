import 'server-only';

import type { MentorshipFrequency } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { notify } from '@/lib/mentora/notifications';
import type { MentoraErrorCode } from '@/lib/mentora/errors';
import { acceptRefusal, hasCapacity, sendRefusal } from '@/lib/mentora/request-rules';
import { isUniqueViolation, runRequestExpiry } from '@/lib/mentora/request-expiry';

export class RequestServiceError extends Error {
  readonly code: MentoraErrorCode;

  constructor(code: MentoraErrorCode) {
    super(code);
    this.code = code;
    this.name = 'RequestServiceError';
  }
}

function fail(code: MentoraErrorCode): never {
  throw new RequestServiceError(code);
}

const REQUEST_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export async function createMentorshipRequest(input: {
  actorUserId: string;
  toMentorId: string;
  message: string;
  proposedFrequency: MentorshipFrequency;
  topicSkillIds: string[];
}): Promise<{ id: string }> {
  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const mentee = await tx.menteeProfile.findUnique({
        where: { userId: input.actorUserId },
        select: { id: true },
      });
      if (!mentee) fail('profileIncomplete');

      const now = new Date();
      let expiredRequestId: string | undefined;
      const pending = await tx.mentorshipRequest.findFirst({
        where: { fromMenteeId: mentee.id, toMentorId: input.toMentorId, status: 'PENDING' },
        select: { id: true },
      });
      if (pending) {
        // Request rows are locked before mentor rows everywhere, avoiding a
        // lock-order cycle with acceptance of an expired pending request.
        await tx.$queryRaw`SELECT id FROM "MentorshipRequest" WHERE id = ${pending.id} FOR UPDATE`;
        const freshPending = await tx.mentorshipRequest.findUnique({
          where: { id: pending.id },
          select: { status: true, expiresAt: true },
        });
        if (freshPending?.status === 'PENDING' && freshPending.expiresAt > now) fail('duplicateRequest');
        if (freshPending?.status === 'PENDING') {
          await tx.mentorshipRequest.update({
            where: { id: pending.id },
            data: { status: 'EXPIRED', respondedAt: now },
          });
          expiredRequestId = pending.id;
        }
      }

      // Serialize capacity checks and request creation for one mentor.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "MentorProfile" WHERE id = ${input.toMentorId} FOR UPDATE
      `;
      if (locked.length === 0) fail('notFound');

      const mentor = await tx.mentorProfile.findUnique({
        where: { id: input.toMentorId },
        select: {
          id: true,
          userId: true,
          status: true,
          isAcceptingMentees: true,
          maxConcurrentMentees: true,
          _count: { select: { mentorships: { where: { status: 'ACTIVE' } } } },
        },
      });
      if (!mentor) fail('notFound');

      const existingMentorship = await tx.mentorship.findUnique({
        where: {
          mentorProfileId_menteeProfileId: {
            mentorProfileId: mentor.id,
            menteeProfileId: mentee.id,
          },
        },
        select: { status: true },
      });
      const refusal = sendRefusal({
        mentorUserId: mentor.userId,
        menteeUserId: input.actorUserId,
        openMentorshipStatus: existingMentorship?.status ?? null,
      });
      if (refusal) fail(refusal);
      if (mentor.status !== 'ACTIVE' || !mentor.isAcceptingMentees) fail('mentorNotAccepting');
      if (!hasCapacity(mentor._count.mentorships, mentor.maxConcurrentMentees)) fail('capacityReached');

      // Another request may have been created while this transaction waited
      // for the mentor row. The mentor lock serializes this final pair check.
      const stillPending = await tx.mentorshipRequest.findFirst({
        where: { fromMenteeId: mentee.id, toMentorId: mentor.id, status: 'PENDING' },
        select: { id: true },
      });
      if (stillPending) fail('duplicateRequest');

      const req = await tx.mentorshipRequest.create({
        data: {
          fromMenteeId: mentee.id,
          toMentorId: mentor.id,
          message: input.message,
          proposedFrequency: input.proposedFrequency,
          status: 'PENDING',
          expiresAt: new Date(now.getTime() + REQUEST_TTL_MS),
        },
        select: { id: true },
      });
      await tx.mentorshipRequestTopic.createMany({
        data: input.topicSkillIds.map((skillId) => ({ requestId: req.id, skillId })),
        skipDuplicates: true,
      });
      if (expiredRequestId) {
        await notify(input.actorUserId, 'REQUEST_EXPIRED', { requestId: expiredRequestId }, { tx });
        await notify(mentor.userId, 'REQUEST_EXPIRED', { requestId: expiredRequestId }, { tx });
      }
      await notify(mentor.userId, 'REQUEST_RECEIVED', {
        requestId: req.id,
        fromMenteeId: mentee.id,
        counterpartUserId: input.actorUserId,
        message: input.message,
      }, { tx });

      return {
        requestId: req.id,
        mentorUserId: mentor.userId,
        menteeProfileId: mentee.id,
        expiredRequestId,
      };
    });

    return { id: outcome.requestId };
  } catch (error) {
    if (isUniqueViolation(error)) fail('duplicateRequest');
    throw error;
  }
}

export async function acceptMentorshipRequest(input: {
  actorUserId: string;
  requestId: string;
}): Promise<{ mentorshipId: string }> {
  const outcome = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "MentorshipRequest" WHERE id = ${input.requestId} FOR UPDATE
    `;
    if (locked.length === 0) fail('notFound');

    const req = await tx.mentorshipRequest.findUnique({
      where: { id: input.requestId },
      include: {
        fromMentee: { select: { id: true, userId: true } },
        toMentor: { select: { id: true, userId: true } },
        topics: { select: { skillId: true } },
      },
    });
    if (!req) fail('notFound');
    if (req.toMentor.userId !== input.actorUserId) fail('forbidden');
    if (req.status !== 'PENDING') fail('invalidStatus');

    // All acceptance paths lock request first, then mentor, to serialize both
    // this request's state transition and the mentor's remaining capacity.
    await tx.$queryRaw`SELECT id FROM "MentorProfile" WHERE id = ${req.toMentor.id} FOR UPDATE`;
    const mentor = await tx.mentorProfile.findUnique({
      where: { id: req.toMentor.id },
      select: {
        status: true,
        isAcceptingMentees: true,
        maxConcurrentMentees: true,
        _count: { select: { mentorships: { where: { status: 'ACTIVE' } } } },
      },
    });
    if (!mentor) fail('notFound');
    const now = new Date();
    if (req.expiresAt <= now) {
      await tx.mentorshipRequest.update({
        where: { id: req.id },
        data: { status: 'EXPIRED', respondedAt: now },
      });
      await notify(req.fromMentee.userId, 'REQUEST_EXPIRED', { requestId: req.id }, { tx });
      await notify(req.toMentor.userId, 'REQUEST_EXPIRED', { requestId: req.id }, { tx });
      return { kind: 'expired' as const, menteeUserId: req.fromMentee.userId, mentorUserId: req.toMentor.userId };
    }

    const existing = await tx.mentorship.findUnique({
      where: {
        mentorProfileId_menteeProfileId: {
          mentorProfileId: req.toMentor.id,
          menteeProfileId: req.fromMentee.id,
        },
      },
    });
    const refusal = acceptRefusal({
      expiresAt: req.expiresAt,
      now,
      mentorStatus: mentor.status,
      openMentorshipStatus: existing?.status ?? null,
    });
    if (refusal) fail(refusal);
    if (!mentor.isAcceptingMentees) fail('mentorNotAccepting');
    if (!hasCapacity(mentor._count.mentorships, mentor.maxConcurrentMentees)) fail('capacityReached');

    let mentorshipId: string;
    if (existing) {
      const updated = await tx.mentorship.update({
        where: { id: existing.id },
        data: { status: 'ACTIVE', endedAt: null },
        select: { id: true },
      });
      mentorshipId = updated.id;
    } else {
      const created = await tx.mentorship.create({
        data: {
          mentorProfileId: req.toMentor.id,
          menteeProfileId: req.fromMentee.id,
          status: 'ACTIVE',
          agreedFrequency: req.proposedFrequency,
        },
        select: { id: true },
      });
      mentorshipId = created.id;
    }

    if (req.topics.length > 0) {
      const existingGoals = await tx.mentorshipGoal.findMany({
        where: { mentorshipId },
        select: { skillId: true },
      });
      const existingSkillIds = new Set(existingGoals.map((goal) => goal.skillId).filter(Boolean));
      const missingTopics = req.topics.filter((topic) => !existingSkillIds.has(topic.skillId));
      await tx.mentorshipGoal.createMany({
        data: missingTopics.map((topic) => ({
          mentorshipId,
          skillId: topic.skillId,
          description: 'Topic from initial request',
        })),
      });
    }
    await tx.mentorshipRequest.update({
      where: { id: req.id },
      data: { status: 'ACCEPTED', respondedAt: new Date() },
    });
    await notify(req.fromMentee.userId, 'REQUEST_ACCEPTED', {
      requestId: input.requestId,
      mentorshipId,
      counterpartUserId: input.actorUserId,
    }, { tx });
    return { kind: 'accepted' as const, mentorshipId, menteeUserId: req.fromMentee.userId };
  });

  if (outcome.kind === 'expired') {
    fail('requestExpired');
  }
  return { mentorshipId: outcome.mentorshipId };
}

export async function declineMentorshipRequest(input: {
  actorUserId: string;
  requestId: string;
  reason: string;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "MentorshipRequest" WHERE id = ${input.requestId} FOR UPDATE
    `;
    if (locked.length === 0) fail('notFound');
    const req = await tx.mentorshipRequest.findUnique({
      where: { id: input.requestId },
      select: { status: true, toMentor: { select: { userId: true } }, fromMentee: { select: { userId: true } } },
    });
    if (!req) fail('notFound');
    if (req.toMentor.userId !== input.actorUserId) fail('forbidden');
    if (req.status !== 'PENDING') fail('invalidStatus');
    await tx.mentorshipRequest.update({
      where: { id: input.requestId },
      data: { status: 'DECLINED', respondedAt: new Date(), declineReason: input.reason },
    });
    await notify(req.fromMentee.userId, 'REQUEST_DECLINED', {
      requestId: input.requestId,
      reason: input.reason,
      counterpartUserId: input.actorUserId,
    }, { tx });
  });
}

export async function withdrawMentorshipRequest(input: {
  actorUserId: string;
  requestId: string;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "MentorshipRequest" WHERE id = ${input.requestId} FOR UPDATE
    `;
    if (locked.length === 0) fail('notFound');
    const req = await tx.mentorshipRequest.findUnique({
      where: { id: input.requestId },
      select: { status: true, fromMentee: { select: { userId: true } }, toMentor: { select: { userId: true } } },
    });
    if (!req) fail('notFound');
    if (req.fromMentee.userId !== input.actorUserId) fail('forbidden');
    if (req.status !== 'PENDING') fail('invalidStatus');
    await tx.mentorshipRequest.update({
      where: { id: input.requestId },
      data: { status: 'WITHDRAWN', respondedAt: new Date() },
    });
    await notify(req.toMentor.userId, 'REQUEST_WITHDRAWN', { requestId: input.requestId }, { tx, email: false });
  });
}

export async function nudgeStaleMentorshipRequests(): Promise<{ nudged: number; skipped: number }> {
  const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const stale = await prisma.mentorshipRequest.findMany({
    where: { status: 'PENDING', createdAt: { lt: cutoff } },
    orderBy: { createdAt: 'asc' },
    take: 200,
    select: {
      id: true,
      message: true,
      fromMentee: { select: { userId: true } },
      toMentor: { select: { userId: true } },
    },
  });

  const seen = new Set<string>();
  let nudged = 0;
  let skipped = 0;
  for (const request of stale) {
    if (seen.has(request.toMentor.userId)) {
      skipped++;
      continue;
    }
    seen.add(request.toMentor.userId);
    await notify(request.toMentor.userId, 'REQUEST_RECEIVED', {
      requestId: request.id,
      counterpartUserId: request.fromMentee.userId,
      message: request.message,
    }, { dedupeKey: `REQUEST_RECEIVED:nudge:${request.id}` });
    nudged++;
  }
  return { nudged, skipped };
}

export async function expireDueMentorshipRequests(): Promise<{ expired: number; failed: number }> {
  const due = await prisma.mentorshipRequest.findMany({
    where: { status: 'PENDING', expiresAt: { lt: new Date() } },
    select: {
      id: true,
      fromMentee: { select: { userId: true } },
      toMentor: { select: { userId: true } },
    },
  });
  if (due.length === 0) return { expired: 0, failed: 0 };

  return runRequestExpiry(
    due.map((request) => ({
      id: request.id,
      menteeUserId: request.fromMentee.userId,
      mentorUserId: request.toMentor.userId,
    })),
    {
      markExpired: async (id) => {
        const result = await prisma.mentorshipRequest.updateMany({
          where: { id, status: 'PENDING', expiresAt: { lt: new Date() } },
          data: { status: 'EXPIRED', respondedAt: new Date() },
        });
        return result.count === 1;
      },
      notify: (userId, requestId) => notify(userId, 'REQUEST_EXPIRED', { requestId }),
    },
  );
}
