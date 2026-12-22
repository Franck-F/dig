import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createMentee, createMentor, createMentorship, createSession, prisma, resetData, slotInDays } from '@/test-setup/db';
import { closeMentorshipAsAdmin, ModerationServiceError } from '@/lib/mentora/services/moderation';

beforeEach(resetData);

test('admin close stores a note and cancels future sessions atomically', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id);
  const futureSession = await createSession(mentorship.id, slotInDays(4));

  const result = await closeMentorshipAsAdmin({ mentorshipId: mentorship.id, note: 'Fin de suivi' });
  const closed = await prisma.mentorship.findUniqueOrThrow({ where: { id: mentorship.id } });
  const session = await prisma.session.findUniqueOrThrow({ where: { id: futureSession.id } });

  assert.equal(result.from, 'ACTIVE');
  assert.equal(result.cancelledSessions, 1);
  assert.equal(closed.status, 'COMPLETED');
  assert.equal(closed.closingNote, 'Fin de suivi');
  assert.ok(closed.endedAt instanceof Date);
  assert.equal(session.status, 'CANCELLED');
});

test('admin close refuses a mentorship that is already closed', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id, 'COMPLETED');

  await assert.rejects(() => closeMentorshipAsAdmin({ mentorshipId: mentorship.id, note: null }), (error) =>
    error instanceof ModerationServiceError && error.code === 'alreadyClosed',
  );
});
