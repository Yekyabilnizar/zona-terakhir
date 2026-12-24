'use strict';
// ---------- layar memuat, getar HP, panduan pertandingan pertama, kirim masukan ----------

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
    try { work(); } catch (e) { console.error(e); if (state !== 'play') enterLobby(); }
    // the first drawn frame uploads the models; keep the screen up until it is out
    requestAnimationFrame(() => requestAnimationFrame(() => { $('#loading').classList.add('hidden'); loadingBusy = false; }));
  };
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(go, 0)));
}
const playMatch = () => withLoading('Menyiapkan pertandingan...', startGame);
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

// ---------- first matches: one short hint at a time, only while it is needed ----------
const COACH_MATCHES = 2;
const coach = { t: 0, key: '', shots: 0, done: {} };
function coachReset() {
  coach.t = 0; coach.key = ''; coach.done = {};
  coach.on = !training && (opts.coached || 0) < COACH_MATCHES;
  if (coach.on) { opts.coached = (opts.coached || 0) + 1; opts.tutSeen = true; saveOpts(); }
}
function nearestWeapon() {
  let best = null, bd = 160 * 160;
  for (const l of loot) if (l.type === 'weapon') { const d = d2(player.x, player.y, l.x, l.y); if (d < bd) { bd = d; best = l; } }
  return best;
}
// { key, text, x, y (what the arrow points at), btn (button to light up) }
function coachHint() {
  const p = player, T2 = isTouch;
  if (!p.alive) return null;
  if (p.drop === 'plane') {
    const q = planePos();
    if (!inMap(q.x, q.y, 8)) return { key: 'plane0', text: 'Pesawat menuju pulau. Geser layar untuk melihat sekeliling.' };
    return { key: 'plane', text: T2 ? 'Tekan TERJUN saat pesawat di atas bangunan.' : 'Tekan F atau Spasi untuk terjun di atas bangunan.', btn: 'tDrop' };
  }
  if (p.drop) return { key: 'fall', text: T2 ? 'Arahkan jatuhmu dengan joystick di kiri. Mendaratlah dekat rumah.' : 'Arahkan jatuhmu dengan W A S D. Mendaratlah dekat rumah.' };
  if (zone.stage !== 'done') {
    const far = Math.hypot(p.x - zone.toX, p.y - zone.toY) - zone.toR;
    if (outsideZone(p) || (far > 0 && (zone.stage === 'shrink' || zone.t < 40))) return { key: 'zone', text: 'Zona biru melukai. Lari ke lingkaran putih', x: zone.toX, y: zone.toY, dist: Math.max(0, far) };
  }
  if (p.hp < 65 && bestHeal(p) && p.healT <= 0) return { key: 'heal', text: T2 ? 'Nyawamu berkurang. Berlindung lalu tekan tombol obat.' : 'Nyawamu berkurang. Berlindung lalu tekan 7, 8, atau 9.', btn: 'tHeal' };
  if (!p.weapons.some(Boolean)) {
    const w = nearestWeapon();
    if (w) return { key: 'gun', text: 'Senjata terdekat, jalan sampai di atasnya', x: w.x, y: w.y, dist: Math.hypot(w.x - p.x, w.y - p.y) };
    return { key: 'house', text: 'Masuk ke rumah terdekat. Senjata ada di dalam.' };
  }
  if (!coach.done.shoot) return { key: 'shoot', text: T2 ? 'Tombol peluru untuk menembak, tombol bidik supaya lebih tepat.' : 'Klik kiri menembak, klik kanan membidik.', btn: 'tFire' };
  if (!coach.done.last) { coach.done.last = true; coach.lastT = gameTime; }
  if (gameTime - coach.lastT < 7) return { key: 'end', text: 'Bagus! Cari helm dan rompi, lalu jadilah yang terakhir bertahan.' };
  return null;
}
function updateCoach(dt) {
  const box = $('#coach');
  const show = coach.on && state === 'play' && !training && !matchPaused();
  if (!show) { if (coach.key) coachShow(null); return; }
  if (coach.key === 'shoot' && player.cool > 0 && curWeapon(player)) coach.done.shoot = true;
  coach.t -= dt;
  if (coach.t > 0) return;
  coach.t = 0.15;
  const h = coachHint();
  coachShow(h);
  if (h && h.x !== undefined) {
    const a = angDiff(player.angle, Math.atan2(h.y - player.y, h.x - player.x));
    box.querySelector('i').style.transform = `rotate(${Math.round(a * 57.3)}deg)`;
    box.querySelector('em').textContent = Math.round(h.dist) + ' m';
  }
}
function coachShow(h) {
  const key = h ? h.key : '';
  if (key === coach.key) return;
  coach.key = key;
  const box = $('#coach');
  box.classList.toggle('hidden', !h);
  document.querySelectorAll('#touchUI .t.hint').forEach((b) => b.classList.remove('hint'));
  if (!h) return;
  box.innerHTML = (h.x !== undefined ? '<i>▲</i>' : '') + `<span>${h.text}</span>` + (h.x !== undefined ? '<em></em>' : '');
  if (h.btn && isTouch) $('#' + h.btn).classList.add('hint');
}

// ---------- feedback ----------
// The text goes out through the player's own WhatsApp or clipboard: nothing is sent by itself.
const fpsLog = { n: 0, sum: 0, low: 0 };   // average and slow half-seconds of the last match
function fpsNote(fps) { fpsLog.n++; fpsLog.sum += fps; if (fps < 25) fpsLog.low++; }
function deviceReport() {
  const ua = navigator.userAgent, m = /Android ([\d.]+); ([^;)]+)/.exec(ua);
  const L = [
    'HP: ' + (m ? `${m[2].replace(/ Build.*/, '')} (Android ${m[1]})` : ua.slice(0, 90)),
    `Grafis: ${GFX_NAME[opts.gfx]}${opts.gfxAuto ? ' (otomatis)' : ''}, skala ${renderer.getPixelRatio().toFixed(2)}x, layar ${innerWidth}x${innerHeight}`,
    `Chip grafis: ${gpuName().slice(0, 80) || '-'}`,
    `Memori: ${navigator.deviceMemory || '?'} GB, inti: ${navigator.hardwareConcurrency || '?'}`,
  ];
  if (fpsLog.n) L.push(`FPS pertandingan terakhir: rata-rata ${Math.round(fpsLog.sum / fpsLog.n)}, lambat ${Math.round(fpsLog.low / fpsLog.n * 100)}% waktu`);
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
