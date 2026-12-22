import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createMentee, createMentor, createMentorship, prisma, resetData, slotInDays } from '@/test-setup/db';

beforeEach(resetData);

test('legacy session inserts get interval and participant columns from the database trigger', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id);
  const scheduledAt = slotInDays(12);
  const sessionId = `legacy_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  await prisma.$executeRaw`
    INSERT INTO "Session" ("id", "mentorshipId", "scheduledAt", "updatedAt")
    VALUES (${sessionId}, ${mentorship.id}, ${scheduledAt}, ${new Date()})
  `;

  const session = await prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
  assert.equal(session.mentorProfileId, mentor.profile.id);
  assert.equal(session.menteeProfileId, mentee.profile.id);
  assert.equal(session.endsAt.getTime(), scheduledAt.getTime() + 45 * 60_000);
});
