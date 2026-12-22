import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { actAs, createMentee, createMentor, createMentorship, prisma, resetData } from '@/test-setup/db';
import { listMentorshipMessages } from '@/lib/mentora/services/messages';
import { GET } from '@/app/api/mentora/messages/route';

beforeEach(resetData);

test('GET messages is read-only and membership-scoped', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id);
  const message = await prisma.mentorshipMessage.create({
    data: { mentorshipId: mentorship.id, senderUserId: mentor.user.id, body: 'À lire' },
  });
  actAs(mentee.user.id);
  const response = await GET(new Request(`http://localhost/api/mentora/messages?mentorshipId=${mentorship.id}`));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.messages[0].id, message.id);
  assert.equal(data.messages[0].body, 'À lire');
  assert.equal((await prisma.mentorshipMessage.findUniqueOrThrow({ where: { id: message.id } })).readByOtherAt, null);
});

test('message history returns the newest page and a stable older cursor', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id);
  const base = Date.now() - 10_000;
  const created = [];
  for (let i = 0; i < 5; i++) {
    created.push(await prisma.mentorshipMessage.create({
      data: {
        mentorshipId: mentorship.id,
        senderUserId: mentor.user.id,
        body: `message-${i}`,
        sentAt: new Date(base + i * 1000),
      },
    }));
  }
  const latest = await listMentorshipMessages({ userId: mentee.user.id, mentorshipId: mentorship.id, limit: 2 });
  assert.deepEqual(latest.messages.map((message) => message.id), [created[3].id, created[4].id]);
  assert.equal(latest.hasMore, true);
  assert.equal(latest.nextCursor, created[3].id);
  const earlier = await listMentorshipMessages({
    userId: mentee.user.id,
    mentorshipId: mentorship.id,
    before: latest.nextCursor,
    limit: 2,
  });
  assert.deepEqual(earlier.messages.map((message) => message.id), [created[1].id, created[2].id]);
});
