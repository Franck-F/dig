'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { logAdmin } from '@/lib/audit/log';
import { enqueueEmails } from '@/lib/email/queue';
import { escapeHtml } from '@/lib/email/escape-html';
import { getAppUrl } from '@/lib/app-url';
import { MentorServiceError, reinstateMentor, suspendMentor as suspend } from '@/lib/mentora/services/mentors';
import {
  closeMentorshipAsAdmin,
  getMentorReminderTarget,
  getMentorshipReminderTarget,
  getReviewForHandling,
  ModerationServiceError,
} from '@/lib/mentora/services/moderation';
import { MentoratError, requireAdmin } from './_helpers';

/**
 * Quick-action server actions exposed on `/mentora/admin/moderation`.
 * Every action is admin-only, audit-logged, and conservatively scoped:
 *   - `suspendMentor` flips a profile to SUSPENDED; `reactivateMentor` only
 *     undoes that. A suspended mentor cannot accept requests, message or
 *     have sessions booked (checked in those actions); ACTIVE mentorships
 *     and planned sessions are not touched yet (phase 2f).
 *   - `sendMentorReminder` / `pingMentorship` send a transactional email
 *     via Resend (no in-app notification yet — adding a SYSTEM_REMINDER
 *     enum value requires a migration; the email is enough for v1 and
 *     keeps the action stateless on the schema side).
 *   - `closeMentorship` flips status to COMPLETED (the soft-end variant) —
 *     the admin chooses TERMINATE only via the dashboard, not from here.
 *   - `markReviewHandled` is logged-only: there's no `handledAt` column
 *     on Review, so the audit log is the source of truth.
 */

type ActionResult =
  | { status: 'success' }
  | { status: 'error'; error: string };

function err(error: string): ActionResult {
  return { status: 'error', error };
}
function ok(): ActionResult {
  return { status: 'success' };
}

const ADMIN_GUARD_CODES = new Set(['forbidden', 'two_factor_required']);

/** Role + fresh 2FA (M6); failures surface as 'forbidden' / 'two_factor_required'. */
async function ensureAdmin() {
  try {
    return await requireAdmin();
  } catch (e) {
    if (e instanceof MentoratError) {
      throw new Error(e.code === 'twoFactorRequired' ? 'two_factor_required' : 'forbidden');
    }
    throw e;
  }
}

function fullName(u: { name: string | null; firstName: string | null; lastName: string | null; email: string }) {
  return u.name ?? ([u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.email);
}

const idSchema = z.object({ id: z.string().min(1) });

export async function suspendMentor(input: { id: string }): Promise<ActionResult> {
  try {
    const me = await ensureAdmin();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return err('invalid_input');

    await suspend({ actorUserId: me.userId, mentorProfileId: parsed.data.id });
    revalidatePath('/mentora/admin/moderation');
    revalidatePath('/mentora/admin');
    return ok();
  } catch (e) {
    if (e instanceof MentorServiceError) {
      if (e.code === 'notFound') return err('not_found');
      if (e.code === 'alreadySuspended') return err('already_suspended');
      return err('server_error');
    }
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    console.error('[moderation.suspendMentor]', e);
    return err('server_error');
  }
}

export async function reactivateMentor(input: { id: string }): Promise<ActionResult> {
  try {
    const me = await ensureAdmin();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return err('invalid_input');

    await reinstateMentor({ actorUserId: me.userId, mentorProfileId: parsed.data.id });
    revalidatePath('/mentora/admin/moderation');
    return ok();
  } catch (e) {
    if (e instanceof MentorServiceError) {
      if (e.code === 'notFound') return err('not_found');
      if (e.code === 'notSuspended') return err('not_suspended');
      return err('server_error');
    }
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    return err('server_error');
  }
}

export async function sendMentorReminder(input: { id: string }): Promise<ActionResult> {
  try {
    const me = await ensureAdmin();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return err('invalid_input');

    const mentor = await getMentorReminderTarget(parsed.data.id);
    if (!mentor) return err('not_found');

    const name = fullName(mentor.user);
    const appUrl = getAppUrl();
    const firstName = name.split(' ')[0] ?? name;
    await enqueueEmails(`mentora:manual-mentor-reminder:${mentor.id}:${Date.now()}`, [{
      to: mentor.user.email,
      subject: 'Digizelle Mentorat — pensez à mettre votre profil à jour',
      text:
        `Bonjour ${firstName},\n\n` +
        `Votre profil mentor n'a pas été mis à jour depuis plus de 60 jours. ` +
        `Pour rester visible auprès des mentorées, prenez quelques minutes pour ` +
        `vérifier votre disponibilité, vos compétences et votre bio.\n\n` +
        `→ ${appUrl}/mentora/dashboard/profile/edit\n\n` +
        `Merci pour votre engagement,\nL'équipe Digizelle`,
      html:
        `<p>Bonjour ${escapeHtml(firstName)},</p>` +
        `<p>Votre profil mentor n'a pas été mis à jour depuis plus de 60 jours. ` +
        `Pour rester visible auprès des mentorées, prenez quelques minutes pour ` +
        `vérifier votre disponibilité, vos compétences et votre bio.</p>` +
        `<p><a href="${escapeHtml(appUrl)}/mentora/dashboard/profile/edit">Mettre à jour mon profil</a></p>` +
        `<p>Merci pour votre engagement,<br>L'équipe Digizelle</p>`,
    }]);
    await logAdmin(me.userId, {
      action: 'mentor.reminder',
      targetType: 'MentorProfile',
      targetId: mentor.id,
      payload: { email: mentor.user.email },
    });
    return ok();
  } catch (e) {
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    console.error('[moderation.sendMentorReminder]', e);
    return err('server_error');
  }
}

export async function pingMentorship(input: { id: string }): Promise<ActionResult> {
  try {
    const me = await ensureAdmin();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return err('invalid_input');

    const ms = await getMentorshipReminderTarget(parsed.data.id);
    if (!ms) return err('not_found');

    const both = [ms.mentorProfile.user, ms.menteeProfile.user];
    const appUrl = getAppUrl();
    await Promise.all(
      both.map((u) =>
        enqueueEmails(`mentora:manual-mentorship-reminder:${ms.id}:${u.email}:${Date.now()}`, [{
          to: u.email,
          subject: 'Digizelle Mentorat — relance amicale sur votre mentorship',
          text:
            `Bonjour ${(u.firstName ?? u.name ?? '').split(' ')[0] || ''},\n\n` +
            `Aucune session n'a été planifiée dans votre mentorship depuis plus ` +
            `de 30 jours. Une rapide visio remet souvent les choses en mouvement — ` +
            `pensez à proposer un créneau à votre binôme.\n\n` +
            `→ ${appUrl}/mentora/dashboard\n\n` +
            `L'équipe Digizelle`,
          html:
            `<p>Bonjour ${escapeHtml((u.firstName ?? u.name ?? '').split(' ')[0] || '')},</p>` +
            `<p>Aucune session n'a été planifiée dans votre mentorship depuis plus de 30 jours. ` +
            `Une rapide visio remet souvent les choses en mouvement — pensez à proposer un créneau à votre binôme.</p>` +
            `<p><a href="${escapeHtml(appUrl)}/mentora/dashboard">Ouvrir le tableau de bord</a></p>` +
            `<p>L'équipe Digizelle</p>`,
        }]),
      ),
    );

    await logAdmin(me.userId, {
      action: 'mentorship.reminder',
      targetType: 'Mentorship',
      targetId: ms.id,
      payload: { recipients: both.map((u) => u.email) },
    });
    return ok();
  } catch (e) {
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    console.error('[moderation.pingMentorship]', e);
    return err('server_error');
  }
}

const closeSchema = z.object({
  id: z.string().min(1),
  note: z.string().trim().max(500).optional(),
});

export async function closeMentorship(input: z.input<typeof closeSchema>): Promise<ActionResult> {
  try {
    const me = await ensureAdmin();
    const parsed = closeSchema.safeParse(input);
    if (!parsed.success) return err('invalid_input');

    const ms = await closeMentorshipAsAdmin({
      mentorshipId: parsed.data.id,
      note: parsed.data.note ?? null,
    });
    await logAdmin(me.userId, {
      action: 'mentorship.close',
      targetType: 'Mentorship',
      targetId: ms.id,
      payload: { from: ms.from, note: parsed.data.note ?? null, cancelledSessions: ms.cancelledSessions },
    });
    revalidatePath('/mentora/admin/moderation');
    revalidatePath('/mentora/admin');
    return ok();
  } catch (e) {
    if (e instanceof ModerationServiceError) {
      if (e.code === 'notFound') return err('not_found');
      if (e.code === 'alreadyClosed') return err('already_closed');
    }
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    console.error('[moderation.closeMentorship]', e);
    return err('server_error');
  }
}

export async function markReviewHandled(input: { id: string }): Promise<ActionResult> {
  try {
    const me = await ensureAdmin();
    const parsed = idSchema.safeParse(input);
    if (!parsed.success) return err('invalid_input');

    const review = await getReviewForHandling(parsed.data.id);
    if (!review) return err('not_found');

    // Schema doesn't carry a `handledAt` field on Review, so the audit
    // log is the canonical record. The client UI uses this audit entry
    // to tag the review row as "déjà examiné" on subsequent reloads.
    await logAdmin(me.userId, {
      action: 'review.handled',
      targetType: 'Review',
      targetId: review.id,
      payload: { rating: review.rating },
    });
    revalidatePath('/mentora/admin/moderation');
    return ok();
  } catch (e) {
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    console.error('[moderation.markReviewHandled]', e);
    return err('server_error');
  }
}
