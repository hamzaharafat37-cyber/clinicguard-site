const test = require('node:test');
const assert = require('node:assert/strict');
const { availableToday, buildSchedule, localDraft } = require('../planning');

test('quick draft respects the budget and leaves unfinished lines out', () => {
  assert.deepEqual(localDraft('Study\n\nReply\nLaundry', 30, 'normal'), [
    { title: 'Study', minutes: 20 }, { title: 'Reply', minutes: 10 },
  ]);
});

test('schedule fits smaller tasks before an event and preserves source tasks', () => {
  const start = new Date(2026, 10, 30, 18).getTime();
  const task = { id: 'study', kind: 'task', title: 'Study', estMinutes: 30 };
  const shorter = { id: 'reply', kind: 'task', title: 'Reply', estMinutes: 5 };
  const event = { kind: 'event', dueAt: start + 10 * 60_000 };
  assert.deepEqual(buildSchedule([task, shorter, event], start, 60, 'normal'), [
    { id: 'reply', title: 'Reply', at: start, duration: 5 * 60_000 },
  ]);
  assert.equal(shorter.scheduledAt, undefined);
});

test('available time ends at local midnight', () => {
  assert.equal(availableToday(new Date(2026, 10, 30, 23, 53).getTime(), 120), 7);
});
