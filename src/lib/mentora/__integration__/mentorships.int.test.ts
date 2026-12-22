import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { actAs, createMentee, createMentor, createMentorship, createSession, prisma, resetData, slotInDays } from '@/test-setup/db';
import * as mentorships from '@/lib/actions/mentora/mentorships';
import { sendMessage } from '@/lib/actions/mentora/messages';
import { MentorshipServiceError, transitionMentorship } from '@/lib/mentora/services/mentorships';

beforeEach(resetData);

async function pair() {
  const mentor = await createMentor();
  const mentee = await createMentee();
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id);
  return { mentor, mentee, mentorship };
}

const errorOf = (r: { status: string; error?: string }) => (r.status === 'error' ? r.error : null);

test('le mentor clôt le mentorat', async () => {
  const { mentor, mentee, mentorship } = await pair();
  actAs(mentor.user.id);
  const res = await mentorships.completeMentorship({ mentorshipId: mentorship.id, closingNote: 'Objectifs atteints' });
  assert.equal(res.status, 'success');
  const m = await prisma.mentorship.findUniqueOrThrow({ where: { id: mentorship.id } });
  assert.equal(m.status, 'COMPLETED');
  assert.ok(m.endedAt);
  assert.equal(await prisma.notification.count({ where: { userId: mentee.user.id, type: 'MENTORSHIP_COMPLETED' } }), 1);
});

test('le mentee ne peut pas clore à la place du mentor', async () => {
  const { mentee, mentorship } = await pair();
  actAs(mentee.user.id);
  assert.equal(errorOf(await mentorships.completeMentorship({ mentorshipId: mentorship.id })), 'mentora.errors.forbidden');
});

test('un tiers ne peut ni mettre en pause ni écrire', async () => {
  const { mentorship } = await pair();
  const outsider = await createMentee();
  actAs(outsider.user.id);
  assert.equal(errorOf(await mentorships.pauseMentorship({ mentorshipId: mentorship.id })), 'mentora.errors.forbidden');
  assert.equal(errorOf(await sendMessage({ mentorshipId: mentorship.id, body: 'Bonjour' })), 'mentora.errors.forbidden');
});

test('pause puis reprise par le mentee', async () => {
  const { mentor, mentee, mentorship } = await pair();
  actAs(mentee.user.id);
  assert.equal((await mentorships.pauseMentorship({ mentorshipId: mentorship.id })).status, 'success');
  assert.equal((await prisma.mentorship.findUniqueOrThrow({ where: { id: mentorship.id } })).status, 'PAUSED');
  assert.equal(await prisma.notification.count({ where: { userId: mentor.user.id, type: 'MENTORSHIP_PAUSED' } }), 1);
  assert.equal((await mentorships.resumeMentorship({ mentorshipId: mentorship.id })).status, 'success');
  assert.equal((await prisma.mentorship.findUniqueOrThrow({ where: { id: mentorship.id } })).status, 'ACTIVE');
  assert.equal(await prisma.notification.count({ where: { userId: mentor.user.id, type: 'MENTORSHIP_RESUMED' } }), 1);
});

test('B10 : la messagerie est en lecture seule quand le mentor est suspendu', async () => {
  const { mentor, mentee, mentorship } = await pair();
  await prisma.mentorProfile.update({ where: { id: mentor.profile.id }, data: { status: 'SUSPENDED' } });
  actAs(mentee.user.id);
  assert.equal(errorOf(await sendMessage({ mentorshipId: mentorship.id, body: 'Bonjour' })), 'mentora.errors.mentorSuspended');
});

// ── Known bugs not fixed yet (phase 2c, 2e, 2g) ────────────────────────

test('la messagerie est en lecture seule après la clôture (COMPLETED)', async () => {
    const { mentor, mentee, mentorship } = await pair();
    actAs(mentor.user.id);
    await mentorships.completeMentorship({ mentorshipId: mentorship.id });
    actAs(mentee.user.id);
    assert.equal(errorOf(await sendMessage({ mentorshipId: mentorship.id, body: 'Merci !' })), 'mentora.errors.cannotMessageTerminated');
});

test("la mise en pause prévient l'autre participant", async () => {
    const { mentor, mentee, mentorship } = await pair();
    actAs(mentee.user.id);
    await mentorships.pauseMentorship({ mentorshipId: mentorship.id });
    assert.equal(await prisma.notification.count({ where: { userId: mentor.user.id } }), 1);
});

test('la clôture annule les séances à venir', async () => {
    const { mentor, mentorship } = await pair();
    await createSession(mentorship.id, slotInDays(5));
    actAs(mentor.user.id);
    await mentorships.completeMentorship({ mentorshipId: mentorship.id });
    assert.equal(await prisma.session.count({ where: { status: 'SCHEDULED' } }), 0);
});

test('le mentee peut mettre fin au mentorat (TERMINATED)', async () => {
  const { mentor, mentee, mentorship } = await pair();
  actAs(mentee.user.id);
  const res = await mentorships.terminateMentorship({ mentorshipId: mentorship.id });
  assert.equal(res.status, 'success');
  const ended = await prisma.mentorship.findUniqueOrThrow({ where: { id: mentorship.id } });
  assert.equal(ended.status, 'TERMINATED');
  assert.ok(ended.endedAt);
  assert.equal(await prisma.notification.count({ where: { userId: mentor.user.id, type: 'MENTORSHIP_TERMINATED' } }), 1);
});

test('pause et clôture concurrentes sont sérialisées sur le mentorat', async () => {
  const { mentor, mentee, mentorship } = await pair();
  const results = await Promise.allSettled([
    transitionMentorship({ actorUserId: mentee.user.id, mentorshipId: mentorship.id, action: 'pause' }),
    transitionMentorship({ actorUserId: mentor.user.id, mentorshipId: mentorship.id, action: 'complete' }),
  ]);
  const rejected = results.filter((result) => result.status === 'rejected');
  assert.ok(rejected.length <= 1);
  if (rejected.length === 1) {
    assert.ok(rejected[0].reason instanceof MentorshipServiceError);
    assert.equal(rejected[0].reason.code, 'invalidStatus');
  }
  const current = await prisma.mentorship.findUniqueOrThrow({ where: { id: mentorship.id } });
  assert.ok(current.status === 'PAUSED' || current.status === 'COMPLETED');
  if (current.status === 'COMPLETED') {
    assert.ok(current.endedAt);
    assert.equal(await prisma.session.count({ where: { mentorshipId: mentorship.id, status: 'SCHEDULED' } }), 0);
  }
});

test('les objectifs sont réservés aux participants et gelés après clôture', async () => {
  const { mentor, mentee, mentorship } = await pair();
  actAs(mentee.user.id);
  const created = await mentorships.addMentorshipGoal({
    mentorshipId: mentorship.id,
    description: 'Préparer un portfolio',
  });
  assert.equal(created.status, 'success');
  const goalId = (created as { data: { id: string } }).data.id;

  const outsider = await createMentee();
  actAs(outsider.user.id);
  assert.equal(
    errorOf(await mentorships.toggleMentorshipGoalAchieved({ goalId, isAchieved: true })),
    'mentora.errors.forbidden',
  );

  actAs(mentor.user.id);
  assert.equal((await mentorships.completeMentorship({ mentorshipId: mentorship.id })).status, 'success');
  assert.equal(
    errorOf(await mentorships.toggleMentorshipGoalAchieved({ goalId, isAchieved: true })),
    'mentora.errors.invalidStatus',
  );
  assert.equal((await prisma.mentorshipGoal.findUniqueOrThrow({ where: { id: goalId } })).isAchieved, false);
});
