import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { emitMentoraEvent } from '@/lib/mentora/events/emit';
import { mentorCanAct } from '@/lib/mentora/mentor-moderation';

export class MessageServiceError extends Error {
  readonly code: 'notFound' | 'forbidden' | 'invalidStatus' | 'mentorSuspended' | 'invalidCursor';

  constructor(code: MessageServiceError['code']) {
    super(code);
    this.code = code;
    this.name = 'MessageServiceError';
  }
}

function fail(code: ConstructorParameters<typeof MessageServiceError>[0]): never {
  throw new MessageServiceError(code);
}

async function membership(tx: Prisma.TransactionClient, userId: string, mentorshipId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Mentorship" WHERE id = ${mentorshipId} FOR UPDATE
  `;
  if (!rows.length) fail('notFound');
  const mentorship = await tx.mentorship.findUnique({
    where: { id: mentorshipId },
    include: {
      mentorProfile: { select: { userId: true, status: true } },
      menteeProfile: { select: { userId: true } },
    },
  });
  if (!mentorship) fail('notFound');
  const isMentor = mentorship.mentorProfile.userId === userId;
  const isMentee = mentorship.menteeProfile.userId === userId;
  if (!isMentor && !isMentee) fail('forbidden');
  return { mentorship, isMentor };
}

export async function sendMentorshipMessage(input: {
  userId: string;
  mentorshipId: string;
  body: string;
  attachmentUrl: string | null;
}): Promise<{ id: string }> {
  return prisma.$transaction(async (tx) => {
    const { mentorship, isMentor } = await membership(tx, input.userId, input.mentorshipId);
    if (mentorship.status === 'TERMINATED' || mentorship.status === 'COMPLETED') fail('invalidStatus');
    if (!mentorCanAct(mentorship.mentorProfile.status)) fail('mentorSuspended');
    const recipientUserId = isMentor ? mentorship.menteeProfile.userId : mentorship.mentorProfile.userId;
    const message = await tx.mentorshipMessage.create({
      data: {
        mentorshipId: mentorship.id,
        senderUserId: input.userId,
        body: input.body,
        attachmentUrl: input.attachmentUrl,
      },
      select: { id: true },
    });
    await emitMentoraEvent({
      type: 'message.received',
      recipientUserId,
      mentorshipId: mentorship.id,
      messageId: message.id,
    }, tx);
    return message;
  });
}

export async function listMentorshipMessages(input: {
  userId: string;
  mentorshipId: string;
  before?: string | null;
  limit?: number;
}) {
  const mentorship = await prisma.mentorship.findUnique({
    where: { id: input.mentorshipId },
    select: {
      id: true,
      mentorProfile: { select: { userId: true } },
      menteeProfile: { select: { userId: true } },
    },
  });
  if (!mentorship) fail('notFound');
  if (mentorship.mentorProfile.userId !== input.userId && mentorship.menteeProfile.userId !== input.userId) fail('forbidden');
  const limit = Math.min(100, Math.max(1, input.limit ?? 50));
  let beforeDate: Date | null = null;
  if (input.before) {
    const cursor = await prisma.mentorshipMessage.findUnique({
      where: { id: input.before },
      select: { mentorshipId: true, sentAt: true },
    });
    if (!cursor || cursor.mentorshipId !== mentorship.id) fail('invalidCursor');
    beforeDate = cursor.sentAt;
  }
  const rows = await prisma.mentorshipMessage.findMany({
    where: {
      mentorshipId: mentorship.id,
      ...(beforeDate ? { OR: [
        { sentAt: { lt: beforeDate } },
        { sentAt: beforeDate, id: { lt: input.before! } },
      ] } : {}),
    },
    orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    select: { id: true, body: true, senderUserId: true, sentAt: true, attachmentUrl: true },
  });
  const hasMore = rows.length > limit;
  const messages = rows.slice(0, limit).reverse();
  return {
    messages,
    hasMore,
    nextCursor: hasMore ? messages[0]?.id ?? null : null,
  };
}

export async function markMentorshipMessageRead(input: { userId: string; messageId: string }): Promise<void> {
  const message = await prisma.mentorshipMessage.findUnique({
    where: { id: input.messageId },
    select: {
      senderUserId: true,
      readByOtherAt: true,
      mentorship: {
        select: {
          mentorProfile: { select: { userId: true } },
          menteeProfile: { select: { userId: true } },
        },
      },
    },
  });
  if (!message) fail('notFound');
  if (message.mentorship.mentorProfile.userId !== input.userId && message.mentorship.menteeProfile.userId !== input.userId) fail('forbidden');
  if (message.senderUserId === input.userId) fail('forbidden');
  if (message.readByOtherAt) return;
  await prisma.mentorshipMessage.updateMany({
    where: { id: input.messageId, readByOtherAt: null },
    data: { readByOtherAt: new Date() },
  });
}

export async function markMentorshipThreadRead(input: { userId: string; mentorshipId: string }): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const { mentorship } = await membership(tx, input.userId, input.mentorshipId);
    const updated = await tx.mentorshipMessage.updateMany({
      where: {
        mentorshipId: mentorship.id,
        senderUserId: { not: input.userId },
        readByOtherAt: null,
      },
      data: { readByOtherAt: new Date() },
    });
    await tx.notification.updateMany({
      where: {
        userId: input.userId,
        type: 'NEW_MESSAGE',
        dedupeKey: `NEW_MESSAGE:thread:${mentorship.id}`,
      },
      data: { readAt: new Date(), dedupeKey: null },
    });
    return updated.count;
  });
}
