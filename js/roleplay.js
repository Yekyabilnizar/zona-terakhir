'use strict';
// ---------- kehidupan kota: uang, kebutuhan, rumah, mobil, cerita, dialog, HP, jam, dan simpanan ----------
// Uang disimpan dalam ribuan rupiah (1 = Rp 1.000).
const RP_DEF = { v: 1, cash: 500, bank: 0, ktp: false, food: 85, water: 85, hp: 100, story: 0, stats: { earned: 0, jobs: 0, drive: 0, busted: 0, deaths: 0, time: 0 }, cars: [], homes: [], look: null, guns: null, fish: [], pos: null, clock: 450, day: 1, seen: false };
const rpLoad = () => { const s = store.get('zt_rp', null), d = Object.assign({}, JSON.parse(JSON.stringify(RP_DEF)), s || {}); d.stats = Object.assign({}, RP_DEF.stats, d.stats); return d; };
let rp = rpLoad();
const rupiah = (n) => 'Rp ' + Math.round(n * 1000).toLocaleString('id-ID');
function saveRp() {
  if (RP && player) {
    const c = player.vehicle; rp.hp = Math.max(1, Math.round(player.hp)); if (player.alive && !player.seat && !player.zip) rp.pos = c ? { x: c.x, y: c.y, a: c.angle } : { x: player.x, y: player.y, a: player.angle };
    rp.guns = { w: player.weapons, a: player.ammo, h: player.heals, n: player.nades, s: player.scope, v: [player.vest, player.vestDur], hl: [player.helmet, player.helmetDur], slot: player.slot };
    for (const b of bots) { const p = botPos(b); b.B.x = Math.round(p.x); b.B.y = Math.round(p.y); }
    for (const o of cars) if (o.own) Object.assign(o.own, { x: o.x, y: o.y, angle: o.angle, fuel: o.fuel, hp: o.hp, out: true });
  }
  store.set('zt_rp', rp);
}
function earn(n, txt) { n = Math.round(n); rp.cash += n; toast(`+${rupiah(n)}${txt ? ' · ' + txt : ''}`, 'cash'); sfx('cash'); }
// pay with cash first, then the bank card
function spend(n, force) { if (rp.cash + rp.bank < n && !force) { toast('Uangmu tidak cukup', 'bad'); return false; } const c = Math.min(rp.cash, n); rp.cash -= c; rp.bank = Math.max(0, rp.bank - (n - c)); return true; }

// ---------- short messages ----------
function toast(text, kind) { const b = $('#toasts'), d = document.createElement('div'); d.className = 'toast ' + (kind || ''); d.textContent = text; b.appendChild(d); while (b.children.length > 3) b.firstChild.remove(); setTimeout(() => d.classList.add('out'), 3600); setTimeout(() => d.remove(), 4100); }

// ---------- dialogs: a title, a text and buttons; the city stands still while one is open ----------
const dlg = { open: false, opts: [] };
const panelOpen = () => dlg.open || phoneOpen || lookEd.open;
const rpBusy = () => !!RP && panelOpen();
function dialog(o) {
  dlg.open = true; dlg.opts = o.opts.filter(Boolean); if (!o.noClose) dlg.opts.push({ t: o.close || 'Tutup', close: true });
  const cards = dlg.opts.some((q) => q.img);
  $('#rpDlg').innerHTML = `<div class="rpBox${cards ? ' wide' : ''}"><div class="rpHead"><span>${o.ico || '💬'}</span><div><b>${o.title}</b><small>${o.sub || ''}</small></div><em>${rupiah(rp.cash)}<small>Bank ${rupiah(rp.bank)}</small></em></div>${o.text ? `<p>${o.text}</p>` : ''}<div class="rpOpts${cards ? ' cards' : ''}">${dlg.opts.map((q, i) => `<button data-i="${i}" class="${q.img ? 'card2 ' : ''}${q.close ? 'cl' : ''}"${q.off ? ' disabled' : ''}>${q.img ? `<img alt="" src="${q.img}">` : ''}<b>${q.t}</b>${q.s ? `<small>${q.s}</small>` : ''}</button>`).join('')}</div></div>`;
  $('#rpDlg').classList.remove('hidden'); $('#rpDlg').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => chooseOpt(+b.dataset.i)));
  freeInput(); if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
}
function freeInput() { touch.move = touch.look = null; touch.fire = touch.gas = touch.brake = touch.left = touch.right = false; mouse.down = false; adsHold = false; for (const k in keys) keys[k] = false; }
function chooseOpt(i) { const q = dlg.opts[i]; if (!q || q.off) return; closeDialog(true); if (q.fn) q.fn(); if (!panelOpen()) requestLock(); }
function closeDialog(quiet) { dlg.open = false; $('#rpDlg').classList.add('hidden'); if (!quiet) requestLock(); }
function rpKey(e) {
  if (e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape') { keys[e.code] = false; return; }   // typing a chat message
  if (e.code === 'Escape' || (e.code === 'KeyF' && dlg.open)) { if (dlg.open) { if (dlg.opts.some((q) => q.close)) closeDialog(); } else if (phoneOpen) togglePhone(false); else closeLook(false); e.preventDefault(); return; }
  if (e.code === 'KeyP' && phoneOpen) togglePhone(false);
  if (dlg.open && /^Digit[1-9]$/.test(e.code)) chooseOpt(+e.code[5] - 1);
}

// ---------- story ----------
const STORY = [
  { t: 'Buat KTP di Balai Kota', place: 'balai', done: () => rp.ktp, pay: 250, msg: 'KTP selesai! Sekarang kamu warga resmi dan boleh bekerja.' },
  { t: 'Makan dan minum di warung', place: 'warung', done: () => rp.flags && rp.flags.ate, pay: 150, msg: 'Perut kenyang. Saatnya mencari uang.' },
  { t: 'Bekerja sampai dapat Rp 1.500.000', place: 'taksi', done: () => rp.stats.earned >= 1500, pay: 500, msg: 'Kerja bagus! Terus kumpulkan uang untuk mobil pertama.', prog: () => `${rupiah(Math.min(1500, rp.stats.earned))} dari ${rupiah(1500)}` },
  { t: 'Beli mobil pertamamu di dealer', place: 'dealer', done: () => rp.cars.length > 0, pay: 800, msg: 'Mobil pertama! Panggil kapan saja lewat HP.', prog: () => `Tabungan ${rupiah(rp.cash + rp.bank)}, mobil mulai ${rupiah(CAR_KINDS.kei.price)}` },
  { t: 'Punya tempat tinggal', place: 'kos', done: () => rp.homes.length > 0, pay: 1500, msg: 'Akhirnya punya tempat pulang. Tidur di sana mengisi tenaga.' },
  { t: 'Jadi warga sukses: total penghasilan Rp 50 juta', done: () => rp.stats.earned >= 50000, pay: 10000, msg: 'Kamu warga sukses kota ini! Kota ini sekarang milikmu.', prog: () => `${rupiah(rp.stats.earned)} dari ${rupiah(50000)}` },
];
function storyGps() { const s = STORY[rp.story]; if (s && s.place && !gps.goal && !job) { const p = nearestPlace(s.place, player.x, player.y); if (p) setGps(p.x, p.y, p.label || p.name); } }
function checkStory() { const s = STORY[rp.story]; if (!s || !s.done()) return; rp.story++; earn(s.pay, s.msg); if (!job) { clearGps(); storyGps(); } saveRp(); }

// ---------- what the action button does here ----------
function placeHere() { const p = player, car = p.vehicle; let b = null, bd = 1e9; for (const q of places) { const r = q.car ? (car ? 6.5 : 4.5) : 1.7, d = d2(p.x, p.y, q.x, q.y); if (d < r * r && d < bd && Math.abs(gH(p) - q.h) < 2.2 && (!car || q.car)) { bd = d; b = q; } } return b; }
function rpAction() {
  if (!player.alive) return null; if (RP.rob) return null; const j = jobAction(); if (j) return j;
  const p = placeHere(); if (p) return { label: p.type === 'rumah' || p.type === 'kos' ? (rp.homes.includes(p.id) ? 'Masuk rumah' : p.label) : p.label || p.name, fn: () => openPlace(p) };
  let e = null, bd = 2.1 * 2.1; for (const o of entities) if ((o.npc === 'ped' || (o.npc === 'cop' && !stars())) && o.alive && !o.vehicle && !(o.ai && o.ai.flee > 0) && !o.job) { const d = d2(o.x, o.y, player.x, player.y); if (d < bd && Math.abs(gH(o) - gH(player)) < 1.5) { bd = d; e = o; } }
  for (const b of bots) { const o = b.ent; if (!o || !o.alive || o.vehicle) continue; const d = d2(o.x, o.y, player.x, player.y); if (d < bd) { bd = d; e = o; } }
  const c = nearestCar(player, 2.2, true); if (e && e.bot && !(c && carDist(player, c) < 0.8)) return { label: 'Bicara dengan ' + e.name, fn: () => talkBot(e.bot) };
  if (e && !(c && carDist(player, c) < 0.8)) return curWeapon(player) && e.npc === 'ped' ? { label: 'Rampok ' + e.name, fn: () => mugNpc(e) } : { label: 'Bicara dengan ' + e.name, fn: () => talkTo(e) };
  return null;
}
function rpCarAction() { const c = player.vehicle; if (!c || Math.abs(c.speed) > 1.5) return null; const p = placeHere(); return p ? { label: p.type === 'spbu' ? 'Isi bensin' : p.name, fn: () => openPlace(p) } : null; }
const LINES = ['Panas sekali hari ini, ya.', 'Hati-hati, polisi sering patroli di pusat kota.', 'Katanya kerja jadi paramedis bayarannya lumayan.', 'Saya baru beli Kancil. Kecil, tapi irit bensin.', 'Kalau lapar, warung dekat Balai Kota enak.', 'Kemarin ada yang kebut-kebutan pakai Satria RS.', 'Coba mancing di dermaga. Kadang dapat tuna.', 'Rumah di Komplek Permata mahal, tapi tenang.', 'Permisi, saya buru-buru.', 'Selamat datang di kota kami!', 'Jangan lupa simpan uang di bank. Yang di dompet bisa hilang.'];
function talkTo(e) {
  e.talkT = 4; e.ai.idle = 0; if (e.npc === 'cop') { toast(`Pak ${e.name}: "Tetap patuhi aturan, ya."`); return; }
  dialog({ ico: e.female ? '👩' : '👨', title: e.name, sub: 'Warga kota', text: `"${pick(LINES)}"`, opts: [
    { t: 'Tanya arah', s: 'Tandai tempat di GPS', fn: () => gpsMenu() },
    { t: 'Beri uang jajan', s: rupiah(20), off: rp.cash < 20, fn: () => { rp.cash -= 20; toast(`${e.name}: "Wah, terima kasih!"`, 'good'); rp.stats.kind = (rp.stats.kind || 0) + 1; } }], close: 'Sampai jumpa' });
}
function mugNpc(e) { if (e.robbed) { toast('Dompetnya sudah kosong'); fleeFrom(e, player.x, player.y, 10); return; } e.robbed = true; earn(randi(40, 180), 'Dompet warga'); fleeFrom(e, player.x, player.y, 12); crime(1, 'Merampok warga', 1); }
function gpsMenu() { dialog({ ico: '🧭', title: 'Mau ke mana?', text: 'Pilih tempat, jalannya muncul di peta.', opts: ['warung', 'spbu', 'bank', 'rs', 'dealer', 'balai'].map((k) => ({ t: `${PLACE_T[k].ico} ${PLACE_T[k].name}`, fn: () => goPlace(k) })) }); }
function goPlace(k) { const p = nearestPlace(k, player.x, player.y); if (p) { setGps(p.x, p.y, p.label || p.name, true); toast(`GPS menuju ${p.label || p.name}`); } }

// ---------- places ----------
const needKtp = () => { if (rp.ktp) return false; toast('Kamu perlu KTP. Buat dulu di Balai Kota.', 'bad'); return true; };
function robOpt(p) { return curWeapon(player) || player.weapons.some(Boolean) ? { t: '🥷 Rampok kasir', s: 'Polisi pasti datang', off: (p.robT || 0) > gameTime, fn: () => { RP.rob = { p, t: 0 }; p.robT = gameTime + 420; crime(p.type === 'bank' ? 3 : 2, 'Perampokan', 1); } } : null; }
function openPlace(p) {
  const h = { ico: p.ico, title: p.label || p.name }, again = () => openPlace(p), T1 = p.type;
  if (stars() && ['balai', 'polisi', 'bank'].includes(T1)) { if (T1 === 'polisi') { dialog({ ...h, text: 'Kamu sedang dicari. Menyerahkan diri membuat dendanya lebih ringan.', opts: [{ t: 'Menyerahkan diri', fn: () => rpBusted(true) }] }); return; } toast('Petugas tidak melayani orang yang sedang dicari polisi', 'bad'); return; }
  if (T1 === 'balai') dialog({ ...h, sub: 'Layanan warga', text: rp.ktp ? 'KTP-mu aktif. Di sini kamu juga bisa melihat daftar pekerjaan.' : 'Selamat datang! Buat KTP dulu supaya bisa bekerja, membeli mobil, dan punya rumah.', opts: [!rp.ktp && { t: '🪪 Buat KTP', s: 'Gratis untuk warga baru', fn: () => { rp.ktp = true; toast('KTP selesai dibuat', 'good'); checkStory(); } }, ...Object.entries(JOBS).map(([k, J]) => ({ t: `${J.ico} ${J.name}`, s: 'Tandai tempat kerja di GPS', off: !rp.ktp, fn: () => goPlace(J.place) }))] });
  else if (T1 === 'bank' || T1 === 'atm') { const A = [500, 5000].filter((n) => rp.cash >= n), B = [500, 5000].filter((n) => rp.bank >= n); dialog({ ...h, text: 'Uang di bank aman saat kamu pingsan atau ditangkap.', opts: [{ t: 'Setor semua', s: rupiah(rp.cash), off: !rp.cash, fn: () => { rp.bank += rp.cash; rp.cash = 0; sfx('cash'); again(); } }, ...A.map((n) => ({ t: 'Setor ' + rupiah(n), fn: () => { rp.cash -= n; rp.bank += n; sfx('cash'); again(); } })), ...B.map((n) => ({ t: 'Tarik ' + rupiah(n), fn: () => { rp.bank -= n; rp.cash += n; sfx('cash'); again(); } })), T1 === 'bank' && robOpt(p)] }); }
  else if (T1 === 'warung') { const eat = (n, f, w, t) => ({ t, s: rupiah(n), fn: () => { if (!spend(n)) return; rp.food = Math.min(100, rp.food + f); rp.water = Math.min(100, rp.water + w); player.hp = Math.min(100, player.hp + f * 0.25); rp.flags = Object.assign(rp.flags || {}, { ate: true }); sfx('pick'); checkStory(); again(); } }); dialog({ ...h, sub: `Lapar ${Math.round(rp.food)}% · Haus ${Math.round(rp.water)}%`, opts: [eat(18, 45, 5, '🍛 Nasi goreng'), eat(25, 70, 15, '🍜 Bakso komplet'), eat(5, 0, 45, '🥤 Es teh'), eat(12, 10, 70, '🥥 Es kelapa muda'), { t: '🥫 Minuman energi untuk bekal', s: rupiah(15), off: player.heals.drink >= 5, fn: () => { if (spend(15)) { player.heals.drink++; again(); } } }, rp.fish.length && { t: `🐟 Jual ${rp.fish.length} ikan`, s: rupiah(rp.fish.reduce((a, b) => a + b, 0) * 0.9), fn: () => sellFish(0.9) }, robOpt(p)] }); }
  else if (T1 === 'ikan') dialog({ ...h, text: job && job.id === 'nelayan' ? 'Pancingmu siap. Berdiri di dekat sini lalu lempar.' : 'Sewa pancing gratis untuk warga. Ikan bisa langsung dijual di sini.', opts: [!(job && job.id === 'nelayan') ? { t: '🎣 Mulai memancing', off: !rp.ktp, s: rp.ktp ? '' : 'Perlu KTP', fn: () => startJob('nelayan') } : { t: 'Selesai memancing', fn: () => endJob() }, rp.fish.length && { t: `Jual ${rp.fish.length} ikan`, s: rupiah(rp.fish.reduce((a, b) => a + b, 0)), fn: () => sellFish(1) }] });
  else if (T1 === 'taksi' || T1 === 'kurir') workMenu(p, T1);
  else if (T1 === 'polisi') workMenu(p, 'polisi');
  else if (T1 === 'rs') { const cost = Math.round((100 - player.hp) * 3); dialog({ ...h, text: 'Dokter siap membantu.', opts: [{ t: '🩺 Berobat sampai sehat', s: rupiah(cost), off: player.hp >= 99, fn: () => { if (spend(cost)) { player.hp = 100; toast('Kamu sehat kembali', 'good'); } } }, { t: '🩹 Beli P3K', s: rupiah(60), off: player.heals.fak >= 5, fn: () => { if (spend(60)) { player.heals.fak++; again(); } } }, jobOpt('medis')] }); }
  else if (T1 === 'spbu') { const c = player.vehicle || nearestCar(player, 7); if (!c) { dialog({ ...h, text: 'Bawa mobil ke dekat pompa untuk mengisi bensin.', opts: [] }); return; } const K = CAR_KINDS[c.kind], need = Math.max(0, K.tank - c.fuel), cost = Math.ceil(need * 4); dialog({ ...h, sub: `Tangki ${Math.round(c.fuel)} dari ${K.tank} liter`, opts: [{ t: '⛽ Isi penuh', s: rupiah(cost), off: need < 1, fn: () => { if (spend(cost)) { c.fuel = K.tank; sfx('pick'); toast('Tangki penuh', 'good'); } } }, { t: 'Isi 10 liter', s: rupiah(40), off: need < 10, fn: () => { if (spend(40)) { c.fuel += 10; sfx('pick'); again(); } } }] }); }
  else if (T1 === 'bengkel') bengkel(p, h);
  else if (T1 === 'dealer') { if (needKtp()) return; dialog({ ...h, sub: 'Mobil dikirim ke tepi jalan di depan', opts: Object.entries(CAR_KINDS).map(([k, K]) => ({ img: carThumb(k, { kei: 0xd8dcdf, evo: 0x9c1c22, mpv: 0xe9ebec, cross: 0xc4641f, suv: 0x24272b, pickup: 0x5c6b52, box: 0x1d3f73 }[k]), t: K.name, s: `${K.txt}<br>${Math.round(K.v * 3.6)} km/j · ${K.seats} kursi<br><b>${rupiah(K.price)}</b>`, off: rp.cash + rp.bank < K.price, fn: () => pickColor(p, k) })) }); }
  else if (T1 === 'baju') dialog({ ...h, text: 'Ganti gaya sesukamu. Bayar sekali untuk satu set.', opts: [{ t: '👕 Pilih baju', s: `${rupiah(150)} per set`, fn: () => openLook(150) }, ...UNIFORMS.slice(0, 4).map((u, i) => ({ t: `🪖 Kostum ${u.name}`, s: rupiah(900), fn: () => { if (spend(900)) { rp.look = { ...rp.look, uni: i }; rebody(); } } })), robOpt(p)] });
  else if (T1 === 'senjata') gunShop(p, h);
  else if (T1 === 'rumah' || T1 === 'kos') house(p, h);
}
function sellFish(k) { const n = rp.fish.reduce((a, b) => a + b, 0) * k; rp.fish = []; jobPay(n, 'Hasil jual ikan'); }
function jobOpt(id) { const J = JOBS[id]; return job && job.id === id ? { t: 'Berhenti bekerja', fn: () => endJob() } : { t: `${J.ico} Kerja: ${J.name}`, s: rp.ktp ? J.txt : 'Perlu KTP dari Balai Kota', off: !rp.ktp || stars() > 0, fn: () => startJob(id) }; }
function workMenu(p, id) { dialog({ ico: p.ico, title: p.name, sub: 'Lowongan', text: JOBS[id].txt, opts: [jobOpt(id)] }); }
function bengkel(p, h) {
  const c = player.vehicle || nearestCar(player, 6), lost = rp.cars.filter((o) => o.wreck), cost = c ? Math.ceil((c.maxHp - c.hp) * 1.4) : 0, again = () => bengkel(p, h);
  dialog({ ...h, text: c ? `${CAR_KINDS[c.kind].name}: kondisi ${Math.round(c.hp / c.maxHp * 100)}%` : 'Bawa mobil ke sini untuk diperbaiki atau dicat.', opts: [c && { t: '🔧 Perbaiki', s: rupiah(cost), off: c.hp > c.maxHp - 2, fn: () => { if (spend(cost)) { c.hp = c.maxHp; sfx('pick'); toast('Mobil seperti baru', 'good'); } } },
    c && !c.role && { t: '🎨 Cat ulang', s: `${rupiah(350)}${stars() ? ' · polisi bisa kehilangan jejak' : ''}`, fn: () => colorMenu('Warna baru', 350, (col) => { c.color = col; c.mesh.userData.paint.color.set(col); if (c.own) c.own.color = col; if (stars() && stars() < 4 && !LAW.seen) { LAW.v = 0; toast('Polisi tidak mengenali mobilmu lagi', 'good'); } }) },
    ...lost.map((o) => ({ t: `🛟 Klaim asuransi ${CAR_KINDS[o.kind].name}`, s: rupiah(CAR_KINDS[o.kind].price * 0.08), fn: () => { if (spend(Math.round(CAR_KINDS[o.kind].price * 0.08))) { delete o.wreck; o.hp = CAR_KINDS[o.kind].hp; o.fuel = 20; deliver(o, p); again(); } } }))] });
}
const COLOR_N = ['Putih', 'Perak', 'Hitam', 'Merah', 'Biru', 'Hijau zaitun', 'Cokelat', 'Abu muda', 'Abu tua', 'Oranye'];
function colorMenu(title, cost, fn) { dialog({ ico: '🎨', title, opts: CAR_COLORS.map((c, i) => ({ t: `<i class="sw2" style="background:#${c.toString(16).padStart(6, '0')}"></i>${COLOR_N[i]}`, fn: () => { if (cost && !spend(cost)) return; sfx('pick'); fn(c); } })), close: 'Batal' }); }
function pickColor(p, kind) { colorMenu(`${CAR_KINDS[kind].name}: pilih warna`, CAR_KINDS[kind].price, (color) => { const o = { kind, color, hp: CAR_KINDS[kind].hp, fuel: CAR_KINDS[kind].tank * 0.6 }; rp.cars.push(o); deliver(o, p); toast(`${CAR_KINDS[kind].name} resmi milikmu!`, 'good'); checkStory(); }); }
function deliver(o, at) {
  const old = cars.find((c) => c.own === o); if (old) { if (player.vehicle === old) return; removeCar(old); }
  const k = kerbSpot(at.x, at.y); if (!k) { toast('Tidak ada tempat parkir di sini. Coba di dekat jalan.', 'bad'); return false; }
  spawnOwn(o, k.x, k.y, k.angle); setGps(k.x, k.y, CAR_KINDS[o.kind].name, true); saveRp(); return true;
}
function spawnOwn(o, x, y, a) { const c = newCar(x, y, a, o.kind, o.color); c.own = o; c.hp = Math.max(60, o.hp || 0); c.fuel = o.fuel; c.keep = true; o.out = true; return c; }
const GUN_P = { p9: 1500, smg: 5200, sg: 4800, ar5: 9500, rk7: 10500, dmr: 12500, sr: 16000 }, AMMO_P = { '9mm': 60, 556: 110, 762: 120, '12g': 90, 300: 160 };
function gunShop(p, h) {
  if (needKtp()) return; const again = () => gunShop(p, h), own = (id) => player.weapons.some((w) => w && w.id === id);
  dialog({ ...h, sub: 'Memakai senjata di jalan mengundang polisi', opts: [...Object.keys(GUN_P).map((id) => ({ img: gunThumb(id, profile.gunSkin), t: WEAPONS[id].name, s: own(id) ? 'Sudah punya' : `Daya ${WEAPONS[id].dmg * WEAPONS[id].pellets} · <b>${rupiah(GUN_P[id])}</b>`, off: own(id) || rp.cash + rp.bank < GUN_P[id], fn: () => { if (!spend(GUN_P[id])) return; const D = WEAPONS[id], s = D.slot === 2 ? 2 : !player.weapons[0] ? 0 : !player.weapons[1] ? 1 : 0; player.weapons[s] = { id, mag: D.mag, auto: D.auto }; player.ammo[D.ammo] += D.mag * 2; sfx('pick'); saveRp(); again(); } })),
    ...[...new Set(player.weapons.filter(Boolean).map((w) => WEAPONS[w.id].ammo))].map((a) => ({ t: `Peluru ${AMMO[a].name} (${AMMO[a].box * 2})`, s: rupiah(AMMO_P[a]), fn: () => { if (spend(AMMO_P[a])) { player.ammo[a] = Math.min(400, player.ammo[a] + AMMO[a].box * 2); sfx('pick'); again(); } } })),
    { t: '🦺 Rompi level 2', s: rupiah(900), off: player.vest >= 2 && player.vestDur > 120, fn: () => { if (spend(900)) { player.vest = 2; player.vestDur = ARMOR_DUR[2]; again(); } } }, { t: '🎨 Cat senjata', fn: () => skinShop(p, h) }, player.weapons.some(Boolean) && robOpt(p)] });
}
function skinShop(p, h) { dialog({ ...h, title: 'Cat senjata', opts: GUN_SKINS.map((s, i) => { const own = i === 0 || profile.owned.s.includes(i) || i === profile.gunSkin, cost = Math.max(1, s.lvl - 1) * 300; return { img: gunThumb('ar5', i), t: s.name, s: profile.gunSkin === i ? 'Dipakai' : own ? 'Pakai' : rupiah(cost), fn: () => { if (!own) { if (!spend(cost)) return; profile.owned.s.push(i); } profile.gunSkin = i; saveProfile(); player.mesh.userData.gunKey = null; skinShop(p, h); } }; }), close: 'Kembali' }); }
function house(p, h) {
  if (!rp.homes.includes(p.id)) { if (needKtp()) return; dialog({ ...h, sub: 'Dijual', text: 'Punya rumah berarti bisa tidur, menyimpan keadaan, dan mulai dari sini.', opts: [{ t: '🔑 Beli', s: rupiah(p.price), off: rp.cash + rp.bank < p.price, fn: () => { if (spend(p.price)) { rp.homes.push(p.id); toast(`${p.label} sekarang rumahmu!`, 'good'); checkStory(); saveRp(); } } }] }); return; }
  dialog({ ...h, sub: 'Rumahmu', opts: [{ t: '🛌 Tidur 8 jam', s: 'Nyawa penuh, waktu berlalu', off: stars() > 0, fn: () => { rp.clock += 480; if (rp.clock >= 1440) { rp.clock -= 1440; rp.day++; } player.hp = 100; rp.food = Math.max(15, rp.food - 18); rp.water = Math.max(15, rp.water - 22); sky.t = 0; saveRp(); toast('Selamat pagi! Progres tersimpan.', 'good'); } }, { t: '👕 Ganti baju', s: 'Gratis di rumah', fn: () => openLook(0) }, { t: '🍳 Masak sendiri', s: rupiah(8), fn: () => { if (spend(8)) { rp.food = Math.min(100, rp.food + 50); rp.water = Math.min(100, rp.water + 40); sfx('pick'); } } }, ...rp.cars.filter((o) => !o.wreck).map((o) => ({ t: `🚗 Keluarkan ${CAR_KINDS[o.kind].name}`, fn: () => deliver(o, p) }))] });
}

// ---------- phone ----------
let phoneOpen = false, phoneTab = 'diri';
function togglePhone(v) { phoneOpen = v === undefined ? !phoneOpen : v; $('#phone').classList.toggle('hidden', !phoneOpen); if (phoneOpen) { if (dlg.open) closeDialog(true); renderPhone(); freeInput(); if (document.pointerLockElement) document.exitPointerLock(); } else requestLock(); }
function renderPhone() {
  const s = STORY[rp.story], bar = (n, v, c) => `<div class="phBar"><span>${n}</span><i><b style="width:${Math.round(v)}%;background:${c}"></b></i><em>${Math.round(v)}%</em></div>`; let h = '';
  if (phoneTab === 'diri') h = `<div class="phCard"><b>${playerName()}</b><small>${rp.ktp ? 'Warga resmi' : 'Belum punya KTP'} · hari ke-${rp.day} · ${clockTxt()}</small><div class="phMoney"><div><small>Dompet</small>${rupiah(rp.cash)}</div><div><small>Bank</small>${rupiah(rp.bank)}</div></div></div>${bar('Nyawa', player.hp, '#e2574c')}${bar('Kenyang', rp.food, '#e8a23a')}${bar('Minum', rp.water, '#3aa0e0')}<div class="phCard"><b>${s ? 'Tujuan: ' + s.t : 'Semua tujuan selesai'}</b><small>${s && s.prog ? s.prog() : s ? 'Hadiah ' + rupiah(s.pay) : 'Nikmati kotamu'}</small></div>`;
  if (phoneTab === 'gps') h = '<div class="phGrid">' + Object.entries(PLACE_T).filter(([k]) => places.some((p) => p.type === k)).map(([k, P]) => { const p = nearestPlace(k, player.x, player.y); return `<button data-go="${k}">${P.ico}<b>${P.name}</b><small>${Math.round(Math.hypot(p.x - player.x, p.y - player.y))} m</small></button>`; }).join('') + `</div>${gps.goal && !job ? '<button data-do="nogps">Hapus rute</button>' : ''}`;
  if (phoneTab === 'kerja') h = (job ? `<div class="phCard"><b>Sedang bekerja: ${JOBS[job.id].name}</b><small>${job.label || ''}</small></div><button data-do="stop">Berhenti bekerja</button>` : '') + Object.entries(JOBS).map(([k, J]) => `<button class="phRow" data-go="${J.place}"><span>${J.ico}</span><div><b>${J.name}</b><small>${J.txt}</small></div></button>`).join('');
  if (phoneTab === 'mobil') h = rp.cars.length ? rp.cars.map((o, i) => `<button class="phRow" data-car="${i}"${o.wreck ? ' disabled' : ''}><img alt="" src="${carThumb(o.kind, o.color)}"><div><b>${CAR_KINDS[o.kind].name}</b><small>${o.wreck ? 'Hancur. Klaim asuransi di bengkel.' : `Panggil ke sini · ${rupiah(50)}`}</small></div></button>`).join('') : '<div class="phCard"><b>Belum punya mobil</b><small>Beli di Dealer Mobil. Mobil pertama mulai ' + rupiah(CAR_KINDS.kei.price) + '.</small></div><button data-go="dealer">Tunjukkan dealer</button>';
  if (phoneTab === 'chat') h = chatHtml(); if (phoneTab === 'pemain') h = playersHtml();
  $('#phBody').innerHTML = h; if (phoneTab === 'chat') wireChat(); if (phoneTab === 'pemain') wirePlayers(); $('#phClock').textContent = clockTxt(); document.querySelectorAll('#phTabs button').forEach((b) => b.classList.toggle('active', b.dataset.t === phoneTab));
  $('#phBody').querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { togglePhone(false); if (job) endJob(); goPlace(b.dataset.go); }));
  $('#phBody').querySelectorAll('[data-car]').forEach((b) => b.addEventListener('click', () => { const o = rp.cars[+b.dataset.car]; togglePhone(false); if (cars.some((c) => c.own === o && c === player.vehicle)) return; if (stars()) { toast('Pengantar tidak mau datang saat kamu buron', 'bad'); return; } if (rp.cash + rp.bank >= 50) { if (deliver(o, player)) { spend(50); toast('Mobilmu sudah diantar. Lihat GPS.', 'good'); } } else toast('Uangmu tidak cukup', 'bad'); }));
  $('#phBody').querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.do === 'stop') endJob(); else clearGps(); renderPhone(); }));
}
document.querySelectorAll('#phTabs button').forEach((b) => b.addEventListener('click', () => { phoneTab = b.dataset.t; renderPhone(); }));
$('#phClose').addEventListener('click', () => togglePhone(false));

// ---------- cars: who may take what ----------
function rpMayEnter(c) { return !(c.role === 'police' && !c.job && c.siren && c.driver && stars() < 1); }
function rpEntered(c) {
  if (!opts.drvSeen) { opts.drvSeen = 1; saveOpts(); toast(isTouch ? 'GAS untuk jalan, panah kiri dan kanan untuk belok' : 'W gas · S rem · A/D belok · Spasi rem tangan · E klakson · F turun'); }
  c.siren = c.job ? c.siren : false; if (c.own || c.job) return; if (c.bot) botCarTaken(c); if (c.taken) return; c.taken = true; c.keep = true; c.traffic = false; const r = cars.filter((o) => o.taken && o !== c); if (r.length > 1) { r[0].keep = false; r[0].traffic = true; r[0].taken = false; }
  if (c.role === 'police') crime(2, 'Mencuri mobil polisi', 1); else if (witness(c.x, c.y, null, 38)) crime(1, 'Mencuri mobil', 1); else toast('Mobil ini bukan milikmu. Jangan sampai ketahuan.');
}

// ---------- fainting and arrest ----------
function placePlayer(p) { player.x = p.x; player.y = p.y; player.jy = 0; player.jv = 0; player.zAbs = undefined; player.mvx = player.mvy = 0; player.angle = Math.atan2(p.ny || 0, p.nx || 1); pitch = -0.06; camSmooth.init = false; camSmooth.ai = false; }
function curtain(title, text, then) { const c = $('#curtain'), n = matchNo; $('#cuT').textContent = title; $('#cuS').textContent = text; c.classList.remove('hidden'); setTimeout(() => { if (n === matchNo) then(); }, 1500); setTimeout(() => c.classList.add('hidden'), 2900); }
function rpDeath() {
  rp.stats.deaths++; endJob(true); RP.rob = null; const fee = Math.min(1500, Math.round(rp.cash * 0.1) + 50); stopEngine();
  curtain('KAMU PINGSAN', `Dirawat di rumah sakit. Biaya ${rupiah(fee)}.`, () => { spend(fee, true); const p = nearestPlace('rs', player.x, player.y); revive(p); resetLaw(); });
}
function revive(p) { clearPeople(); Object.assign(player, { alive: true, hp: 75, posture: 'stand', deadT: 0, vehicle: null, seat: null, zip: null, stamina: 100, reloadT: 0, healT: 0, safeT: gameTime + 6 }); player.mesh.visible = true; player.mesh.userData.dead = 0; rp.food = Math.max(rp.food, 40); rp.water = Math.max(rp.water, 40); placePlayer(p); saveRp(); if (!gps.goal) storyGps(); }
function clearPeople() { for (const b of bots) if (b.follow) endFollow(b); for (const e of entities.slice()) if (e.npc && !e.job && !e.vehicle) freeNpc(e); for (const c of cars.slice()) if (c.role === 'police' && c !== player.vehicle && !c.job) removeCar(c); }
function rpBusted(self) {
  if (RP.busting) return; RP.busting = true; const s = Math.max(1, stars()), fine = Math.round(Math.min((rp.cash + rp.bank) * 0.5, s * (self ? 150 : 350))); rp.stats.busted++; endJob(true); RP.rob = null; if (player.vehicle) { player.vehicle.speed = 0; exitVehicle(player, true); } player.safeT = gameTime + 8;
  curtain('DITANGKAP', `Denda ${rupiah(fine)}${player.weapons.some(Boolean) && !self ? ', senjatamu disita' : ''}.`, () => { spend(fine, true); if (!self) { player.weapons = [null, null, null]; player.slot = -1; } revive(nearestPlace('polisi', player.x, player.y)); player.hp = Math.max(player.hp, 80); resetLaw(); RP.busting = false; });
}

// ---------- clock and sky ----------
const sky = { t: 0, rain: 0, rainTo: 0, rainT: 200 };
const nightK = () => { const h = rp.clock / 60; return h < 5 || h >= 19.5 ? 1 : h < 6.5 ? 1 - (h - 5) / 1.5 : h >= 18 ? (h - 18) / 1.5 : 0; };
const clockTxt = () => `${String(Math.floor(rp.clock / 60)).padStart(2, '0')}.${String(Math.floor(rp.clock % 60)).padStart(2, '0')}`;
function updateSky(dt) {
  rp.clock += dt; if (rp.clock >= 1440) { rp.clock -= 1440; rp.day++; }
  sky.rainT -= dt; if (sky.rainT <= 0) { sky.rainTo = sky.rainTo ? 0 : 1; sky.rainT = sky.rainTo ? rand(90, 170) : rand(280, 620); }
  if (opts.wx === 'siang') { sky.rainTo = 0; } sky.rain += clamp(sky.rainTo - sky.rain, -dt / 14, dt / 14);
  sky.t -= dt; if (sky.t > 0) return; sky.t = 0.8;
  const h = rp.clock / 60, K = [[0, 'malam'], [4.8, 'malam'], [5.9, 'senja'], [7.4, 'siang'], [16.4, 'siang'], [17.9, 'senja'], [19.3, 'malam'], [24, 'malam']]; let i = 0; while (i < K.length - 2 && h >= K[i + 1][0]) i++;
  const day = opts.wx === 'siang'; blendSky(day ? 'siang' : K[i][1], day ? 'siang' : K[i + 1][1], day ? 0 : (h - K[i][0]) / (K[i + 1][0] - K[i][0]), sky.rain);
}
const headL = new T.SpotLight(0xfff1d6, 0, 46, 0.52, 0.65, 1.1); scene.add(headL); scene.add(headL.target);

// ---------- session ----------
const playCity = (fresh) => withLoading('Menyiapkan kota...', () => startCity(fresh === true));
function startCity(fresh) {
  lastTraining = false; training = null; $('#trainBox').classList.add('hidden'); prepareSession();
  if (fresh) { const L = rp.look; rp = JSON.parse(JSON.stringify(RP_DEF)); rp.look = L; }
  if (!rp.look) rp.look = Object.assign({}, DEFAULT_CIV);
  const old = store.get('zt_prof', null); if (!rp.gift && old && old.coins > 0) { rp.gift = true; rp.bank += Math.min(3000, old.coins); }
  RP = null; newWorld(); resetLaw(); job = null; clearGps(); RP = { rob: null, saveT: 8, tick: 0, busting: false };
  const name = playerName(); try { localStorage.setItem('zt_name', name); } catch (e) {}
  const home = rp.homes.length ? placeById(rp.homes[rp.homes.length - 1]) : null, st0 = nearestPlace('balai', WORLD / 2, WORLD / 2); let s = rp.pos;
  if (!s || inWater(s.x, s.y) || islandD(s.x, s.y) < 4 || !navFree(s.x, s.y)) { const q = home || walkSpot(70, 130, st0); s = { x: q.x, y: q.y, a: 0 }; }
  spawnPlayer(name, s.x, s.y); player.angle = s.a || 0; player.hp = Math.max(30, rp.hp);
  if (rp.guns) { const G = rp.guns; player.weapons = G.w || player.weapons; Object.assign(player.ammo, G.a); Object.assign(player.heals, G.h); Object.assign(player.nades, G.n); player.scope = G.s || 0; [player.vest, player.vestDur] = G.v || [0, 0]; [player.helmet, player.helmetDur] = G.hl || [0, 0]; }
  player.slot = -1; for (const o of rp.cars) if (!o.wreck && o.out && o.x !== undefined) { const k = navFree(o.x, o.y) ? { x: o.x, y: o.y, angle: o.angle } : kerbSpot(o.x, o.y), c = spawnOwn(o, k.x, k.y, k.angle); for (const q of cars.slice()) if (q !== c && d2(q.x, q.y, c.x, c.y) < 25) removeCar(q); }
  clearOfCars(); startPlayers(); sky.t = 0; sky.rain = sky.rainTo = 0; sky.rainT = rand(240, 500); beginPlay(); updateCamera(0.016); viewFr.setFromProjectionMatrix(viewM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  updateWorldCull(true); for (let k = 0; k < 40; k++) { CITY.t = 0; updateCity(0.01); } updateSky(0.01); storyGps(); warmShaders();
  if (!rp.seen) { rp.seen = true; dialog({ ico: '👋', title: `Selamat datang, ${name}`, sub: 'Hari pertamamu di kota ini', text: 'Kamu baru turun dari kapal dengan sedikit uang di dompet. Buat KTP, cari kerja, beli mobil, lalu cari rumah. Ikuti garis ungu di peta. Patuhi aturan, atau polisi akan mengejarmu.', opts: [], close: 'Mulai hidup baru' }); }
  saveRp();
}
// the save keeps the car's own spot while driving, so step out beside the car instead of waking up inside it
function clearOfCars() { const c = cars.find((o) => d2(o.x, o.y, player.x, player.y) < 9 && carCircles(o).some((p) => d2(p.x, p.y, player.x, player.y) < (CAR_R + 0.5) ** 2)); if (!c) return; const a = player.angle; player.vehicle = c; exitVehicle(player, true); player.angle = a; player.zAbs = undefined; }
function leaveCity() { saveRp(); stopPlayers(); endJob(true); resetLaw(); if (dlg.open) closeDialog(true); if (phoneOpen) { phoneOpen = false; $('#phone').classList.add('hidden'); } if (lookEd.open) closeLook(false); RP = null; stopEngine(); clearGps(); headL.intensity = 0; if (siren) siren.gain.value = 0; for (const e of entities.slice()) if (e.npc) freeNpc(e); enterLobby(); }
function updateRp(dt) {
  const p = player; updateSky(dt); updateCity(dt); updateLaw(dt); updateJob(dt); updatePlayers(dt); updateGps(dt); rp.stats.time += dt;
  if (p.vehicle) { rp.stats.drive += Math.abs(p.vehicle.speed) * dt; if (p.vehicle.fuel <= 0 && !(RP.fuelT > gameTime)) { RP.fuelT = gameTime + 12; toast('Bensin habis! Panggil mobil lain atau jalan kaki ke SPBU.', 'bad'); } else if (p.vehicle.fuel < 5 && p.vehicle.fuel > 0 && !p.vehicle.lowW) { p.vehicle.lowW = true; toast('Bensin hampir habis. Cari SPBU.', 'bad'); } }
  for (const c of cars) if (c.own && c.wreck && !c.own.wreck) { c.own.wreck = true; c.own.out = false; toast('Mobilmu hancur. Klaim asuransi di bengkel.', 'bad'); c.keep = false; }
  if (p.alive) { const run = p.sprinting ? 1.7 : 1; rp.food = Math.max(0, rp.food - dt * 0.05 * run); rp.water = Math.max(0, rp.water - dt * 0.068 * run); if (rp.food <= 0 || rp.water <= 0) { if (p.hp > 15) p.hp -= dt * 0.6; if (!(RP.hungT > gameTime)) { RP.hungT = gameTime + 45; toast(rp.food <= 0 ? 'Kamu kelaparan. Cari warung.' : 'Kamu kehausan. Cari minum.', 'bad'); } } else if (p.hp < 60 && rp.food > 50 && rp.water > 50) p.hp += dt * 0.4; if (p.sprinting && rp.water < 15) p.stamina = Math.max(0, p.stamina - dt * 8); }
  if (RP.rob) { const r = RP.rob; r.t += dt; if (d2(p.x, p.y, r.p.x, r.p.y) > 16) { toast('Perampokan batal', 'bad'); RP.rob = null; } else if (r.t > 9) { RP.rob = null; earn(r.p.type === 'bank' ? randi(2200, 4200) : randi(350, 950), 'Uang kasir. Kabur!'); } }
  RP.tick -= dt; if (RP.tick <= 0) { RP.tick = 0.7; checkStory(); }
  RP.saveT -= dt; if (RP.saveT <= 0) { RP.saveT = 10; saveRp(); }
}
function syncRp() {
  syncPlaces(); const j = job && job.tx !== undefined && job.stage !== 'car'; jobRing.visible = !!j; if (j) { const r = clamp(job.r * 0.55, 1.1, 4.5), t = 1 + Math.sin(performance.now() / 260) * 0.05; jobRing.position.set(job.tx, hAt(job.tx, job.ty), job.ty); jobRing.scale.set(r * t, 1, r * t); }
  const c = player.vehicle, on = c && WX.glow > 0.3 ? clamp((WX.glow - 0.3) * 2, 0, 1) : 0; headL.intensity = on * 130; if (on) { const fx = Math.cos(c.angle), fy = Math.sin(c.angle), h = hC(c, c.x, c.y); headL.position.set(c.x + fx * 2, h + 1, c.y + fy * 2); headL.target.position.set(c.x + fx * 18, h - 0.2, c.y + fy * 18); headL.target.updateMatrixWorld(); }
  if (lookEd.open) player.mesh.rotation.y += Math.PI;
}

// ---------- clothes and looks (lobby: free, shop: one price for the set) ----------
const lookEd = { open: false, L: null, old: null, cost: 0 };
function rebody() { if (RP && player) { dropBody(player.mesh, scene); player.mesh = buildHuman(playerLook()); scene.add(player.mesh); saveRp(); } else { store.set('zt_rp', rp); buildLobbyChar(); } }
function openLook(cost) { lookEd.open = true; lookEd.cost = cost || 0; lookEd.old = rp.look; rp.look = Object.assign({}, DEFAULT_CIV, rp.look || {}); delete rp.look.uni; lookEd.start = JSON.stringify(rp.look); $('#lookEd').classList.remove('hidden'); $('#leTitle').textContent = cost ? 'Toko Baju' : 'Penampilan'; if (document.pointerLockElement) document.exitPointerLock(); freeInput(); rebody(); renderLook(); }
function closeLook(ok) { if (ok && lookEd.cost && JSON.stringify(rp.look) !== lookEd.start && !spend(lookEd.cost)) ok = false; if (!ok) rp.look = lookEd.old || Object.assign({}, DEFAULT_CIV); lookEd.open = false; $('#lookEd').classList.add('hidden'); rebody(); if (RP) requestLock(); }
function renderLook() {
  const L = rp.look, seg = (k, O) => `<div class="seg">${Object.entries(O).map(([v, n]) => `<button data-k="${k}" data-v="${v}" class="${String(L[k]) === v ? 'active' : ''}">${n}</button>`).join('')}</div>`, sw = (k, A) => `<div class="sws">${A.map((c) => `<button data-k="${k}" data-c="${c}" class="${L[k] === c ? 'active' : ''}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="warna"></button>`).join('')}</div>`;
  const hc = L.hair === 'hijab' || L.hair === 'topi' ? CIV_C.top : CIV_C.hair;
  $('#leBody').innerHTML = (lookEd.cost ? '' : `<label>Tubuh</label>${seg('female', { false: 'Pria', true: 'Wanita' })}<label>Wajah</label>${seg('face', FACES)}<label>Warna kulit</label>${sw('skin', SKIN_TONES)}`) + `<label>Rambut</label>${seg('hair', HAIRS)}${L.hair === 'botak' ? '' : sw('hairC', hc)}<label>Atasan</label>${seg('top', TOPS)}${sw('topC', CIV_C.top)}<label>Bawahan</label>${seg('bottom', BOTTOMS)}${sw('botC', CIV_C.bottom)}<label>Sepatu</label>${sw('shoeC', CIV_C.shoe)}`;
  $('#leOk').textContent = lookEd.cost ? `Beli ${rupiah(lookEd.cost)}` : 'Simpan';
  $('#leBody').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.k; rp.look = Object.assign({}, rp.look, { [k]: b.dataset.c !== undefined ? +b.dataset.c : k === 'female' ? b.dataset.v === 'true' : b.dataset.v }); if (k === 'hair') rp.look.hairC = (rp.look.hair === 'hijab' || rp.look.hair === 'topi' ? CIV_C.top : CIV_C.hair)[1]; const y = $('#leBody').scrollTop; rebody(); renderLook(); $('#leBody').scrollTop = y; }));
}
$('#leOk').addEventListener('click', () => closeLook(true)); $('#leNo').addEventListener('click', () => closeLook(false));

// ---------- HUD ----------
function rpPrompt() { if (!player.alive || rpBusy() || player.seat || player.zip) return null; return player.vehicle ? rpCarAction() : rpAction(); }
function drawRpHud(small, m) {
  drawBotTags();
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(8,12,18,0.5)'; roundRect(10, 10, 176, 70, 8); ctx.fill();
  ctx.fillStyle = '#7be08f'; ctx.font = font(17, true); ctx.fillText(rupiah(rp.cash), 20, 25); ctx.font = font(11); ctx.fillStyle = '#b9c4d0'; ctx.fillText(`Bank ${rupiah(rp.bank)}`, 20, 42);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.font = font(12, true); ctx.fillText(clockTxt(), 177, 42); ctx.textAlign = 'left';
  [['🍚', rp.food, '#e8a23a'], ['💧', rp.water, '#3aa0e0']].forEach(([i, v, c], k) => { const x = 20 + k * 80; ctx.font = font(11); ctx.fillStyle = '#fff'; ctx.fillText(i, x, 63); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x + 18, 60, 50, 6); ctx.fillStyle = v < 20 ? '#e64a3a' : c; ctx.fillRect(x + 18, 60, 50 * v / 100, 6); });
  const s = stars(); if (s || LAW.v > 0.3) { ctx.font = font(small ? 17 : 24, true); ctx.textAlign = 'right'; const blink = !LAW.seen && s && Math.floor(performance.now() / 300) % 2; for (let i = 0; i < 5; i++) { ctx.fillStyle = i < s ? (blink ? 'rgba(242,193,78,0.35)' : '#f2c14e') : 'rgba(255,255,255,0.22)'; ctx.fillText('★', W - m - 20 - (4 - i) * (small ? 17 : 25), 24); } }
  // goal: the job first, then the story
  const J = jobText(), st = STORY[rp.story]; let t = null, sub = '', late = false; if (J) { t = J.t; sub = J.s; late = J.late; } else if (gps.goal && gps.goal.own) { t = gps.goal.name; sub = `${Math.round(gps.len)} m lewat jalan`; } else if (st) { t = st.t; sub = st.prog ? st.prog() : gps.goal ? `${Math.round(gps.len)} m · ikuti garis ungu di peta` : ''; }
  if (t) { ctx.textAlign = 'center'; ctx.font = font(small ? 13 : 15, true); const w = Math.max(ctx.measureText(t).width, sub.length * 5.6) + 28, y = 60; ctx.fillStyle = 'rgba(8,12,18,0.5)'; roundRect(W / 2 - w / 2, y, w, sub ? 38 : 24, 8); ctx.fill(); ctx.fillStyle = '#ffd36b'; ctx.fillText(t, W / 2, y + 13); if (sub) { ctx.font = font(11); ctx.fillStyle = late ? '#ff8a7a' : '#dfe6ee'; ctx.fillText(sub, W / 2, y + 28); } }
  const bar = LAW.arrest > 0.15 ? ['Menyerah...', LAW.arrest / (player.vehicle ? 2.2 : 1.6), '#5aa0ff'] : RP.rob ? ['Menguras kasir, jangan pergi!', RP.rob.t / 9, '#ffb03a'] : job && job.doing ? ['Memberi pertolongan...', job.prog / 3.2, '#7fe37f'] : null;
  if (bar) { const w = 220, x = W / 2 - w / 2, y = H * 0.6; ctx.textAlign = 'center'; ctx.font = font(13, true); ctx.fillStyle = '#fff'; ctx.fillText(bar[0], W / 2, y - 12); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x, y, w, 8); ctx.fillStyle = bar[2]; ctx.fillRect(x, y, w * clamp(bar[1], 0, 1), 8); }
}
// places, jobs, police and people on the map
function drawRpMap(ox, oy, s, full, rx, ry, rw) {
  drawGps(ox, oy, s, full ? 4 : 3); const inV = (x, y, p) => x > rx + p && x < rx + rw - p && y > ry + p && y < ry + rw - p;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const st = STORY[rp.story];
  for (const p of places) { if ((p.type === 'rumah' || p.type === 'atm') && !rp.homes.includes(p.id) && !(full && s > 0.4)) continue; const x = ox + p.x * s, y = oy + p.y * s; if (!inV(x, y, 6)) continue; const r = full ? 8 : 8; ctx.fillStyle = rp.homes.includes(p.id) ? '#2f9e4a' : 'rgba(14,20,28,0.85)'; circle(x, y, r); ctx.fill(); ctx.font = font(r * 1.25); ctx.fillStyle = '#fff'; ctx.fillText(p.ico, x, y + 0.5); }
  for (const c of cars) if (c.own && !c.wreck && c !== player.vehicle) { const x = ox + c.x * s, y = oy + c.y * s; if (inV(x, y, 4)) { ctx.fillStyle = '#4fd0ff'; circle(x, y, 4.5); ctx.fill(); ctx.strokeStyle = '#05202c'; ctx.lineWidth = 1.5; ctx.stroke(); } }
  drawBotDots(ox, oy, s, full, inV);
  if (stars()) for (const e of entities) if (e.npc === 'cop' && e.alive) { const x = ox + e.x * s, y = oy + e.y * s; if (inV(x, y, 3)) { ctx.fillStyle = Math.floor(performance.now() / 250) % 2 ? '#ff4a3a' : '#4a8aff'; circle(x, y, 4); ctx.fill(); } }
  const g = gps.goal; if (g) { let x = ox + g.x * s, y = oy + g.y * s; const c0 = rx + rw / 2, c1 = ry + rw / 2; if (!inV(x, y, 8)) { const dx = x - c0, dy = y - c1, k = (rw / 2 - 9) / Math.max(Math.abs(dx), Math.abs(dy)); x = c0 + dx * k; y = c1 + dy * k; } ctx.fillStyle = '#c77dff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 6, y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
}
