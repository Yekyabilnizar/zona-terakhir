'use strict';
// Jalan berkelok (polyline halus), jalan lingkar pulau, dan rel kereta layang.
// road = { pts: [{x, y}], w, closed, cum: [jarak kumulatif], len }
const ROAD_CELL = 24, RN = Math.ceil(WORLD / ROAD_CELL) + 1;
let roadGrid = null, rail = null;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) };
}
// smooth curve through control points, resampled every ~step metres
function splinePts(ctrl, closed, step) {
  const n = ctrl.length, out = [];
  const P = (i) => closed ? ctrl[(i + n) % n] : ctrl[clamp(i, 0, n - 1)];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    const len = Math.hypot(c.x - b.x, c.y - b.y), k = Math.max(2, Math.ceil(len / step));
    for (let j = 0; j < k; j++) out.push(catmull(a, b, c, d, j / k));
  }
  if (!closed) out.push(ctrl[n - 1]);
  return out;
}
function finishPath(r) {
  r.cum = [0];
  const n = r.pts.length, m = r.closed ? n : n - 1;
  for (let i = 0; i < m; i++) { const a = r.pts[i], b = r.pts[(i + 1) % n]; r.cum.push(r.cum[i] + Math.hypot(b.x - a.x, b.y - a.y)); }
  r.len = r.cum[r.cum.length - 1];
  return r;
}
// point + unit tangent at distance s along a path
function pathAt(r, s) {
  const n = r.pts.length;
  if (r.closed) s = ((s % r.len) + r.len) % r.len; else s = clamp(s, 0, r.len);
  let lo = 0, hi = r.cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (r.cum[mid] <= s) lo = mid; else hi = mid; }
  const a = r.pts[lo % n], b = r.pts[(lo + 1) % n];
  const seg = r.cum[lo + 1] - r.cum[lo] || 1, t = (s - r.cum[lo]) / seg;
  const dx = (b.x - a.x) / seg, dy = (b.y - a.y) / seg;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx, dy, i: lo, t };
}
// ---------- natural coastline: wobbly radius around the centre ----------
const COAST_N = 720;
let coastTab = null;
function genCoast() {
  const p = [rand(0, 6.3), rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)];
  coastTab = new Float32Array(COAST_N + 1);
  for (let i = 0; i < COAST_N; i++) {
    const a = i / COAST_N * Math.PI * 2;
    coastTab[i] = Math.min(243, 226 + 10 * Math.sin(2 * a + p[0]) + 7 * Math.sin(3 * a + p[1]) + 4 * Math.sin(5 * a + p[2]) + 2 * Math.sin(9 * a + p[3]));
  }
  coastTab[COAST_N] = coastTab[0];
}
function coastR(a) {
  if (!coastTab) return 240;
  let u = a / (Math.PI * 2); u -= Math.floor(u); u *= COAST_N;
  const i = Math.floor(u);
  return coastTab[i] + (coastTab[i + 1] - coastTab[i]) * (u - i);
}
// signed distance-ish to the shoreline: > 0 on land, < 0 at sea
function islandD(x, y) { const dx = x - WORLD / 2, dy = y - WORLD / 2; return coastR(Math.atan2(dy, dx)) - Math.hypot(dx, dy); }
// push a point back onto the island (keeps people and cars out of deep water)
function keepOnIsland(e, m) {
  const dx = e.x - WORLD / 2, dy = e.y - WORLD / 2, d = Math.hypot(dx, dy) || 1, lim = coastR(Math.atan2(dy, dx)) + m;
  if (d > lim) { e.x = WORLD / 2 + dx / d * lim; e.y = WORLD / 2 + dy / d * lim; return true; }
  return false;
}
function genRoads() {
  roads = [];
  genCoast();
  const C = WORLD / 2;
  // ring road around the island
  const ph1 = rand(0, 6.3), ph2 = rand(0, 6.3), ring = [];
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, r = coastR(a) - 34 + Math.sin(a * 5 + ph2) * 3;
    ring.push({ x: C + Math.cos(a) * r, y: C + Math.sin(a) * r });
  }
  roads.push(finishPath({ pts: splinePts(ring, true, 4), w: 10, closed: true, ring: true }));
  // three winding roads across the island, joining the ring
  const a0 = rand(0, Math.PI);
  for (let k = 0; k < 3; k++) {
    const a = a0 + k * 1.05 + rand(-0.15, 0.15);
    const ex = Math.cos(a), ey = Math.sin(a), nx = -ey, ny = ex;
    const off = rand(-55, 55);
    const ctrl = [];
    for (let j = 0; j <= 5; j++) {
      const t = -1 + j * 0.4; // -1 .. 1 across the island
      const wob = j === 0 || j === 5 ? 0 : rand(-38, 38);
      const r = t * 198;
      ctrl.push({ x: C + ex * r + nx * (off * (1 - t * t) + wob), y: C + ey * r + ny * (off * (1 - t * t) + wob) });
    }
    // snap the ends onto the ring road
    for (const end of [0, ctrl.length - 1]) {
      let best = null, bd = 1e9;
      for (const p of roads[0].pts) { const d = d2(p.x, p.y, ctrl[end].x, ctrl[end].y); if (d < bd) { bd = d; best = p; } }
      ctrl[end] = { x: best.x, y: best.y };
    }
    roads.push(finishPath({ pts: splinePts(ctrl, false, 4), w: 9, closed: false }));
  }
  buildRoadGrid();
}
function buildRoadGrid() {
  roadGrid = Array.from({ length: RN * RN }, () => []);
  for (const r of roads) {
    const n = r.pts.length, m = r.closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const a = r.pts[i], b = r.pts[(i + 1) % n];
      const s = { ax: a.x, ay: a.y, bx: b.x, by: b.y, hw: r.w / 2 };
      const x0 = Math.floor(Math.min(a.x, b.x) / ROAD_CELL), x1 = Math.floor(Math.max(a.x, b.x) / ROAD_CELL);
      const y0 = Math.floor(Math.min(a.y, b.y) / ROAD_CELL), y1 = Math.floor(Math.max(a.y, b.y) / ROAD_CELL);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) if (cx >= 0 && cy >= 0 && cx < RN && cy < RN) roadGrid[cy * RN + cx].push(s);
    }
  }
}
function segDist(x, y, s) {
  const vx = s.bx - s.ax, vy = s.by - s.ay, l2 = vx * vx + vy * vy || 1;
  const t = clamp(((x - s.ax) * vx + (y - s.ay) * vy) / l2, 0, 1);
  return Math.hypot(x - (s.ax + vx * t), y - (s.ay + vy * t));
}
// distance from (x, y) to the nearest road surface (0 = on the road); searches ~2 cells around
function roadDist(x, y, reach) {
  if (!roadGrid) return 1e9;
  const R = reach === undefined ? 2 : reach;
  const cx = Math.floor(x / ROAD_CELL), cy = Math.floor(y / ROAD_CELL);
  let d = 1e9;
  for (let j = cy - R; j <= cy + R; j++) for (let i = cx - R; i <= cx + R; i++) {
    if (i < 0 || j < 0 || i >= RN || j >= RN) continue;
    for (const s of roadGrid[j * RN + i]) { const q = segDist(x, y, s) - s.hw; if (q < d) d = q; }
  }
  return Math.max(0, d);
}
function onRoad(x, y, m) { return roadDist(x, y, 1) <= (m || 0); }
function rectHitsRoad(x, y, w, h, m) {
  const cx = x + w / 2, cy = y + h / 2;
  if (roadDist(cx, cy, 2) > Math.hypot(w, h) / 2 + m + 1) return false;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (roadDist(x + w * i / 4, y + h * j / 4, 1) <= m) return true;
  return false;
}
// nearest point on any road (for spawning cars)
function randomRoadSpot() {
  const r = pick(roads), s = rand(0, r.len), p = pathAt(r, s);
  return { r, x: p.x, y: p.y, dx: p.dx, dy: p.dy };
}

// ---------- elevated rail loop ----------
function genRail() {
  const C = WORLD / 2, ph = rand(0, 6.3), ctrl = [];
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2, r = 118 + Math.sin(a * 2 + ph) * 22;
    ctrl.push({ x: C + Math.cos(a) * r * 1.08, y: C + Math.sin(a) * r * 0.92 });
  }
  rail = finishPath({ pts: splinePts(ctrl, true, 3), closed: true });
  rail.stations = [];
}
function railDist(x, y) {
  if (!rail) return 1e9;
  let d = 1e9;
  for (let i = 0; i < rail.pts.length; i += 2) { const p = rail.pts[i]; const q = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (q < d) d = q; }
  return Math.sqrt(d);
}
// deck height along the rail: smoothed terrain + clearance (called after the heightmap exists)
function railHeights() {
  const n = rail.pts.length, raw = rail.pts.map((p) => hAt(p.x, p.y));
  rail.h = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let mx = -1e9;
    for (let k = -12; k <= 12; k++) mx = Math.max(mx, raw[(i + k + n) % n]);
    rail.h[i] = mx;
  }
  // a second blur pass so the deck rises and falls gently
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = -10; k <= 10; k++) s += rail.h[(i + k + n) % n]; out[i] = s / 21 + 7.5; }
  rail.h = out;
}
function railAt(s) {
  const p = pathAt(rail, s), n = rail.pts.length;
  return Object.assign(p, { h: lerp(rail.h[p.i % n], rail.h[(p.i + 1) % n], p.t) });
}

// ---------- ribbon meshes that follow a path and drape over the terrain ----------
// off0/off1: lateral offsets (left negative), lift above ground; across: subdivisions
function ribbon(path, off0, off1, lift, mat, opt) {
  opt = opt || {};
  const pts = path.pts, n = pts.length, rows = path.closed ? n + 1 : n, across = opt.across || 2;
  const pos = new Float32Array(rows * (across + 1) * 3), uv = new Float32Array(rows * (across + 1) * 2);
  const idx = [];
  for (let i = 0; i < rows; i++) {
    const p = pts[i % n], q = pts[path.closed ? (i + 1) % n : Math.min(i + 1, n - 1)], o = pts[path.closed ? (i - 1 + n) % n : Math.max(i - 1, 0)];
    let tx = q.x - o.x, ty = q.y - o.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty, ny = tx;
    const s = path.cum[Math.min(i, path.cum.length - 1)] || 0;
    for (let j = 0; j <= across; j++) {
      const off = lerp(off0, off1, j / across), x = p.x + nx * off, y = p.y + ny * off;
      const h = opt.height ? opt.height(i % n, x, y, j) : hAt(x, y) + lift;
      const k = (i * (across + 1) + j);
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = y;
      uv[k * 2] = j / across * (opt.uScale || 1); uv[k * 2 + 1] = s / (opt.vLen || 10);
    }
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < across; j++) {
    const a = i * (across + 1) + j, b = a + 1, c = a + across + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new T.Mesh(g, mat);
  m.receiveShadow = true;
  if (opt.cast) m.castShadow = true;
  return m;
}
