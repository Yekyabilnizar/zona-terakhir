'use strict';
// ---------- layar memuat, getar HP, kirim masukan ----------

// ---------- loading screen ----------
// Building a match blocks the page for a moment, so the screen is shown first and the work starts after it is painted.
let loadingBusy = false;
function withLoading(text, work) {
  if (loadingBusy) return;
  loadingBusy = true;
  // sound and fullscreen are only allowed straight from the tap, so they can't wait for the work
  initAudio();
  if (actx && actx.state === 'suspended') actx.resume();
  if (isTouch) goLandscape();
  $('#ldText').textContent = text;
  $('#ldTip').textContent = pick(LB_TIPS);
  $('#loading').classList.remove('hidden');
  const go = () => {
    try { work(); } catch (e) { console.error(e); RP = null; enterLobby(); }
    // the first drawn frame uploads the models; keep the screen up until it is out
    requestAnimationFrame(() => requestAnimationFrame(() => { $('#loading').classList.add('hidden'); loadingBusy = false; }));
  };
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, 0)));
}
const playTraining = () => withLoading('Menyiapkan lapangan tembak...', startTraining);

// ---------- vibration ----------
let buzzT = 0;
function buzz(ms, gap) {
  if (!opts.vib || !isTouch || !navigator.vibrate) return;
  const now = performance.now();
  if (now < buzzT) return;
  buzzT = now + (gap || 0);
  try { navigator.vibrate(ms); } catch (e) {}
}

// ---------- feedback ----------
// The text goes out through the player's own WhatsApp or clipboard: nothing is sent by itself.
const fpsLog = { n: 0, sum: 0, low: 0 };   // average and slow half-seconds of the last session
function fpsNote(fps) { fpsLog.n++; fpsLog.sum += fps; if (fps < 25) fpsLog.low++; }
function deviceReport() {
  const ua = navigator.userAgent, m = /Android ([\d.]+); ([^;)]+)/.exec(ua);
  const L = [
    'HP: ' + (m ? `${m[2].replace(/ Build.*/, '')} (Android ${m[1]})` : ua.slice(0, 90)),
    `Grafis: ${GFX_NAME[opts.gfx]}${opts.gfxAuto ? ' (otomatis)' : ''}, skala ${renderer.getPixelRatio().toFixed(2)}x, layar ${innerWidth}x${innerHeight}`,
    `Chip grafis: ${gpuName().slice(0, 80) || '-'}`,
    `Memori: ${navigator.deviceMemory || '?'} GB, inti: ${navigator.hardwareConcurrency || '?'}`,
  ];
  if (fpsLog.n) L.push(`FPS permainan terakhir: rata-rata ${Math.round(fpsLog.sum / fpsLog.n)}, lambat ${Math.round(fpsLog.low / fpsLog.n * 100)}% waktu`);
  const E = errorLog.list.slice(-5);
  L.push(E.length ? 'Error terakhir:' : 'Error: tidak ada');
  for (const e of E) L.push(`- ${e.m.slice(0, 160)}${e.n > 1 ? ` (${e.n}x)` : ''}`);
  return L.join('\n');
}
function feedbackText() { return `Masukan game Zona Terakhir\n\n${$('#fbText').value.trim() || '(tidak ada tulisan)'}\n\n--- Data HP ---\n${deviceReport()}`; }
function openFeedback() {
  $('#fbInfo').textContent = deviceReport();
  $('#fbNote').textContent = '';
  closeOptions(); openPanel('feedback');
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
  const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
  a.remove(); return ok;
}
$('#oFeedback').addEventListener('click', openFeedback);
$('#fbSend').addEventListener('click', () => { window.open('https://wa.me/?text=' + encodeURIComponent(feedbackText()), '_blank'); });
$('#fbCopy').addEventListener('click', async () => { $('#fbNote').textContent = await copyText(feedbackText()) ? 'Sudah disalin. Tempel di chat atau email.' : 'Gagal menyalin. Tahan teks di bawah untuk menyalin.'; });
$('#feedback').addEventListener('click', (e) => { if (e.target.id === 'feedback') closePanel('feedback'); });
