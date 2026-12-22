import 'server-only';
import type { NotificationType, Prisma } from '@prisma/client';
import { notify } from '../notifications';

export type MentoraEvent =
  | {
      type: 'session.scheduled' | 'session.cancelled' | 'session.completed' | 'session.reminder';
      recipientUserId: string;
      sessionId: string;
      mentorshipId: string;
      counterpartUserId: string;
      scheduledAt: string;
      durationMinutes?: number;
      meetingUrl?: string | null;
      reason?: string;
    }
  | {
      type: 'mentorship.paused' | 'mentorship.resumed' | 'mentorship.completed' | 'mentorship.terminated';
      recipientUserId: string;
      mentorshipId: string;
      counterpartUserId?: string;
    }
  | {
      type: 'message.received';
      recipientUserId: string;
      mentorshipId: string;
      messageId: string;
    }
  | {
      type: 'mentor.suspended' | 'mentor.reinstated';
      recipientUserId: string;
      mentorProfileId: string;
    };

/** Persist a typed domain event as an in-app notification and email outbox item. */
export async function emitMentoraEvent(event: MentoraEvent, tx?: Prisma.TransactionClient): Promise<void> {
  const opts = tx ? { tx } : {};
  switch (event.type) {
    case 'session.scheduled':
      await notify(event.recipientUserId, 'SESSION_SCHEDULED', {
        sessionId: event.sessionId,
        mentorshipId: event.mentorshipId,
        counterpartUserId: event.counterpartUserId,
        scheduledAt: event.scheduledAt,
        durationMinutes: event.durationMinutes ?? 45,
      }, { ...opts, dedupeKey: `session-scheduled:${event.sessionId}` });
      return;
    case 'session.cancelled':
      await notify(event.recipientUserId, 'SESSION_CANCELLED', {
        sessionId: event.sessionId,
        mentorshipId: event.mentorshipId,
        counterpartUserId: event.counterpartUserId,
        scheduledAt: event.scheduledAt,
        reason: event.reason ?? '',
      }, { ...opts, dedupeKey: `session-cancelled:${event.sessionId}` });
      return;
    case 'session.completed':
      await notify(event.recipientUserId, 'SESSION_COMPLETED', {
        sessionId: event.sessionId,
        mentorshipId: event.mentorshipId,
        counterpartUserId: event.counterpartUserId,
        scheduledAt: event.scheduledAt,
      }, { ...opts, dedupeKey: `session-completed:${event.sessionId}` });
      return;
    case 'session.reminder':
      await notify(event.recipientUserId, 'SESSION_REMINDER', {
        sessionId: event.sessionId,
        mentorshipId: event.mentorshipId,
        counterpartUserId: event.counterpartUserId,
        scheduledAt: event.scheduledAt,
        meetingUrl: event.meetingUrl ?? null,
      }, { ...opts, dedupeKey: `session-reminder:${event.sessionId}` });
      return;
    case 'mentorship.paused':
    case 'mentorship.resumed':
    case 'mentorship.completed':
    case 'mentorship.terminated': {
      const notificationType = {
        'mentorship.paused': 'MENTORSHIP_PAUSED',
        'mentorship.resumed': 'MENTORSHIP_RESUMED',
        'mentorship.completed': 'MENTORSHIP_COMPLETED',
        'mentorship.terminated': 'MENTORSHIP_TERMINATED',
      }[event.type] as NotificationType;
      await notify(event.recipientUserId, notificationType, {
        mentorshipId: event.mentorshipId,
        ...(event.counterpartUserId ? { counterpartUserId: event.counterpartUserId } : {}),
      }, { ...opts, dedupeKey: `${event.type}:${event.mentorshipId}` });
      return;
    }
    case 'message.received':
      await notify(event.recipientUserId, 'NEW_MESSAGE', {
        mentorshipId: event.mentorshipId,
        messageId: event.messageId,
      }, { ...opts, email: false, dedupeKey: `NEW_MESSAGE:thread:${event.mentorshipId}` });
      return;
    case 'mentor.suspended':
    case 'mentor.reinstated':
      await notify(
        event.recipientUserId,
        event.type === 'mentor.suspended' ? 'MENTOR_SUSPENDED' : 'MENTOR_REINSTATED',
        { mentorProfileId: event.mentorProfileId },
        { ...opts, dedupeKey: `${event.type}:${event.mentorProfileId}:${Date.now()}` },
      );
  }
}
