import 'server-only';

import type { SessionFormat } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { emitMentoraEvent } from '@/lib/mentora/events/emit';
import { getAvailableSlots } from '@/lib/mentora/scheduling';
import { buildVisioRoomUrl } from '@/lib/mentora/visio';
import { canBookInMentorship, hasSessionConflict } from '@/lib/mentora/booking';
import { mentorCanAct } from '@/lib/mentora/mentor-moderation';

export class SessionServiceError extends Error {
  readonly code: 'notFound' | 'forbidden' | 'invalidStatus' | 'invalidWindow' | 'slotTaken' | 'sessionConflict' | 'mentorSuspended' | 'invalidFormat';

  constructor(code: SessionServiceError['code']) {
    super(code);
    this.code = code;
    this.name = 'SessionServiceError';
  }
}

function fail(code: SessionServiceError['code']): never {
  throw new SessionServiceError(code);
}

type SessionMembership = {
  mentorProfile: { userId: string };
  menteeProfile: { userId: string };
};

function actorFor(userId: string, mentorship: SessionMembership): 'mentor' | 'mentee' | 'outsider' {
  if (mentorship.mentorProfile.userId === userId) return 'mentor';
  if (mentorship.menteeProfile.userId === userId) return 'mentee';
  return 'outsider';
}

async function lockSession(tx: Prisma.TransactionClient, sessionId: string): Promise<void> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Session" WHERE id = ${sessionId} FOR UPDATE
  `;
  if (rows.length === 0) fail('notFound');
}

function overlapError(error: unknown): SessionServiceError | null {
  if (!error || typeof error !== 'object') return null;
  const candidate = error as { code?: unknown; message?: unknown; meta?: { code?: unknown; message?: unknown } };
  const details = `${String(candidate.message ?? '')} ${String(candidate.meta?.message ?? '')}`;
  if (details.includes('Session_mentor_no_scheduled_overlap')) return new SessionServiceError('slotTaken');
  if (details.includes('Session_mentee_no_scheduled_overlap')) return new SessionServiceError('sessionConflict');
  if (candidate.meta?.code === '23P01') return new SessionServiceError('slotTaken');
  return null;
}

export async function scheduleSession(input: {
  actorUserId: string;
  mentorshipId: string;
  scheduledAt: Date;
  durationMinutes: number;
  format: SessionFormat;
  location: string | null;
  meetingUrl: string | null;
  agenda: string | null;
}): Promise<{ id: string }> {
  const now = new Date();
  if (!Number.isFinite(input.scheduledAt.getTime())) fail('invalidWindow');
  if (input.scheduledAt.getTime() < now.getTime() + 60 * 60 * 1000) fail('invalidWindow');
  if (input.scheduledAt.getTime() > now.getTime() + 56 * 86400 * 1000) fail('invalidWindow');

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const mentorship = await tx.mentorship.findUnique({
        where: { id: input.mentorshipId },
        include: {
          mentorProfile: { select: { id: true, userId: true, timezone: true, status: true } },
          menteeProfile: { select: { id: true, userId: true } },
        },
      });
      if (!mentorship) fail('notFound');
      const actor = actorFor(input.actorUserId, mentorship);
      if (actor === 'outsider') fail('forbidden');
      if (!canBookInMentorship(mentorship.status)) fail('invalidStatus');
      if (!mentorCanAct(mentorship.mentorProfile.status)) fail('mentorSuspended');
      const meetingUrl = actor === 'mentor' ? input.meetingUrl : null;

      // These short profile locks serialize concurrent schedule checks; the
      // PostgreSQL exclusion constraints below remain the final race guard.
      await tx.$queryRaw`SELECT id FROM "MentorProfile" WHERE id = ${mentorship.mentorProfile.id} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "MenteeProfile" WHERE id = ${mentorship.menteeProfile.id} FOR UPDATE`;
      const fresh = await tx.mentorship.findUnique({
        where: { id: mentorship.id },
        select: { status: true },
      });
      if (!fresh || !canBookInMentorship(fresh.status)) fail('invalidStatus');

      const rules = await tx.availabilityRule.findMany({ where: { mentorProfileId: mentorship.mentorProfile.id } });
      const exceptions = await tx.availabilityException.findMany({ where: { mentorProfileId: mentorship.mentorProfile.id } });
      const mentorBooked = await tx.session.findMany({
        where: { mentorProfileId: mentorship.mentorProfile.id, status: 'SCHEDULED' },
        select: { scheduledAt: true, durationMinutes: true },
      });
      const menteeBooked = await tx.session.findMany({
        where: { menteeProfileId: mentorship.menteeProfile.id, status: 'SCHEDULED' },
        select: { scheduledAt: true, durationMinutes: true },
      });

      const slots = getAvailableSlots({
        mentorTimezone: mentorship.mentorProfile.timezone,
        rules,
        exceptions,
        bookedSessions: mentorBooked,
        fromUtc: new Date(input.scheduledAt.getTime() - 60_000),
        toUtc: new Date(input.scheduledAt.getTime() + (input.durationMinutes + 1) * 60_000),
        durationMinutes: input.durationMinutes,
        slotStepMinutes: 15,
        minNoticeHours: 1,
      });
      if (!slots.some((slot) => slot.startUtc.getTime() === input.scheduledAt.getTime())) fail('slotTaken');
      if (hasSessionConflict({ start: input.scheduledAt, durationMinutes: input.durationMinutes }, menteeBooked)) {
        fail('sessionConflict');
      }

      const endsAt = new Date(input.scheduledAt.getTime() + input.durationMinutes * 60_000);
      const created = await tx.session.create({
        data: {
          mentorshipId: mentorship.id,
          mentorProfileId: mentorship.mentorProfile.id,
          menteeProfileId: mentorship.menteeProfile.id,
          scheduledAt: input.scheduledAt,
          endsAt,
          durationMinutes: input.durationMinutes,
          format: input.format,
          location: input.location,
          meetingUrl,
          agenda: input.agenda,
          status: 'SCHEDULED',
        },
        select: { id: true },
      });

      if (input.format === 'REMOTE_VIDEO' && !meetingUrl) {
        const autoUrl = buildVisioRoomUrl(created.id);
        if (autoUrl) {
          await tx.session.update({ where: { id: created.id }, data: { meetingUrl: autoUrl } });
        }
      }
      const otherUserId = actor === 'mentor' ? mentorship.menteeProfile.userId : mentorship.mentorProfile.userId;
      await emitMentoraEvent({
        type: 'session.scheduled',
        recipientUserId: otherUserId,
        sessionId: created.id,
        mentorshipId: input.mentorshipId,
        scheduledAt: input.scheduledAt.toISOString(),
        durationMinutes: input.durationMinutes,
        counterpartUserId: input.actorUserId,
      }, tx);
      return {
        ...created,
      };
    });
    return { id: outcome.id };
  } catch (error) {
    const conflict = overlapError(error);
    if (conflict) throw conflict;
    throw error;
  }
}

/** Move an existing scheduled session into an available slot atomically. */
export async function rescheduleSession(input: { actorUserId: string; sessionId: string; scheduledAt: Date }): Promise<{ mentorshipId: string }> {
  const now = new Date();
  if (!Number.isFinite(input.scheduledAt.getTime()) || input.scheduledAt.getTime() < now.getTime() + 60 * 60_000 || input.scheduledAt.getTime() > now.getTime() + 56 * 86400_000) fail('invalidWindow');
  try {
    return await prisma.$transaction(async (tx) => {
      await lockSession(tx, input.sessionId);
      const session = await tx.session.findUnique({
        where: { id: input.sessionId },
        include: {
          mentorship: {
            include: {
              mentorProfile: { select: { id: true, userId: true, timezone: true, status: true } },
              menteeProfile: { select: { id: true, userId: true } },
            },
          },
        },
      });
      if (!session) fail('notFound');
      const actor = actorFor(input.actorUserId, session.mentorship);
      if (actor === 'outsider') fail('forbidden');
      if (session.status !== 'SCHEDULED' || session.scheduledAt <= now || !canBookInMentorship(session.mentorship.status)) fail('invalidStatus');
      if (!mentorCanAct(session.mentorship.mentorProfile.status)) fail('mentorSuspended');

      await tx.$queryRaw`SELECT id FROM "MentorProfile" WHERE id = ${session.mentorProfileId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "MenteeProfile" WHERE id = ${session.menteeProfileId} FOR UPDATE`;
      const [rules, exceptions, mentorBooked, menteeBooked] = await Promise.all([
        tx.availabilityRule.findMany({ where: { mentorProfileId: session.mentorProfileId } }),
        tx.availabilityException.findMany({ where: { mentorProfileId: session.mentorProfileId } }),
        tx.session.findMany({ where: { mentorProfileId: session.mentorProfileId, status: 'SCHEDULED', id: { not: session.id } }, select: { scheduledAt: true, durationMinutes: true } }),
        tx.session.findMany({ where: { menteeProfileId: session.menteeProfileId, status: 'SCHEDULED', id: { not: session.id } }, select: { scheduledAt: true, durationMinutes: true } }),
      ]);
      const slots = getAvailableSlots({ mentorTimezone: session.mentorship.mentorProfile.timezone, rules, exceptions, bookedSessions: mentorBooked, fromUtc: new Date(input.scheduledAt.getTime() - 60_000), toUtc: new Date(input.scheduledAt.getTime() + (session.durationMinutes + 1) * 60_000), durationMinutes: session.durationMinutes, slotStepMinutes: 15, minNoticeHours: 1 });
      if (!slots.some((slot) => slot.startUtc.getTime() === input.scheduledAt.getTime())) fail('slotTaken');
      if (hasSessionConflict({ start: input.scheduledAt, durationMinutes: session.durationMinutes }, menteeBooked)) fail('sessionConflict');
      await tx.session.update({ where: { id: session.id }, data: { scheduledAt: input.scheduledAt, endsAt: new Date(input.scheduledAt.getTime() + session.durationMinutes * 60_000) } });
      return { mentorshipId: session.mentorshipId };
    });
  } catch (error) {
    const conflict = overlapError(error);
    if (conflict) throw conflict;
    throw error;
  }
}

/** Book a first session directly from an active mentor profile. No payment is
 * involved: the selected slot is confirmed immediately and starts an ad-hoc
 * mentorship when this pair does not already have an active relationship. */
export async function scheduleSessionWithMentor(input: {
  actorUserId: string;
  mentorProfileId: string;
  scheduledAt: Date;
  durationMinutes: number;
  format: SessionFormat;
  location: string | null;
  agenda: string | null;
}): Promise<{ id: string; mentorshipId: string }> {
  const now = new Date();
  if (!Number.isFinite(input.scheduledAt.getTime())) fail('invalidWindow');
  if (input.scheduledAt.getTime() < now.getTime() + 60 * 60 * 1000) fail('invalidWindow');
  if (input.scheduledAt.getTime() > now.getTime() + 56 * 86400_000) fail('invalidWindow');

  try {
    return await prisma.$transaction(async (tx) => {
      const [mentee, mentor] = await Promise.all([
        tx.menteeProfile.findUnique({ where: { userId: input.actorUserId }, select: { id: true, userId: true } }),
        tx.mentorProfile.findUnique({ where: { id: input.mentorProfileId }, select: { id: true, userId: true, timezone: true, status: true, isAcceptingMentees: true, maxConcurrentMentees: true, supportedFormats: true } }),
      ]);
      if (!mentee || !mentor || mentor.status !== 'ACTIVE' || !mentor.isAcceptingMentees) fail('notFound');
      if (mentor.userId === input.actorUserId) fail('forbidden');
      const requiredFormat = input.format === 'IN_PERSON' ? 'IN_PERSON' : 'REMOTE';
      if (!mentor.supportedFormats.includes(requiredFormat) && !mentor.supportedFormats.includes('HYBRID')) fail('invalidFormat');

      // Serialise booking/capacity checks for this mentor and mentee. The
      // exclusion constraints remain the final guard against overlapping slots.
      await tx.$queryRaw`SELECT id FROM "MentorProfile" WHERE id = ${mentor.id} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "MenteeProfile" WHERE id = ${mentee.id} FOR UPDATE`;

      let mentorship = await tx.mentorship.findUnique({
        where: { mentorProfileId_menteeProfileId: { mentorProfileId: mentor.id, menteeProfileId: mentee.id } },
        select: { id: true, status: true },
      });
      if (mentorship && mentorship.status !== 'ACTIVE') fail('invalidStatus');
      if (!mentorship) {
        const activeCount = await tx.mentorship.count({ where: { mentorProfileId: mentor.id, status: 'ACTIVE' } });
        if (activeCount >= mentor.maxConcurrentMentees) fail('invalidStatus');
        mentorship = await tx.mentorship.create({
          data: {
            mentorProfileId: mentor.id,
            menteeProfileId: mentee.id,
            agreedFrequency: 'AD_HOC',
            agreedFormat: input.format === 'IN_PERSON' ? 'IN_PERSON' : 'REMOTE',
          },
          select: { id: true, status: true },
        });
      }

      const rules = await tx.availabilityRule.findMany({ where: { mentorProfileId: mentor.id } });
      const exceptions = await tx.availabilityException.findMany({ where: { mentorProfileId: mentor.id } });
      const [mentorBooked, menteeBooked] = await Promise.all([
        tx.session.findMany({ where: { mentorProfileId: mentor.id, status: 'SCHEDULED' }, select: { scheduledAt: true, durationMinutes: true } }),
        tx.session.findMany({ where: { menteeProfileId: mentee.id, status: 'SCHEDULED' }, select: { scheduledAt: true, durationMinutes: true } }),
      ]);
      const slots = getAvailableSlots({
        mentorTimezone: mentor.timezone,
        rules,
        exceptions,
        bookedSessions: mentorBooked,
        fromUtc: new Date(input.scheduledAt.getTime() - 60_000),
        toUtc: new Date(input.scheduledAt.getTime() + (input.durationMinutes + 1) * 60_000),
        durationMinutes: input.durationMinutes,
        slotStepMinutes: 15,
        minNoticeHours: 1,
      });
      if (!slots.some((slot) => slot.startUtc.getTime() === input.scheduledAt.getTime())) fail('slotTaken');
      if (hasSessionConflict({ start: input.scheduledAt, durationMinutes: input.durationMinutes }, menteeBooked)) fail('sessionConflict');

      const endsAt = new Date(input.scheduledAt.getTime() + input.durationMinutes * 60_000);
      const created = await tx.session.create({
        data: {
          mentorshipId: mentorship.id,
          mentorProfileId: mentor.id,
          menteeProfileId: mentee.id,
          scheduledAt: input.scheduledAt,
          endsAt,
          durationMinutes: input.durationMinutes,
          format: input.format,
          location: input.location,
          agenda: input.agenda,
          status: 'SCHEDULED',
        },
        select: { id: true },
      });
      if (input.format === 'REMOTE_VIDEO') {
        const meetingUrl = buildVisioRoomUrl(created.id);
        if (meetingUrl) await tx.session.update({ where: { id: created.id }, data: { meetingUrl } });
      }
      await emitMentoraEvent({
        type: 'session.scheduled',
        recipientUserId: mentor.userId,
        sessionId: created.id,
        mentorshipId: mentorship.id,
        scheduledAt: input.scheduledAt.toISOString(),
        durationMinutes: input.durationMinutes,
        counterpartUserId: input.actorUserId,
      }, tx);
      return { id: created.id, mentorshipId: mentorship.id };
    });
  } catch (error) {
    const conflict = overlapError(error);
    if (conflict) throw conflict;
    throw error;
  }
}

export async function cancelSession(input: {
  actorUserId: string;
  sessionId: string;
  reason: string;
}): Promise<{ mentorshipId: string }> {
  const outcome = await prisma.$transaction(async (tx) => {
    await lockSession(tx, input.sessionId);
    const session = await tx.session.findUnique({
      where: { id: input.sessionId },
      include: {
        mentorship: {
          include: {
            mentorProfile: { select: { userId: true } },
            menteeProfile: { select: { userId: true } },
          },
        },
      },
    });
    if (!session) fail('notFound');
    const actor = actorFor(input.actorUserId, session.mentorship);
    if (actor === 'outsider') fail('forbidden');
    const now = new Date();
    if (session.status !== 'SCHEDULED' || session.scheduledAt <= now) fail('invalidStatus');
    const changed = await tx.session.updateMany({
      where: { id: session.id, status: 'SCHEDULED', scheduledAt: { gt: now } },
      data: { status: 'CANCELLED', cancellationReason: input.reason, cancelledById: input.actorUserId },
    });
    if (changed.count !== 1) fail('invalidStatus');
    const outcome = {
      mentorshipId: session.mentorshipId,
      otherUserId: actor === 'mentor' ? session.mentorship.menteeProfile.userId : session.mentorship.mentorProfile.userId,
      scheduledAt: session.scheduledAt,
    };
    await emitMentoraEvent({
      type: 'session.cancelled',
      recipientUserId: outcome.otherUserId,
      sessionId: input.sessionId,
      mentorshipId: outcome.mentorshipId,
      reason: input.reason,
      scheduledAt: outcome.scheduledAt.toISOString(),
      counterpartUserId: input.actorUserId,
    }, tx);
    return outcome;
  });
  return { mentorshipId: outcome.mentorshipId };
}

export async function completeSession(input: { actorUserId: string; sessionId: string }): Promise<{ mentorshipId: string }> {
  const outcome = await prisma.$transaction(async (tx) => {
    await lockSession(tx, input.sessionId);
    const session = await tx.session.findUnique({
      where: { id: input.sessionId },
      include: {
        mentorship: {
          include: {
            mentorProfile: { select: { userId: true } },
            menteeProfile: { select: { userId: true } },
          },
        },
      },
    });
    if (!session) fail('notFound');
    const actor = actorFor(input.actorUserId, session.mentorship);
    if (actor !== 'mentor') fail('forbidden');
    if ((session.status !== 'SCHEDULED' && session.status !== 'IN_PROGRESS') || session.scheduledAt > new Date()) {
      fail('invalidStatus');
    }
    const changed = await tx.session.updateMany({
      where: { id: session.id, status: { in: ['SCHEDULED', 'IN_PROGRESS'] }, scheduledAt: { lte: new Date() } },
      data: { status: 'COMPLETED' },
    });
    if (changed.count !== 1) fail('invalidStatus');
    const outcome = { mentorshipId: session.mentorshipId, menteeUserId: session.mentorship.menteeProfile.userId, scheduledAt: session.scheduledAt };
    await emitMentoraEvent({
      type: 'session.completed',
      recipientUserId: outcome.menteeUserId,
      sessionId: input.sessionId,
      mentorshipId: outcome.mentorshipId,
      scheduledAt: outcome.scheduledAt.toISOString(),
      counterpartUserId: input.actorUserId,
    }, tx);
    return outcome;
  });
  return { mentorshipId: outcome.mentorshipId };
}

export async function markSessionNoShow(input: { actorUserId: string; sessionId: string }): Promise<{ mentorshipId: string }> {
  return prisma.$transaction(async (tx) => {
    await lockSession(tx, input.sessionId);
    const session = await tx.session.findUnique({
      where: { id: input.sessionId },
      include: {
        mentorship: {
          include: {
            mentorProfile: { select: { userId: true } },
            menteeProfile: { select: { userId: true } },
          },
        },
      },
    });
    if (!session) fail('notFound');
    if (actorFor(input.actorUserId, session.mentorship) !== 'mentor') fail('forbidden');
    if (session.status !== 'SCHEDULED' || session.scheduledAt > new Date()) fail('invalidStatus');
    const changed = await tx.session.updateMany({
      where: { id: session.id, status: 'SCHEDULED', scheduledAt: { lte: new Date() } },
      data: { status: 'NO_SHOW' },
    });
    if (changed.count !== 1) fail('invalidStatus');
    return { mentorshipId: session.mentorshipId };
  });
}

export async function updateSessionNotes(input: {
  actorUserId: string;
  sessionId: string;
  sharedNotes?: string | null;
  mentorNotesPrivate?: string | null;
}): Promise<{ mentorshipId: string }> {
  return prisma.$transaction(async (tx) => {
    await lockSession(tx, input.sessionId);
    const session = await tx.session.findUnique({
      where: { id: input.sessionId },
      include: {
        mentorship: {
          include: {
            mentorProfile: { select: { userId: true } },
            menteeProfile: { select: { userId: true } },
          },
        },
      },
    });
    if (!session) fail('notFound');
    const actor = actorFor(input.actorUserId, session.mentorship);
    if (actor === 'outsider') fail('forbidden');
    if (input.mentorNotesPrivate !== undefined && actor !== 'mentor') fail('forbidden');
    const data: Prisma.SessionUpdateInput = {};
    if (input.sharedNotes !== undefined) data.sharedNotes = input.sharedNotes;
    if (input.mentorNotesPrivate !== undefined) data.mentorNotesPrivate = input.mentorNotesPrivate;
    await tx.session.update({ where: { id: session.id }, data });
    return { mentorshipId: session.mentorshipId };
  });
}
