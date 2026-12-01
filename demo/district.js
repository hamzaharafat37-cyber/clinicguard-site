// Lumio shared district: a small isometric island that grows with real focus time.
// Pure SVG, no images. LumioDistrict.svg(level) returns markup for levels 1+.
(function (root) {
  const U = 13;               // size of one grid unit in px
  const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
  const OX = 100, OY = 34;    // origin of the grid in the 200x150 viewBox
  const P = (x, y, z = 0) => [OX + (x - y) * U * C30, OY + (x + y) * U * S30 - z * U];
  const pts = a => a.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
  const poly = (a, fill, extra = '') => `<polygon points="${pts(a)}" fill="${fill}" ${extra}/>`;

  function box(x, y, w, d, h, c, z = 0) {
    const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const left = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    const right = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)];
    return poly(left, c.l) + poly(right, c.r) + poly(top, c.t);
  }
  function roof(x, y, w, d, z, h, c) { // gable roof along x
    const a = P(x, y, z), b = P(x + w, y, z), cc = P(x + w, y + d, z), dd = P(x, y + d, z);
    const r1 = P(x, y + d / 2, z + h), r2 = P(x + w, y + d / 2, z + h);
    return poly([dd, cc, r2, r1], c.l) + poly([b, cc, r2], c.r) + poly([a, b, r2, r1], c.t);
  }
  function windows(x, y, w, d, z, rows, col) {
    let s = '';
    for (let r = 0; r < rows; r++) for (let i = 0; i < Math.max(1, Math.floor(w)); i++) {
      const zz = z + 0.35 + r * 0.9, xx = x + 0.25 + i;
      s += poly([P(xx, y + d, zz), P(xx + 0.45, y + d, zz), P(xx + 0.45, y + d, zz + 0.45), P(xx, y + d, zz + 0.45)], col);
    }
    for (let r = 0; r < rows; r++) for (let i = 0; i < Math.max(1, Math.floor(d)); i++) {
      const zz = z + 0.35 + r * 0.9, yy = y + 0.25 + i;
      s += poly([P(x + w, yy, zz), P(x + w, yy + 0.45, zz), P(x + w, yy + 0.45, zz + 0.45), P(x + w, yy, zz + 0.45)], col, 'opacity=".85"');
    }
    return s;
  }
  function tree(x, y, s = 1, hue = 0) {
    const [tx, ty] = P(x, y, 0);
    const greens = [['#7fcf6a', '#5fb34f'], ['#9ad77a', '#6fbd57'], ['#66c08a', '#4ea472']][hue % 3];
    return `<g><rect x="${(tx - 1.6 * s).toFixed(1)}" y="${(ty - 9 * s).toFixed(1)}" width="${(3.2 * s).toFixed(1)}" height="${(9 * s).toFixed(1)}" rx="1" fill="#a8744f"/>` +
      `<circle cx="${tx.toFixed(1)}" cy="${(ty - 14 * s).toFixed(1)}" r="${(8 * s).toFixed(1)}" fill="${greens[1]}"/>` +
      `<circle cx="${(tx - 2 * s).toFixed(1)}" cy="${(ty - 16 * s).toFixed(1)}" r="${(5.5 * s).toFixed(1)}" fill="${greens[0]}"/></g>`;
  }
  function lamp(x, y, lit) {
    const [tx, ty] = P(x, y, 0);
    return `<g><rect x="${(tx - .8).toFixed(1)}" y="${(ty - 14).toFixed(1)}" width="1.6" height="14" fill="#5b5577"/>` +
      (lit ? `<circle cx="${tx.toFixed(1)}" cy="${(ty - 15).toFixed(1)}" r="7" fill="#ffe9a3" opacity=".45"/>` : '') +
      `<circle cx="${tx.toFixed(1)}" cy="${(ty - 15).toFixed(1)}" r="2.4" fill="#ffe08a"/></g>`;
  }
  function fountain(x, y) {
    return box(x, y, 1.4, 1.4, 0.3, { t: '#bfe3ff', l: '#c9c2df', r: '#b3abcc' }) +
      `<circle cx="${P(x + .7, y + .7, .6)[0].toFixed(1)}" cy="${P(x + .7, y + .7, .6)[1].toFixed(1)}" r="2.6" fill="#e8f6ff"/>`;
  }

  const WALL = { pink: { t: '#ffd9cf', l: '#ffc6b8', r: '#f4ab9b' }, peach: { t: '#ffe7c9', l: '#ffd7a8', r: '#f2bf86' },
    lav: { t: '#e6dcff', l: '#d4c6fb', r: '#b9a6f0' }, blue: { t: '#dcecff', l: '#c3dbfb', r: '#a5c3ef' } };
  const ROOF = { orange: { t: '#ff9f6b', l: '#ef7e4a', r: '#d9683a' }, purple: { t: '#a98bff', l: '#8a6be8', r: '#7454d2' }, teal: { t: '#7fd3c4', l: '#5dbfae', r: '#46a796' } };

  function svg(level = 1) {
    const L = Math.max(1, Math.min(8, level | 0));
    const items = []; // [sortKey, markup]
    const add = (k, m) => items.push([k, m]);
    // island
    let s = '<defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8eb8f"/><stop offset="1" stop-color="#8fd472"/></linearGradient></defs>';
    s += `<ellipse cx="100" cy="132" rx="78" ry="12" fill="#6b5fb0" opacity=".12"/>`;
    s += box(0.2, 0.2, 6.6, 6.6, 0.6, { t: '#c9a07a', l: '#b98a64', r: '#a77a56' }, -2.0);
    s += box(0, 0, 7, 7, 1.4, { t: 'url(#dg)', l: '#f4cfa6', r: '#e3b087' }, -1.4);
    s += poly([P(0, 7, -0.02), P(7, 7, -0.02), P(7, 7, -0.25), P(0, 7, -0.25)], '#7cc65e');
    s += poly([P(7, 0, -0.02), P(7, 7, -0.02), P(7, 7, -0.25), P(7, 0, -0.25)], '#6db352');
    // path
    s += poly([P(3, 0), P(4, 0), P(4, 3), P(7, 3), P(7, 4), P(3, 4)], '#f6e3c4');
    // buildings and objects by level
    add(2, box(0.5, 0.5, 2, 2, 1.6, WALL.pink) + windows(0.5, 0.5, 2, 2, 0, 1, '#7fb3f0') + roof(0.5, 0.5, 2, 2, 1.6, 1, ROOF.orange));
    add(1.5, tree(0.6, 3.6, 1, 0)); add(9, tree(5.6, 5.8, 1.05, 1)); add(4.5, tree(1.6, 5.6, .85, 2)); add(7, tree(5.8, 2.4, .8, 0));
    add(5.2, box(1.8, 4.4, 0.9, 0.35, 0.25, { t: '#c58a5e', l: '#a8744f', r: '#94643f' }));
    if (L >= 2) { add(7.5, box(4.6, 0.5, 2, 1.8, 1.3, WALL.peach) + windows(4.6, 0.5, 2, 1.8, 0, 1, '#7fb3f0') + roof(4.6, 0.5, 2, 1.8, 1.3, .9, ROOF.teal)); add(6, lamp(3, 3)); add(4, tree(0.5, 6.3, .7, 1)); }
    if (L >= 3) { add(9.5, box(4.4, 4.4, 2.2, 1.6, 2.5, WALL.lav) + windows(4.4, 4.4, 2.2, 1.6, 0, 2, '#fff4c2') + roof(4.4, 4.4, 2.2, 1.6, 2.5, 1, ROOF.purple)); add(5.5, tree(2.4, 2.8, .8, 1)); }
    if (L >= 4) { add(5, fountain(1.5, 4.3)); add(3, tree(3.2, 0.3, .85, 0)); add(10.5, tree(6.5, 4, .8, 2)); }
    if (L >= 5) { add(1, box(2.6, 0.3, 0.9, 0.9, 3.4, WALL.blue) + roof(2.6, 0.3, 0.9, 0.9, 3.4, 1.1, ROOF.orange)); add(8, lamp(4.2, 4.1, true)); add(6.2, lamp(2.6, 3.1, true)); }
    if (L >= 6) { add(11, tree(0.4, 6.4, .7, 1)); add(10.8, tree(3.6, 6.4, .75, 0)); }
    items.sort((a, b) => a[0] - b[0]).forEach(i => { s += i[1]; });
    if (L >= 7) s += '<g fill="#fff" opacity=".9"><circle cx="40" cy="30" r="1.4"/><circle cx="160" cy="20" r="1.2"/><circle cx="170" cy="60" r="1"/></g>';
    return `<svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Your district at level ${L}">${s}</svg>`;
  }
  const UNLOCKS = ['Cottage and trees', 'Café and street lamp', 'Library', 'Fountain park', 'Clock tower and lights', 'Orchard', 'Starry sky', 'Full district'];
  root.LumioDistrict = { svg, UNLOCKS };
})(typeof window !== 'undefined' ? window : globalThis);
