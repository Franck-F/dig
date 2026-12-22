import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { actAs, createMentee, createMentor, createMentorship, createSession, createUser, prisma, resetData } from '@/test-setup/db';
import {
  addAvailabilityRule,
  setAvailabilityRules,
  updateAvailabilityRule,
  deleteAvailabilityRule,
} from '@/lib/actions/mentora/availability';
import { postSessionReview } from '@/lib/actions/mentora/reviews';
import { markAllNotificationsRead, markNotificationRead } from '@/lib/actions/mentora/notifications';

beforeEach(resetData);
const errorOf = (result: { status: string; error?: string }) => result.status === 'error' ? result.error : null;

test('availability actions replace atomically and scope rule changes to the owner', async () => {
  const mentor = await createMentor();
  const other = await createMentor();
  const foreignRule = await prisma.availabilityRule.findFirstOrThrow({ where: { mentorProfileId: other.profile.id } });

  actAs(mentor.user.id);
  const replaced = await setAvailabilityRules({ rules: [{ dayOfWeek: 2, startMinute: 600, endMinute: 660 }] });
  assert.deepEqual(replaced, { status: 'success', data: { count: 1 } });
  assert.equal(await prisma.availabilityRule.count({ where: { mentorProfileId: mentor.profile.id } }), 1);
  assert.equal(await prisma.availabilityRule.count({ where: { mentorProfileId: other.profile.id } }), 7);

  actAs(mentor.user.id);
  assert.equal(errorOf(await updateAvailabilityRule({
    id: foreignRule.id,
    dayOfWeek: 1,
    startMinute: 600,
    endMinute: 660,
  })), 'mentora.errors.notFound');
  assert.equal(errorOf(await deleteAvailabilityRule({ id: foreignRule.id })), 'mentora.errors.notFound');
  assert.equal(errorOf(await addAvailabilityRule({ dayOfWeek: 1, startMinute: 600, endMinute: 600 })),
    'mentora.errors.invalidWindow');
});

test('only the mentee can review a completed session, once; notification is committed with the review', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id);
  const session = await createSession(mentorship.id, new Date(Date.now() - 3_600_000), { status: 'COMPLETED' });

  actAs(mentor.user.id);
  assert.equal(errorOf(await postSessionReview({ sessionId: session.id, rating: 5 })), 'mentora.errors.forbidden');

  actAs(mentee.user.id);
  const results = await Promise.all([
    postSessionReview({ sessionId: session.id, rating: 5, comment: 'Très utile.' }),
    postSessionReview({ sessionId: session.id, rating: 4, comment: 'Bonne séance.' }),
  ]);
  assert.equal(results.filter((result) => result.status === 'success').length, 1);
  assert.equal(results.filter((result) => result.status === 'error').length, 1);
  assert.equal(await prisma.review.count({ where: { sessionId: session.id } }), 1);
  assert.equal(await prisma.notification.count({ where: { userId: mentor.user.id, type: 'REVIEW_RECEIVED' } }), 1);
});

test('notification read actions are owner-scoped and mark all atomically by count', async () => {
  const owner = await createUser();
  const other = await createUser();
  const notification = await prisma.notification.create({
    data: { userId: owner.id, type: 'NEW_MESSAGE', payload: { title: 'Message', body: 'Nouveau message' } },
  });

  actAs(other.id);
  assert.equal(errorOf(await markNotificationRead({ notificationId: notification.id })), 'mentora.errors.forbidden');
  assert.equal(await prisma.notification.findUniqueOrThrow({ where: { id: notification.id } }).then((row) => row.readAt), null);

  actAs(owner.id);
  assert.deepEqual(await markAllNotificationsRead(), { status: 'success', data: { updated: 1 } });
  assert.ok(await prisma.notification.findUniqueOrThrow({ where: { id: notification.id } }).then((row) => row.readAt));
});
