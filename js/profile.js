'use strict';
// ---------- profile: gun paint, weapon list, citizen's record (goals and totals), panel helpers ----------
const profile = Object.assign({ gunSkin: 0, owned: { u: [], s: [] }, trainBest: 0, trainRuns: 0 }, store.get('zt_prof', {}));
function saveProfile() { store.set('zt_prof', profile); }

const ACHS = [
  { n: 'Warga resmi', d: 'Punya KTP', v: () => (rp.ktp ? 1 : 0), goal: 1 },
  { n: 'Pekerja keras', d: 'Menyelesaikan 25 tugas kerja', v: () => rp.stats.jobs, goal: 25 },
  { n: 'Jutawan', d: 'Penghasilan total Rp 10 juta', v: () => rp.stats.earned, goal: 10000, f: (n) => rupiah(n) },
  { n: 'Orang kaya', d: 'Penghasilan total Rp 50 juta', v: () => rp.stats.earned, goal: 50000, f: (n) => rupiah(n) },
  { n: 'Sopir andal', d: 'Menyetir 50 km', v: () => Math.floor(rp.stats.drive / 1000), goal: 50 },
  { n: 'Kolektor', d: 'Punya 4 mobil', v: () => rp.cars.length, goal: 4 },
  { n: 'Juragan rumah', d: 'Punya 3 rumah', v: () => rp.homes.length, goal: 3 },
  { n: 'Dermawan', d: 'Memberi uang jajan 10 kali', v: () => rp.stats.kind || 0, goal: 10 },
  { n: 'Betah di kota', d: 'Hidup 14 hari', v: () => rp.day, goal: 14 },
  { n: 'Jago tembak', d: 'Skor latihan 2.500', v: () => profile.trainBest, goal: 2500 },
];

// ---------- thumbnails: render a gun into a small image with the main renderer ----------
const thumbCache = {};
let thumbRig = null;
function gunThumb(id, skin) {
  const key = id + ':' + (skin || 0);
  if (thumbCache[key]) return thumbCache[key];
  if (!thumbRig) {
    const sc = new T.Scene(); sc.environment = ENV;
    sc.add(new T.HemisphereLight(0xe8f0ff, 0x505862, 1.8));
    const k = new T.DirectionalLight(0xffffff, 2.6); k.position.set(1, 3, 4); sc.add(k);
    const rim = new T.DirectionalLight(0x9fe8ff, 1.6); rim.position.set(-2, 1, -3); sc.add(rim);
    const cam = new T.PerspectiveCamera(22, 2.6, 0.05, 20);
    thumbRig = { sc, cam, rt: new T.WebGLRenderTarget(312, 120), px: new Uint8Array(312 * 120 * 4) };
  }
  const R = thumbRig, g = buildGun(id, 0, skin);
  g.rotation.y = -Math.PI / 2;
  const box = new T.Box3().setFromObject(g), c = box.getCenter(new T.Vector3()), sz = box.getSize(new T.Vector3());
  g.position.sub(c); R.sc.add(g);
  const th = Math.tan(T.MathUtils.degToRad(11));
  const dist = Math.max(sz.x / 2 / (th * 2.6), sz.y / 2 / th) * 1.08 + sz.z / 2;
  R.cam.position.set(0, 0.02, dist); R.cam.lookAt(0, 0, 0);
  const prev = renderer.getRenderTarget(), clr = renderer.getClearAlpha();
  renderer.setRenderTarget(R.rt); renderer.setClearColor(0x000000, 0); renderer.clear();
  renderer.render(R.sc, R.cam);
  renderer.readRenderTargetPixels(R.rt, 0, 0, 312, 120, R.px);
  renderer.setRenderTarget(prev); renderer.setClearAlpha(clr);
  R.sc.remove(g);
  const cv = document.createElement('canvas'); cv.width = 312; cv.height = 120;
  const c2 = cv.getContext('2d'), im = c2.createImageData(312, 120);
  for (let y = 0; y < 120; y++) im.data.set(R.px.subarray((119 - y) * 312 * 4, (120 - y) * 312 * 4), y * 312 * 4);
  c2.putImageData(im, 0, 0);
  return thumbCache[key] = cv.toDataURL();
}

// ---------- modal helpers ----------
function openPanel(id) { $('#' + id).classList.remove('hidden'); }
function closePanel(id) { $('#' + id).classList.add('hidden'); }
document.querySelectorAll('.pClose').forEach((b) => b.addEventListener('click', () => closePanel(b.dataset.close)));
for (const id of ['arsenal', 'career']) $('#' + id).addEventListener('click', (e) => { if (e.target.id === id) closePanel(id); });
function setTabs(box, tab) { box.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab)); }
// ---------- arsenal ----------
const WKIND = { pistol: 'Pistol', smg: 'SMG', shotgun: 'Shotgun', rifle: 'Senapan serbu', dmr: 'DMR', sniper: 'Sniper' };
function renderArsenal() {
  const ids = Object.keys(WEAPONS);
  const maxDmg = Math.max(...ids.map((i) => WEAPONS[i].dmg * WEAPONS[i].pellets)), maxRpm = Math.max(...ids.map((i) => 60 / WEAPONS[i].rate));
  const bar = (v) => `<span class="bar"><i style="width:${Math.round(Math.min(1, v) * 100)}%"></i></span>`;
  $('#arsList').innerHTML = ids.map((id) => {
    const W2 = WEAPONS[id], dmg = W2.dmg * W2.pellets, rpm = Math.round(60 / W2.rate);
    return `<div class="arsItem"><img alt="" src="${gunThumb(id, profile.gunSkin)}">
      <div class="arsInfo"><b>${W2.name}</b><small>${WKIND[W2.kind] || W2.kind} · peluru ${AMMO[W2.ammo].name} · isi ${W2.mag}${W2.auto ? ' · otomatis' : ''}</small>
      <div class="arsStats"><span>Daya</span>${bar(dmg / maxDmg)}<em>${dmg}</em><span>Kecepatan</span>${bar(rpm / maxRpm)}<em>${rpm}/m</em><span>Jarak</span>${bar(W2.range / 700)}<em>${W2.range} m</em><span>Stabil</span>${bar(1 - W2.recoil / 0.05)}<em>${Math.round((1 - W2.recoil / 0.05) * 100)}</em></div></div></div>`;
  }).join('');
}
$('#lbArsenal').addEventListener('click', () => { openPanel('arsenal'); renderArsenal(); });

// ---------- citizen's record ----------
function renderCareer() {
  const S = rp.stats, done = ACHS.filter((a) => a.v() >= a.goal).length, h = Math.floor(S.time / 3600), m = Math.floor(S.time / 60) % 60;
  $('#crBody').innerHTML = `<div class="stats wideS"><div><b>${h ? h + ' jam ' : ''}${m} mnt</b><span>Waktu main</span></div><div><b>${S.jobs}</b><span>Tugas selesai</span></div><div><b>${(S.drive / 1000).toFixed(1)} km</b><span>Menyetir</span></div><div><b>${S.busted}</b><span>Ditangkap</span></div><div><b>${S.deaths}</b><span>Pingsan</span></div></div>
    <div class="tiny">${done} dari ${ACHS.length} pencapaian selesai</div><div class="achList">` + ACHS.map((a) => {
    const v = Math.min(a.v(), a.goal), ok = v >= a.goal, f = a.f || ((n) => n);
    return `<div class="ach${ok ? ' ok' : ''}"><span class="medal">${ok ? '★' : '☆'}</span><div><b>${a.n}</b><small>${a.d}</small><span class="bar"><i style="width:${v / a.goal * 100}%"></i></span></div><em>${a.f ? Math.round(v / a.goal * 100) + '%' : `${f(v)}/${f(a.goal)}`}</em></div>`;
  }).join('') + '</div>';
}
$('#lbCareer').addEventListener('click', () => { openPanel('career'); renderCareer(); });

addEventListener('keydown', (e) => { if (e.code === 'Escape') for (const id of ['arsenal', 'career', 'feedback', 'savePanel', 'privacy']) closePanel(id); });
