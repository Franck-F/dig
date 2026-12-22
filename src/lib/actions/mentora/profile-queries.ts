'use server';

import { auth } from '@/auth';
import { mentorProfilePrefill, menteeProfilePrefill } from '@/lib/mentora/services/profile-prefill';

/**
 * Read-only fetch helper consumed by `/mentora/become-a-mentor` so it can
 * decide whether to render the wizard, the "in review" notice, or redirect
 * an active mentor to their dashboard.
 *
 * `'use server'` means imports of this module from Client Components only
 * pull in an RPC stub — `prisma` stays on the server.
 */
export async function getMentorProfileForCurrentUser() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return null;
  return mentorProfilePrefill(userId);
}

/**
 * Read-only fetch helper consumed by `/mentora/onboarding` so it can pre-fill
 * the wizard from any existing MenteeProfile. Shape matches the
 * `OnboardingPrefill` type expected by the client wizard.
 */
export async function getMenteeProfileForCurrentUser() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return null;
  return menteeProfilePrefill(userId);
}
