'use strict';
// ZONA TERAKHIR — battle royale 3D orang ketiga (Three.js, tanpa build step)
// Logika permainan berjalan di bidang tanah (x, y) dalam meter; tinggi = sumbu Y Three.js.
// Pemetaan ke 3D: three.x = x, three.z = y.

const $ = (s) => document.querySelector(s);
const T = THREE;
const glCanvas = $('#game');
const hudCanvas = $('#hud');
const ctx = hudCanvas.getContext('2d');
const MOBILE = 'ontouchstart' in window && matchMedia('(pointer: coarse)').matches;

const renderer = new T.WebGLRenderer({ canvas: glCanvas, antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = !MOBILE;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const camera = new T.PerspectiveCamera(70, 1, 0.1, 900);
let W = 0, H = 0, DPR = 1;
function resize() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(Math.min(DPR, MOBILE ? 1.25 : 1.75));
  renderer.setSize(W, H, false);
  glCanvas.style.width = W + 'px'; glCanvas.style.height = H + 'px';
  hudCanvas.width = W * DPR; hudCanvas.height = H * DPR;
  hudCanvas.style.width = W + 'px'; hudCanvas.style.height = H + 'px';
  camera.aspect = W / H; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---------- util ----------
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const d2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function weighted(table) {
  let total = 0;
  for (const k in table) total += table[k];
  let r = Math.random() * total;
  for (const k in table) { r -= table[k]; if (r <= 0) return k; }
  return Object.keys(table)[0];
}

// ---------- data ----------
const WORLD = 400;      // meter
const CELL = 10;
const GN = WORLD / CELL;
const EYE = 1.6;

const WEAPONS = {
  pistol:  { name: 'Pistol',        dmg: 18, rate: 0.28,  speed: 260, spread: 0.018, mag: 12, reload: 1.1, range: 60,  pellets: 1, tier: 1, color: '#d9d9d9', len: 0.35 },
  smg:     { name: 'SMG',           dmg: 11, rate: 0.075, speed: 280, spread: 0.04,  mag: 30, reload: 1.6, range: 65,  pellets: 1, tier: 2, color: '#8fd3ff', len: 0.55 },
  shotgun: { name: 'Shotgun',       dmg: 11, rate: 0.85,  speed: 250, spread: 0.085, mag: 6,  reload: 2.0, range: 30,  pellets: 8, tier: 2, color: '#ff9b6b', len: 0.75 },
  rifle:   { name: 'Senapan Serbu', dmg: 19, rate: 0.11,  speed: 400, spread: 0.018, mag: 30, reload: 1.9, range: 160, pellets: 1, tier: 3, color: '#9cff8f', len: 0.85 },
  sniper:  { name: 'Sniper',        dmg: 85, rate: 1.3,   speed: 700, spread: 0.002, mag: 5,  reload: 2.6, range: 320, pellets: 1, tier: 3, color: '#ffe066', len: 1.1 },
};
const DIFFS = {
  easy:   { bots: 19, aimErr: 0.055, react: 0.75, detect: 45, turn: 5,  name: 'Mudah' },
  normal: { bots: 29, aimErr: 0.032, react: 0.5,  detect: 60, turn: 8,  name: 'Normal' },
  hard:   { bots: 39, aimErr: 0.018, react: 0.3,  detect: 75, turn: 12, name: 'Sulit' },
};
const PHASES = [
  { wait: 50, shrink: 40, f: 0.55, dmg: 2 },
  { wait: 40, shrink: 32, f: 0.55, dmg: 4 },
  { wait: 32, shrink: 26, f: 0.5,  dmg: 7 },
  { wait: 26, shrink: 22, f: 0.45, dmg: 11 },
  { wait: 20, shrink: 18, f: 0.4,  dmg: 16 },
  { wait: 15, shrink: 15, f: 0,    dmg: 25 },
];
const SCOPE_FOV = { 2: 32, 4: 17, 8: 8.5 };
const BOT_NAMES = ['Elang', 'Harimau', 'Kobra', 'Badak', 'Rusa', 'Komodo', 'Gagak', 'Banteng', 'Serigala', 'Macan',
  'Kancil', 'Buaya', 'Merak', 'Hiu', 'Paus', 'Beruang', 'Rajawali', 'Musang', 'Tapir', 'Kijang', 'Bekantan',
  'Jalak', 'Cendrawasih', 'Anoa', 'Trenggiling', 'Kakatua', 'Landak', 'Kelelawar', 'Belibis', 'Lutung', 'Pesut',
  'Tarsius', 'Biawak', 'Rangkong', 'Kuskus', 'Babirusa', 'Celeng', 'Walet', 'Garuda', 'Bangau'];
const BOT_COLORS = ['#c9453d', '#d07a2c', '#c2ad2c', '#6aa83c', '#2f9f88', '#3a86c4', '#7656c4', '#b84f9b', '#9a9a9a', '#8a6446'];

// ---------- state ----------
let obstacles, grid, buildings, bushes, loot, bullets, entities, particles, feed, announces;
let player, zone, diff, state = 'menu', gameTime = 0, spectate = null, hitMarker = 0, playerRank = 0;
let selectedDiff = 'normal';
let pitch = -0.08, camShake = 0, curFov = 70;

// ---------- scene ----------
const SKY = 0xa8d4f0;
const scene = new T.Scene();
scene.background = new T.Color(SKY);
scene.fog = new T.Fog(SKY, 140, 420);
const hemi = new T.HemisphereLight(0xdff2ff, 0x4a6b33, 0.9);
scene.add(hemi);
scene.add(new T.AmbientLight(0xffffff, 0.45));
const sun = new T.DirectionalLight(0xfff1d6, 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
sun.shadow.bias = -0.0008;
scene.add(sun); scene.add(sun.target);

function grassTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6c9a45'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(80,130,50,0.5)' : 'rgba(140,180,90,0.35)';
    g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2 + Math.random() * 3);
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(80, 80);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const sea = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.MeshLambertMaterial({ color: 0x3a8fc4 }));
sea.rotation.x = -Math.PI / 2; sea.position.set(WORLD / 2, -0.6, WORLD / 2);
scene.add(sea);
const sand = new T.Mesh(new T.PlaneGeometry(WORLD + 40, WORLD + 40), new T.MeshLambertMaterial({ color: 0xe0cf98 }));
sand.rotation.x = -Math.PI / 2; sand.position.set(WORLD / 2, -0.25, WORLD / 2);
scene.add(sand);
const ground = new T.Mesh(new T.PlaneGeometry(WORLD, WORLD), new T.MeshLambertMaterial({ map: grassTexture() }));
ground.rotation.x = -Math.PI / 2; ground.position.set(WORLD / 2, 0, WORLD / 2);
ground.receiveShadow = true;
scene.add(ground);

let worldGroup = null; // per-round meshes
const dummy = new T.Object3D();
const MAT = {
  wall: new T.MeshLambertMaterial({ color: 0xb9a58a }),
  floor: new T.MeshLambertMaterial({ color: 0x8a7458 }),
  crate: new T.MeshLambertMaterial({ color: 0xa8743a }),
  cover: new T.MeshLambertMaterial({ color: 0x8d8f94 }),
  trunk: new T.MeshLambertMaterial({ color: 0x6b4a2b }),
  crown: new T.MeshLambertMaterial({ color: 0xffffff }),
  rock: new T.MeshLambertMaterial({ color: 0x8b8e94, flatShading: true }),
  bush: new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
  skin: new T.MeshLambertMaterial({ color: 0xe0b48c }),
  dark: new T.MeshLambertMaterial({ color: 0x22262c }),
  vest: new T.MeshLambertMaterial({ color: 0x3f6fa8 }),
};
const GEO = {
  box: new T.BoxGeometry(1, 1, 1),
  trunk: new T.CylinderGeometry(0.28, 0.42, 1, 6),
  crown: new T.IcosahedronGeometry(1, 0),
  rock: new T.DodecahedronGeometry(1, 0),
  bush: new T.IcosahedronGeometry(1, 1),
  body: new T.CapsuleGeometry(0.32, 0.75, 4, 10),
  head: new T.SphereGeometry(0.22, 12, 10),
  loot: new T.BoxGeometry(0.55, 0.35, 0.55),
  vest: new T.CylinderGeometry(0.36, 0.36, 0.55, 10),
};

// zone visuals
const zoneWall = new T.Mesh(new T.CylinderGeometry(1, 1, 80, 120, 1, true),
  new T.MeshBasicMaterial({ color: 0x6a4cff, transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false, fog: false }));
zoneWall.position.y = 39;
scene.add(zoneWall);
const ringPts = [];
for (let i = 0; i <= 128; i++) { const a = (i / 128) * Math.PI * 2; ringPts.push(new T.Vector3(Math.cos(a), 0, Math.sin(a))); }
const nextRing = new T.Line(new T.BufferGeometry().setFromPoints(ringPts), new T.LineBasicMaterial({ color: 0xffffff, fog: false }));
nextRing.position.y = 0.15;
scene.add(nextRing);

// tracers
const MAX_TR = 600;
const trPos = new Float32Array(MAX_TR * 6);
const trGeo = new T.BufferGeometry();
trGeo.setAttribute('position', new T.BufferAttribute(trPos, 3));
const tracers = new T.LineSegments(trGeo, new T.LineBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.9 }));
tracers.frustumCulled = false;
scene.add(tracers);
// sparks
const MAX_SP = 400;
const spPos = new Float32Array(MAX_SP * 3);
const spCol = new Float32Array(MAX_SP * 3);
const spGeo = new T.BufferGeometry();
spGeo.setAttribute('position', new T.BufferAttribute(spPos, 3));
spGeo.setAttribute('color', new T.BufferAttribute(spCol, 3));
const sparks = new T.Points(spGeo, new T.PointsMaterial({ size: 0.12, vertexColors: true }));
sparks.frustumCulled = false;
scene.add(sparks);

// ---------- spatial grid ----------
function gridAdd(o) {
  const m = 2;
  let x0, y0, x1, y1;
  if (o.kind === 'circle') { x0 = o.x - o.r - m; y0 = o.y - o.r - m; x1 = o.x + o.r + m; y1 = o.y + o.r + m; }
  else { x0 = o.x - m; y0 = o.y - m; x1 = o.x + o.w + m; y1 = o.y + o.h + m; }
  const cx0 = clamp(Math.floor(x0 / CELL), 0, GN - 1), cx1 = clamp(Math.floor(x1 / CELL), 0, GN - 1);
  const cy0 = clamp(Math.floor(y0 / CELL), 0, GN - 1), cy1 = clamp(Math.floor(y1 / CELL), 0, GN - 1);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) grid[cy * GN + cx].push(o);
}
const EMPTY = [];
function cellAt(x, y) {
  if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return EMPTY;
  return grid[Math.floor(y / CELL) * GN + Math.floor(x / CELL)];
}
// is point (x, y) at height h inside an obstacle?
function blocked3(x, y, h) {
  if (h < 0) return true;
  for (const o of cellAt(x, y)) {
    if (h > o.ht) continue;
    if (o.kind === 'circle') { if (d2(x, y, o.x, o.y) < o.r * o.r) return true; }
    else if (x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) return true;
  }
  return false;
}
function los(ax, ay, bx, by, h = 1.5) {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.ceil(dist / 0.8);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (blocked3(ax + (bx - ax) * t, ay + (by - ay) * t, h)) return false;
  }
  return true;
}
function circleFree(x, y, r) {
  if (x < r || y < r || x > WORLD - r || y > WORLD - r) return false;
  for (const o of obstacles) {
    if (o.kind === 'circle') { if (d2(x, y, o.x, o.y) < (r + o.r) * (r + o.r)) return false; }
    else {
      const cx = clamp(x, o.x, o.x + o.w), cy = clamp(y, o.y, o.y + o.h);
      if (d2(x, y, cx, cy) < r * r) return false;
    }
  }
  return true;
}

// ---------- map generation ----------
function rectOverlaps(x, y, w, h, margin) {
  for (const b of buildings) if (x < b.x + b.w + margin && x + w + margin > b.x && y < b.y + b.h + margin && y + h + margin > b.y) return true;
  return false;
}
function addRect(x, y, w, h, ht, type) { obstacles.push({ kind: 'rect', x, y, w, h, ht, type }); }
function addBuilding(x, y, w, h) {
  const t = 0.4, door = 2.4, ht = 3.4;
  const half = (w - door) / 2;
  addRect(x, y, half, t, ht, 'wall');
  addRect(x + half + door, y, half, t, ht, 'wall');
  addRect(x, y + h - t, half, t, ht, 'wall');
  addRect(x + half + door, y + h - t, half, t, ht, 'wall');
  const sideHalf = (h - 2 * t - door) / 2;
  addRect(x, y + t, t, h - 2 * t, ht, 'wall');
  addRect(x + w - t, y + t, t, sideHalf, ht, 'wall');
  addRect(x + w - t, y + t + sideHalf + door, t, sideHalf, ht, 'wall');
  // interior divider with gap
  if (w > 13) addRect(x + w * 0.55, y + t, t, h * 0.45, ht, 'wall');
  buildings.push({ x, y, w, h });
}
function generateMap() {
  obstacles = []; buildings = []; bushes = []; loot = [];
  grid = Array.from({ length: GN * GN }, () => []);
  let tries = 0;
  while (buildings.length < 34 && tries++ < 800) {
    const w = rand(10, 17), h = rand(9, 14);
    const x = rand(10, WORLD - 10 - w), y = rand(10, WORLD - 10 - h);
    if (rectOverlaps(x, y, w, h, 9)) continue;
    addBuilding(x, y, w, h);
  }
  const insideBuilding = (x, y, m) => buildings.some((b) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m);
  tries = 0; let crates = 0;
  while (crates < 150 && tries++ < 3000) {
    const s = rand(1.3, 2.2);
    const long = Math.random() < 0.3;
    let w = long ? s * 2.6 : s, h = long ? 0.6 : s;
    if (long && Math.random() < 0.5) [w, h] = [h, w];
    const x = rand(5, WORLD - 5 - w), y = rand(5, WORLD - 5 - h);
    if (insideBuilding(x + w / 2, y + h / 2, 4)) continue;
    if (!circleFree(x + w / 2, y + h / 2, Math.max(w, h) / 2 + 2.5)) continue;
    addRect(x, y, w, h, long ? 1.3 : rand(1.1, 2.3), long ? 'cover' : 'crate');
    crates++;
  }
  tries = 0; let round = 0;
  while (round < 480 && tries++ < 6000) {
    const tree = Math.random() < 0.62;
    const r = tree ? rand(0.35, 0.5) : rand(0.8, 2.2);
    const x = rand(4, WORLD - 4), y = rand(4, WORLD - 4);
    if (insideBuilding(x, y, r + 3)) continue;
    if (!circleFree(x, y, (tree ? 3 : r + 2.5))) continue;
    obstacles.push({ kind: 'circle', x, y, r, ht: tree ? 7 : r * 1.25, type: tree ? 'tree' : 'rock', s: tree ? rand(0.85, 1.3) : 1 });
    round++;
  }
  for (const o of obstacles) gridAdd(o);
  tries = 0;
  while (bushes.length < 260 && tries++ < 5000) {
    const r = rand(1.1, 1.9);
    const x = rand(4, WORLD - 4), y = rand(4, WORLD - 4);
    if (insideBuilding(x, y, r)) continue;
    if (!circleFree(x, y, 0.6)) continue;
    if (bushes.some((b) => d2(b.x, b.y, x, y) < (b.r + r) ** 2)) continue;
    bushes.push({ x, y, r });
  }
  for (const b of buildings) {
    const n = randi(3, 5);
    for (let i = 0; i < n; i++) {
      let x, y, k = 0;
      do { x = rand(b.x + 1.5, b.x + b.w - 1.5); y = rand(b.y + 1.5, b.y + b.h - 1.5); } while (blocked3(x, y, 0.5) && k++ < 10);
      spawnRandomLoot(x, y, true);
    }
  }
  tries = 0; let open = 0;
  while (open < 240 && tries++ < 4000) {
    const x = rand(4, WORLD - 4), y = rand(4, WORLD - 4);
    if (!circleFree(x, y, 1)) continue;
    spawnRandomLoot(x, y, false);
    open++;
  }
}
function spawnRandomLoot(x, y, rich) {
  const type = weighted(rich ? { weapon: 38, ammo: 22, med: 18, armor: 12, scope: 10 } : { weapon: 30, ammo: 32, med: 18, armor: 12, scope: 8 });
  if (type === 'weapon') {
    const id = weighted(rich ? { smg: 30, shotgun: 25, rifle: 28, sniper: 12, pistol: 5 } : { smg: 30, shotgun: 25, rifle: 20, sniper: 7, pistol: 18 });
    addLoot({ x, y, type, id, mag: WEAPONS[id].mag });
    addLoot({ x: x + rand(-1.2, 1.2), y: y + rand(-1.2, 1.2), type: 'ammo', amount: randi(30, 50) });
  } else if (type === 'ammo') addLoot({ x, y, type, amount: randi(30, 60) });
  else if (type === 'med') addLoot({ x, y, type, amount: 1 });
  else if (type === 'scope') addLoot({ x, y, type, amount: +weighted({ 2: 50, 4: 35, 8: 15 }) });
  else addLoot({ x, y, type, amount: 50 });
}

// ---------- building 3D world ----------
function instanced(geo, mat, list, setter, shadow = true) {
  if (!list.length) return;
  const m = new T.InstancedMesh(geo, mat, list.length);
  list.forEach((o, i) => {
    dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    const col = setter(o, dummy);
    dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    if (col) m.setColorAt(i, col);
  });
  m.castShadow = shadow; m.receiveShadow = true;
  worldGroup.add(m);
}
function buildWorldMeshes() {
  if (worldGroup) { scene.remove(worldGroup); worldGroup.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
  worldGroup = new T.Group();
  scene.add(worldGroup);
  instanced(GEO.box, MAT.floor, buildings, (b, d) => { d.position.set(b.x + b.w / 2, 0.03, b.y + b.h / 2); d.scale.set(b.w, 0.06, b.h); }, false);
  const rects = (type) => obstacles.filter((o) => o.type === type);
  const rectSet = (o, d) => { d.position.set(o.x + o.w / 2, o.ht / 2, o.y + o.h / 2); d.scale.set(o.w, o.ht, o.h); };
  instanced(GEO.box, MAT.wall, rects('wall'), rectSet);
  instanced(GEO.box, MAT.crate, rects('crate'), rectSet);
  instanced(GEO.box, MAT.cover, rects('cover'), rectSet);
  const trees = obstacles.filter((o) => o.type === 'tree');
  instanced(GEO.trunk, MAT.trunk, trees, (o, d) => { d.position.set(o.x, 2.2 * o.s, o.y); d.scale.set(1, 4.4 * o.s, 1); });
  const c1 = new T.Color(0x3f7a35), c2 = new T.Color(0x56913f), c3 = new T.Color(0x2f6a36);
  instanced(GEO.crown, MAT.crown, trees, (o, d) => { d.position.set(o.x, 5.4 * o.s, o.y); d.scale.set(2.6 * o.s, 3.2 * o.s, 2.6 * o.s); d.rotation.y = o.x; return pick([c1, c2, c3]); });
  instanced(GEO.rock, MAT.rock, obstacles.filter((o) => o.type === 'rock'), (o, d) => { d.position.set(o.x, o.r * 0.5, o.y); d.scale.set(o.r * 1.05, o.r * 1.05, o.r * 1.05); d.rotation.set(o.x, o.y, 0); });
  const b1 = new T.Color(0x4f8a3a), b2 = new T.Color(0x3d7a35);
  instanced(GEO.bush, MAT.bush, bushes, (b, d) => { d.position.set(b.x, b.r * 0.55, b.y); d.scale.set(b.r, b.r * 0.85, b.r); return Math.random() < 0.5 ? b1 : b2; }, false);
}

// ---------- loot meshes ----------
const LOOT_COLORS = { ammo: '#e6c23a', med: '#ff5d5d', armor: '#5db4ff', scope: '#d48bff' };
const lootMats = {};
function lootMat(color) {
  if (!lootMats[color]) lootMats[color] = new T.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35 });
  return lootMats[color];
}
function addLoot(l) {
  const color = l.type === 'weapon' ? WEAPONS[l.id].color : LOOT_COLORS[l.type];
  const mesh = new T.Mesh(GEO.loot, lootMat(color));
  if (l.type === 'weapon') mesh.scale.set(1.8 * WEAPONS[l.id].len + 0.3, 0.6, 0.5);
  mesh.position.set(l.x, 0.35, l.y);
  mesh.castShadow = !MOBILE;
  l.mesh = mesh; l.ph = Math.random() * 6;
  scene.add(mesh);
  loot.push(l);
  return l;
}
function removeLootAt(i) {
  const l = loot[i];
  scene.remove(l.mesh);
  loot.splice(i, 1);
}
function clearLoot() { if (loot) for (const l of loot) scene.remove(l.mesh); }

// ---------- entities ----------
function makeEntity(x, y, name, color, isPlayer) {
  const e = {
    x, y, r: 0.45, jy: 0, jv: 0, hp: 100, armor: 0, ammo: 24, meds: 0, scope: 1, stamina: 100, sprinting: false, ads: false, wantSprint: false,
    weapons: [{ id: 'pistol', mag: 12 }, null], slot: 0,
    angle: rand(-Math.PI, Math.PI), pitch: 0, cool: 0, reloadT: 0, healT: 0, hitT: 0,
    name, color, isPlayer, alive: true, kills: 0, moving: false, inBush: false, deadT: 0, walkPh: 0, vx: 0, vy: 0,
    target: null, react: 0, thinkT: rand(0, 0.3), wander: null, wanderT: 0, strafe: 1, strafeT: 0,
    lootGoal: null, alert: null, alertT: 0, stuckT: 0, unstickT: 0, unstickAng: 0, lastX: x, lastY: y, aimNoise: 0, aimNoiseP: 0, aimNoiseT: 0,
  };
  e.mesh = buildCharacter(color);
  scene.add(e.mesh);
  return e;
}
function buildCharacter(color) {
  const g = new T.Group();
  const mat = new T.MeshLambertMaterial({ color, emissive: 0xffffff, emissiveIntensity: 0 });
  const body = new T.Mesh(GEO.body, mat); body.position.y = 0.7; body.castShadow = true;
  const head = new T.Mesh(GEO.head, MAT.skin); head.position.y = 1.58; head.castShadow = true;
  const visor = new T.Mesh(GEO.box, MAT.dark); visor.scale.set(0.12, 0.08, 0.3); visor.position.set(0.18, 1.62, 0);
  const helmet = new T.Mesh(GEO.head, mat); helmet.scale.set(1.05, 0.55, 1.05); helmet.position.y = 1.68;
  const vest = new T.Mesh(GEO.vest, MAT.vest); vest.position.y = 0.95; vest.visible = false;
  const pack = new T.Mesh(GEO.box, MAT.dark); pack.scale.set(0.22, 0.45, 0.42); pack.position.set(-0.35, 0.95, 0);
  const gun = new T.Mesh(GEO.box, new T.MeshLambertMaterial({ color: 0x222222 }));
  gun.position.set(0.5, 1.22, 0.22); gun.castShadow = true;
  const tip = new T.Mesh(GEO.box, new T.MeshLambertMaterial({ color: 0xffffff }));
  const arm = new T.Mesh(GEO.box, MAT.skin); arm.scale.set(0.5, 0.11, 0.11); arm.position.set(0.25, 1.2, 0.22);
  g.add(body, head, visor, helmet, vest, pack, gun, tip, arm);
  g.userData = { mat, body, gun, tip, vest, head, helmet, visor, gunId: null };
  return g;
}
function curWeapon(e) { return e.weapons[e.slot]; }
function syncCharacter(e, dt) {
  const u = e.mesh.userData;
  if (!e.alive) {
    e.deadT += dt;
    e.mesh.rotation.z = Math.min(Math.PI / 2, e.deadT * 5);
    if (e.deadT > 6) e.mesh.visible = false;
    return;
  }
  e.mesh.position.set(e.x, e.jy, e.y);
  e.mesh.rotation.y = -e.angle;
  if (e.moving) e.walkPh += dt * (e.sprinting ? 14 : 9);
  u.body.position.y = 0.7 + (e.moving ? Math.abs(Math.sin(e.walkPh)) * 0.07 : 0);
  u.body.rotation.z = e.sprinting ? -0.18 : 0;
  u.mat.emissiveIntensity = e.hitT > 0 ? 0.7 : 0;
  u.vest.visible = e.armor > 0;
  const w = curWeapon(e);
  const id = w ? w.id : null;
  if (id !== u.gunId) {
    u.gunId = id;
    u.gun.visible = u.tip.visible = !!w;
    if (w) {
      const D = WEAPONS[w.id];
      u.gun.scale.set(D.len, 0.1, 0.09); u.gun.position.x = 0.3 + D.len / 2;
      u.tip.scale.set(0.06, 0.06, 0.1); u.tip.position.set(0.3 + D.len * 0.3, 1.29, 0.22);
      u.tip.material.color.set(D.color);
    }
  }
  // tilt gun with pitch
  u.gun.rotation.z = e.pitch * 0.6;
  const hideSelf = e.isPlayer && fpMode;
  e.mesh.visible = !hideSelf;
}

function spawnAll(name) {
  if (entities) for (const e of entities) scene.remove(e.mesh);
  entities = [];
  const pts = [];
  const total = diff.bots + 1;
  let tries = 0;
  while (pts.length < total && tries++ < 8000) {
    const x = rand(8, WORLD - 8), y = rand(8, WORLD - 8);
    if (!circleFree(x, y, 1)) continue;
    if (pts.some((p) => d2(p.x, p.y, x, y) < 24 * 24)) continue;
    pts.push({ x, y });
  }
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  pts.forEach((p, i) => {
    if (i === 0) entities.push(player = makeEntity(p.x, p.y, name, '#e8b923', true));
    else entities.push(makeEntity(p.x, p.y, names[(i - 1) % names.length] + randi(1, 99), pick(BOT_COLORS), false));
  });
}

// ---------- zone ----------
function initZone() {
  zone = { x: WORLD / 2, y: WORLD / 2, r: WORLD * 0.72, phase: 0, stage: 'wait', t: PHASES[0].wait, dmg: 1, fromX: 0, fromY: 0, fromR: 0, toX: 0, toY: 0, toR: 0 };
  setupNextZone();
}
function setupNextZone() {
  const P = PHASES[zone.phase];
  const toR = zone.phase === 0 ? WORLD * 0.38 : zone.r * P.f;
  const off = Math.random() * Math.max(0, zone.r - toR) * 0.8;
  const a = rand(0, Math.PI * 2);
  zone.toR = toR;
  zone.toX = clamp(zone.x + Math.cos(a) * off, toR * 0.5 + 10, WORLD - toR * 0.5 - 10);
  zone.toY = clamp(zone.y + Math.sin(a) * off, toR * 0.5 + 10, WORLD - toR * 0.5 - 10);
}
function updateZone(dt) {
  if (zone.stage === 'done') return;
  zone.t -= dt;
  const P = PHASES[zone.phase];
  if (zone.stage === 'wait' && zone.t <= 0) {
    zone.stage = 'shrink'; zone.t = P.shrink;
    zone.fromX = zone.x; zone.fromY = zone.y; zone.fromR = zone.r;
    zone.dmg = P.dmg;
    announce('Zona mulai menyusut!');
  } else if (zone.stage === 'shrink') {
    const p = clamp(1 - zone.t / P.shrink, 0, 1);
    zone.x = zone.fromX + (zone.toX - zone.fromX) * p;
    zone.y = zone.fromY + (zone.toY - zone.fromY) * p;
    zone.r = zone.fromR + (zone.toR - zone.fromR) * p;
    if (zone.t <= 0) {
      zone.phase++;
      if (zone.phase >= PHASES.length) { zone.stage = 'done'; zone.dmg = PHASES[PHASES.length - 1].dmg; return; }
      zone.stage = 'wait'; zone.t = PHASES[zone.phase].wait;
      setupNextZone();
    }
  }
}
const outsideZone = (e) => d2(e.x, e.y, zone.x, zone.y) > zone.r * zone.r;
function outsideZoneAt(x, y, margin) { return d2(x, y, zone.x, zone.y) > (zone.r + margin) * (zone.r + margin); }

// ---------- combat ----------
function muzzle(e) {
  const fx = Math.cos(e.angle), fy = Math.sin(e.angle);
  const D = curWeapon(e) ? WEAPONS[curWeapon(e).id] : WEAPONS.pistol;
  return { x: e.x + fx * (0.3 + D.len) - fy * 0.22, y: e.y + fy * (0.3 + D.len) + fx * 0.22, h: e.jy + 1.25 };
}
// shoot toward a 3D target point (tx, ty, th)
function tryShoot(e, tx, ty, th) {
  const w = curWeapon(e);
  if (!w || e.reloadT > 0 || e.healT > 0 || e.cool > 0) return false;
  if (w.mag <= 0) { startReload(e); return false; }
  const D = WEAPONS[w.id];
  e.cool = D.rate;
  e.sprinting = false;
  w.mag--;
  const m = muzzle(e);
  // if the muzzle is inside a wall, fire from the chest
  if (blocked3(m.x, m.y, m.h)) { m.x = e.x; m.y = e.y; }
  const dx = tx - m.x, dy = ty - m.y, dh = th - m.h;
  const yaw = Math.atan2(dy, dx), horiz = Math.hypot(dx, dy), pit = Math.atan2(dh, horiz);
  const acc = (e.ads ? 0.35 : 1) * (e.moving ? 1.6 : 1) * (e.jy > 0.05 ? 2.5 : 1);
  const rangeMul = e.ads ? 1 + (e.scope - 1) * 0.06 : 1;
  for (let i = 0; i < D.pellets; i++) {
    const a = yaw + (Math.random() + Math.random() - 1) * D.spread * acc;
    const p = pit + (Math.random() + Math.random() - 1) * D.spread * acc;
    const sp = D.speed * rand(0.95, 1.05);
    bullets.push({ x: m.x, y: m.y, h: m.h, vx: Math.cos(a) * Math.cos(p) * sp, vy: Math.sin(a) * Math.cos(p) * sp, vh: Math.sin(p) * sp,
      dmg: D.dmg, owner: e, life: (D.range * rangeMul) / D.speed, sx: m.x, sy: m.y, sh: m.h });
  }
  addSpark(m.x, m.y, m.h, 1, 0.9, 0.5, 2, 0.08);
  sfx('shot', e.x, e.y, w.id);
  if (e.isPlayer) camShake = Math.min(0.06, camShake + (w.id === 'sniper' || w.id === 'shotgun' ? 0.05 : 0.015));
  if (w.mag <= 0 && e.ammo > 0) startReload(e);
  return true;
}
function startReload(e) {
  const w = curWeapon(e);
  if (!w || e.reloadT > 0 || e.healT > 0 || w.mag >= WEAPONS[w.id].mag || e.ammo <= 0) return;
  e.reloadT = WEAPONS[w.id].reload;
  if (e.isPlayer) sfx('reload', e.x, e.y);
}
function startHeal(e) {
  if (e.meds <= 0 || e.hp >= 100 || e.healT > 0) return;
  e.reloadT = 0; e.healT = 2.5;
}
function switchSlot(e, s) {
  if (s === e.slot || !e.weapons[s]) return;
  e.slot = s; e.reloadT = 0; e.cool = Math.max(e.cool, 0.25);
}
function damage(t, amount, src, head) {
  if (!t.alive) return;
  if (head) amount *= 1.8;
  if (t.armor > 0) { const ab = Math.min(t.armor, amount * 0.55); t.armor -= ab; amount -= ab; }
  t.hp -= amount;
  t.hitT = 0.12;
  if (src && src !== t) { t.alert = src; t.alertT = 4; }
  if (t.isPlayer && src) camShake = Math.min(0.08, camShake + 0.03);
  if (t.hp <= 0) kill(t, src, head);
}
function kill(t, src, head) {
  t.alive = false; t.hp = 0; t.deadT = 0;
  const aliveNow = entities.filter((e) => e.alive).length;
  if (t.isPlayer) playerRank = aliveNow + 1;
  const drop = (o) => addLoot(Object.assign({ x: t.x + rand(-1.2, 1.2), y: t.y + rand(-1.2, 1.2) }, o));
  for (const w of t.weapons) if (w) drop({ type: 'weapon', id: w.id, mag: w.mag });
  if (t.ammo > 0) drop({ type: 'ammo', amount: t.ammo });
  for (let i = 0; i < t.meds; i++) drop({ type: 'med', amount: 1 });
  if (t.armor > 10) drop({ type: 'armor', amount: Math.round(t.armor) });
  if (t.scope > 1) drop({ type: 'scope', amount: t.scope });
  t.weapons = [null, null]; t.ammo = 0; t.meds = 0; t.armor = 0; t.scope = 1;
  let msg;
  if (src && src !== t) { src.kills++; msg = `${src.name} ⟶ ${t.name}${head ? ' (headshot)' : ''}`; }
  else msg = `${t.name} tumbang di luar zona`;
  feed.unshift({ text: msg, t: 5, mine: (src && src.isPlayer) || t.isPlayer });
  if (feed.length > 6) feed.pop();
  sfx('death', t.x, t.y);
  if (src && src.isPlayer) announce(head ? `Headshot! Eliminasi ${src.kills}` : `Eliminasi! (${src.kills})`);
  if (t.isPlayer) {
    spectate = src && src !== t && src.alive ? src : null;
    setTimeout(() => showEnd(false), 1600);
  } else if (aliveNow === 1 && player.alive) setTimeout(() => showEnd(true), 1200);
}

// ---------- loot pickup ----------
function pickupAuto(e) {
  for (let i = loot.length - 1; i >= 0; i--) {
    const l = loot[i];
    if (d2(e.x, e.y, l.x, l.y) > 1.1 * 1.1 || l.cool > 0) continue;
    if (l.type === 'ammo' && e.ammo < 300) { e.ammo = Math.min(300, e.ammo + l.amount); removeLootAt(i); if (e.isPlayer) sfx('pick'); }
    else if (l.type === 'med' && e.meds < 5) { e.meds++; removeLootAt(i); if (e.isPlayer) sfx('pick'); }
    else if (l.type === 'armor' && e.armor < 100) { e.armor = Math.min(100, e.armor + l.amount); removeLootAt(i); if (e.isPlayer) sfx('pick'); }
    else if (l.type === 'scope' && l.amount > e.scope) {
      const old = e.scope;
      e.scope = l.amount; removeLootAt(i);
      if (old > 1) addLoot({ x: l.x + rand(-0.6, 0.6), y: l.y + rand(-0.6, 0.6), type: 'scope', amount: old, cool: 2 });
      if (e.isPlayer) { sfx('pick'); announce(`Scope ${e.scope}x terpasang! ${isTouch ? 'Tekan Scope' : 'Tahan klik kanan'} untuk membidik`); }
    } else if (l.type === 'weapon') {
      const empty = e.weapons.indexOf(null);
      if (empty >= 0) {
        e.weapons[empty] = { id: l.id, mag: l.mag }; removeLootAt(i);
        if (!curWeapon(e)) e.slot = empty;
        if (e.isPlayer) sfx('pick');
      } else if (!e.isPlayer) {
        const worst = WEAPONS[e.weapons[0].id].tier <= WEAPONS[e.weapons[1].id].tier ? 0 : 1;
        if (WEAPONS[l.id].tier > WEAPONS[e.weapons[worst].id].tier) {
          const old = e.weapons[worst];
          e.weapons[worst] = { id: l.id, mag: l.mag };
          removeLootAt(i);
          addLoot({ x: l.x, y: l.y, type: 'weapon', id: old.id, mag: old.mag, cool: 3 });
          e.reloadT = 0;
        }
      }
    }
  }
}
function nearestWeaponLoot(e) {
  let best = null, bd = 2 * 2;
  for (const l of loot) {
    if (l.type !== 'weapon') continue;
    const d = d2(e.x, e.y, l.x, l.y);
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}
function playerSwapWeapon() {
  const l = nearestWeaponLoot(player);
  if (!l) return;
  const empty = player.weapons.indexOf(null);
  const slot = empty >= 0 ? empty : player.slot;
  const old = player.weapons[slot];
  player.weapons[slot] = { id: l.id, mag: l.mag };
  player.slot = slot; player.reloadT = 0;
  removeLootAt(loot.indexOf(l));
  if (old) addLoot({ x: player.x + rand(-0.4, 0.4), y: player.y + rand(-0.4, 0.4), type: 'weapon', id: old.id, mag: old.mag });
  sfx('pick');
}

// ---------- movement ----------
function collide(e) {
  e.x = clamp(e.x, e.r, WORLD - e.r);
  e.y = clamp(e.y, e.r, WORLD - e.r);
  for (const o of cellAt(e.x, e.y)) {
    if (o.kind === 'circle') {
      const dx = e.x - o.x, dy = e.y - o.y, m = e.r + o.r, dd = dx * dx + dy * dy;
      if (dd < m * m && dd > 1e-6) { const d = Math.sqrt(dd); e.x = o.x + (dx / d) * m; e.y = o.y + (dy / d) * m; }
    } else {
      const cx = clamp(e.x, o.x, o.x + o.w), cy = clamp(e.y, o.y, o.y + o.h);
      const dx = e.x - cx, dy = e.y - cy, dd = dx * dx + dy * dy;
      if (dd < e.r * e.r) {
        if (dd > 1e-6) { const d = Math.sqrt(dd); e.x = cx + (dx / d) * e.r; e.y = cy + (dy / d) * e.r; }
        else {
          const l = e.x - o.x, r = o.x + o.w - e.x, t = e.y - o.y, b = o.y + o.h - e.y, m = Math.min(l, r, t, b);
          if (m === l) e.x = o.x - e.r; else if (m === r) e.x = o.x + o.w + e.r; else if (m === t) e.y = o.y - e.r; else e.y = o.y + o.h + e.r;
        }
      }
    }
  }
}
function move(e, mx, my, dt) {
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  e.moving = len > 0.1;
  e.sprinting = e.wantSprint && e.moving && !e.ads && e.healT <= 0 && e.stamina > 0 && !(!e.sprinting && e.stamina < 15);
  if (e.sprinting) e.stamina = Math.max(0, e.stamina - 20 * dt);
  else e.stamina = Math.min(100, e.stamina + (e.moving ? 9 : 16) * dt);
  const speed = 4.8 * (e.healT > 0 ? 0.45 : 1) * (e.reloadT > 0 ? 0.85 : 1) * (e.sprinting ? 1.55 : 1) * (e.ads ? 0.55 : 1);
  const ox = e.x, oy = e.y;
  e.x += mx * speed * dt;
  e.y += my * speed * dt;
  collide(e);
  e.vx = (e.x - ox) / dt; e.vy = (e.y - oy) / dt;
  // jump physics
  if (e.jy > 0 || e.jv > 0) {
    e.jv -= 20 * dt; e.jy += e.jv * dt;
    if (e.jy <= 0) { e.jy = 0; e.jv = 0; }
  }
}
function jump(e) { if (e.jy <= 0 && e.healT <= 0) { e.jv = 6.2; e.jy = 0.001; } }

function updateEntity(e, dt) {
  e.cool -= dt;
  e.hitT -= dt;
  if (e.reloadT > 0) {
    e.reloadT -= dt;
    if (e.reloadT <= 0) {
      const w = curWeapon(e);
      if (w) { const take = Math.min(WEAPONS[w.id].mag - w.mag, e.ammo); w.mag += take; e.ammo -= take; }
      e.reloadT = 0;
    }
  }
  if (e.healT > 0) {
    e.healT -= dt;
    if (e.healT <= 0) { e.healT = 0; e.meds--; e.hp = Math.min(100, e.hp + 50); if (e.isPlayer) sfx('pick'); }
  }
  if (outsideZone(e)) damage(e, zone.dmg * dt, null);
  e.inBush = false;
  for (const b of bushes) if (d2(e.x, e.y, b.x, b.y) < b.r * b.r) { e.inBush = true; break; }
  if (e.alive) pickupAuto(e);
}

// ---------- player ----------
const keys = {};
const mouse = { down: false, right: false };
let isTouch = false, pointerLocked = false, lockFailed = false;
const touch = { move: null, look: null, fire: false, sprint: false, ads: false };
let fpMode = false;
const camDir = new T.Vector3();

function camForward() {
  return { x: Math.cos(pitch) * Math.cos(player.angle), y: Math.cos(pitch) * Math.sin(player.angle), h: Math.sin(pitch) };
}
// march from the camera along the view ray to find what the crosshair points at
function aimPoint() {
  const f = camForward();
  const cx = camera.position.x, cy = camera.position.z, ch = camera.position.y;
  const startD = fpMode ? 0.5 : camera.position.distanceTo(new T.Vector3(player.x, player.jy + EYE, player.y)) + 0.6;
  const maxD = 420;
  for (let d = startD; d < maxD; d += 0.4) {
    const x = cx + f.x * d, y = cy + f.y * d, h = ch + f.h * d;
    if (x < 0 || y < 0 || x > WORLD || y > WORLD) return { x, y, h };
    if (blocked3(x, y, h)) return { x, y, h };
    for (const e of entities) {
      if (!e.alive || e === player) continue;
      if (h > e.jy && h < e.jy + 1.85 && d2(x, y, e.x, e.y) < e.r * e.r) return { x, y, h };
    }
  }
  return { x: cx + f.x * maxD, y: cy + f.y * maxD, h: ch + f.h * maxD };
}
function updatePlayer(dt) {
  const p = player;
  let fwd = 0, side = 0;
  if (keys.KeyW || keys.ArrowUp) fwd += 1;
  if (keys.KeyS || keys.ArrowDown) fwd -= 1;
  if (keys.KeyD || keys.ArrowRight) side += 1;
  if (keys.KeyA || keys.ArrowLeft) side -= 1;
  if (touch.move) {
    const dx = touch.move.x - touch.move.ox, dy = touch.move.y - touch.move.oy;
    if (Math.hypot(dx, dy) > 8) { side = clamp(dx / 55, -1, 1); fwd = clamp(-dy / 55, -1, 1); }
  }
  const fx = Math.cos(p.angle), fy = Math.sin(p.angle);
  const mx = fx * fwd - fy * side, my = fy * fwd + fx * side;
  const firing = mouse.down || touch.fire;
  p.ads = (mouse.right || touch.ads) && p.healT <= 0;
  p.wantSprint = (keys.ShiftLeft || keys.ShiftRight || touch.sprint) && !firing && fwd > 0;
  p.pitch = pitch;
  move(p, mx, my, dt);
  if (firing && curWeapon(p) && p.cool <= 0 && p.reloadT <= 0 && p.healT <= 0) {
    const a = aimPoint();
    tryShoot(p, a.x, a.y, a.h);
  }
}

// ---------- bot AI ----------
function botThink(b) {
  let best = null, bd = Infinity;
  for (const e of entities) {
    if (!e.alive || e === b) continue;
    let range = diff.detect * (1 + (b.scope - 1) * 0.12) * (e.inBush ? 0.4 : 1);
    if (gameTime < 20) range = Math.min(range, 14);
    if (e === b.alert && b.alertT > 0) range = Math.max(range, 110);
    const d = d2(b.x, b.y, e.x, e.y);
    if (d < range * range && d < bd && los(b.x, b.y, e.x, e.y, 1.5)) { bd = d; best = e; }
  }
  if (best !== b.target) { b.target = best; b.react = diff.react * rand(0.7, 1.3); }
  b.lootGoal = null;
  if (!b.target) {
    let lbd = 25 * 25;
    for (const l of loot) {
      const d = d2(b.x, b.y, l.x, l.y);
      if (d > lbd || l.cool > 0) continue;
      let want = false;
      if (l.type === 'weapon') want = b.weapons.includes(null) || WEAPONS[l.id].tier > Math.min(WEAPONS[b.weapons[0].id].tier, WEAPONS[b.weapons[1].id].tier);
      else if (l.type === 'ammo') want = b.ammo < 120;
      else if (l.type === 'med') want = b.meds < 3;
      else if (l.type === 'armor') want = b.armor < 70;
      else if (l.type === 'scope') want = l.amount > b.scope;
      if (want && !outsideZoneAt(l.x, l.y, -2)) { lbd = d; b.lootGoal = l; }
    }
  }
}
function safeTarget() {
  if (zone.stage === 'done') return { x: zone.x, y: zone.y, r: Math.max(zone.r, 0.1) };
  return { x: zone.toX, y: zone.toY, r: zone.toR };
}
function updateBot(b, dt) {
  b.thinkT -= dt; b.alertT -= dt; b.strafeT -= dt; b.wanderT -= dt;
  if (b.thinkT <= 0) { b.thinkT = rand(0.15, 0.3); botThink(b); }
  if (b.target && !b.target.alive) b.target = null;
  let mx = 0, my = 0;
  let wantAngle = b.angle, wantPitch = 0;
  b.ads = false; b.wantSprint = false;
  const safe = safeTarget();
  const distSafe = Math.hypot(b.x - safe.x, b.y - safe.y);
  const needZone = outsideZoneAt(b.x, b.y, -3) || (zone.stage === 'shrink' && distSafe > safe.r * 0.85) || (zone.stage === 'wait' && zone.t < 12 && distSafe > safe.r * 0.85);
  let w = curWeapon(b);
  if ((!w || (w.mag <= 0 && b.ammo <= 0)) && b.weapons[1 - b.slot] && b.weapons[1 - b.slot].mag > 0) { switchSlot(b, 1 - b.slot); w = curWeapon(b); }
  let shootAt = null;
  if (b.target) {
    const t = b.target;
    const dx = t.x - b.x, dy = t.y - b.y, dist = Math.hypot(dx, dy);
    const D = w ? WEAPONS[w.id] : null;
    const err = diff.aimErr * (t.moving ? 1.3 : 1) * (t.inBush ? 1.5 : 1);
    b.aimNoiseT -= dt;
    if (b.aimNoiseT <= 0) { b.aimNoise = rand(-err, err); b.aimNoiseP = rand(-err, err) * 0.7; b.aimNoiseT = rand(0.2, 0.5); }
    const lead = D ? dist / D.speed : 0;
    const px = t.x + t.vx * lead * 0.7, py = t.y + t.vy * lead * 0.7;
    wantAngle = Math.atan2(py - b.y, px - b.x);
    if (b.strafeT <= 0) { b.strafe = Math.random() < 0.5 ? -1 : 1; b.strafeT = rand(0.8, 2); if (Math.random() < 0.15) jump(b); }
    const nx = dx / (dist || 1), ny = dy / (dist || 1);
    if (!D || (w.mag <= 0 && b.ammo <= 0)) {
      mx = -nx; my = -ny; wantAngle = Math.atan2(-ny, -nx); b.wantSprint = true;
    } else {
      const pref = D.range * (w.id === 'shotgun' ? 0.35 : w.id === 'sniper' ? 0.35 : 0.45);
      const radial = dist > pref + 3 ? 0.8 : dist < pref - 3 ? -0.7 : 0;
      mx = -ny * b.strafe * 0.8 + nx * radial;
      my = nx * b.strafe * 0.8 + ny * radial;
      if (b.hp < 35 && b.meds > 0 && dist > 25) { mx = -nx; my = -ny; b.wantSprint = true; }
      else if (dist > 30 && b.scope > 1) { b.ads = true; mx *= 0.5; my *= 0.5; }
      b.react -= dt;
      if (b.react <= 0 && dist < D.range * 1.05 && Math.abs(angDiff(b.angle, wantAngle)) < 0.2) {
        const aim = b.angle + b.aimNoise;
        const th = t.jy + 1.15 + b.aimNoiseP * dist;
        shootAt = { x: b.x + Math.cos(aim) * dist, y: b.y + Math.sin(aim) * dist, h: th };
      }
    }
    wantPitch = Math.atan2(t.jy + 1.2 - (b.jy + 1.25), dist);
  } else {
    if (b.hp < 70 && b.meds > 0 && b.healT <= 0 && !needZone) startHeal(b);
    if (w && w.mag < WEAPONS[w.id].mag * 0.5) startReload(b);
    let gx, gy;
    if (needZone) { gx = safe.x; gy = safe.y; b.wantSprint = outsideZone(b) || zone.stage === 'shrink'; }
    else if (b.lootGoal && loot.includes(b.lootGoal)) { gx = b.lootGoal.x; gy = b.lootGoal.y; }
    else {
      if (!b.wander || b.wanderT <= 0 || d2(b.x, b.y, b.wander.x, b.wander.y) < 9) {
        const zr = zone.stage === 'done' ? zone.r : Math.min(zone.r, safe.r + 10);
        const cx = zone.stage === 'done' ? zone.x : safe.x, cy = zone.stage === 'done' ? zone.y : safe.y;
        const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * zr * 0.8;
        b.wander = { x: clamp(cx + Math.cos(a) * r, 4, WORLD - 4), y: clamp(cy + Math.sin(a) * r, 4, WORLD - 4) };
        b.wanderT = rand(6, 12);
      }
      gx = b.wander.x; gy = b.wander.y;
    }
    const dx = gx - b.x, dy = gy - b.y, l = Math.hypot(dx, dy);
    if (l > 0.5) { mx = dx / l; my = dy / l; }
    if (b.healT > 0) { mx *= 0.3; my *= 0.3; }
    if (mx || my) wantAngle = Math.atan2(my, mx);
    if (b.alert && b.alertT > 0 && b.alert.alive) wantAngle = Math.atan2(b.alert.y - b.y, b.alert.x - b.x);
  }
  b.stuckT += dt;
  if (b.stuckT > 0.5) {
    const moved = Math.hypot(b.x - b.lastX, b.y - b.lastY);
    if ((mx || my) && moved < 0.5 && b.unstickT <= 0) {
      b.unstickT = rand(0.4, 0.9);
      b.unstickAng = Math.atan2(my, mx) + (Math.random() < 0.5 ? 1 : -1) * rand(Math.PI / 2, Math.PI * 0.9);
    }
    b.lastX = b.x; b.lastY = b.y; b.stuckT = 0;
  }
  if (b.unstickT > 0) { b.unstickT -= dt; mx = Math.cos(b.unstickAng); my = Math.sin(b.unstickAng); }
  const da = angDiff(b.angle, wantAngle);
  b.angle += clamp(da, -diff.turn * dt, diff.turn * dt);
  b.pitch += (wantPitch - b.pitch) * Math.min(1, dt * 6);
  move(b, mx, my, dt);
  if (shootAt) tryShoot(b, shootAt.x, shootAt.y, shootAt.h);
}

// ---------- bullets & sparks ----------
function addSpark(x, y, h, r, g, bl, n, life) {
  for (let i = 0; i < n; i++) particles.push({ x, y, h, vx: rand(-3, 3), vy: rand(-3, 3), vh: rand(0, 4), life: life || rand(0.15, 0.35), r, g, b: bl });
  if (particles.length > MAX_SP) particles.splice(0, particles.length - MAX_SP);
}
function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bl = bullets[i];
    const stepLen = Math.hypot(bl.vx, bl.vy, bl.vh) * dt;
    const steps = Math.max(1, Math.ceil(stepLen / 0.4));
    let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      bl.x += (bl.vx * dt) / steps; bl.y += (bl.vy * dt) / steps; bl.h += (bl.vh * dt) / steps;
      if (bl.x < 0 || bl.y < 0 || bl.x > WORLD || bl.y > WORLD || bl.h > 60) { dead = true; break; }
      if (blocked3(bl.x, bl.y, bl.h)) {
        dead = true;
        addSpark(bl.x, bl.y, Math.max(0.05, bl.h), 1, 0.85, 0.5, 3);
        break;
      }
      for (const e of entities) {
        if (!e.alive || e === bl.owner) continue;
        if (bl.h > e.jy && bl.h < e.jy + 1.85 && d2(bl.x, bl.y, e.x, e.y) < (e.r + 0.05) ** 2) {
          const head = bl.h > e.jy + 1.42;
          damage(e, bl.dmg, bl.owner, head);
          if (bl.owner && bl.owner.isPlayer) { hitMarker = head ? 0.3 : 0.15; sfx('hit'); }
          addSpark(bl.x, bl.y, bl.h, 0.8, 0.1, 0.1, 5);
          dead = true;
          break;
        }
      }
    }
    bl.life -= dt;
    if (dead || bl.life <= 0) bullets.splice(i, 1);
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; p.vh -= 12 * dt;
    p.life -= dt;
    if (p.life <= 0 || p.h < 0) particles.splice(i, 1);
  }
}
function syncFx() {
  let n = 0;
  for (const b of bullets) {
    if (n >= MAX_TR) break;
    const tl = 0.035;
    let tx = b.x - b.vx * tl, ty = b.y - b.vy * tl, th = b.h - b.vh * tl;
    // don't draw the tail behind the muzzle
    if (d2(tx, ty, b.sx, b.sy) > d2(b.x, b.y, b.sx, b.sy)) { tx = b.sx; ty = b.sy; th = b.sh; }
    const k = n * 6;
    trPos[k] = tx; trPos[k + 1] = th; trPos[k + 2] = ty;
    trPos[k + 3] = b.x; trPos[k + 4] = b.h; trPos[k + 5] = b.y;
    n++;
  }
  trGeo.setDrawRange(0, n * 2);
  trGeo.attributes.position.needsUpdate = true;
  let m = 0;
  for (const p of particles) {
    if (m >= MAX_SP) break;
    spPos[m * 3] = p.x; spPos[m * 3 + 1] = p.h; spPos[m * 3 + 2] = p.y;
    spCol[m * 3] = p.r; spCol[m * 3 + 1] = p.g; spCol[m * 3 + 2] = p.b;
    m++;
  }
  spGeo.setDrawRange(0, m);
  spGeo.attributes.position.needsUpdate = true;
  spGeo.attributes.color.needsUpdate = true;
}

function announce(text) { announces.push({ text, t: 2.5 }); if (announces.length > 3) announces.shift(); }

// ---------- audio ----------
let actx = null, noiseBuf = null, muted = false, sndBudget = 0;
function initAudio() {
  if (actx) return;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.5, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { actx = null; }
}
function sfx(type, x, y, wid) {
  if (!actx || muted || !player) return;
  if (sndBudget > 25) return;
  sndBudget++;
  const listener = player.alive ? player : (spectate && spectate.alive ? spectate : player);
  let vol = 1;
  if (x !== undefined) {
    const d = Math.hypot(x - listener.x, y - listener.y);
    vol = clamp(1 - d / (wid === 'sniper' ? 250 : 130), 0, 1);
    if (vol < 0.03) return;
  }
  const t = actx.currentTime;
  const g = actx.createGain();
  g.connect(actx.destination);
  if (type === 'shot' || type === 'death') {
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const f = actx.createBiquadFilter(); f.type = 'lowpass';
    const big = wid === 'sniper' || wid === 'shotgun';
    f.frequency.value = type === 'death' ? 500 : big ? 1400 : wid === 'smg' ? 3200 : 2400;
    src.connect(f); f.connect(g);
    const dur = type === 'death' ? 0.35 : big ? 0.3 : 0.1;
    g.gain.setValueAtTime(0.35 * vol * (big ? 1.3 : 1), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.start(t); src.stop(t + dur);
  } else {
    const o = actx.createOscillator();
    o.type = type === 'hit' ? 'square' : 'triangle';
    o.frequency.setValueAtTime(type === 'hit' ? 900 : type === 'pick' ? 660 : 300, t);
    if (type === 'pick') o.frequency.linearRampToValueAtTime(990, t + 0.08);
    o.connect(g);
    g.gain.setValueAtTime(type === 'hit' ? 0.05 : 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.start(t); o.stop(t + 0.1);
  }
}

// ---------- game flow ----------
function newWorld() {
  clearLoot();
  bullets = []; particles = []; feed = []; announces = [];
  generateMap();
  buildWorldMeshes();
}
function startGame() {
  initAudio();
  if (actx && actx.state === 'suspended') actx.resume();
  diff = DIFFS[selectedDiff];
  const name = ($('#nameInput').value || 'Pemain').trim().slice(0, 14) || 'Pemain';
  try { localStorage.setItem('zt_name', name); } catch (e) {}
  newWorld();
  spawnAll(name);
  initZone();
  gameTime = 0; spectate = null; hitMarker = 0; playerRank = 0; pitch = -0.08;
  touch.fire = touch.sprint = touch.ads = false; touch.move = touch.look = null;
  document.querySelectorAll('#touchButtons button').forEach((x) => x.classList.remove('on'));
  state = 'play';
  $('#menu').classList.add('hidden');
  $('#end').classList.add('hidden');
  $('#touchButtons').classList.toggle('hidden', !isTouch);
  announce(`${entities.length} pemain diterjunkan. Cari senjata!`);
  requestLock();
}
function showEnd(win) {
  if (state !== 'play') return;
  state = win ? 'won' : 'lost';
  const mins = Math.floor(gameTime / 60), secs = Math.floor(gameTime % 60).toString().padStart(2, '0');
  $('#endTitle').textContent = win ? 'JUARA #1!' : `PERINGKAT #${playerRank}`;
  $('#endTitle').style.color = win ? '#ffcc33' : '#ff7a6b';
  $('#endStats').innerHTML = (win ? 'Kamu yang terakhir bertahan. Mantap!' : 'Kamu tersingkir. Coba lagi!') +
    `<br>Eliminasi: <b>${player.kills}</b> · Waktu bertahan: <b>${mins}:${secs}</b> · Kesulitan: ${diff.name}`;
  $('#end').classList.remove('hidden');
  $('#touchButtons').classList.add('hidden');
  touch.move = touch.look = null; touch.fire = false;
  mouse.down = mouse.right = false;
  if (document.exitPointerLock && pointerLocked) document.exitPointerLock();
}
function update(dt) {
  gameTime += dt;
  sndBudget = Math.max(0, sndBudget - dt * 40);
  updateZone(dt);
  for (const l of loot) if (l.cool > 0) l.cool -= dt;
  if (player.alive && state === 'play') updatePlayer(dt);
  for (const e of entities) {
    if (!e.alive) continue;
    if (!e.isPlayer) updateBot(e, dt);
    updateEntity(e, dt);
  }
  updateBullets(dt);
  updateParticles(dt);
  for (const f of feed) f.t -= dt;
  for (const a of announces) a.t -= dt;
  announces = announces.filter((a) => a.t > 0);
  hitMarker -= dt;
  camShake *= 0.85;
}

// ---------- camera & render ----------
function focusEntity() {
  if (player.alive) return player;
  if (spectate && spectate.alive) return spectate;
  const alive = entities.filter((e) => e.alive);
  spectate = alive.length ? alive[0] : null;
  return spectate || player;
}
const tmpV = new T.Vector3();
function updateCamera(dt) {
  const f = focusEntity();
  const isMe = f === player;
  const yaw = f.angle;
  const pit = isMe ? pitch : -0.12;
  const ads = isMe && player.alive && player.ads;
  fpMode = ads && player.scope > 1;
  const targetFov = ads ? (player.scope > 1 ? SCOPE_FOV[player.scope] : 52) : 70;
  curFov += (targetFov - curFov) * Math.min(1, dt * 14);
  if (Math.abs(camera.fov - curFov) > 0.01) { camera.fov = curFov; camera.updateProjectionMatrix(); }
  const fx = Math.cos(pit) * Math.cos(yaw), fy = Math.cos(pit) * Math.sin(yaw), fh = Math.sin(pit);
  const rx = -Math.sin(yaw), ry = Math.cos(yaw);
  const headX = f.x, headY = f.y, headH = f.jy + EYE + 0.05;
  let px, py, ph;
  if (fpMode) { px = headX + fx * 0.3; py = headY + fy * 0.3; ph = headH; }
  else {
    const dist = ads ? 1.9 : 3.8, sideOff = ads ? 0.55 : 0.75, up = ads ? 0.25 : 0.45;
    // pull the camera in when a wall is behind the player
    let t = 1;
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const x = headX + (-fx * dist + rx * sideOff) * k, y = headY + (-fy * dist + ry * sideOff) * k, h = headH + (-fh * dist + up) * k;
      if (blocked3(x, y, h) || h < 0.2) { t = Math.max(0.15, (i - 1.5) / steps); break; }
    }
    px = headX + (-fx * dist + rx * sideOff) * t;
    py = headY + (-fy * dist + ry * sideOff) * t;
    ph = Math.max(0.3, headH + (-fh * dist + up) * t);
  }
  const sh = camShake;
  camera.position.set(px + rand(-sh, sh), ph + rand(-sh, sh), py + rand(-sh, sh));
  tmpV.set(camera.position.x + fx * 10, camera.position.y + fh * 10, camera.position.z + fy * 10);
  camera.lookAt(tmpV);
  // keep the shadow box around the focus
  sun.position.set(f.x + 30, 60, f.y + 20);
  sun.target.position.set(f.x, 0, f.y);
}
function syncScene(dt) {
  if (entities) for (const e of entities) syncCharacter(e, dt);
  const t = performance.now() / 1000;
  for (const l of loot) {
    l.mesh.rotation.y = t * 1.4 + l.ph;
    l.mesh.position.y = 0.35 + Math.sin(t * 2.5 + l.ph) * 0.08;
  }
  zoneWall.scale.set(Math.max(zone.r, 0.01), 1, Math.max(zone.r, 0.01));
  zoneWall.position.x = zone.x; zoneWall.position.z = zone.y;
  nextRing.visible = zone.stage !== 'done';
  nextRing.scale.set(Math.max(zone.toR, 0.01), 1, Math.max(zone.toR, 0.01));
  nextRing.position.x = zone.toX; nextRing.position.z = zone.toY;
  syncFx();
}

// ---------- HUD ----------
const projV = new T.Vector3();
function toScreen(x, h, y) {
  projV.set(x, h, y).project(camera);
  if (projV.z > 1) return null;
  return { x: (projV.x * 0.5 + 0.5) * W, y: (-projV.y * 0.5 + 0.5) * H };
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function drawHUD() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (state === 'menu' || !entities) return;
  const f = focusEntity();
  const small = Math.min(W, H) < 600;
  ctx.textBaseline = 'middle';

  // scope overlay
  if (fpMode) {
    const R = Math.min(W, H) * 0.44;
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(W / 2, H / 2, R, 0, Math.PI * 2, true); ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(W / 2 - R, H / 2); ctx.lineTo(W / 2 + R, H / 2); ctx.moveTo(W / 2, H / 2 - R); ctx.lineTo(W / 2, H / 2 + R); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(W / 2 - R, H / 2); ctx.lineTo(W / 2 - R * 0.25, H / 2); ctx.moveTo(W / 2 + R * 0.25, H / 2); ctx.lineTo(W / 2 + R, H / 2); ctx.moveTo(W / 2, H / 2 + R * 0.25); ctx.lineTo(W / 2, H / 2 + R); ctx.stroke();
    ctx.fillStyle = '#e33'; circle(W / 2, H / 2, 2); ctx.fill();
    ctx.fillStyle = '#ddd'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${player.scope}x`, W / 2 + R * 0.7, H / 2 + R * 0.7);
  }
  // out-of-zone tint
  if (f.alive && outsideZone(f)) { ctx.fillStyle = 'rgba(90,50,220,0.18)'; ctx.fillRect(0, 0, W, H); }

  // name tags
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px system-ui, sans-serif';
  const maxTag = fpMode ? 400 : player.ads ? 120 : 70;
  for (const e of entities) {
    if (!e.alive || e === f) continue;
    const dd = Math.hypot(e.x - f.x, e.y - f.y);
    if (dd > maxTag) continue;
    if (e.inBush && dd > 6) continue;
    if (!los(f.x, f.y, e.x, e.y, 1.7)) continue;
    const s = toScreen(e.x, e.jy + 2.15, e.y);
    if (!s || s.x < -50 || s.x > W + 50 || s.y < -20 || s.y > H + 20) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(e.name, s.x, s.y - 9);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(s.x - 20, s.y - 2, 40, 5);
    ctx.fillStyle = e.hp > 50 ? '#5fd35f' : e.hp > 25 ? '#e6c23a' : '#e64a3a';
    ctx.fillRect(s.x - 20, s.y - 2, 40 * (e.hp / 100), 5);
  }
  // loot labels nearby
  if (player.alive) {
    ctx.font = '11px system-ui, sans-serif';
    for (const l of loot) {
      if (d2(player.x, player.y, l.x, l.y) > 7 * 7) continue;
      const s = toScreen(l.x, 0.9, l.y);
      if (!s) continue;
      let label;
      if (l.type === 'weapon') label = WEAPONS[l.id].name;
      else if (l.type === 'ammo') label = `Peluru ${l.amount}`;
      else if (l.type === 'med') label = 'Medkit';
      else if (l.type === 'scope') label = `Scope ${l.amount}x`;
      else label = `Rompi +${l.amount}`;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillRect(s.x - tw / 2, s.y - 8, tw, 16);
      ctx.fillStyle = l.type === 'weapon' ? WEAPONS[l.id].color : LOOT_COLORS[l.type];
      ctx.fillText(label, s.x, s.y);
    }
  }

  // top-left info
  const alive = entities.filter((e) => e.alive).length;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(10, 10, 220, 74, 8); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(`Tersisa: ${alive}`, 22, 30);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`Eliminasi: ${player.kills}`, 22, 52);
  let zt;
  if (zone.stage === 'wait') zt = `Zona menyusut dalam ${Math.ceil(zone.t)} d`;
  else if (zone.stage === 'shrink') zt = `Zona menyusut... ${Math.ceil(zone.t)} d`;
  else zt = 'Zona terakhir!';
  ctx.fillStyle = zone.stage === 'shrink' ? '#c9b8ff' : '#ddd';
  ctx.fillText(zt, 22, 72);
  if (player.alive && outsideZone(player)) {
    ctx.textAlign = 'center'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillStyle = '#ff6b6b';
    ctx.fillText('Kamu di luar zona! Ikuti lingkaran putih di peta', W / 2, 110);
  }

  // compass
  if (player.alive) {
    const deg = ((player.angle * 180) / Math.PI + 90 + 360) % 360;
    ctx.textAlign = 'center'; ctx.font = 'bold 13px system-ui, sans-serif';
    const dirs = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'];
    const label = dirs[Math.round(deg / 45) % 8];
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; roundRect(W / 2 - 40, 8, 80, 24, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(`${label} ${Math.round(deg)}°`, W / 2, 20);
  }

  // minimap
  const m = small ? 120 : 180;
  const mx = W - m - 12, my = 12, s = m / WORLD;
  ctx.fillStyle = 'rgba(60,90,45,0.9)'; ctx.fillRect(mx, my, m, m);
  ctx.fillStyle = 'rgba(190,170,140,0.9)';
  for (const b of buildings) ctx.fillRect(mx + b.x * s, my + b.y * s, Math.max(2, b.w * s), Math.max(2, b.h * s));
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, m, m); ctx.clip();
  ctx.beginPath(); ctx.rect(mx, my, m, m); ctx.arc(mx + zone.x * s, my + zone.y * s, Math.max(zone.r * s, 0.1), 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(70,40,200,0.45)'; ctx.fill('evenodd');
  ctx.strokeStyle = '#9d8fff'; ctx.lineWidth = 1.5; circle(mx + zone.x * s, my + zone.y * s, Math.max(zone.r * s, 0.1)); ctx.stroke();
  if (zone.stage !== 'done') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; circle(mx + zone.toX * s, my + zone.toY * s, Math.max(zone.toR * s, 0.1)); ctx.stroke(); }
  ctx.restore();
  if (f) {
    const ax = mx + f.x * s, ay = my + f.y * s;
    ctx.fillStyle = f.isPlayer ? '#ffd23f' : '#fff';
    ctx.beginPath();
    ctx.moveTo(ax + Math.cos(f.angle) * 7, ay + Math.sin(f.angle) * 7);
    ctx.lineTo(ax + Math.cos(f.angle + 2.5) * 5, ay + Math.sin(f.angle + 2.5) * 5);
    ctx.lineTo(ax + Math.cos(f.angle - 2.5) * 5, ay + Math.sin(f.angle - 2.5) * 5);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(mx, my, m, m);

  // kill feed
  ctx.textAlign = 'right'; ctx.font = '13px system-ui, sans-serif';
  let fy = my + m + 18;
  for (const k of feed) {
    if (k.t <= 0) continue;
    ctx.globalAlpha = clamp(k.t, 0, 1);
    ctx.fillStyle = k.mine ? '#ffd23f' : '#fff';
    ctx.fillText(k.text, W - 14, fy);
    fy += 18;
  }
  ctx.globalAlpha = 1;

  // announcements
  ctx.textAlign = 'center';
  announces.forEach((a, i) => {
    ctx.globalAlpha = clamp(a.t, 0, 1);
    ctx.font = `bold ${small ? 18 : 26}px system-ui, sans-serif`;
    ctx.fillStyle = '#000'; ctx.fillText(a.text, W / 2 + 2, H * 0.28 + i * 34 + 2);
    ctx.fillStyle = '#ffd23f'; ctx.fillText(a.text, W / 2, H * 0.28 + i * 34);
  });
  ctx.globalAlpha = 1;

  if (!player.alive) {
    if (f && f !== player) { ctx.font = '16px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(`Menonton: ${f.name}`, W / 2, H - 40); }
    return;
  }

  // crosshair
  if (!fpMode) {
    const w = curWeapon(player);
    const D = w ? WEAPONS[w.id] : WEAPONS.pistol;
    const gap = 4 + D.spread * (player.ads ? 0.35 : 1) * (player.moving ? 1.6 : 1) * 260;
    ctx.strokeStyle = player.ads ? '#ff5050' : '#fff'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - gap - 7, H / 2); ctx.lineTo(W / 2 - gap, H / 2);
    ctx.moveTo(W / 2 + gap, H / 2); ctx.lineTo(W / 2 + gap + 7, H / 2);
    ctx.moveTo(W / 2, H / 2 - gap - 7); ctx.lineTo(W / 2, H / 2 - gap);
    ctx.moveTo(W / 2, H / 2 + gap); ctx.lineTo(W / 2, H / 2 + gap + 7);
    ctx.stroke();
    ctx.fillStyle = '#fff'; circle(W / 2, H / 2, 1.5); ctx.fill();
  }
  if (hitMarker > 0) {
    const hx = W / 2, hy = H / 2;
    ctx.strokeStyle = hitMarker > 0.16 ? '#ffd23f' : '#ff4040'; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(hx - 14, hy - 14); ctx.lineTo(hx - 7, hy - 7); ctx.moveTo(hx + 14, hy - 14); ctx.lineTo(hx + 7, hy - 7);
    ctx.moveTo(hx - 14, hy + 14); ctx.lineTo(hx - 7, hy + 7); ctx.moveTo(hx + 14, hy + 14); ctx.lineTo(hx + 7, hy + 7);
    ctx.stroke();
  }

  // bottom HUD
  const bw = Math.min(320, W - 40);
  const bx = isTouch ? 16 : W / 2 - bw / 2;
  const by = isTouch ? H - 175 : H - 70;
  if (isTouch) {
    // compact bars above the move stick
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(bx - 6, by - 44, Math.min(bw, 240) + 12, 70, 8); ctx.fill();
  } else { ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(bx - 8, by - 44, bw + 16, 70, 8); ctx.fill(); }
  const bww = isTouch ? Math.min(bw, 240) : bw;
  ctx.fillStyle = '#332'; ctx.fillRect(bx, by - 36, bww, 5);
  ctx.fillStyle = player.sprinting ? '#ffe066' : '#bfa64a'; ctx.fillRect(bx, by - 36, bww * (player.stamina / 100), 5);
  ctx.fillStyle = '#223'; ctx.fillRect(bx, by - 28, bww, 8);
  ctx.fillStyle = '#5db4ff'; ctx.fillRect(bx, by - 28, bww * (player.armor / 100), 8);
  ctx.fillStyle = '#322'; ctx.fillRect(bx, by - 16, bww, 16);
  ctx.fillStyle = player.hp > 50 ? '#5fd35f' : player.hp > 25 ? '#e6c23a' : '#e64a3a';
  ctx.fillRect(bx, by - 16, bww * (player.hp / 100), 16);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${Math.ceil(player.hp)} HP`, bx + bww / 2, by - 8);
  ctx.font = '13px system-ui, sans-serif';
  for (let i = 0; i < 2; i++) {
    const w = player.weapons[i];
    const sx = bx + i * (bww / 2), sw = bww / 2 - 4;
    ctx.fillStyle = i === player.slot ? 'rgba(255,210,63,0.25)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(sx, by + 4, sw, 18);
    ctx.fillStyle = i === player.slot ? '#ffd23f' : '#bbb';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${w ? WEAPONS[w.id].name : '—'}`, sx + 4, by + 13);
    if (w) { ctx.textAlign = 'right'; ctx.fillText(`${w.mag}`, sx + sw - 4, by + 13); }
  }
  ctx.textAlign = 'left';
  const ix = isTouch ? bx : bx + bww + 16, iy = isTouch ? by - 98 : by;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  if (isTouch) { roundRect(ix - 6, iy - 38, 150, 56, 6); ctx.fill(); }
  ctx.fillStyle = '#d48bff'; ctx.fillText(`Scope: ${player.scope > 1 ? player.scope + 'x' : '—'}`, ix, iy - 30);
  ctx.fillStyle = '#e6c23a'; ctx.fillText(`Peluru: ${player.ammo}`, ix, iy - 12);
  ctx.fillStyle = '#ff7a7a'; ctx.fillText(`Medkit: ${player.meds}${isTouch ? '' : '  [Q]'}`, ix, iy + 6);

  const near = nearestWeaponLoot(player);
  ctx.textAlign = 'center'; ctx.font = 'bold 15px system-ui, sans-serif';
  if (near) {
    ctx.fillStyle = '#fff';
    const verb = player.weapons.includes(null) ? 'Ambil' : 'Tukar dengan';
    ctx.fillText(`${isTouch ? '' : '[E] '}${verb} ${WEAPONS[near.id].name}`, W / 2, H / 2 + 70);
  }
  if (player.reloadT > 0 || player.healT > 0) {
    const total = player.healT > 0 ? 2.5 : WEAPONS[curWeapon(player).id].reload;
    const left = player.healT > 0 ? player.healT : player.reloadT;
    ctx.strokeStyle = player.healT > 0 ? '#6fe36f' : '#fff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - left / total)); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(player.healT > 0 ? 'Mengobati...' : 'Mengisi peluru...', W / 2, H / 2 + 44);
  }
  const cw = curWeapon(player);
  if (cw && cw.mag === 0 && player.ammo === 0 && player.reloadT <= 0) {
    ctx.fillStyle = '#ff9b6b'; ctx.fillText('Peluru habis! Cari kotak peluru', W / 2, H / 2 + 92);
  }

  // touch stick
  if (isTouch && touch.move) {
    const st = touch.move;
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; circle(st.ox, st.oy, 55); ctx.fill();
    const dx = st.x - st.ox, dy = st.y - st.oy, l = Math.hypot(dx, dy), c = Math.min(l, 55) / (l || 1);
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; circle(st.ox + dx * c, st.oy + dy * c, 24); ctx.fill();
  }
}

// ---------- main loop ----------
let last = performance.now();
let menuT = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state !== 'menu' && entities) {
    update(dt);
    updateCamera(dt);
    syncScene(dt);
  } else {
    // slow fly-over behind the menu
    menuT += dt * 0.05;
    camera.fov = 60; camera.updateProjectionMatrix();
    camera.position.set(WORLD / 2 + Math.cos(menuT) * 150, 70, WORLD / 2 + Math.sin(menuT) * 150);
    camera.lookAt(WORLD / 2, 0, WORLD / 2);
    sun.position.set(WORLD / 2 + 30, 80, WORLD / 2 + 20); sun.target.position.set(WORLD / 2, 0, WORLD / 2);
    if (zone) syncScene(dt);
  }
  renderer.render(scene, camera);
  drawHUD();
  $('#lockHint').classList.toggle('hidden', !(state === 'play' && !isTouch && !pointerLocked && !lockFailed && player && player.alive));
  requestAnimationFrame(loop);
}

// ---------- input ----------
function requestLock() {
  if (isTouch || lockFailed) return;
  try {
    const r = glCanvas.requestPointerLock && glCanvas.requestPointerLock();
    if (r && r.catch) r.catch(() => { lockFailed = true; });
  } catch (e) { lockFailed = true; }
  // some embedded frames ignore the request silently: fall back to plain mouse movement
  setTimeout(() => { if (!pointerLocked) lockFailed = true; }, 900);
}
document.addEventListener('pointerlockchange', () => { pointerLocked = document.pointerLockElement === glCanvas; if (!pointerLocked) { mouse.down = mouse.right = false; } });
document.addEventListener('pointerlockerror', () => { lockFailed = true; });
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (state !== 'play' || !player || !player.alive) return;
  if (e.code === 'KeyR') startReload(player);
  if (e.code === 'KeyE') playerSwapWeapon();
  if (e.code === 'KeyQ') startHeal(player);
  if (e.code === 'Digit1') switchSlot(player, 0);
  if (e.code === 'Digit2') switchSlot(player, 1);
  if (e.code === 'KeyM') muted = !muted;
  if (e.code === 'Space') jump(player);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = mouse.right = false; });
const SENS = 0.0024;
function look(dx, dy, mul) {
  if (state !== 'play' || !player || !player.alive) return;
  const zoomMul = curFov / 70;
  player.angle += dx * SENS * mul * zoomMul;
  pitch = clamp(pitch - dy * SENS * mul * zoomMul, -1.25, 1.0);
}
glCanvas.addEventListener('mousemove', (e) => {
  if (isTouch) return;
  if (pointerLocked || lockFailed) look(e.movementX, e.movementY, 1);
});
glCanvas.addEventListener('mousedown', (e) => {
  if (isTouch || state !== 'play') return;
  if (!pointerLocked && !lockFailed) { requestLock(); return; }
  if (e.button === 0) mouse.down = true;
  if (e.button === 2) mouse.right = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; if (e.button === 2) mouse.right = false; });
glCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
glCanvas.addEventListener('wheel', () => { if (state === 'play' && player.alive) switchSlot(player, 1 - player.slot); }, { passive: true });

// touch
function enableTouch() {
  if (isTouch) return;
  isTouch = true;
  if (state === 'play') $('#touchButtons').classList.remove('hidden');
}
glCanvas.addEventListener('touchstart', (e) => {
  enableTouch();
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.clientX < W * 0.45 && !touch.move) touch.move = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY };
    else if (!touch.look) touch.look = { id: t.identifier, x: t.clientX, y: t.clientY };
  }
}, { passive: false });
glCanvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (touch.move && touch.move.id === t.identifier) { touch.move.x = t.clientX; touch.move.y = t.clientY; }
    if (touch.look && touch.look.id === t.identifier) {
      look(t.clientX - touch.look.x, t.clientY - touch.look.y, 1.6);
      touch.look.x = t.clientX; touch.look.y = t.clientY;
    }
  }
}, { passive: false });
function touchEnd(e) {
  for (const t of e.changedTouches) {
    if (touch.move && touch.move.id === t.identifier) touch.move = null;
    if (touch.look && touch.look.id === t.identifier) touch.look = null;
  }
}
glCanvas.addEventListener('touchend', touchEnd);
glCanvas.addEventListener('touchcancel', touchEnd);
for (const btn of document.querySelectorAll('#touchButtons button')) {
  const act = btn.dataset.act;
  let lastX = 0, lastY = 0;
  btn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (state !== 'play' || !player.alive) return;
    const t = e.changedTouches[0]; lastX = t.clientX; lastY = t.clientY;
    if (act === 'fire') touch.fire = true;
    else if (act === 'pickup') playerSwapWeapon();
    else if (act === 'reload') startReload(player);
    else if (act === 'heal') startHeal(player);
    else if (act === 'swap') switchSlot(player, 1 - player.slot);
    else if (act === 'jump') jump(player);
    else if (act === 'sprint') { touch.sprint = !touch.sprint; btn.classList.toggle('on', touch.sprint); }
    else if (act === 'scope') { touch.ads = !touch.ads; btn.classList.toggle('on', touch.ads); }
  }, { passive: false });
  if (act === 'fire') {
    // drag on the fire button also aims
    btn.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      look(t.clientX - lastX, t.clientY - lastY, 1.6);
      lastX = t.clientX; lastY = t.clientY;
    }, { passive: false });
    const stop = () => { touch.fire = false; };
    btn.addEventListener('touchend', stop);
    btn.addEventListener('touchcancel', stop);
  }
}
if (MOBILE) enableTouch();

// menu
for (const b of document.querySelectorAll('.diff button')) {
  b.addEventListener('click', () => {
    document.querySelectorAll('.diff button').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    selectedDiff = b.dataset.diff;
  });
}
try { $('#nameInput').value = localStorage.getItem('zt_name') || 'Pemain'; } catch (e) {}
$('#startBtn').addEventListener('click', startGame);
$('#againBtn').addEventListener('click', startGame);
$('#menuBtn').addEventListener('click', () => {
  state = 'menu';
  $('#end').classList.add('hidden');
  $('#menu').classList.remove('hidden');
});

// world behind the menu
newWorld();
zone = { x: WORLD / 2, y: WORLD / 2, r: WORLD * 0.72, toX: WORLD / 2, toY: WORLD / 2, toR: WORLD * 0.38, stage: 'wait', t: 0 };
requestAnimationFrame(loop);
