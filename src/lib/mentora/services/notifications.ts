import 'server-only';
import { prisma } from '@/lib/prisma';

export class MentoraNotificationServiceError extends Error {
  readonly code: 'notFound' | 'forbidden';

  constructor(code: MentoraNotificationServiceError['code']) {
    super(code);
    this.name = 'MentoraNotificationServiceError';
    this.code = code;
  }
}

export async function markNotificationRead(userId: string, notificationId: string): Promise<void> {
  const updated = await prisma.notification.updateMany({
    where: { id: notificationId, userId, readAt: null },
    data: { readAt: new Date() },
  });
  if (updated.count) return;
  const exists = await prisma.notification.findUnique({ where: { id: notificationId }, select: { userId: true } });
  if (!exists) throw new MentoraNotificationServiceError('notFound');
  if (exists.userId !== userId) throw new MentoraNotificationServiceError('forbidden');
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  const updated = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return updated.count;
}
