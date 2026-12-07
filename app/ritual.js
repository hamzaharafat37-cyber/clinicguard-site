// Daily card UI: the draw ritual and card on Today, and the card journal on Progress.
// LumioRitualUI.mount({ host, journal, get, save, dayKey }) -> { render, renderJournal }
(function (root) {
  'use strict';
  const R = root.LumioRitual;
  const doc = root.document;
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = {
    sprout: '<path d="M12 21v-8"/><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 15c0-3-2.5-5-6-5 0 3 2.5 5 6 5z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    shell: '<path d="M12 20c-5 0-8-3.5-8-7.5C4 8 7.6 4 12 4s8 4 8 8.5c0 4-3 7.5-8 7.5z"/><path d="M12 20V7M8.5 19L10 8M15.5 19L14 8"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14.5 8.5l2 2"/>',
    feather: '<path d="M20 4C12 4 6 10 6 18v2"/><path d="M20 4c0 7-5 12-12 12"/><path d="M10 14h5"/>',
    lantern: '<path d="M9 4h6M12 2v2M8 7h8l1 10H7z"/><path d="M7 17h10l-1 3H8z"/><path d="M12 10v4"/>',
    wave: '<path d="M2 14c2.5 0 2.5-3 5-3s2.5 3 5 3 2.5-3 5-3 2.5 3 5 3"/><path d="M2 19c2.5 0 2.5-3 5-3s2.5 3 5 3 2.5-3 5-3 2.5 3 5 3"/><path d="M6 8c2-3 6-4 9-2"/>',
    leaf: '<path d="M5 19C5 10 10 5 20 4c-1 10-6 15-15 15z"/><path d="M5 19l9-9"/>',
    star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4l-5.3 3 1.2-6-4.5-4.1 6-.7z"/>',
    door: '<path d="M6 21V4h12v17"/><path d="M4 21h16"/><circle cx="14.5" cy="12.5" r="1"/>',
    bookmark: '<path d="M7 3h10v18l-5-4-5 4z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  };
  const svg = (k, cls) => `<svg class="${cls || 'rt-ic'}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[k] || ''}</svg>`;
  const TINT = { sun: 'warm', star: 'warm', lantern: 'warm', moon: 'sea', wave: 'sea', shell: 'sea', leaf: 'leaf', sprout: 'leaf', feather: 'leaf', compass: 'clay', key: 'clay', door: 'clay' };

  let cssDone = false;
  function css() {
    if (cssDone) return; cssDone = true;
    const s = doc.createElement('style'); s.id = 'lumio-ritual-css';
    s.textContent = `
.rt{position:relative;border-radius:22px;background:var(--surface,#fff);border:1px solid var(--border,#DAE0D6);box-shadow:var(--sh-1);padding:16px;margin:0 0 18px;overflow:hidden}
.rt-ready{display:flex;align-items:center;gap:16px}
.rt-deck{position:relative;flex:0 0 64px;height:86px}
.rt-deck i,.rt-c{position:absolute;inset:0;border-radius:12px;background:#1E5B4F radial-gradient(circle at 50% 50%,#FFC54855 0 3px,transparent 3.5px) 0 0/14px 14px;box-shadow:inset 0 0 0 3px #1E5B4F,inset 0 0 0 4px #FFC54899,0 4px 10px -4px #15241F55}
.rt-deck i:nth-child(1){transform:rotate(-7deg) translateX(-4px)}.rt-deck i:nth-child(2){transform:rotate(5deg) translateX(3px)}
.rt-copy{min-width:0;flex:1}
.rt-copy h2{font:400 1.32rem/1.2 Georgia,"Times New Roman",serif;letter-spacing:-.02em;margin:2px 0 4px;color:var(--ink,#15241F)}
.rt-sub{margin:0 0 10px;color:var(--muted,#556660);font-size:14px}
.rt-draw,.rt-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:999px;font:700 15px/1 var(--font,system-ui);cursor:pointer;border:0;transition:transform .12s,background .15s}
.rt-draw{background:var(--primary,#1E5B4F);color:#fff}.rt-draw:hover{background:var(--primary-hover,#174A40)}
.rt-draw:active,.rt-btn:active{transform:scale(.97)}
.rt-btn{background:var(--surface-alt,#E9ECE4);color:var(--ink,#15241F)}.rt-btn:hover{background:#DFE4D9}
.rt-btn.pri{background:var(--primary,#1E5B4F);color:#fff}.rt-btn.pri:hover{background:var(--primary-hover,#174A40)}
.rt-link{background:none;border:0;padding:6px 2px;min-height:36px;font:600 14px var(--font,system-ui);color:var(--primary,#1E5B4F);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.rt :focus-visible{outline:3px solid var(--primary,#1E5B4F);outline-offset:2px}
.rt-ic{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.rt-wb{display:block;margin:0 0 2px;color:var(--primary,#1E5B4F);font-weight:700;font-size:13px}
/* the card */
.rt-card{--t:#FBF3E4;padding:0;background:var(--t)}
.rt-card[data-tint=warm]{--t:#FFF4D9}.rt-card[data-tint=sea]{--t:#E6F0F0}.rt-card[data-tint=leaf]{--t:#EAF1E6}.rt-card[data-tint=clay]{--t:#F8EDE1}
.rt-face{position:relative;padding:18px 18px 14px;display:grid;grid-template-columns:1fr auto;gap:4px 14px}
.rt-face::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:1}
.rt-card[data-tex=dots] .rt-face::before{background:radial-gradient(#1E5B4F1f 1.1px,transparent 1.5px) 0 0/14px 14px}
.rt-card[data-tex=lines] .rt-face::before{background:repeating-linear-gradient(135deg,#1E5B4F14 0 1px,transparent 1px 9px)}
.rt-card[data-tex=waves] .rt-face::before{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='14'%3E%3Cpath d='M0 7c5 0 5-5 10-5s5 5 10 5 5-5 10-5 5 5 10 5' fill='none' stroke='%231E5B4F' stroke-opacity='.12'/%3E%3C/svg%3E") 0 0/40px 14px}
.rt-card[data-tex=grain] .rt-face::before{background:radial-gradient(#7A52001f 1px,transparent 1.3px) 0 0/7px 9px,radial-gradient(#1E5B4F17 1px,transparent 1.3px) 3px 4px/11px 8px}
.rt-card[data-tex=rings] .rt-face::before{background:repeating-radial-gradient(circle at 88% 12%,#1E5B4F17 0 1px,transparent 1px 12px)}
.rt-face>*{position:relative}
.rt-sym{grid-row:1/4;grid-column:2;width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:#ffffffb8;color:var(--primary,#1E5B4F);box-shadow:inset 0 0 0 2px #FFC548}
.rt-sym .rt-ic{width:34px;height:34px;stroke-width:1.5}
.rt-meta{margin:0;font-size:12.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted,#556660)}
.rt-line{grid-column:1;margin:2px 0 6px;font:400 1.42rem/1.25 Georgia,"Times New Roman",serif;letter-spacing:-.02em;color:var(--ink,#15241F)}
.rt-line:focus{outline:none}.rt-line:focus-visible{outline:3px solid var(--primary,#1E5B4F);outline-offset:3px;border-radius:4px}
.rt-act{grid-column:1/3;display:flex;gap:10px;align-items:flex-start;margin:6px 0 0;padding:10px 12px;border-radius:14px;background:#ffffffc7;font-size:15px;line-height:1.4;color:var(--ink-2,#2B3B35)}
.rt-act b{display:block;font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#556660)}
.rt-act .rt-ic{margin-top:2px;color:var(--primary,#1E5B4F)}
.rt-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px 14px;border-top:1px solid #15241F12;background:#ffffff8c}
.rt-keep[aria-pressed=true]{background:var(--accent-soft,#FFF2CF);color:var(--accent-ink,#7A5200)}
.rt-keep[aria-pressed=true] .rt-ic{fill:currentColor}
.rt-later{flex:1 1 100%;margin:2px 0 0;color:var(--muted,#556660);font-size:14px}
.rt-ask{flex:1 1 100%;margin:0 0 2px;font-weight:700;color:var(--ink,#15241F)}
.rt-ack{flex:1 1 100%;margin:0;font:400 1.08rem/1.35 Georgia,serif;color:var(--ink,#15241F)}
.rt-next{flex:1 1 100%;margin:0;font-size:13.5px;color:var(--muted,#556660)}
.rt-status{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;color:var(--ink-2,#2B3B35);background:#ffffffd9;border-radius:999px;padding:5px 10px}
.rt-push{margin-left:auto}
.rt-in{animation:rtIn .5s cubic-bezier(.2,.8,.2,1) both}
@keyframes rtIn{from{opacity:0;transform:translateY(8px)}}
/* draw ritual: shuffle, lift, flip, glow (about 3.4s) */
.rt-ritual{height:208px;display:grid;place-items:center;position:relative}
.rt-stage{position:relative;width:112px;height:152px;perspective:700px}
.rt-glow{position:absolute;left:50%;top:50%;width:220px;height:220px;margin:-110px;border-radius:50%;background:radial-gradient(circle,#FFC54866 0,#FFC54800 62%);opacity:0;animation:rtGlow 3.4s ease-out both}
.rt-c.c1{animation:rtS1 3.4s cubic-bezier(.45,0,.2,1) both}.rt-c.c2{animation:rtS2 3.4s cubic-bezier(.45,0,.2,1) both}
.rt-top{position:absolute;inset:0;transform-style:preserve-3d;animation:rtLift 3.4s cubic-bezier(.3,.7,.2,1) both}
.rt-top>div{position:absolute;inset:0;border-radius:12px;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.rt-top .bk{background:#1E5B4F radial-gradient(circle at 50% 50%,#FFC54866 0 3px,transparent 3.5px) 0 0/14px 14px;box-shadow:inset 0 0 0 3px #1E5B4F,inset 0 0 0 4px #FFC548aa,0 8px 22px -8px #15241F77}
.rt-top .fr{transform:rotateY(180deg);background:#FBF3E4;display:grid;place-items:center;color:#1E5B4F;box-shadow:inset 0 0 0 2px #FFC548,0 10px 28px -8px #7A520066}
.rt-top .fr .rt-ic{width:46px;height:46px;stroke-width:1.4}
.rt-cap{position:absolute;bottom:4px;left:0;right:0;text-align:center;font-size:13px;font-weight:600;color:var(--muted,#556660)}
@keyframes rtS1{0%{transform:none}12%{transform:translateX(-58px) rotate(-12deg)}24%{transform:translateX(0) rotate(-2deg)}36%{transform:translateX(-46px) rotate(-9deg)}48%,62%{transform:translateX(-6px) rotate(-4deg);opacity:1}80%,100%{transform:translateX(-18px) translateY(10px) rotate(-9deg);opacity:0}}
@keyframes rtS2{0%{transform:none}12%{transform:translateX(58px) rotate(12deg)}24%{transform:translateX(0) rotate(2deg)}36%{transform:translateX(46px) rotate(9deg)}48%,62%{transform:translateX(6px) rotate(4deg);opacity:1}80%,100%{transform:translateX(18px) translateY(10px) rotate(9deg);opacity:0}}
@keyframes rtLift{0%,10%{transform:none}24%{transform:translateY(-6px) rotate(-3deg)}36%{transform:translateY(0)}50%{transform:translateY(-22px) scale(1.06)}64%{transform:translateY(-22px) scale(1.08) rotateY(0)}86%,100%{transform:translateY(-14px) scale(1.12) rotateY(180deg)}}
@keyframes rtGlow{0%,62%{opacity:0;transform:scale(.6)}84%{opacity:1;transform:scale(1.05)}100%{opacity:.75;transform:scale(1)}}
/* journal */
.rj-tabs{display:inline-flex;gap:4px;background:var(--surface-alt,#E9ECE4);border-radius:999px;padding:3px}
.rj-tabs button{min-height:32px;padding:0 12px;border-radius:999px;font:600 13px var(--font,system-ui);color:var(--ink-2,#2B3B35);background:none;border:0;cursor:pointer}
.rj-tabs button[aria-pressed=true]{background:#fff;box-shadow:var(--sh-1)}
.rj-list{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:2px}
.rj-list li{display:grid;grid-template-columns:auto 1fr auto;gap:2px 12px;align-items:start;padding:10px 4px;border-top:1px solid var(--border,#DAE0D6)}
.rj-list li:first-child{border-top:0}
.rj-sym{grid-row:1/4;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--surface-alt,#E9ECE4);color:var(--ink-2,#2B3B35)}
.rj-date{font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted,#556660)}
.rj-line{grid-column:2;margin:0;font:400 1rem/1.35 Georgia,serif;color:var(--ink,#15241F)}
.rj-act{grid-column:2;margin:0;font-size:13.5px;color:var(--muted,#556660)}
.rj-st{grid-row:1;grid-column:3;display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:700;color:var(--ink-2,#2B3B35);white-space:nowrap}
.rj-st .rt-ic{width:15px;height:15px}
.rj-st.done .rt-ic{background:var(--ink-2,#2B3B35);color:#fff;border-radius:50%;padding:2px;stroke-width:2.6}
.rj-st.open,.rj-st.aside{color:var(--muted,#556660)}
.rj-kept{grid-column:3;grid-row:2;justify-self:end;color:var(--accent-ink,#7A5200)}
.rj-kept .rt-ic{width:15px;height:15px;fill:currentColor}
.rj-empty{margin:10px 0 0;color:var(--muted,#556660);font-size:14px}
@media (prefers-reduced-motion:reduce){.rt-in{animation:rtFade .2s both}@keyframes rtFade{from{opacity:0}}}`;
    doc.head.appendChild(s);
  }

  function mount(opt) {
    css();
    const host = opt.host, jHost = opt.journal;
    const get = () => opt.get(), save = () => opt.save();
    const todayKey = () => opt.dayKey(new Date());
    const yKey = () => { const d = new Date(); d.setDate(d.getDate() - 1); return opt.dayKey(d); };
    const live = doc.createElement('p'); live.className = 'li-sr'; live.setAttribute('aria-live', 'polite'); live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
    host.after(live);
    const say = t => { live.textContent = ''; setTimeout(() => { live.textContent = t; }, 40); };
    let drawing = false, ack = null, earlyClose = false, jKept = false, lastKey = todayKey(), lastHour = new Date().getHours();
    const label = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); };

    function render(focusLine) {
      if (drawing) return;
      const S = get(), day = todayKey(), ph = R.phase(S, day, new Date().getHours());
      host.className = 'rt'; host.removeAttribute('data-tex'); host.removeAttribute('data-tint');
      if (ph === 'ready') {
        const wb = R.welcomeBack(S, day, yKey());
        host.classList.add('rt-ready');
        host.innerHTML = `<div class="rt-deck" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="rt-copy">${wb ? `<span class="rt-wb">${esc(R.WELCOME)}</span>` : '<p class="rt-meta">Daily card</p>'}
            <h2 id="ritualTitle">A small thought for today</h2>
            <p class="rt-sub">One line and one small thing to try. It takes a few seconds.</p>
            <button type="button" class="rt-draw" data-rt="draw">${svg('star')}Draw today’s card</button></div>`;
        return;
      }
      const e = S.days[day], f = R.fById(e.fid), a = R.aById(e.aid);
      host.classList.add('rt-card'); host.dataset.tex = f.texture; host.dataset.tint = TINT[f.symbol] || 'clay';
      let foot = '';
      if (ph === 'card' && !earlyClose) {
        foot = `<button type="button" class="rt-btn rt-keep" data-rt="keep" aria-pressed="${e.kept}">${svg('bookmark')}${e.kept ? 'Kept' : 'Keep this'}</button>
          <button type="button" class="rt-btn" data-rt="skip">Not for me today</button>
          <p class="rt-later">Come back this evening to close the day. <button type="button" class="rt-link" data-rt="early">Close it now</button></p>`;
      } else if (ph === 'evening' || (ph === 'card' && earlyClose)) {
        foot = `<p class="rt-ask" id="rtAsk">${ph === 'evening' ? 'Evening check-in. ' : ''}Did you get to it?</p>
          <div role="group" aria-labelledby="rtAsk" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="rt-btn pri" data-rt="done">${svg('check')}Done</button><button type="button" class="rt-btn" data-rt="rest">Not today</button></div>
          <button type="button" class="rt-btn rt-keep rt-push" data-rt="keep" aria-pressed="${e.kept}">${svg('bookmark')}${e.kept ? 'Kept' : 'Keep this'}</button>`;
      } else if (ph === 'aside') {
        foot = `<p class="rt-ack">Set aside for today. That is completely fine.</p><p class="rt-next">A new card arrives at midnight.</p>`;
      } else {
        const msg = ack || R.ackFor(day, e.close);
        foot = `<span class="rt-status">${svg(e.close === 'done' ? 'check' : 'moon')}${e.close === 'done' ? 'Done' : 'Rested'}</span>
          <button type="button" class="rt-btn rt-keep rt-push" data-rt="keep" aria-pressed="${e.kept}">${svg('bookmark')}${e.kept ? 'Kept' : 'Keep this'}</button>
          <p class="rt-ack" role="status">${esc(msg)}</p><p class="rt-next">Tomorrow’s card unlocks at midnight.</p>`;
      }
      host.innerHTML = `<div class="rt-face">
          <p class="rt-meta">Today’s card · ${esc(label(day))}</p>
          <h2 class="rt-line" id="ritualTitle" tabindex="-1">${esc(f.line)}</h2>
          <div class="rt-sym">${svg(f.symbol)}</div>
          <p class="rt-act">${svg('sprout')}<span><b>One small thing</b>${esc(a.text)}</span></p>
        </div><div class="rt-foot">${foot}</div>`;
      if (focusLine) { host.classList.add('rt-in'); const h = host.querySelector('.rt-line'); if (h) h.focus({ preventScroll: true }); }
    }

    function ritual() {
      const S = get(), day = todayKey();
      R.draw(S, day, Date.now()); save();
      const f = R.fById(S.days[day].fid), a = R.aById(S.days[day].aid);
      const reveal = () => { drawing = false; render(true); say(`Today’s card: ${f.line} One small thing: ${a.text}`); if (opt.onChange) opt.onChange(); };
      if (reduced()) { reveal(); return; }
      drawing = true;
      host.className = 'rt'; host.innerHTML = `<div class="rt-ritual" aria-hidden="true"><div class="rt-glow"></div><div class="rt-stage"><div class="rt-c c1"></div><div class="rt-c c2"></div><div class="rt-top"><div class="bk"></div><div class="fr">${svg(f.symbol)}</div></div></div><p class="rt-cap">Shuffling your card</p></div>`;
      say('Drawing your card');
      setTimeout(reveal, 3400);
    }

    host.addEventListener('click', ev => {
      const b = ev.target.closest('[data-rt]'); if (!b) return;
      const S = get(), day = todayKey(), act = b.dataset.rt;
      if (act === 'draw') return ritual();
      if (act === 'keep') { const on = R.keep(S, day); save(); render(); const k = host.querySelector('[data-rt=keep]'); if (k) k.focus(); say(on ? 'Kept in your journal.' : 'Removed from kept cards.'); renderJournal(); return; }
      if (act === 'skip') {
        const r = R.skip(S, day); save();
        if (r === 'redrawn') { render(true); const e = S.days[day]; say(`No problem. Here is a different card: ${R.fById(e.fid).line} One small thing: ${R.aById(e.aid).text}`); }
        else { render(); host.querySelector('.rt-ack') && say('Set aside for today. A new card arrives at midnight.'); }
        renderJournal(); return;
      }
      if (act === 'early') { earlyClose = true; render(); const d = host.querySelector('[data-rt=done]'); if (d) d.focus(); return; }
      if (act === 'done' || act === 'rest') { ack = R.close(S, day, act, Date.now()); save(); earlyClose = false; render(); say(ack + ' Tomorrow’s card unlocks at midnight.'); renderJournal(); const k = host.querySelector('[data-rt=keep]'); if (k) k.focus({ preventScroll: true }); if (opt.onChange) opt.onChange(); }
    });

    function renderJournal() {
      if (!jHost) return;
      const S = get(), list = R.journal(S, { kept: jKept, limit: 30 });
      const ST = { done: ['check', 'Done'], rested: ['moon', 'Rested'], aside: [null, 'Set aside'], open: [null, 'Open'] };
      jHost.innerHTML = `<div class="f-head"><h2 id="rjTitle">Card journal</h2><div class="rj-tabs" role="group" aria-label="Show cards"><button type="button" data-rj="all" aria-pressed="${!jKept}">All</button><button type="button" data-rj="kept" aria-pressed="${jKept}">Kept</button></div></div>` +
        (list.length ? `<ol class="rj-list" aria-labelledby="rjTitle">${list.map(e => { const st = ST[e.status]; return `<li><span class="rj-sym" aria-hidden="true">${svg(e.symbol)}</span><span class="rj-date">${esc(label(e.day))}</span><span class="rj-st ${e.status}">${st[0] ? svg(st[0]) : ''}${st[1]}</span><p class="rj-line">${esc(e.line)}</p><p class="rj-act">${esc(e.action)}</p>${e.kept ? `<span class="rj-kept" title="Kept">${svg('bookmark')}<span class="li-sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Kept</span></span>` : ''}</li>`; }).join('')}</ol>`
          : `<p class="rj-empty">${jKept ? 'Cards you keep will show up here.' : 'Your cards will collect here, one a day.'}</p>`);
    }
    if (jHost) jHost.addEventListener('click', ev => { const b = ev.target.closest('[data-rj]'); if (!b) return; jKept = b.dataset.rj === 'kept'; renderJournal(); const nb = jHost.querySelector(`[data-rj=${b.dataset.rj}]`); if (nb) nb.focus(); });

    // re-render when the day turns over or evening starts
    const tick = setInterval(() => { const k = todayKey(), h = new Date().getHours(); if (k !== lastKey || (h >= R.EVENING_HOUR) !== (lastHour >= R.EVENING_HOUR)) { lastKey = k; lastHour = h; ack = null; earlyClose = false; render(); renderJournal(); } }, 60000);
    render(); renderJournal();
    return { render: () => render(), renderJournal, destroy: () => clearInterval(tick) };
  }

  root.LumioRitualUI = { mount, svg };
})(window);
