// Lumio website: small helpers only. The app lives at /app/.
(() => {
  // Old links from the previous built-in app go to the new app.
  const h = location.hash, q = location.search;
  if (/^#\/join\//.test(h)) { location.replace('/app/' + h); return; }
  if (/[?&]checkout=/.test(q)) { location.replace('/app/' + q + '#progress'); return; }
  const map = { '#/now': '#today', '#/together': '#together', '#/world': '#progress', '#/progress': '#progress', '#/account': '#account' };
  if (map[h]) { location.replace('/app/' + map[h]); return; }

  document.addEventListener('DOMContentLoaded', () => {
    // Reviewer note: dismissible, remembered on this device.
    const bar = document.getElementById('reviewBar');
    if (bar) {
      try { if (localStorage.getItem('lumio:review-hidden') === '1') bar.hidden = true; } catch { /* storage blocked */ }
      document.getElementById('reviewHide').addEventListener('click', () => { bar.hidden = true; try { localStorage.setItem('lumio:review-hidden', '1'); } catch { /* storage blocked */ } document.getElementById('main').focus({ preventScroll: true }); });
    }
    // Plans stay folded until asked for; the Pricing link and #pricing / #plans open them.
    const plans = document.getElementById('plans');
    const openPlans = () => { if (plans) plans.open = true; };
    if (/^#(pricing|plans)$/.test(location.hash)) openPlans();
    document.querySelectorAll('a[href="#pricing"]').forEach(a => a.addEventListener('click', openPlans));
    const form = document.getElementById('askForm');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const text = document.getElementById('askInput').value.trim();
      if (!text) return;
      // A new landing-page draft stays out of URLs, server logs and browser history.
      // If storage is blocked, Brain Dump still opens (empty) rather than showing an error.
      try { sessionStorage.setItem('lumio:landing-draft', text); } catch { /* storage blocked */ }
      location.assign('/app/#capture');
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

    // Interactive 3D island (same scene as the app). Assembles day by day when scrolled into view; the slider replays it.
    const townEl = document.getElementById('townArt');
    if (townEl && window.LumioIsland && window.LumioIsland3D) {
      const L = window.LumioIsland, SPD = 14;
      const sim = days => { const s = L.fresh(); let n = 0; for (let d = 1; d <= days; d++) { s.sparks += SPD; for (;;) { const o = L.BUILDINGS.map(b => ({ id: b.id, c: L.canUpgrade(s, b.id) })).filter(x => x.c.ok).sort((x, y) => x.c.cost - y.c.cost)[0]; if (!o) break; L.upgrade(s, o.id); n++; } } s.n = n; return s; };
      const slider = document.getElementById('townSlider'), minEl = document.getElementById('townMin'), lvlEl = document.getElementById('townLvl');
      const label = d => { const s = sim(d); minEl.textContent = `Day ${d}`; lvlEl.textContent = 'Sample progress: ' + (L.complete(s) ? `every building complete by day ${d}` : s.n ? `${s.n} upgrade${s.n === 1 ? '' : 's'} by day ${d}` : 'day 0, just a beach hut'); return s; };
      const isle = window.LumioIsland3D.mount(townEl, { state: sim(0), interactive: true, autoRotate: true, night: false, label: 'Demo island with simulated progress', onSelect: id => { const b = L.byId(id), st = L.stageOf(isle.state, id); lvlEl.textContent = `Sample progress: ${b.name}, ${L.stageName(id, st).toLowerCase()}${st ? ` (stage ${st} of 5)` : ''}`; } });
      let built = false;
      const assemble = () => {
        if (built) return; built = true;
        const target = Number(slider.value);
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { isle.update(label(target)); return; }
        let d = 0; const step = () => { d = Math.min(target, d + 2); isle.update(label(d), { animate: true }); if (d < target) setTimeout(step, 520); }; isle.ready.then(() => setTimeout(step, 300));
      };
      if ('IntersectionObserver' in window) { const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { assemble(); io.disconnect(); } }, { threshold: .35 }); io.observe(townEl); } else assemble();
      slider.addEventListener('input', () => { built = true; isle.update(label(Number(slider.value)), { animate: true }); });
      minEl.textContent = `Day ${slider.value}`;
    }
  });
})();
