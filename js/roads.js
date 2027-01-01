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
// ---------- coastline: an island in the shape of Bali (long western tip, wide east, the Bukit peninsula in the south) ----------
// one row = direction from the centre (degrees, 0 = east, 90 = south) and distance to the shore in metres
const COAST_SHAPE = [[1, 865], [10, 805], [18, 745], [27, 670], [40, 605], [54, 585], [64, 600], [71, 690], [76, 830], [84, 895], [93, 900], [101, 865], [106, 735], [112, 615], [122, 570], [136, 565], [150, 605], [162, 690], [172, 795], [180, 905], [188, 925], [196, 965], [202, 925], [208, 865], [215, 735], [224, 650], [238, 600], [254, 570], [266, 600], [276, 620], [290, 595], [306, 605], [322, 660], [338, 745], [350, 825]];
const COAST_N = 720, SHORE_STEP = 10, SHORE_N = Math.ceil(WORLD / SHORE_STEP) + 1, RING_IN = 62;   // RING_IN: room for a row of buildings between coast road and beach
let coastTab = null, shoreTab = null, ringTab = null;
const smoothLoop = (t, n, half) => { const o = new Float32Array(n + 1); for (let i = 0; i < n; i++) { let v = 0, w = 0; for (let k = -half; k <= half; k++) { const q = half + 1 - Math.abs(k); v += t[(i + k + n) % n] * q; w += q; } o[i] = v / w; } o[n] = o[0]; return o; };
function genCoast() {
  const p = [rand(0, 6.3), rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)], raw = new Float32Array(COAST_N), S = COAST_SHAPE, C = WORLD / 2;
  for (let i = 0; i < COAST_N; i++) {
    const a = i / COAST_N * 360; let k = S.findIndex((q) => q[0] > a); if (k < 0) k = 0; const A = S[(k - 1 + S.length) % S.length], B = S[k], span = (B[0] - A[0] + 360) % 360;
    raw[i] = lerp(A[1], B[1], ((a - A[0] + 360) % 360) / span);
  }
  coastTab = smoothLoop(raw, COAST_N, 7);
  for (let i = 0; i < COAST_N; i++) { const a = i / COAST_N * Math.PI * 2; coastTab[i] += 7 * Math.sin(7 * a + p[0]) + 5 * Math.sin(13 * a + p[1]) + 3 * Math.sin(23 * a + p[2]) + 2 * Math.sin(37 * a + p[3]); }
  coastTab[COAST_N] = coastTab[0];
  // true distance to the shore on a grid: on a peninsula the nearest water is sideways, not straight out
  const X = [], Y = []; for (let i = 0; i <= COAST_N; i++) { const a = i / COAST_N * Math.PI * 2; X.push(C + Math.cos(a) * coastTab[i]); Y.push(C + Math.sin(a) * coastTab[i]); }
  shoreTab = new Float32Array(SHORE_N * SHORE_N);
  for (let j = 0; j < SHORE_N; j++) for (let i = 0; i < SHORE_N; i++) {
    const x = i * SHORE_STEP, y = j * SHORE_STEP; let bd = 1e18;
    for (let k = 0; k < COAST_N; k++) { const vx = X[k + 1] - X[k], vy = Y[k + 1] - Y[k], wx = x - X[k], wy = y - Y[k], t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy))), dx = wx - vx * t, dy = wy - vy * t, d = dx * dx + dy * dy; if (d < bd) bd = d; }
    shoreTab[j * SHORE_N + i] = Math.hypot(x - C, y - C) < coastR(Math.atan2(y - C, x - C)) ? Math.sqrt(bd) : -Math.sqrt(bd);
  }
  // the coast road: a line that keeps RING_IN from the water all around
  const t = new Float32Array(COAST_N); for (let i = 0; i < COAST_N; i++) { const a = i / COAST_N * Math.PI * 2; let r = coastTab[i] - RING_IN + 4; while (r > 300 && islandD(C + Math.cos(a) * r, C + Math.sin(a) * r) < RING_IN) r -= 4; t[i] = r; }
  ringTab = smoothLoop(t, COAST_N, 9);
}
const loopAt = (tab, a) => { let u = a / (Math.PI * 2); u -= Math.floor(u); u *= COAST_N; const i = Math.floor(u); return tab[i] + (tab[i + 1] - tab[i]) * (u - i); };
function coastR(a) { return coastTab ? loopAt(coastTab, a) : 240; }
// signed distance to the shoreline: > 0 on land, < 0 at sea
function islandD(x, y) {
  if (!shoreTab) return 1e3 - Math.hypot(x - WORLD / 2, y - WORLD / 2);
  const u = clamp(x / SHORE_STEP, 0, SHORE_N - 1.001), v = clamp(y / SHORE_STEP, 0, SHORE_N - 1.001), i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, k = j * SHORE_N + i;
  return (shoreTab[k] * (1 - fx) + shoreTab[k + 1] * fx) * (1 - fy) + (shoreTab[k + SHORE_N] * (1 - fx) + shoreTab[k + SHORE_N + 1] * fx) * fy;
}
// the shore point in direction a, moved d metres inland (square to the shoreline); nx, ny points out to sea
function shorePt(a, d) {
  const C = WORLD / 2, e = 0.012, p = (q) => { const r = coastR(q); return { x: C + Math.cos(q) * r, y: C + Math.sin(q) * r }; }, A = p(a - e), B = p(a + e), m = p(a), L = Math.hypot(B.x - A.x, B.y - A.y), nx = (B.y - A.y) / L, ny = -(B.x - A.x) / L;
  return { x: m.x - nx * d, y: m.y - ny * d, nx, ny };
}
// push a point back onto the island (keeps people and cars out of deep water)
function keepOnIsland(e, m) {
  let d = islandD(e.x, e.y); if (d >= -m) return false;
  if (LUX && LUX.pier && LUX.pier.parts.some((q) => e.x > q[0] && e.x < q[2] && e.y > q[1] && e.y < q[3])) return false;   // the pier reaches out over the sea
  for (let k = 0; k < 3 && d < -m; k++) { const gx = islandD(e.x + 3, e.y) - islandD(e.x - 3, e.y), gy = islandD(e.x, e.y + 3) - islandD(e.x, e.y - 3), g = Math.hypot(gx, gy) || 1, s = -m - d + 0.01; e.x += gx / g * s; e.y += gy / g * s; d = islandD(e.x, e.y); }
  return true;
}
// ---------- river: meanders across the island from coast to coast; roads cross it on bridges ----------
let river = null, bridges = [];
const RIVER_BED = -1.6, WATER_Y = -0.25;
function genRiver() {
  const C = WORLD / 2, a0 = -Math.PI / 2 + rand(-0.55, 0.35), a1 = a0 + Math.PI + rand(0.1, 0.6);   // north coast to the south-west bay
  const A = { x: C + Math.cos(a0) * (coastR(a0) + 8), y: C + Math.sin(a0) * (coastR(a0) + 8) };
  const B = { x: C + Math.cos(a1) * (coastR(a1) + 8), y: C + Math.sin(a1) * (coastR(a1) + 8) };
  const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  const off = (Math.random() < 0.5 ? -1 : 1) * rand(48, 78), ctrl = [];
  for (let j = 0; j <= 7; j++) {
    const t = j / 7, bow = off * (1 - (2 * t - 1) ** 2), wob = j === 0 || j === 7 ? 0 : rand(-20, 20);
    ctrl.push({ x: A.x + dx * t + nx * (bow + wob), y: A.y + dy * t + ny * (bow + wob) });
  }
  river = finishPath({ pts: splinePts(ctrl, false, 3), closed: false });
  const ph = rand(0, 6.3);
  river.hw = river.pts.map((p, i) => 6.3 + 1.3 * Math.sin(river.cum[i] / 38 + ph));
}
// distance from (x, y) to the water's edge (negative = in the river bed)
function riverD(x, y) {
  if (!river) return 1e9;
  let bd = 1e18, bi = 0;
  const pts = river.pts;
  for (let i = 0; i < pts.length; i++) { const q = pts[i], d = (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y); if (d < bd) { bd = d; bi = i; } }
  return Math.sqrt(bd) - river.hw[bi];
}
function rectNearRiver(x, y, w, h, m) { return riverD(x + w / 2, y + h / 2) < Math.hypot(w, h) / 2 + m; }
// where a road crosses the river, the road becomes a flat bridge deck
function genBridges() {
  bridges = [];
  for (const r of roads) {
    let off = 0;
    if (r.closed) { while (off < r.len && riverD(pathAt(r, off).x, pathAt(r, off).y) < 6) off += 2; }
    let run = null;
    const end = r.closed ? r.len : r.len + 1;
    for (let s = 0; s < end; s += 1.5) {
      const p = pathAt(r, off + s), inside = riverD(p.x, p.y) < 8.5;
      if (inside && !run) run = { r, s0: off + s - 4.5 };
      if (!inside && run) { run.s1 = off + s + 4.5; bridges.push(run); run = null; }
    }
    if (run) { run.s1 = off + end; bridges.push(run); }
  }
  for (const b of bridges) {
    bridgePts(b);
    b.w = b.r.w;
    b.v0 = 0; b.v1 = b.pts.length - 1;   // the structure covers the whole flat deck, so what you drive on is always visible
  }
}
function bridgePts(b) {
  b.pts = [];
  for (let s = b.s0; s <= b.s1 + 0.01; s += 1.5) { const p = pathAt(b.r, s); b.pts.push({ x: p.x, y: p.y, dx: p.dx, dy: p.dy }); }
  b.len = b.s1 - b.s0;
  b.v0 = 0; b.v1 = b.pts.length - 1;
}
// stretches of river that are straight (axis-aligned), off-centre and well inside the island: room for the river harbour
function riverSpots() {
  const P = river.pts, C = WORLD / 2, out = [];
  for (let i = 10; i < P.length - 10; i++) {
    const q = P[i];
    if (Math.hypot(q.x - C, q.y - C) < 115 * MAPK || islandD(q.x, q.y) < 55) continue;
    const fl = (k) => { const x = P[i + k].x - P[i - k].x, y = P[i + k].y - P[i - k].y; return Math.min(Math.abs(x), Math.abs(y)) / Math.max(Math.abs(x), Math.abs(y)) < 0.13; };
    if (fl(6) && fl(10)) out.push(i);
  }
  return out;
}
// turn a bridge into a flyover: the deck rises on long ramps so ships can pass under the river span
let flyBridge = null;
function makeFlyover(b, harbour, rampLen, peakH) {
  const RAMP = harbour ? 55 : rampLen, PEAK = harbour ? 4.3 : peakH, r = b.r, c0 = b.s0, c1 = b.s1;
  b.c0 = c0; b.c1 = c1;
  const a0 = r.closed ? RAMP : Math.min(RAMP, Math.max(1, c0 - 2)), a1 = r.closed ? RAMP : Math.min(RAMP, Math.max(1, r.len - 2 - c1));
  b.s0 = c0 - a0; b.s1 = c1 + a1; bridgePts(b);
  b.hy = b.pts.map((p, i) => { const s = b.s0 + i * 1.5, d = s < c0 ? (c0 - s) / a0 : s > c1 ? (s - c1) / a1 : 0; return ROAD_H + PEAK * (1 - smooth01(0, 1, clamp(d, 0, 1))); });
  b.fly = true;
}
// layout number that wins for MAP_SEED and the random numbers one layout uses. If anything above this line or in
// buildRoadSet/genRiver changes, set ROAD_PICK to null, load the game once, and copy `roadStats` (per = calls / 240) back here.
const ROAD_PICK = { at: 80, per: 76 };
let roadStats = null;
function genRoads() {
  genCoast();
  let best = null;
  const N = 240, c0 = mapRng && mapRng.calls;
  // the default island always ends up with the same layout: jump the random stream straight to it instead of building all 240
  const known = mapRng && mapRng.seed === MAP_SEED && ROAD_PICK ? ROAD_PICK : null;
  if (known) mapRng.skip(known.at * known.per);
  for (let attempt = known ? known.at : 0; attempt < N; attempt++) {
    genRiver(); buildRoadSet(); genBridges();
    // penalty: another road meeting or crossing a bridge, bridges too long, too few / many
    let bad = 0;
    if (river.pts.filter((p) => islandD(p.x, p.y) < 30).length > 42) bad += 12;   // a river runs into the sea, not along the beach
    for (const b of bridges) {
      if (b.len > 80) bad += 2;
      for (const q of roads) if (q !== b.r && b.pts.some((p) => q.pts.some((u) => d2(p.x, p.y, u.x, u.y) < (b.w / 2 + q.w / 2 + 5) ** 2))) bad += 3;
    }
    if (bridges.length < 2) bad += 4; if (bridges.length > 6) bad += 2;
    for (const r of roads) if (!r.ring) for (let k = 0; k < r.pts.length; k += 4) if (islandD(r.pts[k].x, r.pts[k].y) < RING_IN - 14) { bad += 4; break; }
    // one bridge near a straight river stretch becomes the flyover in front of the harbour
    let fly = null;
    const roadClear = (q) => roads.every((r) => { for (let k = 0; k < r.pts.length; k += 2) { const p = r.pts[k]; if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 < 38 * 38 && !(r === bridgeRoad)) return false; } return true; });
    let bridgeRoad = null;
    {
      const P = river.pts, spots = riverSpots();
      let bd = 1e9;
      for (const b of bridges) {
        const c = b.pts[b.pts.length >> 1];
        for (const i of spots) { const d = Math.hypot(c.x - P[i].x, c.y - P[i].y); if (d >= 50 && d <= 105 && d < bd && roadClear(P[i]) && !bridges.some((o) => o.pts.some((p) => d2(p.x, p.y, P[i].x, P[i].y) < 45 * 45))) { bd = d; fly = b; } }
      }
      if (!fly) bad += 8;
      else {
        const fc = fly.pts[fly.pts.length >> 1];
        fly.sites = spots.map((i) => P[i]).filter((q) => { const d = Math.hypot(q.x - fc.x, q.y - fc.y); return d >= 50 && d <= 105 && roadClear(q); });
        makeFlyover(fly, true);
        for (const q of roads) if (q !== fly.r && fly.pts.some((p) => q.pts.some((u) => d2(p.x, p.y, u.x, u.y) < (fly.w / 2 + q.w / 2 + 6) ** 2))) bad += 3;
        for (const o of bridges) if (o !== fly && o.r === fly.r && o.pts.some((p) => fly.pts.some((u) => d2(p.x, p.y, u.x, u.y) < 6 * 6))) bad += 3;
      }
    }
    // every other bridge becomes a flyover too: try long gentle ramps first, then shorter ones until nothing collides
    for (const b of bridges) {
      if (b === fly) continue;
      const s0 = b.s0, s1 = b.s1;
      let ok = false;
      for (const [ramp, peak] of [[46, 3.6], [34, 3.1], [24, 2.6], [16, 2.0]]) {
        b.s0 = s0; b.s1 = s1;
        makeFlyover(b, false, ramp, peak);
        const clash = roads.some((q) => q !== b.r && b.pts.some((p) => q.pts.some((u) => d2(p.x, p.y, u.x, u.y) < (b.w / 2 + q.w / 2 + 3.5) ** 2)))
          || bridges.some((o) => o !== b && o.r === b.r && o.pts.some((p) => b.pts.some((u) => d2(p.x, p.y, u.x, u.y) < 8 * 8)));
        if (!clash) { ok = true; break; }
      }
      if (!ok) { b.s0 = s0; b.s1 = s1; bridgePts(b); b.hy = null; b.fly = false; }
    }
    for (const b of bridges) if (!b.fly) bad += 2;
    // road-over-road flyovers (planned with the road set); one that runs into a river bridge spoils the layout
    for (const o of roadOvers) {
      const b = { r: o.r, s0: o.c0, s1: o.c1, w: o.r.w };
      makeFlyover(b, false, o.ramp, OVER_PEAK); b.over = true; b.Ls = o.Ls;
      if (bridges.some((q) => q.r === o.r && q.pts.some((p) => b.pts.some((u) => d2(p.x, p.y, u.x, u.y) < 12 * 12)))) { bad += 6; continue; }
      if (bridges.some((q) => !q.over && b.pts.some((p, k) => k % 3 === 0 && q.pts.some((u) => d2(p.x, p.y, u.x, u.y) < (b.w / 2 + q.w / 2 + 3) ** 2)))) { bad += 6; continue; }
      bridges.push(b);
    }
    if (!best || bad < best.bad) best = { bad, river, roads, bridges, fly, attempt, grid: null };
    if (known) { mapRng.skip((N - 1 - attempt) * known.per); break; }
    if (bad === 0) break;
  }
  river = best.river; roads = best.roads; bridges = best.bridges; flyBridge = best.fly; buildRoadGrid();
  roadStats = { at: best.attempt, bad: best.bad, calls: mapRng ? mapRng.calls - c0 : 0 };
}
function buildRoadSet() {
  roads = [];
  const C = WORLD / 2;
  // ring road around the island
  const ph1 = rand(0, 6.3), ph2 = rand(0, 6.3), ring = [];
  for (let i = 0, last = null; i < COAST_N; i++) {   // a control point about every 45 m, so the tips of the peninsulas keep their curve
    const a = i / COAST_N * Math.PI * 2, r = ringTab[i], q = { x: C + Math.cos(a) * r, y: C + Math.sin(a) * r };
    if (last && (d2(q.x, q.y, last.x, last.y) < 45 * 45 || (i > COAST_N / 2 && d2(q.x, q.y, ring[0].x, ring[0].y) < 32 * 32))) continue; ring.push(q); last = q;
  }
  roads.push(finishPath({ pts: splinePts(ring, true, 4), w: 20, closed: true, ring: true }));
  // inner ring: a smooth circular boulevard around the central district
  const inner = [], pi = rand(0, 6.3);
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, r = CITY_R + Math.sin(a * 3 + pi) * 3; inner.push({ x: C + Math.cos(a) * r, y: C + Math.sin(a) * r }); }
  roads.push(finishPath({ pts: splinePts(inner, true, 3), w: 20, closed: true, inner: true }));
  // outer boulevard: the edge of the city, joined to the inner one by four short streets
  const mid = [], pm = rand(0, 6.3);
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, r = CITY_R2 + Math.sin(a * 3 + pm) * 9; mid.push({ x: C + Math.cos(a) * r, y: C + Math.sin(a) * r }); }
  roads.push(finishPath({ pts: splinePts(mid, true, 4), w: 24, closed: true, inner: true }));
  // six curving avenues from the outer boulevard to the coast road
  const snap = (road, p) => { let best = null, bd = 1e9; for (const q of road.pts) { const d = d2(q.x, q.y, p.x, p.y); if (d < bd) { bd = d; best = q; } } return { x: best.x, y: best.y }; };
  const a0 = rand(0, Math.PI / 2);
  for (let k = 0; k < 4; k++) {
    const a = a0 + (k + 0.5) * Math.PI / 2, ctrl = [];
    for (let j = 0; j <= 3; j++) { const ang = a + Math.sin(j / 3 * Math.PI) * 0.1, r = lerp(CITY_R, CITY_R2, j / 3); ctrl.push({ x: C + Math.cos(ang) * r, y: C + Math.sin(ang) * r }); }
    ctrl[0] = snap(roads[1], ctrl[0]); ctrl[3] = snap(roads[2], ctrl[3]);
    roads.push(finishPath({ pts: splinePts(ctrl, false, 4), w: 20, closed: false, street: true }));
  }
  // four more streets between the boulevards, and a main street with two side streets through the middle of the city
  for (let k = 0; k < 4; k++) {
    const a = a0 + k * Math.PI / 2, ctrl = [];
    for (let j = 0; j <= 3; j++) { const ang = a - Math.sin(j / 3 * Math.PI) * 0.08, r = lerp(CITY_R, CITY_R2, j / 3); ctrl.push({ x: C + Math.cos(ang) * r, y: C + Math.sin(ang) * r }); }
    ctrl[0] = snap(roads[1], ctrl[0]); ctrl[3] = snap(roads[2], ctrl[3]);
    roads.push(finishPath({ pts: splinePts(ctrl, false, 4), w: 15, closed: false, street: true }));
  }
  {
    const at = (r, a) => ({ x: C + Math.cos(a) * r, y: C + Math.sin(a) * r }), m = a0 + 0.35, main = [snap(roads[1], at(CITY_R, m)), at(CITY_R * 0.5, m + 0.12), at(CITY_R * 0.08, m + 1.6), at(CITY_R * 0.5, m + Math.PI + 0.12), snap(roads[1], at(CITY_R, m + Math.PI))];
    const M = finishPath({ pts: splinePts(main, false, 4), w: 18, closed: false, street: true }); roads.push(M);
    for (const [f, sd] of [[0.36, 1], [0.64, -1]]) { const p = pathAt(M, M.len * f), e = snap(roads[1], { x: p.x - p.dy * CITY_R * sd, y: p.y + p.dx * CITY_R * sd }); roads.push(finishPath({ pts: splinePts([{ x: p.x, y: p.y }, { x: (p.x + e.x) / 2, y: (p.y + e.y) / 2 }, e], false, 4), w: 15, closed: false, street: true })); }
  }
  const inland = (ang, r, m) => Math.min(r, loopAt(ringTab, ang) - m);
  // two of them always run out to the western tip and down the southern peninsula
  const avs = [3.42, Math.PI / 2 + 0.01]; for (let k = 0; k < 6; k++) { const a = a0 + k * Math.PI / 3; if (avs.length < 7 && avs.slice(0, 2).every((b) => Math.abs(angDiff(a, b)) > 0.42)) avs.push(a + rand(-0.1, 0.1)); else rand(0, 1); }
  for (const a of avs) {
    const long = avs.indexOf(a) < 2, sw = rand(0.18, 0.3) * (Math.random() < 0.5 ? -1 : 1) * (long ? 0.35 : 1);
    const ctrl = [];
    for (let j = 0; j <= 5; j++) {
      const t = j / 5, ang = a + sw * Math.sin(t * Math.PI) + (j === 0 || j === 5 ? 0 : rand(-0.04, 0.04));
      const r = j === 5 ? loopAt(ringTab, a) : inland(ang, lerp(CITY_R2, loopAt(ringTab, a), t), 36);
      ctrl.push({ x: C + Math.cos(ang) * r, y: C + Math.sin(ang) * r });
    }
    ctrl[0] = snap(roads[2], ctrl[0]); ctrl[5] = snap(roads[0], ctrl[5]);
    roads.push(finishPath({ pts: splinePts(ctrl, false, 4), w: 20, closed: false }));
  }
  for (let k = avs.length * 6; k < 48; k++) Math.random();   // every layout uses the same amount of random numbers (see ROAD_PICK)
  // toll road: one long, wide, sweeping highway across the island, outside the central district
  {
    const a = a0 + Math.PI / 4 + rand(-0.15, 0.15), ex = Math.cos(a), ey = Math.sin(a), nx = -ey, ny = ex, off = (Math.random() < 0.5 ? -1 : 1) * rand(95, 125) * MAPK, ctrl = [];
    for (let j = 0; j <= 8; j++) {
      const t = -1 + j / 4, bow = off * (1 - t * t * 0.45) + (j === 0 || j === 8 ? 0 : Math.sin(j * 1.7 + ph1) * 22 * MAPK);
      let x = ex * t * 205 * MAPK + nx * bow, y = ey * t * 205 * MAPK + ny * bow; const r = Math.hypot(x, y), lim = inland(Math.atan2(y, x), r, 50); x *= lim / r; y *= lim / r;
      ctrl.push({ x: C + x, y: C + y });
    }
    ctrl[0] = snap(roads[0], ctrl[0]); ctrl[8] = snap(roads[0], ctrl[8]);
    roads.push(finishPath({ pts: splinePts(ctrl, false, 5), w: 28, closed: false, tol: true }));
  }
  // a second toll road: a long beltway arc between the rail loop and the coast road, with two exit ramps
  {
    const R = rand(0.8, 0.88), a1 = rand(0, 6.3), span = rand(3.0, 3.8), ctrl = [];
    for (let j = 0; j <= 11; j++) {
      const t = j / 11, ang = a1 + span * t, rr = Math.min(loopAt(ringTab, ang), 640), bump = Math.pow(Math.abs(2 * t - 1), 5);
      const r = lerp(rr * R + Math.sin(t * 9 + ph2) * 9 * MAPK, rr, bump);
      ctrl.push({ x: C + Math.cos(ang) * r, y: C + Math.sin(ang) * r });
    }
    ctrl[0] = snap(roads[0], ctrl[0]); ctrl[11] = snap(roads[0], ctrl[11]);
    const belt = finishPath({ pts: splinePts(ctrl, false, 5), w: 28, closed: false, tol: true });
    roads.push(belt);
    for (const f of [0.28, 0.72]) {
      const p = pathAt(belt, belt.len * f), outx = p.x - C, outy = p.y - C, ol = Math.hypot(outx, outy), ux = outx / ol, uy = outy / ol;
      const tgt = snap(roads[0], { x: p.x + ux * 60, y: p.y + uy * 60 });
      const mid = { x: (p.x + tgt.x) / 2 - p.dy * 14 * (f < 0.5 ? 1 : -1), y: (p.y + tgt.y) / 2 + p.dx * 14 * (f < 0.5 ? 1 : -1) };
      roads.push(finishPath({ pts: splinePts([{ x: p.x, y: p.y }, mid, tgt], false, 4), w: 12, closed: false, ramp: true }));
    }
  }
  planOverpasses();
  buildRoadGrid();
}
// nearest point on a road's centre line: distance, point and road distance s there
function polyNear(O, x, y) {
  let bd = 1e18, bq = null, bs = 0;
  const n = O.pts.length, m = O.closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = O.pts[i], b = O.pts[(i + 1) % n], vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy || 1, t = clamp(((x - a.x) * vx + (y - a.y) * vy) / l2, 0, 1), qx = a.x + vx * t, qy = a.y + vy * t, d = (qx - x) ** 2 + (qy - y) ** 2;
    if (d < bd) { bd = d; bq = { x: qx, y: qy }; bs = O.cum[i] + t * (O.cum[i + 1] - O.cum[i]); }
  }
  return { d: Math.sqrt(bd), q: bq, s: bs };
}
const roadRank = (r) => r.closed ? 9 : r.tol ? 3 : r.ramp ? 1 : 2;
const pairKey = (a, b) => roads.indexOf(a) < roads.indexOf(b) ? a.id + '|' + b.id : b.id + '|' + a.id;
// four-way crossings where both roads run straight through: { A, B, sA, sB, sin }
function roadXings() {
  const out = [];
  for (let i = 0; i < roads.length; i++) for (let j = i + 1; j < roads.length; j++) {
    const A = roads[i], B = roads[j], lim = (A.w + B.w) / 2 + 2, hit = [];
    for (let k = 0; k < A.pts.length; k += 2) if (polyNear(B, A.pts[k].x, A.pts[k].y).d < lim) hit.push(k);
    if (!hit.length) continue;
    const cl = []; let c0 = hit[0], c1 = hit[0];
    for (let k = 1; k < hit.length; k++) { if (A.cum[hit[k]] - A.cum[c1] > 40) { cl.push([c0, c1]); c0 = hit[k]; } c1 = hit[k]; }
    cl.push([c0, c1]);
    for (const [k0, k1] of cl) {
      if (!A.closed && (k0 <= 3 || k1 >= A.pts.length - 4)) continue;
      const km = (k0 + k1) >> 1, nb = polyNear(B, A.pts[km].x, A.pts[km].y);
      if (!B.closed && (nb.s < 25 || nb.s > B.len - 25)) continue;
      const ta = pathAt(A, A.cum[km]), tb = pathAt(B, nb.s);
      out.push({ A, B, sA: A.cum[km], sB: nb.s, x: nb.q.x, y: nb.q.y, sin: Math.abs(ta.dx * tb.dy - ta.dy * tb.dx) });
    }
  }
  return out;
}
// grade-separated crossings: the higher-ranked road (a toll road first) rises over the other on a flyover with
// long ramps; the road below runs straight through the underpass. Crossings that can't get one become T junctions.
const OVER_PEAK = 5.2;
let roadOvers = [];
function planOverpasses() {
  roads.forEach((r, i) => { r.id = i; });
  roadOvers = [];
  const up = (r) => r.tol ? 3 : r.closed ? 1 : r.ramp ? 0 : 2;
  const byU = new Map();
  for (const x of roadXings()) {
    const U = up(x.A) > up(x.B) || (up(x.A) === up(x.B) && x.A.len >= x.B.len) ? x.A : x.B, L = U === x.A ? x.B : x.A, s = U === x.A ? x.sA : x.sB;
    const c = (L.w / 2 + 5) / Math.max(0.45, x.sin) + 3;
    if (!byU.has(U)) byU.set(U, []);
    byU.get(U).push({ L, s, sL: U === x.A ? x.sB : x.sA, c });
  }
  const tryOver = (U, c0, c1, Ls) => {
    for (const ramp of [62, 52, 44, 38]) {
      const tb = { r: U, s0: c0, s1: c1, w: U.w };
      if (!U.closed && (c0 - ramp < 3 || c1 + ramp > U.len - 3)) continue;
      makeFlyover(tb, false, ramp, OVER_PEAK);
      // another road may only come near where the deck is high enough to pass under it
      let ok = true; const under = [];
      for (const q of roads) {
        if (q === U) continue;
        const m = U.w / 2 + q.w / 2 + 3;
        for (let k = 0; k < tb.pts.length && ok; k += 2) {
          const p = tb.pts[k];
          if (!q.pts.some((u) => (p.x - u.x) ** 2 + (p.y - u.y) ** 2 < m * m)) continue;
          // q's own deck there, if q already rises on a flyover of its own
          let qh = ROAD_H;
          for (const o of roadOvers) if (o.r === q) o.pts.forEach((u, j) => { if ((p.x - u.x) ** 2 + (p.y - u.y) ** 2 < m * m) qh = Math.max(qh, o.hy[j]); });
          if (tb.hy[k] - qh < 4.6) ok = false; else if (!under.includes(q)) under.push(q);
        }
        if (!ok) break;
      }
      if (ok) return { ramp, under, tb };
    }
    return null;
  };
  const done = new Set();
  const commit = (U, c0, c1, res) => { roadOvers.push({ r: U, c0, c1, ramp: res.ramp, Ls: res.under, pts: res.tb.pts, hy: res.tb.hy }); for (const L of res.under) done.add(pairKey(U, L)); };
  for (const [U, items] of byU) {
    items.sort((a, b) => a.s - b.s);
    const groups = [];
    for (const it of items) {
      const g = groups[groups.length - 1];
      if (g && it.s - it.c - g.c1 < 150) { g.c1 = Math.max(g.c1, it.s + it.c); g.items.push(it); }
      else groups.push({ c0: it.s - it.c, c1: it.s + it.c, items: [it] });
    }
    for (const g of groups) {
      // a longer elevated stretch where there is room (more of the road in the air)
      let res = tryOver(U, g.c0 - 25, g.c1 + 25);
      if (res) { commit(U, g.c0 - 25, g.c1 + 25, res); continue; }
      res = tryOver(U, g.c0, g.c1);
      if (res) { commit(U, g.c0, g.c1, res); continue; }
      // one crossing at a time, and if this road can't rise here, the other road goes over instead
      for (const it of g.items) {
        if (done.has(pairKey(U, it.L))) continue;
        res = tryOver(U, it.s - it.c, it.s + it.c);
        if (res) { commit(U, it.s - it.c, it.s + it.c, res); continue; }
        res = tryOver(it.L, it.sL - it.c, it.sL + it.c);
        if (res) commit(it.L, it.sL - it.c, it.sL + it.c, res);
      }
    }
  }
  // toll roads that cross nothing still get one long viaduct in the middle
  for (const U of roads) {
    if (!U.tol || roadOvers.some((o) => o.r === U)) continue;
    for (const f of [0.5, 0.38, 0.62, 0.3, 0.7]) {
      const c0 = U.len * f - 55, c1 = U.len * f + 55, res = tryOver(U, c0, c1);
      if (res) { commit(U, c0, c1, res); break; }
    }
  }
  trimCrossings(done);
}
// no flat four-way crossings: wherever one open road would run through another (and there is no flyover),
// the lower-ranked road is cut back so it ends in a T junction on the other road (the shorter side is dropped)
function trimCrossings(skip) {
  const rank = roadRank;
  for (let iter = 0; iter < 14; iter++) {
    let changed = false;
    outer: for (const C of roads) {
      if (C.closed) continue;
      for (const O of roads) {
        if (O === C || (!O.closed && rank(O) < rank(C)) || (!O.closed && rank(O) === rank(C) && O.len < C.len)) continue;
        if (skip && C.id !== undefined && O.id !== undefined && skip.has(pairKey(C, O))) continue;
        // contacts of C with O, sampled every few points
        const lim = (C.w + O.w) / 2 + 2, hit = [];
        for (let i = 0; i < C.pts.length; i += 2) if (polyNear(O, C.pts[i].x, C.pts[i].y).d < lim) hit.push(i);
        if (!hit.length) continue;
        // first cluster that is not at either end of C
        let c0 = hit[0], c1 = hit[0], found = null;
        const flush = () => { const sA = C.cum[c0], sB = C.cum[c1]; if (c0 > 3 && c1 < C.pts.length - 4) found = found || { c0, c1, sA, sB }; };
        for (let k = 1; k < hit.length; k++) { if (C.cum[hit[k]] - C.cum[c1] > 40) { flush(); c0 = hit[k]; } c1 = hit[k]; }
        flush();
        if (!found) continue;
        const keepAfter = found.sA < C.len - found.sB;   // drop the shorter side
        let pts, delta = 0;
        if (keepAfter) {
          const k = Math.min(C.pts.length - 1, found.c1 + 1), q = polyNear(O, C.pts[found.c1].x, C.pts[found.c1].y).q;
          pts = C.pts.slice(k); pts.unshift(q); delta = Math.hypot(q.x - C.pts[k].x, q.y - C.pts[k].y) - C.cum[k];
        } else { pts = C.pts.slice(0, Math.max(1, found.c0)); pts.push(polyNear(O, C.pts[found.c0].x, C.pts[found.c0].y).q); }
        C.pts = pts; finishPath(C); changed = true;
        // keep planned flyovers on this road in step with its new length
        for (let i = roadOvers.length - 1; i >= 0; i--) { const o = roadOvers[i]; if (o.r !== C) continue; o.c0 += delta; o.c1 += delta; if (o.c0 - o.ramp < 3 || o.c1 + o.ramp > C.len - 3) roadOvers.splice(i, 1); }
        if (C.len < 40) { roads.splice(roads.indexOf(C), 1); roadOvers = roadOvers.filter((o) => o.r !== C); }
        break outer;
      }
    }
    if (!changed) break;
  }
}
// ---------- town streets: a grid of straight streets that fills the island outside the centre ----------
// Streets run along x and y, so the (axis-aligned) buildings stand square to them. A line stops at water, the coast,
// the estate, stations and highways, joins every other road it meets, and loose ends are cut back to the last crossing.
const GRID_X = 92, GRID_Y = 74, GRID_W = 14;
function addTownStreets(blocked) {
  const C = WORLD / 2, H = new Map(), S = 24, old = roads.slice(), key = (x, y) => Math.floor(x / S) * 4096 + Math.floor(y / S);
  for (const r of old) for (let s = 0; s < r.len; s += 2) { const p = pathAt(r, s), k = key(p.x, p.y); if (!H.has(k)) H.set(k, []); H.get(k).push({ x: p.x, y: p.y, dx: p.dx, dy: p.dy, r }); }
  const near = (x, y) => { let b = null, bd = 36 * 36; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const q of H.get(key(x + i * S, y + j * S)) || []) { const d = d2(q.x, q.y, x, y); if (d < bd) { bd = d; b = q; } } return b ? { q: b, d: Math.sqrt(bd) } : null; };
  const high = (x, y, m) => bridges.some((b) => b.pts.some((p, i) => i % 2 === 0 && (!b.hy || b.hy[i] > ROAD_H + 0.25) && d2(p.x, p.y, x, y) < (b.w / 2 + m) ** 2));
  let segs = [];
  const line = (hor, c) => {
    const at = (t) => (hor ? { x: t, y: c } : { x: c, y: t }); let run = null, hold = false;
    const end = (t, j) => { if (run && t - run.a > 20) segs.push({ hor, c, a: run.a, b: t, ja: run.j, jb: j }); run = null; };
    for (let t = 30; t < WORLD - 30; t += 3) {
      const p = at(t), n = near(p.x, p.y); let bad = blocked(p.x, p.y) || high(p.x, p.y, 11);
      if (!bad && n) {
        const r = n.q.r, sin = hor ? Math.abs(n.q.dy) : Math.abs(n.q.dx), ok = !r.tol && !r.ramp && !r.estate && sin > 0.62;
        if (!ok && n.d < r.w / 2 + 24) bad = true;
        else if (ok && n.d < 2.4) {   // on the centre line of a road it may join
          if (!hold) { const e = { x: n.q.x, y: n.q.y }; end(t, e); run = { a: t, j: e }; hold = true; } continue;
        }
      }
      if (!n || n.d > 4) hold = false;
      if (bad) { end(t - 3, null); continue; }
      if (!run) run = { a: t, j: null };
    }
    end(WORLD - 30, null);
  };
  for (let k = -13; k <= 13; k++) { line(true, C + (k + 0.5) * GRID_Y); line(false, C + (k + 0.5) * GRID_X); }
  // cut loose ends back to the last crossing; streets that lead nowhere go
  for (let it = 0, ch = true; ch && it < 12; it++) {
    ch = false;
    for (const s of segs) {
      const X = segs.filter((o) => o.hor !== s.hor && o.c > s.a - 1 && o.c < s.b + 1 && s.c > o.a - 1 && s.c < o.b + 1).map((o) => o.c).sort((a, b) => a - b);
      if (!s.ja && !(X.length && Math.abs(X[0] - s.a) < 0.1)) { ch = true; if (!X.length) { s.dead = true; } else s.a = X[0]; }
      if (!s.jb && !(X.length && Math.abs(X[X.length - 1] - s.b) < 0.1)) { ch = true; if (!X.length) { s.dead = true; } else s.b = X[X.length - 1]; }
      if (s.b - s.a < 24) s.dead = true;
    }
    if (segs.some((s) => s.dead)) { segs = segs.filter((s) => !s.dead); ch = true; }
  }
  for (const s of segs) {
    const A = s.ja || (s.hor ? { x: s.a, y: s.c } : { x: s.c, y: s.a }), B = s.jb || (s.hor ? { x: s.b, y: s.c } : { x: s.c, y: s.b }), pts = [A], n = Math.max(2, Math.round((s.b - s.a) / 6));
    for (let i = 1; i < n; i++) { const t = lerp(s.a, s.b, i / n); pts.push(s.hor ? { x: t, y: s.c } : { x: s.c, y: t }); } pts.push(B);
    roads.push(finishPath({ pts, w: GRID_W, closed: false, street: true, town: s.hor ? 1 : 2 }));
  }
  buildRoadGrid();
}
function buildRoadGrid() {
  roadGrid = Array.from({ length: RN * RN }, () => []);
  for (const r of roads) {
    const n = r.pts.length, m = r.closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const a = r.pts[i], b = r.pts[(i + 1) % n];
      const s = { ax: a.x, ay: a.y, bx: b.x, by: b.y, hw: r.w / 2, r };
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
// distance to the nearest road surface other than road `ex` (used to cut pavements and markings at junctions)
function roadDistEx(x, y, ex) {
  if (!roadGrid) return 1e9;
  const cx = Math.floor(x / ROAD_CELL), cy = Math.floor(y / ROAD_CELL);
  let d = 1e9;
  for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
    if (i < 0 || j < 0 || i >= RN || j >= RN) continue;
    for (const s of roadGrid[j * RN + i]) { if (s.r === ex) continue; const q = segDist(x, y, s) - s.hw; if (q < d) d = q; }
  }
  return d;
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
  const C = WORLD / 2;
  // try several shapes and keep the one that stays furthest from the river harbour sites
  const sites = (flyBridge && flyBridge.sites) || [];
  let bestRail = null, bestScore = -1e9;
  // spots where the housing estate could go (everything but the rail checked once); a rail shape must leave at least one free
  const C2 = WORLD / 2, estSpots = [];
  for (let cx = 120; cx <= WORLD - 120; cx += 20) for (let cy = 120; cy <= WORLD - 120; cy += 20) {
    const dc = Math.hypot(cx - C2, cy - C2);
    if (dc < 140 * SQK * 0.8 || dc > 330 * MAPK || islandD(cx, cy) < 80 || riverD(cx, cy) < 41) continue;
    const pts = []; let ok = true;
    for (let x = cx - 76; x <= cx + 76 && ok; x += 22) for (let y = cy - 66; y <= cy + 66 && ok; y += 22) { if (islandD(x, y) < 20 || riverD(x, y) < 16 || roadDist(x, y, 2) < 7) ok = false; pts.push([x, y]); }
    if (ok) estSpots.push({ cx, cy, pts });
  }
  const estKeep = estSpots.slice().sort((p, q) => Math.abs(Math.hypot(p.cx - C2, p.cy - C2) - 230 * MAPK * 0.7) - Math.abs(Math.hypot(q.cx - C2, q.cy - C2) - 230 * MAPK * 0.7))[0] || null;
  for (let t = 0; t < 60; t++) {
    // a winding loop: a slow two-lobe swing plus a faster meander, so the line snakes and runs longer
    const ph = rand(0, 6.3), ph2 = rand(0, 6.3), NC = 42, ang = [], rr = [];
    for (let i = 0; i < NC; i++) {
      const a = i / NC * Math.PI * 2;
      ang.push(a + Math.sin(a * 4 + ph2 * 1.7) * 0.03); rr.push((110 + Math.sin(a * 2 + ph) * 15 + Math.sin(a * 6 + ph2) * 11) * MAPK);
    }
    const rr0 = rr.slice();
    const at = (i, q) => ({ x: C + Math.cos(ang[i]) * q * 1.08, y: C + Math.sin(ang[i]) * q * 0.92 });
    // bend the line around the spot kept for the housing estate, then smooth the bend so it stays a gentle curve
    // one direction for the whole bend (inside the estate if the line runs inside it), so neighbours never zigzag
    const pushDir = estKeep && rr.reduce((m, v) => m + v, 0) / NC * 1.0 < Math.hypot(estKeep.cx - C, estKeep.cy - C) ? -1 : 1;
    if (estKeep) for (let pass = 0; pass < 12; pass++) {
      for (let i = 0; i < NC; i++) for (let it = 0; it < 40; it++) { const q = at(i, rr[i]), dx = Math.max(0, Math.abs(q.x - estKeep.cx) - 76), dy = Math.max(0, Math.abs(q.y - estKeep.cy) - 66); if (Math.hypot(dx, dy) >= 34) break; rr[i] += pushDir * 4; }
      if (pass < 11) { const o = rr.map((v, i) => v - rr0[i]); for (let i = 0; i < NC; i++) rr[i] = rr0[i] + 0.25 * o[(i - 1 + NC) % NC] + 0.5 * o[i] + 0.25 * o[(i + 1) % NC]; }   // smooth only the bend, keep the meander
    }
    const ctrl = rr.map((q, i) => at(i, q));
    rail = finishPath({ pts: splinePts(ctrl, true, 3), closed: true });
    // no curve tighter than ~55 m radius (a 14 m car must look right on it)
    const P = rail.pts, n = P.length; let tight = false;
    for (let i = 0; i < n && !tight; i += 2) { const a = P[(i - 4 + n) % n], c = P[i], d = P[(i + 4) % n]; let da = Math.abs(Math.atan2(d.y - c.y, d.x - c.x) - Math.atan2(c.y - a.y, c.x - a.x)); if (da > Math.PI) da = 2 * Math.PI - da; if (da / (Math.hypot(d.x - a.x, d.y - a.y) / 2) > 1 / 40) tight = true; }
    let sc = 0, bq = null;
    for (const q of sites) { const d = railDist(q.x, q.y); if (d > sc) { sc = d; bq = q; } }
    // keep the station stretches on low ground so the platform stairs stay a sensible climb
    let hi = 0;
    for (const f0 of [0.12, 0.62]) for (let f = f0 - 0.04; f <= f0 + 0.2; f += 0.01) { const q = pathAt(rail, rail.len * f); hi = Math.max(hi, rawHeight(q.x, q.y)); }
    const estOk = !estSpots.length || estSpots.some((e) => railDist(e.cx, e.cy) >= 44 && e.pts.every(([x, y]) => railDist(x, y) >= 14));
    const score = Math.min(sc, 55) - Math.max(0, hi - 4) * 3 + Math.min(rail.len - 1500, 300) / 4 + (estOk ? 0 : -200) + (tight ? -1000 : 0);
    if (score > bestScore) { bestScore = score; bestRail = rail; if (flyBridge) flyBridge.reserve = bq; }
  }
  rail = bestRail;
  rail.stations = [];
}
function railDist(x, y) {
  if (!rail) return 1e9;
  let d = 1e9;
  for (let i = 0; i < rail.pts.length; i += 2) { const p = rail.pts[i]; const q = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (q < d) d = q; }
  return Math.sqrt(d);
}
// deck height along the rail: smoothed terrain + clearance (called after the heightmap exists)
const RAIL_LIFT = 9.5;
function railHeights() {
  // the line clears the ground and every road flyover it passes over (deck + about 6.5 m of headroom to the beam)
  const n = rail.pts.length, raw = rail.pts.map((p) => { const d = typeof overDeck === 'function' ? overDeck(p.x, p.y, 8) : null; return Math.max(hAt(p.x, p.y), d === null ? -1e9 : d - 2.5); });
  rail.h = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let mx = -1e9;
    for (let k = -12; k <= 12; k++) mx = Math.max(mx, raw[(i + k + n) % n]);
    rail.h[i] = mx;
  }
  // a second blur pass so the deck rises and falls gently
  const out = new Float32Array(n);
  // the lift itself rises and falls along the loop (about 7.5 to 13.5 m) so the ride climbs and dips
  // near a station the line settles low and level so the platform stairs stay a short climb
  const cum = rail.cum, L = rail.len, stS = (rail.stations || []).map((st) => st.s);
  const nearSt = (i) => { let d = 1e9; for (const s0 of stS) { const dd = Math.abs(((cum[i] - s0) % L + L * 1.5) % L - L / 2); d = Math.min(d, dd); } return smooth01(40, 110, d); };
  const lift = (i) => { const w = nearSt(i); return lerp(RAIL_LIFT - 1.5, RAIL_LIFT + 0.5 + 2.2 * Math.sin(cum[i] / L * Math.PI * 2 * 5 + 1.3) + 0.8 * Math.sin(cum[i] / L * Math.PI * 2 * 11), w); };
  for (let i = 0; i < n; i++) { let s = 0; for (let k = -10; k <= 10; k++) s += rail.h[(i + k + n) % n]; out[i] = s / 21 + lift(i); }
  rail.h = out;
  // never closer than 6.5 m above a flyover deck, even where the blur would dip
  const req = rail.pts.map((p) => { const d = typeof overDeck === 'function' ? overDeck(p.x, p.y, 8) : null; return d === null ? -1e9 : d + 7.0; });
  for (let it = 0; it < 4; it++) {
    for (let i = 0; i < n; i++) rail.h[i] = Math.max(rail.h[i], req[i]);
    const sm = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = -6; k <= 6; k++) s += rail.h[(i + k + n) % n]; sm[i] = Math.max(s / 13, req[i]); }
    rail.h = sm;
  }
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
    if (opt.skip && opt.skip((pos[a * 3] + pos[d * 3]) / 2, (pos[a * 3 + 2] + pos[d * 3 + 2]) / 2)) continue;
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
