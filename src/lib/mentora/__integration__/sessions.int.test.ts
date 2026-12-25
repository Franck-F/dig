import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { actAs, createMentee, createMentor, createMentorship, createSession, prisma, resetData, slotInDays } from '@/test-setup/db';
import * as sessions from '@/lib/actions/mentora/sessions';
import { GET as cronGET } from '@/app/api/cron/sessions-reminder/route';

beforeEach(resetData);

const book = (mentorshipId: string, at: Date) =>
  sessions.scheduleSession({ mentorshipId, scheduledAtIso: at.toISOString(), durationMinutes: 60 });

const errorOf = (r: { status: string; error?: string }) => (r.status === 'error' ? r.error : null);

async function pair(opts: { mentorshipStatus?: 'ACTIVE' | 'PAUSED'; mentorStatus?: 'ACTIVE' | 'SUSPENDED' } = {}) {
  const mentor = await createMentor({ status: opts.mentorStatus });
  const mentee = await createMentee();
  const mentorship = await createMentorship(mentor.profile.id, mentee.profile.id, opts.mentorshipStatus ?? 'ACTIVE');
  return { mentor, mentee, mentorship };
}

test('B9 : deux réservations simultanées du même créneau, une seule réussit', async () => {
  const { mentee, mentorship } = await pair();
  actAs(mentee.user.id);
  const at = slotInDays(3);
  const results = await Promise.all([book(mentorship.id, at), book(mentorship.id, at)]);
  assert.deepEqual(results.map((r) => r.status).sort(), ['error', 'success']);
  assert.equal(errorOf(results.find((r) => r.status === 'error')!), 'mentora.errors.slotTaken');
  assert.equal(await prisma.session.count(), 1);
});

test('B9 : un mentorat en pause ne peut pas réserver', async () => {
  const { mentee, mentorship } = await pair({ mentorshipStatus: 'PAUSED' });
  actAs(mentee.user.id);
  assert.equal(errorOf(await book(mentorship.id, slotInDays(3))), 'mentora.errors.invalidStatus');
});

test("B9 : l'agenda du mentee est vérifié d'un mentorat à l'autre", async () => {
  const mentee = await createMentee();
  const a = await createMentor();
  const b = await createMentor();
  const ma = await createMentorship(a.profile.id, mentee.profile.id);
  const mb = await createMentorship(b.profile.id, mentee.profile.id);
  actAs(mentee.user.id);
  const at = slotInDays(4);
  assert.equal((await book(ma.id, at)).status, 'success');
  assert.equal(errorOf(await book(mb.id, at)), 'mentora.errors.sessionConflict');
});

test('B10 : pas de réservation avec un mentor suspendu', async () => {
  const { mentee, mentorship } = await pair({ mentorStatus: 'SUSPENDED' });
  actAs(mentee.user.id);
  assert.equal(errorOf(await book(mentorship.id, slotInDays(3))), 'mentora.errors.mentorSuspended');
});

test('réserver depuis une fiche mentor crée le premier mentorat et confirme la séance sans paiement', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  actAs(mentee.user.id);
  const scheduledAt = slotInDays(4);
  const result = await sessions.reserveMentorSession({
    mentorProfileId: mentor.profile.id,
    scheduledAtIso: scheduledAt.toISOString(),
    durationMinutes: 45,
    format: 'REMOTE_VIDEO',
    agenda: 'Préparer mon portfolio',
  });

  assert.equal(result.status, 'success');
  if (result.status !== 'success' || !result.data) return;
  const booking = await prisma.session.findUniqueOrThrow({ where: { id: result.data.id } });
  assert.equal(booking.status, 'SCHEDULED');
  assert.equal(booking.mentorProfileId, mentor.profile.id);
  assert.equal(booking.menteeProfileId, mentee.profile.id);
  assert.equal(booking.scheduledAt.toISOString(), scheduledAt.toISOString());
  assert.equal(booking.durationMinutes, 45);
  assert.equal(booking.meetingUrl?.startsWith('https://'), true);
  assert.equal(await prisma.mentorship.count({ where: { mentorProfileId: mentor.profile.id, menteeProfileId: mentee.profile.id, status: 'ACTIVE' } }), 1);
  assert.equal(await prisma.notification.count({ where: { userId: mentor.user.id, type: 'SESSION_SCHEDULED' } }), 1);
});

test('une réservation directe invalide ne laisse pas de mentorat vide', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  actAs(mentee.user.id);
  const result = await sessions.reserveMentorSession({
    mentorProfileId: mentor.profile.id,
    scheduledAtIso: slotInDays(4, 3).toISOString(),
    durationMinutes: 45,
    format: 'REMOTE_VIDEO',
  });
  assert.equal(errorOf(result), 'mentora.errors.slotTaken');
  assert.equal(await prisma.mentorship.count({ where: { mentorProfileId: mentor.profile.id, menteeProfileId: mentee.profile.id } }), 0);
  assert.equal(await prisma.session.count(), 0);
});

test('la réservation directe refuse un format que le mentor ne propose pas', async () => {
  const mentor = await createMentor();
  const mentee = await createMentee();
  actAs(mentee.user.id);
  const result = await sessions.reserveMentorSession({
    mentorProfileId: mentor.profile.id,
    scheduledAtIso: slotInDays(4).toISOString(),
    durationMinutes: 45,
    format: 'IN_PERSON',
  });
  assert.equal(errorOf(result), 'mentora.errors.invalidFormat');
  assert.equal(await prisma.session.count(), 0);
  assert.equal(await prisma.mentorship.count(), 0);
});

test('M14 : un lien de visio javascript: est refusé', async () => {
  const { mentor, mentorship } = await pair();
  actAs(mentor.user.id);
  const res = await sessions.scheduleSession({
    mentorshipId: mentorship.id,
    scheduledAtIso: slotInDays(3).toISOString(),
    durationMinutes: 60,
    meetingUrl: 'javascript:alert(1)',
  });
  assert.equal(errorOf(res), 'mentora.errors.invalidInput');
});

test('B7 : la clôture par le mentor invite le mentee à laisser un avis', async () => {
  const { mentor, mentee, mentorship } = await pair();
  const s = await createSession(mentorship.id, new Date(Date.now() - 2 * 3600_000));
  actAs(mentor.user.id);
  assert.equal((await sessions.completeSession({ sessionId: s.id })).status, 'success');
  const notifs = await prisma.notification.findMany({ where: { userId: mentee.user.id }, select: { type: true } });
  assert.deepEqual(notifs.map((n) => n.type), ['SESSION_COMPLETED']);
});

test('B8 : le cron clôt les séances finies depuis plus de 48 h, pas les autres', async () => {
  const { mentee, mentorship } = await pair();
  const old = await createSession(mentorship.id, new Date(Date.now() - 72 * 3600_000));
  const recent = await createSession(mentorship.id, new Date(Date.now() - 24 * 3600_000));
  const res = await cronGET(
    new Request('http://localhost/api/cron/sessions-reminder', { headers: { authorization: 'Bearer integration-cron-secret' } }),
  );
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).autoCompleted, { completed: 1, failed: 0 });
  const byId = Object.fromEntries(
    (await prisma.session.findMany({ select: { id: true, status: true } })).map((s) => [s.id, s.status]),
  );
  assert.deepEqual(byId, { [old.id]: 'COMPLETED', [recent.id]: 'SCHEDULED' });
  assert.equal(await prisma.notification.count({ where: { userId: mentee.user.id, type: 'SESSION_COMPLETED' } }), 1);
});

test('le cron refuse un appel sans le secret', async () => {
  const res = await cronGET(new Request('http://localhost/api/cron/sessions-reminder'));
  assert.equal(res.status, 401);
});

// ── Known bugs not fixed yet (phase 2d) ────────────────────────────────

test("une séance future ne peut pas être marquée terminée", async () => {
    const { mentor, mentorship } = await pair();
    const s = await createSession(mentorship.id, slotInDays(5));
    actAs(mentor.user.id);
    assert.equal(errorOf(await sessions.completeSession({ sessionId: s.id })), 'mentora.errors.invalidStatus');
});

test('une séance commencée ne peut plus être annulée', async () => {
    const { mentee, mentorship } = await pair();
    const s = await createSession(mentorship.id, new Date(Date.now() - 10 * 60_000));
    actAs(mentee.user.id);
    assert.equal(
      errorOf(await sessions.cancelSession({ sessionId: s.id, reason: 'Trop tard pour annuler' })),
      'mentora.errors.invalidStatus',
    );
});

test("l'absence d'un participant (NO_SHOW) peut être enregistrée", async () => {
  const { mentor, mentorship } = await pair();
  const session = await createSession(mentorship.id, new Date(Date.now() - 2 * 60 * 60_000));
  actAs(mentor.user.id);
  assert.equal((await sessions.markSessionNoShow({ sessionId: session.id })).status, 'success');
  assert.equal((await prisma.session.findUniqueOrThrow({ where: { id: session.id } })).status, 'NO_SHOW');
});
