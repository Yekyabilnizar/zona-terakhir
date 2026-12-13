'use strict';
// ---------- login, lobi, opsi, dan pengaturan posisi tombol ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

// ---------- options ----------
const OPT_DEF = { aim: MOBILE ? 'high' : 'low', sens: 1, ads: 1, vol: 80, music: 55, musicOn: true, tutSeen: false, gfx: 'high', btnSize: 1, btnAlpha: 0.9, layout: {} };
let opts = Object.assign({}, OPT_DEF, store.get('zt_opts', {}));
// one-time move to the sharper phone default (older builds saved 'mid', which rendered at about 40% of the screen's pixels)
if (opts.gfxV !== 2) { if (MOBILE && opts.gfx === 'mid') opts.gfx = 'high'; opts.gfxV = 2; }
function saveOpts() { store.set('zt_opts', opts); }
function applyGfx() {
  const q = opts.gfx;
  // render resolution (times CSS pixels); phones have 2.5-3x screens, so 'high' and 'ultra' are what look sharp there
  gfxDpr = q === 'low' ? 1 : q === 'mid' ? 1.5 : q === 'high' ? 2 : 3;
  autoScale = 1;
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
  set('oMusic', opts.music, opts.music + '%');
  set('oBtnSize', opts.btnSize, Math.round(opts.btnSize * 100) + '%');
  set('oBtnAlpha', opts.btnAlpha, Math.round(opts.btnAlpha * 100) + '%');
  document.querySelectorAll('#oGfx button').forEach((b) => b.classList.toggle('active', b.dataset.v === opts.gfx));
  document.querySelectorAll('#oAim button').forEach((b) => b.classList.toggle('active', b.dataset.v === opts.aim));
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
for (const [id, key] of [['oSens', 'sens'], ['oAds', 'ads'], ['oVol', 'vol'], ['oMusic', 'music'], ['oBtnSize', 'btnSize'], ['oBtnAlpha', 'btnAlpha']]) {
  $('#' + id).addEventListener('input', () => {
    opts[key] = +$('#' + id).value;
    if (key === 'vol') applyVolume();
    if (key === 'btnSize' || key === 'btnAlpha') applyLayout();
    if (key === 'music') MUSIC.setVolume();
    syncOptUI(); saveOpts();
  });
}
document.querySelectorAll('#oGfx button').forEach((b) => b.addEventListener('click', () => { opts.gfx = b.dataset.v; applyGfx(); syncOptUI(); saveOpts(); }));
document.querySelectorAll('#oAim button').forEach((b) => b.addEventListener('click', () => { opts.aim = b.dataset.v; syncOptUI(); saveOpts(); }));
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
  if (typeof renderMissions === 'function') renderMissions();
  $('#lbMusic').classList.toggle('off', !opts.musicOn);
}
function playerName() { return ($('#nameInput').value || 'Pemain').trim().slice(0, 14) || 'Pemain'; }

// ---------- lobby 3D scene: golden-hour airfield ----------
const lobbyScene = new T.Scene();
const LB_SKY = { top: new T.Color(0x3d5f8a), mid: new T.Color(0xe7b98a), low: new T.Color(0xf3d6b0) };
lobbyScene.fog = new T.Fog(0xe9c9a4, 30, 160);
const lobbyCam = new T.PerspectiveCamera(36, 1, 0.1, 600);
let lobbyPlane = null, lobbyDust = null, lobbyRing = null, lobbyBeacons = [];
{
  const sky = new T.Mesh(new T.SphereGeometry(400, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: LB_SKY.top }, mid: { value: LB_SKY.mid }, low: { value: LB_SKY.low } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.7, h)) : mix(low, mid, smoothstep(-0.05, 0.12, h)); vec3 sd = normalize(vec3(-0.55, 0.12, -0.83)); float s = max(dot(vP, sd), 0.0); c += vec3(1.0, 0.75, 0.45) * (pow(s, 600.0) * 2.5 + pow(s, 8.0) * 0.35); gl_FragColor = vec4(c, 1.0); }',
  }));
  lobbyScene.add(sky);
  lobbyScene.add(new T.HemisphereLight(0xffe2c2, 0x4a4a38, 1.0));
  const key = new T.DirectionalLight(0xffc98f, 2.4);
  key.position.set(-6, 6, -8); key.castShadow = true;
  key.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  lobbyScene.add(key);
  const fill = new T.DirectionalLight(0x9fc0ff, 0.7); fill.position.set(5, 4, 8); lobbyScene.add(fill);
  // cool rim light from behind separates the soldier from the warm background
  const rim = new T.DirectionalLight(0x9cc4ff, 1.6); rim.position.set(5, 3.5, -7); lobbyScene.add(rim);
  // soft spot on the soldier
  const spot = new T.SpotLight(0xffe6c4, 60, 14, 0.42, 0.9, 1.6); spot.position.set(1.5, 5.5, 4.5); spot.target.position.set(0, 1.0, 0); lobbyScene.add(spot, spot.target);
  const gnd = new T.Mesh(new T.CircleGeometry(220, 48), std({ color: 0xb8a77e, map: TEX.grass, roughness: 1 }));
  gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; lobbyScene.add(gnd);
  // runway behind the platform
  const rw = new T.Mesh(new T.PlaneGeometry(18, 260), std({ color: 0x8d8a84, map: TEX.asphalt, roughness: 0.95 }));
  rw.rotation.x = -Math.PI / 2; rw.rotation.z = 1.25; rw.position.set(0, 0.02, -22); rw.receiveShadow = true; lobbyScene.add(rw);
  for (let i = -6; i <= 6; i++) {
    const m = new T.Mesh(new T.PlaneGeometry(0.5, 5), new T.MeshBasicMaterial({ color: 0xe8e2d0 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = 1.25; m.position.set(-Math.sin(1.25) * i * 11, 0.03, -22 - Math.cos(1.25) * i * 11); lobbyScene.add(m);
  }
  // platform with glowing ring
  // worn tarmac apron under the platform, with hazard-stripe edge
  const apron = new T.Mesh(new T.CircleGeometry(6.5, 56), std({ color: 0x77736c, map: TEX.asphalt, roughness: 0.92 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = 0.015; apron.receiveShadow = true; lobbyScene.add(apron);
  const hazard = new T.Mesh(new T.RingGeometry(6.2, 6.5, 72), new T.MeshBasicMaterial({ map: canvasTex(128, (g, s) => { g.fillStyle = '#e0b43c'; g.fillRect(0, 0, s, s); g.fillStyle = '#1d1d1d'; for (let i = -s; i < s * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - s, s); g.lineTo(i - s, s); g.fill(); } }), transparent: true, opacity: 0.85 }));
  hazard.material.map.wrapS = hazard.material.map.wrapT = T.RepeatWrapping; hazard.material.map.repeat.set(24, 1);
  hazard.rotation.x = -Math.PI / 2; hazard.position.y = 0.02; lobbyScene.add(hazard);
  const hexTex = canvasTex(256, (g, s) => {
    g.fillStyle = '#2a2f36'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(255,198,90,0.28)'; g.lineWidth = 2;
    const r = 22, hh = r * Math.sqrt(3);
    for (let y = -1; y < s / hh + 1; y++) for (let x = -1; x < s / (r * 1.5) + 1; x++) {
      const cx = x * r * 1.5, cy = y * hh + (x % 2 ? hh / 2 : 0);
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2)); } g.closePath(); g.stroke();
    }
  });
  hexTex.wrapS = hexTex.wrapT = T.RepeatWrapping; hexTex.repeat.set(2, 2);
  const pad = new T.Mesh(new T.CylinderGeometry(1.7, 1.85, 0.24, 48), [std({ color: 0x3a3f46, roughness: 0.45, metalness: 0.7, envMap: ENV, envMapIntensity: 0.8 }), std({ map: hexTex, roughness: 0.4, metalness: 0.7, envMap: ENV, envMapIntensity: 0.9 }), std({ color: 0x23272c, roughness: 0.6, metalness: 0.5 })]);
  pad.position.y = 0.12; pad.receiveShadow = true; pad.castShadow = true; lobbyScene.add(pad);
  lobbyRing = new T.Mesh(new T.TorusGeometry(1.72, 0.035, 8, 72), new T.MeshBasicMaterial({ color: 0xffc65a, transparent: true }));
  lobbyRing.rotation.x = Math.PI / 2; lobbyRing.position.y = 0.245; lobbyScene.add(lobbyRing);
  const ring2 = new T.Mesh(new T.RingGeometry(1.05, 1.1, 64), new T.MeshBasicMaterial({ color: 0xffc65a, transparent: true, opacity: 0.35, side: T.DoubleSide }));
  ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.246; lobbyScene.add(ring2);
  const glow = new T.Mesh(new T.CircleGeometry(2.6, 48), new T.MeshBasicMaterial({ map: canvasTex(128, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, s * 0.25, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,200,110,0.55)'); r.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); }), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; lobbyScene.add(glow);
  const add = (m, x, y, z, ry) => { m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); lobbyScene.add(m); return m; };
  // supply crates, sandbags, hangar, jeep, beacon lights
  add(new T.Mesh(GEO.box, MAT.crate), -2.8, 0.5, -1.4, 0.3);
  add(new T.Mesh(GEO.box, MAT.crate), -2.5, 1.25, -1.5, 0.1).scale.set(0.6, 0.6, 0.6);
  add(new T.Mesh(GEO.box, MAT.crate), -3.7, 0.4, -0.5, 0.8).scale.set(0.8, 0.8, 0.8);
  const sand = std({ color: 0xa8976a, roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * 0.62 + i * 0.2;
    for (let k = 0; k < 2; k++) {
      const m = cap(sand, 0.17, 0.42); m.rotation.z = Math.PI / 2;
      add(m, Math.cos(a) * 3.6, 0.17 + k * 0.3, -Math.abs(Math.sin(a)) * 3.6 - 0.6, -a + Math.PI / 2 + (k ? 0.1 : 0));
    }
  }
  const hangar = new T.Group();
  const hMat = std({ color: 0xa4a89c, roughness: 0.7, metalness: 0.3, map: TEX.container });
  const shell = new T.Mesh(new T.CylinderGeometry(7, 7, 16, 24, 1, true, -Math.PI / 2, Math.PI), hMat);
  shell.rotation.z = Math.PI / 2; shell.rotation.y = Math.PI / 2; shell.material.side = T.DoubleSide; hangar.add(shell);
  const back = new T.Mesh(new T.CircleGeometry(7, 24, 0, Math.PI), std({ color: 0x5d625c, roughness: 0.8 })); back.position.z = -8; hangar.add(back);
  add(hangar, -34, 0, -58, 0.5);
  const jeep = add(buildCar('jeep', 0x4f5a3e), 4.4, 0, -2.4, -0.7);
  jeep.userData.lobby = true;
  for (let i = 0; i < 6; i++) {
    const b = new T.Mesh(new T.SphereGeometry(0.12, 10, 8), new T.MeshBasicMaterial({ color: 0xff5a3c }));
    b.position.set(-12 + i * 7, 0.25, -16 - i * 2.6); lobbyScene.add(b); lobbyBeacons.push(b);
  }
  // soft trees and distant hills
  const leaf = std({ color: 0xffffff, map: TEX.leaves, vertexColors: true, roughness: 0.95 });
  for (let i = 0; i < 30; i++) {
    const a = rand(0, Math.PI * 2), r = rand(18, 60);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z > 0 && Math.abs(x) < 16) continue;
    if (Math.abs(-0.315 * x + 0.949 * (z + 22)) < 12) continue; // keep the runway clear
    const pine = Math.random() < 0.45, s = rand(0.8, 1.4);
    add(new T.Mesh(GEO.trunk, MAT.trunk), x, 2.4 * s, z).scale.set(1, 4.8 * s, 1);
    const c = new T.Mesh(pine ? GEO.pine : GEO.crown, leaf.clone());
    c.material.color.set(pine ? pick([0x52715a, 0x5e7d62]) : pick([0x6b8a4e, 0x7a9150, 0x5f7c46]));
    add(c, x, (pine ? 5 : 5.6) * s, z).scale.set(2.4 * s, (pine ? 4.6 : 2.6) * s, 2.4 * s);
  }
  const hillMat = std({ color: 0x9aa27a, roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.3, r = rand(120, 170);
    const h = new T.Mesh(lumpy(new T.IcosahedronGeometry(1, 3), 0.08, i), hillMat);
    h.position.set(Math.cos(a) * r, -10, Math.sin(a) * r); h.scale.set(rand(35, 55), rand(22, 38), rand(30, 45));
    lobbyScene.add(h);
  }
  // transport plane circling far away + dust in the light
  lobbyPlane = buildPlane(); lobbyPlane.scale.setScalar(0.9); lobbyScene.add(lobbyPlane);
  const N = 160, dp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { dp[i * 3] = rand(-6, 6); dp[i * 3 + 1] = rand(0, 4); dp[i * 3 + 2] = rand(-5, 4); }
  const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(dp, 3));
  lobbyDust = new T.Points(dg, new T.PointsMaterial({ color: 0xffe0b0, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false }));
  lobbyScene.add(lobbyDust);
}
let lobbyEnt = null, lobbyYaw = 0.35, lobbyDrag = null, lobbyT = 0;
function buildLobbyChar() {
  if (lobbyEnt) lobbyScene.remove(lobbyEnt.mesh);
  lobbyEnt = makeEntity(0, 0, playerName(), playerLook(), true);
  scene.remove(lobbyEnt.mesh);
  lobbyScene.add(lobbyEnt.mesh);
  lobbyEnt.mesh.position.y = 0.22;
  lobbyEnt.weapons[0] = { id: 'rk7', mag: 30, auto: true };
  lobbyEnt.slot = 0; lobbyEnt.vest = 1; lobbyEnt.helmet = 0; lobbyEnt.angle = 0; lobbyEnt.pitch = -0.1; lobbyEnt.relaxed = true;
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
  // ambient motion
  const pa = lobbyT * 0.07;
  lobbyPlane.position.set(Math.cos(pa) * 120, 55 + Math.sin(lobbyT * 0.3) * 2, -90 + Math.sin(pa) * 50);
  lobbyPlane.rotation.set(0.22, -Math.atan2(Math.cos(pa) * 50, -Math.sin(pa) * 120), 0);
  for (const p of lobbyPlane.userData.props) p.rotation.x += dt * 30;
  const dp = lobbyDust.geometry.attributes.position;
  for (let i = 0; i < dp.count; i++) { let y = dp.getY(i) + dt * 0.12; if (y > 4) y = 0; dp.setY(i, y); dp.setX(i, dp.getX(i) + Math.sin(lobbyT + i) * dt * 0.05); }
  dp.needsUpdate = true;
  lobbyRing.material.opacity = 0.65 + Math.sin(lobbyT * 2.4) * 0.35;
  lobbyBeacons.forEach((b, i) => { b.visible = Math.sin(lobbyT * 3 - i * 0.8) > 0.3; });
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
  if (opts.musicOn) MUSIC.start();
  if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
}
function showLogin() {
  state = 'menu';
  MUSIC.stop();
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
$('#lbBonus').addEventListener('click', () => claimDailyBonus());
$('#lbMusic').addEventListener('click', () => {
  opts.musicOn = !opts.musicOn; saveOpts();
  initAudio(); if (actx && actx.state === 'suspended') actx.resume();
  if (opts.musicOn) MUSIC.start(); else MUSIC.stop();
  $('#lbMusic').classList.toggle('off', !opts.musicOn);
});
function openTutorial(then) {
  $('#tutorial').classList.remove('hidden');
  $('#tutClose').onclick = () => { $('#tutorial').classList.add('hidden'); opts.tutSeen = true; saveOpts(); if (then) then(); };
}
$('#lbHelp').addEventListener('click', () => openTutorial());
const LB_TIPS = [
  'Terjun lebih awal untuk dapat barang di kota pertama, atau lebih jauh untuk tempat yang lebih sepi.',
  'Tiarap di rumput membuatmu sulit terlihat dari jauh.',
  'Helm level 3 menahan headshot jauh lebih baik.',
  'Suara tembakan musuh muncul di minimap. Pakai untuk tahu posisi mereka.',
  'Minuman energi mengisi nyawa pelan-pelan dan membuatmu lebih cepat.',
  'Naik mobil saat zona jauh, tapi mobil yang rusak bisa meledak!',
  'Sniper Elang bisa menjatuhkan musuh berhelm dengan satu headshot.',
  'Kerjakan misi harian untuk naik level lebih cepat.',
];
let tipI = Math.floor(Math.random() * LB_TIPS.length);
function nextTip() { const el = $('#lbTip'); el.classList.remove('in'); void el.offsetWidth; el.textContent = LB_TIPS[tipI++ % LB_TIPS.length]; el.classList.add('in'); }
nextTip(); setInterval(() => { if (state === 'lobby') nextTip(); }, 7000);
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
