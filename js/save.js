'use strict';
// ---------- cadangan progres: satu kode teks berisi level, koin, skin, misi, dan pengaturan ----------
// Tanpa server: pemain menyimpan kodenya sendiri (chat, catatan) lalu menempelkannya di HP baru.
const SAVE_KEYS = ['zt_stats', 'zt_prof', 'zt_missions', 'zt_weekly', 'zt_opts', 'zt_name'];
const saveSum = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
function makeSaveCode() {
  saveOpts(); saveProfile(); store.set('zt_stats', stats);
  const d = {};
  for (const k of SAVE_KEYS) { try { const v = localStorage.getItem(k); if (v !== null) d[k] = v; } catch (e) {} }
  const body = btoa(unescape(encodeURIComponent(JSON.stringify(d))));
  return `ZT1.${saveSum(body)}.${body}`;
}
// returns the data, or null when the code is damaged or not ours
function readSaveCode(code) {
  const m = /ZT1\.([0-9a-z]+)\.([A-Za-z0-9+/=]+)/.exec(String(code).replace(/\s+/g, ''));
  if (!m || saveSum(m[2]) !== m[1]) return null;
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(m[2])))), out = {};
    for (const k of SAVE_KEYS) if (typeof d[k] === 'string') { if (k !== 'zt_name') JSON.parse(d[k]); out[k] = d[k]; }
    return out.zt_stats && out.zt_prof ? out : null;
  } catch (e) { return null; }
}
let saveRead = null;
function openSave() { $('#svCode').value = ''; $('#svNote').textContent = ''; saveRead = null; $('#svLoad').textContent = 'Pulihkan dari kode'; closeOptions(); openPanel('savePanel'); }
$('#oSave').addEventListener('click', openSave);
$('#svCopy').addEventListener('click', async () => {
  const c = makeSaveCode(); $('#svCode').value = c;
  $('#svNote').textContent = await copyText(c) ? 'Kode disalin. Simpan di tempat aman, misalnya kirim ke dirimu sendiri.' : 'Tahan teks kode untuk menyalinnya.';
});
$('#svCode').addEventListener('input', () => { saveRead = null; $('#svLoad').textContent = 'Pulihkan dari kode'; });
$('#svLoad').addEventListener('click', () => {
  if (!saveRead) {
    saveRead = readSaveCode($('#svCode').value);
    if (!saveRead) { $('#svNote').textContent = 'Kode tidak lengkap atau salah. Tempel kode secara utuh.'; return; }
    const s = JSON.parse(saveRead.zt_stats), p = JSON.parse(saveRead.zt_prof);
    $('#svNote').textContent = `Isi kode: level ${1 + Math.floor((s.xp || 0) / XP_LVL)}, ${p.coins || 0} koin. Progres di HP ini akan diganti.`;
    $('#svLoad').textContent = 'Ya, ganti'; return;
  }
  // the page writes its own copy when it is hidden, so stop that before reloading
  saveOpts = saveProfile = () => {};
  for (const k in saveRead) { try { localStorage.setItem(k, saveRead[k]); } catch (e) {} }
  location.reload();
});
$('#oPriv').addEventListener('click', () => { if (!$('#pvFrame').src) $('#pvFrame').src = 'privasi.html'; closeOptions(); openPanel('privacy'); });
$('#privacy').addEventListener('click', (e) => { if (e.target.id === 'privacy') closePanel('privacy'); });
$('#savePanel').addEventListener('click', (e) => { if (e.target.id === 'savePanel') closePanel('savePanel'); });
