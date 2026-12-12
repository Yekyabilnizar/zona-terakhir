'use strict';
// ---------- terrain: heightmap with hills, valleys and flat pads for roads/buildings ----------
const HM_STEP = 2.5, HM_N = Math.round(WORLD / HM_STEP) + 1;
const ROAD_H = 0.5;
let HM = null, hillList = [], terrPh = [0, 0, 0, 0];
const smooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// exact height of the rendered ground (same triangulation as the PlaneGeometry)
function hAt(x, y) {
  if (!HM) return 0;
  const fx = clamp(x / HM_STEP, 0, HM_N - 1.0001), fy = clamp(y / HM_STEP, 0, HM_N - 1.0001);
  const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
  const i = iy * HM_N + ix;
  const A = HM[i], D = HM[i + 1], B = HM[i + HM_N], C = HM[i + HM_N + 1];
  if (tx + ty <= 1) return A + (D - A) * tx + (B - A) * ty;
  return C + (B - C) * (1 - tx) + (D - C) * (1 - ty);
}
// feet height of an entity (ground + jump)
function gH(e) { return hAt(e.x, e.y) + (e.jy || 0); }
// slope (rise per metre) along a unit direction
function slopeAlong(x, y, dx, dy) { return (hAt(x + dx * 0.8, y + dy * 0.8) - hAt(x - dx * 0.8, y - dy * 0.8)) / 1.6; }
function rawHeight(x, y) {
  let h = 1.3 + 1.1 * Math.sin(x * 0.029 + terrPh[0]) * Math.sin(y * 0.025 + terrPh[1]) + 0.4 * Math.sin(x * 0.087 + terrPh[2]) * Math.cos(y * 0.079 + terrPh[3]);
  for (const k of hillList) {
    const dx = x - k.x, dy = y - k.y;
    const u = (dx * k.c + dy * k.s) / k.rx, v = (-dx * k.s + dy * k.c) / k.ry;
    const q = u * u + v * v;
    if (q < 9) h += k.h * Math.exp(-q);
  }
  return h;
}
function distRect(x, y, rx, ry, rw, rh) {
  const dx = Math.max(rx - x, 0, x - (rx + rw)), dy = Math.max(ry - y, 0, y - (ry + rh));
  return Math.hypot(dx, dy);
}
function roadDist(x, y) { let d = 1e9; for (const r of roads) d = Math.min(d, distRect(x, y, r.x, r.y, r.w, r.h)); return d; }
function baseHeight(x, y) { return lerp(ROAD_H, rawHeight(x, y), smooth01(1.2, 20, roadDist(x, y))); }
function makeHills() {
  terrPh = [rand(0, 6.3), rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)];
  hillList = [];
  let tries = 0;
  while (hillList.length < 13 && tries++ < 400) {
    const x = rand(25, WORLD - 25), y = rand(25, WORLD - 25);
    if (roadDist(x, y) < 26) continue;
    if (hillList.some((k) => d2(k.x, k.y, x, y) < 55 * 55)) continue;
    const big = hillList.length < 5;
    const rx = big ? rand(40, 70) : rand(22, 42), a = rand(0, Math.PI);
    hillList.push({ x, y, h: big ? rand(14, 26) : rand(5, 12), rx, ry: rx * rand(0.55, 1), c: Math.cos(a), s: Math.sin(a) });
  }
}
function buildHeightmap() {
  for (const b of buildings) b.gz = baseHeight(b.x + b.w / 2, b.y + b.h / 2);
  HM = new Float32Array(HM_N * HM_N);
  for (let iy = 0; iy < HM_N; iy++) for (let ix = 0; ix < HM_N; ix++) {
    const x = ix * HM_STEP, y = iy * HM_STEP;
    let h = baseHeight(x, y);
    let bw = 0, bz = 0;
    for (const b of buildings) {
      const w = 1 - smooth01(1.5, 14, distRect(x, y, b.x, b.y, b.w, b.h));
      if (w > bw) { bw = w; bz = b.gz; }
    }
    h = lerp(h, bz, bw);
    const edge = Math.min(x, y, WORLD - x, WORLD - y);
    h = lerp(-0.2, h, smooth01(2, 30, edge));
    HM[iy * HM_N + ix] = h;
  }
}
// rebuild the ground mesh from the heightmap, coloured by height / slope
function buildGroundMesh() {
  const seg = HM_N - 1;
  const geo = new T.PlaneGeometry(WORLD, WORLD, seg, seg);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const cLow = new T.Color(0x9cae74), cMid = new T.Color(0xb0ad7c), cHigh = new T.Color(0xa49a76), cRock = new T.Color(0x8c8478), cDirt = new T.Color(0x9e8c6c), tmp = new T.Color();
  for (let iy = 0; iy < HM_N; iy++) for (let ix = 0; ix < HM_N; ix++) {
    const i = iy * HM_N + ix, h = HM[i];
    pos.setZ(i, h);
    const x = ix * HM_STEP, y = iy * HM_STEP;
    const gx = (HM[iy * HM_N + Math.min(seg, ix + 1)] - HM[iy * HM_N + Math.max(0, ix - 1)]) / (2 * HM_STEP);
    const gy = (HM[Math.min(seg, iy + 1) * HM_N + ix] - HM[Math.max(0, iy - 1) * HM_N + ix]) / (2 * HM_STEP);
    const sl = Math.hypot(gx, gy);
    tmp.copy(cLow).lerp(cMid, smooth01(3, 12, h)).lerp(cHigh, smooth01(14, 26, h));
    tmp.lerp(cRock, smooth01(0.35, 0.8, sl));
    let nearB = 1e9;
    for (const b of buildings) nearB = Math.min(nearB, distRect(x, y, b.x, b.y, b.w, b.h));
    tmp.lerp(cDirt, (1 - smooth01(0, 5, nearB)) * 0.7);
    const n = Math.sin(x * 0.031) * Math.cos(y * 0.027) + Math.sin(x * 0.011 + y * 0.017) * 0.8 + Math.sin(x * 0.07 - y * 0.05) * 0.3;
    const k = 0.9 + n * 0.06;
    cols[i * 3] = tmp.r * k; cols[i * 3 + 1] = tmp.g * k; cols[i * 3 + 2] = tmp.b * k;
  }
  geo.setAttribute('color', new T.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  ground.geometry.dispose();
  ground.geometry = geo;
  buildContourMap();
}
// minimap background: hillshade + contour lines, drawn once per round
let contourCanvas = null;
function buildContourMap() {
  const S = 512;
  if (!contourCanvas) { contourCanvas = document.createElement('canvas'); contourCanvas.width = contourCanvas.height = S; }
  const g = contourCanvas.getContext('2d');
  const img = g.createImageData(S, S), d = img.data;
  const k = WORLD / S;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const x = (px + 0.5) * k, y = (py + 0.5) * k;
    const h = hAt(x, y);
    const shade = clamp(0.8 + (hAt(x - 1.5, y - 1.5) - hAt(x + 1.5, y + 1.5)) * 0.35, 0.45, 1.25);
    let r = 92, gg = 128, b = 70;
    const t = smooth01(2, 24, h);
    r += t * 60; gg += t * 30; b += t * 30;
    // contour line every 3 m (darker every 12 m)
    const c = h / 3, f = c - Math.floor(c);
    const line = h > 1.2 && (f < 0.09 || f > 0.91);
    const major = line && Math.round(c) % 4 === 0;
    const o = (py * S + px) * 4;
    d[o] = clamp(r * shade * (line ? (major ? 0.62 : 0.8) : 1), 0, 255);
    d[o + 1] = clamp(gg * shade * (line ? (major ? 0.62 : 0.8) : 1), 0, 255);
    d[o + 2] = clamp(b * shade * (line ? (major ? 0.62 : 0.8) : 1), 0, 255);
    d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // roads and buildings on top
  g.fillStyle = '#c9c2a8';
  for (const r of roads) g.fillRect(r.x / k, r.y / k, Math.max(2, r.w / k), Math.max(2, r.h / k));
  g.fillStyle = '#6d625a';
  for (const b of buildings) g.fillRect(b.x / k, b.y / k, b.w / k, b.h / k);
}
// ground height for an obstacle (minimum over its footprint, sunk a bit)
function obsGround(o) {
  if (o.kind === 'circle') return hAt(o.x, o.y) - (o.type === 'pole' ? 0.3 : o.type === 'rock' ? o.r * 0.25 : 0.4);
  return Math.min(hAt(o.x, o.y), hAt(o.x + o.w, o.y), hAt(o.x, o.y + o.h), hAt(o.x + o.w, o.y + o.h), hAt(o.x + o.w / 2, o.y + o.h / 2)) - 0.05;
}

// ---------- grid, tabrakan, pembuatan peta ----------

function gridAdd(o) {
  const m = 2.5;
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
  if (h < hAt(x, y)) return true;
  for (const o of cellAt(x, y)) {
    const rh = h - o.gy;
    if (rh > o.ht || rh < o.base) continue;
    if (o.kind === 'circle') { if (d2(x, y, o.x, o.y) < o.r * o.r) return true; }
    else if (x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) return true;
  }
  return false;
}
// line of sight between two points with absolute heights
function los(ax, ay, ah, bx, by, bh) {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.ceil(dist / 0.7);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (blocked3(ax + (bx - ax) * t, ay + (by - ay) * t, ah + (bh - ah) * t)) return false;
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
function onRoad(x, y, m) {
  m = m || 0;
  for (const r of roads) if (x > r.x - m && x < r.x + r.w + m && y > r.y - m && y < r.y + r.h + m) return true;
  return false;
}
function rectHitsRoad(x, y, w, h, m) {
  for (const r of roads) if (x < r.x + r.w + m && x + w + m > r.x && y < r.y + r.h + m && y + h + m > r.y) return true;
  return false;
}

function addObs(o) {
  if (o.base === undefined) o.base = 0;
  o.gy = HM ? obsGround(o) : 0;
  o.solid = o.base < 1.0;
  obstacles.push(o);
  return o;
}
function addRect(x, y, w, h, base, ht, type, mat) { return addObs({ kind: 'rect', x, y, w, h, base, ht, type, mat }); }

// a wall from (x, y) running along +x (horiz) or +y, split into window / door / solid pieces
function addWallLine(x, y, len, horiz, t, ht, mat, doorAt) {
  const n = Math.max(1, Math.round(len / 2.6));
  const seg = len / n;
  for (let i = 0; i < n; i++) {
    const a = i * seg;
    const px = horiz ? x + a : x, py = horiz ? y : y + a;
    const w = horiz ? seg : t, h = horiz ? t : seg;
    let kind = 'solid';
    if (i === doorAt) kind = 'door';
    else if (i > 0 && i < n - 1 && Math.random() < 0.45) kind = 'window';
    if (kind === 'solid') addRect(px, py, w, h, 0, ht, 'wall', mat);
    else if (kind === 'window') {
      addRect(px, py, w, h, 0, 1.0, 'wall', mat);
      addRect(px, py, w, h, 2.1, ht, 'wall', mat);
      // window glass frame (visual only)
      buildings.windows.push({ x: px, y: py, w, h });
    } else {
      // door: leave a 1.4 m gap in the middle of the segment
      const gap = Math.min(1.5, seg - 0.4), side = (seg - gap) / 2;
      if (horiz) { addRect(px, py, side, h, 0, ht, 'wall', mat); addRect(px + side + gap, py, side, h, 0, ht, 'wall', mat); addRect(px + side, py, gap, h, 2.3, ht, 'wall', mat); }
      else { addRect(px, py, w, side, 0, ht, 'wall', mat); addRect(px, py + side + gap, w, side, 0, ht, 'wall', mat); addRect(px, py + side, w, gap, 2.3, ht, 'wall', mat); }
    }
  }
}
function addBuilding(x, y, w, h) {
  const t = 0.3, ht = 3.2;
  const s0 = obstacles.length, w0 = buildings.windows.length;
  const mat = Math.random() < 0.55 ? 'wall' : 'brick';
  const nx = Math.max(1, Math.round(w / 2.6)), ny = Math.max(1, Math.round(h / 2.6));
  addWallLine(x, y, w, true, t, ht, mat, randi(1, Math.max(1, nx - 2)));
  addWallLine(x, y + h - t, w, true, t, ht, mat, Math.random() < 0.6 ? randi(1, Math.max(1, nx - 2)) : -1);
  addWallLine(x, y + t, h - 2 * t, false, t, ht, mat, Math.random() < 0.5 ? randi(0, ny - 1) : -1);
  addWallLine(x + w - t, y + t, h - 2 * t, false, t, ht, mat, -1);
  // interior wall with a doorway
  if (w > 11) addWallLine(x + w * 0.5, y + t, h - 2 * t, false, 0.2, ht, 'wall', randi(0, ny - 1));
  addRect(x - 0.3, y - 0.3, w + 0.6, h + 0.6, ht, ht + 0.3, 'roof', 'roof');
  buildings.push({ x, y, w, h, mat, obs: obstacles.slice(s0), wins: buildings.windows.slice(w0) });
}
function generateMap() {
  obstacles = []; buildings = []; buildings.windows = []; bushes = []; loot = []; roads = []; cars = []; HM = null;
  grid = Array.from({ length: GN * GN }, () => []);
  // roads: 2 horizontal + 2 vertical across the island
  const RW = 9;
  const hs = [rand(90, 200), rand(300, 410)], vs = [rand(90, 200), rand(300, 410)];
  for (const y of hs) roads.push({ x: 0, y: y - RW / 2, w: WORLD, h: RW, horiz: true });
  for (const x of vs) roads.push({ x: x - RW / 2, y: 0, w: RW, h: WORLD, horiz: false });

  // buildings: most of them line the roads (towns), some scattered
  let tries = 0;
  const overlaps = (x, y, w, h, m) => buildings.some((b) => x < b.x + b.w + m && x + w + m > b.x && y < b.y + b.h + m && y + h + m > b.y);
  while (buildings.length < 46 && tries++ < 3000) {
    const w = rand(8, 16), h = rand(7, 12);
    let x, y;
    if (Math.random() < 0.72) {
      const r = pick(roads), side = Math.random() < 0.5 ? -1 : 1, gap = rand(4, 12);
      if (r.horiz) { x = rand(15, WORLD - 15 - w); y = side < 0 ? r.y - gap - h : r.y + r.h + gap; }
      else { y = rand(15, WORLD - 15 - h); x = side < 0 ? r.x - gap - w : r.x + r.w + gap; }
    } else { x = rand(15, WORLD - 15 - w); y = rand(15, WORLD - 15 - h); }
    if (x < 10 || y < 10 || x + w > WORLD - 10 || y + h > WORLD - 10) continue;
    if (rectHitsRoad(x, y, w, h, 3)) continue;
    if (overlaps(x, y, w, h, 7)) continue;
    addBuilding(x, y, w, h);
  }
  // terrain: hills between the roads, flat pads under the roads and houses
  makeHills();
  buildHeightmap();
  for (const b of buildings) { for (const o of b.obs) o.gy = b.gz; for (const wn of b.wins) wn.gy = b.gz; }
  const insideBuilding = (x, y, m) => buildings.some((b) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m);
  // shipping containers
  tries = 0; let cont = 0;
  while (cont < 22 && tries++ < 1500) {
    const long = 6.1, short = 2.45, rot = Math.random() < 0.5;
    const w = rot ? long : short, h = rot ? short : long;
    const x = rand(10, WORLD - 10 - w), y = rand(10, WORLD - 10 - h);
    if (rectHitsRoad(x, y, w, h, 2) || insideBuilding(x + w / 2, y + h / 2, 6)) continue;
    if (!circleFree(x + w / 2, y + h / 2, 5)) continue;
    if (Math.max(hAt(x, y), hAt(x + w, y + h), hAt(x + w, y), hAt(x, y + h)) - Math.min(hAt(x, y), hAt(x + w, y + h), hAt(x + w, y), hAt(x, y + h)) > 1.0) continue;
    const o = addRect(x, y, w, h, 0, 2.6, 'container', 'container');
    o.color = pick([0x9a5444, 0x52708c, 0x5d7754, 0xb09a5e, 0x80807a]);
    cont++;
  }
  // crates & low cover walls
  tries = 0; let crates = 0;
  while (crates < 170 && tries++ < 4000) {
    const s = rand(1.2, 2.0);
    const low = Math.random() < 0.35;
    let w = low ? s * 2.6 : s, h = low ? 0.5 : s;
    if (low && Math.random() < 0.5) [w, h] = [h, w];
    const x = rand(5, WORLD - 5 - w), y = rand(5, WORLD - 5 - h);
    if (rectHitsRoad(x, y, w, h, 1)) continue;
    if (insideBuilding(x + w / 2, y + h / 2, 3)) continue;
    if (!circleFree(x + w / 2, y + h / 2, Math.max(w, h) / 2 + 2.5)) continue;
    addRect(x, y, w, h, 0, low ? 1.1 : rand(1.0, 1.9), low ? 'cover' : 'crate', low ? 'concrete' : 'crate');
    crates++;
  }
  // trees & rocks
  tries = 0; let round = 0;
  while (round < 620 && tries++ < 8000) {
    const tree = Math.random() < 0.68;
    const r = tree ? rand(0.25, 0.42) : rand(0.7, 2.3);
    const x = rand(4, WORLD - 4), y = rand(4, WORLD - 4);
    if (onRoad(x, y, r + 2) || insideBuilding(x, y, r + 3)) continue;
    if (!circleFree(x, y, tree ? 2.6 : r + 2.5)) continue;
    addObs({ kind: 'circle', x, y, r, ht: tree ? 9.4 : r * 1.4, type: tree ? 'tree' : 'rock', s: tree ? rand(0.8, 1.35) : 1, pine: Math.random() < 0.45 });
    round++;
  }
  // power poles along one side of each road
  for (const r of roads) {
    const len = r.horiz ? r.w : r.h;
    for (let a = 12; a < len - 12; a += 32) {
      const x = r.horiz ? r.x + a : r.x - 1.2, y = r.horiz ? r.y - 1.2 : r.y + a;
      if (!circleFree(x, y, 0.8)) continue;
      addObs({ kind: 'circle', x, y, r: 0.14, ht: 8, type: 'pole', horiz: r.horiz });
    }
  }
  for (const o of obstacles) gridAdd(o);
  tries = 0;
  while (bushes.length < 320 && tries++ < 6000) {
    const r = rand(0.9, 1.7);
    const x = rand(4, WORLD - 4), y = rand(4, WORLD - 4);
    if (onRoad(x, y, r) || insideBuilding(x, y, r)) continue;
    if (!circleFree(x, y, 0.5)) continue;
    if (bushes.some((b) => d2(b.x, b.y, x, y) < (b.r + r) ** 2)) continue;
    bushes.push({ x, y, r });
  }
  for (const b of buildings) {
    const n = randi(4, 7);
    for (let i = 0; i < n; i++) {
      let x, y, k = 0;
      do { x = rand(b.x + 1, b.x + b.w - 1); y = rand(b.y + 1, b.y + b.h - 1); } while (blocked3(x, y, b.gz + 0.5) && k++ < 12);
      if (!blocked3(x, y, b.gz + 0.5)) spawnRandomLoot(x, y, true);
    }
  }
  tries = 0; let open = 0;
  while (open < 200 && tries++ < 4000) {
    const x = rand(4, WORLD - 4), y = rand(4, WORLD - 4);
    if (!circleFree(x, y, 1)) continue;
    spawnRandomLoot(x, y, false);
    open++;
  }
}
function spawnRandomLoot(x, y, rich) {
  const type = weighted(rich ? { weapon: 32, ammo: 20, heal: 20, helmet: 8, vest: 8, scope: 12 } : { weapon: 26, ammo: 28, heal: 22, helmet: 8, vest: 8, scope: 8 });
  const lvl = () => +weighted({ 1: 55, 2: 35, 3: 10 });
  if (type === 'weapon') {
    const id = weighted(rich ? { p9: 8, smg: 18, sg: 14, ar5: 20, rk7: 16, dmr: 9, sr: 5 } : { p9: 18, smg: 22, sg: 16, ar5: 16, rk7: 14, dmr: 6, sr: 3 });
    const D = WEAPONS[id];
    addLoot({ x, y, type, id, mag: 0 });
    addLoot({ x: x + rand(-0.8, 0.8), y: y + rand(-0.8, 0.8), type: 'ammo', ammo: D.ammo, amount: AMMO[D.ammo].box * randi(1, 2) });
  } else if (type === 'ammo') {
    const a = weighted({ '9mm': 30, '556': 28, '762': 24, '12g': 12, '300': 6 });
    addLoot({ x, y, type, ammo: a, amount: AMMO[a].box * randi(1, 2) });
  } else if (type === 'heal') addLoot({ x, y, type, id: weighted({ bandage: 45, fak: 25, medkit: 8, drink: 22 }), amount: 1 });
  else if (type === 'helmet') addLoot({ x, y, type, level: lvl() });
  else if (type === 'vest') addLoot({ x, y, type, level: lvl() });
  else addLoot({ x, y, type, level: +weighted({ 1: 30, 2: 22, 3: 15, 4: 18, 6: 9, 8: 6 }) });
}

// ---------- loot ----------
function addLoot(l) {
  l.mesh = buildLootModel(l);
  l.mesh.position.set(l.x, hAt(l.x, l.y) + 0.02, l.y);
  l.mesh.rotation.y = Math.random() * Math.PI * 2;
  scene.add(l.mesh);
  loot.push(l);
  return l;
}
function removeLootAt(i) {
  const l = loot[i];
  scene.remove(l.mesh);
  loot.splice(i, 1);
}
function clearLoot() { if (loot) for (const l of loot) scene.remove(l.mesh); }
function lootLabel(l) {
  if (l.type === 'weapon') return WEAPONS[l.id].name;
  if (l.type === 'ammo') return `Peluru ${AMMO[l.ammo].name} ×${l.amount}`;
  if (l.type === 'heal') return HEALS[l.id].name;
  if (l.type === 'helmet') return `Helm Lv.${l.level}`;
  if (l.type === 'vest') return `Rompi Lv.${l.level}`;
  return SCOPES[l.level];
}

// ---------- world meshes ----------
let worldGroup = null;
function instanced(geo, mat, list, setter, shadow) {
  if (!list.length) return;
  const m = new T.InstancedMesh(geo, mat, list.length);
  list.forEach((o, i) => {
    dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    const col = setter(o, dummy);
    dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    if (col) m.setColorAt(i, col);
  });
  m.castShadow = shadow !== false; m.receiveShadow = true;
  worldGroup.add(m);
}
// a rectangle of flat geometry draped over the terrain
function terrainStrip(x, y, w, h, horiz, mat, lift) {
  const len = horiz ? w : h, n = Math.ceil(len / 2.5);
  const geo = new T.PlaneGeometry(1, 1, horiz ? n : 2, horiz ? 2 : n);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const wx = x + w / 2 + pos.getX(i) * w, wy = y + h / 2 - pos.getY(i) * h;
    pos.setXYZ(i, wx, -wy, hAt(wx, wy) + lift);
    uv.setXY(i, uv.getX(i) * (horiz ? w / Math.max(h, 1) : 1), uv.getY(i) * (horiz ? 1 : h / Math.max(w, 1)));
  }
  geo.computeVertexNormals();
  const m = new T.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}
// shared detail geometries for the map
const WG = (() => {
  const G = {};
  const rp = [-0.5, 0, -0.5, 0, 1, -0.5, 0, 1, 0.5, -0.5, 0, -0.5, 0, 1, 0.5, -0.5, 0, 0.5,
    0.5, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5, 0.5, 0, 0.5, 0, 1, -0.5, 0.5, 0, -0.5];
  const ruv = [0, 0, 0, 1, 4, 1, 0, 0, 4, 1, 4, 0, 4, 0, 4, 1, 0, 1, 4, 0, 0, 1, 0, 0];
  G.roof = new T.BufferGeometry();
  G.roof.setAttribute('position', new T.Float32BufferAttribute(rp, 3));
  G.roof.setAttribute('uv', new T.Float32BufferAttribute(ruv, 2));
  G.roof.computeVertexNormals();
  const gp = [-0.5, 0, 0.5, 0.5, 0, 0.5, 0, 1, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5, 0, 1, -0.5];
  G.gable = new T.BufferGeometry();
  G.gable.setAttribute('position', new T.Float32BufferAttribute(gp, 3));
  G.gable.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 1, 1, 0, 0, 2, 0, 1, 1], 2));
  G.gable.computeVertexNormals();
  const bp = [], bc = [];
  for (let k = 0; k < 6; k++) {
    const a = rand(0, Math.PI * 2), r = rand(0, 0.1), lean = rand(0.05, 0.2), hgt = rand(0.28, 0.55), wd = rand(0.025, 0.045);
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, ax = Math.cos(a + 1.57), az = Math.sin(a + 1.57);
    const tx = cx + Math.cos(a) * lean, tz = cz + Math.sin(a) * lean;
    bp.push(cx - ax * wd, 0, cz - az * wd, cx + ax * wd, 0, cz + az * wd, tx, hgt, tz);
    bc.push(0.45, 0.55, 0.3, 0.45, 0.55, 0.3, 1.15, 1.2, 0.85);
  }
  G.blades = new T.BufferGeometry();
  G.blades.setAttribute('position', new T.Float32BufferAttribute(bp, 3));
  G.blades.setAttribute('color', new T.Float32BufferAttribute(bc, 3));
  G.blades.computeVertexNormals();
  G.rock = new T.DodecahedronGeometry(1, 1);
  const rpos = G.rock.attributes.position, seen = new Map();
  for (let i = 0; i < rpos.count; i++) {
    const key = rpos.getX(i).toFixed(3) + ',' + rpos.getY(i).toFixed(3) + ',' + rpos.getZ(i).toFixed(3);
    if (!seen.has(key)) seen.set(key, rand(0.82, 1.12));
    const k = seen.get(key);
    rpos.setXYZ(i, rpos.getX(i) * k, rpos.getY(i) * k * 0.85, rpos.getZ(i) * k);
  }
  G.rock.computeVertexNormals();
  G.flower = new T.IcosahedronGeometry(0.06, 0);
  return G;
})();
const ROOF_COLORS = [0xffffff, 0x8a8a8a, 0x9a5a48, 0x5e6e5a, 0x6a6a7a, 0xb07050].map((c) => new T.Color(c));
function buildWorldMeshes() {
  if (worldGroup) { scene.remove(worldGroup); worldGroup.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
  worldGroup = new T.Group();
  scene.add(worldGroup);
  buildGroundMesh();
  // roads: strips that follow the terrain (gravel shoulders, asphalt, white edge lines)
  const shoulderMat = std({ map: TEX.asphalt, color: 0xd2cab2, roughness: 1 });
  for (const r of roads) {
    const sh = 1.3;
    if (r.horiz) worldGroup.add(terrainStrip(r.x, r.y - sh, r.w, r.h + sh * 2, true, shoulderMat, 0.02));
    else worldGroup.add(terrainStrip(r.x - sh, r.y, r.w + sh * 2, r.h, false, shoulderMat, 0.02));
    worldGroup.add(terrainStrip(r.x, r.y, r.w, r.h, r.horiz, MAT.road, 0.035));
    for (const off of [0.35, r.horiz ? r.h - 0.5 : r.w - 0.5]) {
      if (r.horiz) worldGroup.add(terrainStrip(r.x, r.y + off, r.w, 0.15, true, MAT.line, 0.045));
      else worldGroup.add(terrainStrip(r.x + off, r.y, 0.15, r.h, false, MAT.line, 0.045));
    }
  }
  const dashes = [];
  for (const r of roads) {
    const len = r.horiz ? r.w : r.h;
    for (let a = 2; a < len - 2; a += 8) dashes.push(r.horiz ? { x: r.x + a, y: r.y + r.h / 2, horiz: true } : { x: r.x + r.w / 2, y: r.y + a, horiz: false });
  }
  instanced(GEO.box, MAT.line, dashes, (d, o) => {
    const ax = d.horiz ? 1.75 : 0, ay = d.horiz ? 0 : 1.75;
    o.position.set(d.x, (hAt(d.x - ax, d.y - ay) + hAt(d.x + ax, d.y + ay)) / 2 + 0.05, d.y);
    const tilt = Math.atan2(hAt(d.x + ax, d.y + ay) - hAt(d.x - ax, d.y - ay), 3.5);
    if (d.horiz) o.rotation.z = tilt; else o.rotation.x = -tilt;
    o.scale.set(d.horiz ? 3.5 : 0.18, 0.02, d.horiz ? 0.18 : 3.5);
  }, false);
  instanced(GEO.box, MAT.floor, buildings, (b, d) => { d.position.set(b.x + b.w / 2, b.gz + 0.04, b.y + b.h / 2); d.scale.set(b.w, 0.08, b.h); }, false);
  // foundation skirt so houses on slopes don't float
  instanced(GEO.box, MAT.concrete, buildings, (b, d) => { d.position.set(b.x + b.w / 2, b.gz - 1.5, b.y + b.h / 2); d.scale.set(b.w + 0.4, 3.0, b.h + 0.4); });
  const rectSet = (o, d) => { d.position.set(o.x + o.w / 2, o.gy + (o.base + o.ht) / 2, o.y + o.h / 2); d.scale.set(o.w, o.ht - o.base, o.h); };
  const byMat = (m) => obstacles.filter((o) => o.kind === 'rect' && o.mat === m);
  instanced(GEO.box, MAT.wall, byMat('wall'), rectSet);
  instanced(GEO.box, MAT.brick, byMat('brick'), rectSet);
  instanced(GEO.box, MAT.roof, byMat('roof'), rectSet);
  instanced(GEO.box, MAT.crate, byMat('crate'), rectSet);
  instanced(GEO.box, MAT.concrete, byMat('concrete'), rectSet);
  instanced(GEO.box, MAT.container, byMat('container'), (o, d) => { rectSet(o, d); return new T.Color(o.color); });
  instanced(GEO.box, MAT.glass, buildings.windows, (w, d) => { d.position.set(w.x + w.w / 2, w.gy + 1.55, w.y + w.h / 2); d.scale.set(Math.max(w.w, 0.05) * (w.w > w.h ? 0.92 : 0.3), 1.1, Math.max(w.h, 0.05) * (w.h > w.w ? 0.92 : 0.3)); }, false);
  // pitched roofs with gable ends and some chimneys
  const roofMat = std({ map: TEX.roof, roughness: 0.8, side: T.DoubleSide });
  const roofs = buildings.map((b) => {
    const alongX = b.w >= b.h, span = alongX ? b.h : b.w, len = alongX ? b.w : b.h;
    const peak = clamp(span * 0.32, 1.2, 2.6), slope = peak / (span / 2), o = 0.5;
    if (b.roofCol === undefined) { b.roofCol = randi(0, ROOF_COLORS.length - 1); b.chim = Math.random() < 0.45 ? rand(-0.3, 0.3) : null; }
    return { b, alongX, span, len, peak, slope, o, top: b.gz + 3.5 };
  });
  const roofSet = (r, d) => {
    d.position.set(r.b.x + r.b.w / 2, r.top - r.slope * r.o, r.b.y + r.b.h / 2);
    d.scale.set(r.span + 2 * r.o + 0.6, r.peak + r.slope * r.o, r.len + 1.0);
    if (r.alongX) d.rotation.y = Math.PI / 2;
    return ROOF_COLORS[r.b.roofCol];
  };
  instanced(WG.roof, roofMat, roofs, roofSet);
  const gableSet = (r, d) => { d.position.set(r.b.x + r.b.w / 2, r.top, r.b.y + r.b.h / 2); d.scale.set(r.span + 0.6, r.peak, r.len + 0.2); if (r.alongX) d.rotation.y = Math.PI / 2; };
  instanced(WG.gable, std({ map: TEX.wall, side: T.DoubleSide }), roofs.filter((r) => r.b.mat === 'wall'), gableSet);
  instanced(WG.gable, std({ map: TEX.brick, side: T.DoubleSide }), roofs.filter((r) => r.b.mat === 'brick'), gableSet);
  const chims = roofs.filter((r) => r.b.chim !== null);
  instanced(GEO.box, MAT.brick, chims, (r, d) => {
    const along = r.b.chim * r.len, side = r.span * 0.18;
    const cx = r.b.x + r.b.w / 2 + (r.alongX ? along : side), cy = r.b.y + r.b.h / 2 + (r.alongX ? side : along);
    d.position.set(cx, r.top + r.peak * 0.55, cy); d.scale.set(0.55, r.peak * 0.9 + 0.6, 0.55);
  });
  // window frames: sill, lintel, mullion and transom
  const wins = buildings.windows;
  const wSet = (y, hgt, depth) => (w, d) => {
    const horiz = w.w > w.h;
    d.position.set(w.x + w.w / 2, w.gy + y, w.y + w.h / 2);
    d.scale.set(horiz ? w.w * 0.98 : 0.5 + depth, hgt, horiz ? 0.5 + depth : w.h * 0.98);
  };
  instanced(GEO.box, MAT.frame, wins, wSet(1.0, 0.07, 0.1), false);
  instanced(GEO.box, MAT.frame, wins, wSet(2.1, 0.07, 0.02), false);
  instanced(GEO.box, MAT.frame, wins, (w, d) => { const horiz = w.w > w.h; d.position.set(w.x + w.w / 2, w.gy + 1.55, w.y + w.h / 2); d.scale.set(horiz ? 0.06 : 0.36, 1.1, horiz ? 0.36 : 0.06); }, false);
  instanced(GEO.box, MAT.frame, wins, (w, d) => { const horiz = w.w > w.h; d.position.set(w.x + w.w / 2, w.gy + 1.55, w.y + w.h / 2); d.scale.set(horiz ? w.w * 0.95 : 0.36, 0.05, horiz ? 0.36 : w.h * 0.95); }, false);
  const poles = obstacles.filter((o) => o.type === 'pole');
  const poleMat = std({ color: 0x6b5a46, roughness: 0.9 });
  instanced(GEO.cyl, poleMat, poles, (o, d) => { d.position.set(o.x, o.gy + 4.3, o.y); d.scale.set(0.13, 8.6, 0.13); });
  instanced(GEO.box, poleMat, poles, (o, d) => { d.position.set(o.x, o.gy + 7.7, o.y); d.scale.set(o.horiz ? 0.12 : 1.6, 0.12, o.horiz ? 1.6 : 0.12); });
  // wires between consecutive poles
  const wirePts = [];
  for (let i = 1; i < poles.length; i++) {
    const a = poles[i - 1], b = poles[i];
    if (a.horiz !== b.horiz || Math.hypot(a.x - b.x, a.y - b.y) > 40) continue;
    for (const off of [-0.7, 0.7]) {
      const ox = a.horiz ? 0 : off, oy = a.horiz ? off : 0;
      for (let k = 0; k < 8; k++) {
        const t0 = k / 8, t1 = (k + 1) / 8;
        const sag = (t) => lerp(a.gy, b.gy, t) + 7.75 - Math.sin(t * Math.PI) * 0.6;
        wirePts.push(new T.Vector3(lerp(a.x, b.x, t0) + ox, sag(t0), lerp(a.y, b.y, t0) + oy), new T.Vector3(lerp(a.x, b.x, t1) + ox, sag(t1), lerp(a.y, b.y, t1) + oy));
      }
    }
  }
  if (wirePts.length) worldGroup.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(wirePts), new T.LineBasicMaterial({ color: 0x222222 })));
  const trees = obstacles.filter((o) => o.type === 'tree');
  instanced(GEO.trunk, MAT.trunk, trees, (o, d) => { d.position.set(o.x, o.gy + 2.4 * o.s, o.y); d.scale.set(1, 4.8 * o.s + 0.4, 1); });
  const g1 = new T.Color(0x5a7a45), g2 = new T.Color(0x6b8a4e), g3 = new T.Color(0x4d6c40), p1 = new T.Color(0x52715a), p2 = new T.Color(0x5e7d62);
  const broad = trees.filter((t) => !t.pine), pines = trees.filter((t) => t.pine);
  instanced(GEO.crown, MAT.crown, broad, (o, d) => { d.position.set(o.x, o.gy + 0.4 + 5.6 * o.s, o.y); d.scale.set(2.5 * o.s, 2.6 * o.s, 2.5 * o.s); d.rotation.y = o.x; return pick([g1, g2, g3]); });
  instanced(GEO.crown, MAT.crown, broad, (o, d) => { d.position.set(o.x + 0.8 * o.s, o.gy + 0.4 + 4.5 * o.s, o.y - 0.5 * o.s); d.scale.set(1.6 * o.s, 1.6 * o.s, 1.6 * o.s); return pick([g1, g2, g3]); });
  instanced(GEO.pine, MAT.crown, pines, (o, d) => { d.position.set(o.x, o.gy + 0.4 + 4.6 * o.s, o.y); d.scale.set(2.2 * o.s, 4.5 * o.s, 2.2 * o.s); return pick([p1, p2]); });
  instanced(GEO.pine, MAT.crown, pines, (o, d) => { d.position.set(o.x, o.gy + 0.4 + 7.0 * o.s, o.y); d.scale.set(1.5 * o.s, 3.2 * o.s, 1.5 * o.s); return pick([p1, p2]); });
  instanced(GEO.pine, MAT.crown, pines, (o, d) => { d.position.set(o.x, o.gy + 0.4 + 2.9 * o.s, o.y); d.scale.set(2.7 * o.s, 3.0 * o.s, 2.7 * o.s); d.rotation.y = o.x; return pick([p1, p2]); });
  const g4 = new T.Color(0x7a9150), g5 = new T.Color(0x4f6a45);
  instanced(GEO.crown, MAT.crown, broad, (o, d) => { d.position.set(o.x - 0.9 * o.s, o.gy + 0.4 + 4.9 * o.s, o.y + 0.7 * o.s); d.scale.set(1.7 * o.s, 1.5 * o.s, 1.7 * o.s); d.rotation.y = o.y; return pick([g1, g4, g5]); });
  instanced(GEO.crown, MAT.crown, broad, (o, d) => { d.position.set(o.x + 0.2 * o.s, o.gy + 0.4 + 6.9 * o.s, o.y + 0.3 * o.s); d.scale.set(1.5 * o.s, 1.4 * o.s, 1.5 * o.s); d.rotation.y = o.x + o.y; return pick([g2, g4]); });
  instanced(GEO.trunk, MAT.trunk, broad, (o, d) => { d.position.set(o.x + 0.5 * o.s, o.gy + 0.4 + 3.9 * o.s, o.y); d.scale.set(0.45, 1.8 * o.s, 0.45); d.rotation.set(0, 0, -0.7); });
  instanced(WG.rock, MAT.rock, obstacles.filter((o) => o.type === 'rock'), (o, d) => { d.position.set(o.x, o.gy + o.r * 0.25 + o.r * 0.45, o.y); d.scale.set(o.r * 1.05, o.r * 0.95, o.r * 1.05); d.rotation.set(o.x, o.y, 0); });
  const b1 = new T.Color(0x5f7c46), b2 = new T.Color(0x506d42), b3 = new T.Color(0x6e8a4e);
  instanced(GEO.bush, MAT.bush, bushes, (b, d) => { d.position.set(b.x, hAt(b.x, b.y) + b.r * 0.4, b.y); d.scale.set(b.r, b.r * 0.8, b.r); return pick([b1, b2, b3]); }, false);
  // grass clumps and wildflowers (amount depends on the graphics option)
  {
    const q = typeof opts !== 'undefined' ? opts.gfx : 'high';
    const n = q === 'low' ? 2500 : q === 'mid' ? (MOBILE ? 7000 : 10000) : (MOBILE ? 12000 : 24000);
    const tufts = [];
    for (let i = 0; i < n; i++) {
      const x = rand(2, WORLD - 2), y = rand(2, WORLD - 2);
      if (onRoad(x, y, 1.5) || buildings.some((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)) continue;
      tufts.push({ x, y, s: rand(0.6, 1.25), r: rand(0, 6.3) });
    }
    const grassMat = std({ vertexColors: true, side: T.DoubleSide, roughness: 1 });
    const t1 = new T.Color(0x6c8547), t2 = new T.Color(0x7f9352), t3 = new T.Color(0x8f985c);
    instanced(WG.blades, grassMat, tufts, (t, d) => { d.position.set(t.x, hAt(t.x, t.y) - 0.02, t.y); d.rotation.y = t.r; d.scale.set(t.s, t.s, t.s); return pick([t1, t2, t3]); }, false);
    const flowers = [];
    for (let i = 0; i < n / 10; i++) {
      const cx = rand(5, WORLD - 5), cy = rand(5, WORLD - 5);
      if (onRoad(cx, cy, 2)) continue;
      const col = pick([0xe8e6df, 0xe0c45a, 0xa58cc4, 0xd88a7a]);
      for (let k = 0; k < 5; k++) { const x = cx + rand(-1.2, 1.2), y = cy + rand(-1.2, 1.2); flowers.push({ x, y, c: new T.Color(col) }); }
    }
    instanced(WG.flower, std({ color: 0xffffff, roughness: 0.8 }), flowers, (f, d) => { d.position.set(f.x, hAt(f.x, f.y) + 0.3, f.y); return f.c; }, false);
  }
}
