// Lumio app demo. One mobile app: Today, Planner, Together, Progress, plus a full-screen Focus.
// Tasks and focus history live on this device. Accounts, AI and buddies use the real /api endpoints.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const KEY = 'lumio:demo:v1';
  const DEMO = { email: 'demo@demo.com', password: 'password123!' };
  const MIN = 60000;
  let smallTown = null, bigTown = null, rewardTown = null; // 3D islands (app/island3d.js)
  const ISL = window.LumioIsland;
  const app = $('#app');

  /* ---------------- dates ---------------- */
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dayKey(d); };
  const today = () => dayKey();
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDay = k => { if (!k) return 'Someday'; const t = today(); if (k === t) return 'Today'; if (k === addDays(t, 1)) return 'Tomorrow'; const d = fromKey(k); return `${WD[d.getDay()]} ${MO[d.getMonth()]} ${d.getDate()}`; };
  const fmtMin = m => m > 180 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m} min`;
  const weekStart = () => { const d = new Date(); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return dayKey(d); };

  /* ---------------- store ---------------- */
  const fresh = () => ({ v: 1, name: '', tasks: [], sessions: [], settings: { env: 'aurora', sound: false, calm: false, goal: 60 }, focus: null, seenAch: [], seeded: false });
  let S;
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); } catch { S = fresh(); }
  S.settings = Object.assign(fresh().settings, S.settings || {});
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ } };
  if (!S.seeded) {
    const t = today();
    S.tasks = [
      { title: 'Check emails', minutes: 15, done: true, doneAt: Date.now() },
      { title: 'Work on project deck', minutes: 90, high: true },
      { title: 'Gym / move', minutes: 30 },
      { title: 'Plan tomorrow', minutes: 10 },
    ].map(x => ({ id: uid(), date: t, steps: [], createdAt: Date.now(), sample: true, done: false, ...x }));
    S.seeded = true; save();
  }
  // Island (sparks + upgrades) and daily card live in the same local state.
  S.island = ISL.normalize(S.island);
  S.ritual = window.LumioRitual.normalize(S.ritual);
  if (!S.island.seeded) { ISL.seedFromHistory(S.island, S.sessions, S.tasks, d => dayKey(d)); S.island.seeded = true; save(); }
  const taskById = id => S.tasks.find(t => t.id === id);

  /* ---------------- api ---------------- */
  async function api(path, body, method) {
    try {
      const r = await fetch(path, { method: method || (body === undefined ? 'GET' : 'POST'), credentials: 'same-origin', headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      let data = {}; try { data = await r.json(); } catch { /* empty */ }
      return { ok: r.ok, status: r.status, data };
    } catch { return { ok: false, status: 0, data: { error: "You're offline. Try again when you're connected." } }; }
  }
  const account = { user: null, loaded: false };
  const together = { data: null, timer: null };
  async function loadMe() {
    const r = await api('/api/auth?action=me');
    account.user = r.ok ? r.data.user : null; account.loaded = true;
    if (account.user && account.user.name && !S.name) { S.name = account.user.name; save(); }
    await pollTogether(); renderAll();
  }
  async function pollTogether() {
    clearTimeout(together.timer);
    if (!account.user) { together.data = null; return; }
    const r = await api('/api/together?action=status');
    together.data = r.ok ? r.data : null;
    if (!document.hidden) together.timer = setTimeout(async () => { await pollTogether(); renderTogether(); renderToday(); }, 20000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { pollTogether().then(() => { renderTogether(); renderToday(); }); tickFocus(); } });
  const buddy = () => together.data && together.data.buddy;
  const sharing = () => !!(together.data && together.data.me && together.data.me.shareStatus && buddy());

  /* ---------------- toast ---------------- */
  let toastT;
  function toast(msg, actLabel, fn, ms = 3800) {
    const el = $('#toast'); $('#toastMsg').textContent = msg;
    const b = $('#toastAct'); b.hidden = !actLabel; b.textContent = actLabel || ''; b.onclick = () => { el.hidden = true; fn && fn(); };
    el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms);
  }
  const haptic = (p = 10) => { try { if (navigator.vibrate && !S.settings.calm) navigator.vibrate(p); } catch { /* not supported */ } };

  /* ---------------- tabs ---------------- */
  const scrollMem = {};
  let tab = 'today';
  function go(name, push = true) {
    if (!['today', 'planner', 'together', 'progress'].includes(name)) name = 'today';
    const cur = $(`.screen[data-screen="${tab}"]`); if (cur) scrollMem[tab] = cur.scrollTop;
    tab = name; app.dataset.tab = name;
    $$('.screen').forEach(s => { s.hidden = s.dataset.screen !== name; });
    $$('.tab').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const scr = $(`.screen[data-screen="${name}"]`); scr.scrollTop = scrollMem[name] || 0;
    if (push && location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
    renderAll();
  }
  $$('.tab').forEach(b => b.addEventListener('click', () => { haptic(6); go(b.dataset.tab); }));

  /* ---------------- sheets ---------------- */
  let openSheetEl = null, opener = null;
  function openSheet(id) {
    if (openSheetEl) closeSheet(true);
    opener = document.activeElement;
    const sh = $('#' + id); const scrim = $('#scrim');
    scrim.hidden = false; scrim.classList.remove('out'); sh.hidden = false; sh.classList.remove('out'); sh.style.transform = '';
    openSheetEl = sh;
    setTimeout(() => { if (openSheetEl !== sh) return; const f = sh.querySelector('textarea, input:not([type=file]):not([type=checkbox]):not([type=date]), .sh-body button, .sh-body .row-btn'); if (f && !matchMedia('(pointer:coarse)').matches) f.focus({ preventScroll: true }); else sh.querySelector('[data-close]').focus({ preventScroll: true }); }, 60);
  }
  function closeSheet(instant) {
    const sh = openSheetEl; if (!sh) return;
    openSheetEl = null; const scrim = $('#scrim');
    const done = () => { if (openSheetEl === sh) return; sh.hidden = true; sh.classList.remove('out'); if (!openSheetEl) { scrim.hidden = true; scrim.classList.remove('out'); } };
    if (instant) done(); else { sh.classList.add('out'); scrim.classList.add('out'); setTimeout(done, 200); }
    if (opener?.isConnected && !instant) opener.focus({ preventScroll: true });
  }
  $('#scrim').addEventListener('click', () => closeSheet());
  document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openSheetEl) { e.preventDefault(); closeSheet(); }
    const dialog = openSheetEl || (!$('#focus').hidden && $('#focus'));
    if (e.key === 'Tab' && dialog) {
      const f = $$('button:not([disabled]), a[href], summary, input, textarea, [tabindex]:not([tabindex="-1"])', dialog).filter(x => x.getClientRects().length);
      if (!f.length) return; const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  // swipe down on the grab handle to close (tap close button is the alternative)
  $$('.sheet').forEach(sh => {
    const g = sh.querySelector('.sh-grab'); let y0 = null, dy = 0;
    g.addEventListener('pointerdown', e => { y0 = e.clientY; dy = 0; g.setPointerCapture(e.pointerId); sh.style.transition = 'none'; });
    g.addEventListener('pointermove', e => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sh.style.transform = `translateY(${dy}px)`; });
    const end = () => { if (y0 === null) return; sh.style.transition = ''; y0 = null; if (dy > 90) closeSheet(); else sh.style.transform = ''; };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  });
  function chipGroup(el, onPick) {
    el.addEventListener('click', e => {
      const c = e.target.closest('.chip[data-v], .chip[data-min]'); if (!c) return;
      $$('.chip', el).forEach(x => { x.classList.toggle('on', x === c); if (x.getAttribute('role') === 'radio') x.setAttribute('aria-checked', String(x === c)); });
      onPick && onPick(c);
    });
  }
  const chipVal = el => { const c = $('.chip.on', el); return c ? (c.dataset.v ?? c.dataset.min) : null; };
  const setChip = (el, v) => $$('.chip', el).forEach(x => { const on = (x.dataset.v ?? x.dataset.min) === String(v); x.classList.toggle('on', on); if (x.getAttribute('role') === 'radio') x.setAttribute('aria-checked', String(on)); });

  /* ---------------- derived data ---------------- */
  const tasksOn = k => S.tasks.filter(t => t.date === k);
  const todays = () => { const t = today(); return S.tasks.filter(x => x.date === t || (x.date && x.date < t && !x.done)); };
  const minsOn = k => Math.round(S.sessions.filter(s => dayKey(new Date(s.start)) === k).reduce((a, s) => a + s.ms, 0) / MIN);
  const totalMin = () => Math.round(S.sessions.reduce((a, s) => a + s.ms, 0) / MIN);
  const weekMin = () => { const w = weekStart(); return Math.round(S.sessions.filter(s => dayKey(new Date(s.start)) >= w).reduce((a, s) => a + s.ms, 0) / MIN); };
  const LV = [0, 30, 90, 180, 300, 480, 720, 1000];
  const level = (m = totalMin()) => LV.filter(x => m >= x).length;
  const nextLv = (m = totalMin()) => LV.find(x => x > m);
  function streak() { let n = 0, k = today(); if (!minsOn(k)) k = addDays(k, -1); while (minsOn(k) > 0 || S.sessions.some(s => dayKey(new Date(s.start)) === k)) { n++; k = addDays(k, -1); } return n; }
  const sessionDays = n => { let c = 0; for (let i = 0; i < n; i++) if (S.sessions.some(s => dayKey(new Date(s.start)) === addDays(today(), -i))) c++; return c; };

  const windowOptions = window.LumioWindow.durations;
  const incomingWindow = Number(new URLSearchParams(location.search).get('window'));
  let focusWindow = [incomingWindow, S.settings.focusWindow].find(value => windowOptions.includes(value)) || 5;
  if (windowOptions.includes(incomingWindow)) {
    S.settings.focusWindow = focusWindow;
    save();
  }
  let chosenTask = null;
  function windowChoices() {
    const ranked = window.LumioWindow.rank(S.tasks, focusWindow, today());
    return { ranked, pick: ranked.find(choice => choice.task.id === chosenTask) || ranked[0] };
  }
  const fmtDue = ms => { const d = new Date(ms); const k = dayKey(d); const time = d.getHours() || d.getMinutes() ? ` ${d.toLocaleTimeString([], { hour: 'numeric', minute: d.getMinutes() ? '2-digit' : undefined })}` : ''; return (k === today() ? 'today' : k === addDays(today(), 1) ? 'tomorrow' : `${WD[d.getDay()]}`) + time; };

  /* ---------------- render: Today ---------------- */
  function renderToday() {
    const { ranked, pick } = windowChoices();
    const minutes = focusWindow;
    $('#todayDate').textContent = new Date().toLocaleDateString(undefined, { weekday:'long', month:'long', day:'numeric' });
    $('#todayDial').textContent = String(minutes).padStart(2, '0') + '′';
    const print = $('#todayPrint');
    if (print.getAttribute('minutes') !== String(minutes)) print.setAttribute('minutes', minutes);
    for (const key of $('#windowKeys').children) {
      key.setAttribute('aria-pressed', String(Number(key.dataset.window) === minutes));
      key.disabled = !!S.focus;
    }
    const task = pick?.task;
    $('#pickLabel').textContent = S.focus ? 'Session in progress' : task?.sample ? 'Sample plan · suggested start' : chosenTask && chosenTask === task?.id ? 'Your selection' : task ? 'Suggested start' : 'Open session';
    $('#suggestText').textContent = S.focus?.title || task?.title || 'A little room to focus.';
    let reason = 'Pick one thing as you begin, or add a task to your queue.';
    if (task) {
      const fit = pick.fits ? 'Fits your window.' : 'Use this window for the first part.';
      reason = task.pickup ? 'Your pickup note · ' + task.pickup : [fmtMin(task.minutes || 30) + ' estimated.', fit,
        task.dueAt ? 'Due ' + fmtDue(task.dueAt) + '.' : task.high ? 'Marked high priority.' : ''].filter(Boolean).join(' ');
    }
    $('#suggestWhy').textContent = S.focus ? 'Continue from where you paused.' : reason;
    $('#primaryLabel').textContent = S.focus ? 'Return to session' : 'Start ' + (pick?.duration || minutes) + ' min focus';
    const queue = $('#studioQueue');
    const visible = ranked.slice(0, 4);
    if (pick && !visible.includes(pick)) visible[visible.length - 1] = pick;
    const rows = visible.map(({task: item}) => {
      const selected = item.id === task?.id;
      return '<li><button type="button" aria-pressed="' + selected + '" data-pick="' + esc(item.id) + '"' + (S.focus ? ' disabled' : '') + '><i aria-hidden="true"></i><strong>' + esc(item.title) + '</strong><small>' + fmtMin(item.minutes || 30) + '</small></button></li>';
    }).join('');
    // Keep a keyboard user's position across the periodic buddy refresh.
    if (rows !== queue.dataset.markup) {
      const focused = document.activeElement?.dataset.pick;
      queue.innerHTML = rows;
      queue.dataset.markup = rows;
      if (focused) Array.from(queue.querySelectorAll('button')).find(b => b.dataset.pick === focused)?.focus({preventScroll:true});
    }
    $('#queueEmpty').hidden = !!ranked.length;
    const inbox = (together.data && together.data.inbox) || [];
    $('#bellDot').hidden = !inbox.length;
    $('#bellBtn').setAttribute('aria-label', inbox.length ? `Notifications, ${inbox.length} new` : 'Notifications');
  }
  $('#primaryBtn').addEventListener('click', () => {
    haptic(12);
    if (S.focus) return showFocus();
    const { pick } = windowChoices();
    startFocus(pick?.task || null, pick?.duration || focusWindow);
  });
  $('#windowKeys').addEventListener('click', event => {
    const key = event.target.closest('[data-window]');
    if (!key || S.focus) return;
    focusWindow = Number(key.dataset.window);
    chosenTask = null;
    S.settings.focusWindow = focusWindow;
    save(); renderToday();
  });
  $('#studioQueue').addEventListener('click', event => {
    const item = event.target.closest('[data-pick]');
    if (!item || S.focus) return;
    chosenTask = item.dataset.pick;
    renderToday();
    if (matchMedia('(max-width:760px)').matches) $('#windowResult').scrollIntoView({block:'center'});
  });
  $('#mindBtn').addEventListener('click', () => openMind());
  $('#seeAllBtn').addEventListener('click', () => openSheet('sh-all'));
  document.addEventListener('click', e => {
    const q = e.target.closest('[data-qa]'); if (!q) return;
    const a = q.dataset.qa; if (openSheetEl) closeSheet(true);
    if (a === 'add') openTask();
    else if (a === 'planner') go('planner');
    else if (a === 'focus') openFocusPick();
    else if (a === 'together') go('together');
    else if (a === 'plan') openMind();
    else if (a === 'invite') openInvite();
    else if (a === 'progress') go('progress');
    else if (a === 'account') openAccount();
  });
  $('#bellBtn').addEventListener('click', () => {
    const inbox = (together.data && together.data.inbox) || [];
    const words = { nudge: 'sent you some encouragement', together: 'wants to focus together', ack: 'saw you show up' };
    $('#ntBody').innerHTML = inbox.length ? `<div class="stack">${inbox.map(s => `<div class="acc-card"><b>${esc(s.from)} ${words[s.kind] || 'sent you something'}</b><p>${new Date(s.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p></div>`).join('')}</div><button type="button" class="btn-lime" id="ntFocus">Start 5 min focus</button>`
      : `<div class="empty"><img src="art/empty.svg" alt="" width="132" height="96"/><p class="e-title">You're all caught up</p><p class="e-sub">${account.user ? 'Encouragement from your buddy shows up here.' : 'Log in and invite a buddy to get encouragement here.'}</p></div>`;
    openSheet('sh-notes');
    const f = $('#ntFocus'); if (f) f.onclick = () => { closeSheet(true); openFocusPick(); };
    if (inbox.length) { api('/api/together?action=seen', { ids: inbox.map(s => s.id) }); together.data.inbox = []; renderToday(); }
  });

  /* ---------------- render: Planner ---------------- */
  let selDate = today(), sel = null, pmode = 'plan', curOpen = false;
  function renderDates() {
    const box = $('#dates'), t = today(); let h = '';
    for (let i = 0; i < 14; i++) {
      const k = addDays(t, i), d = fromKey(k), has = tasksOn(k).some(x => !x.done);
      h += `<button type="button" class="date${k === selDate ? ' on' : ''}" role="option" aria-selected="${k === selDate}" data-k="${k}">${i === 0 ? `<b>Today</b><span>${MO[d.getMonth()]} ${d.getDate()}</span>` : `<span>${WD[d.getDay()]}</span><b>${d.getDate()}</b>`}${has && k !== selDate ? '<i class="dt-dot"></i>' : ''}</button>`;
    }
    box.innerHTML = h;
  }
  $('#dates').addEventListener('click', e => { const b = e.target.closest('.date'); if (!b) return; selDate = b.dataset.k; sel = null; haptic(5); renderPlanner(); });
  function plannerList() { return selDate === today() ? todays() : tasksOn(selDate); }
  function renderPlanner() {
    renderDates();
    $$('.seg button').forEach(b => { const on = b.dataset.pmode === pmode; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    $$('.pmode').forEach(p => { p.hidden = p.dataset.pm !== pmode; });
    const list = plannerList(), done = list.filter(t => t.done).length;
    $('#planTitle').textContent = selDate === today() ? 'Your plan today' : `Your plan for ${fmtDay(selDate)}`;
    $('#planCount').textContent = `${done} of ${list.length} done`;
    const pct = list.length ? Math.round(done / list.length * 100) : 0;
    $('#planBarFill').style.width = pct + '%'; $('#planBar').setAttribute('aria-valuenow', pct);
    $('#sampleNote').hidden = !S.tasks.some(t => t.sample);
    if (!sel || !list.some(t => t.id === sel)) { const u = list.find(t => !t.done); sel = u ? u.id : null; }
    const ul = $('#taskList'), prevIds = new Set($$('.task', ul).map(li => li.dataset.id));
    ul.innerHTML = list.map(t => `<li class="task${t.done ? ' done' : ''}${t.id === sel ? ' sel' : ''}${ul.dataset.ready && !prevIds.has(t.id) ? ' new' : ''}" data-id="${t.id}">
      <button type="button" class="chk" aria-label="${t.done ? 'Mark not done' : 'Mark done'}: ${esc(t.title)}" aria-pressed="${t.done}"><i><svg class="ic"><use href="#i-check"/></svg></i></button>
      <button type="button" class="t-main" aria-label="${esc(t.title)}, ${t.minutes || 30} minutes${t.high ? ', high priority' : ''}"><span class="t-title">${esc(t.title)}${t.dueAt ? `<span class="t-due">Due ${esc(fmtDue(t.dueAt))}</span>` : t.date && t.date < today() ? `<span class="t-due">From ${esc(fmtDay(t.date))}</span>` : ''}</span><span class="t-min">${fmtMin(t.minutes || 30)}</span><span class="t-pri" aria-hidden="true">${t.high && !t.done ? '!' : ''}</span></button></li>`).join('');
    ul.dataset.ready = '1';
    $('#planEmpty').hidden = list.length > 0;
    $('#emptyTitle').textContent = `Nothing planned for ${selDate === today() ? 'today' : fmtDay(selDate)}`;
    // current task panel
    const cur = sel && taskById(sel), panel = $('#currentPanel'), scr = $('.screen[data-screen="planner"]');
    panel.hidden = !cur || pmode !== 'plan' || tab !== 'planner'; scr.classList.toggle('has-current', !panel.hidden);
    if (cur) {
      $('#curTitle').textContent = cur.title;
      $('#curMeta').textContent = [fmtMin(cur.minutes || 30), cur.dueAt ? 'Due ' + fmtDue(cur.dueAt) : 'Focus'].join(' • ');
      $('#curWhy').hidden = !cur.why; $('#curWhy').textContent = cur.why || '';
      $('#curStepList').innerHTML = (cur.steps || []).map(s => `<li class="${s.done ? 'done' : ''}">${esc(s.text)}</li>`).join('') || '<li class="muted">No steps yet. Tap “Break into steps”.</li>';
      $('#curMore').hidden = !curOpen; $('#currentGrab').setAttribute('aria-expanded', String(curOpen));
      panel.classList.toggle('open', curOpen);
      $('#curDone').innerHTML = `<svg class="ic"><use href="#i-check"/></svg>${cur.done ? 'Mark not done' : 'Mark done'}`;
    }
    // focus mode
    const sess = S.sessions.filter(s => dayKey(new Date(s.start)) === selDate);
    $('#fsMin').textContent = minsOn(selDate); $('#fsSessions').textContent = sess.length; $('#fsDone').textContent = S.tasks.filter(t => t.doneAt && dayKey(new Date(t.doneAt)) === selDate).length;
    $('#sessList').innerHTML = sess.map(s => `<li>${esc(s.title || 'Focus')}<span>${new Date(s.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${Math.max(1, Math.round(s.ms / MIN))} min${s.shared ? ' · together' : ''}</span></li>`).join('');
    $('#sessEmpty').hidden = sess.length > 0;
  }
  $$('.seg button').forEach(b => b.addEventListener('click', () => { pmode = b.dataset.pmode; renderPlanner(); }));
  $('#taskList').addEventListener('click', e => {
    const li = e.target.closest('.task'); if (!li) return; const t = taskById(li.dataset.id); if (!t) return;
    if (e.target.closest('.chk')) return toggleDone(t);
    if (sel === t.id) { curOpen = !curOpen; } else { sel = t.id; curOpen = false; }
    haptic(5); renderPlanner();
  });
  function toggleDone(t) {
    t.done = !t.done; t.doneAt = t.done ? Date.now() : null; t.sample = t.sample && !t.done ? t.sample : t.sample; save(); haptic(t.done ? 18 : 6);
    if (t.done) {
      const left = plannerList().filter(x => !x.done).length;
      const got = t.sample ? 0 : ISL.earn(S.island, 't:' + t.id, ISL.TASK_SPARKS, today()); if (got) save();
      toast((left ? `Nice. ${left} left.` : 'All done for the day 🎉') + (got ? ` +${got} sparks` : ''), 'Undo', () => { t.done = false; t.doneAt = null; save(); renderAll(); });
      if (sel === t.id) { const u = plannerList().find(x => !x.done); sel = u ? u.id : sel; }
    }
    renderAll();
  }
  $('#currentGrab').addEventListener('click', () => { curOpen = !curOpen; renderPlanner(); });
  $('#curStart').addEventListener('click', () => { const t = taskById(sel); if (t) startFocus(t, 5); });
  $('#curDone').addEventListener('click', () => { const t = taskById(sel); if (t) toggleDone(t); });
  $('#curEdit').addEventListener('click', () => { const t = taskById(sel); if (t) openTask(t); });
  $('#curResched').addEventListener('click', () => { const t = taskById(sel); if (t) openResched(t); });
  $('#curSteps').addEventListener('click', async () => {
    const t = taskById(sel); if (!t) return;
    const btn = $('#curSteps'); btn.disabled = true; const old = btn.innerHTML; btn.textContent = 'Thinking…';
    const r = await api('/api/step', { action: 'breakdown', task: t.title, minutes: t.minutes || 30 });
    btn.disabled = false; btn.innerHTML = old;
    if (r.ok && Array.isArray(r.data.steps) && r.data.steps.length) {
      t.steps = r.data.steps.map(text => ({ id: uid(), text, done: false })); if (r.data.tip && !t.why) t.why = r.data.tip;
      t.sample = false; save(); curOpen = true; renderPlanner(); toast(`${t.steps.length} small steps ready. Start with the first.`);
      if (account.user && typeof r.data.aiLeft === 'number') account.user.aiLeft = r.data.aiLeft;
    } else if (r.status === 401) {
      t.steps = quickSteps(t.title); save(); curOpen = true; renderPlanner();
      toast('Quick steps added. Log in for AI steps.', 'Use demo', demoLogin, 6000);
    } else toast(r.data.error || "Couldn't break that down. Try again.");
  });
  const quickSteps = title => [`Open what you need for “${title}”.`, 'Do the very first small part, just 2 minutes.', 'Write down the next small piece.'].map(text => ({ id: uid(), text, done: false }));
  $('#addRow').addEventListener('click', () => openTask(null, selDate));
  $('#clearSample').addEventListener('click', () => { const keep = S.tasks.filter(t => !t.sample); const removed = S.tasks.length - keep.length; const old = S.tasks; S.tasks = keep; sel = null; save(); renderAll(); toast(`Cleared ${removed} sample tasks.`, 'Undo', () => { S.tasks = old; save(); renderAll(); }); });

  /* ---------------- task sheet ---------------- */
  let editing = null;
  chipGroup($('#tMinChips')); chipGroup($('#tDayChips'), () => { $('#tDate').value = ''; });
  $('#tDate').addEventListener('change', () => { if ($('#tDate').value) $$('#tDayChips .chip').forEach(c => { c.classList.toggle('on', c.classList.contains('date-chip')); c.setAttribute('aria-checked', String(c.classList.contains('date-chip'))); }); $('.date-chip span').textContent = $('#tDate').value ? fmtDay($('#tDate').value) : 'Pick date'; });
  $('#tTitle').addEventListener('input', () => {
    const p = parse($('#tTitle').value); const n = $('#tParsed');
    n.hidden = !p || !p.dueAt; if (p && p.dueAt) n.textContent = `Due ${fmtDue(p.dueAt)}. We'll put it on that day.`;
  });
  function parse(v) { try { return window.ComebackWhen ? window.ComebackWhen.parseWhen(v) : null; } catch { return null; } }
  function openTask(t = null, dateKey = today()) {
    editing = t; $('#taskSheetTitle').textContent = t ? 'Edit task' : 'Add task';
    $('#tSave span').textContent = t ? 'Save changes' : 'Add task'; $('#tDelete').hidden = !t; $('#tErr').hidden = true; $('#tParsed').hidden = true;
    $('#tTitle').value = t ? t.title : ''; setChip($('#tMinChips'), t ? t.minutes || 30 : 30); $('#tHigh').checked = !!(t && t.high);
    const k = t ? t.date : dateKey; $('#tDate').value = ''; $('.date-chip span').textContent = 'Pick date';
    if (k === today()) setChip($('#tDayChips'), '0'); else if (k === addDays(today(), 1)) setChip($('#tDayChips'), '1'); else if (!k) setChip($('#tDayChips'), 'none');
    else { setChip($('#tDayChips'), 'x'); $('#tDate').value = k; $('.date-chip').classList.add('on'); $('.date-chip span').textContent = fmtDay(k); }
    openSheet('sh-task');
  }
  $('#taskForm').addEventListener('submit', e => {
    e.preventDefault();
    const raw = $('#tTitle').value.trim();
    if (raw.length < 2) { $('#tErr').textContent = 'Give the task a short name.'; $('#tErr').hidden = false; $('#tTitle').focus(); return; }
    const p = parse(raw); const title = (p && p.title && p.title.length >= 2 ? p.title : raw).slice(0, 80);
    const dv = chipVal($('#tDayChips'));
    let date = $('#tDate').value || (dv === 'none' ? null : addDays(today(), Number(dv || 0)));
    let dueAt = editing ? editing.dueAt || null : null;
    if (p && p.dueAt) { dueAt = p.dueAt; if (!$('#tDate').value && dv !== 'none') date = dayKey(new Date(p.dueAt)) < today() ? today() : dayKey(new Date(p.dueAt)); }
    const minutes = Number(chipVal($('#tMinChips')) || 30), high = $('#tHigh').checked;
    if (editing) Object.assign(editing, { title, minutes, high, date, dueAt, sample: false });
    else { const t = { id: uid(), title, minutes, high, date, dueAt, steps: [], done: false, createdAt: Date.now() }; S.tasks.push(t); sel = t.id; }
    save(); closeSheet(); if (date) selDate = date; haptic(12);
    toast(editing ? 'Saved.' : `Added to ${fmtDay(date).toLowerCase() === 'today' ? 'today' : fmtDay(date)}.`);
    if (!editing && tab === 'today' && date === today()) chosenTask = sel;
    if (!editing && tab !== 'planner' && date !== today()) go('planner'); else renderAll();
  });
  $('#tDelete').addEventListener('click', () => {
    const t = editing; if (!t) return; const i = S.tasks.indexOf(t); S.tasks.splice(i, 1); save(); closeSheet(); renderAll();
    toast('Task deleted.', 'Undo', () => { S.tasks.splice(i, 0, t); save(); renderAll(); });
  });
  function openResched(t) {
    const opts = [['Today', today()], ['Tomorrow', addDays(today(), 1)], ['This weekend', (() => { let k = today(); while (![0, 6].includes(fromKey(k).getDay()) || k === today()) k = addDays(k, 1); return k; })()], ['Next week', addDays(weekStart(), 7)], ['Someday', null]];
    $('#reschedOpts').innerHTML = opts.map(([l, k]) => `<button type="button" class="row-btn${t.date === k ? ' on' : ''}" data-k="${k ?? ''}"><svg class="ic"><use href="#i-cal"/></svg><span>${l}<small>${k ? fmtDay(k) : 'No date'}</small></span></button>`).join('');
    $('#reschedDate').value = '';
    const apply = k => { const old = t.date; t.date = k; t.sample = false; save(); closeSheet(); if (k) selDate = k; renderAll(); toast(`Moved to ${k ? fmtDay(k) : 'Someday'}.`, 'Undo', () => { t.date = old; save(); renderAll(); }); };
    $('#reschedOpts').onclick = e => { const b = e.target.closest('[data-k]'); if (b) apply(b.dataset.k || null); };
    $('#reschedDate').onchange = () => { if ($('#reschedDate').value) apply($('#reschedDate').value); };
    openSheet('sh-resched');
  }

  /* ---------------- mind sheet (AI) ---------------- */
  let attach = null, mindAbort = 0, planResult = null, firstResult = null;
  chipGroup($('#timeChips'));
  const mindView = v => {
    ['mindInputArea', 'mindLoading', 'mindResult', 'mindFirst', 'mindLogin'].forEach(id => { $('#' + id).hidden = id !== v; });
    const stage = { mindInputArea: 0, mindLoading: 0, mindResult: 1 }[v];
    $('#mindFlow').hidden = stage === undefined;
    $$('#mindFlow li').forEach((li, i) => { li.classList.toggle('on', i === stage); li.classList.toggle('done', i < stage); });
    $('#mindTitle').textContent = v === 'mindFirst' ? 'Your first step' : v === 'mindResult' ? 'Review your list' : v === 'mindLogin' ? 'One quick thing' : "What's on your mind?";
  };
  function openMind() { mindView('mindInputArea'); $('#mindErr').hidden = true; openSheet('sh-mind'); }
  const stuckRe = /\b(can'?t|cannot|don'?t want to|struggl\w*|procrastinat\w*|stuck|motivat\w*|bring myself|get myself|help me (start|begin|get started)|how do i start|where do i start)\b/i;
  const isList = s => (s.match(/,|;|\n|\band\b|\balso\b|\bthen\b/gi) || []).length >= 2;
  $('#fileIn').addEventListener('change', () => {
    const f = $('#fileIn').files[0]; attach = null; $('#fileName').hidden = true;
    if (!f) return;
    if (!['image/png', 'image/jpeg', 'application/pdf'].includes(f.type) || f.size > 650000) { $('#mindErr').textContent = 'Choose a PNG, JPEG or PDF under 650 KB.'; $('#mindErr').hidden = false; $('#fileIn').value = ''; return; }
    const rd = new FileReader();
    rd.onload = () => { attach = { type: f.type, data: String(rd.result).split(',')[1] }; $('#fileName').textContent = f.name; $('#fileName').hidden = false; $('#mindErr').hidden = true; };
    rd.readAsDataURL(f);
  });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    $('#voiceEntry').hidden = false;
    $('#voiceEntry').onclick = () => { openMind(); $('#micBtn').click(); };
    $('#micBtn').hidden = false; let rec = null;
    $('#micBtn').addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = false;
      const base = $('#mindText').value;
      rec.onresult = e => { const txt = [...e.results].map(r => r[0].transcript).join(' '); $('#mindText').value = (base ? base + ' ' : '') + txt; };
      rec.onend = () => { rec = null; $('#micBtn').classList.remove('mic-on'); $('#micBtn span').textContent = 'Speak'; };
      rec.onerror = () => { toast("Couldn't hear that. You can type instead."); };
      $('#micBtn').classList.add('mic-on'); $('#micBtn span').textContent = 'Listening… tap to stop'; rec.start();
    });
  }
  $('#mindCancel').addEventListener('click', () => { mindAbort++; mindView('mindInputArea'); });
  $('#mindGo').addEventListener('click', async () => {
    const text = $('#mindText').value.trim();
    if (text.length < 3 && !attach) { $('#mindErr').textContent = 'Write a few words about what\'s on your mind, or add a file.'; $('#mindErr').hidden = false; return; }
    const ticket = ++mindAbort; mindView('mindLoading');
    const firstStepMode = !attach && stuckRe.test(text) && !isList(text);
    const r = firstStepMode
      ? await api('/api/step', { action: 'breakdown', task: text.slice(0, 300), minutes: 30 })
      : await api('/api/plan', { text: attach ? text.slice(0, 2000) : text, attachment: attach || undefined, minutesAvailable: Number(chipVal($('#timeChips')) || 180), localTime: new Date().toLocaleString() });
    if (ticket !== mindAbort) return;
    if (r.status === 401) return mindView('mindLogin');
    if (!r.ok) { mindView('mindInputArea'); $('#mindErr').textContent = r.data.error || 'The AI had trouble with that one. Try again.'; $('#mindErr').hidden = false; return; }
    if (account.user && typeof r.data.aiLeft === 'number') account.user.aiLeft = r.data.aiLeft;
    if (firstStepMode) {
      firstResult = r.data; $('#firstStepText').textContent = r.data.steps[0];
      $('#firstStepFor').textContent = `For “${r.data.title}”. About ${r.data.firstMinutes || 3} minutes. Lumio saved ${r.data.steps.length} steps for after.`;
      return mindView('mindFirst');
    }
    planResult = r.data; planResult.blocks.forEach(b => { b.on = true; });
    renderPlanResult(); mindView('mindResult');
  });
  function renderPlanResult() {
    const p = planResult; $('#resSummary').textContent = p.summary || 'Here is a plan for today.'; $('#resTip').textContent = p.tip || '';
    $('#resList').innerHTML = p.blocks.map((b, i) => `<li class="res-item${b.on ? '' : ' off'}"><button type="button" class="chk" data-i="${i}" aria-pressed="${b.on}" aria-label="Belongs on today: ${esc(b.title)}"><i style="${b.on ? 'background:var(--success);border-color:var(--success)' : ''}"><svg class="ic" style="${b.on ? 'opacity:1;transform:none' : ''}"><use href="#i-check"/></svg></i></button>
      <div class="res-txt"><input class="res-title" data-i="${i}" value="${esc(b.title)}" maxlength="80" aria-label="Task title" />
      <span class="res-chips">${b.minutes ? `<span>~${fmtMin(b.minutes)}</span>` : ''}${b.priority === 'high' ? '<span class="r-hi">High priority</span>' : ''}${b.deadline ? `<span>Due ${esc(b.deadline)}</span>` : ''}${b.firstStep ? `<span class="r-step">First: ${esc(b.firstStep)}</span>` : ''}</span></div></li>`).join('');
    const n = p.blocks.filter(b => b.on).length; $('#resAddLabel').textContent = n ? `Add ${n} ${n === 1 ? 'task' : 'tasks'} to today` : 'Choose at least one'; $('#resAdd').disabled = !n;
  }
  $('#resList').addEventListener('click', e => { const c = e.target.closest('.chk'); if (!c) return; const b = planResult.blocks[c.dataset.i]; b.on = !b.on; renderPlanResult(); });
  $('#resList').addEventListener('input', e => { const x = e.target.closest('.res-title'); if (!x) return; planResult.blocks[x.dataset.i].title = x.value; });
  $('#resBack').addEventListener('click', () => mindView('mindInputArea'));
  $('#resAdd').addEventListener('click', () => {
    const t = today(); const added = [];
    planResult.blocks.filter(b => b.on).forEach(b => {
      const p = b.deadline ? parse(b.title + ' by ' + b.deadline) : null;
      const task = { id: uid(), title: (b.title.trim() || 'Untitled task').slice(0, 80), minutes: b.minutes || 30, high: b.priority === 'high', date: t, dueAt: p && p.dueAt ? p.dueAt : null, why: b.why || '', steps: b.firstStep ? [{ id: uid(), text: b.firstStep, done: false }] : [], done: false, createdAt: Date.now(), source: 'ai' };
      S.tasks.push(task); added.push(task);
    });
    save(); resetMind(); closeSheet(); selDate = t; sel = added[0] && added[0].id; go('planner');
    toast(`Added ${added.length} ${added.length === 1 ? 'task' : 'tasks'}. Estimates are rough; edit anything.`);
  });
  $('#firstGo').addEventListener('click', () => {
    const r = firstResult; const task = { id: uid(), title: (r.title || 'My task').slice(0, 80), minutes: r.estMinutes || 30, date: today(), steps: r.steps.map(text => ({ id: uid(), text, done: false })), why: r.tip || '', done: false, createdAt: Date.now(), source: 'ai' };
    S.tasks.push(task); save(); resetMind(); closeSheet(true); startFocus(task, 5);
  });
  $('#firstSmaller').addEventListener('click', async () => {
    const r = await api('/api/step', { action: 'smaller', task: firstResult.title, step: firstResult.steps[0] });
    if (r.ok && r.data.steps && r.data.steps.length) { firstResult.steps = [...r.data.steps, ...firstResult.steps.slice(1)]; $('#firstStepText').textContent = firstResult.steps[0]; toast('Smaller. You can do this one.'); }
    else toast(r.data.error || "Couldn't shrink it. Try again.");
  });
  $('#firstAnother').addEventListener('click', async () => {
    const btn = $('#firstAnother'); btn.disabled = true;
    const r = await api('/api/step', { action: 'another', task: firstResult.title, avoid: firstResult.steps.slice(0, 6) });
    btn.disabled = false;
    if (r.ok && r.data.step) { firstResult.steps = [r.data.step, ...firstResult.steps.slice(1)]; $('#firstStepText').textContent = r.data.step; toast('Here is a different way in.'); }
    else toast(r.data.error || "Couldn't find another one. Try again.");
  });
  function plainAdd() {
    const parts = $('#mindText').value.split(/\n|;|,|\band\b|\balso\b/i).map(s => s.trim().replace(/^(i (need|have) to|i should|need to|have to)\s+/i, '')).filter(s => s.length > 2).slice(0, 12);
    if (!parts.length) { mindView('mindInputArea'); $('#mindErr').textContent = 'Write at least one task first.'; $('#mindErr').hidden = false; return; }
    parts.forEach(title => { const p = parse(title); S.tasks.push({ id: uid(), title: ((p && p.title) || title).slice(0, 80), minutes: 30, date: today(), dueAt: p && p.dueAt || null, steps: [], done: false, createdAt: Date.now(), source: 'quick' }); });
    save(); resetMind(); closeSheet(); selDate = today(); go('planner'); toast(`Added ${parts.length} ${parts.length === 1 ? 'task' : 'tasks'}.`);
  }
  function resetMind() { $('#mindText').value = ''; attach = null; $('#fileIn').value = ''; $('#fileName').hidden = true; }
  $('#mindPlain').addEventListener('click', plainAdd); $('#mindPlain2').addEventListener('click', plainAdd);
  $('#mindDemo').addEventListener('click', async () => { const ok = await demoLogin(); if (ok) $('#mindGo').click(); else mindView('mindInputArea'); });

  /* ---------------- focus ---------------- */
  let fTimer = null, audio = null;
  const ENVS = [['aurora', 'Aurora'], ['library', 'Midnight Library'], ['cafe', 'Rainy Café'], ['ocean', 'Ocean'], ['minimal', 'Minimal']];
  function openFocusPick() {
    const list = todays().filter(t => !t.done); const box = $('#fpTasks');
    box.innerHTML = list.map((t, i) => `<button type="button" class="row-btn${i === 0 ? ' on' : ''}" role="radio" aria-checked="${i === 0}" data-id="${t.id}"><svg class="ic"><use href="#i-timer"/></svg><span>${esc(t.title)}<small>${fmtMin(t.minutes || 30)}</small></span></button>`).join('')
      + `<button type="button" class="row-btn${list.length ? '' : ' on'}" role="radio" aria-checked="${!list.length}" data-id=""><svg class="ic"><use href="#i-spark"/></svg><span>Just focus<small>No task needed</small></span></button>`;
    box.onclick = e => { const b = e.target.closest('.row-btn'); if (!b) return; $$('.row-btn', box).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); };
    setChip($('#fpLen'), '5'); openSheet('sh-focuspick');
  }
  chipGroup($('#fpLen'));
  $('#fpGo').addEventListener('click', () => { const id = ($('#fpTasks .row-btn.on') || {}).dataset?.id; const t = id ? taskById(id) : null; closeSheet(true); startFocus(t, Number(chipVal($('#fpLen')) || 5)); });

  function currentStep(t) { if (!t) return null; return (t.steps || []).find(s => !s.done) || null; }
  function startFocus(t, minutes = 5) {
    if (S.focus) { showFocus(); return; }
    S.focus = { id: uid(), taskId: t ? t.id : null, title: t ? t.title : 'Focus time', startedAt: Date.now(), durationMs: minutes * MIN, pausedAt: null, pausedMs: 0, shared: false };
    if (t && !t.startedAt) t.startedAt = Date.now();
    if (t) t.sample = false;
    save(); haptic(20);
    if (sharing()) api('/api/together?action=focus', { state: 'start', minutes }).then(r => { if (r.ok && r.data.shared && S.focus) { S.focus.shared = true; save(); renderFocusMeta(); } });
    showFocus(true);
  }
  const remaining = f => f.durationMs - ((f.pausedAt || Date.now()) - f.startedAt - f.pausedMs);
  function showFocus(fresh) {
    const f = S.focus; if (!f) return;
    if (openSheetEl) closeSheet(true);
    const el = $('#focus'); el.hidden = false; el.classList.remove('out'); app.classList.add('focus-on');
    el.dataset.env = S.settings.env; el.classList.toggle('calm', !!S.settings.calm);
    $('#fRun').hidden = false; $('#fCtrls').hidden = false; $('#fDoneView').hidden = true; $('#fDoneCtrls').hidden = true;
    const task = taskById(f.taskId);
    $('#pickupBox').hidden = !task;
    $('#pickupBox').open = false;
    $('#pickupText').value = task?.pickup || '';
    $('#pickupBox summary').textContent = task?.pickup ? 'Your pickup note' : 'Leave a pickup note';
    renderFocusMeta(); tickFocus(); clearInterval(fTimer); fTimer = setInterval(tickFocus, 250);
    if (S.settings.sound) startSound();
    setTimeout(() => $('#fPause').focus({ preventScroll: true }), fresh ? 400 : 50);
  }
  $('#pickupText').addEventListener('input', event => {
    const task = S.focus && taskById(S.focus.taskId);
    if (task) { task.pickup = event.target.value.slice(0, 280); save(); }
  });
  function renderFocusMeta() {
    const f = S.focus; if (!f) return; const t = f.taskId && taskById(f.taskId);
    $('#fTask').textContent = f.title;
    const st = currentStep(t);
    $('#fStep').textContent = st ? st.text : t?.pickup ? t.pickup : t ? (t.steps && t.steps.length ? `Keep going on “${t.title}”, or finish when you're ready.` : 'Open what you need. That\'s it.') : 'Pick one small thing and begin.';
    $('#fStepDone').hidden = !st;
    $('#fEnvName').textContent = (ENVS.find(e => e[0] === S.settings.env) || ENVS[0])[1];
    const b = buddy(); $('#fWith').hidden = !f.shared; if (f.shared && b) $('#fWith').textContent = `${b.name} can see you're focusing`;
    const paused = !!f.pausedAt; $('#focus').classList.toggle('paused', paused);
    $('#fPause').innerHTML = paused ? '<svg class="ic"><use href="#i-play"/></svg><span>Resume</span>' : '<svg class="ic"><use href="#i-pause"/></svg><span>Pause</span>';
    $('#fState').textContent = paused ? 'paused' : 'remaining';
  }
  function tickFocus() {
    const f = S.focus; if (!f || $('#focus').hidden) return;
    const left = Math.max(0, remaining(f)); const s = Math.ceil(left / 1000);
    $('#fClock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $('#fArc').style.strokeDashoffset = String(603.19 * (1 - left / f.durationMs));
    if (left <= 0) finishFocus('time');
  }
  $('#fPause').addEventListener('click', () => {
    const f = S.focus; if (!f) return;
    if ($('#fDoneView').hidden === false) return;
    if (f.pausedAt) { f.pausedMs += Date.now() - f.pausedAt; f.pausedAt = null; if (S.settings.sound) startSound(); } else { f.pausedAt = Date.now(); stopSound(); }
    save(); haptic(8); renderFocusMeta(); tickFocus();
  });
  $('#fPlus').addEventListener('click', () => { const f = S.focus; if (!f) return; f.durationMs += 5 * MIN; save(); tickFocus(); toast('Added 5 minutes.'); if (f.shared) api('/api/together?action=focus', { state: 'end', extend: true, minutes: Math.ceil(remaining(f) / MIN) }); });
  $('#fEnd').addEventListener('click', () => finishFocus('end'));
  $('#fStepDone').addEventListener('click', () => {
    const t = S.focus && taskById(S.focus.taskId); const st = currentStep(t); if (!st) return;
    st.done = true; save(); haptic(16);
    const box = $('#fStepBox'); box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap');
    renderFocusMeta(); const next = currentStep(t);
    toast(next ? 'Step done. Next one is up.' : 'All steps done. Nice work.', next ? null : 'Mark task done', next ? null : () => { t.done = true; t.doneAt = Date.now(); save(); renderAll(); });
  });
  function finishFocus(reason) {
    const f = S.focus; if (!f) return;
    clearInterval(fTimer); stopSound();
    const end = f.pausedAt || Date.now();
    const ms = Math.min(f.durationMs, Math.max(0, end - f.startedAt - f.pausedMs));
    S.focus = null;
    if (ms >= 30000) S.sessions.push({ id: f.id, taskId: f.taskId, title: f.title, start: f.startedAt, end, ms, shared: !!f.shared });
    const got = ms >= 30000 ? ISL.earn(S.island, 's:' + f.id, ISL.sessionSparks(ms), today()) : 0;
    save();
    if (f.shared) api('/api/together?action=focus', { state: 'end' });
    if (ms < 30000) { closeFocus(); toast('No worries. Starting again is always an option.'); renderAll(); return; }
    const mins = Math.max(1, Math.round(ms / MIN));
    $('#fRun').hidden = true; $('#fCtrls').hidden = true; $('#fDoneView').hidden = false; $('#fDoneCtrls').hidden = false;
    $('#fDoneSub').textContent = reason === 'time' ? `You focused for ${mins} min. Keep the momentum or stop here.` : `You showed up for ${mins} min.`;
    $('#fReward').textContent = got ? `+${got} sparks for your island` : 'You collected all of today’s sparks. Your island is glad you came.';
    const aff = ISL.BUILDINGS.find(b => ISL.canUpgrade(S.island, b.id).ok);
    $('#fIsle').hidden = !aff; $('#fIsle').dataset.isle = aff ? aff.id : '';
    if (rewardTown) rewardTown.destroy();
    rewardTown = LumioIsland3D.mount($('#fRewardArt'), { state: S.island, compact: true, night: 'auto' });
    rewardTown.ready.then(() => setTimeout(() => rewardTown && rewardTown.celebrate(), 300));
    const b = buddy(); const canRelay = b && b.acceptsNudges && !b.nudgeAvailableAt;
    $('#fRelay').hidden = !canRelay; if (b) $('#fRelayName').textContent = b.name;
    $('#fMore').dataset.task = f.taskId || ''; haptic([20, 40, 20]);
    setTimeout(() => $('#fMore').focus({ preventScroll: true }), 80);
    renderAll();
  }
  function closeFocus() { const el = $('#focus'); el.classList.add('out'); app.classList.remove('focus-on'); setTimeout(() => {
      if (!el.classList.contains('out')) return;
      el.hidden = true; el.classList.remove('out');
      if (!openSheetEl && tab === 'today') $('#primaryBtn').focus({preventScroll:true});
    }, 280); }
  $('#fMore').addEventListener('click', () => { const t = taskById($('#fMore').dataset.task); S.focus = null; startFocus(t, 5); });
  $('#fFinish').addEventListener('click', () => { closeFocus(); go('today'); });
  $('#fIsle').addEventListener('click', () => { const id = $('#fIsle').dataset.isle; S.focus = null; closeFocus(); go('progress'); setTimeout(() => openIsle(id), 320); });
  $('#fRelay').addEventListener('click', async () => {
    const r = await api('/api/together?action=together', {});
    if (r.ok) { toast(`Sent. ${buddy() ? buddy().name : 'Your buddy'} can start whenever they're ready.`); $('#fRelay').hidden = true; pollTogether(); }
    else toast(r.data.error || "Couldn't send right now.");
  });
  $('#fStuck').addEventListener('click', () => { $('#stuckErr').hidden = true; openSheet('sh-stuck'); });
  $('#stuckBody').addEventListener('click', async e => {
    const b = e.target.closest('[data-stuck]'); if (!b) return; const kind = b.dataset.stuck;
    const f = S.focus; const t = f && taskById(f.taskId);
    if (kind === 'breathe') {
      $('#stuckBody').insertAdjacentHTML('afterbegin', '<div id="breatheBox"><div class="breathe"></div><p class="muted" style="text-align:center">Breathe in as it grows, out as it shrinks. One minute.</p></div>');
      setTimeout(() => { const x = $('#breatheBox'); if (x) x.remove(); if (openSheetEl && openSheetEl.id === 'sh-stuck') closeSheet(); }, 60000);
      return;
    }
    if (kind === 'plan') { closeSheet(true); if (f && !f.pausedAt) { f.pausedAt = Date.now(); save(); } closeFocus(); clearInterval(fTimer); stopSound(); go('planner'); toast('Your focus is paused. Tap Continue focusing on Today when ready.'); return; }
    const title = t ? t.title : f ? f.title : 'my task'; const st = currentStep(t);
    b.disabled = true; const old = b.innerHTML; b.innerHTML = '<svg class="ic"><use href="#i-spark"/></svg>Thinking…';
    const r = kind === 'smaller' ? await api('/api/step', { action: 'smaller', task: title, step: st ? st.text : `Get started on ${title}` })
      : await api('/api/step', { action: 'another', task: title, avoid: t ? (t.steps || []).map(s => s.text).slice(-6) : [] });
    b.disabled = false; b.innerHTML = old;
    if (r.status === 401) { $('#stuckErr').innerHTML = 'AI help needs an account. <button type="button" class="btn-text" id="stuckDemo" style="display:inline;width:auto;min-height:0">Use the demo account</button>'; $('#stuckErr').hidden = false; $('#stuckDemo').onclick = demoLogin; return; }
    if (!r.ok) { $('#stuckErr').textContent = r.data.error || 'The AI had trouble. Try again.'; $('#stuckErr').hidden = false; return; }
    const newSteps = kind === 'smaller' ? r.data.steps : [r.data.step];
    if (t) {
      const items = newSteps.map(text => ({ id: uid(), text, done: false }));
      const i = st ? t.steps.indexOf(st) : t.steps.length;
      if (st && kind === 'smaller') t.steps.splice(i, 1, ...items); else t.steps.splice(i, 0, ...items);
      save();
    } else if (f) { // no task: create one so the step has a home
      const nt = { id: uid(), title: f.title, minutes: 30, date: today(), steps: newSteps.map(text => ({ id: uid(), text, done: false })), done: false, createdAt: Date.now() };
      S.tasks.push(nt); f.taskId = nt.id; save();
    }
    closeSheet(); renderFocusMeta(); const box = $('#fStepBox'); box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap');
    toast(kind === 'smaller' ? 'Made it smaller. Just do this one.' : 'Here is a different way in.');
  });
  // environments and sound
  $('#fEnv').addEventListener('click', () => {
    $('#envList').innerHTML = ENVS.map(([k, n]) => `<button type="button" class="env${S.settings.env === k ? ' on' : ''}" role="radio" aria-checked="${S.settings.env === k}" data-env="${k}">${n}</button>`).join('');
    $('#setSound').checked = !!S.settings.sound; $('#setMotion').checked = !!S.settings.calm; openSheet('sh-env');
  });
  $('#envList').addEventListener('click', e => { const b = e.target.closest('.env'); if (!b) return; S.settings.env = b.dataset.env; save(); $$('.env').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); $('#focus').dataset.env = S.settings.env; renderFocusMeta(); if (audio) { stopSound(); startSound(); } });
  $('#setSound').addEventListener('change', () => { S.settings.sound = $('#setSound').checked; save(); if (S.settings.sound && S.focus && !S.focus.pausedAt) startSound(); else stopSound(); });
  $('#setMotion').addEventListener('change', () => { S.settings.calm = $('#setMotion').checked; save(); $('#focus').classList.toggle('calm', S.settings.calm); });
  function startSound() {
    try {
      if (audio || S.settings.env === 'minimal') return;
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = new AC(); const len = ctx.sampleRate * 2; const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } // brown noise
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = { aurora: 500, library: 320, cafe: 900, ocean: 650 }[S.settings.env] || 500;
      const gain = ctx.createGain(); gain.gain.value = 0; gain.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 1.2);
      src.connect(filt).connect(gain).connect(ctx.destination); src.start(); audio = { ctx, gain };
    } catch { audio = null; }
  }
  function stopSound() { if (!audio) return; const a = audio; audio = null; try { a.gain.gain.linearRampToValueAtTime(0, a.ctx.currentTime + .4); setTimeout(() => a.ctx.close(), 500); } catch { /* already closed */ } }

  /* ---------------- render: Together ---------------- */
  const DEMO_FRIENDS = [{ name: 'Maya', img: 'art/av-maya.svg' }, { name: 'Leo', img: 'art/av-leo.svg' }, { name: 'Jin', img: 'art/av-jin.svg' }];
  function renderTogether() {
    const b = buddy(); const ul = $('#avatars'); const note = $('#friendsNote');
    if (b) {
      ul.innerHTML = `<li><button type="button" class="av-btn" data-friend="buddy"><span class="av">${esc(b.name.slice(0, 1).toUpperCase())}${b.focusing ? '<i class="on-dot pulse"></i>' : ''}</span><span>${esc(b.name)}</span></button></li>` + inviteTile();
      $('#onlinePill').textContent = b.focusing ? '1 focusing' : b.sharing ? (b.showedUpToday ? 'Showed up today' : 'Not focusing') : 'Sharing off';
      note.hidden = !!b.sharing; note.textContent = `${b.name} hasn't turned on sharing, so you won't see when they focus.`;
    } else if (account.user && account.user.email !== DEMO.email) {
      ul.innerHTML = inviteTile(true); $('#onlinePill').textContent = 'No friends yet';
      note.hidden = false; note.textContent = 'Invite one person you trust. They see that you started, never what you\'re working on.';
    } else {
      ul.innerHTML = DEMO_FRIENDS.map(f => `<li><button type="button" class="av-btn" data-friend="demo" data-name="${f.name}"><span class="av"><img src="${f.img}" alt="" width="58" height="58"/><i class="on-dot"></i></span><span>${f.name}</span></button></li>`).join('') + inviteTile();
      $('#onlinePill').textContent = '3 online';
      note.hidden = false; note.textContent = 'Demo friends. Create an account and invite a real friend to see them here.';
    }
    const days = sessionDays(3);
    $('#chCount').textContent = `${days} / 3 days`; $('#chFill').style.width = (days / 3 * 100) + '%';
    $('#chSub').textContent = b ? `Start a focus each day for 3 days, side by side with ${b.name}.` : 'Hit a focus session each day for 3 days. Better with a friend.';
    $('#dLevel').textContent = `${S.island.sparks} sparks`; $('#dWeek').textContent = `+${S.island.byDay[today()] || 0} sparks today`;
    if (!smallTown) smallTown = LumioIsland3D.mount($('#districtArt'), { state: S.island, compact: true, night: 'auto' });
    else smallTown.update(S.island, { animate: true });
    $('#achieveRow').innerHTML = achievements().slice(0, 3).map(achHTML).join('');
  }
  const inviteTile = (only) => `<li${only ? ' style="flex:0 0 72px"' : ''}><button type="button" class="av-btn" data-friend="invite"><span class="av invite"><svg class="ic"><use href="#i-plus"/></svg></span><span>Invite</span></button></li>`;
  $('#avatars').addEventListener('click', e => {
    const b = e.target.closest('[data-friend]'); if (!b) return;
    if (b.dataset.friend === 'invite') return openInvite();
    if (b.dataset.friend === 'demo') {
      $('#frTitle').textContent = b.dataset.name;
      $('#frBody').innerHTML = `<p class="muted">${esc(b.dataset.name)} is a demo friend, so you can see how Together works. Real friends see that you're focusing, never what you're working on.</p><button type="button" class="btn-violet" id="frInvite"><svg class="ic"><use href="#i-user-plus"/></svg>Invite a real friend</button>`;
      openSheet('sh-friend'); $('#frInvite').onclick = () => openInvite(); return;
    }
    openFriend();
  });
  function openFriend() {
    const b = buddy(); if (!b) return;
    const cool = b.nudgeAvailableAt ? `You can send another in ${Math.max(1, Math.ceil((new Date(b.nudgeAvailableAt) - Date.now()) / MIN))} min.` : '';
    $('#frTitle').textContent = b.name;
    $('#frBody').innerHTML = `<div class="acc-card"><b>${b.focusing ? `${esc(b.name)} is focusing right now` : b.showedUpToday ? `${esc(b.name)} showed up today` : `${esc(b.name)} hasn't started today`}</b><p>${b.sharing ? 'You only ever see that they started, never their tasks.' : 'Sharing is off on their side.'}</p></div>
      <div class="stack">${b.focusing && !b.acked ? '<button type="button" class="row-btn" data-fa="ack"><svg class="ic"><use href="#i-eyes"/></svg>Say “I saw you show up”</button>' : ''}
      <button type="button" class="row-btn" data-fa="together" ${!b.acceptsNudges || b.nudgeAvailableAt ? 'disabled' : ''}><svg class="ic"><use href="#i-users"/></svg>Ask to focus together</button>
      <button type="button" class="row-btn" data-fa="nudge" ${!b.acceptsNudges || b.nudgeAvailableAt ? 'disabled' : ''}><svg class="ic"><use href="#i-send"/></svg>Send encouragement</button></div>
      <p class="muted small" style="margin-top:10px">${!b.acceptsNudges ? `${esc(b.name)} has turned off encouragement.` : cool || 'One message every 30 minutes, so it stays kind, never spammy.'}</p>`;
    openSheet('sh-friend');
    $('#frBody').onclick = async e => {
      const x = e.target.closest('[data-fa]'); if (!x || x.disabled) return; x.disabled = true;
      const r = await api(`/api/together?action=${x.dataset.fa}`, {});
      if (r.ok) { toast(x.dataset.fa === 'ack' ? 'They\'ll see that you noticed.' : 'Sent. No pressure on them.'); closeSheet(); await pollTogether(); renderTogether(); }
      else { x.disabled = false; toast(r.data.error || "Couldn't send right now."); }
    };
  }
  $('#addFriendBtn').addEventListener('click', () => openInvite());
  $('#challengeCard').addEventListener('click', () => { const d = sessionDays(3); toast(d >= 3 ? 'Challenge complete. Three days in a row!' : `${3 - d} more ${3 - d === 1 ? 'day' : 'days'} to go. Any focus counts, even 5 minutes.`, 'Start now', () => openFocusPick()); });
  $('#districtCard').addEventListener('click', () => go('progress'));
  async function openInvite() {
    const body = $('#invBody');
    if (!account.user) {
      body.innerHTML = `<p class="muted">To invite a friend, you need your own account, so they know who's inviting them.</p><button type="button" class="btn-violet" data-open-account>Log in or create account</button>`;
    } else if (account.user.email === DEMO.email) {
      body.innerHTML = `<p class="muted">The shared demo account can't invite friends. Create your own free account to invite one person you trust.</p><button type="button" class="btn-violet" data-open-account>Create a free account</button>`;
    } else if (buddy()) {
      body.innerHTML = `<p class="muted">You're connected with <b>${esc(buddy().name)}</b>. Lumio keeps it to one trusted buddy for now.</p><button type="button" class="btn-soft wide" id="invOpenFriend">See ${esc(buddy().name)}</button>`;
      setTimeout(() => { const x = $('#invOpenFriend'); if (x) x.onclick = () => openFriend(); });
    } else {
      const named = together.data && together.data.me && together.data.me.name;
      body.innerHTML = `${named ? '' : '<label class="lbl" for="invName">Your first name</label><input id="invName" maxlength="30" autocomplete="given-name" placeholder="So they know it\'s you" />'}
        <p class="muted" style="margin-top:12px">They'll see when you start a focus (if you turn sharing on). Never your tasks.</p>
        <p class="err" id="invErr" hidden></p>
        <button type="button" class="btn-violet" id="invMake"><svg class="ic"><use href="#i-send"/></svg>Create invite link</button><div id="invOut"></div>`;
      setTimeout(() => {
        $('#invMake').onclick = async () => {
          const n = $('#invName'); if (n) { if (n.value.trim().length < 1) { $('#invErr').textContent = 'Add your first name first.'; $('#invErr').hidden = false; return; } const p = await api('/api/together?action=prefs', { name: n.value.trim() }); if (!p.ok) { $('#invErr').textContent = p.data.error; $('#invErr').hidden = false; return; } S.name = S.name || n.value.trim(); save(); }
          const r = await api('/api/together?action=invite', {});
          if (!r.ok) { $('#invErr').textContent = r.data.error || "Couldn't create a link."; $('#invErr').hidden = false; return; }
          $('#invOut').innerHTML = `<div class="inv-link"><input readonly value="${esc(r.data.url)}" aria-label="Invite link"/><button type="button" id="invCopy">Copy</button></div><p class="muted small" style="margin-top:8px">Works for ${r.data.expiresInDays} days. Send it however you like.</p>`;
          $('#invCopy').onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'Focus with me on Lumio', url: r.data.url }); else { await navigator.clipboard.writeText(r.data.url); toast('Link copied.'); } } catch { /* share canceled */ } };
          $('#invMake').hidden = true; await pollTogether();
        };
      });
    }
    openSheet('sh-invite');
  }

  /* ---------------- island ---------------- */
  const sparkIc = '<svg class="ic"><use href="#i-spark"/></svg>';
  function renderIsland() {
    const I = S.island;
    $('#dbLevel').innerHTML = `${sparkIc}${I.sparks} sparks`;
    if (!bigTown) bigTown = LumioIsland3D.mount($('#districtArtBig'), { state: I, interactive: true, night: 'auto', onSelect: id => openIsle(id) });
    else bigTown.update(I, { animate: true });
    $('#isleList').innerHTML = ISL.BUILDINGS.map(b => {
      const st = ISL.stageOf(I, b.id), c = ISL.canUpgrade(I, b.id);
      const say = `${b.name}, ${st ? `${ISL.stageName(b.id, st)}, stage ${st} of ${ISL.MAX_STAGE}` : 'empty plot'}. ${c.max ? 'Fully built.' : c.ok ? `Upgrade for ${c.cost} sparks.` : `Next upgrade costs ${c.cost} sparks.`}`;
      return `<li><button type="button" class="isle-item${c.ok ? ' can' : ''}" data-isle="${b.id}" aria-label="${esc(say)}"><span class="ii-name">${esc(b.name)}</span><span class="ii-dots" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= st ? 'on' : ''}"></i>`).join('')}</span><span class="ii-cost" aria-hidden="true">${c.max ? 'Built' : `${c.cost}${sparkIc}`}</span></button></li>`;
    }).join('');
  }
  $('#isleList').addEventListener('click', e => { const b = e.target.closest('[data-isle]'); if (b) openIsle(b.dataset.isle); });
  function openIsle(id) {
    const b = ISL.byId(id); if (!b) return;
    const I = S.island, st = ISL.stageOf(I, id), c = ISL.canUpgrade(I, id);
    $('#isleSheetTitle').textContent = b.name;
    $('#isleBody').innerHTML = `<p class="isle-about">${esc(b.about)} <span class="muted">Now: ${esc(ISL.stageName(id, st))}.</span></p>
      <ol class="isle-stages" aria-label="Stages">${b.stages.map((n, i) => `<li class="${i < st ? 'on' : ''}${i === st ? ' next' : ''}"><span class="is-n" aria-hidden="true">${i + 1}</span>${esc(n)}<span class="sr">${i < st ? ', built' : i === st ? ', next' : ''}</span></li>`).join('')}</ol>
      ${c.max ? '<p class="isle-note">Fully built. It will stay just like this.</p>'
        : `<button type="button" class="btn-violet" id="isleUp"${c.ok ? '' : ' aria-disabled="true" aria-describedby="isleNeed"'}>${sparkIc}${st ? 'Upgrade to ' + esc(b.stages[st]) : 'Build a ' + esc(b.stages[0].toLowerCase())} \u00B7 ${c.cost} sparks</button>
          ${c.ok ? '' : `<p class="isle-note" id="isleNeed">You have ${I.sparks} sparks, so ${c.need} more to go. A 10-minute focus brings about 5.</p>`}`}
      <p class="muted small isle-meta">${I.sparks} sparks to spend \u00B7 ${I.byDay[today()] || 0} of ${ISL.DAILY_CAP} collected today. Upgrades are yours to keep.</p>`;
    openSheet('sh-isle'); if (bigTown) bigTown.select(id);
    const up = $('#isleUp');
    if (up) up.onclick = () => {
      if (up.getAttribute('aria-disabled') === 'true') { toast(`${c.need} more sparks to go. Start a focus to earn some.`); return; }
      const ns = ISL.upgrade(S.island, id); if (!ns) return;
      save(); haptic([15, 30, 15]); closeSheet(); renderAll(); if (bigTown) bigTown.select(id);
      toast(`${b.name}: ${ISL.stageName(id, ns)}. Yours to keep.`);
    };
  }

  /* ---------------- achievements ---------------- */
  function achievements() {
    const st = streak(), shared = S.sessions.some(s => s.shared), doneN = S.tasks.filter(t => t.done && !t.sample).length;
    return [
      { id: 'streak', got: st >= 2, cls: 'a-peach', ic: 'i-flame', label: st >= 2 ? `${st}-day streak` : '2-day streak' },
      { id: 'team', got: shared, cls: 'a-lav', ic: 'i-users', label: 'Team focus' },
      { id: 'district', got: ISL.totalStages(S.island) >= 2, cls: 'a-green', ic: 'i-sprout', label: 'First upgrade' },
      { id: 'first', got: S.sessions.length > 0, cls: 'a-blue', ic: 'i-timer', label: 'First start' },
      { id: 'ten', got: doneN >= 10, cls: 'a-peach', ic: 'i-check-sq', label: '10 tasks done' },
      { id: 'hour', got: totalMin() >= 60, cls: 'a-lav', ic: 'i-spark', label: 'First hour' },
    ].sort((a, b) => b.got - a.got);
  }
  const achHTML = a => { const isNew = a.got && !S.seenAch.includes(a.id); if (isNew) { S.seenAch.push(a.id); save(); } return `<li class="${a.cls}${a.got ? '' : ' locked'}${isNew ? ' new' : ''}" aria-label="${esc(a.label)}${a.got ? '' : ', not earned yet'}"><svg class="ic"><use href="#${a.ic}"/></svg><span>${esc(a.label)}${a.got ? '' : '<small>Not yet</small>'}</span></li>`; };

  /* ---------------- render: Progress ---------------- */
  function renderProgress() {
    const wm = weekMin(), goal = S.settings.goal || 60, w = weekStart();
    $('#wkMin').textContent = wm; $('#goalTxt').textContent = `Goal: ${goal} min`;
    $('#ringFg').style.strokeDashoffset = String(314.16 * (1 - Math.min(1, wm / goal)));
    $('#wkStarted').textContent = S.tasks.filter(t => t.startedAt && dayKey(new Date(t.startedAt)) >= w).length;
    $('#wkDone').textContent = S.tasks.filter(t => t.doneAt && !t.sample && dayKey(new Date(t.doneAt)) >= w).length;
    $('#wkShared').textContent = S.sessions.filter(s => s.shared && dayKey(new Date(s.start)) >= w).length;
    const days = [...Array(7)].map((_, i) => addDays(w, i)), mins = days.map(minsOn), max = Math.max(20, ...mins);
    $('#weekBars').innerHTML = days.map((k, i) => `<div class="${k === today() ? 'today' : ''}"><em>${mins[i] || ''}</em><i style="height:${Math.max(4, mins[i] / max * 100)}%"></i><span>${WD[fromKey(k).getDay()].slice(0, 1)}</span></div>`).join('');
    $('#weekBars').setAttribute('aria-label', 'Focus minutes this week: ' + days.map((k, i) => `${WD[fromKey(k).getDay()]} ${mins[i]}`).join(', '));
    $('#insightText').textContent = insight();
    renderIsland();
    $('#achieveAll').innerHTML = achievements().map(achHTML).join('');
  }
  function insight() {
    const n = S.sessions.length;
    if (n < 4) return n ? `${4 - n} more ${4 - n === 1 ? 'session' : 'sessions'} and Lumio can start spotting your patterns.` : 'Insights show up after a few focus sessions.';
    const b = { morning: 0, afternoon: 0, evening: 0 };
    S.sessions.forEach(s => { const h = new Date(s.start).getHours(); b[h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening']++; });
    const top = Object.entries(b).sort((x, y) => y[1] - x[1])[0];
    if (top[1] / n >= 0.5) return `You tend to start more often in the ${top[0]}. That could be a good time for your hardest task.`;
    const avg = S.sessions.reduce((a, s) => a + s.ms, 0) / n / MIN;
    if (avg <= 10) return `Most of your sessions are short (about ${Math.round(avg)} min). Short starts seem easier for you to sustain.`;
    const withSteps = S.tasks.filter(t => t.steps && t.steps.length > 1), wsDone = withSteps.filter(t => t.done).length;
    if (withSteps.length >= 3) return `You finished ${wsDone} of ${withSteps.length} tasks you broke into steps. Smaller steps might be helping.`;
    return `You've focused ${totalMin()} minutes across ${n} sessions. Steady beats perfect.`;
  }
  $('#settingsBtn').addEventListener('click', () => openAccount());
  $('#accountRow').addEventListener('click', () => openAccount());

  /* ---------------- account ---------------- */
  async function demoLogin() {
    const r = await api('/api/auth?action=login', DEMO);
    if (!r.ok) { toast(r.data.error || "Couldn't open the demo account."); return false; }
    account.user = r.data.user; if (!S.name) { S.name = 'Demo'; save(); }
    await pollTogether(); renderAll(); toast("You're in the demo account. AI is on."); return true;
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-open-account]')) { e.preventDefault(); openAccount(); } });
  function openAccount(mode = 'login') {
    const u = account.user, body = $('#accBody');
    const settings = `<label class="lbl" for="accName">What should Lumio call you?</label><input id="accName" maxlength="30" autocomplete="given-name" value="${esc(S.name)}" placeholder="Your first name" />
      <label class="toggle"><input type="checkbox" id="accCalm" ${S.settings.calm ? 'checked' : ''}/><span class="tg"></span><span>Reduce motion and vibration</span></label>
      <label class="toggle"><input type="checkbox" id="accSound" ${S.settings.sound ? 'checked' : ''}/><span class="tg"></span><span>Ambient sound during focus</span></label>`;
    if (!u) {
      body.innerHTML = `<div class="acc-card"><b>You're using Lumio as a guest</b><p>Your tasks stay on this device. An account adds AI planning, a buddy and Lumio Plus.</p></div>
        <button type="button" class="btn-violet" id="accDemo">Use the demo account</button>
        <p class="muted small" style="text-align:center;margin-top:8px">demo@demo.com · password123!</p>
        <div class="seg" style="margin-top:16px" role="tablist"><button type="button" role="tab" class="${mode === 'login' ? 'on' : ''}" data-am="login" style="flex:1">Log in</button><button type="button" role="tab" class="${mode === 'signup' ? 'on' : ''}" data-am="signup" style="flex:1">Create account</button></div>
        <form id="accForm" novalidate><label class="lbl" for="accEmail">Email</label><input id="accEmail" type="email" autocomplete="email" required />
        <label class="lbl" for="accPw">Password</label><input id="accPw" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" minlength="8" required />
        <p class="err" id="accErr" hidden></p><button type="submit" class="btn-soft wide">${mode === 'login' ? 'Log in' : 'Create free account'}</button></form>${settings}`;
    } else {
      const paid = u.plan === 'personal';
      body.innerHTML = `<div class="acc-card"><b>${esc(u.email)}</b><p>${paid ? 'Lumio Plus' : 'Free plan'} · ${u.aiLeft ?? 0} of ${u.aiLimit ?? (paid ? 100 : 5)} AI actions left today</p></div>
        ${paid && u.email !== DEMO.email ? '' : `<button type="button" class="btn-violet" id="accPlus">${u.email === DEMO.email ? 'See the Stripe checkout ($6.99/mo)' : 'Get Lumio Plus · $6.99/month'}</button>${u.email === DEMO.email ? '<p class="muted small" style="text-align:center;margin-top:8px">Test mode: card 4242 4242 4242 4242, any future date and CVC.</p>' : ''}`}
        ${settings}<button type="button" class="btn-soft wide" id="accOut">Log out</button>`;
    }
    body.insertAdjacentHTML('beforeend', `<button type="button" class="btn-text" id="accReset">Reset this device's demo data</button><a class="btn-text" href="/" style="text-align:center;line-height:48px;text-decoration:none">Back to the Lumio website</a>`);
    openSheet('sh-account');
    const n = $('#accName'); n.onchange = () => { S.name = n.value.trim().slice(0, 30); save(); renderToday(); if (account.user && S.name && account.user.email !== DEMO.email) api('/api/together?action=prefs', { name: S.name }); };
    $('#accCalm').onchange = e => { S.settings.calm = e.target.checked; save(); };
    $('#accSound').onchange = e => { S.settings.sound = e.target.checked; save(); };
    $('#accReset').onclick = () => { if (!confirm('Clear tasks and focus history on this device?')) return; const keepName = S.name; S = fresh(); S.name = keepName; save(); location.reload(); };
    const d = $('#accDemo'); if (d) d.onclick = async () => { d.disabled = true; if (await demoLogin()) closeSheet(); d.disabled = false; };
    $$('[data-am]', body).forEach(b => b.onclick = () => openAccount(b.dataset.am));
    const f = $('#accForm'); if (f) f.onsubmit = async e => {
      e.preventDefault(); const err = $('#accErr'); err.hidden = true;
      const r = await api(`/api/auth?action=${mode}`, { email: $('#accEmail').value.trim(), password: $('#accPw').value });
      if (!r.ok) { err.textContent = r.data.error || 'Something went wrong. Try again.'; err.hidden = false; return; }
      account.user = r.data.user; await pollTogether(); closeSheet(true); renderAll(); toast(mode === 'login' ? 'Welcome back.' : 'Account created. AI planning is on.');
      let pj = null; try { pj = sessionStorage.getItem('lumio:join'); } catch { /* private mode */ }
      if (pj) openJoin(pj);
    };
    const o = $('#accOut'); if (o) o.onclick = async () => { await api('/api/auth?action=logout', {}); account.user = null; together.data = null; closeSheet(); renderAll(); toast('Logged out.'); };
    const p = $('#accPlus'); if (p) p.onclick = async () => { p.disabled = true; const r = await api('/api/checkout?action=create', { from: 'demo' }); p.disabled = false; if (r.ok && r.data.url) location.href = r.data.url; else toast(r.data.error || 'Checkout is unavailable right now.'); };
  }

  /* ---------------- invite links: #/join/<token> ---------------- */
  async function openJoin(token) {
    const body = $('#joinBody'); body.innerHTML = '<div class="skel"></div><div class="skel short"></div>'; openSheet('sh-join');
    const r = await api(`/api/together?action=preview&token=${encodeURIComponent(token)}`);
    const clear = () => { try { sessionStorage.removeItem('lumio:join'); } catch { /* private mode */ } };
    if (!r.ok || !r.data.valid) { clear(); body.innerHTML = `<p class="first-step">This invite isn't valid anymore.</p><p class="muted" style="margin-top:6px">${r.data.status === 'expired' ? 'It expired.' : 'It was already used or canceled.'} Ask your friend for a new link.</p><button type="button" class="btn-soft wide" data-close>OK</button>`; return; }
    const who = esc(r.data.inviterName);
    const sees = `<div class="sees"><div class="yes"><b>${who} will see</b>That you started a focus, only if you turn sharing on. A simple “showed up today.”</div><div class="no"><b>${who} never sees</b>Your tasks, steps, notes, or anything you type to the AI.</div></div>`;
    $('#joinTitle').textContent = `${r.data.inviterName} invited you`;
    if (!account.user) {
      body.innerHTML = `<div class="join-who"><span class="av">${who.slice(0, 1).toUpperCase()}</span><p><b>${who}</b> wants you as their Lumio buddy.</p></div>${sees}<button type="button" class="btn-violet" id="joinLogin">Log in or create an account to accept</button><button type="button" class="btn-text" id="joinNo">No thanks</button>`;
      $('#joinLogin').onclick = () => openAccount('signup');
    } else {
      body.innerHTML = `<div class="join-who"><span class="av">${who.slice(0, 1).toUpperCase()}</span><p><b>${who}</b> wants you as their Lumio buddy.</p></div>${sees}
        <label class="lbl" for="joinName">Your first name</label><input id="joinName" maxlength="30" autocomplete="given-name" value="${esc(S.name)}" placeholder="So they know it's you"/>
        <label class="toggle"><input type="checkbox" id="joinShare"/><span class="tg"></span><span>Let ${who} see when I'm focusing</span></label>
        <p class="err" id="joinErr" hidden></p>
        <button type="button" class="btn-violet" id="joinYes"><svg class="ic"><use href="#i-users"/></svg>Accept</button><button type="button" class="btn-text" id="joinNo">No thanks</button>`;
      $('#joinYes').onclick = async () => {
        const name = $('#joinName').value.trim(); if (!name) { $('#joinErr').textContent = 'Add your first name so they know it\'s you.'; $('#joinErr').hidden = false; return; }
        $('#joinYes').disabled = true;
        const a = await api('/api/together?action=accept', { token, name, shareStatus: $('#joinShare').checked });
        $('#joinYes').disabled = false;
        if (!a.ok) { $('#joinErr').textContent = a.data.error || "Couldn't accept. Try again."; $('#joinErr').hidden = false; return; }
        clear(); if (!S.name) { S.name = name; save(); }
        closeSheet(); await pollTogether(); go('together'); toast(`You and ${r.data.inviterName} are buddies now.`);
      };
    }
    $('#joinNo').onclick = async () => { clear(); closeSheet(); if (account.user) await api('/api/together?action=decline', { token }); toast('No problem. Nothing was shared.'); };
  }

  /* ---------------- one-time move from the old Lumio app on this device ---------------- */
  (function migrate() {
    if (S.migrated) return; S.migrated = true;
    try {
      const old = JSON.parse(localStorage.getItem('comeback:v1') || 'null');
      if (old && Array.isArray(old.tasks)) {
        const t = today(); let n = 0;
        old.tasks.filter(x => x && x.title && !x.done).slice(0, 50).forEach(x => {
          const due = x.dueAt ? dayKey(new Date(x.dueAt)) : null;
          S.tasks.push({ id: uid(), title: String(x.title).slice(0, 80), minutes: 30, date: due && due > t ? due : t, dueAt: x.dueAt || null, steps: (x.steps || []).filter(s => s && s.text).map(s => ({ id: uid(), text: String(s.text), done: !!s.done })), done: false, createdAt: Date.now(), source: 'import' }); n++;
        });
        (old.sessions || []).filter(s => s && s.start && s.ms > 0).forEach(s => S.sessions.push({ id: uid(), taskId: null, title: 'Focus', start: s.start, end: s.end || s.start + s.ms, ms: s.ms, shared: false }));
        if (n) { S.tasks = S.tasks.filter(x => !x.sample); setTimeout(() => toast(`Brought over ${n} ${n === 1 ? 'task' : 'tasks'} from the old Lumio.`), 900); }
      }
    } catch { /* nothing to move */ }
    save();
  })();

  /* ---------------- all ---------------- */
  function renderAll() { renderToday(); renderPlanner(); renderTogether(); renderProgress(); }
  window.LumioRitualUI.mount({ host: $('#ritual'), journal: $('#ritualJournal'), get: () => S.ritual, save, dayKey: d => dayKey(d) });

  if (/Mac|iPhone|iPad/.test(navigator.platform)) $('#actionKeys').textContent = '⌘ K';
  document.addEventListener('keydown', event => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 'k' || openSheetEl || !$('#focus').hidden) return;
    event.preventDefault();
    $('#seeAllBtn').focus();
    openSheet('sh-all');
  });

  /* ---------------- boot ---------------- */
  function route(push) {
    const h = location.hash.replace(/^#\/?/, '');
    const j = h.match(/^join\/([A-Za-z0-9_-]{20,100})/);
    if (j) { try { sessionStorage.setItem('lumio:join', j[1]); } catch { /* private mode */ } history.replaceState(null, '', location.pathname + location.search + '#together'); go('together', false); openJoin(j[1]); return; }
    if (h === 'capture') {
      go('today', false); openMind();
      try {
        $('#mindText').value = sessionStorage.getItem('lumio:landing-draft') || $('#mindText').value;
        sessionStorage.removeItem('lumio:landing-draft');
      } catch { /* capture still works without storage */ }
      history.replaceState(null, '', location.pathname + '#today');
      return;
    }
    if (h === 'account') { go('progress', false); openAccount(); return; }
    go(h || 'today', push);
  }
  addEventListener('hashchange', () => route(false));
  route(false);
  if (S.focus) { showFocus(); }
  loadMe().then(async () => {
    const q = new URLSearchParams(location.search);
    if (q.has('window')) {
      q.delete('window');
      history.replaceState(null, '', location.pathname + (q.size ? '?' + q.toString() : '') + location.hash);
    }
    // "Try the demo account" on the website
    if (q.get('demo') === '1') { history.replaceState(null, '', location.pathname + location.hash); if (!account.user || account.user.email !== DEMO.email) await demoLogin(); }
    // text typed into the website's hero box
    if (account.user && openSheetEl?.id === 'sh-account') openAccount();
    const pre = q.get('q');
    if (pre) { history.replaceState(null, '', location.pathname + location.hash); openMind(); $('#mindText').value = pre.slice(0, 2000); $('#mindGo').click(); }
    // a pending invite after logging in
    let pj = null; try { pj = sessionStorage.getItem('lumio:join'); } catch { /* private mode */ }
    if (pj && account.user && !openSheetEl) openJoin(pj);
    const res = q.get('checkout'); if (!res) return;
    history.replaceState(null, '', location.pathname + location.hash);
    if (res === 'cancel') return toast("Checkout canceled. You weren't charged.");
    const r = await api('/api/checkout?action=verify', { sessionId: q.get('session_id') || '' });
    if (r.ok && r.data.user) { account.user = r.data.user; renderAll(); toast(r.data.pending ? 'Payment received. Plus turns on in a moment.' : "You're on Lumio Plus. Welcome!"); }
    else toast(r.data.error || "We couldn't confirm the payment yet. Refresh in a moment.");
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
