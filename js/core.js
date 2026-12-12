'use strict';
// ZONA TERAKHIR — battle royale 3D (Three.js, tanpa build step)
// Logika permainan berjalan di bidang tanah (x, y) dalam meter; tinggi = sumbu Y Three.js.
// Pemetaan ke 3D: three.x = x, three.y = tinggi, three.z = y.

const $ = (s) => document.querySelector(s);
const T = THREE;
const glCanvas = $('#game');
const hudCanvas = $('#hud');
const ctx = hudCanvas.getContext('2d');
const MOBILE = ('ontouchstart' in window) && matchMedia('(pointer: coarse)').matches;

const renderer = new T.WebGLRenderer({ canvas: glCanvas, antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = MOBILE ? T.BasicShadowMap : T.PCFSoftShadowMap;
const camera = new T.PerspectiveCamera(70, 1, 0.08, 1400);
let W = 0, H = 0, DPR = 1, gfxDpr = MOBILE ? 1.25 : 1.75;
function resize() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(Math.min(DPR, gfxDpr));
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
const lerp = (a, b, t) => a + (b - a) * t;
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
const WORLD = 500;      // meter
const CELL = 10;
const GN = WORLD / CELL;
const GRAV = 9.8;

const AMMO = {
  '9mm': { name: '9mm', color: '#e6c23a', box: 30 },
  '556': { name: '5.56mm', color: '#7fd36a', box: 30 },
  '762': { name: '7.62mm', color: '#e88a3a', box: 30 },
  '12g': { name: '12 Gauge', color: '#e65a5a', box: 12 },
  '300': { name: '.300', color: '#5aa8e6', box: 10 },
};
// semua nama senjata orisinal
const WEAPONS = {
  p9:  { name: 'Pistol P9',     kind: 'pistol',  ammo: '9mm', dmg: 22, rate: 0.22,  speed: 360, spread: 0.014, mag: 15, reload: 1.6, range: 90,  pellets: 1, tier: 1, auto: false, recoil: 0.010, slot: 2 },
  smg: { name: 'SMG Kilat',     kind: 'smg',     ammo: '9mm', dmg: 15, rate: 0.07,  speed: 380, spread: 0.028, mag: 30, reload: 2.0, range: 110, pellets: 1, tier: 2, auto: true,  recoil: 0.005, slot: 0 },
  sg:  { name: 'Shotgun S12',   kind: 'shotgun', ammo: '12g', dmg: 14, rate: 0.9,   speed: 330, spread: 0.07,  mag: 5,  reload: 2.8, range: 40,  pellets: 9, tier: 2, auto: false, recoil: 0.035, slot: 0 },
  ar5: { name: 'Senapan AR-5',  kind: 'rifle',   ammo: '556', dmg: 23, rate: 0.088, speed: 880, spread: 0.014, mag: 30, reload: 2.2, range: 500, pellets: 1, tier: 3, auto: true,  recoil: 0.008, slot: 0 },
  rk7: { name: 'Senapan RK-7',  kind: 'rifle',   ammo: '762', dmg: 31, rate: 0.1,   speed: 715, spread: 0.02,  mag: 30, reload: 2.4, range: 500, pellets: 1, tier: 3, auto: true,  recoil: 0.014, slot: 0, wood: true },
  dmr: { name: 'DMR Garuda',    kind: 'dmr',     ammo: '556', dmg: 46, rate: 0.28,  speed: 920, spread: 0.005, mag: 10, reload: 2.6, range: 700, pellets: 1, tier: 3, auto: false, recoil: 0.02,  slot: 0 },
  sr:  { name: 'Sniper Elang',  kind: 'sniper',  ammo: '300', dmg: 98, rate: 1.6,   speed: 900, spread: 0.0008, mag: 5, reload: 3.2, range: 1000, pellets: 1, tier: 4, auto: false, recoil: 0.04, slot: 0, wood: true },
};
const SCOPES = { 1: 'Red Dot', 2: 'Scope 2x', 3: 'Scope 3x', 4: 'Scope 4x', 6: 'Scope 6x', 8: 'Scope 8x' };
const SCOPE_FOV = { 0: 56, 1: 50, 2: 34, 3: 24, 4: 18, 6: 12, 8: 9 };
const HEALS = {
  bandage: { name: 'Perban',         time: 3, add: 12, cap: 75,  key: '7', color: '#f2f2f2' },
  fak:     { name: 'P3K',            time: 6, add: 75, cap: 75,  key: '8', color: '#e8e2c8' },
  medkit:  { name: 'Medkit',         time: 8, add: 100, cap: 100, key: '9', color: '#ff6b6b' },
  drink:   { name: 'Minuman Energi', time: 4, add: 0,  cap: 100, key: '0', color: '#6bd1ff', boost: 40 },
};
const ARMOR_RED = { 1: 0.3, 2: 0.4, 3: 0.55 };
const ARMOR_DUR = { 1: 80, 2: 150, 3: 230 };
const DIFFS = {
  easy:   { bots: 24, aimErr: 0.05,  react: 0.8,  detect: 55, turn: 5,  name: 'Mudah' },
  normal: { bots: 34, aimErr: 0.03,  react: 0.5,  detect: 75, turn: 8,  name: 'Normal' },
  hard:   { bots: 44, aimErr: 0.016, react: 0.3,  detect: 95, turn: 12, name: 'Sulit' },
};
const PHASES = [
  { wait: 70, shrink: 45, f: 0.55, dmg: 1.5 },
  { wait: 50, shrink: 35, f: 0.55, dmg: 3 },
  { wait: 40, shrink: 28, f: 0.5,  dmg: 6 },
  { wait: 30, shrink: 24, f: 0.45, dmg: 10 },
  { wait: 22, shrink: 20, f: 0.4,  dmg: 15 },
  { wait: 15, shrink: 15, f: 0,    dmg: 25 },
];
const BOT_NAMES = ['Elang', 'Harimau', 'Kobra', 'Badak', 'Rusa', 'Komodo', 'Gagak', 'Banteng', 'Serigala', 'Macan',
  'Kancil', 'Buaya', 'Merak', 'Hiu', 'Paus', 'Beruang', 'Rajawali', 'Musang', 'Tapir', 'Kijang', 'Bekantan',
  'Jalak', 'Cendrawasih', 'Anoa', 'Trenggiling', 'Kakatua', 'Landak', 'Kelelawar', 'Belibis', 'Lutung', 'Pesut',
  'Tarsius', 'Biawak', 'Rangkong', 'Kuskus', 'Babirusa', 'Celeng', 'Walet', 'Garuda', 'Bangau', 'Cucak', 'Kutilang',
  'Pelatuk', 'Merpati', 'Kenari'];

// ---------- state ----------
let shotPings = [];
let obstacles, grid, buildings, bushes, roads, loot, bullets, entities, particles, feed, announces, cars;
let player, zone, diff, state = 'menu', gameTime = 0, spectate = null, hitMarker = 0, playerRank = 0;
let selectedDiff = 'normal';
let pitch = -0.08, camShake = 0, curFov = 70, recoilKick = 0;
let fpMode = false, fppView = false, mapOpen = false, bagOpen = false;

// ---------- scene ----------
const scene = new T.Scene();
const SKY_TOP = new T.Color(0x3f7fcf), SKY_BOTTOM = new T.Color(0xcfe5f2);
scene.background = SKY_BOTTOM.clone();
scene.fog = new T.Fog(0xc4dcea, 160, 620);
const skyDome = new T.Mesh(new T.SphereGeometry(1100, 32, 16), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: SKY_TOP }, bottom: { value: SKY_BOTTOM }, sunDir: { value: new T.Vector3(0.5, 0.55, 0.35).normalize() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6, 0.0, 1.0); vec3 c = mix(bottom, top, pow(h, 0.8)); float s = max(dot(vP, sunDir), 0.0); c += vec3(1.0,0.9,0.7) * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.18); gl_FragColor = vec4(c, 1.0); }',
}));
skyDome.frustumCulled = false;
scene.add(skyDome);
// environment map (sky + ground) for reflective materials: car paint, glass, chrome, water
const ENV = (() => {
  const pm = new T.PMREMGenerator(renderer);
  const es = new T.Scene();
  const sph = new T.Mesh(new T.SphereGeometry(50, 32, 16), skyDome.material.clone());
  sph.material.uniforms = { top: { value: SKY_TOP }, bottom: { value: SKY_BOTTOM }, sunDir: { value: new T.Vector3(0.5, 0.55, 0.35).normalize() } };
  es.add(sph);
  const gnd = new T.Mesh(new T.CircleGeometry(48, 32), new T.MeshBasicMaterial({ color: 0x4c5a38 }));
  gnd.rotation.x = -Math.PI / 2; gnd.position.y = -3; es.add(gnd);
  const tex = pm.fromScene(es, 0, 0.1, 120).texture;
  pm.dispose();
  return tex;
})();
const hemi = new T.HemisphereLight(0xd8ecff, 0x5a6b3a, 1.1);
scene.add(hemi);
scene.add(new T.AmbientLight(0xffffff, 0.25));
const sun = new T.DirectionalLight(0xfff0d8, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);
const SUN_OFF = new T.Vector3(55, 60, 38);

function canvasTex(size, draw, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  if (repeat) t.repeat.set(repeat, repeat);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function noiseFill(g, s, base, dots, n, w, h) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    g.fillStyle = pick(dots);
    g.fillRect(Math.random() * s, Math.random() * s, w || 2, h || 2);
  }
}
const TEX = {
  grass: canvasTex(512, (g, s) => {
    noiseFill(g, s, '#5f8a3e', ['rgba(70,110,40,0.55)', 'rgba(120,160,80,0.35)', 'rgba(90,120,50,0.5)', 'rgba(140,150,80,0.25)'], 9000, 1.5, 3);
    // soft patches
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = rand(15, 50);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, pick(['rgba(130,140,70,0.25)', 'rgba(50,90,35,0.3)', 'rgba(110,95,60,0.18)'])); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // grass blades
    g.lineWidth = 1;
    for (let i = 0; i < 6000; i++) {
      const x = Math.random() * s, y = Math.random() * s, l = rand(3, 8), a = rand(-0.5, 0.5) - Math.PI / 2;
      g.strokeStyle = pick(['rgba(40,80,25,0.55)', 'rgba(110,160,70,0.5)', 'rgba(150,170,90,0.35)', 'rgba(70,115,40,0.6)']);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }, 140),
  fabric: canvasTex(128, (g, s) => {
    g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) { g.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.05})`; g.fillRect(0, y, s, 1); }
    for (let x = 0; x < s; x += 2) { g.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.05})`; g.fillRect(x, 0, 1, s); }
    noiseFill(g, s, 'rgba(0,0,0,0)', ['rgba(0,0,0,0.08)', 'rgba(255,255,255,0.08)'], 1500, 2, 2);
    // seams / folds
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { g.beginPath(); const y = rand(0, s); g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y + rand(-10, 10), s * 0.7, y + rand(-10, 10), s, y); g.stroke(); }
  }, 1),
  camo: canvasTex(256, (g, s) => {
    g.fillStyle = '#d8d8c8'; g.fillRect(0, 0, s, s);
    const cols = ['#9a9a80', '#6a6a58', '#3c3c34', '#b8b49a'];
    for (let i = 0; i < 90; i++) {
      g.fillStyle = pick(cols);
      const x = rand(0, s), y = rand(0, s);
      g.beginPath();
      for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, r = rand(8, 26); (k ? g.lineTo : g.moveTo).call(g, x + Math.cos(a) * r * 1.4, y + Math.sin(a) * r); }
      g.closePath(); g.fill();
    }
    for (let y = 0; y < s; y += 2) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(0, y, s, 1); }
  }, 1),
  skin: canvasTex(64, (g, s) => {
    noiseFill(g, s, '#f4f4f4', ['rgba(0,0,0,0.05)', 'rgba(255,220,210,0.25)', 'rgba(120,60,50,0.05)'], 900, 1.5, 1.5);
  }, 1),
  waves: canvasTex(256, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = `rgba(20,70,110,${rand(0.05, 0.16)})`; g.lineWidth = rand(1, 3);
      const x = rand(0, s), y = rand(0, s), l = rand(10, 40);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - rand(2, 5), x + l, y); g.stroke();
    }
  }, 420),
  asphalt: canvasTex(128, (g, s) => {
    noiseFill(g, s, '#4a4c50', ['rgba(30,30,32,0.5)', 'rgba(110,110,115,0.35)'], 2500, 1.5, 1.5);
  }),
  wall: canvasTex(128, (g, s) => {
    noiseFill(g, s, '#d9cdb6', ['rgba(150,135,110,0.25)', 'rgba(255,255,255,0.25)'], 1800, 2, 2);
    g.fillStyle = 'rgba(120,100,80,0.25)'; g.fillRect(0, s - 14, s, 14);
  }),
  brick: canvasTex(128, (g, s) => {
    g.fillStyle = '#8a4a36'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#b8aa98';
    for (let y = 0; y < s; y += 16) { g.fillRect(0, y, s, 2); for (let x = (y / 16) % 2 ? 0 : 16; x < s; x += 32) g.fillRect(x, y, 2, 16); }
  }),
  crate: canvasTex(128, (g, s) => {
    g.fillStyle = '#8d6436'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#6e4a24';
    for (let y = 0; y < s; y += 21) g.fillRect(0, y, s, 3);
    g.strokeStyle = '#5a3a1a'; g.lineWidth = 10; g.strokeRect(5, 5, s - 10, s - 10);
    g.beginPath(); g.moveTo(5, 5); g.lineTo(s - 5, s - 5); g.stroke();
  }),
  roof: canvasTex(128, (g, s) => {
    g.fillStyle = '#6a3b2e'; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 0; y < s; y += 12) g.fillRect(0, y, s, 2);
  }),
  container: canvasTex(128, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = 0; x < s; x += 10) g.fillRect(x, 0, 4, s);
  }),
  floor: canvasTex(128, (g, s) => {
    g.fillStyle = '#8f7a5c'; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let x = 0; x < s; x += 16) g.fillRect(x, 0, 2, s);
  }),
};
TEX.fabric.repeat.set(3, 3); TEX.camo.repeat.set(1.5, 1.5); TEX.skin.repeat.set(2, 2);
const sea = new T.Mesh(new T.PlaneGeometry(6000, 6000), new T.MeshStandardMaterial({ color: 0x2a78a8, map: TEX.waves, roughness: 0.12, metalness: 0.25, envMap: ENV, envMapIntensity: 0.9 }));
sea.rotation.x = -Math.PI / 2; sea.position.set(WORLD / 2, -0.8, WORLD / 2);
scene.add(sea);
const sand = new T.Mesh(new T.PlaneGeometry(WORLD + 60, WORLD + 60), new T.MeshStandardMaterial({ color: 0xd8c690, roughness: 1 }));
sand.rotation.x = -Math.PI / 2; sand.position.set(WORLD / 2, -0.3, WORLD / 2);
sand.receiveShadow = true;
scene.add(sand);
// ground with large-scale colour variation (vertex colours) on top of the grass texture
const groundGeo = new T.PlaneGeometry(WORLD, WORLD, 100, 100);
{
  const cols = [];
  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const n = Math.sin(x * 0.031) * Math.cos(y * 0.027) + Math.sin(x * 0.011 + y * 0.017) * 0.8 + Math.sin(x * 0.07 - y * 0.05) * 0.3;
    const k = 0.86 + n * 0.08;
    cols.push(k * (1 + n * 0.04), k, k * (1 - n * 0.05));
  }
  groundGeo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
}
const ground = new T.Mesh(groundGeo, new T.MeshStandardMaterial({ map: TEX.grass, vertexColors: true, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.position.set(WORLD / 2, 0, WORLD / 2);
ground.receiveShadow = true;
scene.add(ground);

const dummy = new T.Object3D();
const std = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, o));
const MAT = {
  wall: std({ map: TEX.wall }),
  brick: std({ map: TEX.brick }),
  floor: std({ map: TEX.floor }),
  roof: std({ map: TEX.roof }),
  crate: std({ map: TEX.crate }),
  container: std({ map: TEX.container, color: 0xffffff, metalness: 0.3, roughness: 0.6 }),
  concrete: std({ color: 0x9a9b9e }),
  trunk: std({ color: 0x5b4029 }),
  crown: std({ color: 0xffffff, flatShading: true }),
  rock: std({ color: 0x8b8e94, flatShading: true }),
  bush: std({ color: 0xffffff, flatShading: true }),
  road: std({ map: TEX.asphalt, roughness: 0.95 }),
  line: std({ color: 0xf2f2e0 }),
  glass: new T.MeshStandardMaterial({ color: 0x8fb4c8, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.5, envMap: ENV, envMapIntensity: 1.2 }),
  frame: std({ color: 0xe8e8e8 }),
};
const GEO = {
  box: new T.BoxGeometry(1, 1, 1),
  plane: new T.PlaneGeometry(1, 1),
  trunk: new T.CylinderGeometry(0.22, 0.38, 1, 7),
  crown: new T.IcosahedronGeometry(1, 1),
  pine: new T.ConeGeometry(1, 1, 8),
  rock: new T.DodecahedronGeometry(1, 0),
  bush: new T.IcosahedronGeometry(1, 1),
  cyl: new T.CylinderGeometry(1, 1, 1, 12),
  sphere: new T.SphereGeometry(1, 14, 10),
};

// distant islands / hills on the horizon
{
  const hillMat = std({ color: 0x5f7f4a, flatShading: true, roughness: 1 });
  const rockMat = std({ color: 0x7d7a72, flatShading: true, roughness: 1 });
  const geo = new T.IcosahedronGeometry(1, 2);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3, d = rand(700, 950);
    const m = new T.Mesh(geo, Math.random() < 0.7 ? hillMat : rockMat);
    const s = rand(60, 140);
    m.scale.set(s * rand(1.2, 2.2), s * rand(0.35, 0.6), s * rand(1.0, 1.8));
    m.position.set(WORLD / 2 + Math.cos(a) * d, -s * 0.12, WORLD / 2 + Math.sin(a) * d);
    m.rotation.y = rand(0, 3);
    scene.add(m);
  }
}
// clouds
const cloudTex = canvasTex(128, (g, s) => {
  g.clearRect(0, 0, s, s);
  for (let i = 0; i < 14; i++) {
    const x = rand(25, s - 25), y = rand(45, s - 35), r = rand(14, 30);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
});
const clouds = [];
for (let i = 0; i < 26; i++) {
  const sp = new T.Sprite(new T.SpriteMaterial({ map: cloudTex, transparent: true, opacity: rand(0.6, 0.9), depthWrite: false, fog: false }));
  const s = rand(90, 200);
  sp.scale.set(s, s * 0.5, 1);
  sp.position.set(rand(-500, WORLD + 500), rand(140, 220), rand(-500, WORLD + 500));
  scene.add(sp); clouds.push(sp);
}
