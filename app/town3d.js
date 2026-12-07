// Lumio town: a small 3D voxel island built with CSS 3D (no libraries).
// Drag or use the arrow keys to rotate, tap a building to learn about it, switch day and night.
// LumioTown.mount(el, { level, interactive, compact, night: 'auto' | true | false, showLocked, autoRotate }) -> { setLevel, setNight, destroy }
(function (root) {
  'use strict';
  const T = 30;                       // one tile in px
  const N = 8;                        // island is N x N tiles
  const LV = [0, 30, 90, 180, 300, 480, 720, 1000];
  const levelFor = m => LV.filter(x => m >= x).length;
  const C = {
    grass: { t: '#93CF7B', l: '#E7C496', r: '#D2A877' },
    rock: { t: '#B98B60', l: '#B08257', r: '#9C734C' },
    coralWall: { t: '#FFEBDF', l: '#FBD5C2', r: '#EDBDA6' },
    coral: { t: '#EE8565', l: '#E9785A', r: '#C95F42' },
    cream: { t: '#FFF4D6', l: '#F8E2AE', r: '#E9CC8C' },
    teal: { t: '#4E93A9', l: '#3F7F96', r: '#336A7E' },
    sage: { t: '#E6F0EA', l: '#CDE2D6', r: '#AECDBC' },
    pine: { t: '#2C7262', l: '#1E5B4F', r: '#174A40' },
    stone: { t: '#EEF1EA', l: '#D7DDD2', r: '#C1C9BC' },
    white: { t: '#FBFCF8', l: '#E5EAE1', r: '#CED6CA' },
    glow: { t: '#FFD36E', l: '#FFC548', r: '#E5A92C' },
    wood: { t: '#C08A5E', l: '#A8744F', r: '#8E6140' },
    trunk: { t: '#9C6B47', l: '#8E6140', r: '#7A5236' },
    leaf1: { t: '#7CCB7E', l: '#62B367', r: '#4F9A57' },
    leaf2: { t: '#9AD77E', l: '#7FC266', r: '#68A954' },
    leaf3: { t: '#5DB596', l: '#4B9C80', r: '#3E836B' },
    water: { t: '#9ED8EA', l: '#7CC3D9', r: '#68AFC6' },
    dark: { t: '#4A524E', l: '#3A403D', r: '#2E3431' },
    fruit: { t: '#F08A6A', l: '#E9785A', r: '#D2603F' },
    flowerA: { t: '#FFB3C1', l: '#F79AAD', r: '#E5869A' },
    flowerB: { t: '#FFE08A', l: '#FFD36E', r: '#E8BC4F' },
  };
  const b = (x, y, z, w, d, h, c, o = {}) => ({ x, y, z, w, d, h, c, ...o });
  const tree = (x, y, s = 1, leaf = 'leaf1') => [b(x + .32 * s, y + .32 * s, 0, .36 * s, .36 * s, .7 * s, 'trunk'), b(x, y, .7 * s, s, s, .8 * s, leaf), b(x + .2 * s, y + .2 * s, 1.5 * s, .6 * s, .6 * s, .4 * s, leaf)];
  // Each item unlocks at a level. Coordinates are in tiles.
  const ITEMS = [
    { id: 'cottage', lv: 1, name: 'Cottage', about: 'Your first home in town. Built by starting.', parts: [b(.6, .6, 0, 2, 2, 1.5, 'coralWall', { win: 1 }), b(.4, .4, 1.5, 2.4, 2.4, .35, 'coral'), b(.75, .75, 1.85, 1.7, 1.7, .35, 'coral'), b(1.1, 1.1, 2.2, 1, 1, .3, 'coral'), b(2, .8, 2.2, .3, .3, .6, 'stone')] },
    { id: 'grove', lv: 1, name: 'Little grove', about: 'Trees that grow with your first minutes.', parts: [...tree(.5, 4.3), ...tree(6.6, 6.5, .9, 'leaf2'), ...tree(6.2, 2.9, .8, 'leaf3')] },
    { id: 'bench', lv: 1, name: 'Bench', about: 'A place to sit for five minutes.', parts: [b(2.3, 3.5, .25, 1, .35, .12, 'wood'), b(2.35, 3.55, 0, .12, .25, .25, 'wood'), b(3.15, 3.55, 0, .12, .25, .25, 'wood')] },
    { id: 'cafe', lv: 2, name: 'Café', about: 'Unlocked at 30 focus minutes.', parts: [b(5, .7, 0, 2.2, 1.8, 1.3, 'cream', { win: 1 }), b(4.85, .55, 1.3, 2.5, 2.1, .25, 'teal'), b(5.3, 1, 1.55, 1.6, 1.2, .2, 'teal'), b(5.2, 2.5, .85, 1.8, .4, .08, 'coral')] },
    { id: 'lamp', lv: 2, name: 'Street lamp', about: 'Lights up at night.', parts: [b(3.05, 3.05, 0, .12, .12, 1.4, 'dark'), b(2.96, 2.96, 1.4, .3, .3, .3, 'glow', { lamp: 1 })] },
    { id: 'library', lv: 3, name: 'Library', about: 'Unlocked at 90 focus minutes.', parts: [b(4.7, 5.3, 0, 2.6, 1.8, 2.1, 'sage', { win: 2 }), b(4.55, 5.15, 2.1, 2.9, 2.1, .3, 'pine'), b(4.9, 5.5, 2.4, 2.2, 1.4, .3, 'pine'), b(5.3, 5.85, 2.7, 1.4, .7, .25, 'pine'), b(4.8, 5.05, 0, .2, .2, 2.1, 'white'), b(7.0, 5.05, 0, .2, .2, 2.1, 'white')] },
    { id: 'fountain', lv: 4, name: 'Fountain park', about: 'Unlocked at 180 focus minutes.', parts: [b(1.3, 4.7, 0, 1.6, 1.6, .3, 'stone'), b(1.45, 4.85, .3, 1.3, 1.3, .02, 'water'), b(1.95, 5.35, .3, .3, .3, .7, 'stone'), b(1.8, 5.2, 1, .6, .6, .12, 'water'), ...tree(7.1, 2.6, .7, 'leaf2'), ...tree(.4, 6.9, .75, 'leaf3')] },
    { id: 'tower', lv: 5, name: 'Clock tower', about: 'Unlocked at 300 focus minutes.', parts: [b(3.1, 6.6, 0, .95, .95, 3.3, 'white', { win: 3 }), b(2.95, 6.45, 3.3, 1.25, 1.25, .25, 'glow'), b(3.15, 6.65, 3.55, .85, .85, .3, 'glow'), b(3.35, 6.85, 3.85, .45, .45, .3, 'glow'), b(4.4, 4.3, 0, .12, .12, 1.4, 'dark'), b(4.31, 4.21, 1.4, .3, .3, .3, 'glow', { lamp: 1 })] },
    { id: 'orchard', lv: 6, name: 'Orchard', about: 'Unlocked at 480 focus minutes.', parts: [4.0, 4.9, 5.8].flatMap((x, i) => [...tree(x, 7.25, .55, i % 2 ? 'leaf1' : 'leaf2'), b(x + .1, 7.35, .9, .12, .12, .12, 'fruit'), b(x + .35, 7.25, .75, .12, .12, .12, 'fruit')]) },
    { id: 'garden', lv: 7, name: 'Night garden', about: 'Unlocked at 720 focus minutes. Stars come out above town.', parts: [b(2.4, 2.9, 0, .25, .25, .25, 'flowerA'), b(2.8, 2.75, 0, .25, .25, .25, 'flowerB'), b(.9, 3.3, 0, .25, .25, .25, 'flowerB'), b(1.3, 3.15, 0, .25, .25, .25, 'flowerA'), b(6.5, 4.1, 0, .25, .25, .25, 'flowerA'), b(6.9, 4.25, 0, .25, .25, .25, 'flowerB')] },
    { id: 'windmill', lv: 8, name: 'Windmill', about: 'Unlocked at 1,000 focus minutes. Your town is complete.', parts: [b(7.05, .3, 0, .75, .75, 2.2, 'white', { win: 1 }), b(6.95, .2, 2.2, .95, .95, .3, 'coral')], blades: { x: 7.42, y: 1.05, z: 1.85 } },
  ];
  const NAMES = ['Cottage and trees', 'Café and street lamp', 'Library', 'Fountain park', 'Clock tower', 'Orchard', 'Night garden', 'Windmill'];

  const CSS = `
.lt-stage{position:relative;width:100%;height:100%;min-height:120px;perspective:1300px;touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden;border-radius:inherit;outline:none;transition:background .6s}
.lt-stage.int{cursor:grab}.lt-stage.int.drag{cursor:grabbing}
.lt-stage:focus-visible{box-shadow:inset 0 0 0 3px #1E5B4F}
.lt-sky{position:absolute;inset:0;opacity:0;transition:opacity .6s;pointer-events:none;background:radial-gradient(120% 90% at 50% 0%,#24435A 0%,#132634 70%)}
.lt-sky i{position:absolute;width:2px;height:2px;border-radius:50%;background:#FFF6D6;box-shadow:0 0 4px #FFE9A6;animation:lt-tw 3s ease-in-out infinite}
.lt-stage.night .lt-sky{opacity:1}
.lt-cam{position:absolute;left:50%;top:54%;width:0;height:0;transform-style:preserve-3d;transform:scale(var(--s,1)) rotateX(var(--pitch,58deg)) rotateZ(var(--yaw,-35deg))}
.lt-world{position:absolute;left:${-N * T / 2}px;top:${-N * T / 2}px;width:${N * T}px;height:${N * T}px;transform-style:preserve-3d}
.lt-item,.lt-box{position:absolute;transform-style:preserve-3d}
.lt-item{inset:0;pointer-events:none;transition:transform .25s cubic-bezier(.2,.8,.2,1)}
.lt-item .lt-f{pointer-events:auto}
.lt-stage.int .lt-item:not(.base):hover{transform:translateZ(5px)}
.lt-item.sel{transform:translateZ(7px)}
.lt-f{position:absolute;backface-visibility:visible;box-shadow:inset 0 0 0 .5px rgba(0,0,0,.04)}
.lt-f::after{content:"";position:absolute;inset:0;background:rgba(12,28,40,.52);opacity:0;transition:opacity .6s;pointer-events:none}
.lt-stage.night .lt-f::after{opacity:1}
.lt-win{position:absolute;z-index:1;background:#A9D3E6;border-radius:1.5px;transition:background .6s,box-shadow .6s}
.lt-stage.night .lt-win{background:#FFD36E;box-shadow:0 0 7px 1px rgba(255,197,72,.85)}
.lt-lamp .lt-f{z-index:1}
.lt-stage.night .lt-lamp .lt-f::after{opacity:0}
.lt-stage.night .lt-lamp .lt-f{box-shadow:0 0 14px 4px rgba(255,197,72,.7)}
.lt-item.locked .lt-f{background:rgba(255,255,255,.3)!important;box-shadow:inset 0 0 0 1px rgba(30,91,79,.35)}
.lt-item.locked .lt-win,.lt-item.locked .lt-blades{display:none}
.lt-item.locked .lt-f::after{opacity:0!important}
.lt-item.hide{display:none}
.lt-item.rise{animation:lt-rise .9s cubic-bezier(.3,1.3,.5,1) both}
@keyframes lt-rise{0%{transform:scale3d(.5,.5,.01)}70%{transform:scale3d(1.03,1.03,1.08)}100%{transform:none}}
.lt-mark{position:absolute;border-radius:50%;background:radial-gradient(closest-side,rgba(255,197,72,.75),rgba(255,197,72,0));transform:translateZ(1px);pointer-events:none;opacity:0;transition:opacity .2s}
.lt-item.sel .lt-mark{opacity:1}
.lt-puff{position:absolute;border-radius:50%;border:2px solid rgba(255,255,255,.9);transform:translateZ(2px);animation:lt-puff .9s ease-out forwards;pointer-events:none}
@keyframes lt-puff{from{opacity:1;scale:.4}to{opacity:0;scale:1.6}}
.lt-shadow{position:absolute;left:50%;top:50%;width:${N * T * 1.2}px;height:${N * T * 1.2}px;margin:${-N * T * .6}px;border-radius:50%;background:radial-gradient(closest-side,rgba(21,36,31,.28),rgba(21,36,31,0));transform:translateZ(${-1.6 * T}px)}
.lt-blades{position:absolute;width:0;height:0;transform-style:preserve-3d}
.lt-blades i{position:absolute;left:-${T * .95}px;top:-${T * .09}px;width:${T * 1.9}px;height:${T * .18}px;background:#FBFCF8;border-radius:3px;box-shadow:0 0 0 1px rgba(0,0,0,.05)}
.lt-blades i+i{transform:rotate(90deg)}
.lt-spin{position:absolute;transform-style:preserve-3d;animation:lt-spin 6s linear infinite}
@keyframes lt-spin{to{transform:rotate(360deg)}}
@keyframes lt-tw{50%{opacity:.35}}
.lt-ui{position:absolute;right:10px;top:10px;display:flex;gap:6px;z-index:5}
.lt-ui button,.lt-card button{font:inherit;cursor:pointer;border:0}
.lt-ui button{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.92);color:#15241F;box-shadow:0 4px 14px -6px rgba(21,36,31,.35);transition:transform .12s}
.lt-ui button:active{transform:scale(.92)}
.lt-ui svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.lt-hint{position:absolute;left:12px;bottom:12px;z-index:5;font-size:12px;font-weight:700;color:#556660;background:rgba(255,255,255,.85);padding:6px 10px;border-radius:999px;transition:opacity .4s;pointer-events:none}
.lt-stage.night .lt-hint{color:#E8EFE9;background:rgba(19,38,52,.7)}
.lt-card{position:absolute;left:10px;right:10px;bottom:10px;z-index:6;display:flex;align-items:flex-start;gap:10px;padding:12px 12px 12px 14px;border-radius:16px;background:#fff;color:#15241F;box-shadow:0 14px 30px -14px rgba(21,36,31,.4);animation:lt-card .25s cubic-bezier(.2,.8,.2,1)}
@keyframes lt-card{from{opacity:0;transform:translateY(8px)}}
.lt-card b{display:block;font-size:15px}
.lt-card p{margin:2px 0 0;font-size:13px;color:#556660;line-height:1.4}
.lt-card .lt-st{display:inline-block;margin-top:6px;font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;background:#E1EDE7;color:#1E5B4F}
.lt-card .lt-st.lock{background:#FFF2CF;color:#7A5200}
.lt-card button{margin-left:auto;flex:none;width:36px;height:36px;border-radius:50%;background:#F4F5F0;color:#15241F;font-size:18px;line-height:1}
.lt-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.lt-item.rise,.lt-spin,.lt-sky i,.lt-puff{animation:none}}
`;
  let cssDone = false;
  const injectCSS = () => { if (cssDone) return; cssDone = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); };
  const el = (tag, cls, style) => { const e = document.createElement(tag); if (cls) e.className = cls; if (style) e.style.cssText = style; return e; };

  function face(parent, css, color) { const f = el('div', 'lt-f', css + `;background:${color}`); parent.appendChild(f); return f; }
  function windows(f, n, along, height, rows, horiz) {
    // n windows evenly spaced; horiz=true for faces whose local x runs along the wall
    const size = T * .26, gap = along / (n + 1);
    for (let r = 0; r < rows; r++) for (let i = 1; i <= n; i++) {
      const up = height * (rows > 1 ? (.22 + r * (.62 / rows)) : .38);
      const w = el('i', 'lt-win', horiz ? `left:${gap * i - size / 2}px;top:${up}px;width:${size}px;height:${size * 1.2}px` : `left:${up}px;top:${gap * i - size / 2}px;width:${size * 1.2}px;height:${size}px`);
      f.appendChild(w);
    }
  }
  function box(p) {
    const W = p.w * T, D = p.d * T, H = p.h * T, c = C[p.c];
    const e = el('div', 'lt-box' + (p.lamp ? ' lt-lamp' : ''), `left:${p.x * T}px;top:${p.y * T}px;width:${W}px;height:${D}px;transform:translateZ(${p.z * T}px)`);
    face(e, `left:0;top:0;width:${W}px;height:${D}px;transform:translateZ(${H}px)`, c.t);                                   // top
    const s = face(e, `left:0;top:${D}px;width:${W}px;height:${H}px;transform-origin:top;transform:rotateX(90deg)`, c.l);  // south
    face(e, `left:0;top:0;width:${W}px;height:${H}px;transform-origin:top;transform:rotateX(90deg)`, c.r);                  // north
    const ea = face(e, `left:${W}px;top:0;width:${H}px;height:${D}px;transform-origin:left;transform:rotateY(-90deg)`, c.r); // east
    face(e, `left:0;top:0;width:${H}px;height:${D}px;transform-origin:left;transform:rotateY(-90deg)`, c.l);                // west
    if (p.win) { const rows = p.win; windows(s, Math.max(1, Math.round(p.w * 1.1)), W, H, rows, true); windows(ea, Math.max(1, Math.round(p.d * 1.1)), D, H, rows, false); }
    return e;
  }

  function mount(host, opt = {}) {
    injectCSS();
    const o = Object.assign({ level: 1, interactive: true, compact: false, night: 'auto', showLocked: true, autoRotate: true }, opt);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stage = el('div', 'lt-stage' + (o.interactive ? ' int' : ''));
    if (o.interactive) { stage.tabIndex = 0; stage.setAttribute('role', 'group'); }
    else stage.setAttribute('aria-hidden', 'true');
    const sky = el('div', 'lt-sky'); for (let i = 0; i < 28; i++) { const s = el('i', '', `left:${(i * 37) % 100}%;top:${(i * 53) % 62}%;animation-delay:${(i % 7) * .4}s`); sky.appendChild(s); }
    stage.appendChild(sky);
    const cam = el('div', 'lt-cam'); const world = el('div', 'lt-world'); cam.appendChild(world); stage.appendChild(cam);
    world.appendChild(el('div', 'lt-shadow'));
    // island and paths
    const base = el('div', 'lt-item base');
    base.appendChild(box(b(.35, .35, -2.0, N - .7, N - .7, .6, 'rock')));
    base.appendChild(box(b(0, 0, -1.4, N, N, 1.4, 'grass')));
    [[3.4, 0, 1, 4.6], [3.4, 3.6, N - 3.4, 1]].forEach(([x, y, w, d]) => base.appendChild(el('div', 'lt-f', `left:${x * T}px;top:${y * T}px;width:${w * T}px;height:${d * T}px;transform:translateZ(.6px);background:#F3E3C3;border-radius:3px`)));
    world.appendChild(base);
    const items = ITEMS.map(it => {
      const g = el('div', 'lt-item'); g.dataset.id = it.id;
      it.parts.forEach(p => g.appendChild(box(p)));
      if (it.blades) {
        const bl = el('div', 'lt-blades', `left:${it.blades.x * T}px;top:${it.blades.y * T}px;transform:translateZ(${it.blades.z * T}px) rotateX(90deg)`);
        const sp = el('div', 'lt-spin'); sp.appendChild(el('i')); sp.appendChild(el('i')); bl.appendChild(sp); g.appendChild(bl);
      }
      const xs = it.parts.map(p => p.x), ys = it.parts.map(p => p.y), x2 = it.parts.map(p => p.x + p.w), y2 = it.parts.map(p => p.y + p.d);
      const mx = Math.min(...xs), my = Math.min(...ys), mw = Math.max(...x2) - mx, mh = Math.max(...y2) - my;
      g.insertBefore(el('div', 'lt-mark', `left:${(mx - .3) * T}px;top:${(my - .3) * T}px;width:${(mw + .6) * T}px;height:${(mh + .6) * T}px`), g.firstChild);
      world.appendChild(g); return { it, g, cx: mx + mw / 2, cy: my + mh / 2, r: Math.max(mw, mh) };
    });
    // screen-reader summary
    const sr = el('p', 'lt-sr'); stage.appendChild(sr);
    let hint, card;
    if (o.interactive) {
      const ui = el('div', 'lt-ui');
      ui.innerHTML = `<button type="button" data-a="l" aria-label="Rotate left"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg></button><button type="button" data-a="r" aria-label="Rotate right"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4"/></svg></button><button type="button" data-a="n" aria-pressed="false" aria-label="Night mode"><svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg></button>`;
      stage.appendChild(ui);
      hint = el('span', 'lt-hint'); hint.textContent = 'Drag to turn \u00B7 tap a building'; stage.appendChild(hint);
    }
    host.innerHTML = ''; host.appendChild(stage);

    // camera
    let yaw = -35, pitch = 58, vYaw = 0, dragging = false, moved = 0, lastX = 0, lastY = 0, lastT = 0, idleAt = 0, raf = 0, alive = true, level = 0, night = false, sel = null;
    const apply = () => { cam.style.setProperty('--yaw', yaw.toFixed(2) + 'deg'); cam.style.setProperty('--pitch', pitch.toFixed(2) + 'deg'); };
    const fit = () => { const r = stage.getBoundingClientRect(); const s = Math.min(r.width / (N * T * 1.55), r.height / (N * T * 1.38)); cam.style.setProperty('--s', Math.max(.2, s).toFixed(3)); };
    const ro = 'ResizeObserver' in window ? new ResizeObserver(fit) : null; ro ? ro.observe(stage) : addEventListener('resize', fit); fit(); apply();
    const loop = t => {
      if (!alive) return;
      if (!dragging) {
        if (Math.abs(vYaw) > .01) { yaw += vYaw; vYaw *= .94; }
        else if (o.autoRotate && !still && t - idleAt > 3500 && !sel) yaw += o.compact ? .05 : .08;
        apply();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    function describe() {
      const built = items.filter(x => x.it.lv <= level).map(x => x.it.name), next = ITEMS.find(x => x.lv > level);
      const txt = `Your town, level ${level}. Built: ${built.join(', ') || 'nothing yet'}.` + (next ? ` Next: ${next.name} at ${LV[next.lv - 1]} focus minutes.` : ' Complete.');
      sr.textContent = txt; if (o.interactive) stage.setAttribute('aria-label', txt);
    }
    function render(animateFrom) {
      items.forEach(x => {
        const built = x.it.lv <= level, ghost = !built && o.showLocked && x.it.lv === level + 1;
        x.g.classList.toggle('hide', !built && !ghost);
        x.g.classList.toggle('locked', ghost);
        if (built && animateFrom !== undefined && x.it.lv > animateFrom && !still) {
          x.g.classList.remove('rise'); void x.g.offsetWidth; x.g.classList.add('rise');
          const pf = el('div', 'lt-puff', `left:${(x.cx - x.r / 2) * T}px;top:${(x.cy - x.r / 2) * T}px;width:${x.r * T}px;height:${x.r * T}px`); world.appendChild(pf); setTimeout(() => pf.remove(), 950);
        }
      });
      sky.style.display = night || level >= 7 ? '' : '';
      describe();
    }
    function setLevel(n, { animate = false } = {}) { const from = level; level = Math.max(0, Math.min(8, n | 0)); render(animate ? from : undefined); }
    function setNight(v) {
      night = !!v; stage.classList.toggle('night', night);
      const nb = stage.querySelector('[data-a=n]'); if (nb) { nb.setAttribute('aria-pressed', String(night)); nb.setAttribute('aria-label', night ? 'Day mode' : 'Night mode'); }
    }
    function showCard(x) {
      if (card) card.remove(); card = null; items.forEach(i => i.g.classList.remove('sel')); sel = null;
      if (!x) return;
      sel = x; x.g.classList.add('sel');
      if (hint) hint.style.opacity = 0;
      const built = x.it.lv <= level, need = LV[x.it.lv - 1];
      card = el('div', 'lt-card'); card.setAttribute('role', 'status');
      card.innerHTML = `<div><b></b><p></p><span class="lt-st${built ? '' : ' lock'}"></span></div><button type="button" aria-label="Close">×</button>`;
      card.querySelector('b').textContent = x.it.name; card.querySelector('p').textContent = x.it.about;
      card.querySelector('.lt-st').textContent = built ? 'Built ✓' : `Unlocks at ${need} focus min`;
      card.querySelector('button').onclick = e => { e.stopPropagation(); showCard(null); };
      stage.appendChild(card);
    }
    if (o.interactive) {
      stage.addEventListener('pointerdown', e => {
        if (e.target.closest('.lt-ui,.lt-card')) return;
        dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; lastT = performance.now(); vYaw = 0; stage.classList.add('drag');
        try { stage.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      });
      stage.addEventListener('pointermove', e => {
        if (!dragging) return;
        const dx = e.clientX - lastX, dy = e.clientY - lastY, now = performance.now();
        moved += Math.abs(dx) + Math.abs(dy); yaw += dx * .45; pitch = Math.max(40, Math.min(72, pitch - dy * .25));
        vYaw = dx * .45 * Math.min(1, 16 / Math.max(1, now - lastT)); lastX = e.clientX; lastY = e.clientY; lastT = now; apply();
        if (hint && moved > 20) hint.style.opacity = 0;
      });
      const up = e => {
        if (!dragging) return; dragging = false; stage.classList.remove('drag'); idleAt = performance.now();
        if (moved < 6) { // a tap: what's under the finger?
          stage.style.pointerEvents = 'none'; const hit = document.elementFromPoint(e.clientX, e.clientY); stage.style.pointerEvents = '';
          const g = hit && hit.closest && hit.closest('.lt-item:not(.base):not(.hide)');
          showCard(g ? items.find(x => x.g === g) : null); vYaw = 0;
        }
      };
      stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', () => { dragging = false; stage.classList.remove('drag'); });
      stage.addEventListener('click', e => {
        const a = e.target.closest('[data-a]'); if (!a) return; idleAt = performance.now();
        if (a.dataset.a === 'l') vYaw = -4.2; else if (a.dataset.a === 'r') vYaw = 4.2; else setNight(!night);
      });
      stage.addEventListener('keydown', e => {
        if (e.target !== stage) return;
        const k = e.key; idleAt = performance.now();
        if (k === 'ArrowLeft') { yaw -= 12; apply(); e.preventDefault(); }
        else if (k === 'ArrowRight') { yaw += 12; apply(); e.preventDefault(); }
        else if (k === 'ArrowUp') { pitch = Math.max(40, pitch - 4); apply(); e.preventDefault(); }
        else if (k === 'ArrowDown') { pitch = Math.min(72, pitch + 4); apply(); e.preventDefault(); }
        else if (k === 'n' || k === 'N') setNight(!night);
        else if (k === 'Enter' || k === ' ') { // cycle through buildings
          const vis = items.filter(x => !x.g.classList.contains('hide')); if (!vis.length) return;
          const i = sel ? vis.indexOf(sel) : -1; showCard(vis[(i + 1) % vis.length]); e.preventDefault();
        } else if (k === 'Escape') showCard(null);
      });
    }
    const h = new Date().getHours();
    setNight(o.night === 'auto' ? (h >= 19 || h < 6) : !!o.night);
    setLevel(o.level);
    return {
      setLevel, setNight,
      get level() { return level; },
      destroy() { alive = false; cancelAnimationFrame(raf); ro && ro.disconnect(); host.innerHTML = ''; },
    };
  }
  root.LumioTown = { mount, levelFor, LEVELS: LV, UNLOCKS: NAMES, ITEMS };
})(typeof window !== 'undefined' ? window : globalThis);
