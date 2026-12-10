'use strict';
// ZONA TERAKHIR — battle royale 2D top-down (HTML5 Canvas, tanpa library)

const $ = (s) => document.querySelector(s);
const canvas = $('#game');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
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
const WORLD = 4000;
const CELL = 200;
const GN = WORLD / CELL;

const WEAPONS = {
  pistol:  { name: 'Pistol',        dmg: 18, rate: 0.28, speed: 950,  spread: 0.04,  mag: 12, reload: 1.1, range: 700,  pellets: 1, tier: 1, color: '#d9d9d9', len: 14 },
  smg:     { name: 'SMG',           dmg: 11, rate: 0.075, speed: 1000, spread: 0.10, mag: 30, reload: 1.6, range: 620,  pellets: 1, tier: 2, color: '#8fd3ff', len: 18 },
  shotgun: { name: 'Shotgun',       dmg: 11, rate: 0.85, speed: 900,  spread: 0.26,  mag: 6,  reload: 2.0, range: 420,  pellets: 8, tier: 2, color: '#ff9b6b', len: 20 },
  rifle:   { name: 'Senapan Serbu', dmg: 19, rate: 0.12, speed: 1200, spread: 0.05,  mag: 30, reload: 1.9, range: 900,  pellets: 1, tier: 3, color: '#9cff8f', len: 24 },
  sniper:  { name: 'Sniper',        dmg: 85, rate: 1.3,  speed: 2000, spread: 0.006, mag: 5,  reload: 2.6, range: 1500, pellets: 1, tier: 3, color: '#ffe066', len: 30 },
};

const DIFFS = {
  easy:   { bots: 19, aimErr: 0.22, react: 0.75, detect: 560, turn: 5,  name: 'Mudah' },
  normal: { bots: 29, aimErr: 0.14, react: 0.5, detect: 620, turn: 8,  name: 'Normal' },
  hard:   { bots: 39, aimErr: 0.07, react: 0.3, detect: 760, turn: 12, name: 'Sulit' },
};

const PHASES = [
  { wait: 45, shrink: 35, f: 0.55, dmg: 2 },
  { wait: 35, shrink: 30, f: 0.55, dmg: 4 },
  { wait: 30, shrink: 25, f: 0.5,  dmg: 7 },
  { wait: 25, shrink: 20, f: 0.45, dmg: 11 },
  { wait: 20, shrink: 18, f: 0.4,  dmg: 16 },
  { wait: 15, shrink: 15, f: 0,    dmg: 25 },
];

const BOT_NAMES = ['Elang', 'Harimau', 'Kobra', 'Badak', 'Rusa', 'Komodo', 'Gagak', 'Banteng', 'Serigala', 'Macan',
  'Kancil', 'Buaya', 'Merak', 'Hiu', 'Paus', 'Beruang', 'Rajawali', 'Musang', 'Tapir', 'Kijang', 'Bekantan',
  'Jalak', 'Cendrawasih', 'Anoa', 'Trenggiling', 'Kakatua', 'Landak', 'Kelelawar', 'Belibis', 'Lutung', 'Pesut',
  'Tarsius', 'Biawak', 'Rangkong', 'Kuskus', 'Babirusa', 'Celeng', 'Walet', 'Garuda', 'Bangau'];
const BOT_COLORS = ['#e6584f', '#e68f3c', '#d6c13a', '#7fc94b', '#3cc4a8', '#4aa3e6', '#8f6be6', '#d65fb8', '#c7c7c7', '#a0785a'];

// ---------- state ----------
let obstacles, grid, buildings, bushes, loot, bullets, entities, particles, feed, announces;
let player, zone, diff, state = 'menu', gameTime = 0, spectate = null, hitMarker = 0, playerRank = 0;
let cam = { x: WORLD / 2, y: WORLD / 2, zoom: 1, shake: 0, view: 1 };
const SCOPE_VIEW = { 1: 1.2, 2: 1.5, 4: 2.0, 8: 2.6 };
let selectedDiff = 'normal';

// ---------- spatial grid for obstacles ----------
function gridAdd(o) {
  const m = 40;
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
function pointBlocked(x, y) {
  if (x < 0 || y < 0 || x > WORLD || y > WORLD) return true;
  for (const o of cellAt(x, y)) {
    if (o.kind === 'circle') { if (d2(x, y, o.x, o.y) < o.r * o.r) return true; }
    else if (x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) return true;
  }
  return false;
}
function los(ax, ay, bx, by) {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.ceil(dist / 16);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (pointBlocked(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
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
  for (const b of buildings) {
    if (x < b.x + b.w + margin && x + w + margin > b.x && y < b.y + b.h + margin && y + h + margin > b.y) return true;
  }
  return false;
}
function addRect(x, y, w, h, type) { obstacles.push({ kind: 'rect', x, y, w, h, type }); }
function addBuilding(x, y, w, h) {
  const t = 18, door = 80;
  const half = (w - door) / 2;
  addRect(x, y, half, t, 'wall');
  addRect(x + half + door, y, half, t, 'wall');
  addRect(x, y + h - t, half, t, 'wall');
  addRect(x + half + door, y + h - t, half, t, 'wall');
  addRect(x, y + t, t, h - 2 * t, 'wall');
  addRect(x + w - t, y + t, t, h - 2 * t, 'wall');
  buildings.push({ x, y, w, h });
}
function generateMap() {
  obstacles = []; buildings = []; bushes = []; loot = [];
  grid = Array.from({ length: GN * GN }, () => []);

  // buildings
  let tries = 0;
  while (buildings.length < 22 && tries++ < 500) {
    const w = randi(220, 360), h = randi(180, 300);
    const x = randi(150, WORLD - 150 - w), y = randi(150, WORLD - 150 - h);
    if (rectOverlaps(x, y, w, h, 120)) continue;
    addBuilding(x, y, w, h);
  }
  const insideBuilding = (x, y, m) => buildings.some((b) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m);

  // crates / walls in the open
  tries = 0;
  let crates = 0;
  while (crates < 70 && tries++ < 2000) {
    const s = randi(40, 70);
    const long = Math.random() < 0.3;
    const w = long ? s * 2.5 : s, h = long ? 30 : s;
    const vertical = long && Math.random() < 0.5;
    const ww = vertical ? h : w, hh = vertical ? w : h;
    const x = randi(80, WORLD - 80 - ww), y = randi(80, WORLD - 80 - hh);
    if (insideBuilding(x + ww / 2, y + hh / 2, 90)) continue;
    if (!circleFree(x + ww / 2, y + hh / 2, Math.max(ww, hh) / 2 + 40)) continue;
    addRect(x, y, ww, hh, 'crate');
    crates++;
  }
  // rocks & trees
  tries = 0;
  let round = 0;
  while (round < 260 && tries++ < 4000) {
    const tree = Math.random() < 0.6;
    const r = tree ? randi(20, 30) : randi(22, 46);
    const x = rand(60, WORLD - 60), y = rand(60, WORLD - 60);
    if (insideBuilding(x, y, r + 40)) continue;
    if (!circleFree(x, y, r + 45)) continue;
    obstacles.push({ kind: 'circle', x, y, r, type: tree ? 'tree' : 'rock' });
    round++;
  }
  for (const o of obstacles) gridAdd(o);

  // bushes (non-blocking, hide you)
  tries = 0;
  while (bushes.length < 140 && tries++ < 3000) {
    const r = randi(30, 48);
    const x = rand(60, WORLD - 60), y = rand(60, WORLD - 60);
    if (insideBuilding(x, y, r)) continue;
    if (!circleFree(x, y, 10)) continue;
    if (bushes.some((b) => d2(b.x, b.y, x, y) < (b.r + r) ** 2)) continue;
    bushes.push({ x, y, r });
  }

  // loot
  for (const b of buildings) {
    const n = randi(3, 5);
    for (let i = 0; i < n; i++) spawnRandomLoot(rand(b.x + 40, b.x + b.w - 40), rand(b.y + 40, b.y + b.h - 40), true);
  }
  tries = 0;
  let open = 0;
  while (open < 200 && tries++ < 3000) {
    const x = rand(60, WORLD - 60), y = rand(60, WORLD - 60);
    if (!circleFree(x, y, 18)) continue;
    spawnRandomLoot(x, y, false);
    open++;
  }
}
function spawnRandomLoot(x, y, rich) {
  const type = weighted(rich ? { weapon: 38, ammo: 22, med: 18, armor: 12, scope: 10 } : { weapon: 30, ammo: 32, med: 18, armor: 12, scope: 8 });
  if (type === 'weapon') {
    const id = weighted(rich ? { smg: 30, shotgun: 25, rifle: 28, sniper: 12, pistol: 5 } : { smg: 30, shotgun: 25, rifle: 20, sniper: 7, pistol: 18 });
    loot.push({ x, y, type, id, mag: WEAPONS[id].mag });
    loot.push({ x: x + rand(-25, 25), y: y + rand(-25, 25), type: 'ammo', amount: randi(30, 50) });
  } else if (type === 'ammo') loot.push({ x, y, type, amount: randi(30, 60) });
  else if (type === 'med') loot.push({ x, y, type, amount: 1 });
  else if (type === 'scope') loot.push({ x, y, type, amount: +weighted({ 2: 50, 4: 35, 8: 15 }) });
  else loot.push({ x, y, type, amount: 50 });
}

// ---------- entities ----------
function makeEntity(x, y, name, color, isPlayer) {
  return {
    x, y, r: 16, hp: 100, armor: 0, ammo: 24, meds: 0, scope: 1, stamina: 100, sprinting: false, ads: false,
    weapons: [{ id: 'pistol', mag: 12 }, null], slot: 0,
    angle: rand(-Math.PI, Math.PI), cool: 0, reloadT: 0, healT: 0, hitT: 0,
    name, color, isPlayer, alive: true, kills: 0, moving: false, inBush: false,
    // AI
    target: null, react: 0, thinkT: rand(0, 0.3), wander: null, wanderT: 0, strafe: 1, strafeT: 0,
    lootGoal: null, alert: null, alertT: 0, stuckT: 0, unstickT: 0, unstickAng: 0, lastX: x, lastY: y,
  };
}
function curWeapon(e) { return e.weapons[e.slot]; }

function spawnAll(name) {
  entities = [];
  const pts = [];
  const total = diff.bots + 1;
  let tries = 0;
  while (pts.length < total && tries++ < 5000) {
    const x = rand(150, WORLD - 150), y = rand(150, WORLD - 150);
    if (!circleFree(x, y, 22)) continue;
    if (pts.some((p) => d2(p.x, p.y, x, y) < 420 * 420)) continue;
    pts.push({ x, y });
  }
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  pts.forEach((p, i) => {
    if (i === 0) entities.push(player = makeEntity(p.x, p.y, name, '#ffd23f', true));
    else entities.push(makeEntity(p.x, p.y, names[(i - 1) % names.length] + randi(1, 99), pick(BOT_COLORS), false));
  });
}

// ---------- zone ----------
function initZone() {
  zone = { x: WORLD / 2, y: WORLD / 2, r: WORLD * 0.72, phase: 0, stage: 'wait', t: PHASES[0].wait, dmg: 1,
    fromX: 0, fromY: 0, fromR: 0, toX: 0, toY: 0, toR: 0 };
  setupNextZone();
}
function setupNextZone() {
  const P = PHASES[zone.phase];
  const toR = zone.phase === 0 ? WORLD * 0.38 : zone.r * P.f;
  const off = Math.random() * Math.max(0, zone.r - toR) * 0.8;
  const a = rand(0, Math.PI * 2);
  zone.toR = toR;
  zone.toX = clamp(zone.x + Math.cos(a) * off, toR * 0.5 + 100, WORLD - toR * 0.5 - 100);
  zone.toY = clamp(zone.y + Math.sin(a) * off, toR * 0.5 + 100, WORLD - toR * 0.5 - 100);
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

// ---------- combat ----------
function tryShoot(e) {
  const w = curWeapon(e);
  if (!w || e.reloadT > 0 || e.healT > 0 || e.cool > 0) return false;
  if (w.mag <= 0) { startReload(e); return false; }
  const D = WEAPONS[w.id];
  e.cool = D.rate;
  e.sprinting = false;
  const acc = (e.ads ? 0.4 : 1) * (e.moving ? 1.5 : 1);
  const rangeMul = e.ads ? 1 + (e.scope - 1) * 0.08 : 1;
  w.mag--;
  const mx = e.x + Math.cos(e.angle) * (e.r + D.len * 0.6), my = e.y + Math.sin(e.angle) * (e.r + D.len * 0.6);
  for (let i = 0; i < D.pellets; i++) {
    const a = e.angle + rand(-D.spread, D.spread) * acc;
    const sp = D.speed * rand(0.93, 1.05);
    bullets.push({ x: mx, y: my, px: mx, py: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: D.dmg, owner: e, life: (D.range * rangeMul) / D.speed, color: D.color });
  }
  sfx('shot', e.x, e.y, w.id);
  if (e.isPlayer) cam.shake = Math.min(8, cam.shake + (w.id === 'sniper' || w.id === 'shotgun' ? 6 : 2));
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
  e.reloadT = 0;
  e.healT = 2.5;
}
function switchSlot(e, s) {
  if (s === e.slot || !e.weapons[s]) return;
  e.slot = s; e.reloadT = 0; e.cool = Math.max(e.cool, 0.25);
}
function damage(t, amount, src) {
  if (!t.alive) return;
  if (t.armor > 0) { const ab = Math.min(t.armor, amount * 0.6); t.armor -= ab; amount -= ab; }
  t.hp -= amount;
  t.hitT = 0.15;
  if (src && src !== t) { t.alert = src; t.alertT = 4; }
  if (t.isPlayer) cam.shake = Math.min(10, cam.shake + 4);
  if (t.hp <= 0) kill(t, src);
}
function kill(t, src) {
  t.alive = false; t.hp = 0;
  const aliveNow = entities.filter((e) => e.alive).length;
  if (t.isPlayer) playerRank = aliveNow + 1;
  for (let i = 0; i < 20; i++) particles.push({ x: t.x, y: t.y, vx: rand(-160, 160), vy: rand(-160, 160), life: rand(0.3, 0.7), color: t.color, size: rand(2, 5) });
  // drop loot
  for (const w of t.weapons) if (w) loot.push({ x: t.x + rand(-30, 30), y: t.y + rand(-30, 30), type: 'weapon', id: w.id, mag: w.mag });
  if (t.ammo > 0) loot.push({ x: t.x + rand(-30, 30), y: t.y + rand(-30, 30), type: 'ammo', amount: t.ammo });
  for (let i = 0; i < t.meds; i++) loot.push({ x: t.x + rand(-30, 30), y: t.y + rand(-30, 30), type: 'med', amount: 1 });
  if (t.armor > 10) loot.push({ x: t.x + rand(-30, 30), y: t.y + rand(-30, 30), type: 'armor', amount: Math.round(t.armor) });
  if (t.scope > 1) loot.push({ x: t.x + rand(-30, 30), y: t.y + rand(-30, 30), type: 'scope', amount: t.scope });
  t.weapons = [null, null]; t.ammo = 0; t.meds = 0; t.armor = 0; t.scope = 1;

  let msg;
  if (src && src !== t) { src.kills++; msg = `${src.name} ⟶ ${t.name}`; }
  else msg = `${t.name} tumbang di luar zona`;
  feed.unshift({ text: msg, t: 5, mine: (src && src.isPlayer) || t.isPlayer });
  if (feed.length > 6) feed.pop();
  sfx('death', t.x, t.y);
  if (src && src.isPlayer) announce(`Eliminasi! (${src.kills})`);

  if (t.isPlayer) {
    spectate = src && src !== t && src.alive ? src : null;
    setTimeout(() => showEnd(false), 1400);
  } else if (aliveNow === 1 && player.alive) {
    setTimeout(() => showEnd(true), 1200);
  }
}

// ---------- loot pickup ----------
function pickupAuto(e) {
  for (let i = loot.length - 1; i >= 0; i--) {
    const l = loot[i];
    if (d2(e.x, e.y, l.x, l.y) > (e.r + 18) ** 2 || l.cool > 0) continue;
    if (l.type === 'ammo' && e.ammo < 300) { e.ammo = Math.min(300, e.ammo + l.amount); loot.splice(i, 1); if (e.isPlayer) sfx('pick'); }
    else if (l.type === 'med' && e.meds < 5) { e.meds++; loot.splice(i, 1); if (e.isPlayer) sfx('pick'); }
    else if (l.type === 'armor' && e.armor < 100) { e.armor = Math.min(100, e.armor + l.amount); loot.splice(i, 1); if (e.isPlayer) sfx('pick'); }
    else if (l.type === 'scope' && l.amount > e.scope) {
      if (e.scope > 1) loot.push({ x: l.x + rand(-15, 15), y: l.y + rand(-15, 15), type: 'scope', amount: e.scope, cool: 2 });
      e.scope = l.amount; loot.splice(i, 1);
      if (e.isPlayer) { sfx('pick'); announce(`Scope ${e.scope}x terpasang! Klik kanan untuk membidik`); }
    }
    else if (l.type === 'weapon') {
      const empty = e.weapons.indexOf(null);
      if (empty >= 0) {
        e.weapons[empty] = { id: l.id, mag: l.mag }; loot.splice(i, 1);
        if (!curWeapon(e)) e.slot = empty;
        if (e.isPlayer) sfx('pick');
      } else if (!e.isPlayer) {
        // bot: swap worst weapon if this one is better
        const worst = WEAPONS[e.weapons[0].id].tier <= WEAPONS[e.weapons[1].id].tier ? 0 : 1;
        if (WEAPONS[l.id].tier > WEAPONS[e.weapons[worst].id].tier) {
          const old = e.weapons[worst];
          e.weapons[worst] = { id: l.id, mag: l.mag };
          loot[i] = { x: l.x, y: l.y, type: 'weapon', id: old.id, mag: old.mag, cool: 3 };
          e.reloadT = 0;
        }
      }
    }
  }
}
function nearestWeaponLoot(e) {
  let best = null, bd = (e.r + 26) ** 2;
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
  loot.splice(loot.indexOf(l), 1);
  if (old) loot.push({ x: player.x + rand(-10, 10), y: player.y + rand(-10, 10), type: 'weapon', id: old.id, mag: old.mag });
  sfx('pick');
}

// ---------- movement ----------
function collide(e) {
  e.x = clamp(e.x, e.r, WORLD - e.r);
  e.y = clamp(e.y, e.r, WORLD - e.r);
  for (const o of cellAt(e.x, e.y)) {
    if (o.kind === 'circle') {
      const dx = e.x - o.x, dy = e.y - o.y, m = e.r + o.r, dd = dx * dx + dy * dy;
      if (dd < m * m && dd > 0.0001) { const d = Math.sqrt(dd); e.x = o.x + (dx / d) * m; e.y = o.y + (dy / d) * m; }
    } else {
      const cx = clamp(e.x, o.x, o.x + o.w), cy = clamp(e.y, o.y, o.y + o.h);
      const dx = e.x - cx, dy = e.y - cy, dd = dx * dx + dy * dy;
      if (dd < e.r * e.r) {
        if (dd > 0.0001) { const d = Math.sqrt(dd); e.x = cx + (dx / d) * e.r; e.y = cy + (dy / d) * e.r; }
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
  const canSprint = e.wantSprint && e.moving && !e.ads && e.healT <= 0 && e.stamina > 0 && !(e.sprinting === false && e.stamina < 15);
  e.sprinting = canSprint;
  if (e.sprinting) e.stamina = Math.max(0, e.stamina - 22 * dt);
  else e.stamina = Math.min(100, e.stamina + (e.moving ? 9 : 16) * dt);
  const speed = 230 * (e.healT > 0 ? 0.45 : 1) * (e.reloadT > 0 ? 0.85 : 1) * (e.sprinting ? 1.55 : 1) * (e.ads ? 0.6 : 1);
  e.x += mx * speed * dt;
  e.y += my * speed * dt;
  collide(e);
}

// ---------- entity update (shared) ----------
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
const mouse = { x: 0, y: 0, down: false, right: false };
let isTouch = false;
const sticks = { left: null, right: null };
let touchSprint = false, touchAds = false;

function updatePlayer(dt) {
  const p = player;
  let mx = 0, my = 0;
  if (keys.KeyW || keys.ArrowUp) my -= 1;
  if (keys.KeyS || keys.ArrowDown) my += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  let firing = false;
  if (sticks.left) {
    const dx = sticks.left.x - sticks.left.ox, dy = sticks.left.y - sticks.left.oy;
    const l = Math.hypot(dx, dy);
    if (l > 8) { mx = dx / 60; my = dy / 60; }
  }
  if (sticks.right) {
    const dx = sticks.right.x - sticks.right.ox, dy = sticks.right.y - sticks.right.oy;
    const l = Math.hypot(dx, dy);
    if (l > 12) p.angle = Math.atan2(dy, dx);
    firing = l > 35;
  } else if (!isTouch) {
    const wx = cam.x + (mouse.x - W / 2) / cam.zoom, wy = cam.y + (mouse.y - H / 2) / cam.zoom;
    p.angle = Math.atan2(wy - p.y, wx - p.x);
    firing = mouse.down;
  }
  p.ads = (mouse.right || touchAds) && p.healT <= 0;
  p.wantSprint = (keys.ShiftLeft || keys.ShiftRight || touchSprint) && !firing;
  move(p, mx, my, dt);
  if (firing) tryShoot(p);
}

// ---------- bot AI ----------
function botThink(b) {
  // choose target
  let best = null, bd = Infinity;
  for (const e of entities) {
    if (!e.alive || e === b) continue;
    let range = diff.detect * (1 + (b.scope - 1) * 0.07) * (e.inBush ? 0.45 : 1);
    if (gameTime < 20) range = Math.min(range, 260); // early looting phase: bots are less aggressive
    if (e === b.alert && b.alertT > 0) range = Math.max(range, 1100);
    const d = d2(b.x, b.y, e.x, e.y);
    if (d < range * range && d < bd && los(b.x, b.y, e.x, e.y)) { bd = d; best = e; }
  }
  if (best !== b.target) { b.target = best; b.react = diff.react * rand(0.7, 1.3); }

  // loot goal (when calm)
  b.lootGoal = null;
  if (!b.target) {
    let lbd = 450 * 450;
    for (const l of loot) {
      const d = d2(b.x, b.y, l.x, l.y);
      if (d > lbd) continue;
      let want = false;
      if (l.type === 'weapon') {
        if (l.cool > 0) want = false;
        else if (b.weapons.includes(null)) want = true;
        else want = WEAPONS[l.id].tier > Math.min(WEAPONS[b.weapons[0].id].tier, WEAPONS[b.weapons[1].id].tier);
      } else if (l.type === 'ammo') want = b.ammo < 120;
      else if (l.type === 'med') want = b.meds < 3;
      else if (l.type === 'armor') want = b.armor < 70;
      else if (l.type === 'scope') want = l.amount > b.scope && !(l.cool > 0);
      if (want && !outsideZoneAt(l.x, l.y, -40)) { lbd = d; b.lootGoal = l; }
    }
  }
}
function outsideZoneAt(x, y, margin) {
  return d2(x, y, zone.x, zone.y) > (zone.r + margin) * (zone.r + margin);
}
function safeTarget() {
  // where bots want to be: inside the next circle once it's known
  if (zone.stage === 'done') return { x: zone.x, y: zone.y, r: Math.max(zone.r, 1) };
  return { x: zone.toX, y: zone.toY, r: zone.toR };
}
function updateBot(b, dt) {
  b.thinkT -= dt;
  b.alertT -= dt;
  b.strafeT -= dt;
  b.wanderT -= dt;
  if (b.thinkT <= 0) { b.thinkT = rand(0.15, 0.3); botThink(b); }
  if (b.target && !b.target.alive) b.target = null;

  let mx = 0, my = 0;
  let wantAngle = b.angle;
  b.ads = false; b.wantSprint = false;
  const safe = safeTarget();
  const distSafe = Math.hypot(b.x - safe.x, b.y - safe.y);
  const needZone = outsideZoneAt(b.x, b.y, -50) || (zone.stage === 'shrink' && distSafe > safe.r * 0.85) || (zone.stage === 'wait' && zone.t < 12 && distSafe > safe.r * 0.85);

  // pick a working weapon
  let w = curWeapon(b);
  if ((!w || (w.mag <= 0 && b.ammo <= 0)) && b.weapons[1 - b.slot] && b.weapons[1 - b.slot].mag > 0) { switchSlot(b, 1 - b.slot); w = curWeapon(b); }

  if (b.target) {
    const t = b.target;
    const dx = t.x - b.x, dy = t.y - b.y, dist = Math.hypot(dx, dy);
    const D = w ? WEAPONS[w.id] : null;
    const err = diff.aimErr * (t.moving ? 1.3 : 1) * (dist > 500 ? 1.3 : 1);
    if (!b.aimNoiseT || b.aimNoiseT <= 0) { b.aimNoise = rand(-err, err); b.aimNoiseT = rand(0.2, 0.5); }
    b.aimNoiseT -= dt;
    // simple lead
    const lead = D ? dist / D.speed : 0;
    const tvx = t.vx || 0, tvy = t.vy || 0;
    wantAngle = Math.atan2(dy + tvy * lead * 0.6, dx + tvx * lead * 0.6) + b.aimNoise;
    if (b.strafeT <= 0) { b.strafe = Math.random() < 0.5 ? -1 : 1; b.strafeT = rand(0.8, 2); }
    const nx = dx / (dist || 1), ny = dy / (dist || 1);
    if (!D || (w.mag <= 0 && b.ammo <= 0)) {
      mx = -nx; my = -ny; // run away
      wantAngle = Math.atan2(-ny, -nx);
      b.wantSprint = true;
    } else {
      const pref = D.range * (D.id === 'shotgun' ? 0.35 : 0.5);
      const radial = dist > pref + 60 ? 0.8 : dist < pref - 60 ? -0.7 : 0;
      mx = -ny * b.strafe * 0.8 + nx * radial;
      my = nx * b.strafe * 0.8 + ny * radial;
      if (b.hp < 35 && b.meds > 0 && dist > 500) { mx = -nx; my = -ny; b.wantSprint = true; }
      else if (dist > 450 && b.scope > 1) { b.ads = true; mx *= 0.5; my *= 0.5; }
      b.react -= dt;
      if (b.react <= 0 && dist < D.range * 1.05 && Math.abs(angDiff(b.angle, wantAngle)) < 0.3) tryShoot(b);
    }
  } else {
    if (b.hp < 70 && b.meds > 0 && b.healT <= 0 && !needZone) startHeal(b);
    if (w && w.mag < WEAPONS[w.id].mag * 0.5) startReload(b);
    let gx, gy;
    if (needZone) { gx = safe.x; gy = safe.y; b.wantSprint = outsideZone(b) || zone.stage === 'shrink'; }
    else if (b.lootGoal && loot.includes(b.lootGoal)) { gx = b.lootGoal.x; gy = b.lootGoal.y; }
    else {
      if (!b.wander || b.wanderT <= 0 || d2(b.x, b.y, b.wander.x, b.wander.y) < 60 * 60) {
        const zr = zone.stage === 'done' ? zone.r : Math.min(zone.r, safe.r + 200);
        const cx = zone.stage === 'done' ? zone.x : safe.x, cy = zone.stage === 'done' ? zone.y : safe.y;
        const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * zr * 0.8;
        b.wander = { x: clamp(cx + Math.cos(a) * r, 80, WORLD - 80), y: clamp(cy + Math.sin(a) * r, 80, WORLD - 80) };
        b.wanderT = rand(6, 12);
      }
      gx = b.wander.x; gy = b.wander.y;
    }
    const dx = gx - b.x, dy = gy - b.y, l = Math.hypot(dx, dy);
    if (l > 10) { mx = dx / l; my = dy / l; }
    if (b.healT > 0) { mx *= 0.3; my *= 0.3; }
    if (mx || my) wantAngle = Math.atan2(my, mx);
    if (b.alert && b.alertT > 0 && b.alert.alive) wantAngle = Math.atan2(b.alert.y - b.y, b.alert.x - b.x);
  }

  // unstick
  b.stuckT += dt;
  if (b.stuckT > 0.5) {
    const moved = Math.hypot(b.x - b.lastX, b.y - b.lastY);
    if ((mx || my) && moved < 12 && b.unstickT <= 0) {
      b.unstickT = rand(0.4, 0.9);
      b.unstickAng = Math.atan2(my, mx) + (Math.random() < 0.5 ? 1 : -1) * rand(Math.PI / 2, Math.PI * 0.9);
    }
    b.lastX = b.x; b.lastY = b.y; b.stuckT = 0;
  }
  if (b.unstickT > 0) { b.unstickT -= dt; mx = Math.cos(b.unstickAng); my = Math.sin(b.unstickAng); }

  // rotate toward desired angle
  const da = angDiff(b.angle, wantAngle);
  const maxTurn = diff.turn * dt;
  b.angle += clamp(da, -maxTurn, maxTurn);

  const ox = b.x, oy = b.y;
  move(b, mx, my, dt);
  b.vx = (b.x - ox) / dt; b.vy = (b.y - oy) / dt;
}

// ---------- bullets & particles ----------
function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bl = bullets[i];
    bl.px = bl.x; bl.py = bl.y;
    const stepLen = Math.hypot(bl.vx, bl.vy) * dt;
    const steps = Math.max(1, Math.ceil(stepLen / 10));
    let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      bl.x += (bl.vx * dt) / steps;
      bl.y += (bl.vy * dt) / steps;
      if (pointBlocked(bl.x, bl.y)) {
        dead = true;
        for (let k = 0; k < 3; k++) particles.push({ x: bl.x, y: bl.y, vx: rand(-90, 90), vy: rand(-90, 90), life: rand(0.1, 0.25), color: '#ffe9a8', size: 2 });
        break;
      }
      for (const e of entities) {
        if (!e.alive || e === bl.owner) continue;
        if (d2(bl.x, bl.y, e.x, e.y) < (e.r + 3) ** 2) {
          damage(e, bl.dmg, bl.owner);
          if (bl.owner && bl.owner.isPlayer) { hitMarker = 0.15; sfx('hit'); }
          for (let k = 0; k < 4; k++) particles.push({ x: bl.x, y: bl.y, vx: rand(-120, 120), vy: rand(-120, 120), life: rand(0.2, 0.4), color: '#c22', size: 3 });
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
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

// ---------- announcements ----------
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
  if (!actx || muted) return;
  if (sndBudget > 25) return;
  sndBudget++;
  const listener = player.alive ? player : (spectate && spectate.alive ? spectate : player);
  let vol = 1;
  if (x !== undefined) {
    const d = Math.hypot(x - listener.x, y - listener.y);
    vol = clamp(1 - d / 1400, 0, 1);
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
    const dur = type === 'death' ? 0.35 : big ? 0.28 : 0.1;
    g.gain.setValueAtTime(0.35 * vol * (big ? 1.3 : 1), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.start(t); src.stop(t + dur);
  } else {
    const o = actx.createOscillator();
    o.type = type === 'hit' ? 'square' : 'triangle';
    const freq = type === 'hit' ? 900 : type === 'pick' ? 660 : 300;
    o.frequency.setValueAtTime(freq, t);
    if (type === 'pick') o.frequency.linearRampToValueAtTime(990, t + 0.08);
    o.connect(g);
    g.gain.setValueAtTime(type === 'hit' ? 0.05 : 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.start(t); o.stop(t + 0.1);
  }
}

// ---------- game flow ----------
function startGame() {
  initAudio();
  if (actx && actx.state === 'suspended') actx.resume();
  diff = DIFFS[selectedDiff];
  const name = ($('#nameInput').value || 'Pemain').trim().slice(0, 14) || 'Pemain';
  try { localStorage.setItem('zt_name', name); } catch (e) {}
  bullets = []; particles = []; feed = []; announces = [];
  generateMap();
  spawnAll(name);
  initZone();
  gameTime = 0; spectate = null; hitMarker = 0; playerRank = 0; cam.view = 1;
  touchSprint = touchAds = false; document.querySelectorAll('#touchButtons button').forEach((x) => x.classList.remove('on'));
  cam.x = player.x; cam.y = player.y;
  state = 'play';
  $('#menu').classList.add('hidden');
  $('#end').classList.add('hidden');
  $('#touchButtons').classList.toggle('hidden', !isTouch);
  announce(`${entities.length} pemain diterjunkan. Cari senjata!`);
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
  sticks.left = sticks.right = null;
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
  cam.shake *= 0.85;
}

// ---------- rendering ----------
function focusEntity() {
  if (player.alive) return player;
  if (spectate && spectate.alive) return spectate;
  const alive = entities.filter((e) => e.alive);
  spectate = alive.length ? alive[0] : null;
  return spectate || player;
}
function render() {
  const f = focusEntity();
  const baseZoom = clamp(Math.min(W, H) / 820, 0.48, 1.25);
  const view = player.alive && player.ads ? SCOPE_VIEW[player.scope] : 1;
  cam.view += (view - cam.view) * 0.12;
  cam.zoom = baseZoom / cam.view;
  let tx = f ? f.x : cam.x, ty = f ? f.y : cam.y;
  if (f && f.isPlayer && cam.view > 1.02) {
    const look = (cam.view - 1) * Math.min(W, H) * 0.35 / cam.zoom * 0.6;
    tx += Math.cos(f.angle) * look; ty += Math.sin(f.angle) * look;
  }
  cam.x += (tx - cam.x) * 0.2; cam.y += (ty - cam.y) * 0.2;
  const sx = (Math.random() - 0.5) * cam.shake, sy = (Math.random() - 0.5) * cam.shake;
  const z = cam.zoom * DPR;
  const ox = W / 2 - cam.x * cam.zoom + sx, oy = H / 2 - cam.y * cam.zoom + sy;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#2b3a22';
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(z, 0, 0, z, ox * DPR, oy * DPR);

  const vx0 = cam.x - W / 2 / cam.zoom - 60, vy0 = cam.y - H / 2 / cam.zoom - 60;
  const vx1 = cam.x + W / 2 / cam.zoom + 60, vy1 = cam.y + H / 2 / cam.zoom + 60;
  const inView = (x, y, r) => x + r > vx0 && x - r < vx1 && y + r > vy0 && y - r < vy1;

  // ground
  ctx.fillStyle = '#5d8c3e';
  ctx.fillRect(0, 0, WORLD, WORLD);
  ctx.strokeStyle = 'rgba(0,0,0,0.07)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = Math.max(0, Math.floor(vx0 / 100) * 100); x <= Math.min(WORLD, vx1); x += 100) { ctx.moveTo(x, Math.max(0, vy0)); ctx.lineTo(x, Math.min(WORLD, vy1)); }
  for (let y = Math.max(0, Math.floor(vy0 / 100) * 100); y <= Math.min(WORLD, vy1); y += 100) { ctx.moveTo(Math.max(0, vx0), y); ctx.lineTo(Math.min(WORLD, vx1), y); }
  ctx.stroke();

  // building floors
  for (const b of buildings) {
    if (!inView(b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h))) continue;
    ctx.fillStyle = '#9b8566';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = b.x + 30; x < b.x + b.w; x += 30) { ctx.moveTo(x, b.y); ctx.lineTo(x, b.y + b.h); }
    ctx.stroke();
  }

  // loot
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const l of loot) {
    if (!inView(l.x, l.y, 30)) continue;
    drawLoot(l);
  }

  // obstacles (rects + rocks)
  for (const o of obstacles) {
    if (o.kind === 'rect') {
      if (!inView(o.x + o.w / 2, o.y + o.h / 2, Math.max(o.w, o.h))) continue;
      if (o.type === 'wall') { ctx.fillStyle = '#5a4a3a'; ctx.fillRect(o.x, o.y, o.w, o.h); }
      else {
        ctx.fillStyle = '#a0703a'; ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 4; ctx.strokeRect(o.x + 2, o.y + 2, o.w - 4, o.h - 4);
      }
    } else if (o.type === 'rock') {
      if (!inView(o.x, o.y, o.r)) continue;
      ctx.fillStyle = '#7d8087'; circle(o.x, o.y, o.r); ctx.fill();
      ctx.fillStyle = '#979aa1'; circle(o.x - o.r * 0.25, o.y - o.r * 0.25, o.r * 0.55); ctx.fill();
    }
  }

  // particles
  for (const p of particles) {
    if (!inView(p.x, p.y, 5)) continue;
    ctx.globalAlpha = clamp(p.life * 3, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // entities
  for (const e of entities) {
    if (!e.alive || !inView(e.x, e.y, 40)) continue;
    drawEntity(e);
  }

  // bullets
  ctx.lineCap = 'round';
  for (const b of bullets) {
    if (!inView(b.x, b.y, 40)) continue;
    ctx.strokeStyle = b.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.018, b.y - b.vy * 0.018); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  // trees canopy & bushes on top
  for (const o of obstacles) {
    if (o.type !== 'tree' || !inView(o.x, o.y, o.r * 2)) continue;
    ctx.fillStyle = '#5a3d22'; circle(o.x, o.y, o.r); ctx.fill();
    ctx.fillStyle = 'rgba(38,92,40,0.92)'; circle(o.x, o.y, o.r * 1.9); ctx.fill();
    ctx.fillStyle = 'rgba(60,120,55,0.9)'; circle(o.x - o.r * 0.4, o.y - o.r * 0.4, o.r * 1.1); ctx.fill();
  }
  for (const b of bushes) {
    if (!inView(b.x, b.y, b.r)) continue;
    const meInside = f && f.alive && d2(f.x, f.y, b.x, b.y) < b.r * b.r;
    ctx.fillStyle = meInside ? 'rgba(52,120,48,0.5)' : 'rgba(52,120,48,0.95)';
    circle(b.x, b.y, b.r); ctx.fill();
    ctx.fillStyle = meInside ? 'rgba(80,150,70,0.4)' : 'rgba(80,150,70,0.9)';
    circle(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.55); ctx.fill();
  }

  // names & bars above entities
  ctx.font = 'bold 12px system-ui, sans-serif';
  for (const e of entities) {
    if (!e.alive || !inView(e.x, e.y, 40)) continue;
    if (e.inBush && !e.isPlayer && e !== f) continue;
    ctx.fillStyle = e.isPlayer ? '#ffe36b' : 'rgba(255,255,255,0.85)';
    ctx.fillText(e.name, e.x, e.y - e.r - 18);
    if (!e.isPlayer || e.hp < 100) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(e.x - 20, e.y - e.r - 10, 40, 5);
      ctx.fillStyle = e.hp > 50 ? '#5fd35f' : e.hp > 25 ? '#e6c23a' : '#e64a3a';
      ctx.fillRect(e.x - 20, e.y - e.r - 10, 40 * (e.hp / 100), 5);
    }
    if (e.reloadT > 0 || e.healT > 0) {
      const total = e.healT > 0 ? 2.5 : WEAPONS[curWeapon(e).id].reload;
      const left = e.healT > 0 ? e.healT : e.reloadT;
      ctx.strokeStyle = e.healT > 0 ? '#6fe36f' : '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - left / total)); ctx.stroke();
    }
  }

  // zone overlay
  ctx.beginPath();
  ctx.rect(vx0 - 200, vy0 - 200, vx1 - vx0 + 400, vy1 - vy0 + 400);
  ctx.arc(zone.x, zone.y, Math.max(zone.r, 0.1), 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(70, 40, 200, 0.33)';
  ctx.fill('evenodd');
  ctx.strokeStyle = '#7d6bff'; ctx.lineWidth = 6;
  circle(zone.x, zone.y, Math.max(zone.r, 0.1)); ctx.stroke();
  if (zone.stage !== 'done') {
    ctx.setLineDash([20, 14]); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
    circle(zone.toX, zone.toY, Math.max(zone.toR, 0.1)); ctx.stroke(); ctx.setLineDash([]);
  }
  // map border
  ctx.strokeStyle = '#1b2414'; ctx.lineWidth = 12; ctx.strokeRect(-6, -6, WORLD + 12, WORLD + 12);

  // HUD
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawHUD(f);
}
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function drawLoot(l) {
  let color, label, short;
  if (l.type === 'weapon') { color = WEAPONS[l.id].color; label = WEAPONS[l.id].name; short = label[0]; }
  else if (l.type === 'ammo') { color = '#e6c23a'; label = `Peluru ${l.amount}`; short = '•'; }
  else if (l.type === 'med') { color = '#ff5d5d'; label = 'Medkit'; short = '+'; }
  else if (l.type === 'scope') { color = '#d48bff'; label = `Scope ${l.amount}x`; short = l.amount + 'x'; }
  else { color = '#5db4ff'; label = `Rompi +${l.amount}`; short = 'R'; }
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; circle(l.x + 2, l.y + 3, 14); ctx.fill();
  ctx.fillStyle = '#1c2230'; circle(l.x, l.y, 14); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = color; ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(short, l.x, l.y + 1);
  if (player.alive && d2(player.x, player.y, l.x, l.y) < 160 * 160) {
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(label, l.x, l.y + 24);
  }
}
function drawEntity(e) {
  const hidden = e.inBush && !e.isPlayer && e !== spectate;
  ctx.globalAlpha = hidden ? 0.25 : 1;
  const w = curWeapon(e);
  // gun
  if (w) {
    const D = WEAPONS[w.id];
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.angle);
    ctx.fillStyle = '#222'; ctx.fillRect(e.r - 6, -4, D.len + 6, 8);
    ctx.fillStyle = D.color; ctx.fillRect(e.r - 6, -2, 8, 4);
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; circle(e.x + 3, e.y + 4, e.r); ctx.fill();
  ctx.fillStyle = e.hitT > 0 ? '#fff' : e.color; circle(e.x, e.y, e.r); ctx.fill();
  if (e.armor > 0) { ctx.strokeStyle = '#5db4ff'; ctx.lineWidth = 3; ctx.stroke(); }
  else { ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2; ctx.stroke(); }
  // hands
  ctx.fillStyle = '#f0c8a0';
  const ha = e.angle;
  circle(e.x + Math.cos(ha + 0.6) * e.r, e.y + Math.sin(ha + 0.6) * e.r, 5); ctx.fill();
  circle(e.x + Math.cos(ha - 0.6) * e.r, e.y + Math.sin(ha - 0.6) * e.r, 5); ctx.fill();
  ctx.globalAlpha = 1;
}
function drawHUD(f) {
  const small = Math.min(W, H) < 600;
  if (player.alive && player.ads && cam.view > 1.1) {
    const R = Math.min(W, H) * 0.62;
    const g = ctx.createRadialGradient(W / 2, H / 2, R * 0.75, W / 2, H / 2, R * 1.25);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(player.scope > 1 ? `SCOPE ${player.scope}x` : 'BIDIK', W / 2, 26);
  }
  ctx.textBaseline = 'middle';
  // top-left info
  const alive = entities.filter((e) => e.alive).length;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(10, 10, 210, 74, 8); ctx.fill();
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
    ctx.fillText('Kamu di luar zona! Segera masuk ke lingkaran', W / 2, 110);
  }

  // minimap
  const m = small ? 120 : 180;
  const mx = W - m - 12, my = 12, s = m / WORLD;
  ctx.fillStyle = 'rgba(40,60,30,0.85)'; ctx.fillRect(mx, my, m, m);
  ctx.fillStyle = 'rgba(150,130,100,0.8)';
  for (const b of buildings) ctx.fillRect(mx + b.x * s, my + b.y * s, Math.max(2, b.w * s), Math.max(2, b.h * s));
  ctx.save(); ctx.beginPath(); ctx.rect(mx, my, m, m); ctx.clip();
  ctx.beginPath(); ctx.rect(mx, my, m, m); ctx.arc(mx + zone.x * s, my + zone.y * s, Math.max(zone.r * s, 0.1), 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(70,40,200,0.45)'; ctx.fill('evenodd');
  ctx.strokeStyle = '#9d8fff'; ctx.lineWidth = 1.5; circle(mx + zone.x * s, my + zone.y * s, Math.max(zone.r * s, 0.1)); ctx.stroke();
  if (zone.stage !== 'done') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; circle(mx + zone.toX * s, my + zone.toY * s, Math.max(zone.toR * s, 0.1)); ctx.stroke(); }
  ctx.restore();
  if (f) { ctx.fillStyle = f.isPlayer ? '#ffd23f' : '#fff'; circle(mx + f.x * s, my + f.y * s, 3.5); ctx.fill(); }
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
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = '#000'; ctx.fillText(a.text, W / 2 + 2, H * 0.28 + i * 34 + 2);
    ctx.fillStyle = '#ffd23f'; ctx.fillText(a.text, W / 2, H * 0.28 + i * 34);
  });
  ctx.globalAlpha = 1;

  if (!player.alive) {
    if (f && f !== player) {
      ctx.font = '16px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(`Menonton: ${f.name}`, W / 2, H - 40);
    }
    return;
  }

  // bottom HUD: bars
  const bw = Math.min(320, W - 40), bx = W / 2 - bw / 2;
  const by = H - (isTouch ? 60 : 70);
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(bx - 8, by - 44, bw + 16, 70, 8); ctx.fill();
  // stamina
  ctx.fillStyle = '#332'; ctx.fillRect(bx, by - 36, bw, 5);
  ctx.fillStyle = player.sprinting ? '#ffe066' : '#bfa64a'; ctx.fillRect(bx, by - 36, bw * (player.stamina / 100), 5);
  // armor
  ctx.fillStyle = '#223'; ctx.fillRect(bx, by - 28, bw, 8);
  ctx.fillStyle = '#5db4ff'; ctx.fillRect(bx, by - 28, bw * (player.armor / 100), 8);
  // hp
  ctx.fillStyle = '#322'; ctx.fillRect(bx, by - 16, bw, 16);
  ctx.fillStyle = player.hp > 50 ? '#5fd35f' : player.hp > 25 ? '#e6c23a' : '#e64a3a';
  ctx.fillRect(bx, by - 16, bw * (player.hp / 100), 16);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(player.hp)} HP`, W / 2, by - 8);
  // weapon slots
  ctx.font = '13px system-ui, sans-serif';
  for (let i = 0; i < 2; i++) {
    const w = player.weapons[i];
    const sx = bx + i * (bw / 2), sw = bw / 2 - 4;
    ctx.fillStyle = i === player.slot ? 'rgba(255,210,63,0.25)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(sx, by + 4, sw, 18);
    ctx.fillStyle = i === player.slot ? '#ffd23f' : '#bbb';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${w ? WEAPONS[w.id].name : '—'}`, sx + 4, by + 13);
    if (w) { ctx.textAlign = 'right'; ctx.fillText(`${w.mag}`, sx + sw - 4, by + 13); }
  }
  ctx.textAlign = 'left'; ctx.fillStyle = '#e6c23a';
  ctx.fillText(`Peluru: ${player.ammo}`, bx + bw + 16, by - 8);
  ctx.fillStyle = '#ff7a7a';
  ctx.fillText(`Medkit: ${player.meds}  [Q]`, bx + bw + 16, by + 13);
  ctx.fillStyle = '#d48bff';
  ctx.fillText(`Scope: ${player.scope > 1 ? player.scope + 'x' : '—'}`, bx + bw + 16, by - 30);

  // pickup prompt
  const near = nearestWeaponLoot(player);
  if (near) {
    ctx.textAlign = 'center'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillStyle = '#fff';
    const verb = player.weapons.includes(null) ? 'Ambil' : 'Tukar dengan';
    ctx.fillText(`${isTouch ? '' : '[E] '}${verb} ${WEAPONS[near.id].name}`, W / 2, by - 56);
  }
  const cw = curWeapon(player);
  if (cw && cw.mag === 0 && player.ammo === 0 && player.reloadT <= 0) {
    ctx.textAlign = 'center'; ctx.fillStyle = '#ff9b6b'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('Peluru habis! Cari kotak peluru', W / 2, by - 76);
  }

  // crosshair (desktop) & hit marker
  if (!isTouch) {
    ctx.strokeStyle = player.ads ? '#ff5050' : '#fff'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mouse.x - 10, mouse.y); ctx.lineTo(mouse.x - 4, mouse.y);
    ctx.moveTo(mouse.x + 4, mouse.y); ctx.lineTo(mouse.x + 10, mouse.y);
    ctx.moveTo(mouse.x, mouse.y - 10); ctx.lineTo(mouse.x, mouse.y - 4);
    ctx.moveTo(mouse.x, mouse.y + 4); ctx.lineTo(mouse.x, mouse.y + 10);
    ctx.stroke();
  }
  if (hitMarker > 0) {
    const hx = isTouch ? W / 2 : mouse.x, hy = isTouch ? H / 2 : mouse.y;
    ctx.strokeStyle = '#ff4040'; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(hx - 12, hy - 12); ctx.lineTo(hx - 6, hy - 6); ctx.moveTo(hx + 12, hy - 12); ctx.lineTo(hx + 6, hy - 6);
    ctx.moveTo(hx - 12, hy + 12); ctx.lineTo(hx - 6, hy + 6); ctx.moveTo(hx + 12, hy + 12); ctx.lineTo(hx + 6, hy + 6);
    ctx.stroke();
  }

  // touch sticks
  if (isTouch) {
    for (const k of ['left', 'right']) {
      const st = sticks[k];
      if (!st) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; circle(st.ox, st.oy, 60); ctx.fill();
      const dx = st.x - st.ox, dy = st.y - st.oy, l = Math.hypot(dx, dy), c = Math.min(l, 60) / (l || 1);
      ctx.fillStyle = k === 'right' && l > 35 ? 'rgba(255,90,90,0.6)' : 'rgba(255,255,255,0.4)';
      circle(st.ox + dx * c, st.oy + dy * c, 26); ctx.fill();
    }
  }
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ---------- main loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state !== 'menu' && entities) {
    update(dt);
    render();
  } else drawMenuBackground(now);
  requestAnimationFrame(loop);
}
function drawMenuBackground(now) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#4f7a35'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 2;
  const off = (now / 40) % 100;
  ctx.beginPath();
  for (let x = -off; x < W; x += 100) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = -off; y < H; y += 100) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  ctx.fillStyle = 'rgba(70,40,200,0.3)';
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(W / 2, H / 2, Math.min(W, H) * (0.45 + 0.05 * Math.sin(now / 900)), 0, Math.PI * 2, true); ctx.fill('evenodd');
}
requestAnimationFrame(loop);

// ---------- input ----------
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (state !== 'play' || !player.alive) return;
  if (e.code === 'KeyR') startReload(player);
  if (e.code === 'KeyE') playerSwapWeapon();
  if (e.code === 'KeyQ') startHeal(player);
  if (e.code === 'Digit1') switchSlot(player, 0);
  if (e.code === 'Digit2') switchSlot(player, 1);
  if (e.code === 'KeyM') muted = !muted;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; mouse.right = false; });
canvas.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('mousedown', (e) => { if (e.button === 0) mouse.down = true; if (e.button === 2) mouse.right = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; if (e.button === 2) mouse.right = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  if (state === 'play' && player.alive) switchSlot(player, 1 - player.slot);
}, { passive: true });

// touch
function enableTouch() {
  if (isTouch) return;
  isTouch = true;
  canvas.style.cursor = 'default';
  if (state === 'play') $('#touchButtons').classList.remove('hidden');
}
canvas.addEventListener('touchstart', (e) => {
  enableTouch();
  e.preventDefault();
  for (const t of e.changedTouches) {
    const side = t.clientX < W / 2 ? 'left' : 'right';
    if (!sticks[side]) sticks[side] = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY };
  }
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) for (const k of ['left', 'right']) if (sticks[k] && sticks[k].id === t.identifier) { sticks[k].x = t.clientX; sticks[k].y = t.clientY; }
}, { passive: false });
function touchEnd(e) {
  for (const t of e.changedTouches) for (const k of ['left', 'right']) if (sticks[k] && sticks[k].id === t.identifier) sticks[k] = null;
}
canvas.addEventListener('touchend', touchEnd);
canvas.addEventListener('touchcancel', touchEnd);
for (const btn of document.querySelectorAll('#touchButtons button')) {
  btn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (state !== 'play' || !player.alive) return;
    const act = btn.dataset.act;
    if (act === 'pickup') playerSwapWeapon();
    else if (act === 'reload') startReload(player);
    else if (act === 'heal') startHeal(player);
    else if (act === 'swap') switchSlot(player, 1 - player.slot);
    else if (act === 'sprint') { touchSprint = !touchSprint; btn.classList.toggle('on', touchSprint); }
    else if (act === 'scope') { touchAds = !touchAds; btn.classList.toggle('on', touchAds); }
  }, { passive: false });
}
if ('ontouchstart' in window && matchMedia('(pointer: coarse)').matches) enableTouch();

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
