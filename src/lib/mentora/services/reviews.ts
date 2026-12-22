import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { notify } from '@/lib/mentora/notifications';

export class ReviewServiceError extends Error {
  readonly code: 'notFound' | 'forbidden' | 'invalidStatus' | 'alreadyReviewed' | 'selfReview';

  constructor(code: ReviewServiceError['code']) {
    super(code);
    this.code = code;
    this.name = 'ReviewServiceError';
  }
}

export async function postSessionReview(input: {
  userId: string;
  sessionId: string;
  rating: number;
  comment?: string | null;
  isPublic?: boolean;
}): Promise<{ id: string; mentorUserId: string }> {
  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "Session" WHERE id = ${input.sessionId} FOR UPDATE
      `;
      if (!locked.length) throw new ReviewServiceError('notFound');
      const session = await tx.session.findUnique({
        where: { id: input.sessionId },
        select: {
          id: true,
          status: true,
          mentorshipId: true,
          mentorship: {
            select: {
              mentorProfile: { select: { userId: true } },
              menteeProfile: { select: { userId: true } },
            },
          },
        },
      });
      if (!session) throw new ReviewServiceError('notFound');
      if (session.mentorship.menteeProfile.userId !== input.userId) throw new ReviewServiceError('forbidden');
      if (session.mentorship.mentorProfile.userId === input.userId) throw new ReviewServiceError('selfReview');
      if (session.status !== 'COMPLETED') throw new ReviewServiceError('invalidStatus');
      const existing = await tx.review.findFirst({
        where: { sessionId: session.id, authorUserId: input.userId },
        select: { id: true },
      });
      if (existing) throw new ReviewServiceError('alreadyReviewed');

      const created = await tx.review.create({
        data: {
          mentorshipId: session.mentorshipId,
          sessionId: session.id,
          authorUserId: input.userId,
          rating: input.rating,
          comment: input.comment ?? null,
          isPublic: input.isPublic ?? true,
        },
        select: { id: true },
      });
      await notify(session.mentorship.mentorProfile.userId, 'REVIEW_RECEIVED', {
        reviewId: created.id,
        sessionId: session.id,
        rating: input.rating,
      }, { tx, dedupeKey: `review-received:${created.id}` });
      return { ...created, mentorUserId: session.mentorship.mentorProfile.userId };
    });
  } catch (error) {
    if (error instanceof ReviewServiceError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ReviewServiceError('alreadyReviewed');
    }
    throw error;
  }
}
