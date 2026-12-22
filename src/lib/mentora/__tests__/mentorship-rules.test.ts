import { test } from 'node:test';
import assert from 'node:assert/strict';

import { mentorshipTransitionError } from '../mentorship-rules.ts';

test('pause and resume only accept their source lifecycle state', () => {
  assert.equal(mentorshipTransitionError({ action: 'pause', actor: 'mentee', status: 'ACTIVE' }), null);
  assert.equal(mentorshipTransitionError({ action: 'resume', actor: 'mentor', status: 'PAUSED' }), null);
  assert.equal(mentorshipTransitionError({ action: 'pause', actor: 'mentor', status: 'PAUSED' }), 'invalidStatus');
  assert.equal(mentorshipTransitionError({ action: 'resume', actor: 'mentee', status: 'ACTIVE' }), 'invalidStatus');
});

test('only the mentor completes and only the mentee terminates', () => {
  assert.equal(mentorshipTransitionError({ action: 'complete', actor: 'mentor', status: 'ACTIVE' }), null);
  assert.equal(mentorshipTransitionError({ action: 'terminate', actor: 'mentee', status: 'PAUSED' }), null);
  assert.equal(mentorshipTransitionError({ action: 'complete', actor: 'mentee', status: 'ACTIVE' }), 'forbidden');
  assert.equal(mentorshipTransitionError({ action: 'terminate', actor: 'mentor', status: 'ACTIVE' }), 'forbidden');
});

test('no lifecycle transition is allowed to outsiders or after termination', () => {
  for (const action of ['pause', 'resume', 'complete', 'terminate'] as const) {
    assert.equal(mentorshipTransitionError({ action, actor: 'outsider', status: 'ACTIVE' }), 'forbidden');
  }
  assert.equal(mentorshipTransitionError({ action: 'resume', actor: 'mentee', status: 'COMPLETED' }), 'invalidStatus');
  assert.equal(mentorshipTransitionError({ action: 'complete', actor: 'mentor', status: 'TERMINATED' }), 'invalidStatus');
});
