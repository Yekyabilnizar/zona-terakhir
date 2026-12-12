'use strict';
// Benda padat bertinggi: pemain bisa berdiri dan mendarat di atap, menara, kontainer, peti, batu,
// rel layang, peron stasiun, eskalator dan atap kereta. Hanya tumbuhan yang bisa ditembus.
const STEP_UP = 0.45;
const NO_SUPPORT = { tree: 1, lamp: 1, pole: 1, pylon: 1, antenna: 1, column: 1 };
let railGrid = null;
const RAIL_CELL = 20;
function buildRailGrid() {
  railGrid = new Map();
  if (!rail) return;
  const n = rail.pts.length;
  for (let i = 0; i < n; i++) {
    const a = rail.pts[i], b = rail.pts[(i + 1) % n];
    const x0 = Math.floor((Math.min(a.x, b.x) - 3) / RAIL_CELL), x1 = Math.floor((Math.max(a.x, b.x) + 3) / RAIL_CELL);
    const y0 = Math.floor((Math.min(a.y, b.y) - 3) / RAIL_CELL), y1 = Math.floor((Math.max(a.y, b.y) + 3) / RAIL_CELL);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const k = cy * 1000 + cx;
      if (!railGrid.has(k)) railGrid.set(k, []);
      railGrid.get(k).push(i);
    }
  }
}
// nearest point on the rail centreline: distance and deck height there
function railNear(x, y) {
  if (!railGrid) return null;
  const list = railGrid.get(Math.floor(y / RAIL_CELL) * 1000 + Math.floor(x / RAIL_CELL));
  if (!list) return null;
  const n = rail.pts.length;
  let best = null, bd = 1e9;
  for (const i of list) {
    const a = rail.pts[i], b = rail.pts[(i + 1) % n];
    const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy || 1;
    const t = clamp(((x - a.x) * vx + (y - a.y) * vy) / l2, 0, 1);
    const d = Math.hypot(x - (a.x + vx * t), y - (a.y + vy * t));
    if (d < bd) { bd = d; best = { d, h: lerp(rail.h[i], rail.h[(i + 1) % n], t) }; }
  }
  return best;
}
// station platform (top = deck height) and the escalator ramp, in the station's local frame
function stationLocal(st, x, y) {
  if (!st.frame) { const p = railAt(st.s); st.frame = { x: p.x, y: p.y, dx: p.dx, dy: p.dy, h: p.h }; }
  const f = st.frame, rx = x - f.x, ry = y - f.y;
  return { lx: rx * f.dx + ry * f.dy, lz: (-rx * f.dy + ry * f.dx) * st.side, f };
}
function stationSupport(x, y, maxH) {
  let best = -1e9;
  if (!rail || !rail.stations) return best;
  for (const st of rail.stations) {
    if (Math.abs(x - st.x) > 60 || Math.abs(y - st.y) > 60) continue;
    const { lx, lz, f } = stationLocal(st, x, y);
    if (lx > -20 && lx < 20 && lz > 2.2 && lz < 6.25 && f.h <= maxH) best = Math.max(best, f.h);
    // canopy roof over the platform and the track
    if (lx > -22 && lx < 22 && lz > -1.2 && lz < 6.4 && f.h + 4.93 <= maxH) best = Math.max(best, f.h + 4.93);
    // escalator: from the ground at lx = -36 up to the platform at lx = -20
    if (lx > -36.5 && lx <= -20 && lz > 3.1 && lz < 5.5) {
      const g0 = hAt(f.x - f.dx * 36 + (-f.dy * st.side) * 4.3, f.y - f.dy * 36 + (f.dx * st.side) * 4.3);
      const top = lerp(g0, f.h, clamp((lx + 36) / 16, 0, 1)) + 0.18;
      if (top <= maxH) best = Math.max(best, top);
    }
  }
  return best;
}
// train car roofs (cars are about 3.2 m tall)
function trainCarLocal(car, x, y) {
  const a = -car.rotation.y, dx = x - car.position.x, dy = y - car.position.z;
  return { lx: dx * Math.cos(a) + dy * Math.sin(a), ly: -dx * Math.sin(a) + dy * Math.cos(a) };
}
function trainSupport(x, y, maxH) {
  let best = -1e9;
  if (!train) return best;
  for (const car of train.cars) {
    const top = car.position.y + 3.2;
    if (top > maxH) continue;
    const l = trainCarLocal(car, x, y);
    if (Math.abs(l.lx) < CAR_LEN / 2 && Math.abs(l.ly) < 1.5) best = Math.max(best, top);
  }
  return best;
}
// highest walkable surface under (x, y) that is not higher than maxH
function supportTop(x, y, maxH) {
  let best = hAt(x, y);
  for (const o of cellAt(x, y)) {
    if (NO_SUPPORT[o.type]) continue;
    const top = o.gy + o.ht;
    if (top > maxH || top <= best) continue;
    if (o.kind === 'circle') { const rr = o.r * 0.8; if (d2(x, y, o.x, o.y) < rr * rr) best = top; }
    else if (x > o.x - 0.05 && x < o.x + o.w + 0.05 && y > o.y - 0.05 && y < o.y + o.h + 0.05) best = top;
  }
  if (rail && railGrid) {
    const r = railNear(x, y);
    if (r && r.d < 2.4 && r.h <= maxH) best = Math.max(best, r.h);
    best = Math.max(best, stationSupport(x, y, maxH), trainSupport(x, y, maxH));
  }
  return best;
}
// vertical motion: gravity, landing on surfaces, stepping up small ledges, fall damage
function verticalMove(e, dt) {
  const g0 = hAt(e.x, e.y), feet = g0 + e.jy;
  const floor = supportTop(e.x, e.y, feet + STEP_UP) - g0;
  if (e.jv > 0 || e.jy > floor + 0.002) {
    e.jv -= 20 * dt; e.jy += e.jv * dt;
    // head bump on ceilings while jumping
    if (e.jv > 0 && blocked3(e.x, e.y, g0 + e.jy + bodyTop(e) + 0.05)) e.jv = 0;
    if (e.jy <= floor) {
      const impact = -e.jv;
      e.jy = floor; e.jv = 0;
      if (impact > 12.5 && e.alive && !e.drop) damage(e, (impact - 12.5) * 7, null);
      if (impact > 6 && e.isPlayer) footstep(e);
    }
  } else { e.jy = floor; e.jv = 0; }
  e.air = e.jy - floor;
}
// does this obstacle overlap the entity's body vertically?
function overlapsBody(e, o) {
  const feet = gH(e), top = feet + bodyTop(e);
  const ob = o.gy + o.base, ot = o.gy + o.ht;
  return ot > feet + STEP_UP && ob < top;
}
// rail deck, platforms and train cars push the entity sideways
function collideElevated(e) {
  if (!rail) return;
  const feet = gH(e), top = feet + bodyTop(e);
  if (top < 5) return; // everything elevated is well above people on the ground
  if (train) {
    for (const car of train.cars) {
      const base = car.position.y, ctop = base + 3.2;
      if (ctop <= feet + STEP_UP || base >= top) continue;
      const l = trainCarLocal(car, e.x, e.y), hx = CAR_LEN / 2 + e.r, hy = 1.5 + e.r;
      if (Math.abs(l.lx) < hx && Math.abs(l.ly) < hy) {
        const a = -car.rotation.y, ny = (l.ly >= 0 ? hy : -hy);
        e.x = car.position.x + l.lx * Math.cos(a) - ny * Math.sin(a);
        e.y = car.position.z + l.lx * Math.sin(a) + ny * Math.cos(a);
      }
    }
  }
}
// carry people standing on a moving train car
function carryOnTrain(car, dx, dy, dyaw) {
  if (!entities) return;
  const top = car.position.y + 3.2;
  for (const e of entities) {
    if (!e.alive || e.vehicle || e.drop) continue;
    if (Math.abs(gH(e) - top) > 0.35) continue;
    const l = trainCarLocal(car, e.x, e.y);
    if (Math.abs(l.lx) < CAR_LEN / 2 + 0.2 && Math.abs(l.ly) < 1.6) { e.x += dx; e.y += dy; e.angle += dyaw; }
  }
}
// bullets: rail deck and train cars are solid
function elevatedBlocks(x, y, h) {
  if (!rail || h < 4) return false;
  const r = railNear(x, y);
  if (r && r.d < 2.4 && h < r.h && h > r.h - 1.1) return true;
  for (const st of rail.stations || []) {
    if (Math.abs(x - st.x) > 60 || Math.abs(y - st.y) > 60) continue;
    const { lx, lz, f } = stationLocal(st, x, y);
    if (lx > -20 && lx < 20 && lz > 2.2 && lz < 6.25 && h < f.h && h > f.h - 0.5) return true;
    if (lx > -22 && lx < 22 && lz > -1.2 && lz < 6.4 && h < f.h + 4.93 && h > f.h + 4.67) return true;
  }
  return false;
}
