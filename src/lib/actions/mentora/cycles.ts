'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { CyclePhase, CycleStatus } from '@prisma/client';

import { MentoratError, requireAdmin } from './_helpers';
import { logAdmin } from '@/lib/audit/log';
import { requireSuperAdmin } from '@/lib/auth/super-admin';
import {
  createCycle as createCycleInService,
  CycleServiceError,
  deleteCycle as deleteCycleInService,
  updateCyclePhase as updateCyclePhaseInService,
  updateCycleStatus as updateCycleStatusInService,
} from '@/lib/mentora/services/cycles';

/**
 * Mentorat cycle (cohort) CRUD. Admin-only — every action goes through
 * `requireAdmin()` (role + fresh 2FA) before touching the table. Phase transitions
 * and archive are explicit operations (no implicit auto-progression
 * in v1) so the team always knows what just changed.
 *
 * Slug is generated from the name on create, with a numeric suffix
 * appended when a collision exists. Slugs are immutable after
 * creation — they can leak into URLs (admin links, reports).
 */

type ActionResult<T = undefined> =
  | { status: 'success'; data?: T }
  | { status: 'error'; error: string };

function err(error: string): ActionResult<never> {
  return { status: 'error', error };
}

function ok(): ActionResult;
function ok<T>(data: T): ActionResult<T>;
function ok<T>(data?: T): ActionResult<T> {
  return data === undefined ? { status: 'success' } : { status: 'success', data };
}

const ADMIN_GUARD_CODES = new Set(['forbidden', 'two_factor_required']);

/** Role + fresh 2FA (M6); failures surface as the 'forbidden' /
 *  'two_factor_required' codes this module's callers already map. */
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

const createSchema = z
  .object({
    name: z.string().trim().min(3).max(80),
    startsAt: z.string().min(8),
    endsAt: z.string().min(8),
    description: z.string().trim().max(2000).optional(),
    phase: z.nativeEnum(CyclePhase).optional(),
    status: z.nativeEnum(CycleStatus).optional(),
  })
  .refine(
    (v) => new Date(v.endsAt).getTime() > new Date(v.startsAt).getTime(),
    { message: 'endsBeforeStart', path: ['endsAt'] },
  );

export async function createCycle(input: z.input<typeof createSchema>): Promise<
  ActionResult<{ id: string; slug: string }>
> {
  let userId: string | null = null;
  try {
    const me = await ensureAdmin();
    userId = me.userId;
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) return err(parsed.error.issues[0]?.message ?? 'invalid_input');

    const cycle = await createCycleInService({
        name: parsed.data.name,
        startsAt: new Date(parsed.data.startsAt),
        endsAt: new Date(parsed.data.endsAt),
        description: parsed.data.description ?? null,
        phase: parsed.data.phase ?? CyclePhase.ONBOARDING,
        status: parsed.data.status ?? CycleStatus.DRAFT,
        createdById: me.userId,
    });

    await logAdmin(userId, {
      action: 'cycle.create',
      targetType: 'Cycle',
      targetId: cycle.id,
      payload: { slug: cycle.slug, name: parsed.data.name },
    });
    revalidatePath('/mentora/admin');
    revalidatePath('/mentora/admin/cycles');
    return ok(cycle);
  } catch (e) {
    if (e instanceof CycleServiceError && e.code === 'slugCollision') return err('slug_collision');
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    console.error('[cycles.create]', e);
    return err('server_error');
  }
}

const updatePhaseSchema = z.object({
  cycleId: z.string().min(1),
  phase: z.nativeEnum(CyclePhase),
});

export async function updateCyclePhase(input: z.input<typeof updatePhaseSchema>): Promise<ActionResult> {
  try {
    const me = await ensureAdmin();
    const parsed = updatePhaseSchema.safeParse(input);
    if (!parsed.success) return err('invalid_input');

    const cycle = await updateCyclePhaseInService({ cycleId: parsed.data.cycleId, phase: parsed.data.phase });
    await logAdmin(me.userId, {
      action: 'cycle.phase_change',
      targetType: 'Cycle',
      targetId: cycle.id,
      payload: { from: cycle.from, to: cycle.to },
    });
    revalidatePath('/mentora/admin/cycles');
    return ok();
  } catch (e) {
    if (e instanceof CycleServiceError) {
      if (e.code === 'notFound') return err('not_found');
      if (e.code === 'archived') return err('archived');
    }
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    return err('server_error');
  }
}

const updateStatusSchema = z.object({
  cycleId: z.string().min(1),
  status: z.nativeEnum(CycleStatus),
});

export async function updateCycleStatus(input: z.input<typeof updateStatusSchema>): Promise<ActionResult> {
  try {
    const me = await ensureAdmin();
    const parsed = updateStatusSchema.safeParse(input);
    if (!parsed.success) return err('invalid_input');

    const cycle = await updateCycleStatusInService({ cycleId: parsed.data.cycleId, status: parsed.data.status });
    await logAdmin(me.userId, {
      action: 'cycle.status_change',
      targetType: 'Cycle',
      targetId: cycle.id,
      payload: { from: cycle.from, to: cycle.to },
    });
    revalidatePath('/mentora/admin');
    revalidatePath('/mentora/admin/cycles');
    return ok();
  } catch (e) {
    if (e instanceof CycleServiceError && e.code === 'notFound') return err('not_found');
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    return err('server_error');
  }
}

const deleteSchema = z.object({ cycleId: z.string().min(1) });

export async function deleteCycle(input: z.input<typeof deleteSchema>): Promise<ActionResult> {
  // Permanent cycle deletion — gated to super admins. A cycle is the
  // root of a cohort's lifecycle (mentor pairings, sessions, reviews
  // all hang off it); losing one is unrecoverable. Plain admins can
  // still ARCHIVE (status=ARCHIVED) which preserves the row and is
  // the recommended path for closed cohorts. The super-admin gate
  // here is the second barrier on top of the existing ACTIVE-cannot-
  // delete check.
  const guard = await requireSuperAdmin();
  if (!guard.ok) return err(guard.error);
  try {
    const parsed = deleteSchema.safeParse(input);
    if (!parsed.success) return err('invalid_input');

    // Refuse to delete an ACTIVE cycle — admin must archive first
    // (deliberate two-step to prevent accidental data loss in pilot).
    const cycle = await deleteCycleInService(parsed.data.cycleId);
    await logAdmin(guard.userId, {
      action: 'cycle.delete',
      targetType: 'Cycle',
      targetId: cycle.id,
      payload: { name: cycle.name },
    });
    revalidatePath('/mentora/admin/cycles');
    return ok();
  } catch (e) {
    if (e instanceof CycleServiceError) {
      if (e.code === 'notFound') return err('not_found');
      if (e.code === 'activeCannotDelete') return err('active_cannot_delete');
    }
    if (ADMIN_GUARD_CODES.has((e as Error).message)) return err((e as Error).message);
    return err('server_error');
  }
}
