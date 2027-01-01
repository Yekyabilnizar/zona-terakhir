'use strict';
// ---------- terrain: heightmap with hills, valleys and flat pads for roads/buildings ----------
const HM_STEP = WORLD > 800 ? 3.125 : 2.5, HM_N = Math.round(WORLD / HM_STEP) + 1, SAND_Y = -0.3;
let HM_RAW = null, WMASK = null;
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
function gH(e) { return (e.vehicle && e.vehicle.zr !== undefined ? hLay(e.x, e.y, e.vehicle.zr) : hAt(e.x, e.y)) + (e.jy || 0); }
// slope (rise per metre) along a unit direction
function slopeAlong(x, y, dx, dy) { return (hAt(x + dx * 0.8, y + dy * 0.8) - hAt(x - dx * 0.8, y - dy * 0.8)) / 1.6; }
function rawHeight(x, y) {
  let h = 0.9 + 0.5 * Math.sin(x * 0.029 + terrPh[0]) * Math.sin(y * 0.025 + terrPh[1]) + 0.4 * Math.sin(x * 0.087 + terrPh[2]) * Math.cos(y * 0.079 + terrPh[3]);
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
let estate = null;
function inEstate(x, y, m) { return !!estate && x > estate.x0 - m && x < estate.x1 + m && y > estate.y0 - m && y < estate.y1 + m; }
function baseHeight(x, y) {
  let h = lerp(ROAD_H, rawHeight(x, y), smooth01(1.2, 20, roadDist(x, y)));
  // the central district (inside and around the inner ring boulevard) is built on level ground, so the ring and the
  // streets around the towers stay flat instead of riding over every hill and building pad
  const tr = CITY_R2 + 20;
  h = lerp(ROAD_H, h, smooth01(tr, tr + 45, Math.hypot(x - WORLD / 2, y - WORLD / 2)));
  if (estate) h = lerp(ROAD_H, h, smooth01(0, 18, distRect(x, y, estate.x0 - 4, estate.y0 - 4, estate.x1 - estate.x0 + 8, estate.y1 - estate.y0 + 8)));   // the housing estate sits on a flat pad
  return h;
}
function makeHills() {
  terrPh = [rand(0, 6.3), rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)];
  hillList = [];
  let tries = 0;
  while (hillList.length < 6 && tries++ < Math.round(400 * CNTK)) {
    const x = rand(25, WORLD - 25), y = rand(25, WORLD - 25);
    if (islandD(x, y) < 30) continue;
    const rd = roadDist(x, y, 4); if (rd < 34 || railDist(x, y) < 34) continue;
    if (estate && distRect(x, y, estate.x0, estate.y0, estate.x1 - estate.x0, estate.y1 - estate.y0) < 55) continue;
    if (hillList.some((k) => d2(k.x, k.y, x, y) < 55 * 55)) continue;
    const big = hillList.length < 4 && rd > 50;
    const rx = Math.min(rd * 0.9, big ? rand(50, 80) : rand(28, 44)), a = rand(0, Math.PI);
    hillList.push({ x, y, h: big ? rand(11, 17) : rand(4, 8), rx, ry: rx * rand(0.55, 1), c: Math.cos(a), s: Math.sin(a) });
  }
  // the biggest one carries the city's name in giant letters (luxury.js)
  const top = hillList.slice().sort((a, b) => b.rx * b.ry - a.rx * a.ry)[0]; if (top) { top.h = Math.max(top.h, 22); top.sign = true; }
}
// buildings around a point (within 36 m), from a grid that follows the building list while the map is being made
const bldGrid = { src: null, n: 0, c: 40, m: new Map() };
function nearBld(x, y) {
  const G = bldGrid;
  if (G.src !== buildings || G.n > buildings.length || G.last !== buildings[G.n - 1]) { G.src = buildings; G.n = 0; G.m = new Map(); }
  for (; G.n < buildings.length; G.n++) { const b = buildings[G.n]; for (let i = Math.floor((b.x - 36) / G.c); i <= Math.floor((b.x + b.w + 36) / G.c); i++) for (let j = Math.floor((b.y - 36) / G.c); j <= Math.floor((b.y + b.h + 36) / G.c); j++) { const k = i * 1000 + j; if (!G.m.has(k)) G.m.set(k, []); G.m.get(k).push(b); } }
  G.last = buildings[G.n - 1]; return G.m.get(Math.floor(x / G.c) * 1000 + Math.floor(y / G.c)) || [];
}
// one node of the height map: terrain + hills, house pads, river bed, shoreline
const RIVER_WADE = -1.3;
function hmNode(ix, iy) {
  const x = ix * HM_STEP, y = iy * HM_STEP;
  if (islandD(x, y) < -30) { const i = iy * HM_N + ix; HM[i] = HM_RAW[i] = -3.2; WMASK[i] = 0; return; }   // open sea
  let h = baseHeight(x, y);
  let bw = 0, bz = 0;
  for (const b of nearBld(x, y)) {
    const far = b.station ? 34 : 14;
    if (x < b.x - far || y < b.y - far || x > b.x + b.w + far || y > b.y + b.h + far) continue;
    const w = b.station ? 1 - smooth01(9, 34, distRect(x, y, b.x, b.y, b.w, b.h)) : 1 - smooth01(1.5, 14, distRect(x, y, b.x, b.y, b.w, b.h));   // stations sit on a wide level plaza
    if (w > bw) { bw = w; bz = b.gz; }
  }
  h = lerp(h, bz, bw);
  // station access ramps: an even slope along the road with a level cross-section, cut into or built up from the ground beside it
  for (const r of RAMPS) {
    if (x < r.bx0 || x > r.bx1 || y < r.by0 || y > r.by1) continue;
    let bd = 1e9, bs = 0;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], c = r.pts[i + 1], vx = c.x - a.x, vy = c.y - a.y, l2 = vx * vx + vy * vy || 1, t = clamp(((x - a.x) * vx + (y - a.y) * vy) / l2, 0, 1);
      const dd = Math.hypot(x - a.x - vx * t, y - a.y - vy * t);
      if (dd < bd) { bd = dd; bs = r.cum[i] + t * Math.sqrt(l2); }
    }
    const w = 1 - smooth01(r.w / 2 + 2.5, r.w / 2 + 13, bd);
    if (w > 0) h = lerp(h, rampH(r, bs), w);
  }
  // river bed: smooth banks down to a flat bed
  const re = riverD(x, y);
  if (re < 4) h = lerp(RIVER_BED, h, smooth01(-2.5, 3.5, re));
  WMASK[iy * HM_N + ix] = re < 0.9 && islandD(x, y) > 2 ? 1 : 0;
  // natural shoreline: land slopes down into the sea; the beach is the flat sand sheet at SAND_Y
  const id = islandD(x, y);
  h = lerp(-3.2, h, smooth01(-4, 24, id));
  HM_RAW[iy * HM_N + ix] = h;
  HM[iy * HM_N + ix] = id > -7 ? Math.max(h, re < 4 ? RIVER_WADE : SAND_Y) : h;   // wading depth stays shallow enough for the camera to clear the water
}
// height along a station access ramp: level for a few metres at both ends, an even grade between
let RAMPS = [];
function rampH(r, s) { const t = clamp((s - 8) / Math.max(1, r.len - 16), 0, 1); return lerp(r.ramp.h0, r.ramp.h1, lerp(t, t * t * (3 - 2 * t), 0.5)); }
function addRamp(r, h0, h1) {
  r.ramp = { h0, h1 };
  const m = r.w / 2 + 14;
  r.bx0 = Math.min(...r.pts.map((p) => p.x)) - m; r.bx1 = Math.max(...r.pts.map((p) => p.x)) + m;
  r.by0 = Math.min(...r.pts.map((p) => p.y)) - m; r.by1 = Math.max(...r.pts.map((p) => p.y)) + m;
  RAMPS.push(r);
}
function buildHeightmap() {
  RAMPS = [];
  for (const b of buildings) b.gz = baseHeight(b.x + b.w / 2, b.y + b.h / 2);
  HM = new Float32Array(HM_N * HM_N); HM_RAW = new Float32Array(HM_N * HM_N); WMASK = new Uint8Array(HM_N * HM_N);
  for (let iy = 0; iy < HM_N; iy++) for (let ix = 0; ix < HM_N; ix++) hmNode(ix, iy);
  // bridge decks: the physical ground (HM) is the flat deck, the visible river bed (HM_RAW) stays below
  const HN = HM.slice();
  for (const br of bridges) {
    const rad = br.w / 2 + 2.6, best = new Map();
    br.pts.forEach((p, k) => {
      const x0 = Math.max(0, Math.floor((p.x - rad) / HM_STEP)), x1 = Math.min(HM_N - 1, Math.ceil((p.x + rad) / HM_STEP));
      const y0 = Math.max(0, Math.floor((p.y - rad) / HM_STEP)), y1 = Math.min(HM_N - 1, Math.ceil((p.y + rad) / HM_STEP));
      for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
        const dd = d2(ix * HM_STEP, iy * HM_STEP, p.x, p.y), i = iy * HM_N + ix;
        if (dd < rad * rad && dd < (best.get(i) ?? 1e9)) {
          // a road flyover is hollow where it is high: the ground below stays the ground (an underpass), the deck is a separate layer
          if (br.over && br.hy[k] - HN[i] >= OVER_HOLLOW) continue;
          best.set(i, dd); HM[i] = br.hy ? br.hy[k] : ROAD_H; WMASK[i] = 0;
        }
      }
    });
  }
}
// ---------- road flyover decks as a second layer above the ground ----------
const OVER_HOLLOW = 2.2;
let overGrid = null;
const OG = 12, OGN = Math.ceil(WORLD / OG);
function buildOverIndex() {
  overGrid = Array.from({ length: OGN * OGN }, () => []);
  for (const b of bridges) {
    if (!b.over) continue;
    const n = b.pts.length;
    b.hol = b.pts.map((p, i) => b.hy[i] - hAt(p.x, p.y) >= OVER_HOLLOW - 0.3);
    // the deck layer covers the hollow part and a few metres of solid ramp either side
    b.sup = b.hol.map((h, i) => { for (let k = -12; k <= 12; k++) if (b.hol[i + k]) return true; return false; });
    for (let i = 0; i < n - 1; i++) {
      if (!b.sup[i]) continue;
      const p = b.pts[i], q = b.pts[i + 1], rr = b.w / 2 + 9;
      const x0 = Math.floor((Math.min(p.x, q.x) - rr) / OG), x1 = Math.floor((Math.max(p.x, q.x) + rr) / OG);
      const y0 = Math.floor((Math.min(p.y, q.y) - rr) / OG), y1 = Math.floor((Math.max(p.y, q.y) + rr) / OG);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) if (cx >= 0 && cy >= 0 && cx < OGN && cy < OGN) overGrid[cy * OGN + cx].push({ b, i });
    }
  }
}
// deck height of a road flyover over (x, y), or null; m = extra lateral reach (used for "near a deck")
function overDeck(x, y, m) {
  if (!overGrid) return null;
  const cx = Math.floor(x / OG), cy = Math.floor(y / OG);
  if (cx < 0 || cy < 0 || cx >= OGN || cy >= OGN) return null;
  let best = null;
  for (const { b, i } of overGrid[cy * OGN + cx]) {
    const p = b.pts[i], q = b.pts[i + 1], vx = q.x - p.x, vy = q.y - p.y, l2 = vx * vx + vy * vy || 1;
    const t = ((x - p.x) * vx + (y - p.y) * vy) / l2;
    const ov = 0.75 / Math.sqrt(l2);   // a little overlap between segments so the outer edge of a curve is not left between two projections
    if (t < (i === 0 ? -0.05 : -ov) || t > (i === b.pts.length - 2 ? 1.05 : 1 + ov)) continue;
    const tc = clamp(t, 0, 1), d = Math.hypot(x - (p.x + vx * tc), y - (p.y + vy * tc));
    if (d > b.w / 2 + 2.0 + (m || 0)) continue;
    const h = lerp(b.hy[i], b.hy[i + 1], tc);
    if (best === null || h > best) best = h;
  }
  return best;
}
// ground height for something that is currently at height ref: on a flyover deck when it is up there
function hLay(x, y, ref) {
  const g = hAt(x, y);
  if (ref === undefined || ref === null) return g;
  const d = overDeck(x, y);
  return d !== null && ref > d - 1.6 && d > g ? d : g;
}
// deck height of a bridge at road distance s (null when s is not on a bridge)
function bridgeDeckAt(r, s) {
  for (const b of bridges) {
    if (b.r !== r) continue;
    const ss = r.closed ? (((s - b.s0) % r.len) + r.len) % r.len : s - b.s0;
    if (ss >= 0 && ss <= b.len) return b.hy ? b.hy[Math.min(b.hy.length - 1, Math.round(ss / 1.5))] : ROAD_H;
  }
  return null;
}
// is road distance s on a bridge deck?
function onBridgeSpan(r, s) {
  for (const b of bridges) {
    if (b.r !== r) continue;
    const ss = r.closed ? (((s - b.s0) % r.len) + r.len) % r.len : s - b.s0;
    if (ss >= 0 && ss <= b.len) return true;
  }
  return false;
}
// is this spot in the river (wading depth)?
function inWater(x, y) {
  if (!WMASK) return false;
  const ix = clamp(Math.round(x / HM_STEP), 0, HM_N - 1), iy = clamp(Math.round(y / HM_STEP), 0, HM_N - 1);
  return WMASK[iy * HM_N + ix] === 1;
}
// the ground is one big grid; it is drawn in tiles (same vertices, one index list per tile) so the part behind the camera is skipped
const GROUND_TILE = 80;   // grid cells per tile side
function setGroundTiles(geo, seg) {
  ground.geometry.dispose();
  for (const c of ground.children.slice()) { ground.remove(c); c.geometry.dispose(); }
  const n = Math.ceil(seg / GROUND_TILE), P = geo.attributes.position, v = new T.Vector3();
  for (let ty = 0; ty < n; ty++) for (let tx = 0; tx < n; tx++) {
    const x1 = Math.min(seg, (tx + 1) * GROUND_TILE), y1 = Math.min(seg, (ty + 1) * GROUND_TILE), idx = [], box = new T.Box3();
    for (let y = ty * GROUND_TILE; y <= y1; y++) for (let x = tx * GROUND_TILE; x <= x1; x++) {
      const a = y * (seg + 1) + x; box.expandByPoint(v.fromBufferAttribute(P, a));
      if (x < x1 && y < y1) { const b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const g = new T.BufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'color']) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(new T.BufferAttribute(new Uint32Array(idx), 1));
    g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    if (!tx && !ty) { ground.geometry = g; continue; }
    const m = new T.Mesh(g, ground.material); m.receiveShadow = true; ground.add(m);
  }
}
// rebuild the ground mesh from the heightmap, coloured by height / slope
function buildGroundMesh() {
  const seg = HM_N - 1;
  const geo = new T.PlaneGeometry(WORLD, WORLD, seg, seg);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
  const cLow = new T.Color(0x9cae74), cMid = new T.Color(0xb0ad7c), cHigh = new T.Color(0xa49a76), cRock = new T.Color(0x8c8478), cDirt = new T.Color(0x9e8c6c), cBed = new T.Color(0x9a8d66), tmp = new T.Color();
  for (let iy = 0; iy < HM_N; iy++) for (let ix = 0; ix < HM_N; ix++) {
    const i = iy * HM_N + ix, h = HM[i], hr = HM_RAW[i];
    const x = ix * HM_STEP, y = iy * HM_STEP;
    pos.setZ(i, islandD(x, y) < 9 ? hr - (1 - smooth01(-0.3, 0.6, hr)) * 0.6 : hr);   // dip under the sand sheet near the shore
    const gx = (HM[iy * HM_N + Math.min(seg, ix + 1)] - HM[iy * HM_N + Math.max(0, ix - 1)]) / (2 * HM_STEP);
    const gy = (HM[Math.min(seg, iy + 1) * HM_N + ix] - HM[Math.max(0, iy - 1) * HM_N + ix]) / (2 * HM_STEP);
    const sl = Math.hypot(gx, gy);
    tmp.copy(cLow).lerp(cMid, smooth01(3, 12, h)).lerp(cHigh, smooth01(14, 26, h));
    tmp.lerp(cRock, smooth01(0.35, 0.8, sl));
    if (hr < 0.7 && (islandD(x, y) < 26 || riverD(x, y) < 8)) tmp.lerp(cBed, smooth01(0.7, -0.4, hr) * 0.9);
    let nearB = 1e9;
    for (const b of nearBld(x, y)) if (x > b.x - 5 && y > b.y - 5 && x < b.x + b.w + 5 && y < b.y + b.h + 5) nearB = Math.min(nearB, distRect(x, y, b.x, b.y, b.w, b.h));
    tmp.lerp(cDirt, (1 - smooth01(0, 5, nearB)) * 0.7);
    const n = Math.sin(x * 0.031) * Math.cos(y * 0.027) + Math.sin(x * 0.011 + y * 0.017) * 0.8 + Math.sin(x * 0.07 - y * 0.05) * 0.3;
    const k = 0.9 + n * 0.06;
    cols[i * 3] = tmp.r * k; cols[i * 3 + 1] = tmp.g * k; cols[i * 3 + 2] = tmp.b * k;
  }
  geo.setAttribute('color', new T.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  setGroundTiles(geo, seg);
  buildCoastMeshes();
  buildContourMap();
}
// sand sheet shaped like the coastline + a band of shallow turquoise water around it
function coastShape(off, holeOff) {
  const sh = new T.Shape(), N = 480, C = WORLD / 2;
  for (let i = 0; i <= N; i++) { const q = shorePt(i / N * Math.PI * 2, -off), px = q.x - C, py = C - q.y; i ? sh.lineTo(px, py) : sh.moveTo(px, py); }
  if (holeOff !== undefined) {
    const hp = new T.Path();
    for (let i = N; i >= 0; i--) { const q = shorePt(i / N * Math.PI * 2, -holeOff), px = q.x - C, py = C - q.y; i === N ? hp.moveTo(px, py) : hp.lineTo(px, py); }
    sh.holes.push(hp);
  }
  return sh;
}
let shallow = null;
function buildCoastMeshes() {
  sand.geometry.dispose(); sand.geometry = new T.ShapeGeometry(coastShape(7), 1);
  sand.position.set(WORLD / 2, SAND_Y, WORLD / 2);
  if (!shallow) {
    shallow = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: 0x4fb6c0, transparent: true, opacity: 0.38, roughness: 0.15, metalness: 0.1, depthWrite: false }));
    shallow.rotation.x = -Math.PI / 2; shallow.renderOrder = 1; scene.add(shallow);
  }
  shallow.geometry.dispose(); shallow.geometry = new T.ShapeGeometry(coastShape(30, 6), 1);
  shallow.position.set(WORLD / 2, -0.74, WORLD / 2);
}
// water ribbon + bridges (slab, parapets with neon, piers)
function buildRiverMeshes(group) {
  if (!river) return;
  // keep only the part of the river that is on land (+ a little into the beach)
  const keep = river.pts.map((p) => islandD(p.x, p.y) > -2);
  const sub = { pts: [], closed: false, cum: [0] }, hws = [];
  river.pts.forEach((p, i) => { if (keep[i]) { sub.pts.push(p); hws.push(river.hw[i]); } });
  for (let i = 1; i < sub.pts.length; i++) sub.cum.push(sub.cum[i - 1] + Math.hypot(sub.pts[i].x - sub.pts[i - 1].x, sub.pts[i].y - sub.pts[i - 1].y));
  if (sub.pts.length > 3) {
    // two crossing wave layers drift along the river (offsets are animated in updateDetails)
    const wa = TEX.waves.clone(), wb = TEX.waves.clone();
    wa.needsUpdate = true; wb.needsUpdate = true; wa.repeat.set(2.5, 4); wb.repeat.set(4, 6);
    riverTex = { a: wa, b: wb };
    const water = new T.MeshStandardMaterial({ color: 0x1f7c9c, map: wa, transparent: true, opacity: 0.86, roughness: 0.06, metalness: 0.3, envMap: ENV, envMapIntensity: 1.0, depthWrite: false });
    const glint = new T.MeshBasicMaterial({ color: 0xbfe8f5, map: wb, transparent: true, opacity: 0.16, depthWrite: false, blending: T.AdditiveBlending });
    // widen the ribbon to the widest part; the banks hide the excess
    const m = ribbon(sub, -17, 17, 0, water, { across: 1, height: () => WATER_Y, vLen: 14, uScale: 1 });
    m.receiveShadow = false; m.renderOrder = 1;
    group.add(m);
    const m2 = ribbon(sub, -17, 17, 0, glint, { across: 1, height: () => WATER_Y + 0.02, vLen: 9, uScale: 1 });
    m2.renderOrder = 2; group.add(m2);
  }
  const deckM = std({ color: 0xd4d8db, roughness: 0.6, metalness: 0.15, side: T.DoubleSide });
  const neonD = new T.MeshBasicMaterial({ color: 0x74d6f5, side: T.DoubleSide });
  const deckShoulder = std({ map: TEX.asphalt, color: 0xc9c3ae, roughness: 1 });
  const piers = [], cols = [];
  for (const b of bridges) {
    const pts = b.pts.slice(b.v0, b.v1 + 1), path = { pts, closed: false, cum: [0] };
    for (let i = 1; i < pts.length; i++) path.cum.push(path.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const hw = b.w / 2 + 2.0, Dh = (i) => (b.hy ? b.hy[Math.min(b.hy.length - 1, i + b.v0)] : ROAD_H);
    group.add(ribbon(path, -hw, hw, 0, deckM, { across: 1, height: (i) => Dh(i) - 0.04, cast: true }));          // slab top
    group.add(ribbon(path, -hw, hw, 0, deckM, { across: 1, height: (i) => Dh(i) - 0.85, cast: true }));          // slab underside
    for (const sg of [-1, 1]) {
      group.add(ribbon(path, sg * hw, sg * hw, 0, deckM, { across: 1, height: (i, x, y, j) => Dh(i) - (j ? 0.04 : 0.85), cast: true }));   // slab edge
      const po = sg * (b.w / 2 + 1.8);
      group.add(ribbon(path, po, po, 0, deckM, { across: 1, height: (i, x, y, j) => Dh(i) + (j ? 0.95 : 0), cast: true }));                  // parapet
      group.add(ribbon(path, po, po, 0, neonD, { across: 1, height: (i, x, y, j) => Dh(i) + (j ? 1.04 : 0.93) }));                              // neon cap
      group.add(ribbon(path, sg * (hw - 0.05), sg * (hw - 0.05), 0, neonD, { across: 1, height: (i, x, y, j) => Dh(i) - (j ? 0.62 : 0.7) }));  // neon under the edge
    }
    // the road surface on a raised deck follows the bridge's own fine profile (the road's coarser points would cut chords under the deck)
    if (b.hy) {
      const r = b.r, on = (lift) => ({ across: 1, height: (i) => Dh(i) + lift });
      group.add(ribbon(path, -r.w / 2 - 1.3, r.w / 2 + 1.3, 0, deckShoulder, { across: 6, vLen: 6, uScale: 2, height: (i) => Dh(i) + 0.05 }));
      group.add(ribbon(path, -r.w / 2, r.w / 2, 0, MAT.road, { across: 6, vLen: 6, uScale: 2, height: (i) => Dh(i) + 0.065 }));
      for (const sg of [-1, 1]) group.add(ribbon(path, sg * (r.w / 2 - 0.55), sg * (r.w / 2 - 0.4), 0, MAT.line, on(0.08)));
      if (r.tol) {
        for (const o of [-0.22, 0.22]) group.add(ribbon(path, o - 0.06, o + 0.06, 0, MAT.line, on(0.08)));
        for (const o of [-r.w / 4, r.w / 4]) group.add(ribbon(path, o - 0.05, o + 0.05, 0, MAT.line, Object.assign(on(0.08), { vLen: 6 })));
      }
      for (const sg of [-1, 1]) group.add(ribbon(path, sg * (r.w / 2 + 0.5), sg * (r.w / 2 + 0.78), 0, MAT.neonCyan, on(0.09)));
    }
    // road flyover: its own columns (clear of the road below) and end walls where the hollow part begins
    if (b.over) {
      for (const c of b.cols || []) cols.push(c);
      for (const k of b.abuts || []) { const p = b.pts[k], g = hAt(p.x, p.y); piers.push({ x: p.x, y: p.y, yaw: -Math.atan2(p.dy, p.dx), w: b.w + 4.2, bed: g - 0.3, top: b.hy[k] - 0.85 }); }
      continue;
    }
    // piers in the water, every ~14 m (a flyover also gets column pairs on land)
    for (let i = 4; i < pts.length - 3; i += 9) {
      const p = pts[i], top = Dh(i) - 0.85, ground = Math.min(HM_RAW[Math.round(p.y / HM_STEP) * HM_N + Math.round(p.x / HM_STEP)], WATER_Y);
      if (riverD(p.x, p.y) <= -0.5) { piers.push({ x: p.x, y: p.y, yaw: -Math.atan2(p.dy, p.dx), w: b.w + 2.4, bed: ground, top }); continue; }
      const gl = HM_RAW[Math.round(p.y / HM_STEP) * HM_N + Math.round(p.x / HM_STEP)];
      if (b.hy && top - gl > 0.8) for (const sg of [-1, 1]) cols.push({ x: p.x - p.dy * sg * (b.w / 2 - 0.4), y: p.y + p.dx * sg * (b.w / 2 - 0.4), bed: gl - 0.3, top });
    }
  }
  instanced(GEO.box, MAT.concrete, piers, (p, d) => { d.position.set(p.x, (p.bed + p.top) / 2, p.y); d.rotation.y = p.yaw; d.scale.set(1.1, p.top - p.bed, p.w); }, false);
  instanced(GEO.box, MAT.concrete, cols, (p, d) => { d.position.set(p.x, (p.bed + p.top) / 2, p.y); d.scale.set(1.3, p.top - p.bed, 1.3); }, false);
  // bridge posts the player collides with (invisible, the parapet is the visual)
  bridgeLamps(group);
}
function bridgeLamps(group) {
  const list = [];
  for (const b of bridges) for (const sg of [-1, 1]) {
    const idx = [b.v0 + 1, b.v1 - 1];
    if (b.hy) { const m = b.pts.length >> 1; idx.push(m - 10, m + 10); }
    for (const i of idx) { const p = b.pts[i], y = b.hy ? b.hy[i] : ROAD_H; list.push({ x: p.x - p.dy * sg * (b.w / 2 + 1.8), y: p.y + p.dx * sg * (b.w / 2 + 1.8), h: y }); }
  }
  instanced(GEO.cyl, MAT.metal, list, (p, d) => { d.position.set(p.x, p.h + 1.6, p.y); d.scale.set(0.09, 3.2, 0.09); }, false);
  instanced(GEO.sphere, MAT.lampHead, list, (p, d) => { d.position.set(p.x, p.h + 3.3, p.y); d.scale.set(0.28, 0.28, 0.28); }, false);
}
// minimap background: hillshade + contour lines, drawn once per round
let contourCanvas = null;
function buildContourMap() {
  const S = MOBILE ? 768 : 1024;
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
    const id = islandD(x, y);
    if (WMASK[Math.round(py * k / HM_STEP) * HM_N + Math.round(px * k / HM_STEP)] === 1) { r = 64; gg = 142; b = 176; }
    else if (id < -6) { const dp = smooth01(-6, -40, id); r = lerp(110, 52, dp); gg = lerp(178, 104, dp); b = lerp(190, 140, dp); }
    else if (h < 0.5 && id < 30) { r = 222; gg = 204; b = 150; }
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
  g.strokeStyle = '#cfc8ae'; g.lineJoin = 'round'; g.lineCap = 'round';
  for (const r of roads) {
    g.lineWidth = Math.max(2.5, r.w / k * 1.25);
    g.beginPath(); r.pts.forEach((p, i) => (i ? g.lineTo(p.x / k, p.y / k) : g.moveTo(p.x / k, p.y / k))); if (r.closed) g.closePath(); g.stroke();
  }
  if (rail) {
    g.strokeStyle = 'rgba(120,220,255,0.85)'; g.lineWidth = 1.5; g.setLineDash([4, 3]);
    g.beginPath(); rail.pts.forEach((p, i) => (i ? g.lineTo(p.x / k, p.y / k) : g.moveTo(p.x / k, p.y / k))); g.closePath(); g.stroke();
    g.setLineDash([]);
  }
  if (typeof drawZipMap === 'function') drawZipMap(g, k);
  if (LUX && LUX.pier) { g.fillStyle = '#b98f62'; for (const q of LUX.pier.parts) g.fillRect(q[0] / k, q[1] / k, (q[2] - q[0]) / k, (q[3] - q[1]) / k); }
  for (const b of buildings) { g.fillStyle = b.villa ? '#e9e2d4' : b.apt ? '#8a7f74' : b.tower ? '#3e4a56' : b.station ? '#4b7d94' : '#6d625a'; g.fillRect(b.x / k, b.y / k, b.w / k, b.h / k); }
  g.font = '700 ' + Math.round(S / 85) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const a of areas) { g.lineWidth = 2.5; g.strokeStyle = 'rgba(10,20,30,0.7)'; g.strokeText(a.name, a.x / k, a.y / k); g.fillStyle = '#fff3c4'; g.fillText(a.name, a.x / k, a.y / k); }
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
  if (h > 4 && elevatedBlocks(x, y, h)) return true;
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
  if (coastTab && islandD(x, y) < r + 5) return false;
  if (river && riverD(x, y) < r + 2.5) return false;
  if (estate && inEstate(x, y, r + 1)) return false;   // random props stay out of the estate
  syncFreeGrid();
  const c = (v) => clamp(Math.floor(v / CELL), 0, GN - 1);
  for (let gy = c(y - r), y1 = c(y + r); gy <= y1; gy++) for (let gx = c(x - r), x1 = c(x + r); gx <= x1; gx++) {
    const cell = freeGrid.cells[gy * GN + gx];
    if (cell) for (const o of cell) {
      if (o.kind === 'circle') { if (d2(x, y, o.x, o.y) < (r + o.r) * (r + o.r)) return false; }
      else {
        const cx = clamp(x, o.x, o.x + o.w), cy = clamp(y, o.y, o.y + o.h);
        if (d2(x, y, cx, cy) < r * r) return false;
      }
    }
  }
  return true;
}
// obstacle lookup for circleFree. It follows the obstacle list while the map is still being built: new obstacles are
// added as they come, and it starts over when a landmark clears an area (that replaces the list)
const freeGrid = { src: null, n: 0, cells: [] };
function syncFreeGrid() {
  if (freeGrid.src !== obstacles || freeGrid.n > obstacles.length) { freeGrid.src = obstacles; freeGrid.n = 0; freeGrid.cells = new Array(GN * GN); }
  const c = (v) => clamp(Math.floor(v / CELL), 0, GN - 1);
  for (; freeGrid.n < obstacles.length; freeGrid.n++) {
    const o = obstacles[freeGrid.n], k = o.kind === 'circle';
    const x0 = c(k ? o.x - o.r : o.x), x1 = c(k ? o.x + o.r : o.x + o.w), y0 = c(k ? o.y - o.r : o.y), y1 = c(k ? o.y + o.r : o.y + o.h);
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) { const i = gy * GN + gx; (freeGrid.cells[i] || (freeGrid.cells[i] = [])).push(o); }
  }
}

function addObs(o) {
  if (o.base === undefined) o.base = 0;
  o.gy = HM ? obsGround(o) : 0;
  o.solid = o.base < 1.0;
  obstacles.push(o);
  return o;
}
function addRect(x, y, w, h, base, ht, type, mat) { return addObs({ kind: 'rect', x, y, w, h, base, ht, type, mat }); }

// a wall from (x, y) running along +x (horiz) or +y, split into window / door / solid pieces (b0 = floor level above the ground, sl = segment length)
function addWallLine(x, y, len, horiz, t, ht, mat, doorAt, b0, sl) {
  b0 = b0 || 0;
  const n = Math.max(1, Math.round(len / (sl || 2.6)));
  const seg = len / n;
  for (let i = 0; i < n; i++) {
    const a = i * seg;
    const px = horiz ? x + a : x, py = horiz ? y : y + a;
    const w = horiz ? seg : t, h = horiz ? t : seg;
    let kind = 'solid';
    if (i === doorAt) kind = 'door';
    else if (i > 0 && i < n - 1 && Math.random() < 0.45) kind = 'window';
    if (kind === 'solid') addRect(px, py, w, h, b0, b0 + ht, 'wall', mat);
    else if (kind === 'window') {
      addRect(px, py, w, h, b0, b0 + 1.0, 'wall', mat);
      addRect(px, py, w, h, b0 + 2.1, b0 + ht, 'wall', mat);
      // window glass frame (visual only)
      buildings.windows.push({ x: px, y: py, w, h, lift: b0 });
    } else {
      // door: leave a 1.4 m gap in the middle of the segment
      const gap = Math.min(1.5, seg - 0.4), side = (seg - gap) / 2;
      if (horiz) { addRect(px, py, side, h, b0, b0 + ht, 'wall', mat); addRect(px + side + gap, py, side, h, b0, b0 + ht, 'wall', mat); addRect(px + side, py, gap, h, b0 + 2.3, b0 + ht, 'wall', mat); }
      else { addRect(px, py, w, side, b0, b0 + ht, 'wall', mat); addRect(px, py + side + gap, w, side, b0, b0 + ht, 'wall', mat); addRect(px, py + side, w, gap, b0 + 2.3, b0 + ht, 'wall', mat); }
    }
  }
}
// every house and hall has two floors and the big station three: stairs inside, open stairwells in the slabs, upper storeys with windows
const FLOOR2 = 3.5;
function addBuilding(x, y, w, h, style, opt) {
  const t = 0.3, ht = 3.2, two = style !== 'ship' && style !== 'dockhall';
  const s0 = obstacles.length, w0 = buildings.windows.length;
  const mat = style === 'station' || (opt && opt.mat) ? (opt && opt.mat) || 'wall' : Math.random() < 0.55 ? 'wall' : 'brick';
  const nx = Math.max(1, Math.round(w / 2.6)), ny = Math.max(1, Math.round(h / 2.6));
  // opt.front = 'n' | 's' | 'w' | 'e': the wall that gets the front door (estate houses face their street)
  const fr = opt && opt.front, dx = clamp(Math.round((nx - 1) / 2), 1, Math.max(1, nx - 2)), dy = Math.floor(ny / 2);
  addWallLine(x, y, w, true, t, ht, mat, fr ? (fr === 'n' ? dx : -1) : randi(1, Math.max(1, nx - 2)));
  addWallLine(x, y + h - t, w, true, t, ht, mat, fr ? (fr === 's' ? dx : -1) : Math.random() < 0.6 ? randi(1, Math.max(1, nx - 2)) : -1);
  addWallLine(x, y + t, h - 2 * t, false, t, ht, mat, fr ? (fr === 'w' ? dy : -1) : Math.random() < 0.5 ? randi(0, ny - 1) : -1);
  addWallLine(x + w - t, y + t, h - 2 * t, false, t, ht, mat, fr ? (fr === 'e' ? dy : -1) : -1);
  let rh = ht, skyDoor = null;
  if (!two) {
    if (w > 11) addWallLine(x + w * 0.5, y + t, h - 2 * t, false, 0.2, ht, 'wall', randi(0, ny - 1));   // interior wall with a doorway
    addRect(x - 0.3, y - 0.3, w + 0.6, h + 0.6, ht, ht + 0.3, 'roof', 'roof');
  } else {
    // stairs: 8 steps straight along x in the middle of the room, rising to the slab above;
    // a three-storey building (the big station) has a second flight near the far wall
    const floors = (opt && opt.floors) || 2, cyc = y + h / 2, n = 8, rise = FLOOR2 / n;
    const sky = opt && opt.sky && fr, dI = (len) => { const n2 = Math.max(1, Math.round(len / 3.6)); return clamp(Math.floor(n2 / 2), 0, n2 - 1); };
    const rnd0 = Math.random;
    for (let f = 1; f < floors; f++) {
      if (f === 2) Math.random = mulberry32(Math.floor(x * 131 + y * 17));   // extra storeys draw from their own stream so the rest of the map stays the same
      const base = (f - 1) * FLOOR2, sx0 = f === 1 ? x + 2.2 : x + w - 2.2 - n * 0.5 - 1.6;
      for (let k = 0; k < n; k++) addRect(sx0 + k * 0.5, cyc - 0.65, 0.5, 1.3, base, base + rise * (k + 1), 'step', 'concrete');
      // slab with a stairwell hole over the upper part of the stair
      const top = f * FLOOR2, hx0 = sx0 + 1.2, hx1 = sx0 + n * 0.5, hy0 = cyc - 0.8, hy1 = cyc + 0.8, X0 = x - 0.3, X1 = x + w + 0.3, Y0 = y - 0.3, Y1 = y + h + 0.3;
      for (const [rx, ry, rw, rhh] of [[X0, Y0, hx0 - X0, Y1 - Y0], [hx1, Y0, X1 - hx1, Y1 - Y0], [hx0, Y0, hx1 - hx0, hy0 - Y0], [hx0, hy1, hx1 - hx0, Y1 - hy1]]) addRect(rx, ry, rw, rhh, top - 0.3, top, 'roof', 'slab');
      // the storey above; the top floor of the station has a door in the front wall that opens onto the sky bridge
      const b2 = top, sl = 3.6, dr = sky && f === floors - 1;
      addWallLine(x, y, w, true, t, ht, mat, dr && fr === 'n' ? dI(w) : -1, b2, sl); addWallLine(x, y + h - t, w, true, t, ht, mat, dr && fr === 's' ? dI(w) : -1, b2, sl);
      addWallLine(x, y + t, h - 2 * t, false, t, ht, mat, dr && fr === 'w' ? dI(h - 2 * t) : -1, b2, sl); addWallLine(x + w - t, y + t, h - 2 * t, false, t, ht, mat, dr && fr === 'e' ? dI(h - 2 * t) : -1, b2, sl);
      if (dr) {
        const len = fr === 'n' || fr === 's' ? w : h - 2 * t, n2 = Math.max(1, Math.round(len / sl)), sg = len / n2, c = (dI(len) + 0.5) * sg;
        skyDoor = fr === 'n' ? { x: x + c, y, dx: 0, dy: -1 } : fr === 's' ? { x: x + c, y: y + h, dx: 0, dy: 1 } : fr === 'w' ? { x, y: y + t + c, dx: -1, dy: 0 } : { x: x + w, y: y + t + c, dx: 1, dy: 0 };
        skyDoor.lvl = b2;
      }
      if (w > 11 && f === 1) addWallLine(x + w * 0.6, y + t, h - 2 * t, false, 0.2, ht, 'wall', randi(0, ny - 1), b2, 2.6);   // a partition with a doorway upstairs
      rh = b2 + ht;
    }
    Math.random = rnd0;
    addRect(x - 0.3, y - 0.3, w + 0.6, h + 0.6, rh, rh + 0.3, 'roof', 'roof');
  }
  buildings.push({ x, y, w, h, mat, rh, two, skyDoor, station: style === 'station', estate: style === 'estate', neon: opt && opt.neon !== undefined ? opt.neon : randi(0, 2), obs: obstacles.slice(s0), wins: buildings.windows.slice(w0) });
}
// the island is the same every round: all map generation runs on a fixed-seed random stream
const MAP_SEED = 9;
let mapRng = null;   // the random stream while the map is being made (seed, numbers used so far, skip n numbers)
function mulberry32(a) {
  const seed = a;
  const f = function () { f.calls++; a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.seed = seed; f.calls = 0;
  f.skip = (n) => { a = a + Math.imul(0x6D2B79F5, n) | 0; f.calls += n; };
  return f;
}
function generateMap() {
  const real = Math.random;
  Math.random = mapRng = mulberry32(typeof window !== 'undefined' && window.MAP_SEED !== undefined ? window.MAP_SEED : MAP_SEED);
  try { generateMapRaw(); } finally { Math.random = real; mapRng = null; }
}
function stationStairs(st) {
  const f = railAt(st.s), sx = -f.dy * st.side, sy = f.dx * st.side, gAt = (lx) => hAt(f.x + f.dx * lx + sx * 4.3, f.y + f.dy * lx + sy * 4.3);
  let run = 16; for (let k = 0; k < 4; k++) run = clamp((f.h - gAt(-20 - run)) / 0.36, 12, 36);
  st.run = run; st.g0 = gAt(-20 - run);
}
function generateMapRaw() {
  obstacles = []; buildings = []; buildings.windows = []; bushes = []; roads = []; HM = null;
  grid = Array.from({ length: GN * GN }, () => []);
  genRoads();
  genRail();
  const overlaps = (x, y, w, h, m) => buildings.some((b) => x < b.x + b.w + m && x + w + m > b.x && y < b.y + b.h + m && y + h + m > b.y);
  const nearRail = (x, y, w, h, m) => railDist(x + w / 2, y + h / 2) < Math.hypot(w, h) / 2 + m;
  // two train stations beside the elevated line: a big hall next to the stairs, with a lobby
  for (const frac of [0.12, 0.62]) {
    // the big hall tries a few spots beside the line (along / out) so the winding track still leaves room
    const HV = [[36, 20], [36, 25], [30, 22], [44, 23]];
    for (let k = 0; k < 740; k++) {
      const big = k < 640, kk = big ? k >> 2 : k - 640, hv = HV[k & 3], s = rail.len * (frac + Math.floor(kk / 2) * 0.004), side = kk % 2 ? -1 : 1;
      const w = big ? 38 : 22, h = big ? 18 : 12, pb = pathAt(rail, big ? s - hv[0] : s);
      const cx = pb.x - pb.dy * (big ? hv[1] : 13) * side, cy = pb.y + pb.dx * (big ? hv[1] : 13) * side;
      const x = cx - w / 2, y = cy - h / 2;
      if (rectHitsRoad(x, y, w, h, big ? 2 : 3) || overlaps(x, y, w, h, 8) || rectNearRiver(x, y, w, h, big ? 8 : 12) || islandD(cx, cy) < 25) continue;
      let clash = false;   // keep the hall off the stairs and the platform (both are straight in the station frame) and off the curving line itself
      const f0 = pathAt(rail, s), inR = (px, py, m) => px > x - m && px < x + w + m && py > y - m && py < y + h + m;
      for (let lx = big ? -62 : -22; lx <= 22 && !clash; lx += 2) for (const lat of [0, 2.5, 4.3, 6.2]) {
        const px = f0.x + f0.dx * lx - f0.dy * lat * side, py = f0.y + f0.dy * lx + f0.dx * lat * side, q = pathAt(rail, s + lx);
        if (inR(px, py, 1.5) || inR(q.x, q.y, 3)) clash = true;
      }
      // the line must not curve back over the stairs (they run straight on in the station frame)
      if (!clash) {
        const cur = []; for (let d = -84; d <= 34; d += 1) cur.push(pathAt(rail, s + d));
        const clear = (lx, lat, m) => { const px = f0.x + f0.dx * lx - f0.dy * lat * side, py = f0.y + f0.dy * lx + f0.dx * lat * side; for (const q of cur) if (d2(px, py, q.x, q.y) < m * m) return false; return true; };
        for (let lx = -58; lx <= -20 && !clash; lx += 1.5) for (const lat of [2.7, 4.3, 5.9]) if (!clear(lx, lat, 2.65)) { clash = true; break; }
        // the foot of the stairs needs a street: keep it away from flyover ramps
        for (const lx of [-42, -50, -58]) { const px = f0.x + f0.dx * lx - f0.dy * 4.3 * side, py = f0.y + f0.dy * lx + f0.dx * 4.3 * side; if (bridges.some((b) => b.pts.some((bp) => d2(bp.x, bp.y, px, py) < 24 * 24))) clash = true; }
      }
      if (big) {   // the front must leave room for the sky walk beside the stairs (frame lz >= 8.6 everywhere)
        for (const [qx, qy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) if ((-(qx - f0.x) * f0.dy + (qy - f0.y) * f0.dx) * side < 8.6) clash = true;
      }
      if (clash) continue;
      const vx = pb.x - cx, vy = pb.y - cy, front = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'w' : 'e') : (vy < 0 ? 'n' : 's');
      addBuilding(x, y, w, h, 'station', { front, neon: 0, sky: big, floors: big ? 3 : 2 });
      rail.stations.push({ s, x: cx, y: cy, side, big, front, name: frac < 0.5 ? 'STASIUN UTARA' : 'STASIUN SELATAN', bld: buildings[buildings.length - 1] });
      break;
    }
  }
  estate = null;
  genEstate();
  // streets for the rest of the island, clear of water, stations, the harbour site and the estate
  {
    const rv = flyBridge && flyBridge.reserve, stairs = [];
    for (const st of rail.stations) { const f = pathAt(rail, st.s); for (let lx = -62; lx <= 24; lx += 6) stairs.push({ x: f.x + f.dx * lx - f.dy * 4.3 * st.side, y: f.y + f.dy * lx + f.dx * 4.3 * st.side }); }
    addTownStreets((x, y) => islandD(x, y) < 26 || Math.hypot(x - WORLD / 2, y - WORLD / 2) < CITY_R2 - 4 || riverD(x, y) < 17 || inEstate(x, y, 16) || (rv && d2(x, y, rv.x, rv.y) < 82 * 82)
      || stairs.some((q) => d2(x, y, q.x, q.y) < 17 * 17) || buildings.some((b) => distRect(x, y, b.x, b.y, b.w, b.h) < 13));
  }
  // futuristic towers in the middle of the island (solid, not enterable)
  let tries = 0;
  let nTow = 0;
  while (nTow < Math.round(20 * SQK) && tries++ < 3000) {
    const w = rand(11, 18), h = rand(11, 18), a = rand(0, Math.PI * 2), r = rand(18, 118) * SQK;
    const x = WORLD / 2 + Math.cos(a) * r - w / 2, y = WORLD / 2 + Math.sin(a) * r - h / 2;
    if (rectHitsRoad(x, y, w, h, 5) || overlaps(x, y, w, h, 9) || nearRail(x, y, w, h, 8) || rectNearRiver(x, y, w, h, 12) || inEstate(x + w / 2, y + h / 2, 20)) continue;
    nTow++;
    const o = addRect(x, y, w, h, 0, rand(26, 48), 'tower', 'tower');
    const ant = addObs({ kind: 'circle', x: x + w / 2, y: y + h / 2, r: 0.25, base: o.ht, ht: o.ht + 6.3, type: 'antenna' });
    buildings.push({ x, y, w, h, tower: true, mat: 'tower', obs: [o, ant], wins: [] });
  }
  // apartment blocks fill the rest of the city, out to the first stretch of the avenues
  const aptClash = (x, y, w, h) => islandD(x + w / 2, y + h / 2) < 40 || rectHitsRoad(x, y, w, h, 4.2) || rectNearRiver(x, y, w, h, 11) || overlaps(x, y, w, h, 4.6) || nearRail(x, y, w, h, 7) || inEstate(x + w / 2, y + h / 2, 34) || (flyBridge && flyBridge.reserve && Math.hypot(x + w / 2 - flyBridge.reserve.x, y + h / 2 - flyBridge.reserve.y) < 60);
  let nApt = addApartments(62, CITY_R2 * 0.99, aptClash);
  // downtown: tightly packed blocks of enterable buildings along the central streets
  tries = 0; let nDown = 0;
  while (nDown < Math.round(85 * Math.sqrt(CNTK)) && tries++ < 9000) {
    const w = rand(9, 15), h = rand(8, 12), q = randomRoadSpot();
    if (Math.hypot(q.x - WORLD / 2, q.y - WORLD / 2) > 135 * SQK) continue;
    const side = Math.random() < 0.5 ? -1 : 1, gap = q.r.w / 2 + rand(3.5, 6) + Math.max(w, h) / 2;
    const x = q.x - q.dy * gap * side - w / 2, y = q.y + q.dx * gap * side - h / 2;
    if (islandD(x, y) < 14 || rectHitsRoad(x, y, w, h, 2.5) || rectNearRiver(x, y, w, h, 10)) continue;
    if (overlaps(x, y, w, h, 3.5) || nearRail(x, y, w, h, 8) || inEstate(x + w / 2, y + h / 2, Math.hypot(w, h) / 2 + 8)) continue;
    if (flyBridge && flyBridge.reserve && Math.hypot(x + w / 2 - flyBridge.reserve.x, y + h / 2 - flyBridge.reserve.y) < 55) continue;
    addBuilding(x, y, w, h); nDown++;
  }
  nApt += addApartments(95, CITY_R2 * 1.5, aptClash);
  // houses: most of them line the roads (towns), some scattered
  tries = 0;
  while (buildings.length < Math.round(28 * CNTK) + nDown + nApt && tries++ < Math.round(4000 * CNTK)) {
    const w = rand(8, 16), h = rand(7, 12);
    let x, y;
    if (Math.random() < 0.75) {
      const q = randomRoadSpot(), side = Math.random() < 0.5 ? -1 : 1, gap = q.r.w / 2 + rand(4, 10) + Math.max(w, h) / 2;
      x = q.x - q.dy * gap * side - w / 2; y = q.y + q.dx * gap * side - h / 2;
    } else { x = rand(15, WORLD - 15 - w); y = rand(15, WORLD - 15 - h); }
    if (x < 12 || y < 12 || x + w > WORLD - 12 || y + h > WORLD - 12) continue;
    if (Math.min(islandD(x, y), islandD(x + w, y), islandD(x, y + h), islandD(x + w, y + h)) < 12) continue;
    if (rectHitsRoad(x, y, w, h, 3) || rectNearRiver(x, y, w, h, 10)) continue;
    if (overlaps(x, y, w, h, 7) || nearRail(x, y, w, h, 7)) continue;
    if (inEstate(x + w / 2, y + h / 2, Math.hypot(w, h) / 2 + 8)) continue;
    if (flyBridge && flyBridge.reserve && Math.hypot(x + w / 2 - flyBridge.reserve.x, y + h / 2 - flyBridge.reserve.y) < 55) continue;   // keep the harbour site free
    addBuilding(x, y, w, h);
  }
  // terrain: hills between the roads, flat pads under the roads and houses
  makeHills();
  buildHeightmap();
  buildOverIndex();
  for (const b of buildings) { for (const o of b.obs) o.gy = b.gz; for (const wn of b.wins) wn.gy = b.gz + (wn.lift || 0); }
  railHeights();
  buildRailGrid();
  // station canopy columns are solid
  for (const st of rail.stations) {
    // staircase: a gentle slope (about 20 degrees) from the ground up to the platform
    stationStairs(st);
    const p = railAt(st.s), nx = -p.dy * st.side, ny = p.dx * st.side;
    for (const lx of [-18, -6, 6, 18]) {
      const x = p.x + p.dx * lx + nx * 6, y = p.y + p.dy * lx + ny * 6, g = hAt(x, y);
      const o = addObs({ kind: 'circle', x, y, r: 0.2, base: 0, ht: 1, type: 'column' });
      o.gy = g; o.base = p.h - g; o.ht = p.h + 4.8 - g;
    }
  }
  // bridge railings: invisible posts so cars and people can't drive or step off the sides
  // posts every 0.75 m (half the deck point spacing), always standing on the deck itself: on a ramp the ground at the
  // railing line can be lower than the deck, which used to leave the posts below a car's bumper
  for (const br of bridges) for (const sg of [-1, 1]) for (let i = br.v0; i <= br.v1; i++) for (const t of i < br.v1 ? [0, 0.5] : [0]) {
    const p = br.pts[i], q = br.pts[Math.min(br.v1, i + 1)], px = lerp(p.x, q.x, t), py = lerp(p.y, q.y, t), off = br.w / 2 + 1.6;
    // river bridges: the post reaches 3 m down so nobody slides down the embankment under the railing
    const dn = br.over ? 0.1 : 3, o = addObs({ kind: 'circle', x: px - p.dy * sg * off, y: py + p.dx * sg * off, r: 0.35, base: 0, ht: 1.0 + dn, type: 'bridgepost' });
    o.gy = (br.hy ? lerp(br.hy[i], br.hy[Math.min(br.v1, i + 1)], t) : ROAD_H) - dn;
  }
  // road flyovers: columns under the hollow deck (clear of the road below) and end walls where the solid ramp begins
  for (const br of bridges) {
    if (!br.over) continue;
    br.cols = [];
    const others = roads.filter((q) => q !== br.r);
    const clearOfRoads = (x, y) => others.every((q) => polyNear(q, x, y).d > q.w / 2 + 1.6);
    for (let i = 2; i < br.pts.length - 2; i += 6) {
      if (!br.hol[i]) continue;
      const p = br.pts[i];
      for (const sg of [-1, 1]) {
        const x = p.x - p.dy * sg * (br.w / 2 - 0.6), y = p.y + p.dx * sg * (br.w / 2 - 0.6), g = hAt(x, y), top = br.hy[i] - 0.85;
        if (top - g < 1.5 || !clearOfRoads(x, y)) continue;
        const o = addObs({ kind: 'circle', x, y, r: 0.65, base: 0, ht: top - g, type: 'column' }); o.gy = g;
        br.cols.push({ x, y, bed: g - 0.3, top });
      }
    }
    for (let i = 1; i < br.pts.length; i++) {
      if (br.hol[i] === br.hol[i - 1]) continue;
      const k = br.hol[i] ? Math.min(br.pts.length - 1, i + 2) : Math.max(0, i - 3), p = br.pts[k];
      for (let l = -(br.w / 2 + 2); l <= br.w / 2 + 2.01; l += 0.9) {
        const x = p.x - p.dy * l, y = p.y + p.dx * l, g = hAt(x, y), top = br.hy[k] - 0.9;
        if (top - g < 0.6) continue;
        const o = addObs({ kind: 'circle', x, y, r: 0.55, base: 0, ht: top - g, type: 'abut' }); o.gy = g;
      }
      (br.abuts || (br.abuts = [])).push(k);
    }
  }
  const insideBuilding = (x, y, m) => nearBld(x, y).some((b) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m);
  // pylons under the elevated rail
  for (let d = 0; d < rail.len; d += 15) {
    const p = railAt(d);
    if (onRoad(p.x, p.y, 1.2) || buildings.some((b) => p.x > b.x - 1 && p.x < b.x + b.w + 1 && p.y > b.y - 1 && p.y < b.y + b.h + 1)) continue;
    // the column stops under the deck (heights are relative to the ground it stands on), so it never pokes up through the train
    const o = addObs({ kind: 'circle', x: p.x, y: p.y, r: 0.7, ht: 1, type: 'pylon', ang: Math.atan2(p.dy, p.dx), deck: p.h });
    o.gy = obsGround(o); o.ht = Math.max(1, p.h - 1.15 - o.gy);
  }
  genDetails();
  // petrol stations get their ground first, then apartments, shop houses and offices fill every block on the island
  planPumps();
  genLuxury();
  fillIsland();
  finishLuxury();
  // shipping containers
  tries = 0; let cont = 0;
  while (cont < 24 && tries++ < Math.round(1500 * CNTK)) {
    const long = 6.1, short = 2.45, rot = Math.random() < 0.5;
    const w = rot ? long : short, h = rot ? short : long;
    const x = rand(10, WORLD - 10 - w), y = rand(10, WORLD - 10 - h);
    if (rectHitsRoad(x, y, w, h, 2) || pumpSites.some((q) => d2(x, y, q.x, q.y) < 400) || insideBuilding(x + w / 2, y + h / 2, 6)) continue;
    if (!circleFree(x + w / 2, y + h / 2, 5)) continue;
    if (Math.max(hAt(x, y), hAt(x + w, y + h), hAt(x + w, y), hAt(x, y + h)) - Math.min(hAt(x, y), hAt(x + w, y + h), hAt(x + w, y), hAt(x, y + h)) > 1.0) continue;
    const o = addRect(x, y, w, h, 0, 2.6, 'container', 'container');
    o.color = pick([0x9a5444, 0x52708c, 0x5d7754, 0xb09a5e, 0x80807a]);
    cont++;
  }
  // crates & low cover walls
  tries = 0; let crates = 0;
  while (crates < 70 && tries++ < Math.round(4000 * CNTK)) {
    const s = rand(1.2, 2.0);
    const low = Math.random() < 0.35;
    let w = low ? s * 2.6 : s, h = low ? 0.5 : s;
    if (low && Math.random() < 0.5) [w, h] = [h, w];
    const x = rand(5, WORLD - 5 - w), y = rand(5, WORLD - 5 - h);
    if (rectHitsRoad(x, y, w, h, 1) || Math.hypot(x - WORLD / 2, y - WORLD / 2) < CITY_R2 * 1.2) continue;
    if (insideBuilding(x + w / 2, y + h / 2, 3)) continue;
    if (!circleFree(x + w / 2, y + h / 2, Math.max(w, h) / 2 + 2.5)) continue;
    addRect(x, y, w, h, 0, low ? 1.1 : rand(1.0, 1.9), low ? 'cover' : 'crate', low ? 'concrete' : 'crate');
    crates++;
  }
  // trees & rocks
  tries = 0; let round = 0;
  while (round < Math.round(620 * CNTK) && tries++ < Math.round(11000 * CNTK)) {
    const tree = Math.random() < 0.68;
    const r = tree ? rand(0.25, 0.42) : rand(0.7, 2.3);
    const x = rand(4, WORLD - 4), y = rand(4, WORLD - 4);
    if (LUX.keep.some((q) => d2(q.x, q.y, x, y) < q.r * q.r)) continue;   // nothing in front of the landmarks
    if (onRoad(x, y, r + 3) || insideBuilding(x, y, r + 2.6) || pumpSites.some((q) => d2(x, y, q.x, q.y) < 15 * 15) || (tree ? railDist(x, y) < 7 : Math.hypot(x - WORLD / 2, y - WORLD / 2) < CITY_R2 * 1.2)) continue;
    if (!circleFree(x, y, tree ? 2.6 : r + 2.5)) continue;
    addObs({ kind: 'circle', x, y, r, ht: tree ? 9.4 : r * 1.4, type: tree ? 'tree' : 'rock', s: tree ? rand(0.8, 1.35) : 1, pine: Math.random() < 0.45 });
    round++;
  }
  // street lamps along the roads (alternating sides)
  for (const r of roads) {
    let side = 1;
    for (let d = 10; d < r.len - 6; d += 30) {
      const p = pathAt(r, d), off = r.w / 2 + 1.4;
      const x = p.x - p.dy * off * side, y = p.y + p.dx * off * side;
      side = -side;
      if (!circleFree(x, y, 0.8) || onRoad(x, y, 0.3) || pumpSites.some((q) => d2(x, y, q.x, q.y) < 196)) continue;
      addObs({ kind: 'circle', x, y, r: 0.14, ht: 7, type: 'lamp', ang: Math.atan2(p.dy, p.dx), side: -side });
    }
  }
  for (const o of obstacles) gridAdd(o);
  genZiplines();
  tries = 0;
  while (bushes.length < Math.round(320 * CNTK) && tries++ < Math.round(6000 * CNTK)) {
    const r = rand(0.9, 1.7);
    const x = rand(4, WORLD - 4), y = rand(4, WORLD - 4);
    if (onRoad(x, y, r) || insideBuilding(x, y, r)) continue;
    if (!circleFree(x, y, 0.5) || LUX.keep.some((q) => q.r < 12 && d2(q.x, q.y, x, y) < q.r * q.r)) continue;
    if (bushes.some((b) => d2(b.x, b.y, x, y) < (b.r + r) ** 2)) continue;
    if (pumpSites.some((s) => d2(s.x, s.y, x, y) < 196)) continue;
    bushes.push({ x, y, r });
  }
}
// loot for one match: new places and new items every time, on the same island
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
function clearLoot() { if (loot) for (const l of loot) scene.remove(l.mesh); loot = []; }   // loot models are shared, nothing to free
function lootLabel(l) {
  if (l.type === 'weapon') return WEAPONS[l.id].name;
  if (l.type === 'ammo') return `Peluru ${AMMO[l.ammo].name} ×${l.amount}`;
  if (l.type === 'heal') return HEALS[l.id].name;
  if (l.type === 'nade') return NADES[l.id].name + (l.amount > 1 ? ` ×${l.amount}` : '');
  if (l.type === 'att') return ATTS[l.id].name;
  if (l.type === 'helmet') return `Helm Lv.${l.level}`;
  if (l.type === 'vest') return `Rompi Lv.${l.level}`;
  return SCOPES[l.level];
}

// ---------- world meshes ----------
let worldGroup = null;
// Big sets are split into map tiles: one InstancedMesh spanning the whole island has a bounding sphere that is
// always on screen, so every tree/window/blade on the map went through the vertex shader twice a frame (view + shadow).
// Per-tile meshes let the camera and the sun's small shadow box skip everything they can't see.
const INST_TILE = 200;
const _im = new T.Matrix4(), _ip = new T.Vector3();
function instanced(geo, mat, list, setter, shadow) {
  if (!list.length) return;
  const mats = [], cols = [];
  list.forEach((o, i) => {
    dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    const col = setter(o, dummy, i);
    dummy.updateMatrix(); mats.push(dummy.matrix.clone()); cols.push(col ? col.clone() : null);
  });
  const buckets = new Map();
  if (list.length > 45) {
    mats.forEach((m, i) => { _ip.setFromMatrixPosition(m); const k = Math.floor(_ip.x / INST_TILE) + ',' + Math.floor(_ip.z / INST_TILE); let b = buckets.get(k); if (!b) buckets.set(k, b = []); b.push(i); });
  } else buckets.set('all', mats.map((m, i) => i));
  for (const idx of buckets.values()) {
    const m = new T.InstancedMesh(geo, mat, idx.length);
    idx.forEach((i, j) => { m.setMatrixAt(j, mats[i]); if (cols[i]) m.setColorAt(j, cols[i]); });
    if (m.instanceColor) for (let j = 0; j < idx.length; j++) if (!cols[idx[j]]) m.setColorAt(j, WHITE_C);
    m.castShadow = shadow !== false; m.receiveShadow = true;
    m.computeBoundingSphere();
    worldGroup.add(m);
  }
}
const WHITE_C = new T.Color(1, 1, 1);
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
// free the GPU memory of a model that is gone for good. Shared geometries and materials stay.
let sharedRes = null;
function disposeTree(root, keepGeo) {
  if (!sharedRes) sharedRes = new Set([GEO, WG, SP_GEO, MAT, GM, { SP_MAT }].flatMap((k) => Object.values(k)));
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose();
    if (!keepGeo && o.geometry && !sharedRes.has(o.geometry)) o.geometry.dispose();
    if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (!sharedRes.has(m)) m.dispose();
  });
}
// palms: one trunk and one crown each, leaning a little
function palmTrees(list) {
  const c1 = new T.Color(0x6f9a4a), c2 = new T.Color(0x86a855), c3 = new T.Color(0x5d8a45);
  const lean = (o) => [Math.sin(o.x * 1.7) * 0.07, Math.cos(o.y * 1.3) * 0.07];
  instanced(GEO.palmTrunk, MAT.palmTrunk, list, (o, d) => { const [a, b] = lean(o); d.position.set(o.x - b * o.h / 2, o.g + o.h / 2 - 0.1, o.y + a * o.h / 2); d.rotation.set(a, 0, b); d.scale.set(0.24, o.h, 0.24); });
  instanced(GEO.palm, MAT.palm, list, (o, d) => { const [a, b] = lean(o); d.position.set(o.x - b * o.h, o.g + o.h - 0.15, o.y + a * o.h); d.rotation.set(a, o.x * 2.1, b); d.scale.setScalar(o.s); return pick([c1, c2, c3]); });
}
function buildWorldMeshes() {
  if (worldGroup) { scene.remove(worldGroup); disposeTree(worldGroup); }
  worldGroup = new T.Group();
  scene.add(worldGroup);
  buildGroundMesh();
  buildZipMeshes(worldGroup);
  buildDetailMeshes(worldGroup);
  // roads: smooth ribbons that follow the terrain (shoulders, asphalt, edge lines, centre dashes)
  const shoulderMat = std({ map: TEX.asphalt, color: 0xc9c3ae, roughness: 1 });
  const PAVE_W = 4.25, kerbM = std({ color: 0xe6e8e9, roughness: 0.8 });
  roads.forEach((r, k) => {
    const e = !k ? 0 : r.town === 2 ? 0.014 : r.town ? 0.01 : 0.006;
    // on a bridge the road is flat at deck height, elsewhere it follows the ground
    const H = (lift) => (i, x, y) => { const dk = bridgeDeckAt(r, r.cum[Math.min(i, r.cum.length - 1)]); return (dk === null ? hAt(x, y) : dk) + lift; };
    worldGroup.add(ribbon(r, -r.w / 2 - 1.3, r.w / 2 + 1.3, 0, shoulderMat, { across: 6, vLen: 5, uScale: r.w / 5, height: H(0.02 + e) }));
    worldGroup.add(ribbon(r, -r.w / 2, r.w / 2, 0, MAT.road, { across: 6, vLen: 5, uScale: r.w / 5, height: H(0.04 + e) }));
    // pavements on both sides of every street (not on highways, ramps or inside the estate, which has its own)
    // pavements, kerbs and curb lights stop where they would run across another road at the same level (junctions, ramp feet)
    const cut = (x, y) => { if (roadDistEx(x, y, r) > 0.3) return false; const dk = typeof overDeck === 'function' ? overDeck(x, y) : null; return dk === null || dk - hAt(x, y) < 1.5; };
    for (const sgn of [-1, 1]) worldGroup.add(ribbon(r, sgn * (r.w / 2 - 0.55), sgn * (r.w / 2 - 0.4), 0, MAT.line, { across: 1, height: H(0.05 + e), skip: cut }));
    if (!r.tol && !r.ramp && !r.estate) for (const sgn of [-1, 1]) {
      worldGroup.add(ribbon(r, sgn < 0 ? -r.w / 2 - PAVE_W : r.w / 2 + 0.85, sgn < 0 ? -r.w / 2 - 0.85 : r.w / 2 + PAVE_W, 0, MAT.pave, { across: 2, uScale: 1.5, vLen: 2.4, height: H(0.075 + e), skip: cut }));
      worldGroup.add(ribbon(r, sgn < 0 ? -r.w / 2 - 0.9 : r.w / 2 + 0.52, sgn < 0 ? -r.w / 2 - 0.52 : r.w / 2 + 0.9, 0, kerbM, { across: 1, height: H(0.12 + e), skip: cut }));
    }
    // wide roads: double median line; the dashes below separate the two lanes each way
    if (r.w >= 13) {
      for (const o of [-0.22, 0.22]) worldGroup.add(ribbon(r, o - 0.06, o + 0.06, 0, MAT.line, { across: 1, height: H(0.05 + e), skip: cut }));
    }
    // neon curb lights only where there is no stone kerb: toll roads, ramps and the estate
    if (r.tol || r.ramp || r.estate) for (const sgn of [-1, 1]) worldGroup.add(ribbon(r, sgn * (r.w / 2 + 0.5), sgn * (r.w / 2 + 0.78), 0, MAT.neonCyan, { across: 1, height: H(0.075 + e), skip: cut }));
  });
  buildRiverMeshes(worldGroup);
  // centre dashes: at deck height on bridges and flyovers, and left out inside junctions
  const dashes = [];
  for (const r of roads) for (let d = 3; d < r.len - 3; d += 8) {
    const p = pathAt(r, d); if (roadDistEx(p.x, p.y, r) < 0.5) { const dk0 = overDeck(p.x, p.y); if (dk0 === null || dk0 - hAt(p.x, p.y) < 1.5) continue; }
    const dk = bridgeDeckAt(r, d), da = bridgeDeckAt(r, d - 1.6), db = bridgeDeckAt(r, d + 1.6); p.h0 = dk === null ? hAt(p.x - p.dx * 1.6, p.y - p.dy * 1.6) : (da === null ? dk : da) + 0.03; p.h1 = dk === null ? hAt(p.x + p.dx * 1.6, p.y + p.dy * 1.6) : (db === null ? dk : db) + 0.03; p.w = r.w; dashes.push(p);
  }
  const lanes = [], thin = [];
  for (const p of dashes) if (p.w >= 13) for (const s of p.w >= 19 ? [-2 / 3, -1 / 3, 1 / 3, 2 / 3] : [-0.5, 0.5]) lanes.push(Object.assign({}, p, { x: p.x - p.dy * s * p.w / 2, y: p.y + p.dx * s * p.w / 2 })); else thin.push(p);
  for (const [mat, list] of [[MAT.dash, thin], [MAT.line, lanes]]) instanced(GEO.box, mat, list, (p, o) => {
    const h0 = p.h0, h1 = p.h1;
    o.position.set(p.x, (h0 + h1) / 2 + 0.07, p.y);
    o.rotation.order = 'YXZ'; o.rotation.y = -Math.atan2(p.dy, p.dx); o.rotation.z = Math.atan2(h1 - h0, 3.2);
    o.scale.set(3.2, 0.02, 0.18);
  }, false);
  instanced(GEO.box, MAT.floor, buildings.filter((b) => !b.apt), (b, d) => { d.position.set(b.x + b.w / 2, b.gz + 0.04, b.y + b.h / 2); d.scale.set(b.w, 0.08, b.h); }, false);
  // foundation skirt so houses on slopes don't float
  instanced(GEO.box, MAT.concrete, buildings, (b, d) => { d.position.set(b.x + b.w / 2, b.gz - 1.5, b.y + b.h / 2); d.scale.set(b.w + 0.4, 3.0, b.h + 0.4); });
  const rectSet = (o, d) => { d.position.set(o.x + o.w / 2, o.gy + (o.base + o.ht) / 2, o.y + o.h / 2); d.scale.set(o.w, o.ht - o.base, o.h); };
  const byMat = (m) => obstacles.filter((o) => o.kind === 'rect' && o.mat === m);
  // each house has its own paint: soft cream, terracotta, mint, sky blue... (the wall texture is grey, so the tint shows)
  const PAINT = [0xfff1d6, 0xf4c9a4, 0xe9b08e, 0xcfe3cf, 0xc4dcea, 0xf6e3a8, 0xe8cfd2, 0xffffff, 0xd9d2c4].map((c) => new T.Color(c));
  const paintOf = new Map(); for (const b of buildings) if (b.obs) for (const o of b.obs) paintOf.set(o, PAINT[Math.abs(Math.floor(b.x * 7.3 + b.y * 3.1)) % PAINT.length]);
  const paintSet = (o, d) => { rectSet(o, d); return paintOf.get(o) || WHITE_C; };
  instanced(GEO.box, MAT.wall, byMat('wall'), paintSet);
  instanced(GEO.box, MAT.brick, byMat('brick'), paintSet);
  instanced(GEO.box, MAT.roof, byMat('roof'), rectSet);
  instanced(GEO.box, std({ color: 0xdfe3e6, roughness: 0.8 }), byMat('slab'), rectSet);   // floor slabs between storeys: plain concrete, no roof texture on the thin edge
  instanced(GEO.box, MAT.crate, byMat('crate'), rectSet);
  instanced(GEO.box, MAT.concrete, byMat('concrete'), rectSet);
  instanced(GEO.box, MAT.container, byMat('container'), (o, d) => { rectSet(o, d); return new T.Color(o.color); });
  instanced(GEO.box, MAT.glass, buildings.windows, (w, d) => { d.position.set(w.x + w.w / 2, w.gy + 1.55, w.y + w.h / 2); d.scale.set(Math.max(w.w, 0.05) * (w.w > w.h ? 0.92 : 0.3), 1.1, Math.max(w.h, 0.05) * (w.h > w.w ? 0.92 : 0.3)); }, false);
  // flat modern roofs with a soft neon strip along the edge
  const NEON = [0x74d6f5, 0xf5b26b, 0x9be8c0].map((c) => new T.Color(c));
  const houses = buildings.filter((b) => !b.tower);
  const edges = [];
  buildTiledRoofs();
  for (const b of houses) {
    if (pitched(b)) continue;
    const y = b.gz + (b.rh || 3.2) + 0.35, c = NEON[b.station ? 0 : b.neon];
    edges.push({ x: b.x + b.w / 2, y: b.y - 0.32, h: y, sx: b.w + 0.7, sz: 0.1, c }, { x: b.x + b.w / 2, y: b.y + b.h + 0.32, h: y, sx: b.w + 0.7, sz: 0.1, c });
    edges.push({ x: b.x - 0.32, y: b.y + b.h / 2, h: y, sx: 0.1, sz: b.h + 0.7, c }, { x: b.x + b.w + 0.32, y: b.y + b.h / 2, h: y, sx: 0.1, sz: b.h + 0.7, c });
  }
  instanced(GEO.box, MAT.neon, edges, (e, d) => { d.position.set(e.x, e.h, e.y); d.scale.set(e.sx, 0.09, e.sz); return e.c; }, false);
  // towers: glass facades, glowing rings, antenna with a red light
  const towers = buildings.filter((b) => b.tower && !b.apt && !b.villa).map((b) => b.obs[0]);
  buildApartments();
  instanced(GEO.box, MAT.tower, towers, (o, d) => { d.position.set(o.x + o.w / 2, o.gy + o.ht / 2, o.y + o.h / 2); d.scale.set(o.w, o.ht, o.h); });
  const rings = [];
  towers.forEach((o, i) => { for (let hh = 9; hh < o.ht - 2; hh += 9) rings.push({ o, hh, c: NEON[i % 2] }); rings.push({ o, hh: o.ht - 0.4, c: NEON[(i + 1) % 2] }); });
  instanced(GEO.box, MAT.neon, rings, (r, d) => { d.position.set(r.o.x + r.o.w / 2, r.o.gy + r.hh, r.o.y + r.o.h / 2); d.scale.set(r.o.w + 0.25, 0.22, r.o.h + 0.25); return r.c; }, false);
  instanced(GEO.cyl, MAT.metal, towers, (o, d) => { d.position.set(o.x + o.w / 2, o.gy + o.ht + 3, o.y + o.h / 2); d.scale.set(0.15, 6, 0.15); });
  instanced(GEO.sphere, MAT.redLight, towers, (o, d) => { d.position.set(o.x + o.w / 2, o.gy + o.ht + 6.1, o.y + o.h / 2); d.scale.setScalar(0.3); }, false);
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
  // street lamps: slim pole, arm over the road, warm light head
  const lamps = obstacles.filter((o) => o.type === 'lamp');
  const armDir = (o) => ({ x: Math.sin(o.ang) * o.side, y: -Math.cos(o.ang) * o.side });
  instanced(GEO.cyl, MAT.metal, lamps, (o, d) => { d.position.set(o.x, o.gy + 3.3, o.y); d.scale.set(0.09, 6.6, 0.09); });
  instanced(GEO.box, MAT.metal, lamps, (o, d) => { const a = armDir(o); d.position.set(o.x + a.x * 0.8, o.gy + 6.55, o.y + a.y * 0.8); d.rotation.y = -Math.atan2(a.y, a.x); d.scale.set(1.7, 0.08, 0.1); });
  instanced(GEO.box, MAT.lampHead, lamps, (o, d) => { const a = armDir(o); d.position.set(o.x + a.x * 1.55, o.gy + 6.47, o.y + a.y * 1.55); d.rotation.y = -Math.atan2(a.y, a.x); d.scale.set(0.6, 0.07, 0.24); }, false);
  // elevated rail: deck, side skirts, glowing guide beam, pylons
  if (rail) {
    const H = (i) => rail.h[i];
    const deckDS = new T.MeshStandardMaterial({ color: 0xc8c9c6, roughness: 0.8, side: T.DoubleSide });
    const underM = new T.MeshStandardMaterial({ color: 0x8f959b, roughness: 0.7, metalness: 0.3, side: T.DoubleSide });
    worldGroup.add(ribbon(rail, -2.4, 2.4, 0, deckDS, { across: 2, height: (i) => H(i), vLen: 8, cast: true }));
    worldGroup.add(ribbon(rail, -2.4, 2.4, 0, underM, { across: 1, height: (i) => H(i) - 1.1, cast: true }));
    for (const sg of [-1, 1]) worldGroup.add(ribbon(rail, sg * 2.4, sg * 2.4, 0, deckDS, { across: 1, height: (i, x, y, j) => H(i) - (j ? 0 : 1.1) }));
    // underside: neon strips and cross-ribs so the viaduct looks solid from below
    for (const sg of [-1, 1]) worldGroup.add(ribbon(rail, sg * 1.7, sg * 1.85, 0, MAT.guide, { across: 1, height: (i) => H(i) - 1.12 }));
    const ribs = [];
    for (let d = 0; d < rail.len; d += 4) { const q = railAt(d); ribs.push(q); }
    instanced(GEO.box, underM, ribs, (q, o) => { o.position.set(q.x, q.h - 1.28, q.y); o.rotation.y = -Math.atan2(q.dy, q.dx); o.scale.set(0.35, 0.3, 4.6); }, false);
    worldGroup.add(ribbon(rail, -0.35, 0.35, 0, MAT.guide, { across: 1, height: (i) => H(i) + 0.03 }));
    // parapet: a low metal wall with a clear glass screen on top and a neon handrail (solid, see railParapet)
    const parG = new T.MeshStandardMaterial({ color: 0xa8d8ee, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide });
    const atPlatform = (x, y) => rail.stations.some((st) => { const { lx, lz } = stationLocal(st, x, y); return lx > -20.3 && lx < 20.3 && lz > 0 && lz < 6; });
    for (const sg of [-1, 1]) {
      worldGroup.add(ribbon(rail, sg * 2.3, sg * 2.4, 0, MAT.metal, { across: 1, height: (i, x, y, j) => H(i) + (j ? 0.5 : 0) }));
      worldGroup.add(ribbon(rail, sg * 2.36, sg * 2.36001, 0, parG, { across: 1, height: (i, x, y, j) => H(i) + (j ? RAIL_PARAPET : 0.5), skip: atPlatform }));
      worldGroup.add(ribbon(rail, sg * 2.28, sg * 2.44, 0, MAT.guide, { across: 1, height: (i) => H(i) + RAIL_PARAPET, skip: atPlatform }));
    }
    const pyl = obstacles.filter((o) => o.type === 'pylon');
    instanced(GEO.cyl, MAT.deck, pyl, (o, d) => { const hh = o.deck - 1.1 - o.gy; d.position.set(o.x, o.gy + hh / 2, o.y); d.scale.set(0.7, hh, 0.7); });
    instanced(GEO.box, MAT.deck, pyl, (o, d) => { d.position.set(o.x, o.deck - 1.4, o.y); d.rotation.y = -o.ang; d.scale.set(1.4, 0.7, 4.2); });
    // stations: platform, canopy with neon edge, columns, escalator, name sign
    for (const st of rail.stations) {
      const p = railAt(st.s), nx = -p.dy * st.side, ny = p.dx * st.side, yaw = -Math.atan2(p.dy, p.dx);
      const g = new T.Group(); g.position.set(p.x, 0, p.y); g.rotation.y = yaw; worldGroup.add(g);
      const box = (mat, x, y, z, sx, sy, sz) => { const m = new T.Mesh(GEO.box, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
      const lz = st.side; // local +z is the left normal; side picks the hall side
      box(MAT.deck, 0, p.h - 0.25, lz * 4.3, 40, 0.5, 3.8);
      box(MAT.neon, 0, p.h + 0.02, lz * 2.45, 40, 0.06, 0.12).material = MAT.neonCyan;
      box(MAT.canopy, 0, p.h + 4.8, lz * 2.6, 44, 0.25, 7.6);
      // lit ceiling under the canopy (the underside only gets bounce light, which read as a dark olive slab)
      if (!MAT.ceilLit) { MAT.ceilLit = new T.MeshStandardMaterial({ color: 0xe9edf0, emissive: 0xc9d2d8, emissiveIntensity: 0.6, roughness: 0.6 }); MAT.ledStrip = new T.MeshBasicMaterial({ color: 0xe6fbff }); }
      { const c = box(MAT.ceilLit, 0, p.h + 4.66, lz * 2.6, 43.6, 0.04, 7.3); c.castShadow = false; }
      for (const zz of [0.4, 2.6, 4.8]) { const l = box(MAT.ledStrip, 0, p.h + 4.63, lz * zz, 42, 0.02, 0.12); l.castShadow = false; }
      box(MAT.neonCyan, 0, p.h + 4.62, lz * 6.4, 44, 0.08, 0.1);
      for (const x of [-18, -6, 6, 18]) box(MAT.metal, x, p.h + 2.4, lz * 6.0, 0.25, 4.8, 0.25);
      // staircase down to the ground: real steps, side walls, neon handrails
      {
        const run = st.run, g0 = st.g0, n = Math.max(10, Math.round(run / 0.5)), sw = 3.0, zc = lz * 4.3, ang = Math.atan2(p.h - g0, run), len = Math.hypot(run, p.h - g0);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n, top = lerp(g0, p.h, t) + 0.1, x = -20 - run + t * run;
          box(MAT.concrete, x, (top + g0 - 0.4) / 2, zc, run / n + 0.02, top - g0 + 0.4, sw);
        }
        for (const sg of [-1, 1]) {
          const zz = zc + sg * (sw / 2 + 0.08);
          const wl = box(MAT.metal, -20 - run / 2, (g0 + p.h) / 2 + 0.55, zz, len, 0.14, 0.14); wl.rotation.z = ang;
          const nl = box(MAT.neonCyan, -20 - run / 2, (g0 + p.h) / 2 + 0.62, zz, len, 0.05, 0.05); nl.rotation.z = ang;
          for (let k = 0; k <= 6; k++) { const t = k / 6; box(MAT.metal, -20 - run + t * run, lerp(g0, p.h, t) + 0.5, zz, 0.08, 1.0, 0.08); }
        }
        box(MAT.neonCyan, -20.2, p.h + 0.04, zc, 0.12, 0.05, sw);
      }
      const sign = new T.Mesh(new T.PlaneGeometry(9, 1.3), new T.MeshBasicMaterial({ map: stationSign(st.name), transparent: true }));
      sign.position.set(0, p.h + 5.5, lz * 6.42); if (lz < 0) sign.rotation.y = Math.PI; g.add(sign);
      const sign2 = sign.clone(); sign2.position.z = lz * -1.2; sign2.rotation.y = lz < 0 ? 0 : Math.PI; g.add(sign2);
    }
  }
  const trees = obstacles.filter((o) => o.type === 'tree');
  const g1 = new T.Color(0x5a7a45), g2 = new T.Color(0x6b8a4e), g3 = new T.Color(0x4d6c40);
  const isPalm = (t) => t.pine, broad = trees.filter((t) => !isPalm(t)), palms = trees.filter(isPalm);
  // one list for all parts of every crown: a map tile then needs one draw call for its leaves and one for its wood
  const g4 = new T.Color(0x7a9150), g5 = new T.Color(0x4f6a45), leaves = [], wood = [];
  for (const o of broad) {
    const s = o.s, z = o.gy + 0.4, L = (x, h, y, w, t, r, c) => leaves.push({ x: o.x + x * s, z: z + h * s, y: o.y + y * s, w: w * s, t: t * s, r, c: pick(c) });
    L(0, 5.6, 0, 2.6, 2.3, o.x, [g1, g2, g3]); L(1, 4.6, -0.7, 1.9, 1.6, 0, [g1, g2, g3]); L(-0.9, 4.9, 0.7, 1.7, 1.5, o.y, [g1, g4, g5]); L(0.2, 6.9, 0.3, 1.5, 1.4, o.x + o.y, [g2, g4]);
    wood.push({ x: o.x, z: o.gy + 2.4 * s, y: o.y, w: 1, t: 4.8 * s + 0.4, r: 0 }, { x: o.x + 0.5 * s, z: z + 3.9 * s, y: o.y, w: 0.45, t: 1.8 * s, r: -0.7 });
  }
  instanced(GEO.trunk, MAT.trunk, wood, (o, d) => { d.position.set(o.x, o.z, o.y); d.scale.set(o.w, o.t, o.w); d.rotation.set(0, 0, o.r); });
  instanced(GEO.crown, MAT.crown, leaves, (o, d) => { d.position.set(o.x, o.z, o.y); d.scale.set(o.w, o.t, o.w); d.rotation.y = o.r; return o.c; });
  palmTrees(palms.map((o) => ({ x: o.x, y: o.y, g: o.gy, h: 6.2 * o.s + 1.2, s: 2.7 + 0.5 * o.s })));
  instanced(WG.rock, MAT.rock, obstacles.filter((o) => o.type === 'rock'), (o, d) => { d.position.set(o.x, o.gy + o.r * 0.25 + o.r * 0.45, o.y); d.scale.set(o.r * 1.05, o.r * 0.95, o.r * 1.05); d.rotation.set(o.x, o.y, 0); });
  const b1 = new T.Color(0x5f7c46), b2 = new T.Color(0x506d42), b3 = new T.Color(0x6e8a4e);
  instanced(GEO.bush, MAT.bush, bushes, (b, d) => { d.position.set(b.x, hAt(b.x, b.y) + b.r * 0.4, b.y); d.scale.set(b.r, b.r * 0.8, b.r); return pick([b1, b2, b3]); }, false);
  // grass clumps and wildflowers (amount depends on the graphics option)
  {
    const q = typeof opts !== 'undefined' ? opts.gfx : 'high';
    const n = Math.round((q === 'low' ? 2500 : q === 'mid' ? (MOBILE ? 7000 : 10000) : (MOBILE ? 12000 : 24000)) * Math.min(CNTK, MOBILE ? 1.8 : 2.4));
    const tufts = [];
    for (let i = 0; i < n; i++) {
      const x = rand(2, WORLD - 2), y = rand(2, WORLD - 2);
      if (islandD(x, y) < 4 || inWater(x, y) || onRoad(x, y, 1.5) || nearBld(x, y).some((b) => x > b.x - 2 && x < b.x + b.w + 2 && y > b.y - 2 && y < b.y + b.h + 2)) continue;
      tufts.push({ x, y, s: rand(0.6, 1.25), r: rand(0, 6.3) });
    }
    const grassMat = std({ vertexColors: true, side: T.DoubleSide, roughness: 1 });
    const t1 = new T.Color(0x6c8547), t2 = new T.Color(0x7f9352), t3 = new T.Color(0x8f985c);
    instanced(WG.blades, grassMat, tufts, (t, d) => { d.position.set(t.x, hAt(t.x, t.y) - 0.02, t.y); d.rotation.y = t.r; d.scale.set(t.s, t.s, t.s); return pick([t1, t2, t3]); }, false);
    const flowers = [];
    for (let i = 0; i < n / 10; i++) {
      const cx = rand(5, WORLD - 5), cy = rand(5, WORLD - 5);
      if (islandD(cx, cy) < 8 || inWater(cx, cy) || onRoad(cx, cy, 2)) continue;
      const col = pick([0xe8e6df, 0xe0c45a, 0xa58cc4, 0xd88a7a]);
      for (let k = 0; k < 5; k++) { const x = cx + rand(-1.2, 1.2), y = cy + rand(-1.2, 1.2); flowers.push({ x, y, c: new T.Color(col) }); }
    }
    instanced(WG.flower, std({ color: 0xffffff, roughness: 0.8 }), flowers, (f, d) => { d.position.set(f.x, hAt(f.x, f.y) + 0.3, f.y); return f.c; }, false);
  }
  buildStreetProps(worldGroup);
  buildLuxury();
  optimiseWorld();
}
// ---------- draw-call and distance optimisation for the static world ----------
// 1) loose static meshes (station parts, rails, signs, kerbs...) are merged per material per map tile
// 2) every world mesh gets a draw distance from its size, so small things stop drawing where they'd be specks
// 3) tree crowns switch to a low-poly version in distant tiles
const _ws = new T.Sphere(), _wsv = new T.Vector3();
let worldCull = [];
function optimiseWorld() {
  const dyn = new Set([...(typeof turbines !== 'undefined' ? turbines : []), zipTrolley, ...luxDyn].filter(Boolean));
  bakeStatic(worldGroup, (c) => dyn.has(c), (c) => {
    if (!c.geometry.boundingSphere) c.geometry.computeBoundingSphere();
    _wsv.copy(c.geometry.boundingSphere.center).applyMatrix4(c.matrixWorld);
    return ':' + Math.floor(_wsv.x / INST_TILE) + ',' + Math.floor(_wsv.z / INST_TILE);
  });
  worldGroup.updateMatrixWorld(true);
  worldCull = [];
  worldGroup.traverse((o) => {
    if (!o.isMesh || dyn.has(o) || (o.parent && dyn.has(o.parent))) return;
    let sph;
    if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sph = o.boundingSphere.clone(); }
    else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sph = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); }
    // size of one piece: instance scale x geometry radius, or the whole mesh for merged ones
    let piece = sph.radius;
    if (o.isInstancedMesh) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      let sc = 0; const m = new T.Matrix4(), v = new T.Vector3();
      const n = Math.min(o.count, 16); for (let i = 0; i < n; i++) { o.getMatrixAt(i, m); v.setFromMatrixScale(m); sc += Math.max(v.x, v.y, v.z); }
      piece = o.geometry.boundingSphere.radius * sc / n;
    }
    if (sph.radius > INST_TILE * 0.9 && !o.isInstancedMesh) piece = Math.max(piece, 30);   // long ribbons (roads) stay
    const maxD = o.userData.maxD || (piece < 0.4 ? 110 : piece < 1.2 ? 200 : piece < 3 ? 340 : piece < 8 ? 560 : o.isInstancedMesh && o.material !== MAT.tower && o.material !== MAT.neon ? 820 : 1e9);
    const e = { o, c: sph.center, r: sph.radius, maxD };
    const lo = o.isInstancedMesh && (o.geometry === GEO.crown ? GEO.crownLo : o.geometry === GEO.palm ? GEO.palmLo : o.geometry === GEO.bush ? GEO.bushLo : null);
    if (lo) { e.hi = o.geometry; e.lo = lo; }
    if (maxD < 1e9 || e.hi) worldCull.push(e);
  });
}
// draw distance of small things per graphics setting
const VIEW_K = MOBILE ? { low: 0.42, mid: 0.56, high: 0.7, ultra: 0.9 } : { low: 0.7, mid: 0.85, high: 1, ultra: 1 };
// how far tree crowns and bushes keep their round shape
const LEAF_K = MOBILE ? { low: -1, mid: 25, high: 70, ultra: 160 } : { low: 60, mid: 150, high: 230, ultra: 230 };
// tree crowns cast their shadow with the low-poly shape: the outline is the same and it is less than half the work
{
  const draw = renderer.shadowMap.render, swapped = [];
  renderer.shadowMap.render = function () {
    for (const e of worldCull) if (e.hi && e.o.geometry === e.hi) { e.o.geometry = e.lo; swapped.push(e); }
    draw.apply(this, arguments);
    for (const e of swapped) e.o.geometry = e.hi;
    swapped.length = 0;
  };
}
let worldCullI = 0;
function updateWorldCull(force) {
  if (!worldCull.length) return;
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  // a slice per frame; zoomed scopes see further
  const zoom = 72 / Math.max(10, camera.fov);
  const n = force ? worldCull.length : Math.min(worldCull.length, 160);
  for (let k = 0; k < n; k++) {
    const e = worldCull[worldCullI++ % worldCull.length];
    const d = Math.max(0, Math.hypot(e.c.x - cx, e.c.y - cy, e.c.z - cz) - e.r);
    e.o.visible = d < e.maxD * VIEW_K[opts.gfx] * zoom;
    if (e.hi) { const g = d > LEAF_K[opts.gfx] * zoom ? e.lo : e.hi; if (e.o.geometry !== g) e.o.geometry = g; }
  }
}

