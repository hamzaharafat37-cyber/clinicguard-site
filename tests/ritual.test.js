const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../app/ritual-core.js');

const days = (n, start = '2026-11-01') => { const out = []; const d = new Date(start + 'T12:00:00Z'); for (let i = 0; i < n; i++) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); } return out; };

test('copy rules: second person, no exclamation marks', () => {
  const all = [...R.FORTUNES.map(f => f.line), ...R.ACTIONS.map(a => a.text), ...R.ACK_DONE, ...R.ACK_REST, R.WELCOME];
  all.forEach(s => assert.ok(!s.includes('!'), s));
  assert.ok(R.FORTUNES.length >= 10 && R.ACTIONS.length >= 10);
  R.FORTUNES.forEach(f => assert.ok(R.SYMBOLS.includes(f.symbol) && R.TEXTURES.includes(f.texture)));
});

test('drawing is once per day and stable', () => {
  const s = R.fresh();
  const a = R.draw(s, '2026-12-06', 1);
  const b = R.draw(s, '2026-12-06', 2);
  assert.equal(a, b); assert.ok(R.fById(a.fid) && R.aById(a.aid));
});

test('no fortune repeats until every fortune has been seen', () => {
  const s = R.fresh(); const n = R.FORTUNES.length;
  const ids = days(n).map(d => R.draw(s, d).fid);
  assert.equal(new Set(ids).size, n);
});

test('the action category changes every day and actions do not repeat within a category cycle', () => {
  const s = R.fresh(); const list = days(60).map(d => R.draw(s, d));
  for (let i = 1; i < list.length; i++) assert.notEqual(R.aById(list[i].aid).cat, R.aById(list[i - 1].aid).cat);
  R.CATS.forEach(cat => {
    const seq = list.map(e => e.aid).filter(id => R.aById(id).cat === cat);
    const size = R.ACTIONS.filter(a => a.cat === cat).length;
    for (let i = 0; i + size <= seq.length; i += size) assert.equal(new Set(seq.slice(i, i + size)).size, size, cat);
  });
});

test('"not for me today" redraws once, then sets the card aside, with no penalty', () => {
  const s = R.fresh(); const d = '2026-12-06';
  const first = { ...R.draw(s, d) };
  assert.equal(R.skip(s, d), 'redrawn');
  assert.notEqual(s.days[d].fid, first.fid);
  assert.notEqual(s.days[d].aid, first.aid);
  assert.equal(R.skip(s, d), 'aside');
  assert.equal(R.phase(s, d, 10), 'aside');
  assert.ok(R.close(s, d, 'rest'));
  assert.equal(R.phase(s, d, 10), 'closed');
});

test('phases: ready, card, evening, closed', () => {
  const s = R.fresh(); const d = '2026-12-06';
  assert.equal(R.phase(s, d, 9), 'ready');
  R.draw(s, d);
  assert.equal(R.phase(s, d, 9), 'card');
  assert.equal(R.phase(s, d, R.EVENING_HOUR), 'evening');
  const ack = R.close(s, d, 'done', 5);
  assert.ok(R.ACK_DONE.includes(ack));
  assert.equal(R.phase(s, d, 22), 'closed');
  assert.equal(R.close(s, d, 'nope'), null);
});

test('keep toggles a favorite', () => {
  const s = R.fresh(); const d = '2026-12-06'; R.draw(s, d);
  assert.equal(R.keep(s, d), true); assert.equal(R.keep(s, d), false); assert.equal(R.keep(s, d, true), true);
  assert.equal(R.journal(s, { kept: true }).length, 1);
});

test('welcome back only after a gap, never on consecutive days', () => {
  const s = R.fresh();
  assert.equal(R.welcomeBack(s, '2026-12-06', '2026-12-05'), false, 'first time ever is not a return');
  R.draw(s, '2026-12-05');
  assert.equal(R.welcomeBack(s, '2026-12-06', '2026-12-05'), false);
  assert.equal(R.welcomeBack(s, '2026-12-09', '2026-12-08'), true);
});

test('journal lists newest first with a status marker', () => {
  const s = R.fresh();
  R.draw(s, '2026-12-01'); R.close(s, '2026-12-01', 'done');
  R.draw(s, '2026-12-02'); R.close(s, '2026-12-02', 'rest');
  R.draw(s, '2026-12-03');
  const j = R.journal(s);
  assert.deepEqual(j.map(e => e.status), ['open', 'rested', 'done']);
  assert.ok(j[0].line && j[0].action);
});

test('a custom provider can supply the cards', () => {
  const s = R.fresh();
  R.setProvider({ pick: () => ({ fid: 'f03', aid: 'a21' }) });
  try { const e = R.draw(s, '2026-12-06'); assert.equal(e.fid, 'f03'); assert.equal(e.aid, 'a21'); }
  finally { R.setProvider(null); }
  assert.equal(R.provider, R.localProvider);
});
