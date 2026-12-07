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

    // Town illustration (same art as the app).
    const town = document.getElementById('townArt');
    if (town && window.LumioDistrict) town.innerHTML = window.LumioDistrict.svg(5);
    else if (town) addEventListener('load', () => { if (window.LumioDistrict) town.innerHTML = window.LumioDistrict.svg(5); });
  });
})();
