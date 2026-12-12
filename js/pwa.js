// Pasang game sebagai aplikasi (PWA) di HP/laptop, dan aktifkan mode offline.
(() => {
  const top = (() => { try { return window.self === window.top; } catch (e) { return false; } })();
  if (top && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
  let deferred = null;
  const btn = document.getElementById('installBtn');
  const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e;
    if (btn && !standalone) btn.classList.remove('hidden');
  });
  if (btn) btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    try { await deferred.userChoice; } catch (e) {}
    deferred = null; btn.classList.add('hidden');
  });
  window.addEventListener('appinstalled', () => { if (btn) btn.classList.add('hidden'); });
})();
