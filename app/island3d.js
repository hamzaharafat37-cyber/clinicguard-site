// Lumio island in real 3D (Three.js, loaded only when an island scrolls into view).
// LumioIsland3D.mount(el, { state, interactive, compact, night: 'auto'|bool, autoRotate, onSelect(id), label })
//   -> { update(state, { animate, focus }), select(id), celebrate(id?), setNight(bool), destroy(), ready }
// Static parts are merged per material so the whole island is a few dozen draw calls.
// Without WebGL it falls back to the CSS voxel town (town3d.js) when that script is on the page.
(function (root) {
  'use strict';
  const doc = root.document;
  const BASE = ((doc && doc.currentScript && doc.currentScript.src) || '').replace(/[^/]*$/, '');
  const TAU = Math.PI * 2;
  let threeP = null;
  function loadThree() {
    if (root.LumioThree) return Promise.resolve(root.LumioThree);
    if (!threeP) threeP = new Promise((res, rej) => {
      const s = doc.createElement('script'); s.src = BASE + 'vendor/three.min.js'; s.async = true;
      s.onload = () => (root.LumioThree ? res(root.LumioThree) : rej(new Error('three missing')));
      s.onerror = () => { threeP = null; rej(new Error('three failed to load')); };
      doc.head.appendChild(s);
    });
    return threeP;
  }
  function hasWebGL() {
    try { const c = doc.createElement('canvas'); return !!(root.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; }
  }
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const nightNow = () => { const h = new Date().getHours(); return h >= 19 || h < 6; };
  const I = () => root.LumioIsland;

  const C = {
    sand: '#F1DCAE', sandDeep: '#DCC08A', grass: '#86B86A', grass2: '#76AC5E', grassDark: '#55904F', pine: '#1E5B4F', pineDark: '#16443B',
    sun: '#FFC548', coral: '#E9785A', coralDark: '#C9603F', cream: '#FBF3E4', wall: '#F6E7CC', wall2: '#FCE9D2', wood: '#B07A4B', woodLight: '#D3A06A',
    woodDark: '#7A5233', stone: '#CFC8B9', stoneDark: '#9E978A', rock: '#8F8B84', rock2: '#A7A29A', water: '#2C9FA0', shallow: '#86D9C8',
    leaf: '#3F8F56', leaf2: '#5DAD5F', trunk: '#A0703F', trunk2: '#8C5F33', thatch: '#E2B866', white: '#FFFFFF', glass: '#CDEFF2',
    roofBlue: '#3D7E8C', dirt: '#9A7650', hay: '#E8C46A', red: '#D9644A',
  };
  const shapeR = a => 1 + 0.07 * Math.sin(3 * a + 0.4) + 0.045 * Math.sin(5 * a + 1.3) + 0.03 * Math.sin(7 * a + 2);
  const grassR = a => shapeR(a) * (1 + 0.05 * Math.sin(2 * a + 0.8));
  const BEACH = 10.2, GRASS = 8.0, GY = 1.0, SY = 0.62;
  const PLOTS = {
    home: { x: -3.5, z: 1.4 }, library: { x: 0.4, z: -3.9 }, cafe: { x: 3.7, z: 1.7 },
    mill: { x: -4.6, z: -3.2 }, lighthouse: { x: 5.1, z: -4.2 }, harbor: { a: 80 * Math.PI / 180 },
  };
  (function () { const a = PLOTS.harbor.a, r = BEACH * shapeR(a) - 1.5; PLOTS.harbor.x = Math.cos(a) * r; PLOTS.harbor.z = Math.sin(a) * r; PLOTS.harbor.ry = Math.PI / 2 - a; })();
  const plotY = id => (id === 'harbor' ? SY : GY);

  let cssDone = false;
  function injectCSS() {
    if (cssDone || !doc) return; cssDone = true;
    const st = doc.createElement('style'); st.id = 'lumio-island-css';
    st.textContent = `
.li-host{position:relative;overflow:hidden;background:linear-gradient(180deg,#BFE6EF 0%,#D9F0EC 58%,#E7F4EC 100%);isolation:isolate}
.li-host.li-night{background:linear-gradient(180deg,#101C33 0%,#1C3152 62%,#28426A 100%)}
.li-stage{position:absolute;inset:0}
.li-stage canvas{display:block;width:100%!important;height:100%!important;touch-action:pan-y;cursor:grab;-webkit-user-select:none;user-select:none}
.li-stage canvas:active{cursor:grabbing}
.li-host[data-mode=static] canvas{cursor:default}
.li-stage:focus-visible{outline:3px solid #1E5B4F;outline-offset:-3px}
.li-load{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;transition:opacity .4s}
.li-load i{width:38%;aspect-ratio:2/1;border-radius:50%;background:radial-gradient(ellipse at 50% 40%,#9BD07A 0 34%,#F1DCAE 35% 54%,#86D9C866 55% 70%,transparent 71%);animation:liBob 2.4s ease-in-out infinite}
.li-ready .li-load{opacity:0}
@keyframes liBob{50%{transform:translateY(-6px)}}
.li-ctrl{position:absolute;right:10px;top:10px;display:flex;gap:6px;z-index:2}
.li-ctrl button{width:36px;height:36px;border-radius:12px;border:0;background:#ffffffe0;color:#15241F;display:grid;place-items:center;box-shadow:0 2px 8px #15241f26;cursor:pointer;padding:0}
.li-ctrl button svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.li-ctrl button:focus-visible{outline:3px solid #1E5B4F;outline-offset:2px}
.li-ctrl button[aria-pressed=true]{background:#15241F;color:#FFC548}
.li-hint{position:absolute;left:10px;bottom:10px;z-index:2;font:600 11.5px/1.2 var(--font,system-ui,sans-serif);color:#15241F;background:#ffffffd9;padding:6px 9px;border-radius:10px;pointer-events:none;transition:opacity .3s}
.li-night .li-hint{background:#0e1a2ed9;color:#F4F5F0}
.li-hint.off{opacity:0}
.li-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion:reduce){.li-load i{animation:none}}`;
    doc.head.appendChild(st);
  }
  const ICON = {
    left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
    right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>',
  };

  function describe(state) {
    const L = I(); if (!L || !state) return 'A small island.';
    const parts = L.BUILDINGS.map(b => { const st = L.stageOf(state, b.id); return st ? `${b.name}: ${L.stageName(b.id, st)}, stage ${st} of ${L.MAX_STAGE}` : `${b.name}: empty plot`; });
    return 'Your island. ' + parts.join('. ') + '.';
  }
  const levelFor = state => { const L = I(); return L && state ? 1 + Math.round(L.totalStages(state) / (L.BUILDINGS.length * L.MAX_STAGE) * 7) : 1; };

  function mount(el, opts) {
    injectCSS();
    const o = Object.assign({ state: null, interactive: false, compact: false, night: 'auto', autoRotate: undefined, onSelect: null, label: 'Your island' }, opts || {});
    if (o.autoRotate === undefined) o.autoRotate = !o.interactive;
    el.classList.add('li-host'); el.innerHTML = '';
    el.dataset.mode = o.interactive ? 'interactive' : 'static';
    let night = o.night === 'auto' ? nightNow() : !!o.night;
    el.classList.toggle('li-night', night);
    const stage = doc.createElement('div'); stage.className = 'li-stage'; el.appendChild(stage);
    const load = doc.createElement('div'); load.className = 'li-load'; load.innerHTML = '<i></i>'; el.appendChild(load);
    const sr = doc.createElement('span'); sr.className = 'li-sr'; el.appendChild(sr);
    if (o.interactive) {
      stage.tabIndex = 0; stage.setAttribute('role', 'group'); stage.setAttribute('aria-roledescription', '3D island');
      stage.setAttribute('aria-label', `${o.label}. Drag, or use the arrow keys, to turn it. Plus and minus zoom.`);
      const ctrl = doc.createElement('div'); ctrl.className = 'li-ctrl';
      ctrl.innerHTML = `<button type="button" data-li="left" aria-label="Turn island left">${ICON.left}</button><button type="button" data-li="right" aria-label="Turn island right">${ICON.right}</button><button type="button" data-li="night" aria-label="Night view" aria-pressed="${night}">${ICON.moon}</button>`;
      el.appendChild(ctrl);
      const hint = doc.createElement('div'); hint.className = 'li-hint'; hint.textContent = 'Drag to turn · tap a building'; el.appendChild(hint);
    } else { el.setAttribute('role', 'img'); }
    const setLabel = () => { sr.textContent = describe(o.state); if (!o.interactive) el.setAttribute('aria-label', describe(o.state)); };
    setLabel();

    let scn = null, fb = null, destroyed = false, started = false, visible = false, io = null;
    let resolveReady; const ready = new Promise(r => (resolveReady = r));
    function fallback() {
      if (destroyed || fb) return;
      el.classList.add('li-ready');
      if (root.LumioTown) fb = root.LumioTown.mount(stage, { level: levelFor(o.state), interactive: false, compact: o.compact, night: night, showLocked: false });
      resolveReady(false);
    }
    function start() {
      if (started || destroyed) return; started = true;
      if (!hasWebGL()) return fallback();
      loadThree().then(T => {
        if (destroyed) return;
        try { scn = createScene(T, el, stage, o, night); scn.setVisible(visible); el.classList.add('li-ready'); resolveReady(true); } catch (e) { if (root.console) console.warn('[island]', e); fallback(); }
      }).catch(fallback);
    }
    if ('IntersectionObserver' in root) {
      io = new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible) start(); if (scn) scn.setVisible(visible); }, { rootMargin: '160px' });
      io.observe(el);
    } else { visible = true; start(); }
    const onCtrl = e => {
      const b = e.target.closest('[data-li]'); if (!b || !el.contains(b)) return;
      if (b.dataset.li === 'night') { api.setNight(!night); return; }
      if (scn) scn.turn(b.dataset.li === 'left' ? -0.6 : 0.6);
    };
    el.addEventListener('click', onCtrl);

    const api = {
      el, ready,
      get state() { return o.state; },
      update(state, opt) { o.state = state; setLabel(); if (scn) scn.update(state, opt || {}); else if (fb) fb.setLevel(levelFor(state), { animate: true }); },
      select(id) { if (scn) scn.focus(id); },
      celebrate(id) { if (scn) scn.celebrate(id); },
      setNight(n) {
        night = !!n; el.classList.toggle('li-night', night);
        const b = el.querySelector('[data-li=night]'); if (b) b.setAttribute('aria-pressed', String(night));
        if (scn) scn.setNight(night); else if (fb && fb.setNight) fb.setNight(night);
      },
      destroy() { destroyed = true; if (io) io.disconnect(); el.removeEventListener('click', onCtrl); if (scn) scn.destroy(); if (fb && fb.destroy) fb.destroy(); el.innerHTML = ''; el.classList.remove('li-host', 'li-night', 'li-ready'); },
    };
    return api;
  }

  /* ======================================================================= */
  function createScene(T, host, stageEl, o, night0) {
    const RM = reduced();
    const compact = !!o.compact;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, compact ? 1.5 : 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);
    stageEl.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden', 'true');

    const scene = new T.Scene();
    scene.fog = new T.Fog('#D3EEEA', 60, 150);
    const camera = new T.PerspectiveCamera(32, 1, 0.5, 400);

    /* ---------- materials & helpers ---------- */
    const mats = new Map(), geos = [];
    const mat = (c, extra) => {
      const k = c + (extra ? JSON.stringify(extra) : '');
      if (!mats.has(k)) mats.set(k, new T.MeshStandardMaterial(Object.assign({ color: c, flatShading: true, roughness: 0.86, metalness: 0 }, extra || {})));
      return mats.get(k);
    };
    const winMat = new T.MeshStandardMaterial({ color: '#FFE7A6', emissive: '#FFB938', emissiveIntensity: 0.2, flatShading: true, roughness: 0.5 });
    const lampMat = new T.MeshStandardMaterial({ color: '#FFF0BF', emissive: '#FFC548', emissiveIntensity: 0.5, flatShading: true });
    const glassMat = new T.MeshStandardMaterial({ color: C.glass, emissive: '#FFD36B', emissiveIntensity: 0.15, flatShading: true, roughness: 0.2, transparent: true, opacity: 0.85 });
    let rand = mulberry32(7);
    function add(g, geo, m, x, y, z, op) {
      const mesh = new T.Mesh(geo, typeof m === 'string' ? mat(m) : m);
      mesh.position.set(x || 0, y || 0, z || 0);
      if (op) {
        if (op.rx) mesh.rotation.x = op.rx; if (op.ry) mesh.rotation.y = op.ry; if (op.rz) mesh.rotation.z = op.rz;
        if (op.s) mesh.scale.set(op.s[0], op.s[1], op.s[2]);
        if (op.keep) mesh.userData.keep = true;
      }
      mesh.castShadow = !(op && op.noCast); mesh.receiveShadow = true;
      g.add(mesh); return mesh;
    }
    const box = (g, w, h, d, c, x, y, z, op) => add(g, new T.BoxGeometry(w, h, d), c, x, (y || 0) + h / 2, z, op);
    const cyl = (g, rt, rb, h, seg, c, x, y, z, op) => add(g, new T.CylinderGeometry(rt, rb, h, seg), c, x, (y || 0) + h / 2, z, op);
    const cone = (g, r, h, seg, c, x, y, z, op) => add(g, new T.ConeGeometry(r, h, seg), c, x, (y || 0) + h / 2, z, op);
    const ball = (g, r, c, x, y, z, det, op) => add(g, new T.IcosahedronGeometry(r, det || 0), c, x, y, z, op);
    const grp = (parent, x, y, z, ry) => { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); if (ry) g.rotation.y = ry; parent.add(g); return g; };
    function gable(g, w, d, h, c, x, y, z, op) {
      const s = new T.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.lineTo(-d / 2, 0);
      const geo = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); geo.translate(0, 0, -w / 2); geo.rotateY(Math.PI / 2);
      return add(g, geo, c, x, y, z, op);
    }
    function win(g, x, y, z, ry) {
      const f = grp(g, x, y, z, ry);
      box(f, 0.34, 0.42, 0.03, C.white, 0, -0.21, -0.005, { noCast: true });
      box(f, 0.25, 0.32, 0.05, winMat, 0, -0.16, 0, { noCast: true });
      box(f, 0.25, 0.025, 0.06, C.white, 0, -0.01, 0.002, { noCast: true });
    }
    function house(g, p) {
      const q = Object.assign({ x: 0, z: 0, w: 1.8, d: 1.5, h: 1.2, wall: C.wall, roof: C.coral, rh: 0.8, floors: 1, door: true, chimney: false, ry: 0, base: 0 }, p);
      const hg = grp(g, q.x, 0, q.z, q.ry);
      box(hg, q.w + 0.14, 0.14, q.d + 0.14, C.stone, 0, q.base, 0);
      box(hg, q.w, q.h, q.d, q.wall, 0, q.base + 0.14, 0);
      gable(hg, q.w + 0.3, q.d + 0.4, q.rh, q.roof, 0, q.base + 0.14 + q.h, 0);
      box(hg, q.w + 0.32, 0.06, 0.08, C.woodDark, 0, q.base + 0.12 + q.h, q.d / 2 + 0.18, { noCast: true });
      const fh = q.h / q.floors, n = Math.max(1, Math.round(q.w / 0.75));
      for (let f = 0; f < q.floors; f++) {
        const wy = q.base + 0.14 + fh * f + fh * 0.5 + 0.18;
        for (let i = 0; i < n; i++) {
          const wx = -q.w / 2 + q.w * (i + 0.5) / n;
          if (!(q.door && f === 0 && Math.abs(wx) < 0.32)) win(hg, wx, wy, q.d / 2 + 0.02, 0);
          win(hg, wx, wy, -q.d / 2 - 0.02, Math.PI);
        }
        win(hg, q.w / 2 + 0.02, wy, 0, Math.PI / 2); win(hg, -q.w / 2 - 0.02, wy, 0, -Math.PI / 2);
      }
      if (q.door) { box(hg, 0.42, 0.7, 0.05, C.white, 0, q.base + 0.14, q.d / 2 + 0.01, { noCast: true }); box(hg, 0.34, 0.64, 0.07, C.woodDark, 0, q.base + 0.14, q.d / 2 + 0.02, { noCast: true }); ball(hg, 0.03, C.sun, 0.1, q.base + 0.46, q.d / 2 + 0.07); }
      if (q.chimney) { const cx = q.w * 0.28, cz = -q.d * 0.16, top = q.base + 0.14 + q.h + q.rh * 0.75; box(hg, 0.24, q.rh * 0.75 + 0.35, 0.24, C.stoneDark, cx, q.base + 0.14 + q.h, cz); smoke(hg, cx, top + 0.4, cz); }
      return hg;
    }
    function fence(g, pts, c) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i], [x2, z2] = pts[i + 1], len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(2, Math.round(len / 0.32)), ry = -Math.atan2(z2 - z1, x2 - x1);
        for (let k = 0; k < n; k++) { const t = k / n; box(g, 0.06, 0.34, 0.06, c || C.cream, x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t); }
        box(g, len, 0.05, 0.04, c || C.cream, (x1 + x2) / 2, 0.22, (z1 + z2) / 2, { ry });
      }
    }
    function flowers(g, cx, cz, r, n) { const cs = [C.coral, C.sun, C.white, '#F29BB0', '#B9A3E3']; for (let i = 0; i < n; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * r; ball(g, 0.07 + rand() * 0.03, cs[i % cs.length], cx + Math.cos(a) * d, 0.1, cz + Math.sin(a) * d, 0, { noCast: true }); } }
    function bush(g, x, z, s, c) { ball(g, 0.32 * s, c || C.leaf2, x, 0.22 * s, z, 1); ball(g, 0.24 * s, c || C.leaf, x + 0.22 * s, 0.17 * s, z + 0.08 * s, 1); }
    function tree(g, x, z, s, round) {
      const t = grp(g, x, 0, z);
      cyl(t, 0.08 * s, 0.11 * s, 0.7 * s, 6, C.trunk2, 0, 0, 0);
      if (round) { ball(t, 0.55 * s, C.leaf2, 0, 1.05 * s, 0, 1); ball(t, 0.4 * s, C.leaf, 0.3 * s, 0.85 * s, 0.15 * s, 1); }
      else { cone(t, 0.6 * s, 0.9 * s, 7, C.pine, 0, 0.5 * s, 0); cone(t, 0.46 * s, 0.75 * s, 7, '#2A7262', 0, 0.98 * s, 0); cone(t, 0.3 * s, 0.6 * s, 7, C.pine, 0, 1.42 * s, 0); }
      return t;
    }
    function fruitTree(g, x, z, s) { const t = tree(g, x, z, s, true); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; ball(t, 0.07 * s, i % 2 ? C.coral : C.sun, Math.cos(a) * 0.5 * s, (0.95 + (i % 3) * 0.12) * s, Math.sin(a) * 0.5 * s, 0, { noCast: true }); } }
    function lamp(g, x, z, h) { cyl(g, 0.035, 0.05, h, 6, C.pineDark, x, 0, z); box(g, 0.16, 0.05, 0.16, C.pineDark, x, h, z); ball(g, 0.1, lampMat, x, h + 0.13, z, 0, { noCast: true }); cone(g, 0.12, 0.1, 4, C.pineDark, x, h + 0.22, z, { ry: Math.PI / 4 }); lights.push([g, x, h + 0.13, z]); }
    function barrel(g, x, z, c) { cyl(g, 0.17, 0.15, 0.4, 8, c || C.wood, x, 0, z); cyl(g, 0.175, 0.175, 0.04, 8, C.woodDark, x, 0.08, z); cyl(g, 0.175, 0.175, 0.04, 8, C.woodDark, x, 0.28, z); }
    function crate(g, x, z, s, fruit) { box(g, 0.36 * s, 0.26 * s, 0.36 * s, C.woodLight, x, 0, z); if (fruit) for (let i = 0; i < 4; i++) ball(g, 0.06 * s, fruit, x + (i % 2 - 0.5) * 0.14 * s, 0.28 * s, z + ((i >> 1) - 0.5) * 0.14 * s, 0, { noCast: true }); }
    function stripes(g, w, d, n, y, x, z, tilt, c1, c2) { const sw = w / n; for (let i = 0; i < n; i++) box(g, sw, 0.05, d, i % 2 ? c2 : c1, x - w / 2 + sw * (i + 0.5), y, z, { rx: tilt || 0 }); }
    function table(g, x, z, umb) { cyl(g, 0.3, 0.3, 0.05, 10, C.cream, x, 0.42, z); cyl(g, 0.04, 0.06, 0.42, 6, C.pineDark, x, 0, z); [[-0.42, 0], [0.42, 0]].forEach(([dx, dz]) => cyl(g, 0.12, 0.12, 0.26, 8, C.coral, x + dx, 0, z + dz)); if (umb) { cyl(g, 0.02, 0.02, 1.1, 5, C.white, x, 0.45, z); cone(g, 0.6, 0.28, 8, umb, x, 1.38, z); } }
    function hullGeo(len, wid, h) {
      const s = new T.Shape(); s.moveTo(-len / 2, -wid * 0.38); s.lineTo(len * 0.18, -wid / 2); s.quadraticCurveTo(len * 0.44, -wid * 0.38, len / 2, 0); s.quadraticCurveTo(len * 0.44, wid * 0.38, len * 0.18, wid / 2); s.lineTo(-len / 2, wid * 0.38); s.lineTo(-len / 2, -wid * 0.38);
      const geo = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); return geo;
    }
    function boat(g, len, sail, c) {
      const b = grp(g, 0, 0, 0);
      add(b, hullGeo(len, len * 0.38, len * 0.16), c || C.wood, 0, -len * 0.05, 0);
      add(b, hullGeo(len * 0.86, len * 0.3, 0.02), C.woodDark, 0, len * 0.105, 0, { noCast: true });
      box(b, len * 0.9, 0.04, len * 0.05, c === C.white ? C.coral : C.cream, -len * 0.02, len * 0.06, len * 0.19);
      box(b, len * 0.9, 0.04, len * 0.05, c === C.white ? C.coral : C.cream, -len * 0.02, len * 0.06, -len * 0.19);
      if (sail) {
        cyl(b, 0.035, 0.045, len * 1.2, 6, C.woodDark, len * 0.08, len * 0.1, 0);
        const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(0, len * 1.05); s.lineTo(-len * 0.55, 0); s.lineTo(0, 0);
        const sg = new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }); add(b, sg, C.cream, len * 0.05, len * 0.2, -0.015);
        const s2 = new T.Shape(); s2.moveTo(0, 0); s2.lineTo(0, len * 0.8); s2.lineTo(len * 0.36, 0); s2.lineTo(0, 0);
        add(b, new T.ExtrudeGeometry(s2, { depth: 0.03, bevelEnabled: false }), C.white, len * 0.11, len * 0.22, -0.015);
        box(b, 0.22, 0.12, 0.02, C.coral, len * 0.08 + 0.12, len * 1.3, 0, { noCast: true });
      }
      return b;
    }
    function palm(g, x, y, z, h, lean, ry) {
      const p = grp(g, x, y, z, ry); let px = 0, py = 0; const segs = 6;
      for (let i = 0; i < segs; i++) {
        const t = i / segs, sh = h / segs, ang = lean * (t + 0.15);
        add(p, new T.CylinderGeometry(0.11 - 0.035 * t, 0.15 - 0.035 * t, sh * 1.08, 6), i % 2 ? C.trunk : C.trunk2, px + Math.sin(ang) * sh / 2, py + Math.cos(ang) * sh / 2, 0, { rz: -ang });
        px += Math.sin(ang) * sh; py += Math.cos(ang) * sh;
      }
      const crown = grp(p, px, py, 0); crown.userData.dyn = true;
      const n = 7, ph = rand() * TAU;
      for (let i = 0; i < n; i++) { const f = grp(crown, 0, 0, 0, i / n * TAU + ph); add(f, new T.ConeGeometry(0.3, 1.9, 4), i % 2 ? C.leaf : C.leaf2, 0.9, -0.2, 0, { rz: -Math.PI / 2 - 0.42 - rand() * 0.15, s: [0.22, 1, 1] }); }
      for (let i = 0; i < 3; i++) ball(crown, 0.1, '#6B4A2A', Math.cos(i * 2.1) * 0.14, -0.12, Math.sin(i * 2.1) * 0.14);
      anims.push(t => { crown.rotation.z = Math.sin(t * 1.1 + ph) * 0.05; crown.rotation.x = Math.cos(t * 0.9 + ph) * 0.04; });
    }
    function smoke(g, x, y, z) {
      const puffs = []; for (let i = 0; i < 3; i++) { const m = new T.Mesh(new T.IcosahedronGeometry(0.14, 0), new T.MeshStandardMaterial({ color: '#F4F2EE', flatShading: true, transparent: true, opacity: 0.7, depthWrite: false })); m.userData.keep = true; m.position.set(x, y, z); g.add(m); puffs.push(m); }
      anims.push(t => puffs.forEach((m, i) => { const k = (t * 0.32 + i / 3) % 1; m.position.set(x + k * 0.35, y + k * 1.3, z - k * 0.1); m.scale.setScalar(0.6 + k * 1.6); m.material.opacity = 0.65 * (1 - k); }));
    }
    function star(g, x, y, z, s, c) { const sh = new T.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.07 * s : 0.17 * s, a = i / 10 * TAU; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(r, 0); } const geo = new T.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); add(g, geo, c || C.coral, x, y, z, { ry: rand() * TAU, noCast: true }); }

    /* ---------- merge static meshes per material ---------- */
    const tmpM = new T.Matrix4(), inv = new T.Matrix4();
    function bake(rootG) {
      rootG.updateMatrixWorld(true); inv.copy(rootG.matrixWorld).invert();
      const byMat = new Map(), dyn = [], dead = [];
      (function walk(n) { n.children.forEach(ch => { if (ch.userData.dyn) { dyn.push(ch); return; } if (ch.isMesh && !ch.userData.keep) { dead.push(ch); let a = byMat.get(ch.material); if (!a) byMat.set(ch.material, (a = [])); let gg = ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone(); tmpM.multiplyMatrices(inv, ch.matrixWorld); gg.applyMatrix4(tmpM); ['uv1', 'uv2', 'color'].forEach(k => gg.deleteAttribute(k)); a.push(gg); } walk(ch); }); })(rootG);
      dead.forEach(m => { m.parent.remove(m); m.geometry.dispose(); });
      byMat.forEach((list, m) => { const merged = T.mergeGeometries(list, false); list.forEach(x => x.dispose()); if (!merged) return; const mesh = new T.Mesh(merged, m); mesh.castShadow = true; mesh.receiveShadow = true; rootG.add(mesh); geos.push(merged); });
      prune(rootG); dyn.forEach(bake);
    }
    function prune(n) { n.children.slice().forEach(ch => { prune(ch); if (ch.isGroup && !ch.children.length && !ch.userData.dyn) n.remove(ch); }); }

    /* ---------- environment ---------- */
    let anims = [], lights = [];
    const env = new T.Group(); scene.add(env);
    const uTime = { value: 0 };
    function shaped(geo, fn) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (Math.abs(x) + Math.abs(z) < 1e-6) continue; const f = fn(Math.atan2(z, x)); p.setX(i, x * f); p.setZ(i, z * f); } geo.computeVertexNormals(); return geo; }
    // ocean
    const oceanGeo = new T.PlaneGeometry(190, 190, 96, 96); oceanGeo.rotateX(-Math.PI / 2);
    const waterMat = new T.MeshStandardMaterial({ color: C.water, flatShading: true, roughness: 0.5, metalness: 0.02, transparent: true, opacity: 0.8 });
    waterMat.onBeforeCompile = sh => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wpos = modelMatrix * vec4(transformed, 1.0);
        float dd = length(wpos.xz);
        float wv = sin(wpos.x * 0.42 + uTime * 1.1) * 0.13 + cos(wpos.z * 0.36 + uTime * 0.85) * 0.13 + sin((wpos.x + wpos.z) * 0.9 + uTime * 1.7) * 0.05;
        transformed.y += wv * (0.25 + 0.75 * smoothstep(11.0, 18.0, dd));`);
    };
    const ocean = new T.Mesh(oceanGeo, waterMat); ocean.receiveShadow = true; ocean.userData.keep = true; scene.add(ocean); geos.push(oceanGeo);
    // underwater shelf, beach, grass
    add(env, shaped(new T.CylinderGeometry(BEACH + 1.0, BEACH + 4.2, 1.2, 64, 1), shapeR), C.shallow, 0, -0.85, 0, { noCast: true });
    add(env, shaped(new T.CylinderGeometry(BEACH, BEACH + 0.9, 1.2, 64, 1), shapeR), C.sand, 0, SY - 0.6, 0);
    add(env, shaped(new T.CylinderGeometry(GRASS, GRASS + 0.35, 0.42, 64, 1), grassR), C.grass, 0, GY - 0.21, 0);
    add(env, shaped(new T.CylinderGeometry(GRASS + 0.4, GRASS + 0.6, 0.12, 64, 1), grassR), C.sandDeep, 0, SY + 0.02, 0, { noCast: true });
    // foam (kept separate so it can breathe)
    const foamMat = new T.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.55, depthWrite: false });
    const foamGeo = shaped(new T.RingGeometry(BEACH + 0.35, BEACH + 0.95, 96, 1).rotateX(-Math.PI / 2), shapeR);
    const foam = new T.Mesh(foamGeo, foamMat); foam.position.y = 0.06; foam.userData.keep = true; scene.add(foam); geos.push(foamGeo);
    const foam2 = new T.Mesh(foamGeo, new T.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.25, depthWrite: false })); foam2.position.y = 0.05; foam2.userData.keep = true; scene.add(foam2);
    anims.push(t => { const k = (Math.sin(t * 0.9) + 1) / 2; foam.scale.setScalar(1 + k * 0.025); foamMat.opacity = 0.35 + k * 0.3; const k2 = (t * 0.25) % 1; foam2.scale.setScalar(1.02 + k2 * 0.09); foam2.material.opacity = 0.3 * (1 - k2); });
    // grass tufts and flowers around the meadow
    for (let i = 0; i < 70; i++) { const a = rand() * TAU, r = (0.25 + 0.7 * Math.sqrt(rand())) * GRASS * grassR(a) * 0.95, x = Math.cos(a) * r, z = Math.sin(a) * r; if (nearPlot(x, z, 1.5) || Math.hypot(x - 0.1, z - 0.5) < 1.3) continue; i % 3 ? cone(env, 0.07, 0.24, 3, i % 2 ? C.grassDark : C.leaf2, x, GY, z, { ry: rand() * 3, noCast: true }) : ball(env, 0.06, [C.coral, C.sun, C.white][i % 3], x, GY + 0.05, z, 0, { noCast: true }); }
    // trees and bushes on the meadow
    [[-1.9, -6.2, 1.1, 0], [2.6, -6.0, 1.0, 1], [-6.2, -0.5, 1.15, 1], [6.3, -0.4, 0.95, 0], [-2.7, 4.6, 0.9, 1], [4.6, 4.7, 0.85, 0], [-5.4, 3.4, 0.8, 0], [0.9, -6.9, 0.8, 0], [-0.9, -6.6, 0.75, 1]].forEach(([x, z, s, r]) => { const t = tree(env, x, z, s, r); t.position.y = GY; });
    [[-0.6, 3.4], [2.2, 4.4], [-4.9, 0.0], [5.8, 1.6], [-3.2, -5.4], [3.4, -2.2], [-2.2, -1.6]].forEach(([x, z], i) => { const g = grp(env, x, GY, z); bush(g, 0, 0, 0.8 + (i % 3) * 0.15, i % 2 ? C.leaf : C.leaf2); });
    // pond with stones and lily pads
    (function () { const g = grp(env, 0.1, GY, 0.5); add(g, shaped(new T.CylinderGeometry(0.95, 0.95, 0.06, 20), a => 1 + 0.08 * Math.sin(3 * a)), C.water, 0, 0.0, 0, { noCast: true }); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; ball(g, 0.13 + (i % 3) * 0.03, i % 2 ? C.stone : C.rock2, Math.cos(a) * 1.05, 0.04, Math.sin(a) * 1.05, 0, { s: [1, 0.6, 1] }); } [[0.3, 0.2], [-0.35, -0.1], [0.05, -0.4]].forEach(([x, z]) => cyl(g, 0.16, 0.16, 0.02, 7, C.leaf2, x, 0.04, z, { noCast: true })); ball(g, 0.05, '#F29BB0', 0.3, 0.09, 0.2, 0, { noCast: true }); })();
    // stepping stones
    function stones(x1, z1, x2, z2, n) { for (let i = 1; i < n; i++) { const t = i / n, x = x1 + (x2 - x1) * t + (rand() - 0.5) * 0.25, z = z1 + (z2 - z1) * t + (rand() - 0.5) * 0.25; if (nearPlot(x, z, 1.35) || Math.hypot(x - 0.1, z - 0.5) < 1.3) continue; const r = Math.hypot(x, z), onSand = r > GRASS * grassR(Math.atan2(z, x)) - 0.2; cyl(env, 0.2 + rand() * 0.06, 0.24, 0.05, 7, onSand ? C.sandDeep : C.stone, x, onSand ? SY : GY, z, { ry: rand() * 3, noCast: true }); } }
    stones(PLOTS.harbor.x, PLOTS.harbor.z, 0.1, 0.5, 11);
    ['home', 'library', 'cafe', 'mill', 'lighthouse'].forEach(id => stones(0.1, 0.5, PLOTS[id].x, PLOTS[id].z, 5));
    // palms, rocks and beach details
    [18, 42, 108, 134, 160, 192, 226, 252, 286, 338].forEach((deg, i) => { const a = deg * Math.PI / 180, r = (BEACH * shapeR(a) + GRASS * grassR(a)) / 2 + 0.2; palm(env, Math.cos(a) * r, SY, Math.sin(a) * r, 2.3 + (i % 3) * 0.35, 0.35 + (i % 2) * 0.15, -a + Math.PI); });
    for (let i = 0; i < 16; i++) { const a = rand() * TAU, r = BEACH * shapeR(a) + 0.2 + rand() * 0.9; if (Math.abs(a - PLOTS.harbor.a) < 0.3) continue; ball(env, 0.25 + rand() * 0.4, i % 2 ? C.rock : C.rock2, Math.cos(a) * r, 0.05, Math.sin(a) * r, 0, { s: [1, 0.7, 1], ry: rand() * 3 }); }
    (function () { const a = 214 * Math.PI / 180, r = BEACH * shapeR(a) - 1.2, g = grp(env, Math.cos(a) * r, SY, Math.sin(a) * r, 0.7); box(g, 0.6, 0.32, 0.4, C.woodDark, 0, 0, 0); box(g, 0.62, 0.05, 0.42, C.sun, 0, 0.32, 0); add(g, new T.CylinderGeometry(0.2, 0.2, 0.6, 8, 1, false, 0, Math.PI), C.wood, 0, 0.34, 0, { rz: Math.PI / 2 }); box(g, 0.1, 0.12, 0.03, C.sun, 0, 0.26, 0.21); })();
    [[150, -1.0], [300, -0.9], [40, -0.8]].forEach(([deg, d]) => { const a = deg * Math.PI / 180, r = BEACH * shapeR(a) + d; star(env, Math.cos(a) * r, SY + 0.01, Math.sin(a) * r, 1, deg === 300 ? C.sun : C.coral); });
    // clouds
    const clouds = [];
    for (let i = 0; i < 5; i++) { const g = grp(scene, 0, 0, 0); g.userData.dyn = true; const n = 3 + (i % 3); const cm = new T.MeshStandardMaterial({ color: '#FFFFFF', flatShading: true, roughness: 1, transparent: true, opacity: 0.95, emissive: '#FFFFFF', emissiveIntensity: 0.25 }); for (let k = 0; k < n; k++) ball(g, 0.9 + rand() * 0.8, cm, k * 1.1 - n * 0.55, rand() * 0.4, (rand() - 0.5) * 0.8, 1, { noCast: true }); clouds.push({ g, cm, a: i / 5 * TAU + rand(), r: 17 + rand() * 9, y: 9 + rand() * 4, s: 0.015 + rand() * 0.01 }); }
    anims.push((t) => { const ca = Math.atan2(camera.position.z, camera.position.x); clouds.forEach(c => { const a = c.a + t * c.s; c.g.position.set(Math.cos(a) * c.r, c.y, Math.sin(a) * c.r); c.g.rotation.y = -a; const d = Math.abs(((a - ca + Math.PI) % TAU + TAU) % TAU - Math.PI); c.cm.opacity = 0.95 * Math.min(1, Math.max(0, (d - 0.7) / 0.6)); c.g.visible = c.cm.opacity > 0.02; }); });
    // boats sailing around
    const sailers = [{ r: 19, s: 0.05, a: 0.4, c: C.white }, { r: 25, s: -0.035, a: 3.2, c: C.wood }].map(b => { const g = grp(scene, 0, 0, 0); g.userData.dyn = true; const bt = boat(g, 1.9, true, b.c); bt.rotation.y = b.s > 0 ? -Math.PI / 2 : Math.PI / 2; return Object.assign(b, { g }); });
    anims.push(t => sailers.forEach(b => { const a = b.a + t * b.s; b.g.position.set(Math.cos(a) * b.r, 0.05 + Math.sin(t * 1.6 + b.a) * 0.08, Math.sin(a) * b.r); b.g.rotation.y = -a; b.g.rotation.z = Math.sin(t * 1.3 + b.a) * 0.05; }));
    // gulls
    const gulls = [0, 1, 2, 3].map(i => { const g = grp(scene, 0, 0, 0); g.userData.dyn = true; const l = grp(g, 0, 0, 0), r = grp(g, 0, 0, 0); l.userData.dyn = r.userData.dyn = true; box(l, 0.5, 0.03, 0.12, C.white, -0.25, 0, 0, { noCast: true }); box(r, 0.5, 0.03, 0.12, C.white, 0.25, 0, 0, { noCast: true }); box(g, 0.08, 0.06, 0.26, '#E9E4DA', 0, -0.03, 0, { noCast: true }); return { g, l, r, a: i * 1.6, rr: 7 + i * 2.2, y: 6 + i * 0.7, s: 0.22 + i * 0.04 }; });
    anims.push(t => gulls.forEach(q => { const a = q.a + t * q.s; q.g.position.set(Math.cos(a) * q.rr, q.y + Math.sin(t + q.a) * 0.4, Math.sin(a) * q.rr); q.g.rotation.y = -a; const f = Math.sin(t * 6 + q.a) * 0.35; q.l.rotation.z = f; q.r.rotation.z = -f; }));
    // stars and moon
    const starGeo = new T.BufferGeometry(); const sp = [];
    for (let i = 0; i < 260; i++) { const a = rand() * TAU, e = 0.12 + rand() * 1.2, R = 160; sp.push(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R); }
    starGeo.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); geos.push(starGeo);
    const stars = new T.Points(starGeo, new T.PointsMaterial({ color: '#FFFFFF', size: 2.4, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.9 })); scene.add(stars);
    const moon = new T.Mesh(new T.SphereGeometry(4, 20, 14), new T.MeshBasicMaterial({ color: '#FFF4D6', fog: false })); moon.position.set(-60, 55, -110); scene.add(moon); geos.push(moon.geometry);
    bake(env); clouds.forEach(c => bake(c.g)); sailers.forEach(b => bake(b.g)); gulls.forEach(q => bake(q.g));
    const envAnims = anims; anims = [];

    /* ---------- lights ---------- */
    const hemi = new T.HemisphereLight('#EAF6FF', '#E6D2A4', 1.7); scene.add(hemi);
    const sun = new T.DirectionalLight('#FFF0D2', 2.5); sun.position.set(14, 24, 12); sun.castShadow = true;
    const sc = sun.shadow.camera; sc.left = -15; sc.right = 15; sc.top = 15; sc.bottom = -15; sc.near = 1; sc.far = 70;
    sun.shadow.mapSize.set(compact ? 1024 : 2048, compact ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
    scene.add(sun, sun.target);
    const fill = new T.DirectionalLight('#BFE3FF', 0.5); fill.position.set(-12, 8, -10); scene.add(fill);

    /* ---------- buildings ---------- */
    const B = {};
    B.home = (g, s) => {
      if (s === 1) {
        [[-0.55, -0.42], [0.55, -0.42], [-0.55, 0.42], [0.55, 0.42]].forEach(([x, z]) => cyl(g, 0.06, 0.06, 0.35, 5, C.woodDark, x, 0, z));
        box(g, 1.45, 0.1, 1.2, C.wood, 0, 0.32, 0); box(g, 1.1, 0.8, 0.9, C.woodLight, 0, 0.42, 0);
        cone(g, 1.08, 0.85, 4, C.thatch, 0, 1.2, 0, { ry: Math.PI / 4 }); cone(g, 0.5, 0.4, 4, '#D4A650', 0, 1.78, 0, { ry: Math.PI / 4 });
        box(g, 0.3, 0.52, 0.05, C.woodDark, 0, 0.42, 0.46); win(g, 0.55, 0.98, 0, Math.PI / 2);
        for (let i = 0; i < 3; i++) box(g, 0.4, 0.05, 0.14, C.wood, 0, 0.1 * i, 0.68 + (2 - i) * 0.12);
        box(g, 0.05, 0.6, 0.05, C.woodDark, -0.8, 0, 0.9); box(g, 0.32, 0.22, 0.04, C.cream, -0.8, 0.45, 0.92);
        return;
      }
      const big = s >= 5;
      house(g, { w: big ? 2.6 : 2.0, d: big ? 1.9 : 1.6, h: s >= 3 ? (big ? 2.5 : 2.2) : 1.25, floors: s >= 3 ? 2 : 1, roof: s >= 3 ? C.pine : C.coral, rh: s >= 3 ? 1.0 : 0.85, chimney: true });
      if (s >= 3) { box(g, 0.9, 0.06, 0.55, C.pine, 0, 0.95, (big ? 1.9 : 1.6) / 2 + 0.28); [[-0.4], [0.4]].forEach(([x]) => cyl(g, 0.035, 0.035, 0.85, 5, C.cream, x, 0.12, (big ? 1.9 : 1.6) / 2 + 0.5)); box(g, 1.0, 0.12, 0.7, C.wood, 0, 0, (big ? 1.9 : 1.6) / 2 + 0.3); }
      if (s >= 4) { house(g, { x: big ? 2.0 : 1.75, z: 0.2, w: 1.2, d: 1.2, h: 1.1, roof: C.coral, rh: 0.6, door: false }); fence(g, [[-1.6, 1.4], [-1.6, 2.1], [1.6, 2.1], [1.6, 1.6]], C.cream); flowers(g, -1.1, 1.75, 0.35, 10); flowers(g, 1.05, 1.8, 0.3, 8); fruitTree(g, -1.75, -0.9, 0.75); }
      else { box(g, 0.5, 0.18, 0.18, C.woodDark, -0.6, 0.14, 0.95); flowers(g, -0.6, 0.95, 0.15, 4); }
      if (big) {
        const tw = grp(g, -1.55, 0, 0.55); cyl(tw, 0.55, 0.6, 3.3, 10, C.wall, 0, 0, 0); cone(tw, 0.75, 1.2, 10, C.pine, 0, 3.3, 0); win(tw, 0, 1.4, 0.57, 0); win(tw, 0, 2.5, 0.57, 0); cyl(tw, 0.02, 0.02, 0.7, 4, C.woodDark, 0, 4.4, 0); box(tw, 0.36, 0.22, 0.02, C.sun, 0.19, 4.85, 0, { noCast: true });
        box(g, 1.1, 0.06, 0.4, C.cream, 0.0, 1.45, 1.15); fence(g, [[-0.55, 1.33], [0.55, 1.33]], C.cream);
        lamp(g, -0.75, 1.6, 0.9); lamp(g, 0.75, 1.6, 0.9);
      }
    };
    B.lighthouse = (g, s) => {
      [[0.9, 0.2, 0.55], [-0.8, 0.5, 0.45], [0.3, -0.9, 0.5], [-0.5, -0.7, 0.4], [1.0, -0.5, 0.35]].forEach(([x, z, r], i) => ball(g, r, i % 2 ? C.rock : C.rock2, x, 0.12, z, 0, { s: [1, 0.75, 1], ry: i }));
      cyl(g, 0.95, 1.05, 0.45, 10, C.stoneDark, 0, 0, 0); cyl(g, 0.98, 0.98, 0.06, 10, C.stone, 0, 0.45, 0);
      if (s === 1) { crate(g, 0.35, 0.3, 1); crate(g, -0.3, 0.1, 0.8); barrel(g, 0.1, -0.35); box(g, 0.05, 0.7, 0.05, C.woodDark, -0.55, 0.5, 0.45); box(g, 0.34, 0.2, 0.03, C.cream, -0.55, 0.95, 0.47); return; }
      const th = s >= 3 ? 3.3 : 2.1, y0 = 0.5;
      cyl(g, 0.48, 0.72, th, 12, C.white, 0, y0, 0);
      if (s >= 3) [0.25, 0.55, 0.85].forEach(f => { const r = 0.72 - (0.72 - 0.48) * f; cyl(g, r + 0.02, r + 0.035, 0.36, 12, C.coral, 0, y0 + th * f - 0.18, 0); });
      box(g, 0.34, 0.6, 0.06, C.pineDark, 0, y0, 0.7, { rx: -0.07 }); win(g, 0, y0 + th * 0.45, 0.62, 0); win(g, 0, y0 + th * 0.7, 0.56, 0);
      const top = y0 + th;
      if (s === 2) { cone(g, 0.58, 0.5, 12, C.coral, 0, top, 0); return; }
      cyl(g, 0.72, 0.72, 0.1, 12, C.pineDark, 0, top, 0);
      if (s >= 4) {
        for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; cyl(g, 0.018, 0.018, 0.3, 4, C.pineDark, Math.cos(a) * 0.66, top + 0.1, Math.sin(a) * 0.66); }
        add(g, new T.TorusGeometry(0.66, 0.025, 4, 24), C.pineDark, 0, top + 0.4, 0, { rx: Math.PI / 2 });
        add(g, new T.CylinderGeometry(0.42, 0.42, 0.62, 10), glassMat, 0, top + 0.41, 0, { keep: true, noCast: true });
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; box(g, 0.04, 0.62, 0.04, C.pineDark, Math.cos(a) * 0.42, top + 0.1, Math.sin(a) * 0.42); }
        add(g, new T.SphereGeometry(0.5, 12, 6, 0, TAU, 0, Math.PI / 2), C.coral, 0, top + 0.72, 0); ball(g, 0.09, C.sun, 0, top + 1.28, 0); cyl(g, 0.02, 0.02, 0.2, 4, C.pineDark, 0, top + 1.04, 0);
        lights.push([g, 0, top + 0.41, 0, 2.2]);
      } else { cyl(g, 0.4, 0.4, 0.5, 10, C.stone, 0, top + 0.1, 0); cone(g, 0.55, 0.45, 10, C.coral, 0, top + 0.6, 0); }
      if (s >= 5) {
        house(g, { x: -1.6, z: 0.5, w: 1.1, d: 1.0, h: 0.9, roof: C.coral, rh: 0.55, ry: 0.5, base: 0 });
        const beam = grp(g, 0, top + 0.41, 0); beam.userData.dyn = true;
        const bm = new T.MeshBasicMaterial({ color: '#FFE7A0', transparent: true, opacity: 0.12, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false });
        beamMats.push(bm);
        [0, Math.PI].forEach(r => { const geo = new T.ConeGeometry(1.4, 10, 16, 1, true); geo.translate(0, -5, 0); geo.rotateZ(Math.PI / 2); const m = new T.Mesh(geo, bm); m.rotation.y = r; m.visible = night; m.userData.keep = true; m.castShadow = false; m.receiveShadow = false; beam.add(m); });
        anims.push(t => { beam.rotation.y = t * 0.6; });
      }
    };
    B.library = (g, s) => {
      if (s === 1) {
        box(g, 1.1, 0.45, 0.6, C.wood, 0, 0.22, 0); [-0.42, 0.42].forEach(x => add(g, new T.CylinderGeometry(0.2, 0.2, 0.06, 10), C.woodDark, x, 0.2, 0.33, { rx: Math.PI / 2 }));
        const bc = [C.coral, C.pine, C.sun, C.roofBlue, '#B9A3E3', C.cream, C.coral, C.pine];
        bc.forEach((c, i) => box(g, 0.1, 0.24 + (i % 3) * 0.04, 0.34, c, -0.42 + i * 0.12, 0.67, 0, { rz: i === 7 ? 0.3 : 0 }));
        cyl(g, 0.025, 0.025, 1.4, 5, C.white, 0.48, 0.2, -0.2); cone(g, 0.85, 0.35, 8, C.sun, 0.48, 1.55, -0.2); box(g, 0.05, 0.55, 0.05, C.woodDark, -0.75, 0, 0.6); box(g, 0.34, 0.24, 0.03, C.cream, -0.75, 0.4, 0.62);
        return;
      }
      if (s === 2) {
        house(g, { w: 1.7, d: 1.4, h: 1.15, wall: '#EADBC0', roof: C.pine, rh: 0.75 });
        box(g, 0.9, 0.06, 0.32, C.wood, 1.35, 0.35, 0.6); [[1.0], [1.7]].forEach(([x]) => box(g, 0.06, 0.35, 0.3, C.woodDark, x, 0, 0.6));
        [C.coral, C.sun, C.roofBlue].forEach((c, i) => box(g, 0.3, 0.08, 0.22, c, -1.25, i * 0.08, 0.6, { ry: i * 0.3 }));
        return;
      }
      const w = s >= 5 ? 2.6 : 2.5, d = 1.8, h = 1.45;
      box(g, w + 0.6, 0.12, d + 0.9, C.stone, 0, 0, 0.2); box(g, w + 0.3, 0.12, d + 0.6, C.stoneDark, 0, 0.12, 0.15);
      box(g, w, h, d, '#EFE7D6', 0, 0.24, 0);
      const pz = d / 2 + 0.32; for (let i = 0; i < 4; i++) cyl(g, 0.1, 0.12, h, 8, C.white, -w * 0.38 + i * w * 0.253, 0.24, pz);
      box(g, w + 0.2, 0.14, 0.75, C.white, 0, 0.24 + h, pz - 0.18);
      gable(g, w + 0.3, d + 1.0, 0.65, C.pine, 0, 0.38 + h, 0.25);
      box(g, 0.44, 0.8, 0.06, C.woodDark, 0, 0.24, d / 2 + 0.01); [-0.8, 0.8].forEach(x => win(g, x, 1.2, d / 2 + 0.02, 0)); [-0.5, 0.5].forEach(z => { win(g, w / 2 + 0.02, 1.2, z, Math.PI / 2); win(g, -w / 2 - 0.02, 1.2, z, -Math.PI / 2); });
      if (s >= 4) { cyl(g, 0.62, 0.66, 0.4, 14, '#EFE7D6', 0, 0.9 + h, -0.25); add(g, new T.SphereGeometry(0.66, 16, 8, 0, TAU, 0, Math.PI / 2), C.roofBlue, 0, 1.3 + h, -0.25); cyl(g, 0.1, 0.12, 0.25, 6, C.white, 0, 1.92 + h, -0.25); ball(g, 0.1, C.sun, 0, 2.25 + h, -0.25); }
      if (s >= 5) {
        [-1, 1].forEach(sg => { house(g, { x: sg * (w / 2 + 0.6), z: -0.15, w: 1.0, d: 1.4, h: 1.0, wall: '#EFE7D6', roof: C.pine, rh: 0.5, door: false }); box(g, 0.1, 0.55, 0.02, sg > 0 ? C.coral : C.sun, sg * 0.62, 0.95, pz + 0.12, { noCast: true }); });
        lamp(g, -1.4, 1.65, 1.0); lamp(g, 1.4, 1.65, 1.0); bush(g, -1.95, 1.2, 0.7); bush(g, 1.95, 1.2, 0.7);
        const st = grp(g, 0, 0, 1.75); box(st, 0.4, 0.3, 0.4, C.stone, 0, 0, 0); ball(st, 0.2, C.stoneDark, 0, 0.5, 0, 1); box(st, 0.3, 0.06, 0.2, C.coral, 0, 0.72, 0);
      }
    };
    B.cafe = (g, s) => {
      if (s === 1) {
        box(g, 0.95, 0.55, 0.55, C.coral, 0, 0.22, 0); [-0.35, 0.35].forEach(x => add(g, new T.CylinderGeometry(0.2, 0.2, 0.06, 10), C.woodDark, x, 0.2, 0.3, { rx: Math.PI / 2 }));
        [[-0.42, -0.22], [0.42, -0.22], [-0.42, 0.22], [0.42, 0.22]].forEach(([x, z]) => cyl(g, 0.02, 0.02, 0.6, 4, C.white, x, 0.77, z));
        stripes(g, 1.05, 0.7, 6, 1.37, 0, 0, 0, C.cream, C.coral);
        ball(g, 0.13, C.white, -0.15, 0.85, 0, 1); cyl(g, 0.03, 0.02, 0.18, 5, C.white, 0.0, 0.83, 0, { rz: -0.9 }); [0.15, 0.3].forEach(x => cyl(g, 0.05, 0.04, 0.09, 8, C.sun, x, 0.77, 0.1));
        table(g, 0.9, 0.8, null);
        return;
      }
      if (s === 2) {
        box(g, 1.6, 0.7, 0.65, C.wood, 0, 0, 0); box(g, 1.7, 0.06, 0.75, C.woodLight, 0, 0.7, 0);
        [[-0.75, -0.3], [0.75, -0.3], [-0.75, 0.3], [0.75, 0.3]].forEach(([x, z]) => cyl(g, 0.03, 0.03, 1.5, 4, C.woodDark, x, 0, z));
        stripes(g, 1.75, 1.0, 7, 1.45, 0, 0.12, -0.18, C.cream, C.coral);
        [[C.coral, -0.5], [C.sun, 0], ['#7BB55A', 0.5]].forEach(([c, x]) => crate(g, x, 0.62, 0.9, c));
        barrel(g, 1.05, 0.2); crate(g, -1.05, 0.1, 1, C.coral);
        return;
      }
      house(g, { w: 2.0, d: 1.6, h: s >= 5 ? 2.3 : 1.3, floors: s >= 5 ? 2 : 1, wall: C.wall2, roof: C.coral, rh: 0.75 });
      stripes(g, 2.0, 0.75, 8, 1.15, 0, 1.08, -0.42, C.cream, C.pine);
      const sign = grp(g, 0, (s >= 5 ? 2.3 : 1.3) + 0.9, 0.2); cyl(sign, 0.25, 0.2, 0.32, 10, C.white, 0, 0, 0); add(sign, new T.TorusGeometry(0.11, 0.04, 6, 10), C.white, 0.27, 0.16, 0); cyl(sign, 0.21, 0.21, 0.03, 10, C.woodDark, 0, 0.31, 0, { noCast: true });
      const tg = grp(g, 0, s >= 4 ? 0.12 : 0, 0);
      table(tg, -0.75, 1.55, C.sun); table(tg, 0.8, 1.55, C.cream);
      if (s >= 4) {
        box(g, 3.0, 0.12, 1.6, C.wood, 0, 0, 1.45);
        for (let i = 0; i < 7; i++) box(g, 0.05, 0.4, 0.05, C.woodDark, -1.45 + i * 0.48, 0.12, 2.22);
        box(g, 2.95, 0.05, 0.06, C.woodDark, 0, 0.5, 2.22);
        [-1.45, 1.45].forEach(x => cyl(g, 0.03, 0.03, 1.6, 5, C.pineDark, x, 0.12, 2.22));
        for (let i = 0; i <= 10; i++) { const t = i / 10, x = -1.45 + t * 2.9, y = 1.7 - Math.sin(t * Math.PI) * 0.3; ball(g, 0.05, lampMat, x, y, 2.22, 0, { noCast: true }); }
        lights.push([g, 0, 1.5, 2.2, 1.2]);
        bush(g, 1.75, 0.2, 0.6); bush(g, -1.75, 0.3, 0.6);
      }
      if (s >= 5) { box(g, 2.0, 0.08, 1.6, C.wood, 0, 2.44 + 0.75 - 0.02, 0, { noCast: true }); flowers(g, -1.15, -0.6, 0.18, 4); flowers(g, 1.15, -0.6, 0.18, 4); barrel(g, -1.2, 0.3, C.coral); lamp(g, 1.25, 0.6, 1.1); }
    };
    B.mill = (g, s) => {
      const gx = s >= 3 ? 1.15 : 0;
      for (let r = 0; r < 4; r++) { box(g, 0.26, 0.1, 1.5, C.dirt, gx - 0.6 + r * 0.4, 0, 0); for (let k = 0; k < 5; k++) cone(g, 0.07, 0.2, 4, r % 2 ? C.leaf2 : '#8FC46A', gx - 0.6 + r * 0.4, 0.1, -0.6 + k * 0.3, { noCast: true }); }
      if (s <= 2) { const sc2 = grp(g, -0.95, 0, 0.6); cyl(sc2, 0.03, 0.03, 0.9, 4, C.woodDark, 0, 0, 0); box(sc2, 0.6, 0.04, 0.04, C.woodDark, 0, 0.62, 0); box(sc2, 0.24, 0.3, 0.14, C.coral, 0, 0.45, 0); ball(sc2, 0.12, C.hay, 0, 0.88, 0); cone(sc2, 0.18, 0.18, 6, C.wood, 0, 0.96, 0); }
      if (s >= 2) { const w = grp(g, s >= 3 ? 1.2 : -1.0, 0, s >= 3 ? 1.35 : -0.6); cyl(w, 0.34, 0.36, 0.42, 10, C.stoneDark, 0, 0, 0); cyl(w, 0.27, 0.27, 0.02, 10, '#1F6E70', 0, 0.42, 0, { noCast: true }); [-0.3, 0.3].forEach(x => box(w, 0.05, 0.8, 0.05, C.woodDark, x, 0.4, 0)); gable(w, 0.75, 0.7, 0.3, C.coral, 0, 1.18, 0); box(w, 0.12, 0.13, 0.12, C.wood, 0.0, 0.75, 0); }
      if (s >= 3) {
        const th = s >= 4 ? 2.6 : 1.3, t = grp(g, -0.55, 0, -0.1);
        cyl(t, 0.6, 0.85, th, 8, '#EDE3CF', 0, 0, 0); box(t, 0.32, 0.6, 0.06, C.woodDark, 0, 0, 0.79, { rx: -0.09 });
        win(t, 0, th * 0.7, 0.66, 0);
        if (s === 3) { for (let i = 0; i < 4; i++) box(t, 0.12, 0.5 + i * 0.12, 0.12, C.wood, -0.3 + i * 0.2, th, -0.2); box(t, 0.9, 0.06, 0.06, C.woodDark, 0, th + 0.3, 0.3); }
        if (s >= 4) {
          cone(t, 0.75, 0.85, 8, C.woodDark, 0, th, 0); ball(t, 0.08, C.sun, 0, th + 0.9, 0);
          const hub = grp(t, 0, th + 0.1, 0.72); hub.userData.dyn = true;
          ball(hub, 0.13, C.woodDark, 0, 0, 0);
          for (let i = 0; i < 4; i++) { const arm = grp(hub, 0, 0, 0); arm.rotation.z = i * Math.PI / 2; box(arm, 0.07, 1.55, 0.05, C.woodDark, 0, 0.05, 0); box(arm, 0.34, 1.2, 0.02, C.cream, 0.21, 0.35, 0.03); for (let k = 0; k < 4; k++) box(arm, 0.36, 0.025, 0.04, C.woodDark, 0.21, 0.45 + k * 0.3, 0.035, { noCast: true }); }
          anims.push(tt => { hub.rotation.z = -tt * 0.9; });
        }
      }
      if (s >= 5) { [[-2.0, -1.2], [-1.9, 0.9], [2.1, -1.0], [0.2, -1.6]].forEach(([x, z], i) => fruitTree(g, x, z, 0.7 + (i % 2) * 0.12)); [[-1.0, 1.4], [-0.6, 1.6]].forEach(([x, z]) => add(g, new T.CylinderGeometry(0.22, 0.22, 0.4, 10), C.hay, x, 0.22, z, { rz: Math.PI / 2, ry: 0.4 })); }
    };
    B.harbor = (g, s) => {
      const water = -SY;
      if (s === 1) { const b = boat(g, 1.4, false, C.coral); b.position.set(-0.2, 0.1, 0.2); b.rotation.set(0, 0.6, 0.18); box(g, 1.1, 0.04, 0.08, C.wood, 0.4, 0.05, -0.2, { ry: 0.3, noCast: true }); box(g, 0.05, 0.6, 0.05, C.woodDark, 0.9, 0, -0.5); box(g, 0.32, 0.2, 0.03, C.cream, 0.9, 0.4, -0.48); return; }
      const len = s >= 4 ? 5.2 : 4.2;
      box(g, 1.25, 0.1, len, C.wood, 0, water + 0.62, len / 2 - 0.6);
      for (let i = 0; i < Math.round(len / 0.3); i++) box(g, 1.27, 0.02, 0.03, C.woodDark, 0, water + 0.72, -0.6 + i * 0.3, { noCast: true });
      for (let i = 0; i <= Math.round(len / 1.1); i++) [-0.6, 0.6].forEach(x => cyl(g, 0.07, 0.08, 1.5, 6, C.woodDark, x, water - 0.75, -0.4 + i * 1.1));
      const bob = (m, ph) => { m.userData.dyn = true; anims.push(t => { m.position.y = water + 0.05 + Math.sin(t * 1.5 + ph) * 0.06; m.rotation.z = Math.sin(t * 1.2 + ph) * 0.05; }); };
      const rb = grp(g, -1.2, water, 2.5, 0.0); boat(rb, 1.3, false, C.coral); rb.rotation.y = Math.PI / 2 + 0.1; bob(rb, 0);
      if (s >= 3) { const sb = grp(g, 1.35, water, len - 1.5); boat(sb, 2.0, true, C.white); sb.rotation.y = Math.PI / 2; bob(sb, 1.3); }
      if (s >= 4) {
        box(g, 2.6, 0.1, 1.1, C.wood, -0.7, water + 0.62, len - 0.4); for (let i = 0; i < 3; i++) cyl(g, 0.07, 0.08, 1.5, 6, C.woodDark, -1.85 + i * 1.0, water - 0.75, len + 0.05);
        const hut = grp(g, -1.5, water + 0.72, len - 0.45); house(hut, { w: 1.0, d: 0.8, h: 0.75, wall: C.cream, roof: C.pine, rh: 0.45, ry: Math.PI });
        const pz = grp(g, 0.35, water + 0.72, 0.5); barrel(pz, 0, 0); barrel(pz, 0.0, 0.42, C.coral); crate(pz, -0.1, 1.1, 1, C.sun); crate(pz, 0.0, 1.5, 0.8);
        cyl(g, 0.015, 0.015, 1.5, 4, C.woodDark, 0.55, water + 0.72, len - 0.1, { rx: 0.7 });
      }
      if (s >= 5) {
        for (let i = 0; i < 4; i++) { const lg = grp(g, i % 2 ? 0.6 : -0.6, water + 0.72, 0.4 + i * 1.05); lamp(lg, 0, 0, 0.85); }
        const b2 = grp(g, -2.0, water, 2.9); boat(b2, 1.7, true, C.wood); b2.rotation.y = -Math.PI / 2 + 0.2; bob(b2, 2.2);
        const buoy = grp(g, 1.8, water, 1.0); cyl(buoy, 0.22, 0.26, 0.3, 10, C.coral, 0, 0, 0); cyl(buoy, 0.15, 0.22, 0.25, 10, C.white, 0, 0.3, 0); ball(buoy, 0.07, lampMat, 0, 0.62, 0); bob(buoy, 0.7);
        const fl = grp(g, 0.6, water + 0.72, -0.5); cyl(fl, 0.025, 0.025, 1.9, 5, C.white, 0, 0, 0); box(fl, 0.5, 0.3, 0.02, C.pine, 0.26, 1.55, 0); ball(fl, 0.08, C.sun, 0.26, 1.7, 0.02, 0, { noCast: true });
      }
    };
    function emptyPlot(g, id) {
      if (id === 'harbor') { box(g, 0.05, 0.55, 0.05, C.woodDark, 0.4, 0, 0); box(g, 0.36, 0.22, 0.03, C.cream, 0.4, 0.4, 0.02); [[-0.4, 0.3], [-0.1, -0.4]].forEach(([x, z]) => cyl(g, 0.06, 0.07, 0.4, 5, C.woodDark, x, 0, z)); return; }
      cyl(g, 1.05, 1.1, 0.04, 14, C.dirt, 0, 0, 0, { noCast: true });
      [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]].forEach(([x, z]) => box(g, 0.06, 0.32, 0.06, C.woodLight, x, 0, z));
      box(g, 0.05, 0.55, 0.05, C.woodDark, 0, 0, 0.55); box(g, 0.4, 0.24, 0.03, C.cream, 0, 0.38, 0.57); for (let i = 0; i < 3; i++) ball(g, 0.1, i % 2 ? C.rock2 : C.stone, -0.3 + i * 0.3, 0.04, -0.2 + (i % 2) * 0.3, 0, { s: [1, 0.6, 1] });
    }

    const built = {}, bAnims = {}, bGroups = {}, bLights = {}, beamMats = [];
    const markers = {}, hits = [];
    const markTex = (() => { const c = doc.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#FFC548'; x.beginPath(); x.arc(64, 64, 54, 0, TAU); x.fill(); x.lineWidth = 8; x.strokeStyle = '#15241F'; x.stroke(); x.fillStyle = '#15241F'; x.beginPath(); x.moveTo(64, 30); x.lineTo(94, 64); x.lineTo(76, 64); x.lineTo(76, 96); x.lineTo(52, 96); x.lineTo(52, 64); x.lineTo(34, 64); x.closePath(); x.fill(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
    const markMat = new T.SpriteMaterial({ map: markTex, transparent: true, depthWrite: false });
    const hitMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
    const box3 = new T.Box3();
    Object.keys(PLOTS).forEach(id => {
      const p = PLOTS[id]; const h = new T.Mesh(new T.CylinderGeometry(id === 'harbor' ? 1.8 : 1.6, 1.6, 4.5, 10), hitMat);
      h.position.set(p.x, plotY(id) + 1.8, p.z); h.userData.id = id; scene.add(h); hits.push(h); geos.push(h.geometry);
      if (id === 'harbor') { const h2 = new T.Mesh(new T.BoxGeometry(2.2, 3, 5), hitMat); h2.position.set(p.x + Math.cos(p.a) * 2.6, 0.8, p.z + Math.sin(p.a) * 2.6); h2.rotation.y = p.ry; h2.userData.id = id; scene.add(h2); hits.push(h2); geos.push(h2.geometry); }
    });
    const selRing = new T.Mesh(new T.RingGeometry(1.5, 1.7, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#FFC548', transparent: true, opacity: 0.9, depthWrite: false }));
    selRing.visible = false; selRing.renderOrder = 2; scene.add(selRing); geos.push(selRing.geometry);

    function buildOne(id, s) {
      if (bGroups[id]) { scene.remove(bGroups[id]); disposeTree(bGroups[id]); }
      const p = PLOTS[id], g = new T.Group(); g.position.set(p.x, plotY(id), p.z);
      g.rotation.y = p.ry !== undefined ? p.ry : ({ lighthouse: -0.5, mill: 0.5, cafe: -0.25, home: 0.25 })[id] || 0;
      anims = []; lights = []; rand = mulberry32(id.length * 97 + s * 13);
      if (s > 0) B[id](g, s); else emptyPlot(g, id);
      scene.add(g); bake(g);
      bGroups[id] = g; built[id] = s; bAnims[id] = anims; anims = [];
      bLights[id] = lights.map(([lg, x, y, z, k]) => { const v = new T.Vector3(x, y, z); lg.updateMatrixWorld(true); lg.localToWorld(v); return { v, k: k || 0.8 }; }); lights = [];
      box3.setFromObject(g); g.userData.top = box3.max.y; g.userData.cx = id === 'harbor' ? (box3.min.x + box3.max.x) / 2 : p.x; g.userData.cz = id === 'harbor' ? (box3.min.z + box3.max.z) / 2 : p.z;
      return g;
    }
    function disposeTree(n) { n.traverse(m => { if (m.geometry && !geos.includes(m.geometry)) m.geometry.dispose(); if (m.material && m.material.isMaterial && ![...mats.values(), winMat, lampMat, glassMat, markMat].includes(m.material)) m.material.dispose(); }); }

    // point lights for night (a small pool, placed at the brightest lamps)
    const pool = [0, 1, 2, 3].map(() => { const l = new T.PointLight('#FFC56A', 0, 6, 1.6); scene.add(l); return l; });
    function placeLights() {
      const all = []; Object.keys(bLights).forEach(id => bLights[id].forEach(l => all.push(l)));
      all.sort((a, b) => b.k - a.k);
      pool.forEach((pl, i) => { const l = all[i]; if (l && night) { pl.position.copy(l.v); pl.intensity = 6 * l.k; } else pl.intensity = 0; });
    }

    /* ---------- day / night ---------- */
    let night = !!night0;
    function applyNight() {
      hemi.color.set(night ? '#6F8CC2' : '#EAF6FF'); hemi.groundColor.set(night ? '#27324B' : '#E6D2A4'); hemi.intensity = night ? 0.9 : 1.7;
      sun.color.set(night ? '#A9C2FF' : '#FFF0D2'); sun.intensity = night ? 0.75 : 2.5; sun.position.set(night ? -14 : 14, night ? 20 : 24, night ? -8 : 12);
      fill.intensity = night ? 0.15 : 0.5;
      winMat.emissiveIntensity = night ? 1.9 : 0.2; lampMat.emissiveIntensity = night ? 2.4 : 0.5; glassMat.emissiveIntensity = night ? 1.6 : 0.15;
      beamMats.forEach(m => (m.opacity = 0.3)); scene.traverse(o => { if (o.material && beamMats.includes(o.material)) o.visible = night; });
      waterMat.color.set(night ? '#1F5E73' : C.water);
      scene.fog.color.set(night ? '#22375A' : '#D3EEEA');
      stars.visible = night; moon.visible = night;
      renderer.toneMappingExposure = night ? 1.25 : 1.08;
      placeLights(); kick();
    }

    /* ---------- camera ---------- */
    const target = new T.Vector3(0, 1.2, 1.0), tgtGoal = target.clone();
    let yaw = 0.42, pitch = 0.74, zoom = compact ? 0.86 : 1, zoomGoal = zoom, yawVel = 0, W = 1, H = 1;
    function baseDist() {
      const a = W / H, tv = Math.tan(camera.fov * Math.PI / 360), th = tv * a;
      const Rh = 12.0, Rv = 12.0 * Math.sin(pitch) + 2.8;
      return Math.max(Rh / th, Rv / tv) * 0.98;
    }
    function placeCam() {
      const d = baseDist() * zoom;
      camera.position.set(target.x + d * Math.cos(pitch) * Math.sin(yaw), target.y + d * Math.sin(pitch), target.z + d * Math.cos(pitch) * Math.cos(yaw));
      camera.lookAt(target); camera.far = d + 220; camera.updateProjectionMatrix();
    }
    function resize() {
      const r = stageEl.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
      renderer.setSize(W, H, false); camera.aspect = W / H; placeCam(); kick();
    }
    let ro = null; if ('ResizeObserver' in root) { ro = new ResizeObserver(resize); ro.observe(stageEl); }

    /* ---------- tweens & effects ---------- */
    const tweens = [];
    const tween = (dur, fn, done) => tweens.push({ t0: performance.now(), dur, fn, done });
    const easeOutBack = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
    const ease = k => 1 - Math.pow(1 - k, 3);
    const sparkGeo = new T.OctahedronGeometry(0.09, 0); geos.push(sparkGeo);
    function burst(x, y, z, n, big) {
      if (RM) return;
      const m1 = new T.MeshBasicMaterial({ color: '#FFC548', transparent: true }), m2 = new T.MeshBasicMaterial({ color: '#FFFFFF', transparent: true });
      const parts = [];
      for (let i = 0; i < n; i++) { const m = new T.Mesh(sparkGeo, i % 3 ? m1 : m2); const a = Math.random() * TAU, sp = (big ? 2.4 : 1.6) * (0.5 + Math.random()); m.position.set(x, y, z); m.userData.v = new T.Vector3(Math.cos(a) * sp, 3 + Math.random() * 3, Math.sin(a) * sp); scene.add(m); parts.push(m); }
      const ring = new T.Mesh(new T.RingGeometry(0.6, 0.85, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.8, depthWrite: false })); ring.position.set(x, y + 0.05, z); scene.add(ring);
      let last = 0;
      tween(1500, k => { const dt = (k - last) * 1.5; last = k; parts.forEach(m => { m.userData.v.y -= 9.8 * dt; m.position.addScaledVector(m.userData.v, dt); m.rotation.x += dt * 6; m.rotation.y += dt * 4; }); m1.opacity = m2.opacity = 1 - k * k; ring.scale.setScalar(1 + k * 2.6); ring.material.opacity = 0.8 * (1 - k); },
        () => { parts.forEach(m => scene.remove(m)); scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); m1.dispose(); m2.dispose(); });
    }

    /* ---------- state ---------- */
    let state = null;
    function syncMarkers() {
      const L = I();
      Object.keys(PLOTS).forEach(id => {
        const can = o.interactive && L && state && L.canUpgrade(state, id).ok;
        if (can && !markers[id]) { const sp = new T.Sprite(markMat); sp.scale.set(0.85, 0.85, 0.85); scene.add(sp); markers[id] = sp; }
        if (!can && markers[id]) { scene.remove(markers[id]); delete markers[id]; }
        if (markers[id]) { const g = bGroups[id]; markers[id].position.set(g ? g.userData.cx : PLOTS[id].x, (g ? Math.min(g.userData.top, plotY(id) + 4.6) : plotY(id)) + 0.75, g ? g.userData.cz : PLOTS[id].z); markers[id].userData.y = markers[id].position.y; }
      });
    }
    function update(st, opt) {
      const L = I(); state = st;
      Object.keys(PLOTS).forEach(id => {
        const s = L && st ? L.stageOf(st, id) : (id === 'home' ? 1 : 0);
        if (built[id] === s) return;
        const grew = built[id] !== undefined && s > built[id];
        const g = buildOne(id, s);
        if (grew && opt.animate && !RM) {
          g.scale.setScalar(0.01);
          tween(900, k => g.scale.setScalar(Math.max(0.01, easeOutBack(k))), () => g.scale.setScalar(1));
          burst(g.position.x, g.position.y + 0.3, g.position.z, 30, true);
        }
      });
      syncMarkers(); placeLights();
      if (opt.focus) focus(opt.focus);
      kick();
    }
    let selected = null;
    function focus(id) {
      selected = id && PLOTS[id] ? id : null;
      if (!selected) { tgtGoal.set(0, 1.2, 1.0); zoomGoal = compact ? 0.86 : 1; selRing.visible = false; kick(); return; }
      const p = PLOTS[selected]; tgtGoal.set(p.x, plotY(selected) + 0.9, p.z); zoomGoal = 0.58;
      selRing.position.set(p.x, plotY(selected) + 0.04, p.z); selRing.visible = !!o.interactive;
      const diff = (((Math.atan2(p.x, p.z) - yaw + Math.PI) % TAU + TAU) % TAU - Math.PI) * 0.5;
      const y0 = yaw; tween(700, k => { yaw = y0 + diff * ease(k); }); kick();
    }

    /* ---------- input ---------- */
    const cvs = renderer.domElement, ray = new T.Raycaster(), ndc = new T.Vector2();
    let drag = null, lastInteract = 0;
    const hintEl = host.querySelector('.li-hint');
    function pick(cx, cy) {
      const r = cvs.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1);
      ray.setFromCamera(ndc, camera); const hit = ray.intersectObjects(hits, false)[0];
      return hit ? hit.object.userData.id : null;
    }
    function onDown(e) { if (e.button > 0) return; drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0, id: e.pointerId }; yawVel = 0; lastInteract = performance.now(); }
    function onMove(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 6 && !drag.cap) { drag.cap = true; try { cvs.setPointerCapture(e.pointerId); } catch { /* ignore */ } if (hintEl) hintEl.classList.add('off'); }
      if (!drag.cap) return;
      const k = 5.2 / Math.max(260, W); yaw -= dx * k; yawVel = -dx * k * 60; pitch = Math.min(1.15, Math.max(0.42, pitch + dy * k * 0.6)); lastInteract = performance.now(); kick();
    }
    function onUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const tap = drag.moved < 8 && performance.now() - drag.t < 500; drag = null;
      if (tap && o.interactive) { const id = pick(e.clientX, e.clientY); if (id) { focus(id); if (hintEl) hintEl.classList.add('off'); if (o.onSelect) o.onSelect(id); } else if (selected) focus(null); }
    }
    cvs.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp);
    function onKey(e) {
      if (e.target !== stageEl) return;
      const k = e.key; let used = true;
      if (k === 'ArrowLeft') turn(-0.35); else if (k === 'ArrowRight') turn(0.35);
      else if (k === 'ArrowUp') pitch = Math.min(1.15, pitch + 0.08); else if (k === 'ArrowDown') pitch = Math.max(0.42, pitch - 0.08);
      else if (k === '+' || k === '=') zoomGoal = Math.max(0.5, zoomGoal - 0.1); else if (k === '-' || k === '_') zoomGoal = Math.min(1.3, zoomGoal + 0.1);
      else if (k === 'Escape' && selected) focus(null);
      else used = false;
      if (used) { e.preventDefault(); lastInteract = performance.now(); kick(); }
    }
    if (o.interactive) stageEl.addEventListener('keydown', onKey);
    function turn(d) { const y0 = yaw; lastInteract = performance.now(); if (RM) { yaw += d; kick(); return; } tween(450, k => { yaw = y0 + d * ease(k); }); kick(); }

    /* ---------- loop ---------- */
    let raf = 0, visible = true, t0 = performance.now(), last = t0, docHidden = doc.hidden;
    const onVis = () => { docHidden = doc.hidden; kick(); };
    doc.addEventListener('visibilitychange', onVis);
    function kick() { if (!raf && visible && !docHidden) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0; const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const t = RM ? 0 : (now - t0) / 1000;
      for (let i = tweens.length - 1; i >= 0; i--) { const tw = tweens[i], k = Math.min(1, (now - tw.t0) / tw.dur); tw.fn(k); if (k >= 1) { tweens.splice(i, 1); if (tw.done) tw.done(); } }
      if (!drag && Math.abs(yawVel) > 0.001 && !RM) { yaw += yawVel * dt; yawVel *= Math.pow(0.04, dt); }
      if (o.autoRotate && !RM && !drag && now - lastInteract > 4000 && !selected) yaw += dt * 0.06;
      target.lerp(tgtGoal, RM ? 1 : 1 - Math.pow(0.002, dt)); zoom += (zoomGoal - zoom) * (RM ? 1 : 1 - Math.pow(0.002, dt));
      uTime.value = t;
      envAnims.forEach(f => f(t)); Object.keys(bAnims).forEach(id => bAnims[id].forEach(f => f(t))); Object.keys(markers).forEach((id, i) => { const m = markers[id]; m.position.y = m.userData.y + Math.sin(t * 2.4 + i) * 0.12; }); selRing.material.opacity = RM ? 0.9 : 0.55 + Math.sin(t * 3) * 0.35;
      placeCam(); renderer.render(scene, camera);
      const settling = target.distanceToSquared(tgtGoal) > 1e-4 || Math.abs(zoom - zoomGoal) > 1e-3 || Math.abs(yawVel) > 0.001;
      if (!RM || tweens.length || drag || settling) kick();
    }

    resize(); applyNight();
    update(o.state, { animate: false });

    return {
      update, focus, turn,
      celebrate(id) { const p = id && PLOTS[id]; if (p) burst(p.x, plotY(id) + 0.5, p.z, 26, false); else burst(0, GY + 0.5, 0.5, 34, true); kick(); },
      setNight(n) { night = !!n; applyNight(); },
      setVisible(v) { visible = !!v; if (visible) { last = performance.now(); kick(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; } },
      destroy() {
        if (raf) cancelAnimationFrame(raf); raf = 0; visible = false;
        if (ro) ro.disconnect(); doc.removeEventListener('visibilitychange', onVis);
        cvs.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp);
        stageEl.removeEventListener('keydown', onKey);
        scene.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) [].concat(m.material).forEach(x => x.dispose()); });
        geos.forEach(g => g.dispose()); markTex.dispose(); renderer.dispose(); try { renderer.forceContextLoss(); } catch { /* ignore */ }
        if (cvs.parentNode) cvs.parentNode.removeChild(cvs);
      },
    };

    function nearPlot(x, z, r) { return Object.keys(PLOTS).some(id => Math.hypot(PLOTS[id].x - x, PLOTS[id].z - z) < r + (id === 'harbor' ? 0.6 : 0.4)); }
  }

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  root.LumioIsland3D = { mount, levelFor, PLOTS, loadThree };
})(typeof window !== 'undefined' ? window : globalThis);
