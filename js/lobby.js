'use strict';
// ---------- login, lobi, opsi, dan pengaturan posisi tombol ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

// ---------- options ----------
const OPT_DEF = { aim: MOBILE ? 'high' : 'low', sens: 1, ads: 1, vol: 80, music: 55, musicOn: true, tutSeen: false, gfx: 'high', gfxAuto: true, vib: true, wx: 'acak', btnSize: 1, btnAlpha: 0.9, layout: {}, fps: false };
let opts = Object.assign({}, OPT_DEF, store.get('zt_opts', {}));
// one-time move to the sharper phone default (older builds saved 'mid', which rendered at about 40% of the screen's pixels)
if (opts.gfxV === undefined) { if (MOBILE && opts.gfx === 'mid') opts.gfx = 'high'; opts.gfxV = 2; }
// from version 3 the graphics setting is chosen for the phone; anyone who had picked something other than the default keeps it
if (opts.gfxV === 2) { opts.gfxAuto = opts.gfx === 'high'; opts.gfxV = 3; opts.gfxFor = ''; }
function saveOpts() { store.set('zt_opts', opts); }

// ---------- automatic graphics: first a guess from the graphics chip, then lowered if matches run slowly ----------
const GFX_NAME = { low: 'Rendah', mid: 'Sedang', high: 'Tinggi', ultra: 'Ultra' };
function gpuName() {
  try {
    const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch (e) { return ''; }
}
function guessGfx(gpu, mem, cores) {
  let q = null, m;
  if ((m = /adreno[^0-9]*(\d{3})/i.exec(gpu))) { const n = +m[1]; q = n >= 640 ? 'high' : n >= 610 || (n >= 530 && n < 600) ? 'mid' : 'low'; }
  else if (/immortalis|xclipse|apple/i.test(gpu)) q = 'high';
  else if ((m = /mali-g(\d+)/i.exec(gpu))) { const n = +m[1]; q = [76, 77, 78, 710, 715, 720, 725, 925].includes(n) ? 'high' : [31, 51, 310].includes(n) ? 'low' : 'mid'; }
  else if (/mali-t|powervr.*(ge8|g6)/i.test(gpu)) q = 'low';
  else if (/powervr/i.test(gpu)) q = 'mid';
  if (!q) q = mem && mem <= 3 ? 'low' : (mem >= 6 || !mem) && cores >= 8 ? 'high' : 'mid';
  if (mem && mem <= 2) q = 'low'; else if (mem && mem <= 3 && q === 'high') q = 'mid';
  return q;
}
// choose the setting once per device (or again when the player presses Otomatis)
function autoGfx(again) {
  if (!opts.gfxAuto) return;
  const gpu = gpuName();
  if (!again && opts.gfxFor === gpu) return;   // already chosen, and maybe lowered since: keep it
  opts.gfxFor = gpu;
  opts.gfx = MOBILE ? guessGfx(gpu, navigator.deviceMemory, navigator.hardwareConcurrency || 4) : 'high';
  saveOpts();
}
autoGfx();
// the match was slow although the resolution was already at its lowest: use one step less from the next match on
function lowerGfx() {
  const q = { ultra: 'high', high: 'mid', mid: 'low' }[opts.gfx];
  if (!opts.gfxAuto || !q) return;
  opts.gfx = q; saveOpts(); applyGfx();
}
function applyGfx() {
  const q = opts.gfx;
  // render resolution (times CSS pixels); phones have 2.5-3x screens, so 'high' and 'ultra' are what look sharp there
  gfxDpr = q === 'low' ? 1 : q === 'mid' ? 1.5 : q === 'high' ? 2 : 3;
  autoScale = 1;
  resize();
  loadHDTextures();
  const sh = q !== 'low';
  if (renderer.shadowMap.enabled !== sh) {
    renderer.shadowMap.enabled = sh;
    const upd = (o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); };
    scene.traverse(upd); lobbyScene.traverse(upd);
  }
}
// ---------- HD surface textures (assets/tex): 1024 px on phones, 2048 px on PC or Ultra; normal maps where the GPU allows ----------
let hdSet = null;
function loadHDTextures() {
  const set = !MOBILE || opts.gfx === 'ultra' ? 'hd/' : '';
  if (hdSet === set) return;
  hdSet = set;
  const load = (name, apply) => { const img = new Image(); img.onload = () => apply(img); img.src = 'assets/tex/' + set + name + '.jpg'; };
  const swap = (tex) => (img) => { tex.image = img; tex.needsUpdate = true; };
  for (const k of ['grass', 'asphalt', 'wall', 'brick', 'floor', 'roof', 'crate', 'leaves']) load(k, swap(TEX[k]));
  const useNormals = opts.gfx !== 'low' && (!MOBILE || opts.gfx === 'ultra');
  const nmap = (name, from, mats, k) => load(name, (img) => {
    const t = new T.Texture(img); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.copy(from.repeat); t.anisotropy = from.anisotropy; t.needsUpdate = true;
    for (const m of mats) { m.normalMap = useNormals ? t : null; m.normalScale.set(k, k); m.needsUpdate = true; }
  });
  nmap('grass_n', TEX.grass, [ground.material], 0.6);
  nmap('asphalt_n', TEX.asphalt, [MAT.road], 0.5);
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
  document.querySelectorAll('#oGfx button').forEach((b) => b.classList.toggle('active', b.dataset.v === (opts.gfxAuto ? 'auto' : opts.gfx)));
  $('#oGfx button[data-v="auto"]').textContent = opts.gfxAuto ? `Otomatis (${GFX_NAME[opts.gfx]})` : 'Otomatis';
  document.querySelectorAll('#oWx button').forEach((b) => b.classList.toggle('active', b.dataset.v === opts.wx));
  document.querySelectorAll('#oVib button').forEach((b) => b.classList.toggle('active', (b.dataset.v === '1') === !!opts.vib));
  document.querySelectorAll('#oAim button').forEach((b) => b.classList.toggle('active', b.dataset.v === opts.aim));
  document.querySelectorAll('#oFps button').forEach((b) => b.classList.toggle('active', (b.dataset.v === '1') === !!opts.fps));
}
function openOptions() {
  syncOptUI();
  $('#oQuit').classList.toggle('hidden', state !== 'play');
  $('#optTitle').textContent = state === 'play' ? 'Jeda' : 'Opsi';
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
document.querySelectorAll('#oGfx button').forEach((b) => b.addEventListener('click', () => {
  opts.gfxAuto = b.dataset.v === 'auto';
  if (opts.gfxAuto) autoGfx(true); else opts.gfx = b.dataset.v;
  applyGfx(); syncOptUI(); saveOpts();
}));
document.querySelectorAll('#oWx button').forEach((b) => b.addEventListener('click', () => { opts.wx = b.dataset.v; syncOptUI(); saveOpts(); }));
document.querySelectorAll('#oVib button').forEach((b) => b.addEventListener('click', () => { opts.vib = b.dataset.v === '1'; if (opts.vib) buzz(40); syncOptUI(); saveOpts(); }));
document.querySelectorAll('#oAim button').forEach((b) => b.addEventListener('click', () => { opts.aim = b.dataset.v; syncOptUI(); saveOpts(); }));
document.querySelectorAll('#oFps button').forEach((b) => b.addEventListener('click', () => { opts.fps = b.dataset.v === '1'; syncOptUI(); saveOpts(); }));
$('#oLayout').addEventListener('click', openLayoutEditor);
$('#oClose').addEventListener('click', closeOptions);
$('#tOpt').addEventListener('click', openOptions);
$('#tOpt').addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true });
$('#lbOpt').addEventListener('click', openOptions);
$('#oQuit').addEventListener('click', () => {
  closeOptions();
  if (state === 'play') {
    if (typeof training !== 'undefined' && training) { endTraining(true); return; }   // the shooting range is not a match: no statistics
    const alive = entities.filter((e) => e.alive).length;
    recordMatch(false, alive, player.kills);
    profileAfterMatch({ win: false, rank: alive, kills: player.kills, heads: player.heads, heals: player.healsUsed, drive: player.driveDist, time: gameTime - (player.landT || 0) });
    stopEngine();
    enterLobby();
  }
});

// ---------- player profile & stats ----------
const DEFAULT_LOOK = { skin: 0xd8a47c, shirt: 0x5a6a48, pants: 0x4a4f5a, hair: 0x1a1410, hairStyle: 'short', gloves: true };
function playerLook() { return Object.assign({}, store.get('zt_look', DEFAULT_LOOK), { isPlayerLook: true, uniform: typeof profile !== 'undefined' ? profile.uniform : 0 }); }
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
  $('#lbBots').textContent = `${Math.round(DIFFS[selectedDiff].bots * MODE.botMul)} bot + kamu`;
  if (typeof renderMissions === 'function') renderMissions();
  if (typeof claimLevels === 'function' && state === 'lobby') claimLevels();
  $('#lbMusic').classList.toggle('off', !opts.musicOn);
  if (typeof profile !== 'undefined') $('#lbCoinN').textContent = profile.coins.toLocaleString('id-ID');
}
function playerName() { return ($('#nameInput').value || 'Pemain').trim().slice(0, 14) || 'Pemain'; }

// ---------- lobby 3D scene: golden-hour airfield ----------
const lobbyScene = new T.Scene();
// modern hangar showroom: polished floor, clean wall panels with LED lines, ceiling trusses with light bars,
// an open door onto the apron where the transport jet waits, a parked car and hard cases; soft studio lighting
lobbyScene.fog = new T.Fog(0xc9d4de, 70, 320);
const lobbyCam = new T.PerspectiveCamera(36, 1, 0.1, 600);
let lobbyPlane = null, lobbyDust = null, lobbyRing = null, lobbyBeacons = [];
{
  const sky = new T.Mesh(new T.SphereGeometry(400, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h = vP.y; vec3 c = mix(vec3(0.86,0.9,0.94), vec3(0.36,0.56,0.82), smoothstep(0.0, 0.55, h)); c = mix(vec3(0.78,0.8,0.8), c, smoothstep(-0.05, 0.02, h)); gl_FragColor = vec4(c, 1.0); }',
  }));
  lobbyScene.add(sky);
  lobbyScene.add(new T.HemisphereLight(0xe8f0f8, 0x30353b, 0.75));
  const key = new T.DirectionalLight(0xfff4e6, 2.2);
  key.position.set(-4, 9, 6); key.castShadow = true;
  key.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048); key.shadow.radius = 6; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  lobbyScene.add(key);
  const fill = new T.DirectionalLight(0xbcd6ff, 0.6); fill.position.set(6, 3, 6); lobbyScene.add(fill);
  const rim = new T.DirectionalLight(0x9fdcff, 1.8); rim.position.set(3, 4, -8); lobbyScene.add(rim);   // cool rim from the open door
  const spot = new T.SpotLight(0xffffff, 55, 14, 0.38, 0.85, 1.6); spot.position.set(0.8, 6.5, 3.5); spot.target.position.set(0, 1.0, 0); lobbyScene.add(spot, spot.target);
  const add = (m, x, y, z, ry) => { m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); lobbyScene.add(m); return m; };
  const box = (mat, sx, sy, sz, x, y, z, ry) => { const m = new T.Mesh(GEO.box, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.castShadow = m.receiveShadow = true; lobbyScene.add(m); return m; };
  // polished concrete floor with faint expansion joints
  const floorTex = canvasTex(512, (g, sz) => {
    g.fillStyle = '#8d9296'; g.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 2600; i++) { const v = 120 + Math.random() * 40; g.fillStyle = `rgba(${v},${v + 4},${v + 8},0.18)`; g.fillRect(Math.random() * sz, Math.random() * sz, 2 + Math.random() * 6, 2 + Math.random() * 6); }
    g.strokeStyle = 'rgba(40,44,48,0.55)'; g.lineWidth = 3; g.strokeRect(0, 0, sz, sz);
  });
  floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping; floorTex.repeat.set(8, 6);
  const floor = new T.Mesh(new T.PlaneGeometry(48, 36), std({ color: 0xffffff, map: floorTex, roughness: 0.32, metalness: 0.15, envMap: ENV, envMapIntensity: 0.6 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = -4; floor.receiveShadow = true; lobbyScene.add(floor);
  // apron outside the door
  const apron = new T.Mesh(new T.PlaneGeometry(260, 160), std({ color: 0xc2c4c2, map: TEX.asphalt, roughness: 0.9 }));
  apron.rotation.x = -Math.PI / 2; apron.position.set(0, -0.01, -100); apron.receiveShadow = true; lobbyScene.add(apron);
  // walls: back wall with a wide open door (x -16..4), side walls; light grey panels with vertical seams and LED lines
  const wallM = std({ color: 0xd9dee3, roughness: 0.55, metalness: 0.2 }), darkM = std({ color: 0x2b3036, roughness: 0.5, metalness: 0.5 });
  const led = new T.MeshBasicMaterial({ color: 0x8ff0ff }), warm = new T.MeshBasicMaterial({ color: 0xfff6e6 });
  const H = 9, ZB = -12;
  box(wallM, 20, H, 0.4, 14, H / 2, ZB);                 // right of the door
  box(wallM, 8, H, 0.4, -20, H / 2, ZB);                 // left of the door
  box(wallM, 20, 2.2, 0.4, -6, H - 1.1, ZB);             // lintel over the door
  box(darkM, 20.4, 0.5, 0.6, -6, H - 2.4, ZB + 0.1);     // door header beam
  for (const sx of [-1, 1]) box(wallM, 0.4, H, 34, sx * 24, H / 2, ZB + 17);
  for (let z = ZB + 3; z < 22; z += 3) for (const sx of [-1, 1]) box(darkM, 0.06, H - 0.4, 0.08, sx * 23.78, H / 2, z);
  for (const y of [1.0, 6.2]) { box(led, 20, 0.05, 0.04, 14, y, ZB + 0.24); for (const sx of [-1, 1]) box(led, 0.04, 0.05, 34, sx * 23.76, y, ZB + 17); }
  // door rails and the big sliding panels parked to the side
  // ceiling with trusses and light bars
  const ceil = new T.Mesh(new T.PlaneGeometry(48, 34), std({ color: 0x3a4048, roughness: 0.8, side: T.DoubleSide }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, ZB + 17); lobbyScene.add(ceil);
  for (let z = ZB + 2; z < 22; z += 4) {
    box(darkM, 47, 0.35, 0.25, 0, H - 0.6, z);
    const l = box(warm, 10, 0.06, 0.3, 0, H - 0.82, z); l.castShadow = false;
    for (const x of [-14, 14]) { const l2 = box(warm, 6, 0.06, 0.3, x, H - 0.82, z); l2.castShadow = false; }
  }
  // yellow floor guide lines and a parking box for the car
  const lineM = new T.MeshBasicMaterial({ color: 0xe8c45a });
  const fl = (sx, sz, x, z, ry) => { const m = new T.Mesh(new T.PlaneGeometry(sx, sz), lineM); m.rotation.x = -Math.PI / 2; if (ry) m.rotation.z = ry; m.position.set(x, 0.006, z); lobbyScene.add(m); };
  fl(0.12, 30, -10.5, -2); fl(0.12, 30, 9.5, -2);
  // turntable: dark brushed metal with a thin cyan ring
  const pad = new T.Mesh(new T.CylinderGeometry(1.55, 1.65, 0.16, 64), [std({ color: 0x30353c, roughness: 0.35, metalness: 0.8, envMap: ENV, envMapIntensity: 0.9 }), std({ color: 0x262a30, roughness: 0.28, metalness: 0.85, envMap: ENV, envMapIntensity: 1.0 }), std({ color: 0x1d2025, roughness: 0.6, metalness: 0.5 })]);
  pad.position.y = 0.08; pad.receiveShadow = true; pad.castShadow = true; lobbyScene.add(pad);
  lobbyRing = new T.Mesh(new T.TorusGeometry(1.58, 0.018, 8, 96), new T.MeshBasicMaterial({ color: 0x5fe4ff, transparent: true }));
  lobbyRing.rotation.x = Math.PI / 2; lobbyRing.position.y = 0.165; lobbyScene.add(lobbyRing);
  const glow = new T.Mesh(new T.CircleGeometry(2.4, 48), new T.MeshBasicMaterial({ map: canvasTex(128, (g, sz) => { const r = g.createRadialGradient(sz / 2, sz / 2, sz * 0.3, sz / 2, sz / 2, sz / 2); r.addColorStop(0, 'rgba(95,228,255,0.35)'); r.addColorStop(1, 'rgba(95,228,255,0)'); g.fillStyle = r; g.fillRect(0, 0, sz, sz); }), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01; lobbyScene.add(glow);
  // the car on display, three-quarter view
  const car = add(buildCar('sedan', 0x8a1f2a), 3.9, 0, -5.4, -2.5);
  car.userData.lobby = true;
  // hard cases and a weapon locker on the left
  const caseM = std({ color: 0x3a4148, roughness: 0.5, metalness: 0.3 }), caseL = std({ color: 0x23282e, roughness: 0.6 });
  box(caseM, 1.2, 0.55, 0.7, -3.6, 0.275, -2.6, 0.25); box(caseM, 1.0, 0.45, 0.6, -3.55, 0.775, -2.6, 0.18); box(caseM, 0.8, 0.5, 0.6, -2.5, 0.25, -3.3, -0.3);
  for (const [x, y, z, r] of [[-3.6, 0.38, -2.6, 0.25], [-3.55, 0.82, -2.6, 0.18]]) { const l = box(led, 0.6, 0.02, 0.01, x + Math.sin(r) * 0.36, y, z + Math.cos(r) * 0.36, r); l.castShadow = false; }
  box(caseL, 1.6, 2.2, 0.5, -7.5, 1.1, -11.4); box(led, 1.5, 0.03, 0.02, -7.5, 2.1, -11.14);
  // the transport jet waiting on the apron, seen through the door; beacons on the apron
  lobbyPlane = buildPlane(); lobbyPlane.scale.setScalar(0.8); lobbyPlane.position.set(-10, 2.2, -62); lobbyPlane.rotation.set(0, 0.35, 0); lobbyScene.add(lobbyPlane);
  for (let i = 0; i < 6; i++) {
    const bc = new T.Mesh(new T.SphereGeometry(0.1, 10, 8), new T.MeshBasicMaterial({ color: 0xff5a3c }));
    bc.position.set(-15 + i * 4, 0.12, -20); lobbyScene.add(bc); lobbyBeacons.push(bc);
  }
  // more of the airfield beyond the apron: low hangars, a control tower and a tree line on the horizon
  const farM = std({ color: 0xb9c0c6, roughness: 0.8 }), farD = std({ color: 0x6f7a84, roughness: 0.7 }), treeM = std({ color: 0x5f7a55, roughness: 1 });
  for (const [x, z, w, h] of [[-60, -120, 40, 12], [-10, -135, 34, 10], [40, -125, 46, 14]]) { box(farM, w, h, 18, x, h / 2, z); box(farD, w + 0.5, 1, 18.5, x, h, z); }
  box(farM, 5, 22, 5, 70, 11, -100); box(new T.MeshStandardMaterial({ color: 0x223040, roughness: 0.1, metalness: 0.6 }), 8, 3.5, 8, 70, 23.5, -100);
  for (let i = 0; i < 40; i++) { const t = new T.Mesh(new T.IcosahedronGeometry(1, 1), treeM); t.position.set(-170 + i * 9 + rand(-3, 3), 3, -165 + rand(-6, 6)); t.scale.set(rand(5, 8), rand(4, 7), rand(5, 8)); lobbyScene.add(t); }
  // fine dust in the light shafts
  const N = 120, dp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { dp[i * 3] = rand(-5, 5); dp[i * 3 + 1] = rand(0, 5); dp[i * 3 + 2] = rand(-5, 3); }
  const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(dp, 3));
  lobbyDust = new T.Points(dg, new T.PointsMaterial({ color: 0xffffff, size: 0.02, transparent: true, opacity: 0.45, depthWrite: false }));
  lobbyScene.add(lobbyDust);
}
let lobbyEnt = null, lobbyYaw = 0.35, lobbyDrag = null, lobbyT = 0;
function buildLobbyChar() {
  if (lobbyEnt) dropBody(lobbyEnt.mesh, lobbyScene);
  lobbyEnt = makeEntity(0, 0, playerName(), playerLook(), true);
  scene.remove(lobbyEnt.mesh);
  lobbyScene.add(lobbyEnt.mesh);
  lobbyEnt.mesh.position.y = 0.165; lobbyEnt.lobby = true;
  lobbyEnt.weapons[0] = { id: 'ar5', mag: 30, auto: true }; lobbyEnt.scope = 1;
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
  // ambient motion: the jet idles on the apron with its fans turning
  for (const pp of lobbyPlane.userData.props) pp.rotation.x += dt * 12;
  if (lobbyPlane.userData.beacon) lobbyPlane.userData.beacon.visible = (lobbyT % 1.2) < 0.15;
  const dp = lobbyDust.geometry.attributes.position;
  for (let i = 0; i < dp.count; i++) { let y = dp.getY(i) + dt * 0.12; if (y > 4) y = 0; dp.setY(i, y); dp.setX(i, dp.getX(i) + Math.sin(lobbyT + i) * dt * 0.05); }
  dp.needsUpdate = true;
  lobbyRing.material.opacity = 0.75 + Math.sin(lobbyT * 1.6) * 0.2;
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
document.querySelectorAll('.diff:not(.modeSeg) button').forEach((b) => b.addEventListener('click', () => setTimeout(refreshLobbyUI, 0)));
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
