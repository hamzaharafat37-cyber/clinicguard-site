const test = require('node:test');
const assert = require('node:assert/strict');
const { rank } = require('../app/focus-window');

const today = '2026-12-06';
const task = (id, minutes, extra = {}) => ({ id, minutes, date: today, ...extra });

test('a window favors work that fits and offers a bounded start when nothing fits', () => {
  const queue = [task('report', 90, { high: true }), task('notes', 15)];
  assert.equal(rank(queue, 15, today)[0].task.id, 'notes');
  const [start] = rank(queue, 5, today);
  assert.equal(start.task.id, 'report');
  assert.equal(start.duration, 5);
  assert.equal(start.fits, false);
  assert.equal(rank(queue, 30, today)[0].duration, 15);
});

test('personal work takes precedence over samples, including on an empty day', () => {
  const sample = task('sample', 5, { sample: true });
  assert.equal(rank([sample], 5, today).length, 1);
  assert.equal(rank([sample, task('real', 30)], 5, today)[0].task.id, 'real');
  assert.deepEqual(rank([sample, task('done', 5, { done: true }), task('future', 5, { date: '2026-12-07' })], 5, today), []);
});

test('deadlines, priority, carryover and estimates break ties without changing stored order', () => {
  const queue = [task('quick', 5), task('priority', 10, { high: true }), task('due', 15, { dueAt: 123 }), task('carried', 15, { date:'2026-12-05' })];
  assert.deepEqual(rank(queue, 15, today).map(x => x.task.id), ['due', 'priority', 'carried', 'quick']);
  assert.equal(queue[0].id, 'quick');
});
