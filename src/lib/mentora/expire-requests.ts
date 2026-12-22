import 'server-only';

import { expireDueMentorshipRequests } from '@/lib/mentora/services/requests';

/** Server-only entry point used by the authenticated cron route. */
export function expirePendingRequests(): Promise<{ expired: number; failed: number }> {
  return expireDueMentorshipRequests();
}
