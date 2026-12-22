import 'server-only';

import { CyclePhase, CycleStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export class CycleServiceError extends Error {
  readonly code: 'notFound' | 'archived' | 'activeCannotDelete' | 'slugCollision';

  constructor(code: CycleServiceError['code']) {
    super(code);
    this.code = code;
    this.name = 'CycleServiceError';
  }
}

function slugify(input: string): string {
  return input.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

export async function createCycle(input: {
  name: string;
  startsAt: Date;
  endsAt: Date;
  description: string | null;
  phase: CyclePhase;
  status: CycleStatus;
  createdById: string;
}) {
  const base = slugify(input.name) || 'cycle';
  let slug = base;
  for (let suffix = 2; await prisma.cycle.findUnique({ where: { slug } }); suffix += 1) {
    if (suffix > 50) throw new CycleServiceError('slugCollision');
    slug = `${base}-${suffix}`;
  }
  return prisma.cycle.create({ data: { ...input, slug }, select: { id: true, slug: true } });
}

export async function updateCyclePhase(input: { cycleId: string; phase: CyclePhase }) {
  return prisma.$transaction(async (tx) => {
    const cycle = await tx.cycle.findUnique({ where: { id: input.cycleId }, select: { id: true, phase: true, status: true } });
    if (!cycle) throw new CycleServiceError('notFound');
    if (cycle.status === CycleStatus.ARCHIVED) throw new CycleServiceError('archived');
    const changed = await tx.cycle.updateMany({
      where: { id: cycle.id, phase: cycle.phase, status: { not: CycleStatus.ARCHIVED } },
      data: { phase: input.phase },
    });
    if (changed.count !== 1) throw new CycleServiceError('archived');
    return { id: cycle.id, from: cycle.phase, to: input.phase };
  });
}

export async function updateCycleStatus(input: { cycleId: string; status: CycleStatus }) {
  return prisma.$transaction(async (tx) => {
    const cycle = await tx.cycle.findUnique({ where: { id: input.cycleId }, select: { id: true, status: true } });
    if (!cycle) throw new CycleServiceError('notFound');
    if (input.status === CycleStatus.ACTIVE) {
      await tx.cycle.updateMany({
        where: { status: CycleStatus.ACTIVE, NOT: { id: input.cycleId } },
        data: { status: CycleStatus.ARCHIVED, archivedAt: new Date() },
      });
    }
    const changed = await tx.cycle.updateMany({
      where: { id: cycle.id, status: cycle.status },
      data: {
        status: input.status,
        archivedAt: input.status === CycleStatus.ARCHIVED ? new Date() : null,
      },
    });
    if (changed.count !== 1) throw new Error('cycleTransitionConflict');
    return { id: cycle.id, from: cycle.status, to: input.status };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function deleteCycle(cycleId: string) {
  return prisma.$transaction(async (tx) => {
    const cycle = await tx.cycle.findUnique({ where: { id: cycleId }, select: { id: true, status: true, name: true } });
    if (!cycle) throw new CycleServiceError('notFound');
    if (cycle.status === CycleStatus.ACTIVE) throw new CycleServiceError('activeCannotDelete');
    await tx.cycle.delete({ where: { id: cycle.id } });
    return cycle;
  });
}
