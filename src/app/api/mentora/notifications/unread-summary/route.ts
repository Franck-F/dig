import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { MENTORA_NOTIFICATION_TYPES } from '@/lib/mentora/notification-types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const identity = await auth();
  const userId = identity?.user?.id;
  if (!userId) return NextResponse.json({ error: 'Authentification requise.' }, { status: 401 });

  const [unreadCount, latestCall] = await Promise.all([
    prisma.notification.count({
      where: { userId, readAt: null, type: { in: [...MENTORA_NOTIFICATION_TYPES] } },
    }),
    prisma.notification.findFirst({
      where: { userId, readAt: null, type: 'CALL_STARTED' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, payload: true },
    }),
  ]);
  const payload = (latestCall?.payload ?? {}) as Record<string, unknown>;
  const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId : null;
  const starterName = typeof payload.starterName === 'string' ? payload.starterName : null;

  return NextResponse.json({
    unreadCount,
    callInvite: latestCall && sessionId ? {
      id: latestCall.id,
      sessionId,
      starterName,
    } : null,
  }, { headers: { 'Cache-Control': 'private, no-store, max-age=0' } });
}
