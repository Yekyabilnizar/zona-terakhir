'use strict';
// ---------- kota hidup: jaringan jalan, GPS, lalu lintas, dan pejalan kaki ----------
// Mobil berjalan di sisi kiri. Warga dan mobil hanya dibuat di sekitar pemain dan dipakai ulang saat jauh.

// ---------- road graph: a node every ~10 m on every road, linked at junctions on the same level ----------
const NG = { nodes: [], cell: 14, hash: new Map() };
const ngKey = (x, y) => Math.floor(x / NG.cell) * 4096 + Math.floor(y / NG.cell);
function buildRoadGraph() {
  NG.nodes = []; NG.hash.clear();
  for (const r of roads) {
    const n = Math.max(2, Math.round(r.len / 10)), first = NG.nodes.length, cnt = r.closed ? n : n + 1;
    for (let i = 0; i < cnt; i++) {
      const s = r.len * i / n, p = pathAt(r, s), dk = bridgeDeckAt(r, s);
      NG.nodes.push({ i: NG.nodes.length, x: p.x, y: p.y, z: dk === null ? hAt(p.x, p.y) : dk, dx: p.dx, dy: p.dy, r, s, nb: [], hop: [], dead: false });
    }
    for (let i = 0; i < cnt - 1; i++) { NG.nodes[first + i].nb.push(first + i + 1); NG.nodes[first + i + 1].nb.push(first + i); }
    if (r.closed) { NG.nodes[first].nb.push(first + n - 1); NG.nodes[first + n - 1].nb.push(first); }
  }
  for (const q of NG.nodes) { const k = ngKey(q.x, q.y); if (!NG.hash.has(k)) NG.hash.set(k, []); NG.hash.get(k).push(q); }
  for (const a of NG.nodes) {
    const best = new Map();
    for (const b of nodesNear(a.x, a.y, 14)) {
      if (b.r === a.r || Math.abs(a.z - b.z) > 1.3) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y), lim = Math.min(13, (a.r.w + b.r.w) / 2 * 0.55 + 6);
      if (d < lim && (!best.has(b.r) || d < best.get(b.r).d)) best.set(b.r, { b, d });
    }
    for (const { b } of best.values()) {
      if (!onRoad((a.x + b.x) / 2, (a.y + b.y) / 2, 1.2)) continue;
      if (!a.hop.includes(b.i)) a.hop.push(b.i); if (!b.hop.includes(a.i)) b.hop.push(a.i);
    }
  }
  // the largest connected part is the network; dead-end stubs are kept for GPS but traffic stays out of them
  const comp = new Int32Array(NG.nodes.length).fill(-1); let bestC = 0, bestN = 0, c = 0;
  for (const s of NG.nodes) {
    if (comp[s.i] >= 0) continue; const st = [s.i]; comp[s.i] = c; let n = 0;
    while (st.length) { const q = NG.nodes[st.pop()]; n++; for (const k of q.nb.concat(q.hop)) if (comp[k] < 0) { comp[k] = c; st.push(k); } }
    if (n > bestN) { bestN = n; bestC = c; } c++;
  }
  for (const q of NG.nodes) q.off = comp[q.i] !== bestC;
  let ch = true; while (ch) { ch = false; for (const q of NG.nodes) if (!q.dead && !q.off && q.nb.concat(q.hop).filter((k) => !NG.nodes[k].dead).length < 2) { q.dead = true; ch = true; } }
}
function nodesNear(x, y, r) {
  const out = [], c = NG.cell;
  for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((y - r) / c); j <= Math.floor((y + r) / c); j++) { const l = NG.hash.get(i * 4096 + j); if (l) for (const q of l) if (d2(q.x, q.y, x, y) < r * r) out.push(q); }
  return out;
}
function nearestNode(x, y, z, ok) {
  for (let r = 20; r < WORLD; r *= 2) {
    let best = null, bd = 1e9;
    for (const q of nodesNear(x, y, r)) { if (q.off || (ok && !ok(q))) continue; const d = d2(q.x, q.y, x, y) + (z !== undefined && Math.abs(q.z - z) > 2.5 ? 900 : 0); if (d < bd) { bd = d; best = q; } }
    if (best) return best;
  }
  return null;
}
// shortest way over the road graph (A* with a small binary heap); returns nodes
const _gN = { g: null, from: null, mark: null, run: 0 };
function roadRoute(a, b) {
  if (!a || !b) return null; const n = NG.nodes.length;
  if (!_gN.g || _gN.g.length !== n) { _gN.g = new Float32Array(n); _gN.from = new Int32Array(n); _gN.mark = new Int32Array(n); }
  const { g, from, mark } = _gN, run = ++_gN.run, H = [], h = (q) => Math.hypot(q.x - b.x, q.y - b.y);
  const push = (f, i) => { let k = H.length; H.push([f, i]); while (k) { const p = (k - 1) >> 1; if (H[p][0] <= H[k][0]) break; [H[p], H[k]] = [H[k], H[p]]; k = p; } };
  const pop = () => { const t = H[0], l = H.pop(); if (H.length) { H[0] = l; let k = 0; for (;;) { let m = k; const x = 2 * k + 1; if (x < H.length && H[x][0] < H[m][0]) m = x; if (x + 1 < H.length && H[x + 1][0] < H[m][0]) m = x + 1; if (m === k) break; [H[m], H[k]] = [H[k], H[m]]; k = m; } } return t; };
  g[a.i] = 0; mark[a.i] = run; from[a.i] = -1; push(h(a), a.i);
  while (H.length) {
    const [f, i] = pop(), q = NG.nodes[i]; if (f > g[i] + h(q) + 0.01) continue;
    if (i === b.i) { const out = []; for (let k = i; k >= 0; k = from[k]) out.push(NG.nodes[k]); return out.reverse(); }
    for (const [list, extra] of [[q.nb, 0], [q.hop, 5]]) for (const k of list) { const t = NG.nodes[k], ng = g[i] + Math.hypot(t.x - q.x, t.y - q.y) + extra; if (mark[k] !== run || ng < g[k] - 0.01) { g[k] = ng; mark[k] = run; from[k] = i; push(ng + h(t), k); } }
  }
  return null;
}

// ---------- GPS ----------
const gps = { goal: null, pts: null, t: 0, len: 0 };
function setGps(x, y, name, own) { gps.goal = { x, y, name, own: !!own }; gps.t = 0; updateGps(1); }
function clearGps() { gps.goal = null; gps.pts = null; gps.len = 0; }
function updateGps(dt) {
  if (!gps.goal || !player) return; gps.t -= dt; if (gps.t > 0) return; gps.t = 1.2;
  const d = Math.hypot(player.x - gps.goal.x, player.y - gps.goal.y);
  if (d < 28) { gps.pts = [{ x: player.x, y: player.y }, { x: gps.goal.x, y: gps.goal.y }]; gps.len = d; if (d < 7 && gps.goal.own) { announce('Kamu sudah sampai'); clearGps(); } return; }
  const r = roadRoute(nearestNode(player.x, player.y, gH(player)), nearestNode(gps.goal.x, gps.goal.y));
  gps.pts = [{ x: player.x, y: player.y }, ...(r || []).slice(r && r.length > 3 ? 1 : 0), { x: gps.goal.x, y: gps.goal.y }];
  gps.len = 0; for (let i = 1; i < gps.pts.length; i++) gps.len += Math.hypot(gps.pts[i].x - gps.pts[i - 1].x, gps.pts[i].y - gps.pts[i - 1].y);
}
function drawGps(ox, oy, s, w) {
  if (!gps.goal) return; const P = gps.pts;
  if (P) { ctx.lineJoin = ctx.lineCap = 'round'; for (const [c, k] of [['rgba(30,10,60,0.75)', w + 2.5], ['#c77dff', w]]) { ctx.strokeStyle = c; ctx.lineWidth = k; ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(ox + p.x * s, oy + p.y * s) : ctx.moveTo(ox + p.x * s, oy + p.y * s))); ctx.stroke(); } }
}

// ---------- townspeople ----------
const CITY = { peds: MOBILE ? 12 : 24, cars: MOBILE ? 7 : 14, pool: [], t: 0, ct: 0 };
function makeNpc(kind, x, y, look) {
  let e = null;
  if (kind !== 'cop' && kind !== 'medic' && !look) { const i = CITY.pool.findIndex((q) => q.look0 === 'civ'); if (i >= 0) { e = CITY.pool.splice(i, 1)[0]; } }
  else if (kind === 'cop') { const i = CITY.pool.findIndex((q) => q.look0 === 'cop'); if (i >= 0) e = CITY.pool.splice(i, 1)[0]; }
  const L = look || (kind === 'cop' ? COP_LOOK : castLook());
  if (e) {
    const mesh = e.mesh, l0 = e.look0, nm = e.name, fem = e.female, vy = e.visYaw; scene.add(mesh);
    const f = entityState(x, y, nm); Object.assign(e, f, { mesh, look0: l0, name: nm, female: fem, visYaw: vy, zAbs: undefined, seat: null, zip: null, route: null, ai: null, npc: null, job: null, jy: 0, jv: 0, mvx: 0, mvy: 0, air: 0, spd: 0, relaxed: false });
    mesh.userData.dead = 0; mesh.userData.sit = 0; mesh.userData.deadFrozen = false; mesh.userData.lastPosed = false;
  } else { e = makeEntity(x, y, L.female ? pick(NAMES_F) : pick(NAMES_M), L, false); e.look0 = kind === 'cop' ? 'cop' : look ? 'own' : 'civ'; e.female = !!L.female; }
  e.npc = kind; e.ai = { t: 0, path: [], i: 0 }; e.mesh.visible = false; entities.push(e);
  return e;
}
function freeNpc(e) {
  const i = entities.indexOf(e); if (i >= 0) entities.splice(i, 1);
  if (e.vehicle) { if (e.vehicle.driver === e) e.vehicle.driver = null; e.vehicle = null; }
  scene.remove(e.mesh); e.gone = true;
  if (e.look0 !== 'own' && CITY.pool.length < 40) { e.gone = false; e.slot = -1; e.weapons = [null, null, null]; syncGunModel(e.mesh.userData, e); CITY.pool.push(e); } else dropBody(e.mesh, scene);
}
const NAMES_M = ['Budi', 'Agus', 'Slamet', 'Rizky', 'Dedi', 'Bayu', 'Hendra', 'Joko', 'Fajar', 'Andi', 'Eko', 'Wahyu', 'Yusuf', 'Made', 'Togar', 'Asep', 'Rudi', 'Galih'];
const NAMES_F = ['Siti', 'Dewi', 'Rina', 'Ayu', 'Putri', 'Wati', 'Lestari', 'Nur', 'Indah', 'Maya', 'Ratna', 'Fitri', 'Ketut', 'Butet', 'Neneng', 'Sari', 'Yuni', 'Tika'];
// keep walking along the road graph: which node comes next
function nextNode(cur, prev, hx, hy, forCar, cd) {
  const c = [];
  for (const [list, hop] of [[cur.nb, 0], [cur.hop, 1]]) for (const k of list) {
    if (prev && k === prev.i) continue; const q = NG.nodes[k]; if (q.off || (forCar && q.dead && !cur.dead)) continue;
    const l = Math.hypot(q.x - cur.x, q.y - cur.y) || 1, dot = ((q.x - cur.x) * hx + (q.y - cur.y) * hy) / l;
    if (dot < (hop ? -0.2 : -0.35)) continue; if (hop && cd > 0) continue;
    c.push([q, hop ? 0.3 : 1 + dot * 0.6]);
  }
  if (!c.length) return prev ? { q: prev, hop: false } : cur.nb.length ? { q: NG.nodes[cur.nb[0]], hop: false } : null;
  let t = 0; for (const e of c) t += e[1]; t *= Math.random(); for (const [q, w] of c) if ((t -= w) <= 0) return { q, hop: q.r !== cur.r };
  return { q: c[0][0], hop: false };
}
const seenByPlayer = (x, y, h) => { viewS.center.set(x, h + 1, y); viewS.radius = 3; return viewFr.intersectsSphere(viewS); };
function cityDensity() { const d = Math.hypot(player.x - WORLD / 2, player.y - WORLD / 2); return clamp(1.25 - d / (CITY_R2 * 6), 0.7, 1) * (typeof nightK === 'function' ? 1 - nightK() * 0.45 : 1); }
function spawnPed() {
  const near = nodesNear(player.x, player.y, 95).filter((q) => !q.off && d2(q.x, q.y, player.x, player.y) > 28 * 28 && !q.r.ramp && !bridges.some((b) => b.r === q.r && bridgeDeckAt(q.r, q.s) !== null)); if (!near.length) return;
  const q = pick(near), sd = Math.random() < 0.5 ? 1 : -1, off = q.r.w / 2 + 0.9, x = q.x - q.dy * off * sd, y = q.y + q.dx * off * sd;
  if (!navFree(x, y) || !circleFree(x, y, 0.5) || inWater(x, y) || (d2(x, y, player.x, player.y) < 60 * 60 && seenByPlayer(x, y, q.z))) return;
  const e = makeNpc('ped', x, y), f = Math.random() < 0.5 ? 1 : -1; e.zAbs = undefined;
  e.ai = { path: [], cur: q, prev: null, hx: q.dx * f, hy: q.dy * f, sd: sd * f, spd: rand(0.24, 0.34), cd: 0, t: 0, idle: 0, flee: 0 }; e.angle = Math.atan2(q.dy * f, q.dx * f); e.visYaw = e.angle;
}
function fleeFrom(e, x, y, t) { if (!e.ai || e.npc !== 'ped') return; e.ai.flee = Math.max(e.ai.flee || 0, t || 8); e.ai.fx = x; e.ai.fy = y; e.ai.idle = 0; e.talkT = 0; }
function updatePed(e, dt) {
  const a = e.ai;
  if (a.hold) { move(e, 0, 0, dt); if (a.hold.face) e.angle += angDiff(e.angle, Math.atan2(a.hold.face.y - e.y, a.hold.face.x - e.x)) * Math.min(1, dt * 5); return; }
  if (a.flee > 0) {
    a.flee -= dt; a.ft = (a.ft || 0) - dt;
    if (a.ft <= 0) { a.ft = rand(0.6, 1.2); const b = Math.atan2(e.y - a.fy, e.x - a.fx); let best = b, bs = -1; for (const o of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) { let c = 0; for (let k = 1; k <= 8; k++) if (navFree(e.x + Math.cos(b + o) * k, e.y + Math.sin(b + o) * k)) c++; else break; const s = c - Math.abs(o); if (s > bs) { bs = s; best = b + o; } } a.fa = best; }
    const sp = a.sp || 1; e.wantSprint = sp >= 1; e.stamina = 100; move(e, Math.cos(a.fa) * Math.min(1, sp), Math.sin(a.fa) * Math.min(1, sp), dt); e.angle += angDiff(e.angle, a.fa) * Math.min(1, dt * 9);
    if (a.flee <= 0) { a.cur = nearestNode(e.x, e.y, gH(e)); a.prev = null; a.path = []; e.wantSprint = false; }
    return;
  }
  if (e.talkT > 0) { e.talkT -= dt; move(e, 0, 0, dt); e.angle += angDiff(e.angle, Math.atan2(player.y - e.y, player.x - e.x)) * Math.min(1, dt * 6); return; }
  if (a.idle > 0) { a.idle -= dt; move(e, 0, 0, dt); return; }
  let p = a.path[0];
  if (!p) {
    const n = nextNode(a.cur, a.prev, a.hx, a.hy, false, a.cd); if (!n) { a.idle = 3; return; }
    const q = n.q, l = Math.hypot(q.x - a.cur.x, q.y - a.cur.y) || 1; if (q === a.prev) a.sd *= -1; a.hx = (q.x - a.cur.x) / l; a.hy = (q.y - a.cur.y) / l; a.cd = n.hop ? 5 : a.cd - 1; a.prev = a.cur; a.cur = q;
    const f = q.dx * a.hx + q.dy * a.hy >= 0 ? 1 : -1, off = q.r.w / 2 + 0.85; p = a.path[0] = { x: q.x - q.dy * f * off * a.sd, y: q.y + q.dx * f * off * a.sd }; a.tt = 0;
    if (Math.random() < 0.02) a.idle = rand(2, 7);
  }
  const d = Math.hypot(p.x - e.x, p.y - e.y); a.tt += dt;
  if (d < 1.1 || a.tt > 22) { a.path.shift(); return; }
  const s = navSteer(e, p.x, p.y); let mx = s.x, my = s.y;
  // step aside for people and stop for cars
  a.t -= dt; if (a.t <= 0) { a.t = 0.25; a.stop = false; a.sx = 0; for (const c of cars) { if (Math.abs(c.speed) < 1.5 || d2(c.x, c.y, e.x, e.y) > 15 * 15) continue; const rx = e.x + mx * 1.5 - c.x, ry = e.y + my * 1.5 - c.y, u = Math.cos(c.angle) * Math.sign(c.speed), v = Math.sin(c.angle) * Math.sign(c.speed), al = rx * u + ry * v; if (al > 0 && al < 4 + Math.abs(c.speed) * 0.9 && Math.abs(-rx * v + ry * u) < 1.7) { a.stop = true; const cur = Math.abs(-(e.x - c.x) * v + (e.y - c.y) * u); if (cur < 1.6 && al < 10 && Math.abs(c.speed) > 6) fleeFrom(e, c.x, c.y, 1.3); } }
    for (const o of entities) if (o !== e && o.alive && !o.vehicle && d2(o.x, o.y, e.x, e.y) < 1.6) { const cr = mx * (o.y - e.y) - my * (o.x - e.x); if (mx * (o.x - e.x) + my * (o.y - e.y) > 0) a.sx = cr > 0 ? -0.7 : 0.7; } }
  if (a.stop) { move(e, 0, 0, dt); return; }
  if (a.sx) { const x = mx - my * a.sx, y = my + mx * a.sx, l = Math.hypot(x, y); mx = x / l; my = y / l; }
  move(e, mx * a.spd, my * a.spd, dt); e.angle += angDiff(e.angle, Math.atan2(my, mx)) * Math.min(1, dt * 6); e.pitch = 0;
}

// ---------- traffic ----------
// wide roads have two lanes each way: `fast` cars take the inner one
const lanePt = (q, hx, hy, fast) => { const f = q.dx * hx + q.dy * hy >= 0 ? 1 : -1, off = q.r.w >= 19 ? q.r.w * (fast ? 0.25 : 0.415) : q.r.w >= 13 ? q.r.w * (fast ? 0.13 : 0.355) : Math.max(2.1, q.r.w * 0.25); return { x: q.x + q.dy * f * off, y: q.y - q.dx * f * off, q }; };
const nodeRoomy = (x, y, r) => !cars.some((c) => d2(c.x, c.y, x, y) < r * r);
function newCar(x, y, angle, kind, color, role) {
  const K = CAR_KINDS[kind], c = { x, y, angle, tp: 0, tr: 0, slip: 0, speed: 0, vx: 0, vy: 0, roll: 0, pitchA: 0, steer: 0, hp: K.hp, maxHp: K.hp, driver: null, kind, role: role || null, color, wreck: false, burnT: 0, lastHit: null, wheelRot: 0, fuel: K.tank * rand(0.45, 0.9) };
  c.mesh = buildCar(kind, color, role); scene.add(c.mesh); cars.push(c); return c;
}
function removeCar(c) {
  if (player && player.vehicle === c) exitVehicle(player, true);   // nobody stays behind in a car that is gone
  const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); if (c.driver && c.driver !== player) freeNpc(c.driver);
  scene.remove(c.mesh); c.mesh.userData.paint.dispose(); c.mesh.userData.tail.dispose(); c.gone = true;
}
function driveStart(c, e, q, f) { e.ai = { path: [], i: 0, cur: q, prev: null, hx: q.dx * f, hy: q.dy * f, cd: 3, fast: Math.random() < 0.4, cruise: rand(9, 13), t: Math.random() * 0.2, gap: 99, stuck: 0, back: 0, backs: 0 }; c.driver = e; e.vehicle = c; e.posture = 'sit'; }
function spawnTraffic(kind, role, far) {
  const lo = far || 75, near = nodesNear(player.x, player.y, 190).filter((q) => !q.off && !q.dead && d2(q.x, q.y, player.x, player.y) > lo * lo); if (!near.length) return null;
  const q = pick(near), f = Math.random() < 0.5 ? 1 : -1, p = lanePt(q, q.dx * f, q.dy * f);
  if (!nodeRoomy(p.x, p.y, 13) || (d2(q.x, q.y, player.x, player.y) < 125 * 125 && seenByPlayer(p.x, p.y, q.z))) return null;
  const c = newCar(p.x, p.y, Math.atan2(q.dy * f, q.dx * f), kind || (role === 'taxi' ? 'mpv' : weighted({ kei: 20, mpv: 30, cross: 16, suv: 14, pickup: 10, evo: 3, box: 9 })), role === 'police' ? 0xe9ebec : role === 'taxi' ? 0xd9a441 : pick(CAR_COLORS), role);
  c.zr = q.z; c.traffic = true; const e = makeNpc(role === 'police' ? 'cop' : 'driver', p.x, p.y); driveStart(c, e, q, f); c.speed = e.ai.cruise * 0.8;
  return c;
}
function extendPath(a) {
  while (a.path.length - a.i < 7) {
    if (a.route) { const q = a.route[a.ri++]; if (!q) { a.route = null; a.arrived = true; return; } const l = Math.hypot(q.x - a.cur.x, q.y - a.cur.y); if (l > 0.5) { a.hx = (q.x - a.cur.x) / l; a.hy = (q.y - a.cur.y) / l; } a.prev = a.cur; a.cur = q; a.path.push(lanePt(q, a.hx, a.hy, a.fast)); continue; }
    const n = nextNode(a.cur, a.prev, a.hx, a.hy, true, a.cd); if (!n) return; const q = n.q, l = Math.hypot(q.x - a.cur.x, q.y - a.cur.y) || 1;
    a.hx = (q.x - a.cur.x) / l; a.hy = (q.y - a.cur.y) / l; a.cd = n.hop ? 6 : a.cd - 1; a.prev = a.cur; a.cur = q;
    // after a turn the lane follows the new road, not the short link between the two
    if (n.hop) { const f = q.dx * a.hx + q.dy * a.hy >= 0 ? 1 : -1; if (Math.abs(q.dx * a.hx + q.dy * a.hy) < 0.75) { const o = nextNode(q, a.prev, a.hx, a.hy, true, 9); if (o) { const m = Math.hypot(o.q.x - q.x, o.q.y - q.y) || 1; a.hx = (o.q.x - q.x) / m; a.hy = (o.q.y - q.y) / m; a.prev = q; a.cur = o.q; } } a.path.push(lanePt(a.cur, a.hx, a.hy, a.fast)); continue; }
    a.path.push(lanePt(q, a.hx, a.hy, a.fast));
  }
  if (a.i > 24) { a.path.splice(0, a.i - 4); a.i = 4; }
}
function npcDrive(d, c, dt) {
  const a = d.ai, out = { throttle: 0, steer: 0, brake: false }, v = Math.abs(c.speed), fx = Math.cos(c.angle), fy = Math.sin(c.angle);
  if (a.halt) { out.brake = v > 0.3; return out; }
  let tx, ty, turn = 0;
  if (a.direct) { tx = a.direct.x; ty = a.direct.y; }
  else {
    extendPath(a); if (!a.path.length) { out.brake = true; return out; }
    while (a.i < a.path.length - 1) { const p = a.path[a.i], n = a.path[a.i + 1], ux = n.x - p.x, uy = n.y - p.y, l2 = ux * ux + uy * uy || 1; if (((c.x - p.x) * ux + (c.y - p.y) * uy) / l2 > 0.05 || d2(c.x, c.y, p.x, p.y) < 9) a.i++; else break; }
    let need = clamp(4.5 + v * 0.5, 6, 15), px = c.x, py = c.y, k = a.i; tx = a.path[k].x; ty = a.path[k].y;
    for (; k < a.path.length; k++) { const p = a.path[k], l = Math.hypot(p.x - px, p.y - py); if (l >= need) { tx = px + (p.x - px) * need / l; ty = py + (p.y - py) * need / l; break; } need -= l; px = tx = p.x; py = ty = p.y; }
    const m = a.path[Math.min(a.path.length - 1, k + 1)], q = a.path[Math.min(a.path.length - 1, k + 2)]; turn = Math.abs(angDiff(c.angle, Math.atan2(q.y - m.y || ty - c.y, q.x - m.x || tx - c.x)));
    if (a.arrived && a.i >= a.path.length - 1) { a.done = true; }
  }
  // a patrol with its siren on overtakes; other drivers move to the kerb for it
  { const L = lanePt({ x: 0, y: 0, dx: fx, dy: fy, r: { w: 9 } }, fx, fy), l = Math.hypot(L.x, L.y) || 1; let off = 0;
    if (a.chase) { if (a.by && a.by !== player && a.by !== player.vehicle) a.over = 1.6; a.over = (a.over || 0) - dt; if (a.over > 0 && !a.direct) off = -2.7; }
    else if (LAW.units.length) for (const u of LAW.units) { const o = u.car; if (o === c || o.gone || !o.siren || u.mode !== 'drive') continue; const rx = c.x - o.x, ry = c.y - o.y; if (rx * rx + ry * ry < 1600 && rx * Math.cos(o.angle) + ry * Math.sin(o.angle) > 0) { off = 1.1; a.yield = 1; } }
    a.off = lerp(a.off || 0, off, Math.min(1, dt * 3)); tx += L.x / l * a.off; ty += L.y / l * a.off; }
  const ang = angDiff(c.angle, Math.atan2(ty - c.y, tx - c.x));
  // what is ahead (five times a second)
  a.t -= dt;
  if (a.t <= 0) {
    a.t = 0.18; a.gap = 99; a.by = null; const reach = 7 + v * (a.chase ? 0.7 : 1.3), sx = Math.cos(c.angle + clamp(ang, -0.5, 0.5) * 0.6), sy = Math.sin(c.angle + clamp(ang, -0.5, 0.5) * 0.6);
    for (const o of cars) { if (o === c || d2(o.x, o.y, c.x, c.y) > (reach + 5) ** 2 || Math.abs(hC(o, o.x, o.y) - hC(c, c.x, c.y)) > 2.2) continue; for (const p of carCircles(o)) { const rx = p.x - c.x, ry = p.y - c.y, al = rx * sx + ry * sy; if (al > 1 && al < reach + 3 && Math.abs(-rx * sy + ry * sx) < 1.75 && al - 3.4 < a.gap && !(a.chase && o === player.vehicle)) { a.gap = Math.max(0, al - 3.4); a.by = o; } } }
    if (!a.chase) for (const e of entities) { if (!e.alive || e.vehicle || d2(e.x, e.y, c.x, c.y) > reach * reach) continue; const rx = e.x - c.x, ry = e.y - c.y, al = rx * sx + ry * sy; if (al > 1 && al - 2.8 < a.gap && Math.abs(-rx * sy + ry * sx) < 1.5) { a.gap = Math.max(0, al - 2.8); a.by = e; } }
  }
  let want = (a.speed || a.cruise) * (turn > 0.9 ? 0.45 : turn > 0.45 ? 0.65 : 1) * (Math.abs(ang) > 0.7 ? 0.4 : Math.abs(ang) > 0.3 ? 0.7 : 1);
  if (a.yield) { want *= 0.4; a.yield = 0; }
  if (WX.rain) want *= 0.88;
  if (a.scare > 0) { a.scare -= dt; want *= 1.7; }
  if (a.gap < 90 && !(a.pass > 0)) want = Math.min(want, Math.max(0, (a.gap - 1.6) * 0.9));
  a.pass = (a.pass || 0) - dt;
  if (v < 0.7) a.stuck += dt; else a.stuck = Math.max(0, a.stuck - dt * 2);
  if (a.by && a.stuck > 2.5 && !(a.horn > gameTime) && (a.by === player.vehicle || a.by === player)) { a.horn = gameTime + rand(3, 6); sfx('horn', c.x, c.y); }
  if (a.stuck > (a.by && !a.chase ? 7 : 2.2) && !(a.by && (a.by === player || a.by === player.vehicle))) { if (a.by && a.by.driver && Math.random() < 0.5) a.pass = 1.5; else { a.back = rand(1, 1.8); a.backs++; } a.stuck = 0; }
  if (a.back > 0) { a.back -= dt; out.throttle = -0.8; out.steer = -Math.sign(ang || 1); return out; }
  out.throttle = v < want - 0.3 ? clamp((want - v) * 0.35, 0.25, 1) : v > want + 1.5 ? -0.8 : 0; if (want < 0.4 && v < 3 || v > want + 6) { out.brake = true; out.throttle = 0; }
  if (c.speed < -0.5) out.throttle = 1;
  out.steer = clamp(ang * 2.4, -1, 1); return out;
}
function updateCity(dt) {
  if (!RP) return;
  CITY.t -= dt; if (CITY.t > 0) return; CITY.t = 0.35;
  let np = 0, nc = 0;
  for (let i = entities.length - 1; i >= 0; i--) {
    const e = entities[i]; if (e.isPlayer || !e.npc || e.job) continue; const far = d2(e.x, e.y, player.x, player.y);
    if (!e.alive) { if (e.deadT > 14 || far > 200 * 200) freeNpc(e); continue; }
    if (e.npc === 'ped' && !e.vehicle) { if (far > 125 * 125 || (far > 80 * 80 && !e.mesh.visible && Math.random() < 0.1)) { freeNpc(e); continue; } np++; }
    if (e.npc === 'driver' && !e.vehicle) { e.npc = 'ped'; e.ai = { path: [], cur: nearestNode(e.x, e.y, gH(e)), prev: null, hx: 1, hy: 0, sd: 1, spd: 0.3, cd: 0, t: 0, idle: 0, flee: 0 }; }
  }
  for (const c of cars.slice()) {
    if (c === player.vehicle || c.keep || c.own) continue; const far = d2(c.x, c.y, player.x, player.y);
    if (c.traffic) { if (c.driver && c.driver.npc === 'driver') nc++; const a = c.driver && c.driver.ai, lost = a && (a.backs > 3 || a.stuck > 25); if (far > 245 * 245 || (c.wreck && c.burnT <= 0 && far > 70 * 70) || (lost && (far > 90 * 90 || !c.mesh.visible || !seenByPlayer(c.x, c.y, hC(c, c.x, c.y)))) || (!c.driver && far > 150 * 150)) removeCar(c); }
    else if (c.wreck && c.burnT <= 0 && far > 150 * 150) removeCar(c);
  }
  const k = cityDensity();
  if (np < CITY.peds * k) spawnPed();
  if (nc < CITY.cars * k) spawnTraffic(undefined, Math.random() < 0.09 ? 'taxi' : undefined);
}
