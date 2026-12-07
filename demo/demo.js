// Lumio App Demo: sizes the phone to the window and controls the live app inside it.
(() => {
  const frame = document.getElementById('appFrame'), wrap = document.getElementById('deviceWrap');
  // Pass ?demo=1, ?q=… and #tab through to the app.
  if (location.search || location.hash) frame.src = '/app/' + location.search + location.hash;
  frame.addEventListener('load', () => document.getElementById('loading').classList.add('done'));

  const fit = () => {
    const s = Math.min(1, (innerHeight - 96) / 868, (innerWidth - 40) / 414);
    wrap.style.setProperty('--scale', Math.max(0.5, s).toFixed(3));
  };
  addEventListener('resize', fit); fit();

  const clock = () => { const d = new Date(); document.getElementById('sbTime').textContent = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`; };
  clock(); setInterval(clock, 30000);

  const go = src => { document.getElementById('loading').classList.remove('done'); frame.src = src; };
  document.getElementById('demoLogin').addEventListener('click', () => go('/app/?demo=1#today'));
  document.getElementById('restart').addEventListener('click', () => go('/app/#today'));

  const full = document.getElementById('fullBtn');
  full.addEventListener('click', async () => {
    const on = !document.body.classList.contains('full');
    document.body.classList.toggle('full', on);
    full.querySelector('span').textContent = on ? 'Exit fullscreen' : 'Fullscreen';
    try { if (on && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); else if (!on && document.fullscreenElement) await document.exitFullscreen(); } catch { /* not allowed */ }
    setTimeout(fit, 150);
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('full')) { document.body.classList.remove('full'); full.querySelector('span').textContent = 'Fullscreen'; setTimeout(fit, 150); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('full') && !document.fullscreenElement) full.click(); });
})();
