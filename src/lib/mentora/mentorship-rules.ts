export type MentorshipLifecycleAction = 'pause' | 'resume' | 'complete' | 'terminate';
export type MentorshipActor = 'mentor' | 'mentee' | 'outsider';
export type MentorshipLifecycleStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'TERMINATED';

/** Returns null when the actor may perform this transition. */
export function mentorshipTransitionError(input: {
  action: MentorshipLifecycleAction;
  actor: MentorshipActor;
  status: MentorshipLifecycleStatus;
}): 'forbidden' | 'invalidStatus' | null {
  if (input.actor === 'outsider') return 'forbidden';
  if (input.action === 'complete' && input.actor !== 'mentor') return 'forbidden';
  if (input.action === 'terminate' && input.actor !== 'mentee') return 'forbidden';

  const allowed =
    (input.action === 'pause' && input.status === 'ACTIVE') ||
    (input.action === 'resume' && input.status === 'PAUSED') ||
    ((input.action === 'complete' || input.action === 'terminate') &&
      (input.status === 'ACTIVE' || input.status === 'PAUSED'));
  return allowed ? null : 'invalidStatus';
}
