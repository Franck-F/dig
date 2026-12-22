import 'server-only';
import { AvailabilityExceptionKind } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export class AvailabilityServiceError extends Error {
  readonly code: 'notFound' | 'invalidWindow' | 'invalidInput';

  constructor(code: AvailabilityServiceError['code']) {
    super(code);
    this.code = code;
    this.name = 'AvailabilityServiceError';
  }
}

function assertWindow(startMinute: number, endMinute: number) {
  if (
    !Number.isInteger(startMinute) || !Number.isInteger(endMinute) ||
    startMinute < 0 || startMinute > 1439 || endMinute < 1 || endMinute > 1440 ||
    endMinute <= startMinute
  ) throw new AvailabilityServiceError('invalidWindow');
}

function parseDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new AvailabilityServiceError('invalidInput');
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.toISOString().slice(0, 10) !== value) throw new AvailabilityServiceError('invalidInput');
  return date;
}

export async function addRule(input: {
  mentorProfileId: string; timezone: string; dayOfWeek: number; startMinute: number; endMinute: number;
}) {
  assertWindow(input.startMinute, input.endMinute);
  if (!Number.isInteger(input.dayOfWeek) || input.dayOfWeek < 0 || input.dayOfWeek > 6) {
    throw new AvailabilityServiceError('invalidInput');
  }
  return prisma.availabilityRule.create({
    data: {
      mentorProfileId: input.mentorProfileId,
      timezone: input.timezone,
      dayOfWeek: input.dayOfWeek,
      startMinute: input.startMinute,
      endMinute: input.endMinute,
    },
    select: { id: true },
  });
}

export async function updateRule(input: {
  mentorProfileId: string; id: string; dayOfWeek: number; startMinute: number; endMinute: number;
}) {
  assertWindow(input.startMinute, input.endMinute);
  if (!Number.isInteger(input.dayOfWeek) || input.dayOfWeek < 0 || input.dayOfWeek > 6) {
    throw new AvailabilityServiceError('invalidInput');
  }
  const result = await prisma.availabilityRule.updateMany({
    where: { id: input.id, mentorProfileId: input.mentorProfileId },
    data: { dayOfWeek: input.dayOfWeek, startMinute: input.startMinute, endMinute: input.endMinute },
  });
  if (!result.count) throw new AvailabilityServiceError('notFound');
  return { id: input.id };
}

export async function deleteRule(input: { mentorProfileId: string; id: string }) {
  const result = await prisma.availabilityRule.deleteMany({
    where: { id: input.id, mentorProfileId: input.mentorProfileId },
  });
  if (!result.count) throw new AvailabilityServiceError('notFound');
}

export async function replaceRules(input: {
  mentorProfileId: string; timezone: string;
  rules: Array<{ dayOfWeek: number; startMinute: number; endMinute: number }>;
}) {
  if (input.rules.length > 50) throw new AvailabilityServiceError('invalidInput');
  for (const rule of input.rules) {
    assertWindow(rule.startMinute, rule.endMinute);
    if (!Number.isInteger(rule.dayOfWeek) || rule.dayOfWeek < 0 || rule.dayOfWeek > 6) {
      throw new AvailabilityServiceError('invalidInput');
    }
  }
  return prisma.$transaction(async (tx) => {
    await tx.availabilityRule.deleteMany({ where: { mentorProfileId: input.mentorProfileId } });
    const created = await tx.availabilityRule.createMany({
      data: input.rules.map((rule) => ({ ...rule, mentorProfileId: input.mentorProfileId, timezone: input.timezone })),
    });
    return { count: created.count };
  });
}

export async function addException(input: {
  mentorProfileId: string; date: string; startMinute: number; endMinute: number;
  kind: AvailabilityExceptionKind; note?: string | null;
}) {
  assertWindow(input.startMinute, input.endMinute);
  return prisma.availabilityException.create({
    data: {
      mentorProfileId: input.mentorProfileId,
      date: parseDate(input.date),
      startMinute: input.startMinute,
      endMinute: input.endMinute,
      kind: input.kind,
      note: input.note ?? null,
    },
    select: { id: true },
  });
}

export async function deleteException(input: { mentorProfileId: string; id: string }) {
  const result = await prisma.availabilityException.deleteMany({
    where: { id: input.id, mentorProfileId: input.mentorProfileId },
  });
  if (!result.count) throw new AvailabilityServiceError('notFound');
}
