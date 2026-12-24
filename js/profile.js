'use strict';
// ---------- profile: locker (uniform + gun skin), arsenal, career (achievements + match history), modes ----------
const profile = Object.assign({ uniform: 0, gunSkin: 0, history: [], heads: 0, drive: 0, heals: 0, maxKills: 0, mode: 'klasik',
  coins: 0, owned: { u: [], s: [] }, streak: { day: '', n: 0 }, trainBest: 0, trainRuns: 0 }, store.get('zt_prof', {}));
// ---------- coins: earned in matches, missions, training and the daily login reward; spent in the locker ----------
function addCoins(n) { n = Math.max(0, Math.round(n)); profile.coins += n; saveProfile(); return n; }
function matchCoins(m) { return (m.kills || 0) * 12 + Math.max(0, 30 - (m.rank || 99)) * 3 + (m.win ? 150 : 0) + 10; }
const itemPrice = (lvl) => Math.max(1, lvl - 1) * 180;
function saveProfile() { store.set('zt_prof', profile); }
function playerLevel() { return 1 + Math.floor(stats.xp / XP_LVL); }
if (MODES[profile.mode]) MODE = MODES[profile.mode];

// called at the end of every match (win, loss or quit)
function profileAfterMatch(m) {
  profile.heads += m.heads || 0;
  profile.heals += m.heals || 0;
  profile.drive += m.drive || 0;
  profile.maxKills = Math.max(profile.maxKills, m.kills || 0);
  profile.history.unshift({ t: Date.now(), rank: m.rank, kills: m.kills || 0, win: !!m.win, mode: MODE.id, diff: selectedDiff, time: Math.round(m.time || 0) });
  profile.history.length = Math.min(profile.history.length, 20);
  saveProfile();
  return addCoins(matchCoins(m));
}

const ACHS = [
  { n: 'Juara pertama', d: 'Menang satu pertandingan', v: () => stats.wins, goal: 1 },
  { n: 'Raja pulau', d: 'Menang 10 kali', v: () => stats.wins, goal: 10 },
  { n: 'Pemburu', d: '50 eliminasi total', v: () => stats.kills, goal: 50 },
  { n: 'Algojo', d: '300 eliminasi total', v: () => stats.kills, goal: 300 },
  { n: 'Mengamuk', d: '8 eliminasi dalam satu pertandingan', v: () => profile.maxKills, goal: 8 },
  { n: 'Penembak jitu', d: '40 headshot', v: () => profile.heads, goal: 40 },
  { n: 'Veteran', d: 'Main 30 pertandingan', v: () => stats.games, goal: 30 },
  { n: 'Sepuluh besar', d: 'Masuk 10 besar', v: () => (stats.best && stats.best <= 10 ? 1 : 0), goal: 1 },
  { n: 'Pengemudi', d: 'Menyetir 10 km', v: () => Math.floor(profile.drive / 1000), goal: 10 },
  { n: 'Paramedis', d: 'Memakai 60 obat', v: () => profile.heals, goal: 60 },
  { n: 'Naik pangkat', d: 'Capai level 10', v: () => playerLevel(), goal: 10 },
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
for (const id of ['locker', 'arsenal', 'career']) $('#' + id).addEventListener('click', (e) => { if (e.target.id === id) closePanel(id); });
function setTabs(box, tab) { box.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab)); }
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const lockSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

// ---------- locker ----------
let lockerTab = 'uni';
const lockTxt = (lvl) => `${lockSvg}Level ${lvl} · <span class="buy">${itemPrice(lvl)} koin</span>`;
function renderLocker() {
  setTabs($('#lkTabs'), lockerTab);
  const lvl = playerLevel(), g = $('#lkGrid');
  if (lockerTab === 'uni') {
    g.innerHTML = UNIFORMS.map((u, i) => {
      const lock = lvl < u.lvl && !profile.owned.u.includes(i);
      return `<button class="lkItem${profile.uniform === i ? ' sel' : ''}${lock ? ' locked' : ''}" data-i="${i}">
        <span class="sw"><i style="background:${hex(u.plate)}"></i><i style="background:${hex(u.cloth)}"></i><i style="background:${hex(u.acc)}"></i></span>
        <b>${u.name}</b><small>${lock ? lockTxt(u.lvl) : profile.uniform === i ? 'Dipakai' : 'Pakai'}</small></button>`;
    }).join('');
  } else {
    g.innerHTML = GUN_SKINS.map((s, i) => {
      const lock = lvl < s.lvl && !profile.owned.s.includes(i);
      return `<button class="lkItem gun${profile.gunSkin === i ? ' sel' : ''}${lock ? ' locked' : ''}" data-i="${i}">
        <img alt="" src="${gunThumb('ar5', i)}"><b>${s.name}</b><small>${lock ? lockTxt(s.lvl) : profile.gunSkin === i ? 'Dipakai' : 'Pakai'}</small></button>`;
    }).join('');
  }
  g.querySelectorAll('.lkItem').forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.i;
    if (b.classList.contains('locked')) {
      // buy it now with coins (tap once to see the price, the button shows "Beli")
      const it = lockerTab === 'uni' ? UNIFORMS[i] : GUN_SKINS[i], price = itemPrice(it.lvl);
      if (profile.coins < price) { b.querySelector('small').innerHTML = `Kurang ${price - profile.coins} koin`; return; }
      if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.querySelector('small').innerHTML = `<span class="buy">Ketuk lagi: beli ${price}</span>`; return; }
      profile.coins -= price; profile.owned[lockerTab === 'uni' ? 'u' : 's'].push(i); saveProfile();
      if (typeof sfx === 'function' && actx) sfx('pick');
      refreshLobbyUI();
    }
    if (lockerTab === 'uni') { profile.uniform = i; saveProfile(); buildLobbyChar(); }
    else { profile.gunSkin = i; saveProfile(); if (lobbyEnt) lobbyEnt.mesh.userData.gunKey = null; }
    renderLocker();
  }));
}
$('#lkTabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { lockerTab = b.dataset.tab; renderLocker(); }));
$('#lbLocker').addEventListener('click', () => { openPanel('locker'); renderLocker(); });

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

// ---------- career ----------
let careerTab = 'ach';
function renderCareer() {
  setTabs($('#crTabs'), careerTab);
  const B = $('#crBody');
  if (careerTab === 'ach') {
    const done = ACHS.filter((a) => a.v() >= a.goal).length;
    B.innerHTML = `<div class="tiny">${done} dari ${ACHS.length} pencapaian selesai</div><div class="achList">` + ACHS.map((a) => {
      const v = Math.min(a.v(), a.goal), ok = v >= a.goal;
      return `<div class="ach${ok ? ' ok' : ''}"><span class="medal">${ok ? '★' : '☆'}</span><div><b>${a.n}</b><small>${a.d}</small><span class="bar"><i style="width:${v / a.goal * 100}%"></i></span></div><em>${v}/${a.goal}</em></div>`;
    }).join('') + '</div>';
  } else {
    const H = profile.history;
    B.innerHTML = H.length ? `<table class="hist"><tr><th>Tanggal</th><th>Mode</th><th>Peringkat</th><th>Eliminasi</th><th>Waktu</th></tr>` + H.map((h) => {
      const d = new Date(h.t), ds = `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      return `<tr class="${h.win ? 'win' : ''}"><td>${ds}</td><td>${(MODES[h.mode] || MODES.klasik).name} · ${DIFFS[h.diff] ? DIFFS[h.diff].name : ''}</td><td>#${h.rank}</td><td>${h.kills}</td><td>${Math.floor(h.time / 60)}:${String(h.time % 60).padStart(2, '0')}</td></tr>`;
    }).join('') + '</table>' : '<div class="tiny">Belum ada pertandingan. Ayo main!</div>';
  }
}
$('#crTabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { careerTab = b.dataset.tab; renderCareer(); }));
$('#lbCareer').addEventListener('click', () => { openPanel('career'); renderCareer(); });

// ---------- mode picker ----------
function syncModeUI() {
  document.querySelectorAll('#lbMode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === MODE.id));
  $('#lbModeTxt').textContent = MODE.txt;
  if (typeof refreshLobbyUI === 'function' && state === 'lobby') refreshLobbyUI();
}
document.querySelectorAll('#lbMode button').forEach((b) => b.addEventListener('click', () => { MODE = MODES[b.dataset.mode]; profile.mode = MODE.id; saveProfile(); syncModeUI(); }));
syncModeUI();
addEventListener('keydown', (e) => { if (e.code === 'Escape') for (const id of ['locker', 'arsenal', 'career', 'feedback', 'savePanel', 'privacy']) closePanel(id); });
