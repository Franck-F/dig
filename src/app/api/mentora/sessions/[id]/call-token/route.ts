import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { notify } from '@/lib/mentora/notifications';
import { createJaasJwt, getJaasConfig } from '@/lib/mentora/jaas';

export const dynamic = 'force-dynamic';

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const identity = await auth();
  const userId = identity?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Authentification requise.' }, { status: 401 });

  const config = getJaasConfig();
  if (!config) {
    return NextResponse.json({ error: 'La visioconférence n’est pas encore configurée.' }, { status: 503 });
  }

  const { id } = await params;
  const session = await prisma.session.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      mentorship: {
        select: {
          mentorProfile: { select: { userId: true } },
          menteeProfile: { select: { userId: true } },
        },
      },
    },
  });
  if (!session) return NextResponse.json({ error: 'Session introuvable.' }, { status: 404 });

  const mentorUserId = session.mentorship.mentorProfile.userId;
  const menteeUserId = session.mentorship.menteeProfile.userId;
  if (userId !== mentorUserId && userId !== menteeUserId) {
    return NextResponse.json({ error: 'Cette session ne vous est pas accessible.' }, { status: 403 });
  }
  if (session.status !== 'SCHEDULED' && session.status !== 'IN_PROGRESS') {
    return NextResponse.json({ error: 'Cette session ne peut plus être démarrée.' }, { status: 409 });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, firstName: true, lastName: true },
  });
  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim()
    || user?.name?.trim()
    || 'Participant Mentora';

  const room = `mentora-${session.id}`;
  const now = new Date();
  const staleBefore = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const counterpartUserId = userId === mentorUserId ? menteeUserId : mentorUserId;

  try {
    await prisma.$transaction(async (tx) => {
      const started = await tx.session.updateMany({
        where: {
          id,
          status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
          OR: [{ callStartedAt: null }, { callStartedAt: { lt: staleBefore } }],
        },
        data: { callStartedAt: now, callStartedByUserId: userId },
      });
      if (started.count === 1) {
        await notify(counterpartUserId, 'CALL_STARTED', {
          sessionId: id,
          starterName: displayName,
        }, {
          tx,
          email: false,
          dedupeKey: `CALL_STARTED:${id}:${now.getTime()}`,
        });
      }
    });
  } catch (error) {
    console.error('[mentora call] could not notify the counterpart', error);
  }

  const jwt = createJaasJwt(config, room, { id: userId, name: displayName });
  return NextResponse.json({ appId: config.appId, room, jwt }, {
    headers: { 'Cache-Control': 'private, no-store, max-age=0' },
  });
}
