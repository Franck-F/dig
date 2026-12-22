import 'server-only';
import { randomUUID } from 'node:crypto';
import type { NotificationType, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getAppUrl } from '@/lib/app-url';
import {
  DEFAULT_TIME_ZONE,
  buildEmailVars,
  displayName,
  isEmailEnabled,
  renderNotificationEmail,
  type EmailPayloads,
} from './notification-emails';

const APP_URL = getAppUrl();

export type NotifyOptions = {
  /** Suppress email delivery for this notification. */
  email?: boolean;
  /** Stable event key. Repeated delivery creates neither a second notification nor email. */
  dedupeKey?: string;
  /** Pass the domain transaction when the event must commit with its state change. */
  tx?: Prisma.TransactionClient;
};

export type NotifyPayload = Record<string, unknown>;
export type NotifyPayloadFor<T extends NotificationType> = T extends keyof EmailPayloads
  ? EmailPayloads[T] & NotifyPayload
  : NotifyPayload;

function stableEventKey(type: NotificationType, payload: NotifyPayload, explicit?: string): string | undefined {
  if (explicit) return explicit;
  const keys = ['requestId', 'sessionId', 'mentorshipId', 'mentorProfileId', 'messageId'];
  const entity = keys.map((key) => payload[key]).find((value) => typeof value === 'string');
  if (typeof entity !== 'string') return undefined;
  if (type === 'NEW_MESSAGE' && typeof payload.mentorshipId === 'string') {
    return `NEW_MESSAGE:thread:${payload.mentorshipId}`;
  }
  return `${type}:${entity}`;
}

async function loadEmailMessages(locale: 'fr' | 'en'): Promise<Record<string, unknown>> {
  const mod = locale === 'en'
    ? await import('../../../messages/en.json')
    : await import('../../../messages/fr.json');
  return mod.default as Record<string, unknown>;
}

function htmlText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replace(/https?:\/\/[^\s]+/g, (url) => `<a href="${url}">${url}</a>`)
    .replaceAll('\n', '<br>');
}

async function enqueueNotificationEmail<T extends keyof EmailPayloads>(
  tx: Prisma.TransactionClient,
  userId: string,
  type: T,
  payload: EmailPayloads[T],
  notificationId: string,
  dedupeKey?: string,
): Promise<void> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      emailBouncedAt: true,
      locale: true,
      firstName: true,
      lastName: true,
      name: true,
      mentorProfile: { select: { timezone: true } },
      menteeProfile: { select: { timezone: true } },
    },
  });
  if (!user?.email || user.emailBouncedAt) return;

  const counterpartUserId = (payload as { counterpartUserId?: unknown }).counterpartUserId;
  const counterpart = typeof counterpartUserId === 'string'
    ? await tx.user.findUnique({
        where: { id: counterpartUserId },
        select: { firstName: true, lastName: true, name: true },
      })
    : null;
  const locale = user.locale === 'en' ? 'en' : 'fr';
  const messages = await loadEmailMessages(locale);
  const vars = buildEmailVars(type, payload, {
    recipientName: user.firstName?.trim() || displayName(user),
    counterpartName: counterpart ? displayName(counterpart) : '',
    locale,
    timeZone: user.mentorProfile?.timezone || user.menteeProfile?.timezone || DEFAULT_TIME_ZONE,
    appUrl: APP_URL,
  });
  const { subject, body } = renderNotificationEmail(type, messages, vars);
  const audienceTag = dedupeKey
    ? `mentora:${type}:${dedupeKey}`
    : `mentora:${type}:${notificationId}:${randomUUID()}`;

  await tx.emailQueueItem.createMany({
    data: [{
      to: user.email,
      subject,
      html: `<p>${htmlText(body)}</p>`,
      text: body,
      audienceTag,
    }],
    skipDuplicates: true,
  });
}

async function writeNotification<T extends NotificationType>(
  tx: Prisma.TransactionClient,
  userId: string,
  type: T,
  payload: NotifyPayloadFor<T>,
  opts: NotifyOptions,
): Promise<{ id: string }> {
  let notification: { id: string } | null = null;
  if (opts.dedupeKey) {
    notification = await tx.notification.findFirst({
      where: { userId, dedupeKey: opts.dedupeKey },
      select: { id: true },
    });
    if (notification && type === 'NEW_MESSAGE') {
      await tx.notification.update({
        where: { id: notification.id },
        data: { payload: (payload as Prisma.InputJsonValue) ?? {}, createdAt: new Date(), readAt: null },
      });
    }
  }
  if (!notification) {
    notification = await tx.notification.create({
      data: {
        userId,
        type,
        payload: (payload as Prisma.InputJsonValue) ?? {},
        dedupeKey: opts.dedupeKey ?? null,
      },
      select: { id: true },
    });
  }
  if (opts.email !== false && isEmailEnabled(type)) {
    await enqueueNotificationEmail(
      tx,
      userId,
      type,
      payload as EmailPayloads[typeof type],
      notification.id,
      opts.dedupeKey,
    );
  }
  return notification;
}

/** Persist the in-app notification and its transactional email in the outbox. */
export async function notify<T extends NotificationType>(
  userId: string,
  type: T,
  payload: NotifyPayloadFor<T>,
  opts: NotifyOptions = {},
): Promise<{ id: string } | null> {
  const effectiveOpts = { ...opts, dedupeKey: stableEventKey(type, payload, opts.dedupeKey) };
  try {
    if (effectiveOpts.tx) return await writeNotification(effectiveOpts.tx, userId, type, payload, effectiveOpts);
    return await prisma.$transaction((tx) => writeNotification(tx, userId, type, payload, effectiveOpts));
  } catch (error) {
    if (opts.tx) throw error;
    // A concurrent retry may have inserted the same stable event key. Resolve
    // the winner and leave its already-enqueued email as the single delivery.
    const candidate = error as { code?: string };
    if (candidate?.code === 'P2002' && effectiveOpts.dedupeKey) {
      const existing = await prisma.notification.findFirst({
        where: { userId, dedupeKey: effectiveOpts.dedupeKey },
        select: { id: true },
      });
      if (existing) return existing;
    }
    console.error('[mentora notify] event persistence failed', error);
    return null;
  }
}
