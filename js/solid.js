'use strict';
// Benda padat bertinggi: pemain bisa berdiri dan mendarat di atap, menara, kontainer, peti, batu,
// rel layang, peron stasiun, eskalator dan atap kereta. Hanya tumbuhan yang bisa ditembus.
const STEP_UP = 0.45;
const NO_SUPPORT = { tree: 1, lamp: 1, pole: 1, pylon: 1, antenna: 1, column: 1, bridgepost: 1, sign: 1, palm: 1, turbine: 1, watertower: 1, crane: 1, abut: 1 };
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
    if (d < bd) { bd = d; best = { d, h: lerp(rail.h[i], rail.h[(i + 1) % n], t), px: a.x + vx * t, py: a.y + vy * t }; }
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
    if (Math.abs(x - st.x) > 95 || Math.abs(y - st.y) > 95) continue;
    const { lx, lz, f } = stationLocal(st, x, y);
    if (lx > -20 && lx < 20 && lz > 2.2 && lz < 6.25 && f.h <= maxH) best = Math.max(best, f.h);
    // canopy roof over the platform and the track
    if (lx > -22 && lx < 22 && lz > -1.2 && lz < 6.4 && f.h + 4.93 <= maxH) best = Math.max(best, f.h + 4.93);
    // staircase: a smooth ramp from the ground (lx = -20 - run) up to the platform at lx = -20
    if (st.run && lx > -20 - st.run - 0.6 && lx <= -20 && lz > 2.7 && lz < 5.9) {
      const top = lerp(st.g0, f.h, clamp((lx + 20 + st.run) / st.run, 0, 1)) + 0.12;
      if (top <= maxH) best = Math.max(best, top);
    }
  }
  return best;
}
// ---------- train cars: walkable floor and roof, walls with doors, gangways between cars ----------
function trainCarLocal(car, x, y) {
  const a = -car.rotation.y, dx = x - car.position.x, dy = y - car.position.z;
  return { lx: dx * Math.cos(a) + dy * Math.sin(a), ly: -dx * Math.sin(a) + dy * Math.cos(a) };
}
function carBase(car, lx) { return car.position.y + lx * Math.sin(car.rotation.z); }
function trainDoorOpen(side) { return train && train.stopT > 0 && train.door > 0.6 && side === train.doorSide; }
function nearDoor(lx, m) { return Math.abs(lx - TR.DOORS[0]) < TR.DOOR_HW - m || Math.abs(lx - TR.DOORS[1]) < TR.DOOR_HW - m; }
function trainOver(x, y) {
  if (!train) return false;
  for (let i = 0; i < train.cars.length; i++) {
    const car = train.cars[i], l = trainCarLocal(car, x, y);
    if (Math.abs(l.lx) < CAR_LEN / 2 + CAR_GAP / 2 + 0.1 && Math.abs(l.ly) < TR.OUT_W) return true;
  }
  return false;
}
function trainSupport(x, y, maxH) {
  let best = -1e9;
  if (!train) return best;
  for (let i = 0; i < train.cars.length; i++) {
    const car = train.cars[i], l = trainCarLocal(car, x, y), sp = carSpan(i);
    if (Math.abs(l.lx) > sp.hl + 1.5 || Math.abs(l.ly) > TR.OUT_W) continue;
    const base = carBase(car, l.lx), roof = base + TR.ROOF, floor = base + TR.FLOOR;
    const inBody = l.lx > sp.x0 && l.lx < sp.x1;
    if (inBody && roof <= maxH) best = Math.max(best, roof);
    else if ((inBody || (Math.abs(l.ly) < TR.GANG_HW + 0.05 && ((!sp.head && l.lx >= sp.x1 && l.lx < sp.hl + CAR_GAP / 2 + 0.05) || (!sp.tail && l.lx <= sp.x0 && l.lx > -sp.hl - CAR_GAP / 2 - 0.05)))) && floor <= maxH) best = Math.max(best, floor);
  }
  return best;
}
// is (x, y, h) inside a solid part of a car? windows / open doors count as open unless solidGlass
function trainShell(x, y, h, solidGlass) {
  if (!train) return false;
  for (let i = 0; i < train.cars.length; i++) {
    const car = train.cars[i];
    if (Math.abs(h - car.position.y - 1.6) > 2) continue;
    const l = trainCarLocal(car, x, y), sp = carSpan(i);
    if (Math.abs(l.lx) > sp.hl + 1 || Math.abs(l.ly) > TR.OUT_W + 0.05) continue;
    const hb = h - carBase(car, l.lx), aly = Math.abs(l.ly);
    if (hb < -0.2 || hb > TR.ROOF + 0.05) continue;
    if (l.lx > sp.x1 || l.lx < sp.x0) {
      if ((l.lx > sp.x1 && sp.head) || (l.lx < sp.x0 && sp.tail)) return true;   // nose
      continue;                                                                   // gangway gap
    }
    if (hb < TR.FLOOR || hb > TR.CEIL - 0.02) return true;                       // floor / roof
    if (aly > TR.IN_W - 0.06) {                                                   // side wall
      if (nearDoor(l.lx, 0) && hb < TR.DOOR_H) { if (!trainDoorOpen(Math.sign(l.ly))) return true; continue; }
      if (hb > TR.WIN0 && hb < TR.WIN1 && !solidGlass) continue;
      return true;
    }
    // end walls
    const endX = (end) => end > 0 ? sp.x1 : sp.x0;
    for (const end of [1, -1]) {
      const nose = end > 0 ? sp.head : sp.tail, ex = endX(end);
      if (Math.abs(l.lx - ex) < 0.14) { if (nose || aly > TR.GANG_HW || hb > 2.3) return true; }
    }
  }
  return false;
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
  const od = overDeck(x, y);
  if (od !== null && od <= maxH && od > best) best = od;
  if (rail && railGrid) {
    const r = railNear(x, y);
    // inside a car the floor is the car's own floor: the deck under it can poke above it in a dip of the line
    if (r && r.d < 2.4 && r.h <= maxH && !trainOver(x, y)) best = Math.max(best, r.h);
    best = Math.max(best, stationSupport(x, y, maxH), trainSupport(x, y, maxH));
  }
  return best;
}
// vertical motion: gravity, landing on surfaces, stepping up small ledges, fall damage
function verticalMove(e, dt) {
  const g0 = hAt(e.x, e.y);
  // around a road flyover the ground under you jumps between the deck-high ramp and the road below:
  // keep the absolute height so walkers stay on whichever level they are on
  const nearO = overDeck(e.x, e.y, 7) !== null;
  if ((nearO || e.wasOver) && e.zAbs !== undefined && Math.abs(e.x - e.zx) + Math.abs(e.y - e.zy) < 3 && Math.abs(g0 + e.jy - e.zAbs) > 0.9) e.jy = Math.max(0, e.zAbs - g0);
  e.wasOver = nearO;
  // inside a train car the ground far below changes under you as you walk: keep the absolute height instead
  if (e.onCar && e.zAbs !== undefined && Math.abs(e.x - e.zx) + Math.abs(e.y - e.zy) < 3 && trainOver(e.x, e.y)) e.jy = Math.max(0, e.zAbs - g0);
  const feet = g0 + e.jy;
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
  e.zAbs = g0 + e.jy; e.zx = e.x; e.zy = e.y;
  e.onCar = floor > 0.5 && trainOver(e.x, e.y);
}
// does this obstacle overlap the entity's body vertically?
function overlapsBody(e, o) {
  const feet = gH(e), top = feet + bodyTop(e);
  const ob = o.gy + o.base, ot = o.gy + o.ht;
  return ot > feet + STEP_UP && ob < top;
}
// local-frame box push (used for car walls and benches)
function pushLocal(l, x0, x1, y0, y1, r) {
  const cx = clamp(l.lx, x0, x1), cy = clamp(l.ly, y0, y1), dx = l.lx - cx, dy = l.ly - cy, dd = dx * dx + dy * dy;
  if (dd >= r * r) return false;
  if (dd > 1e-8) { const d = Math.sqrt(dd); l.lx = cx + dx / d * r; l.ly = cy + dy / d * r; }
  else {
    const m = [l.lx - x0 + r, x1 - l.lx + r, l.ly - y0 + r, y1 - l.ly + r], k = m.indexOf(Math.min(...m));
    if (k === 0) l.lx = x0 - r; else if (k === 1) l.lx = x1 + r; else if (k === 2) l.ly = y0 - r; else l.ly = y1 + r;
  }
  return true;
}
// train cars: walls, benches and end walls push people around; doors let them in and out at stations
// the viaduct has a solid parapet on both edges: people up on the deck cannot walk off it, except onto a station platform
const RAIL_PARAPET = 1.05;
function railParapet(e) {
  if (!railGrid) return;
  const r = railNear(e.x, e.y);
  if (!r || r.d < 0.01) return;
  const feet = gH(e), lim = 2.4 - 0.14 - e.r;
  if (r.d <= lim || r.d > 2.4 + e.r + 0.25 || feet < r.h - 0.35 || feet > r.h + RAIL_PARAPET + 0.2) return;
  for (const st of rail.stations || []) {
    if (Math.abs(e.x - st.x) > 95 || Math.abs(e.y - st.y) > 95) continue;
    const { lx, lz } = stationLocal(st, e.x, e.y);
    if (lx > -20.3 && lx < 20.3 && lz > 0) return;   // the platform edge stays open for boarding
  }
  const k = lim / r.d;
  e.x = r.px + (e.x - r.px) * k; e.y = r.py + (e.y - r.py) * k;
}
function collideElevated(e) {
  if (!rail) return;
  railParapet(e);
  if (!train) return;
  const feet = gH(e), top = feet + bodyTop(e);
  if (top < 5) return; // everything elevated is well above people on the ground
  for (let i = 0; i < train.cars.length; i++) {
    const car = train.cars[i], sp = carSpan(i);
    const l = trainCarLocal(car, e.x, e.y);
    if (Math.abs(l.lx) > sp.hl + 2.5 || Math.abs(l.ly) > TR.OUT_W + 1) continue;
    const base = carBase(car, l.lx), floor = base + TR.FLOOR, roof = base + TR.ROOF;
    if (feet >= roof - STEP_UP || top <= base + 0.05) continue;
    const r = e.r, ox = l.lx, oy = l.ly;
    const inside = feet > floor - 0.25 && Math.abs(l.ly) < TR.IN_W + 0.05 && l.lx > sp.x0 - (sp.tail ? 0 : CAR_GAP) && l.lx < sp.x1 + (sp.head ? 0 : CAR_GAP);
    if (inside) {
      const side = Math.sign(l.ly) || 1;
      // side walls, open only at an open door
      const lim = TR.IN_W - 0.07 - r;
      if (Math.abs(l.ly) > lim && !(nearDoor(l.lx, r * 0.6) && trainDoorOpen(side)) && l.lx > sp.x0 && l.lx < sp.x1) l.ly = side * lim;
      // benches
      for (const [a, b] of benchSegs(sp)) { pushLocal(l, a, b, TR.BENCH_W, TR.IN_W, r); pushLocal(l, a, b, -TR.IN_W, -TR.BENCH_W, r); }
      // end walls (nose partitions, gangway door frames)
      for (const end of [1, -1]) {
        const nose = end > 0 ? sp.head : sp.tail, ex = end > 0 ? sp.x1 : sp.x0, w0 = ex - 0.12, w1 = ex + 0.12;
        if (nose) { if (end > 0 ? l.lx > ex - 0.12 - r : l.lx < ex + 0.12 + r) l.lx = end > 0 ? ex - 0.12 - r : ex + 0.12 + r; }
        else { pushLocal(l, w0, w1, TR.GANG_HW, TR.OUT_W + 0.3, r); pushLocal(l, w0, w1, -TR.OUT_W - 0.3, -TR.GANG_HW, r); }
      }
      // inside the gangway: stay between the bellows
      if ((l.lx > sp.x1 && !sp.head) || (l.lx < sp.x0 && !sp.tail)) l.ly = clamp(l.ly, -TR.GANG_HW + r, TR.GANG_HW - r);
    } else {
      // outside: the car body is a solid box (open doors let people step in from the platform)
      const ex0 = sp.tail ? -sp.hl - 0.4 : sp.x0, ex1 = sp.head ? sp.hl + 0.4 : sp.x1;
      if (l.lx < ex0 - r || l.lx > ex1 + r || Math.abs(l.ly) > TR.OUT_W + r) continue;
      const side = Math.sign(l.ly) || 1;
      if (nearDoor(l.lx, r * 0.6) && trainDoorOpen(side) && feet > floor - 0.7) continue;
      if (l.lx < ex0 || l.lx > ex1) pushLocal(l, ex0, ex1, -TR.OUT_W, TR.OUT_W, r);
      else l.ly = side * (TR.OUT_W + r);
    }
    if (l.lx !== ox || l.ly !== oy) {
      const a = -car.rotation.y;
      e.x = car.position.x + l.lx * Math.cos(a) - l.ly * Math.sin(a);
      e.y = car.position.z + l.lx * Math.sin(a) + l.ly * Math.cos(a);
    }
  }
}
// bullets: rail deck and train cars are solid
function elevatedBlocks(x, y, h) {
  if (h < 4) return false;
  { const od = overDeck(x, y); if (od !== null && h < od && h > od - 0.85) return true; }   // flyover slab
  if (!rail) return false;
  if (trainShell(x, y, h, false)) return true;
  const r = railNear(x, y);
  if (r && r.d < 2.4 && h < r.h && h > r.h - 1.1) return true;
  for (const st of rail.stations || []) {
    if (Math.abs(x - st.x) > 95 || Math.abs(y - st.y) > 95) continue;
    const { lx, lz, f } = stationLocal(st, x, y);
    if (lx > -20 && lx < 20 && lz > 2.2 && lz < 6.25 && h < f.h && h > f.h - 0.5) return true;
    if (lx > -22 && lx < 22 && lz > -1.2 && lz < 6.4 && h < f.h + 4.93 && h > f.h + 4.67) return true;
  }
  return false;
}

// is this entity standing on the floor or roof of a train car?
function trainRiding(e) {
  if (!train) return false;
  const feet = gH(e);
  for (const car of train.cars) {
    const l = trainCarLocal(car, e.x, e.y);
    if (Math.abs(l.lx) > CAR_LEN / 2 + 1 || Math.abs(l.ly) > TR.OUT_W) continue;
    const dh = feet - carBase(car, l.lx);
    if (Math.abs(dh - TR.FLOOR) < 0.4 || Math.abs(dh - TR.ROOF) < 0.4) return train.v > 0.5;
  }
  return false;
}
