import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { createMentee, createMentor, createMentorship, createSession, createUser, prisma, resetData } from '@/test-setup/db';
import { buildUserDataExport } from '@/lib/rgpd/export';
import { runRetentionPurge } from '@/lib/rgpd/retention';

beforeEach(resetData);

test('export RGPD contient les données Mentora du compte sans identifiants de connexion', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  await prisma.user.update({ where: { id: mentee.user.id }, data: { locale: 'en' } });
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id);
  const session = await createSession(mentorship.id, new Date(Date.now() - 3_600_000), { status: 'COMPLETED' });
  await prisma.mentorshipMessage.create({
    data: { mentorshipId: mentorship.id, senderUserId: mentee.user.id, body: 'Mon objectif est clair.' },
  });
  await prisma.review.create({
    data: {
      mentorshipId: mentorship.id,
      sessionId: session.id,
      authorUserId: mentee.user.id,
      rating: 5,
      comment: 'Très utile.',
    },
  });
  await prisma.notification.create({
    data: { userId: mentee.user.id, type: 'SESSION_COMPLETED', payload: { sessionId: session.id } },
  });

  const payload = await buildUserDataExport(mentee.user.id);
  assert.equal(payload.user && (payload.user as { locale: string }).locale, 'en');
  assert.equal(payload.mentorshipsAsMentee.length, 1);
  assert.equal(payload.mentorshipMessages.length, 1);
  assert.equal(payload.sessions.length, 1);
  assert.equal(payload.reviewsAuthored.length, 1);
  assert.equal(payload.notifications.length, 1);
  assert.equal('passwordHash' in (payload.user as object), false);
  assert.equal('totpSecret' in (payload.user as object), false);
});

test('la rétention supprime les séances/messages uniquement après le délai de fin de mentorat', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id, 'COMPLETED');
  const now = new Date();
  const olderThanThreeYears = new Date(Date.UTC(now.getUTCFullYear() - 4, now.getUTCMonth(), now.getUTCDate()));
  await prisma.mentorship.update({ where: { id: mentorship.id }, data: { endedAt: olderThanThreeYears } });
  const oldSession = await createSession(mentorship.id, olderThanThreeYears, { status: 'COMPLETED' });
  const oldMessage = await prisma.mentorshipMessage.create({
    data: { mentorshipId: mentorship.id, senderUserId: mentee.user.id, body: 'À supprimer après rétention.' },
  });

  const result = await runRetentionPurge(now);
  assert.equal(result.sessions, 1);
  assert.equal(result.mentorshipMessages, 1);
  assert.equal(await prisma.session.findUnique({ where: { id: oldSession.id } }), null);
  assert.equal(await prisma.mentorshipMessage.findUnique({ where: { id: oldMessage.id } }), null);
});

test('un compte sans date de dernière connexion connue n’est pas purgé par inactivité', async () => {
  const user = await createUser();
  const result = await runRetentionPurge(new Date());
  assert.equal(result.inactiveAccounts, 0);
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).deletedAt, null);
});
