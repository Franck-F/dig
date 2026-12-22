import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { actAs, createMentee, createMentor, createMentorship, createSkill, createUser, prisma, resetData } from '@/test-setup/db';
import {
  adminApproveMentor,
  adminRejectMentor,
  addMentorSkill,
  submitMentorApplication,
} from '@/lib/actions/mentora/profile';
import { reactivateMentor, suspendMentor } from '@/lib/actions/mentora/moderation';
import { nudgePendingMentorshipRequests } from '@/lib/actions/mentora/requests';
import { getCurrentRoleProfile } from '@/lib/mentora/getCurrentRoleProfile';
import { mentorApplicationState } from '@/lib/mentora/mentor-application';
import { discoverMentors } from '@/lib/actions/mentora/discovery';

beforeEach(resetData);

const errorOf = (r: { status: string; error?: string }) => (r.status === 'error' ? r.error : null);

async function apply(userId: string, skillCount: number) {
  const skills = await Promise.all(Array.from({ length: skillCount }, () => createSkill()));
  actAs(userId);
  return submitMentorApplication({
    headline: 'Data engineer senior',
    bio: 'Dix ans de data.',
    yearsExperience: 10,
    timezone: 'Europe/Paris',
    languages: ['fr'],
    skillSlugs: skills.map((s) => s.slug),
    skillLevel: 'ADVANCED',
    slots: [{ dayOfWeek: 1, startMinute: 9 * 60, endMinute: 10 * 60 }],
  });
}

const pendingQueue = () =>
  prisma.mentorProfile.findMany({ where: { status: 'PENDING_REVIEW' }, select: { userId: true } });

test('M15 : le wizard complet envoie le candidat dans la file admin', async () => {
  const user = await createUser();
  assert.equal((await apply(user.id, 3)).status, 'success');
  assert.deepEqual((await pendingQueue()).map((p) => p.userId), [user.id]);
});

test('B6 : le candidat voit « en cours d’examen » sur son dashboard', async () => {
  const user = await createUser();
  await apply(user.id, 3);
  const profile = await getCurrentRoleProfile(user.id);
  assert.equal(profile.kind, 'mentor');
  assert.equal(profile.mentorProfile && mentorApplicationState(profile.mentorProfile), 'inReview');
});

test('M15 : moins de 3 compétences, la candidature reste en brouillon', async () => {
  const user = await createUser();
  await apply(user.id, 2);
  assert.deepEqual(await pendingQueue(), []);
  const profile = await getCurrentRoleProfile(user.id);
  assert.equal(profile.mentorProfile && mentorApplicationState(profile.mentorProfile), 'draft');
});

test('B6 : une candidature refusée montre le motif au candidat', async () => {
  const user = await createUser();
  await apply(user.id, 3);
  const admin = await createUser({ role: 'ADMIN' });
  const [{ id }] = await prisma.mentorProfile.findMany({ select: { id: true } });
  actAs(admin.id, { fresh2fa: true });
  assert.equal((await adminRejectMentor({ mentorProfileId: id, reviewNote: 'Bio trop courte' })).status, 'success');
  const profile = await getCurrentRoleProfile(user.id);
  assert.equal(profile.mentorProfile && mentorApplicationState(profile.mentorProfile), 'rejected');
  assert.equal(profile.mentorProfile?.reviewNote, 'Bio trop courte');
});

test('B5 : un ADMIN qui candidate puis est approuvé reste ADMIN', async () => {
  const candidate = await createUser({ role: 'ADMIN' });
  const { profile } = await createMentor({ userId: candidate.id, status: 'PENDING_REVIEW' });
  const approver = await createUser({ role: 'ADMIN' });
  actAs(approver.id, { fresh2fa: true });
  assert.equal((await adminApproveMentor({ mentorProfileId: profile.id })).status, 'success');
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: candidate.id } })).role, 'ADMIN');
  assert.equal((await prisma.mentorProfile.findUniqueOrThrow({ where: { id: profile.id } })).status, 'ACTIVE');
});

test('B5 : un STUDENT approuvé devient MENTOR', async () => {
  const candidate = await createUser();
  const { profile } = await createMentor({ userId: candidate.id, status: 'PENDING_REVIEW' });
  const approver = await createUser({ role: 'ADMIN' });
  actAs(approver.id, { fresh2fa: true });
  await adminApproveMentor({ mentorProfileId: profile.id });
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: candidate.id } })).role, 'MENTOR');
});

test('M6 : sans cookie 2FA frais, les actions admin sont refusées', async () => {
  const candidate = await createUser();
  const { profile } = await createMentor({ userId: candidate.id, status: 'PENDING_REVIEW' });
  const active = await createMentor();
  const admin = await createUser({ role: 'ADMIN' });
  actAs(admin.id, { fresh2fa: false });

  assert.equal(errorOf(await adminApproveMentor({ mentorProfileId: profile.id })), 'mentora.errors.twoFactorRequired');
  assert.deepEqual(await suspendMentor({ id: active.profile.id }), { status: 'error', error: 'two_factor_required' });
  assert.deepEqual(await nudgePendingMentorshipRequests(), { status: 'error', error: 'two_factor_required' });

  assert.equal((await prisma.mentorProfile.findUniqueOrThrow({ where: { id: profile.id } })).status, 'PENDING_REVIEW');
  assert.equal((await prisma.mentorProfile.findUniqueOrThrow({ where: { id: active.profile.id } })).status, 'ACTIVE');
});

test('M6 : un non-admin est refusé, même avec un cookie 2FA', async () => {
  const candidate = await createUser();
  const { profile } = await createMentor({ userId: candidate.id, status: 'PENDING_REVIEW' });
  const user = await createUser({ role: 'MENTOR' });
  actAs(user.id, { fresh2fa: true });
  assert.equal(errorOf(await adminApproveMentor({ mentorProfileId: profile.id })), 'mentora.errors.forbidden');
});

test('B10 : la réactivation ne contourne pas la validation d’une candidature', async () => {
  const candidate = await createUser();
  const { profile } = await createMentor({ userId: candidate.id, status: 'PENDING_REVIEW' });
  const admin = await createUser({ role: 'ADMIN' });
  actAs(admin.id, { fresh2fa: true });
  assert.deepEqual(await reactivateMentor({ id: profile.id }), { status: 'error', error: 'not_suspended' });
  assert.equal((await prisma.mentorProfile.findUniqueOrThrow({ where: { id: profile.id } })).status, 'PENDING_REVIEW');
});

test('la suspension et la réactivation notifient le mentor et expirent ses demandes', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  const skill = await createSkill();
  const request = await prisma.mentorshipRequest.create({
    data: {
      fromMenteeId: mentee.profile.id,
      toMentorId: mentor.profile.id,
      message: 'J’aimerais recevoir un accompagnement.',
      expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60_000),
      topics: { create: [{ skillId: skill.id }] },
    },
  });
  const admin = await createUser({ role: 'ADMIN' });
  actAs(admin.id, { fresh2fa: true });
  assert.deepEqual(await suspendMentor({ id: mentor.profile.id }), { status: 'success' });
  assert.equal((await prisma.mentorshipRequest.findUniqueOrThrow({ where: { id: request.id } })).status, 'EXPIRED');
  assert.equal(await prisma.notification.count({ where: { userId: mentor.user.id, type: 'MENTOR_SUSPENDED' } }), 1);
  assert.deepEqual(await reactivateMentor({ id: mentor.profile.id }), { status: 'success' });
  assert.equal(await prisma.notification.count({ where: { userId: mentor.user.id, type: 'MENTOR_REINSTATED' } }), 1);
});

test('la note minimale filtre avant pagination et renvoie le bon total', async () => {
  const high = await createMentor();
  const low = await createMentor();
  await createMentor(); // no public reviews: excluded by minRating
  const mentee = await createMentee();
  const highPair = await createMentorship(high.profile.id, mentee.profile.id);
  const lowMentee = await createMentee();
  const lowPair = await createMentorship(low.profile.id, lowMentee.profile.id);
  await prisma.review.create({
    data: { mentorshipId: highPair.id, authorUserId: mentee.user.id, rating: 5, isPublic: true },
  });
  await prisma.review.create({
    data: { mentorshipId: lowPair.id, authorUserId: lowMentee.user.id, rating: 3, isPublic: true },
  });

  const result = await discoverMentors({ minRating: 4, page: 1, pageSize: 1 });
  assert.equal(result.status, 'success');
  if (result.status !== 'success') return;
  assert.equal(result.data?.total, 1);
  assert.equal(result.data?.items.length, 1);
  assert.equal(result.data?.items[0]?.mentorProfileId, high.profile.id);
});

test('le format de séance filtre les profils avant pagination', async () => {
  const remote = await createMentor();
  const inPerson = await createMentor();
  await prisma.mentorProfile.update({
    where: { id: inPerson.profile.id },
    data: { supportedFormats: ['IN_PERSON'] },
  });

  const result = await discoverMentors({ format: 'IN_PERSON', page: 1, pageSize: 1 });
  assert.equal(result.status, 'success');
  if (result.status !== 'success') return;
  assert.equal(result.data?.total, 1);
  assert.equal(result.data?.items[0]?.mentorProfileId, inPerson.profile.id);
  assert.notEqual(result.data?.items[0]?.mentorProfileId, remote.profile.id);
});

test('les compétences mises en avant restent limitées à trois même lors d’ajouts simultanés', async () => {
  const mentor = await createMentor();
  const skills = await Promise.all(Array.from({ length: 4 }, () => createSkill()));
  actAs(mentor.user.id);

  const results = await Promise.all(
    skills.map((skill) => addMentorSkill({ skillId: skill.id, isFeatured: true })),
  );

  assert.ok(results.every((result) => result.status === 'success'));
  assert.equal(await prisma.mentorSkill.count({ where: { mentorProfileId: mentor.profile.id, isFeatured: true } }), 3);
});
