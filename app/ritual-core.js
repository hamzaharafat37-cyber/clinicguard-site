// Lumio daily card: draw one card a day, a short line plus one small action, then close the day.
// Pure logic, no DOM. No points, no streak penalties. A missed day is simply a missed day.
// The card source sits behind a provider, so a server can supply cards later without UI changes.
(function (root) {
  'use strict';
  const SYMBOLS = ['sprout', 'compass', 'shell', 'sun', 'moon', 'key', 'feather', 'lantern', 'wave', 'leaf', 'star', 'door'];
  const TEXTURES = ['dots', 'lines', 'waves', 'grain', 'rings'];
  const F = (id, symbol, line) => ({ id, symbol, line, texture: TEXTURES[id.charCodeAt(1) % TEXTURES.length] });
  const FORTUNES = [
    F('f01', 'sprout', 'You don’t have to finish today. You only have to begin.'),
    F('f02', 'compass', 'Something small you start this morning will carry you further than you expect.'),
    F('f03', 'shell', 'You are allowed to do this slowly.'),
    F('f04', 'sun', 'The hardest part of your day may already be behind you.'),
    F('f05', 'moon', 'A quiet hour is waiting for you somewhere in today.'),
    F('f06', 'key', 'The next step gets easier once your hands are moving.'),
    F('f07', 'feather', 'What feels heavy now will feel lighter once you name it.'),
    F('f08', 'lantern', 'Someone will be glad you reached out.'),
    F('f09', 'wave', 'You’ve done harder things than this, one piece at a time.'),
    F('f10', 'leaf', 'Today rewards the version of you who keeps it simple.'),
    F('f11', 'star', 'Your attention is a gift. Spend a little of it on yourself.'),
    F('f12', 'door', 'A door you’ve been avoiding is lighter than it looks.'),
    F('f13', 'moon', 'Rest is part of the work, not a break from it.'),
    F('f14', 'sun', 'You’ll notice something good today if you look up once.'),
    F('f15', 'shell', 'Small and steady will get you there.'),
    F('f16', 'leaf', 'The tidy corner you make today will greet you tomorrow.'),
    F('f17', 'compass', 'You can change how today goes, at any hour.'),
    F('f18', 'feather', 'Let today be ordinary in a good way.'),
    F('f19', 'key', 'You don’t need more time for the first five minutes.'),
    F('f20', 'sprout', 'The kindest plan is the one you’ll actually start.'),
    F('f21', 'wave', 'There’s more room in today than it seemed at first.'),
    F('f22', 'lantern', 'Whatever you carry, you can set some of it down tonight.'),
    F('f23', 'star', 'Your pace is allowed to be your own.'),
    F('f24', 'door', 'A good day can start in the middle.'),
  ].map((f, i) => Object.assign(f, { texture: TEXTURES[i % TEXTURES.length] }));
  const CATS = ['move', 'tidy', 'connect', 'rest', 'mind', 'outside'];
  const A = (id, cat, text) => ({ id, cat, text });
  const ACTIONS = [
    A('a01', 'move', 'Stand up and stretch for one minute.'),
    A('a02', 'move', 'Walk to a window and take five slow breaths.'),
    A('a03', 'move', 'Take a ten-minute walk without your phone.'),
    A('a04', 'move', 'Refill your water and drink half of it.'),
    A('a05', 'tidy', 'Clear one surface you can see from where you sit.'),
    A('a06', 'tidy', 'Close every tab you don’t need.'),
    A('a07', 'tidy', 'Put three things back where they belong.'),
    A('a08', 'tidy', 'Write tomorrow’s first task on a sticky note.'),
    A('a09', 'connect', 'Send a two-line message to someone you miss.'),
    A('a10', 'connect', 'Thank one person for something small.'),
    A('a11', 'connect', 'Reply to the message you’ve been putting off.'),
    A('a12', 'connect', 'Ask a friend how their week is going.'),
    A('a13', 'rest', 'Take a five-minute break with your eyes closed.'),
    A('a14', 'rest', 'Eat one meal away from a screen.'),
    A('a15', 'rest', 'Put your phone in another room for twenty minutes.'),
    A('a16', 'rest', 'Go to bed fifteen minutes earlier tonight.'),
    A('a17', 'mind', 'Write down three things on your mind, then pick one.'),
    A('a18', 'mind', 'Give the smallest task on your list five minutes.'),
    A('a19', 'mind', 'Read five pages of something you chose.'),
    A('a20', 'mind', 'Write one sentence about how today felt.'),
    A('a21', 'outside', 'Step outside and notice three sounds.'),
    A('a22', 'outside', 'Look at the sky for one full minute.'),
    A('a23', 'outside', 'Open a window and let some fresh air in.'),
    A('a24', 'outside', 'Find one green thing and look at it closely.'),
  ];
  const ACK_DONE = [
    'You did the small thing. That is how bigger things start.',
    'You kept a quiet promise to yourself today.',
    'That counts, and it counts for more than it looks.',
    'Today has something good in it now. Rest easy.',
  ];
  const ACK_REST = [
    'Not today is a fine answer. You still checked in.',
    'Resting is a choice too. Tomorrow brings a fresh card.',
    'Thank you for being honest with yourself. That is its own kind of care.',
    'Some days are for letting go. This can be one of them.',
  ];
  const WELCOME = 'Welcome back. Today’s card is ready whenever you are.';
  const EVENING_HOUR = 17, MAX_REDRAWS = 1;

  const fById = id => FORTUNES.find(f => f.id === id);
  const aById = id => ACTIONS.find(a => a.id === id);
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const fresh = () => ({ v: 1, days: {} });
  const normalize = r => (r && typeof r === 'object' && r.days ? r : fresh());
  const sortedDays = R => Object.keys(R.days).sort();
  // Every card shown (including redraws), oldest first.
  function shown(R, beforeDay) {
    const out = [];
    sortedDays(R).forEach(d => { if (beforeDay && d >= beforeDay) return; const e = R.days[d]; (e.prev || []).forEach(p => out.push(p)); out.push({ fid: e.fid, aid: e.aid }); });
    return out;
  }
  // "Seen in the current cycle": walk back from the newest until the pool would be exhausted.
  function cycleSeen(ids, poolSize) { const seen = new Set(); for (let i = ids.length - 1; i >= 0; i--) { if (seen.size >= poolSize - 1) break; seen.add(ids[i]); } return seen; }

  // The local provider: no fortune repeats until all have been seen, the action category changes
  // from the previous card, and no action repeats within its category until that category is used up.
  const localProvider = {
    pick(history, day, exclude) {
      const ex = exclude || []; const r = rng(hash(day + '|' + ex.length));
      const exF = new Set(ex.map(x => x.fid)), exA = new Set(ex.map(x => x.aid));
      const seenF = cycleSeen(history.map(h => h.fid), FORTUNES.length);
      let poolF = FORTUNES.filter(f => !seenF.has(f.id) && !exF.has(f.id));
      if (!poolF.length) poolF = FORTUNES.filter(f => !exF.has(f.id));
      const lastA = history.length ? aById(history[history.length - 1].aid) : null;
      const exCats = new Set(ex.map(x => (aById(x.aid) || {}).cat));
      let cats = CATS.filter(c => (!lastA || c !== lastA.cat) && !exCats.has(c));
      if (!cats.length) cats = CATS.filter(c => !lastA || c !== lastA.cat);
      const cat = cats[Math.floor(r() * cats.length)];
      const inCat = ACTIONS.filter(a => a.cat === cat);
      const seenA = cycleSeen(history.map(h => h.aid).filter(id => (aById(id) || {}).cat === cat), inCat.length);
      let poolA = inCat.filter(a => !seenA.has(a.id) && !exA.has(a.id));
      if (!poolA.length) poolA = inCat.filter(a => !exA.has(a.id));
      return { fid: poolF[Math.floor(r() * poolF.length)].id, aid: poolA[Math.floor(r() * poolA.length)].id };
    },
  };
  let provider = localProvider;
  const setProvider = p => { provider = p && typeof p.pick === 'function' ? p : localProvider; };

  function draw(R, day, now) {
    if (R.days[day]) return R.days[day];
    const p = provider.pick(shown(R, day), day, []);
    return (R.days[day] = { day, fid: p.fid, aid: p.aid, drawnAt: now || Date.now(), kept: false, skips: 0, prev: [], aside: false, close: null, closedAt: null });
  }
  // "Not for me today": one gentle redraw, then the card is simply set aside. No penalty either way.
  function skip(R, day) {
    const e = R.days[day]; if (!e || e.close) return null;
    if (e.skips < MAX_REDRAWS) {
      const ex = (e.prev || []).concat([{ fid: e.fid, aid: e.aid }]);
      const p = provider.pick(shown(R, day), day, ex);
      e.prev = ex; e.fid = p.fid; e.aid = p.aid; e.kept = false; e.skips++;
      return 'redrawn';
    }
    e.aside = true; return 'aside';
  }
  function keep(R, day, on) { const e = R.days[day]; if (!e) return false; e.kept = on === undefined ? !e.kept : !!on; return e.kept; }
  function close(R, day, how, now) {
    const e = R.days[day]; if (!e || (how !== 'done' && how !== 'rest')) return null;
    e.close = how; e.closedAt = now || Date.now(); e.aside = false;
    const list = how === 'done' ? ACK_DONE : ACK_REST;
    return list[hash(day + how) % list.length];
  }
  function phase(R, day, hour) {
    const e = R.days[day];
    if (!e) return 'ready';
    if (e.close) return 'closed';
    if (e.aside) return 'aside';
    return hour >= EVENING_HOUR ? 'evening' : 'card';
  }
  // True when the last card was drawn two or more days ago. Used for a warm "welcome back", never a warning.
  function welcomeBack(R, day, yesterday) {
    if (R.days[day]) return false;
    const prev = sortedDays(R).filter(d => d < day);
    return prev.length > 0 && prev[prev.length - 1] < yesterday;
  }
  function journal(R, opts) {
    const o = opts || {};
    return sortedDays(R).reverse().map(d => R.days[d]).filter(e => !o.kept || e.kept).slice(0, o.limit || 60)
      .map(e => ({ day: e.day, line: (fById(e.fid) || {}).line, action: (aById(e.aid) || {}).text, symbol: (fById(e.fid) || {}).symbol, kept: e.kept, status: e.close === 'done' ? 'done' : e.close === 'rest' ? 'rested' : e.aside ? 'aside' : 'open' }));
  }
  const ackFor = (day, how) => (how === 'done' ? ACK_DONE : ACK_REST)[hash(day + how) % 4];

  const api = { FORTUNES, ACTIONS, CATS, SYMBOLS, TEXTURES, ACK_DONE, ACK_REST, WELCOME, EVENING_HOUR, MAX_REDRAWS, fById, aById, fresh, normalize, localProvider, setProvider, get provider() { return provider; }, shown, draw, skip, keep, close, phase, welcomeBack, journal, ackFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LumioRitual = api;
})(typeof window !== 'undefined' ? window : globalThis);
