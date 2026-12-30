'use strict';
// ---------- bot pemain: hidup seperti pemain lain (kerja, belanja, beli mobil dan rumah, mengobrol, ikut kamu) ----------
// Tiap bot punya catatan yang tersimpan di rp.players. Jauh dari pemain ia hanya dihitung di peta; dekat pemain ia punya badan dan mobil.
const BOT_N = MOBILE ? 6 : 8;
const BOT_DEF = [
  ['Raka77', 0, 'rajin'], ['Nisa_R', 1, 'santai'], ['BangJago', 0, 'galak'], ['PutriAyu', 1, 'rajin'], ['KangOjol', 0, 'ngebut'], ['Mbak_Tari', 1, 'santai'], ['VinoRacing', 0, 'ngebut'], ['Dimas07', 0, 'rajin'],
];
const BOT_JOBS = { taksi: ['mengantar penumpang', 'taksi'], kurir: ['mengantar paket', 'kurir'], medis: ['menolong pasien', 'rs'], nelayan: ['memancing', 'ikan'] };
const bots = [];   // running state of this session: { B, x, y, ent, car, pts, i, txt, ... }
const botWealth = (B) => B.cash + (B.car ? CAR_KINDS[B.car.kind].price * 0.8 : 0) + (B.home ? 9000 : 0);
const botFresh = (d, i) => { const look = Object.assign(civLook(), { female: !!d[1] }); if (!look.female && (look.hair === 'hijab' || look.hair === 'panjang' || look.hair === 'cepol')) look.hair = 'pendek'; if (!look.female && look.bottom === 'rok') look.bottom = 'panjang'; if (look.female && !['hijab', 'panjang', 'cepol'].includes(look.hair)) look.hair = pick(['hijab', 'panjang', 'cepol']); look.hairC = look.hairC || 0x1d1612; return { name: d[0], female: !!d[1], kind: d[2], look, cash: [900, 400, 7000, 2500, 5200, 600, 28000, 1500][i], earned: 0, car: i === 4 ? { kind: 'kei', color: 0xe9ebec } : i === 6 ? { kind: 'evo', color: 0x1f4fa3 } : null, home: null, food: rand(50, 95), rel: 10, job: pick(Object.keys(BOT_JOBS)) }; };
function startPlayers() {
  bots.length = 0; if (!rp.players || !rp.players.length) rp.players = BOT_DEF.map(botFresh); chat.log.length = 0;
  rp.players.slice(0, BOT_N).forEach((B) => { const q = B.x && islandD(B.x, B.y) > 4 ? B : walkSpot(40, 620); const b = { B, x: q.x, y: q.y, ent: null, car: null, pts: null, i: 0, txt: 'baru online', wait: rand(0, 6), left: 0, lt: 0 }; bots.push(b); });
  chat.t = 14; chatAdd(null, `${bots.length} pemain bot sedang online`);
}
function stopPlayers() { for (const b of bots) dropBot(b); bots.length = 0; }

// ---------- travel: along the road graph, counted on the map or walked and driven for real ----------
function botGo(b, x, y, txt, then) {
  const p = botPos(b); b.x = p.x; b.y = p.y; b.txt = txt; b.then = then; b.dx = x; b.dy = y; b.wait = 0;
  const r = Math.hypot(x - b.x, y - b.y) < 26 ? [] : roadRoute(nearestNode(b.x, b.y, b.ent ? gH(b.ent) : undefined), nearestNode(x, y)) || [];
  b.nodes = r; b.pts = r.map((q) => q).concat([{ x, y, end: true }]); b.i = 0; b.drive = !!b.B.car && r.length > 14;
  if (b.ent && !b.ent.vehicle) { if (b.drive && b.car && d2(b.car.x, b.car.y, b.ent.x, b.ent.y) > 40 * 40 && !b.car.driver) botLeaveCar(b, !seenByPlayer(b.car.x, b.car.y, hAt(b.car.x, b.car.y))); if (b.drive && !b.car) botFetchCar(b); botWalk(b); }
  if (b.ent && b.ent.vehicle && b.ent.vehicle === b.car) { if (b.drive) botRoute(b); else botPark(b); }
}
// the own car stands at the kerb nearby, as long as the player does not see it appear
function botFetchCar(b) {
  const e = b.ent, k = kerbSpot(e.x, e.y); if (!k || d2(k.x, k.y, e.x, e.y) > 45 * 45 || seenByPlayer(k.x, k.y, hAt(k.x, k.y)) || !nodeRoomy(k.x, k.y, 5)) return;
  const n = b.nodes[Math.min(4, b.nodes.length - 1)]; if (n && Math.cos(k.angle) * (n.x - k.x) + Math.sin(k.angle) * (n.y - k.y) < 0) k.angle += Math.PI;   // parked in the direction of the trip
  b.car = newCar(k.x, k.y, k.angle, b.B.car.kind, b.B.car.color); b.car.keep = true; b.car.bot = b;
}
const botPos = (b) => (b.ent && b.ent.alive ? b.ent : b);
function botWalk(b) {
  const e = b.ent; let px = e.x, py = e.y; const P = [];
  for (let k = b.i; k < b.pts.length; k++) { const q = b.pts[k]; if (q.end) { P.push(q); break; } const l = Math.hypot(q.x - px, q.y - py) || 1, f = q.dx * (q.x - px) / l + q.dy * (q.y - py) / l >= 0 ? 1 : -1, o = q.r.w / 2 + 0.85; P.push({ x: q.x - q.dy * f * o, y: q.y + q.dx * f * o, k }); px = q.x; py = q.y; }
  e.ai = { path: P, cur: b.nodes[b.i] || nearestNode(e.x, e.y), prev: null, hx: 1, hy: 0, sd: 1, spd: b.B.kind === 'santai' ? 0.42 : 0.62, cd: 0, t: 0, idle: 0, flee: 0, tt: 0 };
}
function botRoute(b) { const a = b.ent.ai, r = b.nodes; a.route = r; a.ri = Math.min(b.i + 1, r.length); a.cur = r[Math.min(b.i, r.length - 1)]; a.path = []; a.i = 0; a.arrived = false; a.done = false; a.halt = false; }
function botPark(b) { const e = b.ent, c = b.car; c.speed *= 0.2; exitVehicle(e, true); b.drive = false; const k = b.pts.length - 1; b.i = k; botWalk(b); }
function botArrive(b) { const f = b.then; b.pts = null; b.then = null; if (f) f(); if (!b.pts && !(b.wait > 0)) b.wait = 1; }
const botStay = (b, s, txt, then) => { b.pts = null; b.wait = s; b.txt = txt; b.then = then; if (b.ent && !b.ent.vehicle) b.ent.ai = { hold: {}, path: [], t: 0 }; };

// ---------- what to do next ----------
const nearP = (b, t) => nearestPlace(t, botPos(b).x, botPos(b).y);
const doorP = (p) => ({ x: p.x + p.nx * rand(0.6, 2) + p.ny * rand(-1.6, 1.6), y: p.y + p.ny * rand(0.6, 2) + p.nx * rand(-1.6, 1.6) });
function botPlan(b) {
  const B = b.B; if (b.follow) return;
  if (B.food < 32) { const p = nearP(b, 'warung'), d = doorP(p); botGo(b, d.x, d.y, 'mau makan di warung', () => botStay(b, rand(12, 22), 'makan di warung', () => { B.food = 100; B.cash = Math.max(0, B.cash - 30); })); return; }
  const next = ['kei', 'mpv', 'cross', 'suv', 'evo'].filter((k) => !B.car || CAR_KINDS[k].price > CAR_KINDS[B.car.kind].price * 1.3).find((k) => B.cash + (B.car ? CAR_KINDS[B.car.kind].price * 0.6 : 0) > CAR_KINDS[k].price + 400);
  if (next && (!B.car || Math.random() < 0.35)) { const p = nearP(b, 'dealer'), d = doorP(p); botGo(b, d.x, d.y, 'ke dealer mau beli mobil', () => botStay(b, rand(8, 14), 'memilih mobil di dealer', () => { if (b.car) { botLeaveCar(b); } B.cash += (B.car ? CAR_KINDS[B.car.kind].price * 0.6 : 0) - CAR_KINDS[next].price; B.car = { kind: next, color: pick(CAR_COLORS) }; botSay(b, pick([`Akhirnya punya ${CAR_KINDS[next].name}!`, `Beli ${CAR_KINDS[next].name} baru nih`, `${CAR_KINDS[next].name} resmi punyaku, siapa mau ikut?`])); })); return; }
  if (!B.home && B.car && B.cash > 9500) { const p = places.find((q) => q.type === 'rumah' && !rp.homes.includes(q.id) && !rp.players.some((o) => o.home === q.id)); if (p) { botGo(b, p.x, p.y, 'mau lihat rumah', () => botStay(b, 10, 'membeli rumah', () => { if (rp.homes.includes(p.id) || B.cash < 9000) return; B.cash -= 9000; B.home = p.id; botSay(b, `Aku beli ${p.label}. Main ke rumah ya!`); })); return; } }
  if (b.left > 0) { botTask(b); return; }
  const r = Math.random();
  if (r < (B.kind === 'santai' ? 0.45 : 0.2)) {
    const hm = B.home && placeById(B.home), t = hm && r < 0.12 ? null : pick(['baju', 'bank', 'balai', 'ikan', 'warung']), p = t ? nearP(b, t) : hm, d = doorP(p);
    botGo(b, d.x, d.y, t ? `jalan ke ${p.label || p.name}` : 'pulang ke rumah', () => botStay(b, rand(12, 26), t ? `nongkrong di ${p.label || p.name}` : 'istirahat di rumah', () => { if (t === 'baju' && B.cash > 600) { B.cash -= 150; const L = civLook(); B.look = Object.assign({}, B.look, { top: B.look.hair === 'hijab' ? 'kemeja' : L.top, topC: L.topC, botC: L.botC }); b.newLook = true; } }));
    return;
  }
  if (Math.random() < 0.3) B.job = pick(Object.keys(BOT_JOBS));
  const p = nearP(b, BOT_JOBS[B.job][1]), d = doorP(p); b.left = randi(2, 4);
  botGo(b, d.x, d.y, `berangkat kerja (${JOBS[B.job].name.toLowerCase()})`, () => botStay(b, rand(4, 9), 'mengambil tugas', null));
}
function botTask(b) {
  const B = b.B, [txt] = BOT_JOBS[B.job]; b.left--;
  const pay = () => { const n = randi(28, 60) * 10; B.cash += n; B.earned += n; B.food -= 5; if (b.ent && !b.ent.vehicle && d2(b.ent.x, b.ent.y, player.x, player.y) < 900) b.bub = { t: `+${rupiah(n)}`, e: gameTime + 2.5 }; };
  if (B.job === 'nelayan') { botStay(b, rand(14, 26), txt, pay); return; }
  const s = walkSpot(90, 420, botPos(b)); botGo(b, s.x, s.y, txt, () => botStay(b, rand(4, 8), txt, pay));
}

// ---------- body and car near the player ----------
function showBot(b) {
  const B = b.B, far = d2(b.x, b.y, player.x, player.y), hid = far > 62 * 62 || !seenByPlayer(b.x, b.y, hAt(b.x, b.y)); if (!hid && (b.late = (b.late || 0) + 1) < 6) return; b.late = 0;   // never stay invisible for long
  if (b.pts && b.drive && b.nodes[b.i + 1]) {
    const q = b.nodes[Math.min(b.i, b.nodes.length - 1)], n = b.nodes[b.i + 1]; if (!q || !n) return; const l = Math.hypot(n.x - q.x, n.y - q.y) || 1, hx = (n.x - q.x) / l, hy = (n.y - q.y) / l, p = lanePt(q, hx, hy); if (!nodeRoomy(p.x, p.y, 9)) return;
    const e = b.ent = botBody(b, p.x, p.y), c = b.car = newCar(p.x, p.y, Math.atan2(hy, hx), B.car.kind, B.car.color); c.zr = q.z; c.keep = true; c.bot = b; driveStart(c, e, q, 1); e.ai.hx = hx; e.ai.hy = hy; e.ai.cruise = { ngebut: 16, santai: 9.5, galak: 13, rajin: 11.5 }[B.kind]; c.speed = e.ai.cruise * 0.7; botRoute(b); return;
  }
  let x = b.x, y = b.y; if (b.pts && b.nodes[b.i]) { const q = b.nodes[b.i], o = q.r.w / 2 + 0.85; x = q.x - q.dy * o; y = q.y + q.dx * o; }
  if (!navFree(x, y) || !circleFree(x, y, 0.45) || inWater(x, y)) { let ok = false; for (let k = 0; k < 10 && !ok; k++) { const a = k * 0.63, r = 1 + k * 0.35, u = b.x + Math.cos(a) * r, v = b.y + Math.sin(a) * r; if (navFree(u, v) && circleFree(u, v, 0.45) && !inWater(u, v)) { x = u; y = v; ok = true; } } if (!ok) return; }
  b.ent = botBody(b, x, y); if (b.pts) botWalk(b); else b.ent.ai = { hold: {}, path: [], t: 0 };
}
function botBody(b, x, y) { const e = makeNpc('bot', x, y, b.B.look); e.name = b.B.name; e.female = b.B.female; e.job = true; e.bot = b; e.visYaw = e.angle; b.newLook = false; return e; }
function dropBot(b) {
  const e = b.ent; if (e) { if (e.alive) { b.x = e.x; b.y = e.y; } e.ride = null; if (e.vehicle && e.vehicle !== b.car) e.vehicle = null; b.ent = null; if (!e.gone && entities.includes(e)) freeNpc(e); }
  botLeaveCar(b, true);
}
// give up the car: remove it when nobody uses it, else let it stay as an ordinary car
function botLeaveCar(b, now) { const c = b.car; b.car = null; if (!c || c.gone) return; c.bot = null; if (c.driver === player) return; if (c.driver && c.driver.bot) { const e = c.driver; exitVehicle(e, true); } c.keep = false; c.traffic = true; if (now) removeCar(c); }

// ---------- every frame ----------
function updatePlayers(dt) {
  for (const b of bots) {
    const B = b.B, e = b.ent; B.food = Math.max(0, B.food - dt * 0.045);
    if (b.dead > 0) { b.dead -= dt; if (b.dead <= 0) { const p = nearestPlace('rs', b.x, b.y); dropBot(b); b.x = p.x; b.y = p.y; b.left = 0; B.cash = Math.round(B.cash * 0.9); botStay(b, 12, 'dirawat di rumah sakit', null); } continue; }
    const p = botPos(b), far = d2(p.x, p.y, player.x, player.y);
    if (e) { if (far > 175 * 175 && !b.follow) { dropBot(b); continue; } } else if (far < 125 * 125 && (b.st = (b.st || 0) - dt) <= 0) { b.st = 0.6; showBot(b); }
    if (b.follow) { updateFollow(b, dt); continue; }
    if (b.mad > 0) { b.mad -= dt; if (b.mad <= 0 && b.ent) { if (b.pts) botGo(b, b.dx, b.dy, b.txt, b.then); else b.ent.ai = { hold: {}, path: [], t: 0 }; } continue; }
    if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0) { const f = b.then; b.then = null; if (f) f(); if (b.newLook && b.ent && !b.ent.vehicle) { const o = b.ent; b.x = o.x; b.y = o.y; b.ent = null; freeNpc(o); b.ent = botBody(b, b.x, b.y); b.ent.angle = o.angle; } if (!b.pts && !(b.wait > 0)) botPlan(b); } continue; }
    if (!b.pts) { botPlan(b); continue; }
    if (!b.ent) {   // far away: slide along the route
      let s = (b.drive ? 10.5 : 3) * dt; while (s > 0 && b.pts) { const q = b.pts[b.i], d = Math.hypot(q.x - b.x, q.y - b.y); if (d <= s) { b.x = q.x; b.y = q.y; s -= d; if (++b.i >= b.pts.length) { botArrive(b); break; } } else { b.x += (q.x - b.x) / d * s; b.y += (q.y - b.y) / d * s; s = 0; } }
      continue;
    }
    const c = b.ent.vehicle; if (botStuck(b, dt)) continue;
    if (c) {
      const a = b.ent.ai; let k = b.i, bd = 1e9; for (let j = b.i; j < Math.min(b.i + 12, b.nodes.length); j++) { const d = d2(b.nodes[j].x, b.nodes[j].y, c.x, c.y); if (d < bd) { bd = d; k = j; } } b.i = k;
      const L = b.nodes[b.nodes.length - 1];
      if (L && (d2(c.x, c.y, L.x, L.y) < 13 * 13 || a.done)) { a.halt = true; if (Math.abs(c.speed) < 1.2) botPark(b); }
    } else if (b.car && b.drive) {   // walk back to the own car first
      const o = b.car; if (o.gone || o.wreck || (o.driver && o.driver !== b.ent)) { b.car = null; b.drive = false; botWalk(b); continue; }
      if (carDist(b.ent, o) < 1.3) { const q = nearestNode(o.x, o.y, hC(o, o.x, o.y)); enterVehicle(b.ent, o); if (b.ent.vehicle) { driveStart(o, b.ent, q, 1); b.ent.ai.cruise = B.kind === 'ngebut' ? 16 : 11.5; const r = roadRoute(q, nearestNode(b.dx, b.dy)); if (r) { b.nodes = r; b.pts = r.concat([{ x: b.dx, y: b.dy, end: true }]); b.i = 0; } botRoute(b); } }
      else if (!(b.ent.ai.path[0] && b.ent.ai.path[0].car === o)) { b.ent.ai = { path: [{ x: o.x + Math.sin(o.angle) * -1.6, y: o.y + Math.cos(o.angle) * 1.6, car: o }], cur: null, hx: 1, hy: 0, sd: 1, spd: 0.62, cd: 0, t: 0, idle: 0, flee: 0, tt: 0 }; b.ct = 0; }
      else if ((b.ct += dt) > 18) { b.drive = false; botWalk(b); }
    } else { const a = b.ent.ai, q = a.path && a.path[0]; if (!q) { if (Math.hypot(b.ent.x - b.dx, b.ent.y - b.dy) < 6 || (b.tries = (b.tries || 0) + 1) > 2) { b.tries = 0; botArrive(b); if (!b.pts && b.ent) b.ent.ai = { hold: {}, path: [], t: 0 }; } else botGo(b, b.dx, b.dy, b.txt, b.then); } else if (q.k !== undefined) b.i = q.k; }
  }
  if ((chat.t -= dt) <= 0) { chat.t = rand(28, 60); botChatter(); }
}
// no progress for a while: go around the problem, out of sight when possible
function botStuck(b, dt) {
  const e = b.ent, c = e.vehicle; if (b.kx === undefined || d2(e.x, e.y, b.kx, b.ky) > (c ? 9 : 2.5)) { b.kx = e.x; b.ky = e.y; b.kt = 0; return false; }
  b.kt += dt; if (b.kt < (c ? 16 : 7)) return false; const seen = seenByPlayer(e.x, e.y, gH(e)) && d2(e.x, e.y, player.x, player.y) < 90 * 90;
  if (c) { if (!seen) { dropBot(b); b.i = Math.min(b.i + 2, b.pts.length - 1); const q = b.pts[b.i]; b.x = q.x; b.y = q.y; b.kt = 0; return true; } if (b.kt > 32) { c.speed = 0; exitVehicle(e, true); b.drive = false; botWalk(b); b.kt = 0; return true; } return false; }
  if (seen && b.kt < 20) { if (e.ai.path && e.ai.path.length > 1 && !e.ai.path[0].car) { e.ai.path.shift(); b.kt = 3; } return false; }
  if (b.drive) { b.drive = false; botWalk(b); b.kt = 0; return true; }
  const P = e.ai.path || []; for (let k = 0; k < P.length; k++) { const q = P[k]; if (navFree(q.x, q.y) && circleFree(q.x, q.y, 0.45) && !inWater(q.x, q.y)) { P.splice(0, k); e.x = q.x; e.y = q.y; e.zAbs = undefined; e.jy = e.jv = 0; b.kt = 0; return true; } }
  b.kt = 0; botArrive(b); if (!b.pts) e.ai = { hold: {}, path: [], t: 0 }; return true;
}
// one bot body, from updateNpc
function updateBot(e, dt) {
  const b = e.bot, a = e.ai; if (!b) { move(e, 0, 0, dt); return; }
  if (b.mad > 0 && b.fight && player.alive && !player.vehicle) { const d = Math.hypot(player.x - e.x, player.y - e.y), g = Math.atan2(player.y - e.y, player.x - e.x); e.angle += angDiff(e.angle, g) * Math.min(1, dt * 9); if (d > 1.1) { const s = navSteer(e, player.x, player.y); move(e, s.x * 0.9, s.y * 0.9, dt); } else { move(e, 0, 0, dt); if (Math.abs(angDiff(e.angle, g)) < 0.4 && Math.random() < dt * 2.2) punch(e); } return; }
  if (a.fol) { const f = a.fol, d = Math.hypot(f.x - e.x, f.y - e.y); if (d < f.r) { move(e, 0, 0, dt); e.wantSprint = false; e.angle += angDiff(e.angle, Math.atan2(player.y - e.y, player.x - e.x)) * Math.min(1, dt * 5); return; } const s = navSteer(e, f.x, f.y); e.wantSprint = d > 7; e.stamina = 100; const k = d > 7 ? 1 : 0.75; move(e, s.x * k, s.y * k, dt); e.angle += angDiff(e.angle, Math.atan2(s.y, s.x)) * Math.min(1, dt * 8); if (e.spd < 0.4) { a.sk = (a.sk || 0) + dt; if (a.sk > 0.7) { jump(e); a.sk = 0; } } else a.sk = 0; return; }
  if (!a.hold && !(a.flee > 0) && !(e.talkT > 0)) { if (!a.path || !a.path[0]) { move(e, 0, 0, dt); return; } if (a.cp !== a.path[0]) { a.cp = a.path[0]; a.tt = 0; } if (e.spd < 0.3 && !a.stop) { a.sk = (a.sk || 0) + dt; if (a.sk > 1.2) { jump(e); a.sk = 0; } } else a.sk = 0; }
  if (e.talkT > 0 && a.hold) { e.talkT -= dt; move(e, 0, 0, dt); e.angle += angDiff(e.angle, Math.atan2(player.y - e.y, player.x - e.x)) * Math.min(1, dt * 6); return; }
  updatePed(e, dt);
}
function botHurt(e, src) {
  const b = e.bot; if (!b || src !== player) return; const B = b.B; B.rel = Math.max(0, B.rel - 12); b.fight = B.kind === 'galak' || (B.kind !== 'santai' && e.hp > 60); if (b.follow) endFollow(b);
  if (!(b.mad > 0)) botSay(b, pick(b.fight ? ['Woi, ngajak ribut?', 'Sini kalau berani!'] : ['Eh, kok dipukul?!', 'Tolong! Ada yang nyerang!'])); b.mad = b.fight ? 12 : 8;
  if (!b.fight && !e.vehicle) Object.assign(e.ai, { flee: 8, fx: src.x, fy: src.y, hold: null, path: [] });
}
function botKilled(e, src) { const b = e.bot; if (!b) return; if (b.follow) endFollow(b); b.dead = 9; b.pts = null; b.then = null; b.wait = 0; b.txt = 'pingsan'; b.x = e.x; b.y = e.y; if (src === player) { b.B.rel = 0; setTimeout(() => { if (RP && bots.includes(b)) botSay(b, 'Masuk rumah sakit gara-gara kamu, awas ya!'); }, 6000); } }
function botCarTaken(c) { const b = c.bot; if (!b) return; c.bot = null; b.car = null; b.drive = false; b.B.rel = Math.max(0, b.B.rel - 25); botSay(b, pick(['Woi, mobilku itu!', 'Balikin mobilku!'])); if (b.ent) { b.mad = 6; b.fight = b.B.kind === 'galak'; if (!b.fight) b.ent.ai = { hold: { face: player }, path: [], t: 0 }; } }

// ---------- following the player, also as a passenger ----------
const followers = () => bots.filter((b) => b.follow && b.ent);
function askFollow(b) {
  const B = b.B; if (b.dead > 0) return botSay(b, 'Aku lagi di rumah sakit nih', 1);
  if (bots.filter((o) => o.follow).length >= 2) return botSay(b, 'Rombonganmu sudah penuh, lain kali ya', 1);
  if (stars()) return botSay(b, 'Kamu lagi dikejar polisi, nggak dulu deh', 1);
  if (B.rel < 5) return botSay(b, 'Males ah, kamu jahat', 1);
  if (B.rel < 25 && Math.random() < 0.25) return botSay(b, 'Bentar, aku selesaikan kerjaan dulu', 1);
  b.follow = true; b.meet = 0; b.left = 0; b.wait = 0; b.then = null; b.ft = 300 + B.rel * 6; b.pts = null; b.txt = 'ikut kamu'; const p = botPos(b), d = Math.hypot(p.x - player.x, p.y - player.y);
  if (b.ent && b.ent.vehicle) { exitVehicle(b.ent, true); }
  botSay(b, d < 40 ? pick(['Oke, ayo!', 'Siap, aku ikut']) : pick(['Otw ke tempatmu', 'Tunggu ya, aku ke situ']), 1);
}
function endFollow(b, say) { const e = b.ent; b.follow = false; if (e && e.ride) botUnride(b); b.pts = null; b.wait = 2; b.then = null; b.txt = 'jalan-jalan'; if (e && e.alive) e.ai = { hold: {}, path: [], t: 0 }; if (say) { b.B.rel = Math.min(100, b.B.rel + 8); botSay(b, say); } }
function botUnride(b) { const e = b.ent, c = e.ride; e.ride = null; e.seatN = 0; if (c && e.vehicle === c) { const v = c.speed; c.speed = 0; exitVehicle(e, true); c.speed = v; } }
function updateFollow(b, dt) {
  const e = b.ent, p = player; b.ft -= dt;
  if (!e) {   // still on the way: comes along the roads, a bit faster than usual
    b.rt = (b.rt || 0) - dt; if (b.rt <= 0) { b.rt = 4; const r = roadRoute(nearestNode(b.x, b.y), nearestNode(p.x, p.y)); b.nodes = r || []; b.pts = null; b.fi = 0; }
    let s = 15 * dt; while (s > 0 && b.nodes && b.nodes[b.fi]) { const q = b.nodes[b.fi], d = Math.hypot(q.x - b.x, q.y - b.y); if (d <= s) { b.x = q.x; b.y = q.y; s -= d; b.fi++; } else { b.x += (q.x - b.x) / d * s; b.y += (q.y - b.y) / d * s; s = 0; } } return;
  }
  if (stars() >= 2 && b.B.kind !== 'galak' && b.B.kind !== 'ngebut' && !e.ride) { endFollow(b, 'Polisi! Aku kabur dulu ya'); return; }
  if (b.ft <= 0 && !e.ride) { endFollow(b, pick(['Aku lanjut kerja dulu ya, seru tadi!', 'Udah dulu ya, nanti main lagi'])); return; }
  const c = p.vehicle;
  if (e.ride) { if (e.ride !== c || c.wreck) botUnride(b); return; }
  const d = Math.hypot(p.x - e.x, p.y - e.y); if (d > 70) { b.x = e.x; b.y = e.y; b.ent = null; freeNpc(e); botLeaveCar(b, d > 150); return; }
  if (c) {
    const n = followers().filter((o) => o.ent.ride === c).length, max = Math.min(2, CAR_KINDS[c.kind].seats - 1, CAR_KINDS[c.kind].cargo ? 1 : 2);
    if (n < max && carDist(e, c) < 1.8 && Math.abs(c.speed) < 4) { e.ride = c; const used = followers().map((o) => o.ent !== e && o.ent.ride === c ? o.ent.seatN : 0); e.seatN = used.includes(1) ? 2 : 1; e.vehicle = c; e.posture = 'sit'; e.jy = e.jv = 0; sfx('door', c.x, c.y); if (Math.random() < 0.6) botSay(b, pick(['Gas!', 'Mau ke mana kita?', 'Pelan-pelan ya nyetirnya'])); return; }
    e.ai.fol = { x: c.x - Math.sin(c.angle) * -1.5, y: c.y + Math.cos(c.angle) * -1.5, r: 0.7 }; return;
  }
  const i = followers().indexOf(b), sd = i ? -1 : 1, fx = Math.cos(p.angle), fy = Math.sin(p.angle); if (!e.ai.fol) e.ai = { fol: {}, path: [], t: 0 }; Object.assign(e.ai.fol, { x: p.x - fx * 1.7 - fy * sd * 1.1, y: p.y - fy * 1.7 + fx * sd * 1.1, r: 1.5 });
}
// passengers sit in the car (called after the cars have moved)
function seatBots() { for (const b of bots) { const e = b.ent, c = e && e.ride; if (!c || e.vehicle !== c) continue; const K = CAR_KINDS[c.kind], sz = (K.sz === undefined ? -0.2 : K.sz) - (e.seatN === 2 ? 0.82 : 0), fx = Math.cos(c.angle), fy = Math.sin(c.angle); e.x = c.x + fx * sz + fy * 0.4; e.y = c.y + fy * sz - fx * 0.4; e.jy = K.seat + hC(c, c.x, c.y) - hLay(e.x, e.y, c.zr); e.zAbs = undefined; e.moving = false; e.spd = 0; e.angle = c.angle; e.vx = c.vx; e.vy = c.vy; } }

// ---------- chat ----------
const chat = { log: [], t: 20, un: 0 };
function chatAdd(name, text, me) { chat.log.push({ n: name, t: text, me: !!me, at: performance.now() }); if (chat.log.length > 40) chat.log.shift(); if (!me && !(phoneOpen && phoneTab === 'chat')) chat.un++; drawChatBox(); if (phoneOpen && phoneTab === 'chat') renderChat(); }
function botSay(b, text, soon) { const go = () => { if (!RP || !bots.includes(b)) return; b.bub = { t: text, e: gameTime + 5 }; chatAdd(b.B.name, text); if (phoneOpen) sfx('msg'); }; if (soon) setTimeout(go, rand(700, 1800)); else go(); }
function drawChatBox() { const x = $('#chatBox'), L = chat.log.slice(isTouch ? -2 : -3); x.replaceChildren(...L.map((m) => { const d = document.createElement('div'), s = document.createElement('b'); s.textContent = m.n ? m.n + ': ' : ''; d.append(s, m.t); return d; })); x.classList.remove('old'); clearTimeout(chat.h); chat.h = setTimeout(() => x.classList.add('old'), 9000); }
function botChatter() {
  const L = bots.filter((b) => !(b.dead > 0) && !b.follow); if (!L.length) return; const b = pick(L), B = b.B, near = areaOf(botPos(b));
  botSay(b, pick([`Lagi ${b.txt}`, `Di ${near} sepi amat`, 'Ada yang mau main bareng?', B.car ? `${CAR_KINDS[B.car.kind].name}-ku butuh bensin` : 'Nabung dulu buat beli mobil', B.home ? 'Enaknya punya rumah sendiri' : 'Kos di sini mahal nggak sih?', 'Hati-hati, tadi lihat polisi patroli', 'Jadi paramedis bayarannya lumayan loh', nightK() > 0.5 ? 'Malam-malam gini enaknya makan bakso' : 'Cuacanya enak buat jalan-jalan', `Uangku sudah ${rupiah(B.cash)}`]));
}
function areaOf(p) { let b = 'kota', bd = 1e12; for (const q of places) { const d = d2(q.x, q.y, p.x, p.y); if (d < bd) { bd = d; b = q.label || q.name; } } return b; }
// the player's own message; the bot whose name is in it answers, otherwise the friend nearby or anyone
function sendChat(text) {
  text = String(text).trim().slice(0, 120); if (!text || !RP) return; chatAdd(playerName(), text, true); const s = text.toLowerCase(), live = bots.filter((b) => !(b.dead > 0)); if (!live.length) return;
  const by = (b) => { const p = botPos(b); return d2(p.x, p.y, player.x, player.y); }, named = live.find((b) => s.includes(b.B.name.toLowerCase()) || s.includes(b.B.name.toLowerCase().replace(/[_\d].*$/, ''))), b = named || live.slice().sort((x, y) => by(x) - by(y))[Math.random() < 0.6 ? 0 : randi(0, Math.min(2, live.length - 1))], B = b.B, has = (...w) => w.some((k) => new RegExp('(^|[^a-z])' + k).test(s));
  if (has('berhenti ikut', 'jangan ikut', 'pulang sana')) { const f = bots.find((o) => o.follow); if (f) { endFollow(f, 'Oke, sampai nanti!'); return; } }
  if (has('ikut', 'bareng', 'main yuk', 'ayo', 'sini', 'jemput', 'temenin', 'temani')) { askFollow(named || live.filter((o) => !o.follow).sort((x, y) => by(x) - by(y))[0] || b); return; }
  let r;
  if (has('di ?mana', 'dmn', 'posisi')) r = `Aku dekat ${areaOf(botPos(b))}, ${b.txt}`;
  else if (has('lagi apa', 'ngapain')) r = `Lagi ${b.txt}`;
  else if (has('uang', 'duit', 'pinjam', 'minta')) { if (B.rel >= 40 && B.cash > 800 && !(b.gave > gameTime)) { b.gave = gameTime + 600; const n = randi(5, 20) * 10; B.cash -= n; B.rel -= 10; r = `Nih aku transfer ${rupiah(n)}`; setTimeout(() => { if (RP) earn(n, `Transfer dari ${B.name}`); }, 2200); } else r = B.rel >= 40 ? 'Lagi pas-pasan nih' : 'Kerja dong, jadi sopir taksi lumayan'; }
  else if (has('kerja', 'job', 'gaji')) r = `Aku ${JOBS[B.job].name.toLowerCase()}, sudah dapat ${rupiah(B.earned)}`;
  else if (has('mobil', 'motor')) r = B.car ? `Aku pakai ${CAR_KINDS[B.car.kind].name}` : 'Belum punya, masih nabung';
  else if (has('rumah', 'kos')) r = B.home ? `Rumahku ${placeById(B.home).label}` : 'Belum punya rumah';
  else if (has('polisi', 'bintang')) r = 'Kalau dikejar polisi, sembunyi dulu jangan sampai kelihatan';
  else if (has('makasih', 'terima kasih', 'thanks', 'mantap', 'keren', 'jago')) { B.rel = Math.min(100, B.rel + 2); r = pick(['Sama-sama!', 'Hehe, siap', 'Santai aja']); }
  else if (has('bot', 'robot', 'orang asli')) r = 'Iya, aku bot. Tapi tetap bisa diajak main kok';
  else if (has('ha+i', 'halo', 'hey', 'hei', 'p$', 'assalam', 'pagi', 'siang', 'malam', 'woi')) { B.rel = Math.min(100, B.rel + 1); r = pick([`Halo ${playerName()}!`, 'Halo juga!', 'Hai, lagi apa?']); }
  else r = pick(['Oh gitu', 'Wkwk', 'Bisa jadi', 'Hmm, aku kurang paham', `Aku lagi ${b.txt} nih`]);
  botSay(b, r, 1);
}
function talkBot(b) {
  const e = b.ent, B = b.B; e.talkT = 5; if (b.mad > 0) { botSay(b, 'Jangan dekat-dekat!'); return; }
  dialog({ ico: '🎮', title: B.name, sub: `Pemain bot · ${b.txt}`, text: `Uang ${rupiah(B.cash)} · ${B.car ? CAR_KINDS[B.car.kind].name : 'belum punya mobil'} · ${B.home ? 'punya rumah' : 'belum punya rumah'}<br>Pertemanan ${Math.round(B.rel)}%`, opts: [
    b.follow ? { t: '👋 Sampai di sini dulu', fn: () => endFollow(b, 'Oke, sampai nanti!') } : { t: '🤝 Ajak ikut', s: 'Ikut jalan kaki dan naik mobilmu', fn: () => askFollow(b) },
    { t: '💬 Mengobrol', s: 'Buka chat', fn: () => { phoneTab = 'chat'; togglePhone(true); } },
    { t: '💸 Beri uang', s: rupiah(100), off: rp.cash < 100, fn: () => { rp.cash -= 100; B.cash += 100; B.rel = Math.min(100, B.rel + 12); rp.stats.kind = (rp.stats.kind || 0) + 1; botSay(b, pick(['Wah, makasih banget!', 'Baik banget kamu!'])); } }] });
}
function renderChat() {
  const L = $('#chLog'); if (!L) return; chat.un = 0; L.replaceChildren(...chat.log.map((m) => { const d = document.createElement('div'); d.className = m.me ? 'me' : m.n ? '' : 'sys'; if (m.n && !m.me) { const b = document.createElement('b'); b.textContent = m.n; d.append(b); } d.append(m.t); return d; })); L.scrollTop = L.scrollHeight;
}
const chatHtml = () => `<div id="chLog"></div><div id="chQ">${['Halo semua!', 'Ada yang mau ikut?', 'Lagi di mana?', 'Kerja apa?'].map((t) => `<button data-q="${t}">${t}</button>`).join('')}</div><form id="chForm"><input id="chIn" maxlength="120" placeholder="Tulis pesan..." autocomplete="off" enterkeyhint="send"><button>➤</button></form>`;
function wireChat() { $('#chForm').addEventListener('submit', (ev) => { ev.preventDefault(); const i = $('#chIn'); sendChat(i.value); i.value = ''; }); document.querySelectorAll('#chQ button').forEach((q) => q.addEventListener('click', () => sendChat(q.dataset.q))); renderChat(); if (!isTouch) $('#chIn').focus(); }
// everyone in the city, the richest first
function playersHtml() {
  const mine = rp.cash + rp.bank + rp.cars.reduce((a, c) => a + CAR_KINDS[c.kind].price * 0.8, 0) + rp.homes.length * 9000, L = bots.map((b, i) => ({ b, i, w: botWealth(b.B) })).concat([{ w: mine }]).sort((x, y) => y.w - x.w);
  return '<div class="phCard"><small>Peringkat kekayaan. Selain kamu, semuanya bot.</small></div>' + L.map((o, k) => (o.b ? `<div class="phRow"><span>${k + 1}</span><div><b>${o.b.B.name}</b><small>${o.b.txt} · ${rupiah(o.w)}</small></div><button data-gb="${o.i}" aria-label="Tunjukkan di GPS">🧭</button><button data-fb="${o.i}" aria-label="Ajak ikut">${o.b.follow ? '👋' : '🤝'}</button></div>` : `<div class="phRow meRow"><span>${k + 1}</span><div><b>${playerName().replace(/[<>&]/g, '')} (kamu)</b><small>${rupiah(o.w)}</small></div></div>`)).join('');
}
function wirePlayers() {
  document.querySelectorAll('[data-gb]').forEach((q) => q.addEventListener('click', () => { const p = botPos(bots[+q.dataset.gb]); if (job) { toast('Selesaikan pekerjaanmu dulu'); return; } togglePhone(false); setGps(p.x, p.y, bots[+q.dataset.gb].B.name, true); }));
  document.querySelectorAll('[data-fb]').forEach((q) => q.addEventListener('click', () => { const b = bots[+q.dataset.fb]; if (b.follow) endFollow(b, 'Oke, sampai nanti!'); else askFollow(b); renderPhone(); }));
}

// ---------- names over heads, dots on the map ----------
function drawBotTags() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const used = [];
  for (const b of bots) {
    const e = b.ent; if (!e || !e.mesh.visible && !e.vehicle || !e.alive || e.ride) continue; const d = Math.hypot(e.x - camera.position.x, e.y - camera.position.z); if (d > 45) continue;
    const h = gH(e) + (e.vehicle ? 1.75 : 2.05), s = toScreen(e.x, h, e.y); if (!s || !(b.seeT > gameTime ? b.see : (b.seeT = gameTime + 0.3, b.see = los(camera.position.x, camera.position.z, camera.position.y, e.x, e.y, h)))) continue;
    for (const u of used) if (Math.abs(u.x - s.x) < 110 && Math.abs(u.y - s.y) < 40) s.y = u.y - 42; used.push(s);   // names never cover each other
    ctx.globalAlpha = clamp((45 - d) / 12, 0, 1); ctx.font = font(12, true); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(b.B.name, s.x, s.y); ctx.fillStyle = b.follow ? '#8dffb0' : '#8fe3ff'; ctx.fillText(b.B.name, s.x, s.y);
    if (b.bub && b.bub.e > gameTime) { const t = b.bub.t.length > 42 ? b.bub.t.slice(0, 40) + '...' : b.bub.t; ctx.font = font(12); const w = ctx.measureText(t).width + 16; ctx.fillStyle = 'rgba(250,252,255,0.94)'; roundRect(s.x - w / 2, s.y - 34, w, 22, 9); ctx.fill(); ctx.fillStyle = '#17202a'; ctx.fillText(t, s.x, s.y - 23); }
    ctx.globalAlpha = 1;
  }
}
function drawBotDots(ox, oy, s, full, inV) { for (const b of bots) { const p = botPos(b), x = ox + p.x * s, y = oy + p.y * s; if (b.dead > 0 || !inV(x, y, 4)) continue; ctx.fillStyle = b.follow ? '#8dffb0' : '#5cc8ff'; ctx.strokeStyle = '#04141f'; ctx.lineWidth = 1.5; circle(x, y, full ? 5 : 4); ctx.fill(); ctx.stroke(); if (full) { ctx.font = font(10, true); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(b.B.name, x, y - 11); ctx.fillStyle = '#dff4ff'; ctx.fillText(b.B.name, x, y - 11); } } }
