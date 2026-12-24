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

// sharp phone screens (2x and up) are rendered at 1.5-3x already, so multisampling there costs a lot of GPU for little gain
const renderer = new T.WebGLRenderer({ canvas: glCanvas, antialias: !(MOBILE && (window.devicePixelRatio || 1) >= 2), powerPreference: 'high-performance' });
if (MOBILE) renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = MOBILE ? T.PCFShadowMap : T.PCFSoftShadowMap;
const camera = new T.PerspectiveCamera(70, 1, 0.08, 1400);
let autoScale = 1;
let HUD_DPR = 1;
let W = 0, H = 0, DPR = 1, gfxDpr = MOBILE ? 1.5 : 1.75;
function resize() {
  W = innerWidth; H = innerHeight;
  DPR = Math.min(window.devicePixelRatio || 1, 3);
  renderer.setPixelRatio(Math.min(DPR, gfxDpr) * autoScale);
  renderer.setSize(W, H, false);
  glCanvas.style.width = W + 'px'; glCanvas.style.height = H + 'px';
  HUD_DPR = Math.min(DPR, 2);
  hudCanvas.width = W * HUD_DPR; hudCanvas.height = H * HUD_DPR;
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
const WORLD = 1000;      // meter
const MAPK = WORLD / 500;   // scale of the island relative to the original layout
const CNTK = Math.pow(MAPK, 1.6), SQK = Math.sqrt(MAPK), TIMEK = Math.pow(MAPK, 0.75);   // object counts, central-district size, zone timing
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
  smg: { name: 'SMG Kilat',     kind: 'smg',     ammo: '9mm', dmg: 15, rate: 0.07,  speed: 380, spread: 0.028, mag: 30, reload: 2.0, range: 110, pellets: 1, tier: 2, auto: true,  recoil: 0.007, slot: 0 },
  sg:  { name: 'Shotgun S12',   kind: 'shotgun', ammo: '12g', dmg: 14, rate: 0.9,   speed: 330, spread: 0.07,  mag: 5,  reload: 2.8, range: 40,  pellets: 9, tier: 2, auto: false, recoil: 0.045, slot: 0 },
  ar5: { name: 'Senapan AR-5',  kind: 'rifle',   ammo: '556', dmg: 23, rate: 0.088, speed: 880, spread: 0.014, mag: 30, reload: 2.2, range: 500, pellets: 1, tier: 3, auto: true,  recoil: 0.011, slot: 0 },
  rk7: { name: 'Senapan RK-7',  kind: 'rifle',   ammo: '762', dmg: 31, rate: 0.1,   speed: 715, spread: 0.02,  mag: 30, reload: 2.4, range: 500, pellets: 1, tier: 3, auto: true,  recoil: 0.017, slot: 0, wood: true },
  dmr: { name: 'DMR Garuda',    kind: 'dmr',     ammo: '556', dmg: 46, rate: 0.28,  speed: 920, spread: 0.005, mag: 10, reload: 2.6, range: 700, pellets: 1, tier: 3, auto: false, recoil: 0.02,  slot: 0 },
  sr:  { name: 'Sniper Elang',  kind: 'sniper',  ammo: '300', dmg: 98, rate: 1.6,   speed: 900, spread: 0.0008, mag: 5, reload: 3.2, range: 1000, pellets: 1, tier: 4, auto: false, recoil: 0.05, slot: 0, wood: true },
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
// match modes: bot count multiplier and zone speed (time runs this many times faster)
const MODES = {
  klasik: { id: 'klasik', name: 'Klasik', botMul: 1, zoneSpeed: 1, txt: 'Solo · Pulau Berbukit · semua senjata' },
  cepat:  { id: 'cepat', name: 'Cepat', botMul: 0.5, zoneSpeed: 1.8, txt: 'Separuh bot · zona menyusut hampir 2x lebih cepat' },
  sniper: { id: 'sniper', name: 'Sniper', botMul: 0.7, zoneSpeed: 1.15, txt: 'Hanya pistol, DMR dan sniper · banyak scope jauh' },
};
let MODE = MODES.klasik;
const DIFFS = {
  easy:   { bots: 34, aimErr: 0.10,  react: 1.25, detect: 42, turn: 3.5, dmgMul: 0.55, cover: 0.35, name: 'Mudah' },
  normal: { bots: 48, aimErr: 0.07,  react: 0.9,  detect: 58, turn: 5,   dmgMul: 0.7,  cover: 0.6, name: 'Normal' },
  hard:   { bots: 60, aimErr: 0.045, react: 0.6,  detect: 78, turn: 7.5, dmgMul: 0.85, cover: 0.85, name: 'Sulit' },
};
const PHASES = [
  { wait: Math.round(70 * TIMEK), shrink: Math.round(45 * TIMEK), f: 0.55, dmg: 1.5 },
  { wait: Math.round(50 * TIMEK), shrink: Math.round(35 * TIMEK), f: 0.55, dmg: 3 },
  { wait: Math.round(40 * TIMEK), shrink: Math.round(28 * TIMEK), f: 0.5,  dmg: 6 },
  { wait: Math.round(30 * TIMEK), shrink: Math.round(24 * TIMEK), f: 0.45, dmg: 10 },
  { wait: Math.round(22 * TIMEK), shrink: Math.round(20 * TIMEK), f: 0.4,  dmg: 15 },
  { wait: Math.round(15 * TIMEK), shrink: Math.round(15 * TIMEK), f: 0,    dmg: 25 },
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
const SKY_TOP = new T.Color(0x6a95c4), SKY_BOTTOM = new T.Color(0xdfe7ea);
scene.background = SKY_BOTTOM.clone();
scene.fog = new T.FogExp2(0xd3dde2, 0.0026);
const skyDome = new T.Mesh(new T.SphereGeometry(1100, 32, 16), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: SKY_TOP }, bottom: { value: SKY_BOTTOM }, sunDir: { value: new T.Vector3(0.5, 0.55, 0.35).normalize() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6, 0.0, 1.0); vec3 c = mix(bottom, top, pow(h, 0.8)); float s = max(dot(vP, sunDir), 0.0); c += vec3(1.0,0.92,0.78) * (pow(s, 900.0) * 2.2 + pow(s, 10.0) * 0.22); gl_FragColor = vec4(c, 1.0); }',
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
const hemi = new T.HemisphereLight(0xd9e6ef, 0x77735a, 1.25);
scene.add(hemi);
scene.add(new T.AmbientLight(0xfff6ea, 0.3));
const sun = new T.DirectionalLight(0xffe9cf, 2.25);
sun.castShadow = true;
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 3;
scene.add(sun); scene.add(sun.target);
const SUN_OFF = new T.Vector3(55, 60, 38);

function canvasTex(size, draw, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  if (repeat) t.repeat.set(repeat, repeat);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
function noiseFill(g, s, base, dots, n, w, h) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    g.fillStyle = pick(dots);
    g.fillRect(Math.random() * s, Math.random() * s, w || 2, h || 2);
  }
}
// organic, smooth-shaded blob: displace vertices with low-frequency noise (shared verts kept together)
function lumpy(geo, amp, seed) {
  const p = geo.attributes.position, v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 2) + Math.sin(v.z * 3.7 + v.x * 1.3 + seed * 3) * 0.7;
    v.multiplyScalar(1 + n * amp);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
  const m = window.BufferGeometryUtils ? BufferGeometryUtils.mergeVertices(geo) : geo;
  m.computeVertexNormals();
  // planar uv from position (no seams)
  const mp = m.attributes.position, uv = new Float32Array(mp.count * 2);
  for (let i = 0; i < mp.count; i++) { uv[i * 2] = (mp.getX(i) * 0.8 + mp.getZ(i) * 0.6) * 1.4; uv[i * 2 + 1] = (mp.getY(i) + mp.getZ(i) * 0.5) * 1.4; }
  m.setAttribute('uv', new T.BufferAttribute(uv, 2));
  // soft self-shading: darker underneath and in the dents, lighter on top
  const col = new Float32Array(mp.count * 3);
  for (let i = 0; i < mp.count; i++) {
    const x = mp.getX(i), y = mp.getY(i), z = mp.getZ(i), r = Math.hypot(x, y, z) || 1;
    const k = 0.72 + 0.38 * Math.min(1, Math.max(0, y * 0.55 + 0.5)) + (r - 1) * 1.2 + Math.sin(x * 9 + z * 7 + y * 5) * 0.05;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = Math.max(0.4, Math.min(1.15, k));
  }
  m.setAttribute('color', new T.BufferAttribute(col, 3));
  return m;
}
const TEX = {
  leaves: canvasTex(256, (g, s) => {
    g.fillStyle = '#ececec'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = rand(2, 5), l = rand(235, 255) | 0, d = rand(175, 210) | 0;
      g.fillStyle = Math.random() < 0.55 ? `rgba(${l},${l},${l},0.45)` : `rgba(${d},${d},${d},0.4)`;
      g.beginPath(); g.ellipse(x, y, r, r * 0.55, Math.random() * 3.14, 0, 6.29); g.fill();
    }
  }, 2),
  grass: canvasTex(512, (g, s) => {
    noiseFill(g, s, '#66804c', ['rgba(80,105,55,0.5)', 'rgba(125,145,90,0.3)', 'rgba(95,115,65,0.45)', 'rgba(140,140,95,0.25)'], 9000, 1.5, 3);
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
      g.strokeStyle = pick(['rgba(55,80,40,0.45)', 'rgba(115,145,85,0.4)', 'rgba(150,160,105,0.3)', 'rgba(80,110,55,0.45)']);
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
  // light composite panels (modern houses)
  wall: canvasTex(128, (g, s) => {
    noiseFill(g, s, '#dfe2e3', ['rgba(170,175,180,0.18)', 'rgba(255,255,255,0.3)'], 900, 2, 2);
    g.fillStyle = 'rgba(90,100,110,0.22)'; g.fillRect(0, 62, s, 2); g.fillRect(62, 0, 2, s);
    g.fillStyle = '#8e969d'; g.fillRect(0, s - 12, s, 12);
  }),
  // graphite panels with a thin accent line
  brick: canvasTex(128, (g, s) => {
    noiseFill(g, s, '#5c646c', ['rgba(40,45,50,0.25)', 'rgba(120,130,140,0.2)'], 900, 2, 2);
    g.fillStyle = 'rgba(25,28,32,0.5)'; for (let x = 0; x < s; x += 32) g.fillRect(x, 0, 2, s);
    g.fillStyle = 'rgba(160,215,235,0.55)'; g.fillRect(0, 18, s, 2);
    g.fillStyle = '#3e444a'; g.fillRect(0, s - 12, s, 12);
  }),
  tower: canvasTex(64, (g, s) => {
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#3a4b5a'); gr.addColorStop(1, '#25313c');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 8) for (let x = 0; x < s; x += 16) { if (Math.random() < 0.3) { g.fillStyle = `rgba(170,205,225,${rand(0.08, 0.22)})`; g.fillRect(x + 1, y + 1, 14, 6); } }
    g.fillStyle = 'rgba(200,210,220,0.35)'; for (let y = 0; y < s; y += 8) g.fillRect(0, y, s, 1); for (let x = 0; x < s; x += 16) g.fillRect(x, 0, 1, s);
  }),
  crate: canvasTex(128, (g, s) => {
    g.fillStyle = '#8d6436'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#6e4a24';
    for (let y = 0; y < s; y += 21) g.fillRect(0, y, s, 3);
    g.strokeStyle = '#5a3a1a'; g.lineWidth = 10; g.strokeRect(5, 5, s - 10, s - 10);
    g.beginPath(); g.moveTo(5, 5); g.lineTo(s - 5, s - 5); g.stroke();
  }),
  // flat roof covered with solar panels
  roof: canvasTex(128, (g, s) => {
    g.fillStyle = '#8b8f93'; g.fillRect(0, 0, s, s);
    for (let y = 6; y < s - 6; y += 20) for (let x = 6; x < s - 6; x += 29) {
      g.fillStyle = '#2c3a4a'; g.fillRect(x, y, 26, 17);
      g.fillStyle = 'rgba(140,175,205,0.35)'; for (let k = 1; k < 4; k++) g.fillRect(x + k * 6.5, y, 1, 17); g.fillRect(x, y + 8, 26, 1);
    }
  }),
  container: canvasTex(128, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = 0; x < s; x += 10) g.fillRect(x, 0, 4, s);
  }),
  floor: canvasTex(128, (g, s) => {
    noiseFill(g, s, '#b3afa7', ['rgba(0,0,0,0.06)', 'rgba(255,255,255,0.1)'], 600, 3, 3);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let x = 0; x < s; x += 32) { g.fillRect(x, 0, 1, s); g.fillRect(0, x, s, 1); }
  }),
};
TEX.fabric.repeat.set(3, 3); TEX.camo.repeat.set(1.5, 1.5); TEX.skin.repeat.set(2, 2);
const sea = new T.Mesh(new T.PlaneGeometry(6000, 6000), new T.MeshStandardMaterial({ color: 0x3d6f88, map: TEX.waves, roughness: 0.12, metalness: 0.25, envMap: ENV, envMapIntensity: 0.9 }));
sea.rotation.x = -Math.PI / 2; sea.position.set(WORLD / 2, -0.8, WORLD / 2);
scene.add(sea);
const sand = new T.Mesh(new T.PlaneGeometry(WORLD + 60, WORLD + 60), new T.MeshStandardMaterial({ color: 0xe0cf98, roughness: 1 }));   // reshaped to the coastline each round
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
  crown: std({ color: 0xffffff, map: TEX.leaves, vertexColors: true, roughness: 0.95 }),
  rock: std({ color: 0x8b8e94, flatShading: true }),
  bush: std({ color: 0xffffff, map: TEX.leaves, vertexColors: true, roughness: 0.95 }),
  road: std({ map: TEX.asphalt, roughness: 0.95 }),
  line: std({ color: 0xf2f2e0 }),
  dash: std({ color: 0xe8c878 }),
  neon: new T.MeshBasicMaterial({ color: 0xffffff }),
  neonCyan: new T.MeshBasicMaterial({ color: 0x74d6f5 }),
  redLight: new T.MeshBasicMaterial({ color: 0xff4a3a }),
  lampHead: new T.MeshBasicMaterial({ color: 0xfff0cf }),
  tower: new T.MeshStandardMaterial({ map: TEX.tower, roughness: 0.15, metalness: 0.6, envMap: ENV, envMapIntensity: 1.0 }),
  metal: std({ color: 0x4f565c, roughness: 0.45, metalness: 0.6 }),
  deck: std({ color: 0xc8c9c6, roughness: 0.8 }),
  canopy: std({ color: 0xeef0f0, roughness: 0.5, metalness: 0.2, side: T.DoubleSide }),
  guide: new T.MeshBasicMaterial({ color: 0x5ab8d6 }),
  glass: new T.MeshStandardMaterial({ color: 0x8fb4c8, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.5, envMap: ENV, envMapIntensity: 1.2 }),
  frame: std({ color: 0xe8e8e8 }),
};
// glowing station name board
function stationSign(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 74;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(16,28,38,0.95)'; g.fillRect(0, 0, 512, 74);
  g.fillStyle = '#74d6f5'; g.fillRect(0, 69, 512, 5);
  g.font = '800 42px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#eaf8ff'; g.fillText(text, 256, 36);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}
const GEO = {
  box: new T.BoxGeometry(1, 1, 1),
  plane: new T.PlaneGeometry(1, 1),
  trunk: new T.CylinderGeometry(0.22, 0.38, 1, 7),
  crown: lumpy(new T.IcosahedronGeometry(1, MOBILE ? 2 : 3), 0.13, 1),
  crownLo: lumpy(new T.IcosahedronGeometry(1, 1), 0.13, 1),
  pine: lumpy(new T.ConeGeometry(1, 1, 12, 3), 0.06, 2),
  pineLo: lumpy(new T.ConeGeometry(1, 1, 7, 1), 0.06, 2),
  rock: new T.DodecahedronGeometry(1, 0),
  bush: lumpy(new T.IcosahedronGeometry(1, 2), 0.12, 3),
  bushLo: lumpy(new T.IcosahedronGeometry(1, 1), 0.12, 3),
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
