const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../app/island-core.js');

const day = d => d.toISOString().slice(0, 10);

test('a new island starts with a beach hut and starter sparks', () => {
  const s = L.fresh();
  assert.equal(L.stageOf(s, 'home'), 1);
  assert.equal(L.stageName('home', 1), 'Beach hut');
  assert.equal(s.sparks, L.STARTER);
  assert.equal(L.stageOf(s, 'lighthouse'), 0);
  assert.equal(L.stageName('lighthouse', 0), 'Empty plot');
});

test('session sparks: 3 for starting plus 1 per 5 minutes, capped', () => {
  assert.equal(L.sessionSparks(10000), 0);
  assert.equal(L.sessionSparks(60000), 3);
  assert.equal(L.sessionSparks(5 * 60000), 4);
  assert.equal(L.sessionSparks(25 * 60000), 8);
  assert.equal(L.sessionSparks(240 * 60000), 9);
});

test('earning is idempotent per id and respects the daily cap', () => {
  const s = L.fresh(); const d = '2026-12-06';
  assert.equal(L.earn(s, 's:a', 9, d), 9);
  assert.equal(L.earn(s, 's:a', 9, d), 0, 'same id never pays twice');
  assert.equal(L.earn(s, 's:b', 9, d), 9);
  assert.equal(L.earn(s, 's:c', 9, d), 7, 'only what is left under the cap');
  assert.equal(L.leftToday(s, d), 0);
  assert.equal(L.earn(s, 's:d', 9, d), 0);
  assert.equal(L.earn(s, 's:e', 3, '2026-12-07'), 3, 'a new day has a new cap');
  assert.equal(s.sparks, L.STARTER + 28);
});

test('upgrades cost sparks, go one stage at a time and stop at stage 5', () => {
  const s = L.fresh(); s.sparks = 1000;
  assert.deepEqual(L.canUpgrade(s, 'lighthouse'), { ok: true, max: false, cost: 5, need: 0 });
  for (let i = 1; i <= 5; i++) assert.equal(L.upgrade(s, 'lighthouse'), i);
  assert.equal(L.upgrade(s, 'lighthouse'), null);
  assert.equal(L.canUpgrade(s, 'lighthouse').max, true);
  assert.equal(s.sparks, 1000 - L.COST.reduce((a, b) => a + b, 0));
  assert.equal(L.upgrade(s, 'nope'), null);
});

test('not enough sparks means no change and a clear "need" number', () => {
  const s = L.fresh(); s.sparks = 3;
  const c = L.canUpgrade(s, 'cafe');
  assert.equal(c.ok, false); assert.equal(c.need, 2);
  assert.equal(L.upgrade(s, 'cafe'), null);
  assert.equal(s.sparks, 3); assert.equal(L.stageOf(s, 'cafe'), 0);
});

test('history seeding counts past sessions and finished tasks once', () => {
  const s = L.fresh();
  const t0 = new Date('2026-12-01T10:00:00Z').getTime();
  const sessions = [{ id: 'x', start: t0, ms: 10 * 60000 }, { id: 'y', start: t0 + 864e5, ms: 20000 }];
  const tasks = [{ id: 't1', done: true, doneAt: t0 }, { id: 't2', done: true, doneAt: t0, sample: true }, { id: 't3', done: false }];
  const n = L.seedFromHistory(s, sessions, tasks, day);
  assert.equal(n, 5 + 2);
  assert.equal(L.seedFromHistory(s, sessions, tasks, day), 0);
});

test('normalize repairs missing fields and never goes negative', () => {
  const s = L.normalize({ sparks: -4, stages: { cafe: 2 } });
  assert.equal(s.sparks, 0); assert.equal(L.stageOf(s, 'home'), 1); assert.equal(L.stageOf(s, 'cafe'), 2);
  assert.deepEqual(L.normalize(null).stages, { home: 1 });
});

test('the island can be completed', () => {
  const s = L.fresh(); s.sparks = 10000;
  L.BUILDINGS.forEach(b => { while (L.upgrade(s, b.id)); });
  assert.equal(L.complete(s), true);
  assert.equal(L.totalStages(s), L.BUILDINGS.length * L.MAX_STAGE);
});
