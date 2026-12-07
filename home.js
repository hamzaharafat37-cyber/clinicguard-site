// Lumio website: small helpers only. The app lives at /app/.
(() => {
  // Old links from the previous built-in app go to the new app.
  const h = location.hash, q = location.search;
  if (/^#\/join\//.test(h)) { location.replace('/app/' + h); return; }
  if (/[?&]checkout=/.test(q)) { location.replace('/app/' + q + '#progress'); return; }
  const map = { '#/now': '#today', '#/together': '#together', '#/world': '#progress', '#/progress': '#progress', '#/account': '#account' };
  if (map[h]) { location.replace('/app/' + map[h]); return; }

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('askForm');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const text = document.getElementById('askInput').value.trim();
      if (!text) return;
      // A new landing-page draft stays out of URLs, server logs and browser history.
      try {
        sessionStorage.setItem('lumio:landing-draft', text);
        location.assign('/app/#capture');
      } catch {
        document.getElementById('draftFallback').hidden = false;
      }
    });

    const day = 'example';
    const examples = [
      { title: 'Read the essay prompt', minutes: 5, date: day },
      { title: 'Outline the introduction', minutes: 15, date: day, high: true },
      { title: 'Draft the opening section', minutes: 30, date: day, dueAt: 1 }
    ];
    document.getElementById('demoKeys').addEventListener('click', e => {
      const key = e.target.closest('button[data-minutes]');
      if (!key) return;
      const minutes = Number(key.dataset.minutes);
      for (const button of key.parentElement.children) button.setAttribute('aria-pressed', String(button === key));
      document.querySelector('window-print').setAttribute('minutes', minutes);
      document.getElementById('demoDial').textContent = String(minutes).padStart(2, '0') + '′';
      document.getElementById('demoTask').textContent = LumioWindow.rank(examples, minutes, day)[0].task.title;
      const launch = document.getElementById('demoLaunch');
      launch.href = '/app/?window=' + minutes;
      launch.textContent = 'Use ' + minutes + ' minutes in my workspace';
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
    // Interactive 3D town: assembles itself when scrolled into view, then the slider lets visitors play.
    const townEl = document.getElementById('townArt');
    if (townEl && window.LumioTown) {
      const T = window.LumioTown, town = T.mount(townEl, { level: 0, night: false });
      const slider = document.getElementById('townSlider'), minEl = document.getElementById('townMin'), lvlEl = document.getElementById('townLvl');
      const label = m => { const lv = T.levelFor(m); minEl.textContent = `${m} min`; lvlEl.textContent = lv ? `Lv. ${lv} · ${T.UNLOCKS[lv - 1]}` : 'Lv. 0 · an empty island'; };
      let built = false;
      const assemble = () => {
        if (built) return; built = true;
        const target = T.levelFor(Number(slider.value));
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { town.setLevel(target); return; }
        let lv = 0; const step = () => { lv++; town.setLevel(lv, { animate: true }); if (lv < target) setTimeout(step, 420); }; setTimeout(step, 250);
      };
      if ('IntersectionObserver' in window) { const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { assemble(); io.disconnect(); } }, { threshold: .35 }); io.observe(townEl); } else assemble();
      slider.addEventListener('input', () => { const m = Number(slider.value); label(m); built = true; const lv = T.levelFor(m); if (lv !== town.level) town.setLevel(lv, { animate: lv > town.level }); });
      label(Number(slider.value));
    }
  });
})();
