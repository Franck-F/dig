import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { listMentorshipMessages, MessageServiceError } from '@/lib/mentora/services/messages';

/** Read-only, cursor-paginated mentorship message history. */
export async function GET(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const url = new URL(request.url);
  const mentorshipId = url.searchParams.get('mentorshipId');
  if (!mentorshipId) return NextResponse.json({ error: 'missing_mentorshipId' }, { status: 400 });
  const before = url.searchParams.get('before');
  const rawLimit = Number(url.searchParams.get('limit') ?? 50);
  const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 50;

  try {
    const result = await listMentorshipMessages({ userId, mentorshipId, before, limit });
    return NextResponse.json({
      messages: result.messages.map((message) => ({
        id: message.id,
        body: message.body,
        senderUserId: message.senderUserId,
        sentAt: message.sentAt.toISOString(),
        attachmentUrl: message.attachmentUrl,
      })),
      hasMore: result.hasMore,
      olderCursor: result.nextCursor,
    });
  } catch (error) {
    if (error instanceof MessageServiceError) {
      if (error.code === 'notFound') return NextResponse.json({ error: error.code }, { status: 404 });
      if (error.code === 'forbidden') return NextResponse.json({ error: error.code }, { status: 403 });
      if (error.code === 'invalidCursor') return NextResponse.json({ error: error.code }, { status: 400 });
    }
    console.error('[api.mentora.messages]', error);
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}
