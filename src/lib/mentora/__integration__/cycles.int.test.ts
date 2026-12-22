import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { CyclePhase, CycleStatus } from '@prisma/client';
import { createUser, prisma, resetData } from '@/test-setup/db';
import { createCycle, CycleServiceError, deleteCycle, updateCycleStatus } from '@/lib/mentora/services/cycles';

beforeEach(resetData);

test('activating a cycle archives the previous active cycle atomically', async () => {
  const creator = await createUser({ role: 'ADMIN' });
  const shared = {
    startsAt: new Date('2027-01-01T00:00:00Z'),
    endsAt: new Date('2027-02-01T00:00:00Z'),
    description: null,
    phase: CyclePhase.ONBOARDING,
    createdById: creator.id,
  };
  const first = await createCycle({ ...shared, name: 'Printemps', status: CycleStatus.ACTIVE });
  const second = await createCycle({ ...shared, name: 'Été', status: CycleStatus.DRAFT });

  await updateCycleStatus({ cycleId: second.id, status: CycleStatus.ACTIVE });

  assert.equal((await prisma.cycle.findUniqueOrThrow({ where: { id: first.id } })).status, CycleStatus.ARCHIVED);
  assert.equal((await prisma.cycle.findUniqueOrThrow({ where: { id: second.id } })).status, CycleStatus.ACTIVE);
  assert.equal(await prisma.cycle.count({ where: { status: CycleStatus.ACTIVE } }), 1);
});

test('active cycles cannot be deleted; archived cycles can', async () => {
  const creator = await createUser({ role: 'ADMIN' });
  const cycle = await createCycle({
    name: 'Cycle actif',
    startsAt: new Date('2027-01-01T00:00:00Z'),
    endsAt: new Date('2027-02-01T00:00:00Z'),
    description: null,
    phase: CyclePhase.ONBOARDING,
    status: CycleStatus.ACTIVE,
    createdById: creator.id,
  });
  await assert.rejects(() => deleteCycle(cycle.id), (error) =>
    error instanceof CycleServiceError && error.code === 'activeCannotDelete',
  );
  await updateCycleStatus({ cycleId: cycle.id, status: CycleStatus.ARCHIVED });
  await deleteCycle(cycle.id);
  assert.equal(await prisma.cycle.findUnique({ where: { id: cycle.id } }), null);
});
