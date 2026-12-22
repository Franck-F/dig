import 'server-only';

import { MentorshipStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export class ModerationServiceError extends Error {
  readonly code: 'notFound' | 'alreadyClosed';

  constructor(code: ModerationServiceError['code']) {
    super(code);
    this.code = code;
    this.name = 'ModerationServiceError';
  }
}

export function getMentorReminderTarget(mentorProfileId: string) {
  return prisma.mentorProfile.findUnique({
    where: { id: mentorProfileId },
    select: {
      id: true,
      user: { select: { name: true, firstName: true, lastName: true, email: true } },
    },
  });
}

export function getMentorshipReminderTarget(mentorshipId: string) {
  return prisma.mentorship.findUnique({
    where: { id: mentorshipId },
    select: {
      id: true,
      mentorProfile: {
        select: { user: { select: { name: true, firstName: true, lastName: true, email: true } } },
      },
      menteeProfile: {
        select: { user: { select: { name: true, firstName: true, lastName: true, email: true } } },
      },
    },
  });
}

export async function closeMentorshipAsAdmin(input: { mentorshipId: string; note: string | null }) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.mentorship.findUnique({
      where: { id: input.mentorshipId },
      select: { id: true, status: true },
    });
    if (!current) throw new ModerationServiceError('notFound');
    if (current.status === MentorshipStatus.COMPLETED || current.status === MentorshipStatus.TERMINATED) {
      throw new ModerationServiceError('alreadyClosed');
    }
    const changed = await tx.mentorship.updateMany({
      where: {
        id: current.id,
        status: { notIn: [MentorshipStatus.COMPLETED, MentorshipStatus.TERMINATED] },
      },
      data: { status: MentorshipStatus.COMPLETED, endedAt: new Date(), closingNote: input.note },
    });
    if (changed.count !== 1) throw new ModerationServiceError('alreadyClosed');

    const now = new Date();
    const cancelled = await tx.session.updateMany({
      where: { mentorshipId: current.id, status: 'SCHEDULED', scheduledAt: { gt: now } },
      data: { status: 'CANCELLED', cancellationReason: 'Mentorat terminé par l’administration' },
    });
    return { id: current.id, from: current.status, cancelledSessions: cancelled.count };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export function getReviewForHandling(reviewId: string) {
  return prisma.review.findUnique({ where: { id: reviewId }, select: { id: true, rating: true } });
}
