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

// ---------- app lifecycle: pause, Android back button ----------
// Offline game = a real pause: the options menu, the phone and the shop windows freeze the city while they are open.
function matchPaused() { return state === 'play' && typeof optionsOpen === 'function' && (optionsOpen() || rpBusy()); }
// leaving the app (home button, a call, screen off) opens the pause menu, silences the sound and saves the settings/profile
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state === 'play' && !matchPaused()) openOptions();
    if (typeof actx !== 'undefined' && actx && actx.state === 'running') actx.suspend();
    try { saveOpts(); saveProfile(); saveRp(); } catch (e) {}
  } else if (typeof actx !== 'undefined' && actx && actx.state === 'suspended') actx.resume();
});
// Android back button (called from MainActivity). Returns true when the game handled it; false lets the app go to the background.
window.ztBack = function () {
  const shown = (id) => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };
  if (typeof editing !== 'undefined' && editing) { closeLayoutEditor(false); return true; }
  if (shown('loading')) return true;
  for (const id of ['arsenal', 'career', 'feedback', 'savePanel', 'privacy']) if (shown(id)) { closePanel(id); return true; }
  if (shown('tutorial')) { document.getElementById('tutorial').classList.add('hidden'); return true; }
  if (shown('options')) { closeOptions(); return true; }
  if (lookEd.open) { closeLook(false); return true; }
  if (dlg.open) { closeDialog(); return true; }
  if (phoneOpen) { togglePhone(false); return true; }
  if (state === 'play') {
    if (typeof bagOpen !== 'undefined' && bagOpen) { toggleBag(false); return true; }
    if (typeof mapOpen !== 'undefined' && mapOpen) { mapOpen = false; return true; }
    openOptions(); return true;
  }
  return false;
};
