// Lumio website: small helpers only. The app lives at /app/.
(() => {
  // Old links from the previous built-in app go to the new app.
  const h = location.hash, q = location.search;
  if (/^#\/join\//.test(h)) { location.replace('/app/' + h); return; }
  if (/[?&]checkout=/.test(q)) { location.replace('/app/' + q + '#progress'); return; }
  const map = { '#/now': '#today', '#/together': '#together', '#/world': '#progress', '#/progress': '#progress', '#/account': '#account' };
  if (map[h]) { location.replace('/app/' + map[h]); return; }

  document.addEventListener('DOMContentLoaded', () => {
    // Hero box: send what they typed to the app, which runs the AI on it.
    const form = document.getElementById('askForm');
    form.addEventListener('submit', e => {
      const v = document.getElementById('askInput').value.trim();
      if (!v) { e.preventDefault(); location.href = '/app/'; }
    });

    // Header border once scrolled; mobile "Open App Demo" bar after the hero.
    const top = document.querySelector('.top'), sticky = document.getElementById('stickyCta'), hero = document.getElementById('heroOpen');
    const onScroll = () => top.classList.toggle('scrolled', scrollY > 8);
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => { sticky.hidden = en.isIntersecting || en.boundingClientRect.top > 0; }).observe(hero);
    }

    // Gentle reveal on scroll (skipped when reduced motion is on).
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
      document.documentElement.classList.add('js-reveal');
      const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
      document.querySelectorAll('.reveal').forEach(el => io.observe(el));
    }

    // Hero bubble: tilts and drifts toward the mouse; drifts on its own on touch screens.
    const stage = document.getElementById('orbStage');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (stage) {
      const slides = [...stage.querySelectorAll('.slide')], dots = [...stage.querySelectorAll('.orb-dots i')];
      let idx = 0;
      const show = i => { slides.forEach((s, k) => s.classList.toggle('on', k === i)); dots.forEach((d, k) => d.classList.toggle('on', k === i)); };
      if (still) show(1); else setInterval(() => { idx = (idx + 1) % slides.length; show(idx); }, 2800);
      if (!still) {
        let tx = 0, ty = 0, x = 0, y = 0, lastMove = 0, visible = true;
        addEventListener('pointermove', e => {
          if (e.pointerType === 'touch') return;
          const r = stage.getBoundingClientRect();
          tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (innerWidth / 2)));
          ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (innerHeight / 2)));
          lastMove = performance.now();
        }, { passive: true });
        if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(stage);
        const tick = t => {
          if (visible) {
            if (t - lastMove > 2500) { tx = Math.sin(t / 2600) * 0.45; ty = Math.cos(t / 3400) * 0.35; } // idle drift
            x += (tx - x) * 0.06; y += (ty - y) * 0.06;
            stage.style.setProperty('--mx', x.toFixed(3)); stage.style.setProperty('--my', y.toFixed(3));
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
    }

    // Town illustration (same art as the app).
    const town = document.getElementById('townArt');
    if (town && window.LumioDistrict) town.innerHTML = window.LumioDistrict.svg(5);
    else if (town) addEventListener('load', () => { if (window.LumioDistrict) town.innerHTML = window.LumioDistrict.svg(5); });
  });
})();
