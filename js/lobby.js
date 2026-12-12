'use strict';
// ---------- login, lobi, opsi, dan pengaturan posisi tombol ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

// ---------- options ----------
const OPT_DEF = { sens: 1, ads: 1, vol: 80, gfx: MOBILE ? 'mid' : 'high', btnSize: 1, btnAlpha: 0.9, layout: {} };
let opts = Object.assign({}, OPT_DEF, store.get('zt_opts', {}));
function saveOpts() { store.set('zt_opts', opts); }
function applyGfx() {
  const q = opts.gfx;
  gfxDpr = q === 'low' ? 0.8 : q === 'mid' ? (MOBILE ? 1.1 : 1.4) : (MOBILE ? 1.6 : 2);
  resize();
  const sh = q !== 'low';
  if (renderer.shadowMap.enabled !== sh) {
    renderer.shadowMap.enabled = sh;
    const upd = (o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); };
    scene.traverse(upd); lobbyScene.traverse(upd);
  }
}
function applyVolume() { if (typeof AOUT !== 'undefined' && AOUT) AOUT.gain.value = opts.vol / 100; }

// ---------- touch button layout ----------
// layout[id] = { x, y (button centre as a fraction of the screen), s (scale) }
function applyLayout(layout) {
  layout = layout || opts.layout;
  for (const b of document.querySelectorAll('#touchUI .t')) {
    const L = layout[b.id];
    if (L) {
      b.style.left = (L.x * 100) + '%'; b.style.top = (L.y * 100) + '%';
      b.style.right = 'auto'; b.style.bottom = 'auto';
      b.style.transform = `translate(-50%, -50%) scale(${(L.s || 1) * opts.btnSize})`;
    } else {
      b.style.left = b.style.top = b.style.right = b.style.bottom = '';
      b.style.transform = opts.btnSize !== 1 ? `scale(${opts.btnSize})` : '';
    }
    b.style.opacity = opts.btnAlpha;
  }
}
let editing = null;
let optReturn = false;
function openLayoutEditor() {
  editing = { layout: JSON.parse(JSON.stringify(opts.layout)), sel: null, mode: 'foot', drag: null };
  $('#options').classList.add('hidden');
  document.body.classList.add('editing', 'foot');
  document.body.classList.remove('drive');
  $('#layoutBar').classList.remove('hidden');
  let shade = $('#editShade');
  if (!shade) {
    shade = document.createElement('div'); shade.id = 'editShade';
    shade.innerHTML = '<div class="stickHint">Area joystick<br>(sisi kiri layar)</div>';
    document.body.appendChild(shade);
  }
  shade.classList.remove('hidden');
  if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  document.querySelectorAll('#lMode button').forEach((x) => x.classList.toggle('active', x.dataset.v === 'foot'));
  selectBtn(null);
  applyLayout(editing.layout);
}
function closeLayoutEditor(save) {
  if (!editing) return;
  if (save) { opts.layout = editing.layout; saveOpts(); }
  editing = null;
  document.body.classList.remove('editing', 'foot', 'drive');
  document.querySelectorAll('#touchUI .t').forEach((b) => b.classList.remove('sel'));
  $('#layoutBar').classList.add('hidden');
  const shade = $('#editShade'); if (shade) shade.classList.add('hidden');
  applyLayout();
  openOptions();
}
function selectBtn(b) {
  document.querySelectorAll('#touchUI .t').forEach((x) => x.classList.toggle('sel', x === b));
  editing.sel = b;
  const sz = $('#lSize');
  if (b) {
    sz.disabled = false;
    sz.value = (editing.layout[b.id] && editing.layout[b.id].s) || 1;
    $('#lSel').textContent = 'Dipilih: ' + b.textContent.replace(/\s+/g, ' ').trim();
  } else { sz.disabled = true; $('#lSel').textContent = 'Geser tombol untuk memindahkan'; }
}
function ensureEntry(b) {
  if (!editing.layout[b.id]) {
    const r = b.getBoundingClientRect();
    editing.layout[b.id] = { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, s: 1 };
  }
  return editing.layout[b.id];
}
for (const b of document.querySelectorAll('#touchUI .t')) {
  b.addEventListener('pointerdown', (e) => {
    if (!editing) return;
    e.preventDefault(); e.stopPropagation();
    selectBtn(b);
    const L = ensureEntry(b);
    editing.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: L.x * innerWidth, y: L.y * innerHeight };
    try { b.setPointerCapture(e.pointerId); } catch (er) {}
  });
  b.addEventListener('pointermove', (e) => {
    if (!editing || !editing.drag || editing.drag.id !== e.pointerId || editing.sel !== b) return;
    e.preventDefault();
    const d = editing.drag, L = editing.layout[b.id];
    const r = b.getBoundingClientRect();
    const hw = r.width / 2, hh = r.height / 2;
    const x = clamp(d.x + e.clientX - d.sx, hw, innerWidth - hw), y = clamp(d.y + e.clientY - d.sy, hh, innerHeight - hh);
    L.x = x / innerWidth; L.y = y / innerHeight;
    applyLayout(editing.layout);
  });
  const end = (e) => { if (editing && editing.drag && editing.drag.id === e.pointerId) editing.drag = null; };
  b.addEventListener('pointerup', end);
  b.addEventListener('pointercancel', end);
}
$('#lSize').addEventListener('input', () => {
  if (!editing || !editing.sel) return;
  ensureEntry(editing.sel).s = +$('#lSize').value;
  applyLayout(editing.layout);
});
document.querySelectorAll('#lMode button').forEach((btn) => btn.addEventListener('click', () => {
  if (!editing) return;
  editing.mode = btn.dataset.v;
  document.querySelectorAll('#lMode button').forEach((x) => x.classList.toggle('active', x === btn));
  document.body.classList.toggle('foot', editing.mode === 'foot');
  document.body.classList.toggle('drive', editing.mode === 'drive');
  selectBtn(null);
}));
$('#lReset').addEventListener('click', () => { if (!editing) return; editing.layout = {}; selectBtn(null); applyLayout(editing.layout); });
$('#lCancel').addEventListener('click', () => closeLayoutEditor(false));
$('#lSave').addEventListener('click', () => closeLayoutEditor(true));

// ---------- options panel ----------
function syncOptUI() {
  const set = (id, v, txt) => { $('#' + id).value = v; $('#' + id + 'V').textContent = txt; };
  set('oSens', opts.sens, opts.sens.toFixed(2) + '×');
  set('oAds', opts.ads, opts.ads.toFixed(2) + '×');
  set('oVol', opts.vol, opts.vol + '%');
  set('oBtnSize', opts.btnSize, Math.round(opts.btnSize * 100) + '%');
  set('oBtnAlpha', opts.btnAlpha, Math.round(opts.btnAlpha * 100) + '%');
  document.querySelectorAll('#oGfx button').forEach((b) => b.classList.toggle('active', b.dataset.v === opts.gfx));
}
function openOptions() {
  syncOptUI();
  $('#oQuit').classList.toggle('hidden', state !== 'play');
  $('#options').classList.remove('hidden');
  if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  mouse.down = false; adsHold = false;
}
function closeOptions() { $('#options').classList.add('hidden'); }
const optionsOpen = () => !$('#options').classList.contains('hidden') || !!editing;
for (const [id, key] of [['oSens', 'sens'], ['oAds', 'ads'], ['oVol', 'vol'], ['oBtnSize', 'btnSize'], ['oBtnAlpha', 'btnAlpha']]) {
  $('#' + id).addEventListener('input', () => {
    opts[key] = +$('#' + id).value;
    if (key === 'vol') applyVolume();
    if (key === 'btnSize' || key === 'btnAlpha') applyLayout();
applyGfx();
    syncOptUI(); saveOpts();
  });
}
document.querySelectorAll('#oGfx button').forEach((b) => b.addEventListener('click', () => { opts.gfx = b.dataset.v; applyGfx(); syncOptUI(); saveOpts(); }));
$('#oLayout').addEventListener('click', openLayoutEditor);
$('#oClose').addEventListener('click', closeOptions);
$('#tOpt').addEventListener('click', openOptions);
$('#tOpt').addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true });
$('#lbOpt').addEventListener('click', openOptions);
$('#oQuit').addEventListener('click', () => {
  closeOptions();
  if (state === 'play') {
    const alive = entities.filter((e) => e.alive).length;
    recordMatch(false, alive, player.kills);
    stopEngine();
    enterLobby();
  }
});

// ---------- player profile & stats ----------
const DEFAULT_LOOK = { skin: 0xd8a47c, shirt: 0x5a6a48, pants: 0x4a4f5a, hair: 0x1a1410, hairStyle: 'short', gloves: true };
function playerLook() { return Object.assign({}, store.get('zt_look', DEFAULT_LOOK), { isPlayerLook: true }); }
let stats = Object.assign({ games: 0, wins: 0, kills: 0, best: 0, xp: 0 }, store.get('zt_stats', {}));
const XP_LVL = 150;
function recordMatch(win, rank, kills) {
  stats.games++;
  if (win) stats.wins++;
  stats.kills += kills;
  if (!stats.best || rank < stats.best) stats.best = rank;
  const gain = kills * 20 + Math.max(0, 40 - rank) * 3 + (win ? 100 : 0);
  stats.xp += gain;
  store.set('zt_stats', stats);
  return gain;
}
function refreshLobbyUI() {
  $('#lbPlayer').textContent = playerName();
  const lvl = 1 + Math.floor(stats.xp / XP_LVL), inLvl = stats.xp % XP_LVL;
  $('#lbLvl').textContent = lvl;
  $('#lbXp').textContent = `Level ${lvl} · ${inLvl} / ${XP_LVL} XP`;
  $('#lbXpBar').style.width = (inLvl / XP_LVL * 100) + '%';
  $('#stGames').textContent = stats.games;
  $('#stWins').textContent = stats.wins;
  $('#stKills').textContent = stats.kills;
  $('#stBest').textContent = stats.best ? '#' + stats.best : '-';
  $('#lbBots').textContent = `${DIFFS[selectedDiff].bots} bot + kamu`;
}
function playerName() { return ($('#nameInput').value || 'Pemain').trim().slice(0, 14) || 'Pemain'; }

// ---------- lobby 3D scene ----------
const lobbyScene = new T.Scene();
lobbyScene.background = new T.Color(0x9cc0e0);
lobbyScene.fog = new T.Fog(0x9cc0e0, 25, 110);
const lobbyCam = new T.PerspectiveCamera(38, 1, 0.1, 300);
{
  lobbyScene.add(new T.HemisphereLight(0xe4f0ff, 0x4a5a3a, 0.95));
  const ls = new T.DirectionalLight(0xfff1dc, 2.0);
  ls.position.set(6, 10, 7); ls.castShadow = true;
  ls.shadow.mapSize.set(1024, 1024);
  Object.assign(ls.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  lobbyScene.add(ls);
  const gnd = new T.Mesh(new T.CircleGeometry(120, 48), std({ color: 0x6f8f4a, roughness: 1 }));
  gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; lobbyScene.add(gnd);
  const pad = new T.Mesh(new T.CylinderGeometry(1.6, 1.75, 0.22, 40), MAT.concrete);
  pad.position.y = 0.11; pad.receiveShadow = true; pad.castShadow = true; lobbyScene.add(pad);
  const ring = new T.Mesh(new T.TorusGeometry(1.62, 0.03, 8, 60), new T.MeshBasicMaterial({ color: 0xf2c14e }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.225; lobbyScene.add(ring);
  // props: crates, sandbags, a container, a jeep, trees and hills
  const add = (m, x, y, z, ry) => { m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); lobbyScene.add(m); return m; };
  add(new T.Mesh(GEO.box, MAT.crate), -2.6, 0.5, -1.6, 0.3).scale.set(1, 1, 1);
  add(new T.Mesh(GEO.box, MAT.crate), -2.3, 1.25, -1.7, 0.1).scale.set(0.6, 0.6, 0.6);
  add(new T.Mesh(GEO.box, MAT.crate), -3.5, 0.4, -0.8, 0.8).scale.set(0.8, 0.8, 0.8);
  const sand = std({ color: 0xa8976a, roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * 0.62 + i * 0.2;
    for (let k = 0; k < 2; k++) {
      const m = cap(sand, 0.17, 0.42); m.rotation.z = Math.PI / 2;
      add(m, Math.cos(a) * 3.4, 0.17 + k * 0.3, -Math.abs(Math.sin(a)) * 3.4 - 0.4, -a + Math.PI / 2 + (k ? 0.1 : 0));
    }
  }
  const cont = add(new T.Mesh(GEO.box, MAT.container), -1.5, 1.3, -7.5, 0.15); cont.scale.set(6.1, 2.6, 2.45);
  const jeep = add(buildCar('jeep', 0x4a5a36), 4.3, 0, -2.6, -0.7);
  jeep.userData.lobby = true;
  const lobbyPine = std({ color: 0x2e5a34, flatShading: true }), lobbyLeaf = std({ color: 0x4a7a36, flatShading: true });
  for (let i = 0; i < 26; i++) {
    const a = rand(0, Math.PI * 2), r = rand(14, 45);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > 2 && Math.abs(x) < 12) continue;
    const pine = Math.random() < 0.5, s = rand(0.8, 1.4);
    add(new T.Mesh(GEO.trunk, MAT.trunk), x, 2.4 * s, z).scale.set(1, 4.8 * s, 1);
    const c = new T.Mesh(pine ? GEO.pine : GEO.crown, pine ? lobbyPine : lobbyLeaf);
    add(c, x, (pine ? 5 : 5.6) * s, z).scale.set(2.4 * s, (pine ? 4.6 : 2.6) * s, 2.4 * s);
  }
  const hillMat = std({ color: 0x5f7f44, roughness: 1, flatShading: true });
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i - 3.5) * 0.32, r = rand(70, 95);
    const h = new T.Mesh(new T.IcosahedronGeometry(1, 2), hillMat);
    h.position.set(Math.cos(a) * r, -8, Math.sin(a) * r); h.scale.set(rand(22, 35), rand(16, 28), rand(22, 30));
    lobbyScene.add(h);
  }
}
let lobbyEnt = null, lobbyYaw = 0.35, lobbyDrag = null, lobbyT = 0;
function buildLobbyChar() {
  if (lobbyEnt) lobbyScene.remove(lobbyEnt.mesh);
  lobbyEnt = makeEntity(0, 0, playerName(), playerLook(), true);
  scene.remove(lobbyEnt.mesh);
  lobbyScene.add(lobbyEnt.mesh);
  lobbyEnt.mesh.position.y = 0.22;
  lobbyEnt.weapons[0] = { id: 'rk7', mag: 30, auto: true };
  lobbyEnt.slot = 0; lobbyEnt.vest = 1; lobbyEnt.helmet = 0; lobbyEnt.angle = 0; lobbyEnt.pitch = -0.25;
}
function updateLobby(dt) {
  lobbyT += dt;
  if (!lobbyEnt) buildLobbyChar();
  if (!lobbyDrag) lobbyYaw += dt * 0.15;
  lobbyEnt.mesh.rotation.y = lobbyYaw;
  const u = lobbyEnt.mesh.userData;
  lobbyEnt.spd = 0; lobbyEnt.moving = false;
  syncGunModel(u, lobbyEnt);
  poseHuman(u, lobbyEnt, dt);
  // frame the character on the free middle of the screen
  const aspect = W / Math.max(1, H);
  if (Math.abs(lobbyCam.aspect - aspect) > 1e-3) { lobbyCam.aspect = aspect; lobbyCam.updateProjectionMatrix(); }
  const shift = aspect > 1.2 ? 0.25 : 0;
  const dist = aspect > 1.6 ? 5.2 : 6.2;
  lobbyCam.position.set(shift + Math.sin(lobbyT * 0.2) * 0.25, 1.55, dist);
  lobbyCam.lookAt(shift, 1.05, 0);
  renderer.render(lobbyScene, lobbyCam);
}
glCanvas.addEventListener('pointerdown', (e) => { if (state === 'lobby') lobbyDrag = { x: e.clientX, yaw: lobbyYaw }; });
addEventListener('pointermove', (e) => { if (state === 'lobby' && lobbyDrag) lobbyYaw = lobbyDrag.yaw + (e.clientX - lobbyDrag.x) * 0.012; });
addEventListener('pointerup', () => { lobbyDrag = null; });

// ---------- flow: login -> lobby -> match ----------
function enterLobby() {
  const name = playerName();
  $('#nameInput').value = name;
  try { localStorage.setItem('zt_name', name); } catch (e) {}
  state = 'lobby';
  $('#menu').classList.add('hidden');
  $('#end').classList.add('hidden');
  $('#touchUI').classList.add('hidden');
  $('#lobby').classList.remove('hidden');
  if (!lobbyEnt || lobbyEnt.name !== name) buildLobbyChar();
  refreshLobbyUI();
  if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
}
function showLogin() {
  state = 'menu';
  $('#lobby').classList.add('hidden');
  $('#end').classList.add('hidden');
  $('#menu').classList.remove('hidden');
}
$('#loginBtn').addEventListener('click', () => {
  initAudio(); applyVolume();
  if (actx && actx.state === 'suspended') actx.resume();
  if (MOBILE || isTouch) goLandscape();
  enterLobby();
});
$('#nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#loginBtn').click(); });
$('#lbLogout').addEventListener('click', showLogin);
$('#lbLook').addEventListener('click', () => { store.set('zt_look', randomLook()); buildLobbyChar(); });
document.querySelectorAll('.diff button').forEach((b) => b.addEventListener('click', () => setTimeout(refreshLobbyUI, 0)));
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && editing) { closeLayoutEditor(false); return; }
  if (e.code === 'Escape' && !$('#options').classList.contains('hidden')) { closeOptions(); return; }
  if (e.code === 'KeyO' && state === 'play' && !e.repeat) { if (optionsOpen()) closeOptions(); else openOptions(); }
});
applyLayout();
applyGfx();
// load the realistic character model before allowing login
{
  const lb = $('#loginBtn');
  lb.disabled = true; lb.textContent = 'Memuat karakter...';
  loadRig((ok) => {
    lb.disabled = false; lb.textContent = 'MASUK';
    if (!ok) console.warn('Model karakter gagal dimuat, memakai model sederhana');
    if (lobbyEnt) buildLobbyChar();
  });
}
