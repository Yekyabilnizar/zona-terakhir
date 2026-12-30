'use strict';
// ---------- pekerjaan: taksi, kurir, paramedis, polisi, nelayan ----------
const JOBS = {
  taksi: { name: 'Sopir taksi', ico: '🚕', place: 'taksi', txt: 'Jemput penumpang dan antar tepat waktu. Bayaran turun kalau mobil sering menabrak.', car: ['mpv', 0xd9a441, 'taxi'] },
  kurir: { name: 'Kurir paket', ico: '📦', place: 'kurir', txt: 'Bawa truk boks dan serahkan paket di depan pintu pelanggan.', car: ['box', 0x1d3f73, null] },
  medis: { name: 'Paramedis', ico: '🚑', place: 'rs', txt: 'Tolong warga yang terluka lalu bawa ke rumah sakit.', car: ['mpv', 0xf2f2f0, 'ambulance'] },
  polisi: { name: 'Polisi', ico: '👮', place: 'polisi', txt: 'Kejar dan tangkap pencuri. Tidak boleh sedang buron.', car: ['suv', 0xe9ebec, 'police'] },
  nelayan: { name: 'Nelayan', ico: '🎣', place: 'ikan', txt: 'Memancing di dermaga, lalu jual ikannya. Tidak perlu mobil.' },
};
let job = null;
function jobTarget(x, y, label, r) { Object.assign(job, { tx: x, ty: y, label, r: r || 3 }); setGps(x, y, label); }
function walkSpot(lo, hi, from) {
  const f = from || player; for (let k = 0; k < 400; k++) {
    const q = pick(NG.nodes); if (q.off || q.dead || q.r.ramp || Math.abs(q.z - hAt(q.x, q.y)) > 0.6) continue; const d = Math.hypot(q.x - f.x, q.y - f.y); if (d < lo || d > hi) continue;
    const s = Math.random() < 0.5 ? 1 : -1, o = q.r.w / 2 + 1.1, x = q.x - q.dy * o * s, y = q.y + q.dx * o * s; if (navFree(x, y) && circleFree(x, y, 0.5) && !inWater(x, y)) return { x, y, q };
  }
  const q = nearestNode(f.x + lo, f.y); return { x: q.x, y: q.y, q };
}
function doorSpot(lo, hi) { for (let k = 0; k < 300; k++) { const b = pick(buildings); if (b.tower || b.station) continue; const d = Math.hypot(b.x - player.x, b.y - player.y); if (d < lo || d > hi) continue; const f = frontOf(b); if (f && !places.some((p) => d2(p.x, p.y, f.x, f.y) < 36)) return f; } return walkSpot(lo, hi); }
const holdNpc = (kind, x, y, look) => { const e = makeNpc(kind, x, y, look); e.job = true; e.ai = { hold: { face: player }, path: [], t: 0 }; return e; };
function releaseNpc(e) { if (!e || e.gone || !entities.includes(e)) return; e.job = null; e.npc = 'ped'; e.posture = e.alive ? 'stand' : 'dead'; const q = nearestNode(e.x, e.y, gH(e)); e.ai = { path: [], cur: q, prev: null, hx: q.dx, hy: q.dy, sd: 1, spd: 0.3, cd: 0, t: 0, idle: 0.5, flee: 0 }; }
function jobPay(n, txt) { const F = followers(); if (F.length) { n *= 1.2; txt += ', bonus kerja bareng'; for (const b of F) { b.B.cash += n * 0.3; b.B.rel = Math.min(100, b.B.rel + 5); } } n = Math.round(n / 5) * 5; earn(n, txt); rp.stats.jobs++; rp.stats.earned += n; }
function startJob(id) {
  endJob(true); const J = JOBS[id], p = nearestPlace(J.place, player.x, player.y); job = { id, n: 0, stage: 'car', prog: 0, dmg: 0, home: p };
  if (J.car) {
    const k = kerbSpot(p.x, p.y) || { x: p.x, y: p.y, angle: 0 }, c = newCar(k.x, k.y, k.angle, J.car[0], J.car[1], J.car[2]); c.keep = true; c.job = true; c.fuel = CAR_KINDS[c.kind].tank; job.car = c;
    jobTarget(k.x, k.y, 'Naik ke mobil kerja', 0.1);
  } else { job.stage = 'idle'; job.tx = undefined; }
  toast(`Mulai kerja: ${J.name}`, 'good');
}
function endJob(quiet) {
  if (!job) return; const j = job; job = null; releaseNpc(j.npc); if (jobRing) jobRing.visible = false; clearGps();
  if (j.car && !j.car.gone) { j.car.keep = false; j.car.job = false; j.car.siren = false; j.car.traffic = true; }
  if (!quiet) toast('Kamu berhenti bekerja');
}
function jobCarLost() { if (job && job.car && job.car.wreck) { toast('Mobil kerja hancur. Kamu dipecat hari ini.', 'bad'); spend(200, true); endJob(true); } }
function jobCrash(impact) { if (job) job.dmg += impact > 12 ? 2 : 1; }
function jobHurt(t) { if (job && t === job.npc && job.id !== 'polisi') { toast('Pelanggan ketakutan. Pekerjaan batal.', 'bad'); endJob(true); } }
function jobKilled(t) { if (job && t === job.npc) { if (job.id === 'polisi') { jobPay(250, 'Pencuri lumpuh'); job.npc = null; nextTask(); } else { toast('Pelangganmu celaka. Pekerjaan batal.', 'bad'); job.npc = null; endJob(true); } } }
const inJobCar = () => job && job.car && player.vehicle === job.car;
function nextTask() {
  job.n++; job.prog = 0; job.dmg = 0;
  if (job.id === 'taksi') { const s = walkSpot(90, 330); job.npc = holdNpc('ped', s.x, s.y); job.stage = 'jemput'; job.q = s.q; jobTarget(s.x, s.y, `Jemput ${job.npc.name}`, 9); }
  if (job.id === 'kurir') { if (job.n > 4) { job.stage = 'pulang'; const k = kerbSpot(job.home.x, job.home.y); jobTarget(k.x, k.y, 'Kembalikan truk ke gudang', 10); return; } const f = doorSpot(110, 420); job.npc = holdNpc('ped', f.x, f.y); job.stage = 'paket'; job.d = Math.hypot(f.x - player.x, f.y - player.y); jobTarget(f.x, f.y, `Paket ${job.n}/4 untuk ${job.npc.name}`, 2.2); }
  if (job.id === 'medis') { const s = walkSpot(120, 420); job.npc = holdNpc('body', s.x, s.y, castLook()); job.npc.posture = 'prone'; job.npc.ai = { hold: {}, t: 0, path: [] }; job.stage = 'korban'; jobTarget(s.x, s.y, `Tolong ${job.npc.name}`, 2.2); job.car.siren = true; }
  if (job.id === 'polisi') { const s = walkSpot(110, 300); const e = holdNpc('thief', s.x, s.y); e.ai = { path: [], cur: s.q, flee: 0, fx: player.x, fy: player.y, t: 0, sp: 0.6, burst: 0 }; job.npc = e; job.stage = 'kejar'; jobTarget(s.x, s.y, 'Tangkap pencuri', 2); job.car.siren = true; }
}
function updateThief(e, dt) {
  const a = e.ai, d = Math.hypot(player.x - e.x, player.y - e.y);
  if (d < 45) { a.burst -= dt; if (a.burst <= 0) { a.run = !a.run; a.burst = a.run ? rand(4, 7) : rand(3, 4.5); } a.sp = a.run ? 1 : 0.78; a.flee = 2; a.fx = player.x; a.fy = player.y; } else if (!(a.flee > 0)) { a.flee = 3; a.sp = 0.45; a.fx = e.x + rand(-5, 5); a.fy = e.y + rand(-5, 5); }
  e.npc = 'ped'; updatePed(e, dt); e.npc = 'thief';
}
function updateJob(dt) {
  if (!job) return; const p = player, j = job, c = j.car, near = j.tx !== undefined && Math.hypot(p.x - j.tx, p.y - j.ty) < j.r, stopped = inJobCar() && Math.abs(c.speed) < 1;
  if (j.id !== 'nelayan' && stars() >= 2) { toast('Kamu buron. Pekerjaan dihentikan.', 'bad'); endJob(true); return; }
  if (c && !inJobCar() && d2(p.x, p.y, c.x, c.y) > 180 * 180) { toast('Kamu meninggalkan mobil kerja.', 'bad'); endJob(true); return; }
  if (j.stage === 'car') { if (inJobCar()) nextTask(); else { j.tx = c.x; j.ty = c.y; } return; }
  if (j.time > 0) j.time -= dt;
  if (j.id === 'taksi') {
    if (j.stage === 'jemput' && near && stopped) {
      const nm = j.npc.name; freeNpc(j.npc); j.npc = null; sfx('door', c.x, c.y); const s = walkSpot(260, 760), r = roadRoute(nearestNode(p.x, p.y), nearestNode(s.x, s.y)); let L = 0; if (r) for (let i = 1; i < r.length; i++) L += Math.hypot(r[i].x - r[i - 1].x, r[i].y - r[i - 1].y); L = Math.max(L, 200);
      j.stage = 'antar'; j.dmg = 0; j.fare = 140 + L * 0.55; j.time = L / 9 + 25; j.nm = nm; jobTarget(s.x, s.y, `Antar ${nm}`, 9); toast(`${nm}: "Tolong antar saya, ya."`);
    } else if (j.stage === 'antar' && near && stopped) { const late = j.time <= 0, k = (late ? 0.7 : 1.15) * Math.max(0.4, 1 - j.dmg * 0.08); jobPay(j.fare * k, late ? 'Ongkos, sedikit terlambat' : 'Ongkos dan tip'); const e = makeNpc('ped', c.x + Math.sin(c.angle) * 2, c.y - Math.cos(c.angle) * 2); releaseNpc(e); sfx('door', c.x, c.y); j.time = 0; nextTask(); }
  } else if (j.id === 'kurir') {
    if (j.stage === 'pulang' && near && stopped) { jobPay(600, 'Bonus semua paket terkirim'); endJob(true); }
  } else if (j.id === 'medis') {
    if (j.stage === 'antar' && near && stopped) { const k = j.time > 0 ? 1 : 0.6; jobPay((620 + j.d * 0.5) * k, j.time > 0 ? 'Pasien selamat' : 'Pasien terlambat dibawa'); if (c) c.siren = false; j.time = 0; nextTask(); }
  } else if (j.id === 'polisi' && j.npc) {
    j.gt = (j.gt || 0) - dt; if (j.gt <= 0) { j.gt = 1; j.tx = j.npc.x; j.ty = j.npc.y; if (gps.goal) { gps.goal.x = j.tx; gps.goal.y = j.ty; } }
    if (!p.vehicle && d2(p.x, p.y, j.npc.x, j.npc.y) < 1.7 * 1.7) { const e = j.npc; j.npc = null; e.ai = { hold: { face: p }, path: [], t: 0 }; e.npc = 'ped'; sfx('hit', e.x, e.y); jobPay(850, 'Pencuri tertangkap'); setTimeout(() => { if (!e.gone && entities.includes(e)) freeNpc(e); }, 2500); nextTask(); }
  }
  // actions that take a moment
  if (j.doing) { j.prog += dt; p.posture = 'crouch'; if (p.moving || !near) { j.doing = false; j.prog = 0; p.posture = 'stand'; } else if (j.prog > 3.2) { j.doing = false; j.prog = 0; p.posture = 'stand'; const nm = j.npc.name; freeNpc(j.npc); j.npc = null; j.stage = 'antar'; const rs = nearestPlace('rs', p.x, p.y), k = kerbSpot(rs.x, rs.y); j.d = Math.hypot(rs.x - p.x, rs.y - p.y); j.time = j.d / 7 + 40; jobTarget(k.x, k.y, `Bawa ${nm} ke rumah sakit`, 10); toast(`${nm} sudah di ambulans`); } }
  if (j.fish) { j.fish.t -= dt; if (j.fish.t <= 0) { if (!j.fish.bite) { j.fish.bite = true; j.fish.t = 1.5; sfx('msg'); buzz(80); } else { j.fish = null; toast('Ikannya lepas'); } } if (j.fish && p.moving) { j.fish = null; toast('Pancing ditarik'); } }
}
const FISH = [['Teri', 0.4, 60], ['Kembung', 0.8, 110], ['Kakap', 2.2, 260], ['Kerapu', 3.6, 420], ['Tuna', 9, 900]];
// the job's own entry for the action button
function jobAction() {
  const j = job; if (!j || player.vehicle) return null; const near = j.tx !== undefined && Math.hypot(player.x - j.tx, player.y - j.ty) < j.r + 0.4;
  if (j.id === 'kurir' && j.stage === 'paket' && near) return { label: 'Serahkan paket', fn: () => { const e = j.npc; j.npc = null; jobPay(230 + j.d * 0.45, 'Paket diterima'); releaseNpc(e); nextTask(); } };
  if (j.id === 'medis' && j.stage === 'korban' && near && !j.doing) return { label: 'Tolong pasien', fn: () => { j.doing = true; j.prog = 0; } };
  if (j.id === 'nelayan') {
    if (j.fish) return { label: j.fish.bite ? 'TARIK!' : 'Menunggu ikan...', hot: j.fish.bite, fn: () => { if (j.fish.bite) { const f = FISH[+weighted({ 0: 30, 1: 32, 2: 22, 3: 12, 4: 4 })]; rp.fish = rp.fish || []; rp.fish.push(f[2]); toast(`Dapat ${f[0]}! (${rupiah(f[2])})`, 'good'); sfx('cash'); } else toast('Terlalu cepat, tunggu pelampung bergerak'); j.fish = null; } };
    const p = nearestPlace('ikan', player.x, player.y); if (d2(p.x, p.y, player.x, player.y) < 12 * 12 && d2(p.x, p.y, player.x, player.y) > 1.8 * 1.8) return { label: 'Lempar pancing', fn: () => { j.fish = { t: rand(3, 8), bite: false }; } };
  }
  return null;
}
function jobText() {
  if (!job) return null; const j = job, d = j.tx !== undefined ? Math.round(Math.hypot(player.x - j.tx, player.y - j.ty)) : 0;
  if (j.id === 'nelayan') return { t: `Nelayan · ${(rp.fish || []).length} ikan`, s: j.fish ? (j.fish.bite ? 'Tarik sekarang!' : 'Menunggu ikan menggigit...') : 'Menjauh sedikit dari lingkaran, lalu lempar pancing. Jual di lingkaran.' };
  const tm = j.time > 0 ? ` · ${Math.floor(j.time / 60)}:${String(Math.floor(j.time % 60)).padStart(2, '0')}` : '';
  return { t: j.label, s: `${d} m${tm}${j.stage === 'antar' && j.dmg ? ' · penumpang tidak nyaman' : ''}`, late: j.time !== undefined && j.time <= 10 && j.stage === 'antar' };
}
