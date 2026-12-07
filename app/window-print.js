// A two-dimensional engraved landscape. Only resize and window changes repaint it.
class WindowPrint extends HTMLElement {
  static get observedAttributes() { return ['minutes']; }
  connectedCallback() {
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.setAttribute('aria-hidden', 'true');
      this.append(this.canvas);
    }
    this.observer = new ResizeObserver(() => this.paint());
    this.observer.observe(this);
    this.paint();
  }
  disconnectedCallback() { this.observer?.disconnect(); }
  attributeChangedCallback(_name, oldValue, newValue) {
    if (oldValue === newValue) return;
    this.paint();
    if (this.canvas && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.canvas.animate([{ opacity:.72 }, { opacity:1 }], { duration:220, easing:'ease-out' });
    }
  }
  paint() {
    if (!this.canvas || !this.clientWidth || !this.clientHeight) return;
    const w = this.clientWidth, h = this.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const c = this.canvas.getContext('2d');
    if (!c) return;
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    c.scale(ratio, ratio);
    const stage = [5, 15, 30].indexOf(Number(this.getAttribute('minutes')));
    const phase = Math.max(0, stage);
    const sx = w * (.70 - phase * .045), sy = h * (.49 - phase * .08);
    const radius = Math.min(w * .18, h * .29);
    c.fillStyle = '#102e29';
    c.fillRect(0, 0, w, h);
    // Fine radial cuts emerge from the sun like the grooves of an etching.
    c.strokeStyle = '#36574b';
    c.lineWidth = .7;
    for (let i = 0; i < 150; i++) {
      const angle = i * 2 * Math.PI / 150;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      c.beginPath();
      c.moveTo(sx + dx * (radius + 7), sy + dy * (radius + 7));
      c.lineTo(sx + dx * w * 1.5, sy + dy * w * 1.5);
      c.stroke();
    }
    c.beginPath();
    c.arc(sx, sy, radius, 0, Math.PI * 2);
    c.fillStyle = ['#ffb45e', '#ffcd65', '#ffdc81'][phase];
    c.fill();
    // Filled bands occlude the previous ridge so the linework reads as a woodcut.
    const inks = ['#b4c99e', '#80ac91', '#467c69', '#27584d', '#183f38', '#102e29'];
    inks.forEach((ink, layer) => {
      const ridge = x => {
        const u = x / w;
        return h * (.51 + layer * .084 + .09 * Math.sin(u * 5.5 + layer * .72 + phase * .22)
          + .035 * Math.sin(u * 13.8 - layer * .64) + .026 * Math.cos(u * 22 + layer * .68));
      };
      const trace = offset => {
        c.moveTo(-3, ridge(-3) + offset);
        for (let x = 0; x <= w + 4; x += 3) c.lineTo(x, ridge(x) + offset);
      };
      c.beginPath(); trace(0); c.lineTo(w + 4, h); c.lineTo(-3, h); c.closePath();
      c.fillStyle = ink; c.fill();
      c.strokeStyle = layer < 3 ? '#335e51' : '#8bac89';
      c.lineWidth = .75;
      for (let offset = 3; offset < h * .24; offset += 3.5 + layer * .23) {
        c.beginPath(); trace(offset); c.stroke();
      }
    });
  }
}
customElements.define('window-print', WindowPrint);
