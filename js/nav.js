'use strict';
// ---------- jalan untuk bot: peta lorong 1 m, rute menuju zona, rute pendek mengitari dinding, tempat berlindung ----------
const NN = WORLD;               // cells per side, 1 m each
let navOpen = null;             // 1 = a person can stand here
let navRoom = null;             // for cars: 0 = no room, 1 = open ground, 2 = road
const navI = (x, y) => clamp(y | 0, 0, NN - 1) * NN + clamp(x | 0, 0, NN - 1);
const navFree = (x, y) => navOpen[navI(x, y)] === 1;
const NAV8 = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];

// made once, together with the island
function buildNav() {
  navOpen = new Uint8Array(NN * NN); navRoom = new Uint8Array(NN * NN);
  // land (the coast check is slow, so test every 4 m and fill)
  for (let y = 0; y < NN; y += 4) for (let x = 0; x < NN; x += 4) {
    if (islandD(x + 2, y + 2) < 4) continue;
    for (let j = y; j < Math.min(NN, y + 4); j++) navOpen.fill(1, j * NN + x, j * NN + Math.min(NN, x + 4));
  }
  navRoom.set(navOpen);
  const block = (grid, o, pad) => {
    const k = o.kind === 'circle', r = k ? o.r + pad : pad;
    const x0 = Math.max(0, Math.ceil((k ? o.x - r : o.x - r) - 0.5)), x1 = Math.min(NN - 1, Math.floor((k ? o.x + r : o.x + o.w + r) - 0.5));
    const y0 = Math.max(0, Math.ceil((k ? o.y - r : o.y - r) - 0.5)), y1 = Math.min(NN - 1, Math.floor((k ? o.y + r : o.y + o.h + r) - 0.5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!k || d2(x + 0.5, y + 0.5, o.x, o.y) < r * r) grid[y * NN + x] = 0;
  };
  for (const o of obstacles) {
    const g = o.kind === 'circle' ? hAt(o.x, o.y) : hAt(o.x + o.w / 2, o.y + o.h / 2), lo = o.gy + o.base - g, hi = o.gy + o.ht - g;
    if (lo > 1.4 || hi < STEP_UP) continue;   // overhead, or low enough to step on
    block(navOpen, o, 0.28); block(navRoom, o, 1.4);
  }
  for (const r of roads) for (let d = 0; d < r.len; d += 1) {
    const p = pathAt(r, d), h = r.w / 2;
    for (let o = -h; o <= h; o += 0.7) { const i = navI(p.x - p.dy * o, p.y + p.dx * o); if (navRoom[i]) navRoom[i] = 2; }
  }
}

// ---------- route to the next safe circle: distance maps shared by all bots, one for walking and one for cars ----------
// They are worked out a little every frame (a full map at once would be a visible hitch).
const NAV_FAR = 65535;
const navField = { ready: null, goal: null }, navCar = { ready: null, goal: null }, navWork = [];
function navGoal(x, y, r) {
  if (!navOpen) return;
  navWork.length = 0;
  navQueue(navField, navOpen, x, y, r); navQueue(navCar, navRoom, x, y, r);
}
function navQueue(field, grid, x, y, r) {
  const dist = field.spare || new Uint16Array(NN * NN); field.spare = null; dist.fill(NAV_FAR);
  const q = Array.from({ length: 29 }, () => []), R = Math.max(3, r * 0.6);
  for (let j = Math.floor(y - R); j <= y + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) {
    if (i < 0 || j < 0 || i >= NN || j >= NN || d2(i, j, x, y) > R * R || !grid[j * NN + i]) continue;
    dist[j * NN + i] = 0;
    if (d2(i, j, x, y) > (R - 2) * (R - 2)) q[0].push(j * NN + i);   // only the rim has to spread outwards
  }
  navWork.push({ field, grid, dist, q, d: 0, empty: 0, goal: { x, y, r } });
}
function navStep(ms) {
  const w = navWork[0];
  if (!w) return;
  const t0 = performance.now(), { dist, q, grid } = w, cars = w.field === navCar, B = q.length;
  while (w.empty < B) {
    const b = q[w.d % B];
    if (!b.length) { w.d++; w.empty++; continue; }
    w.empty = 0;
    for (let n = 0; n < 1000 && b.length; n++) {
      const c = b.pop();
      if (dist[c] !== w.d) continue;
      const cx = c % NN, cy = (c / NN) | 0;
      for (let k = 0; k < 8; k++) {
        const dx = NAV8[k][0], dy = NAV8[k][1], cost = NAV8[k][2], x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= NN || y >= NN) continue;
        const i = c + dy * NN + dx;
        if (!grid[i] || (cost === 14 && (!grid[c + dx] || !grid[c + dy * NN]))) continue;   // no squeezing past corners
        const nd = w.d + (cars && grid[i] === 1 ? cost * 2 : cost);   // cars rather take the road
        if (nd < dist[i]) { dist[i] = nd; q[nd % B].push(i); }
      }
    }
    if (performance.now() - t0 > ms) return;
  }
  w.field.spare = w.field.ready; w.field.ready = dist; w.field.goal = w.goal; navWork.shift();
}
// nearest walkable cell around a point (a body leaning on a wall stands in a blocked cell)
function navSnap(x, y, grid, reach) {
  grid = grid || navOpen;
  const cx = clamp(x | 0, 0, NN - 1), cy = clamp(y | 0, 0, NN - 1);
  if (grid[cy * NN + cx]) return cy * NN + cx;
  let best = -1, bd = 1e9;
  for (let r = 1; r <= (reach || 2) && best < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const nx = cx + i, ny = cy + j;
    if (nx < 0 || ny < 0 || nx >= NN || ny >= NN || !grid[ny * NN + nx]) continue;
    const d = d2(nx + 0.5, ny + 0.5, x, y);
    if (d < bd) { bd = d; best = ny * NN + nx; }
  }
  return best;
}
// metres to walk to the safe circle from here (null while the map is being worked out)
function navDist(x, y) {
  if (!navField.ready) return null;
  const c = navSnap(x, y);
  return c < 0 || navField.ready[c] === NAV_FAR ? null : navField.ready[c] / 10;
}
// a point a few metres ahead on the route to the safe circle
function navAhead(x, y, steps, field, grid) {
  const f = (field || navField).ready;
  if (!f) return null;
  grid = grid || navOpen;
  let c = navSnap(x, y, grid, grid === navRoom ? 5 : 2);
  if (c < 0 || f[c] === NAV_FAR) return null;
  for (let k = 0; k < steps; k++) {
    let best = c;
    for (const [dx, dy, cost] of NAV8) {
      const nx = c % NN + dx, ny = ((c / NN) | 0) + dy;
      if (nx < 0 || ny < 0 || nx >= NN || ny >= NN) continue;
      const i = ny * NN + nx;
      if (cost === 14 && (!grid[c + dx] || !grid[c + dy * NN])) continue;
      if (grid[i] && f[i] < f[best]) best = i;
    }
    if (best === c) break;
    c = best;
    if (k > (grid === navRoom ? 4 : 1) && !navLine(x, y, c % NN + 0.5, ((c / NN) | 0) + 0.5, grid)) break;   // the straight line there would cut a corner
  }
  return { x: c % NN + 0.5, y: ((c / NN) | 0) + 0.5 };
}
// can someone walk straight from a to b?
function navLine(ax, ay, bx, by, grid) {
  grid = grid || navOpen;
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.6);
  for (let i = 1; i <= n; i++) if (!grid[navI(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)]) return false;
  return true;
}

// ---------- short route around walls and through doors (A*, limited search) ----------
const NAV_SPAN = 72, _nG = new Uint16Array(NAV_SPAN * NAV_SPAN), _nP = new Int8Array(NAV_SPAN * NAV_SPAN), _nQ = Array.from({ length: 1200 }, () => []);
function navPath(ax, ay, bx, by) {
  const s = navSnap(ax, ay), g = navSnap(bx, by, navOpen, 3);
  if (s < 0 || g < 0) return null;
  const sx = s % NN, sy = (s / NN) | 0, gx = g % NN, gy = (g / NN) | 0;
  if (Math.max(Math.abs(gx - sx), Math.abs(gy - sy)) > NAV_SPAN / 2 - 4) return null;
  const ox = ((sx + gx) >> 1) - NAV_SPAN / 2, oy = ((sy + gy) >> 1) - NAV_SPAN / 2, li = (x, y) => (y - oy) * NAV_SPAN + x - ox;
  const h = (x, y) => { const p = Math.abs(x - gx), q = Math.abs(y - gy); return 10 * Math.max(p, q) + 4 * Math.min(p, q); };
  _nG.fill(NAV_FAR); for (const q of _nQ) q.length = 0;
  _nG[li(sx, sy)] = 0; _nP[li(sx, sy)] = -1;
  let f = Math.min(1199, h(sx, sy)), n = 0, found = false;
  _nQ[f].push(sx, sy);
  while (f < 1200 && n < 2600) {
    const b = _nQ[f];
    if (!b.length) { f++; continue; }
    const y = b.pop(), x = b.pop(), c = li(x, y), gc = _nG[c];
    if (gc + h(x, y) < f) continue;   // an older, longer way to this cell
    n++;
    if (x === gx && y === gy) { found = true; break; }
    for (let k = 0; k < 8; k++) {
      const [dx, dy, cost] = NAV8[k], nx = x + dx, ny = y + dy;
      if (nx < ox || ny < oy || nx >= ox + NAV_SPAN || ny >= oy + NAV_SPAN || nx < 0 || ny < 0 || nx >= NN || ny >= NN) continue;
      if (!navOpen[ny * NN + nx] || (cost === 14 && (!navOpen[y * NN + nx] || !navOpen[ny * NN + x]))) continue;
      const i = li(nx, ny), ng = gc + cost;
      if (ng >= _nG[i]) continue;
      _nG[i] = ng; _nP[i] = k;
      const nf = ng + h(nx, ny);
      if (nf < 1200) _nQ[nf].push(nx, ny);
    }
  }
  if (!found) return null;
  // walk back, then keep only the corners
  const pts = [];
  for (let x = gx, y = gy, k; ; x -= NAV8[k][0], y -= NAV8[k][1]) { pts.push({ x: x + 0.5, y: y + 0.5 }); k = _nP[li(x, y)]; if (k < 0) break; }
  pts.reverse();
  const out = [];
  for (let i = 0; i < pts.length - 1;) { let j = Math.min(pts.length - 1, i + 14); while (j > i + 1 && !navLine(pts[i].x, pts[i].y, pts[j].x, pts[j].y)) j--; out.push(pts[j]); i = j; }
  return out;
}
let navBudget = 0;   // route searches left this frame
// direction for a bot that wants to reach (gx, gy): straight when the way is clear, otherwise along a short route
function navSteer(b, gx, gy) {
  const L = Math.hypot(gx - b.x, gy - b.y) || 1, straight = { x: (gx - b.x) / L, y: (gy - b.y) / L };
  if (!navOpen) return straight;
  const r = b.route;
  if (r && (r.i >= r.pts.length || d2(r.gx, r.gy, gx, gy) > 9 || gameTime > r.until)) b.route = null;
  if (b.route) {
    let p = r.pts[r.i];
    while (d2(b.x, b.y, p.x, p.y) < 0.5 && ++r.i < r.pts.length) p = r.pts[r.i];
    if (r.i < r.pts.length) { const d = Math.hypot(p.x - b.x, p.y - b.y) || 1; return { x: (p.x - b.x) / d, y: (p.y - b.y) / d }; }
    b.route = null;
  }
  const look = Math.min(L, 5);
  if (navLine(b.x, b.y, b.x + straight.x * look, b.y + straight.y * look) || navBudget <= 0 || gameTime < (b.routeT || 0)) return straight;
  navBudget--;
  // far goals: aim for a free spot about 25 m along the way
  let tx = gx, ty = gy;
  if (L > 28) for (let d = 26; d > 8; d -= 3) { tx = b.x + straight.x * d; ty = b.y + straight.y * d; if (navFree(tx, ty)) break; }
  const pts = navPath(b.x, b.y, tx, ty);
  b.routeT = gameTime + (pts ? 0.3 : 1.5);
  if (pts && pts.length) { b.route = { pts, i: 0, gx, gy, until: gameTime + 12 }; return navSteer(b, gx, gy); }
  return straight;
}

// ---------- cover: a spot behind something solid, seen from the enemy ----------
function findCover(b, ex, ey) {
  let best = null, bs = 1e9;
  const cx = Math.floor(b.x / CELL), cy = Math.floor(b.y / CELL), seen = new Set();
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    for (const o of cellAt((cx + i + 0.5) * CELL, (cy + j + 0.5) * CELL)) {
      if (seen.has(o)) continue; seen.add(o);
      const g = gH(b);
      if (o.gy + o.ht - g < 1.0 || o.gy + o.base - g > 0.5) continue;
      const k = o.kind === 'circle', mx = k ? o.x : o.x + o.w / 2, my = k ? o.y : o.y + o.h / 2;
      if (k ? o.r < 0.24 : Math.max(o.w, o.h) < 0.9) continue;
      const dx = mx - ex, dy = my - ey, l = Math.hypot(dx, dy) || 1;
      if (l < 6) continue;
      // step out behind it, away from the enemy
      const half = k ? o.r : Math.min(o.w / 2 / Math.max(1e-3, Math.abs(dx / l)), o.h / 2 / Math.max(1e-3, Math.abs(dy / l)));
      const x = mx + dx / l * (half + 0.75), y = my + dy / l * (half + 0.75), d = Math.hypot(x - b.x, y - b.y);
      if (d > 13 || !navFree(x, y) || outsideZoneAt(x, y, -2)) continue;
      const s = d + (l < Math.hypot(b.x - ex, b.y - ey) - 4 ? 6 : 0);   // rather not towards the enemy
      if (s < bs) { bs = s; best = { x, y }; }
    }
  }
  return best;
}

// ---------- bots at the wheel: only to outrun the zone ----------
function botWantsCar(b, need) {
  if (need < 130 || b.target || !navCar.ready || navCar.goal.x !== zone.toX || gameTime < (b.carT || 0)) return null;
  let best = null, bd = 45 * 45;
  for (const c of cars) {
    if (c.wreck || c.driver || c.hp < 120 || (c.byBot && c.byBot !== b && c.byBot.alive)) continue;
    const d = d2(b.x, b.y, c.x, c.y);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
// throttle and steering for a car with a bot in it
function botDrive(b, c, dt) {
  const out = { throttle: 0, steer: 0, brake: false }, left = navDist(c.x, c.y);
  b.driveT = (b.driveT || 0) + dt;
  if (Math.abs(c.speed) < 1.5) b.slowT = (b.slowT || 0) + dt; else b.slowT = Math.max(0, (b.slowT || 0) - dt * 2);
  const done = !outsideZoneAt(c.x, c.y, -8) && (left === null || left < 12);
  if (done || b.slowT > 4 || b.backN > 5 || b.driveT > 70 || c.hp < 100) {
    out.brake = true; out.stop = true;
    if (Math.abs(c.speed) < 7) { b.carT = gameTime + 25; b.driveT = b.slowT = b.backN = b.backT = 0; c.byBot = null; exitVehicle(b); }
    return out;
  }
  const p = navAhead(c.x, c.y, 14, navCar, navRoom);
  if (!p) { out.brake = true; b.slowT += dt; return out; }
  const a = angDiff(c.angle, Math.atan2(p.y - c.y, p.x - c.x)), s = Math.abs(c.speed);
  // look ahead for things the car would hit
  const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
  let clear = 24; for (let d = 4; d < 24; d += 2) if (!navRoom[navI(c.x + fx * d, c.y + fy * d)]) { clear = d; break; }
  const want = Math.min(20, 5 + clear * 0.65) * (Math.abs(a) > 0.9 ? 0.35 : Math.abs(a) > 0.4 ? 0.65 : 1);
  // stuck against something: back out for a moment with the wheel the other way, then try again
  if (b.slowT > 1.1 && !(b.backT > 0)) { b.backT = rand(1.2, 2.2); b.backN = (b.backN || 0) + 1; b.slowT = 0; }
  if (b.backT > 0) { b.backT -= dt; out.throttle = -1; out.steer = -Math.sign(a || 1); return out; }
  out.throttle = s < want ? 1 : s > want + 3 ? -1 : 0;
  out.steer = clamp(a * 2.2, -1, 1);
  return out;
}
