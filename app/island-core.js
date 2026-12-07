// Lumio island: sparks and upgrades. Pure logic, no DOM, so it runs in the browser and in node tests.
// Sparks come from showing up (starting, minutes, finished tasks), with a daily cap so leaving a timer running
// can't farm them. You choose what to upgrade. Nothing ever decays, nothing can be bought, nobody can raid you.
(function (root) {
  'use strict';
  const DAILY_CAP = 25;
  const COST = [5, 10, 18, 28, 40];           // cost to go from stage s to s+1 (s = 0..4)
  const MAX_STAGE = 5;
  const BUILDINGS = [
    { id: 'home', name: 'Home', about: 'Where your island began.', stages: ['Beach hut', 'Cottage', 'Two-story house', 'Garden house', 'Hilltop manor'] },
    { id: 'lighthouse', name: 'Lighthouse', about: 'A light for the days that feel foggy.', stages: ['Stone base', 'Short tower', 'Striped tower', 'Lantern room', 'Shining beacon'] },
    { id: 'library', name: 'Library', about: 'For every chapter you started.', stages: ['Book cart', 'Reading hut', 'Library hall', 'Domed library', 'Grand library'] },
    { id: 'cafe', name: 'Café', about: 'A warm place to take a break.', stages: ['Tea cart', 'Market stall', 'Corner café', 'Terrace café', 'Harbor café'] },
    { id: 'mill', name: 'Windmill', about: 'Small turns that keep going.', stages: ['Seed garden', 'Garden and well', 'Mill base', 'Windmill', 'Windmill and orchard'] },
    { id: 'harbor', name: 'Harbor', about: 'Boats come in when you show up.', stages: ['Rowboat', 'Wooden dock', 'Sailboat', 'Fishing pier', 'Lantern harbor'] },
  ];
  const byId = id => BUILDINGS.find(b => b.id === id);

  // Every island starts with a beach hut and a few starter sparks, so the first upgrade can be tried right away.
  const STARTER = 10;
  const fresh = () => ({ v: 1, sparks: STARTER, earnedTotal: STARTER, stages: { home: 1 }, ledger: { starter: STARTER }, byDay: {}, upgrades: [], seeded: false });
  function normalize(s) {
    const f = fresh();
    if (!s || typeof s !== 'object') return f;
    const out = Object.assign(f, s);
    out.stages = Object.assign({ home: 1 }, s.stages || {});
    out.ledger = s.ledger || {}; out.byDay = s.byDay || {}; out.upgrades = s.upgrades || [];
    out.sparks = Math.max(0, Number(out.sparks) || 0);
    return out;
  }

  // Sparks for one focus session: 3 for starting, plus 1 per full 5 minutes (up to 6 more).
  const sessionSparks = ms => (ms >= 30000 ? 3 + Math.min(6, Math.floor(ms / 300000)) : 0);
  const TASK_SPARKS = 2;

  // Grant sparks once per id (a session or task id), within the daily cap. Returns how many were granted.
  function earn(s, id, amount, day) {
    if (!id || !(amount > 0) || s.ledger[id] !== undefined) return 0;
    const used = s.byDay[day] || 0;
    const grant = Math.max(0, Math.min(amount, DAILY_CAP - used));
    s.ledger[id] = grant;
    if (!grant) return 0;
    s.byDay[day] = used + grant; s.sparks += grant; s.earnedTotal += grant;
    return grant;
  }
  const leftToday = (s, day) => Math.max(0, DAILY_CAP - (s.byDay[day] || 0));

  const stageOf = (s, id) => Math.max(0, Math.min(MAX_STAGE, s.stages[id] || 0));
  function nextCost(s, id) { const st = stageOf(s, id); return st >= MAX_STAGE ? null : COST[st]; }
  function canUpgrade(s, id) {
    const cost = nextCost(s, id);
    if (cost === null) return { ok: false, max: true, cost: null, need: 0 };
    return { ok: s.sparks >= cost, max: false, cost, need: Math.max(0, cost - s.sparks) };
  }
  function upgrade(s, id, now = Date.now()) {
    if (!byId(id)) return null;
    const c = canUpgrade(s, id); if (!c.ok) return null;
    s.sparks -= c.cost; s.stages[id] = stageOf(s, id) + 1;
    s.upgrades.push({ id, stage: s.stages[id], cost: c.cost, at: now });
    return s.stages[id];
  }
  const stageName = (id, st) => (st > 0 ? byId(id).stages[st - 1] : 'Empty plot');
  const totalStages = s => BUILDINGS.reduce((a, b) => a + stageOf(s, b.id), 0);
  const complete = s => BUILDINGS.every(b => stageOf(s, b.id) >= MAX_STAGE);

  // One-time: give sparks for focus history from before the island existed (same rules, same daily cap).
  function seedFromHistory(s, sessions, tasks, dayKey) {
    let n = 0;
    (sessions || []).forEach(x => { if (x && x.id && x.start) n += earn(s, 's:' + x.id, sessionSparks(x.ms || 0), dayKey(new Date(x.start))); });
    (tasks || []).forEach(t => { if (t && t.done && t.doneAt && !t.sample) n += earn(s, 't:' + t.id, TASK_SPARKS, dayKey(new Date(t.doneAt))); });
    return n;
  }

  const api = { STARTER, DAILY_CAP, COST, MAX_STAGE, BUILDINGS, TASK_SPARKS, byId, fresh, normalize, sessionSparks, earn, leftToday, stageOf, nextCost, canUpgrade, upgrade, stageName, totalStages, complete, seedFromHistory };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LumioIsland = api;
})(typeof window !== 'undefined' ? window : globalThis);
