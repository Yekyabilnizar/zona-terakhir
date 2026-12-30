'use strict';
// ---------- polisi: tingkat buronan 0-5 bintang, patroli yang mengejar, menangkap, atau menembak ----------
const LAW = { v: 0, hideT: 0, seen: false, x: 0, y: 0, units: [], t: 0, seeT: 0, arrest: 0, cool: {}, shotT: 0 };
const stars = () => Math.floor(LAW.v + 0.001);
const UNITS = [0, 1, 2, 3, 3, 4];
function resetLaw() { for (const u of LAW.units) u.gone = true; Object.assign(LAW, { v: 0, hideT: 0, seen: false, units: [], t: 0, seeT: 0, arrest: 0, cool: {}, shotT: 0 }); }
// v = how serious; the same kind of crime counts again only after `gap` seconds
function crime(v, label, gap) {
  if (!RP || !player.alive) return;
  if (LAW.cool[label] > gameTime) return; LAW.cool[label] = gameTime + (gap || 2);
  const s0 = stars(); LAW.v = Math.min(5, LAW.v + v); LAW.hideT = 0; LAW.x = player.x; LAW.y = player.y;
  if (stars() > s0) { toast(`${label}. Polisi mencarimu!`, 'bad'); sfx('radio'); }
}
const witness = (x, y, not, r) => entities.some((e) => e.npc && e !== not && e.alive && e.npc !== 'body' && d2(e.x, e.y, x, y) < (r || 45) ** 2);
// everyone who hears shots or a blast runs away
function crowdHears(src, reach) {
  if (!RP) return;
  for (const e of entities) {
    if (!e.alive || !e.npc || e.job || d2(e.x, e.y, src.x, src.y) > reach * reach) continue;
    if (e.npc === 'ped') fleeFrom(e, src.x, src.y, rand(7, 12)); else if (e.npc === 'driver' && e.ai) e.ai.scare = 6;
  }
  if (src === player) { LAW.shotT = gameTime; if (reach > 20 && witness(player.x, player.y, null, 70)) crime(0.5, 'Menembak di tempat umum', 2.5); }
}
function npcHurt(t, src, amount) {
  if (!t.npc) return; if (t.npc === 'bot') botHurt(t, src);
  if (t.npc === 'ped') fleeFrom(t, src.x, src.y, 10); else if (t.npc === 'driver' && t.ai) t.ai.scare = 8;
  if (src !== player || t.npc === 'thief') return;
  if (t.npc === 'cop') crime(1.2, 'Menyerang polisi', 4); else crime(player.vehicle ? 0.7 : 0.5, player.vehicle ? 'Menabrak orang' : 'Menyerang warga', 1.5);
  if (typeof jobHurt === 'function') jobHurt(t);
}
function rpKilled(t, src) {
  if (t.isPlayer) { rpDeath(); return; }
  for (const e of entities) if (e.npc === 'ped' && e.alive && d2(e.x, e.y, t.x, t.y) < 30 * 30) fleeFrom(e, t.x, t.y, 9);
  if (src === player && t.npc !== 'thief') crime(t.npc === 'cop' ? 1.5 : 1.1, t.npc === 'cop' ? 'Melumpuhkan polisi' : 'Mencelakai warga', 0.1);
  if (t.npc === 'bot') botKilled(t, src);
  if (typeof jobKilled === 'function') jobKilled(t);
}
function rpCrash(c, impact, o) {
  if (o && o.driver && o.driver.npc) { if (o.driver.ai) o.driver.ai.scare = 3; if (o.role === 'police') crime(0.7, 'Menabrak mobil polisi', 3); else if (impact > 12) crime(0.35, 'Tabrak lari', 4); }
  if (typeof jobCrash === 'function') jobCrash(impact);
}
function honk() { if (!player.vehicle || player.hornT > gameTime) return; player.hornT = gameTime + 0.35; const c = player.vehicle; sfx('horn', c.x, c.y); const fx = Math.cos(c.angle), fy = Math.sin(c.angle); for (const e of entities) if (e.npc === 'ped' && e.alive && !e.vehicle && !e.job) { const al = (e.x - c.x) * fx + (e.y - c.y) * fy, la = Math.abs(-(e.x - c.x) * fy + (e.y - c.y) * fx); if (al > 0 && al < 16 && la < 2) fleeFrom(e, c.x, c.y, 1.2); } for (const o of cars) if (o.driver && o.driver.ai && o !== c && d2(o.x, o.y, c.x, c.y) < 144) o.driver.ai.pass = 2; }

function armCop(e) { const s = stars(); e.weapons = [s >= 5 ? { id: 'smg', mag: 30, auto: true } : null, null, { id: 'p9', mag: 15, auto: false }]; e.ammo['9mm'] = 120; if (s >= 4) { e.vest = 1; e.vestDur = 80; } }
function newUnit() {
  const c = spawnTraffic('suv', 'police', 85); if (!c) return null;
  c.traffic = false; c.keep = true; c.siren = true; const u = { car: c, cops: [c.driver], t: 0, mode: 'drive', age: 0 }; c.driver.unit = u; c.driver.ai.chase = true; c.driver.ai.cruise = 18; LAW.units.push(u); return u;
}
function dismount(u) {
  const c = u.car; u.mode = 'foot'; const d = c.driver; if (d && d !== player) { exitVehicle(d, true); d.ai = {}; armCop(d); }
  c.speed = 0; const e = makeNpc('cop', c.x + Math.sin(c.angle) * 2.1, c.y - Math.cos(c.angle) * 2.1); e.jy = Math.max(0, hC(c, c.x, c.y) - hAt(e.x, e.y)); e.unit = u; e.ai = {}; armCop(e); u.cops.push(e);
}
function endUnit(u, calm) {
  u.gone = true; const c = u.car;
  if (!c.gone && c !== player.vehicle) { c.keep = false; c.traffic = true; c.siren = false; const d = c.driver; if (d && d.ai) { Object.assign(d.ai, { chase: false, direct: null, route: null, speed: 0, cruise: 10, halt: false, arrived: false, path: [], i: 0 }); d.ai.cur = nearestNode(c.x, c.y, hC(c, c.x, c.y)); d.ai.prev = null; d.ai.hx = Math.cos(c.angle); d.ai.hy = Math.sin(c.angle); d.unit = null; } }
  for (const e of u.cops) if (!e.vehicle && e.alive && !e.gone) { e.unit = null; e.slot = -1; e.ads = false; const q = nearestNode(e.x, e.y, gH(e)); e.ai = { path: [], cur: q, prev: null, hx: q.dx, hy: q.dy, sd: 1, spd: 0.3, cd: 0, t: 0, idle: 2, flee: 0 }; }
}
function updateLaw(dt) {
  if (!player.alive) return;
  const s = stars();
  LAW.seeT -= dt;
  if (LAW.seeT <= 0) {
    LAW.seeT = 0.35; LAW.seen = false; const ph = gH(player) + 1.3;
    if (s) for (const e of entities) { if (e.npc !== 'cop' || !e.alive) continue; const R = e.vehicle ? 75 : 60; if (d2(e.x, e.y, player.x, player.y) < (R * (player.vehicle ? 1.25 : WX.see) * (player.posture === 'crouch' ? 0.7 : 1)) ** 2 && los(e.x, e.y, gH(e) + 1.5, player.x, player.y, ph)) { LAW.seen = true; break; } }
    if (LAW.seen) { LAW.x = player.x; LAW.y = player.y; LAW.hideT = 0; }
  }
  if (LAW.v > 0 && !LAW.seen) { LAW.hideT += dt; if (LAW.hideT > (s ? 16 + s * 4 : 6)) { LAW.v = Math.max(0, LAW.v - dt * (s ? 0.35 : 0.08)); if (s && !stars()) { LAW.v = 0; toast('Polisi kehilangan jejakmu', 'good'); } } }
  LAW.t -= dt;
  if (LAW.t <= 0) {
    LAW.t = 1.4; const want = Math.min(UNITS[s], MOBILE ? 2 : 4);
    LAW.units = LAW.units.filter((u) => !u.gone);
    if (s && LAW.hideT < 7 && LAW.units.length < want) newUnit();   // no fresh patrols once the trail is cold
    if (!s && LAW.units.length) for (const u of LAW.units) endUnit(u);
  }
  let near = false;
  for (const u of LAW.units) {
    if (u.gone) continue; const c = u.car; u.t -= dt; u.age += dt;
    const live = u.cops.filter((e) => e.alive && !e.gone);
    if (!live.length || c.wreck || c.gone || c === player.vehicle) { if (!live.length || u.mode === 'drive') { if (!c.gone && c !== player.vehicle) { c.keep = false; c.traffic = true; c.siren = false; } endUnit(u); continue; } }
    if (u.mode === 'drive') {
      const d = c.driver; if (!d || !d.ai) { endUnit(u); continue; }
      const dist = Math.hypot(LAW.x - c.x, LAW.y - c.y), pd = Math.hypot(player.x - c.x, player.y - c.y), a = d.ai, slow = player.vehicle ? Math.abs(player.vehicle.speed) < 3.5 : true;
      a.speed = 17 + s * 1.6;
      if ((pd < 15 && slow && Math.abs(gH(player) - hC(c, c.x, c.y)) < 4) || (a.stuck > 1.5 && pd < 55) || (dist < 8 && !LAW.seen)) { a.halt = true; if (Math.abs(c.speed) < 4) dismount(u); continue; } a.halt = false;
      if (u.t <= 0) {
        u.t = 1.6;
        if (dist < 42 && navLine(c.x, c.y, LAW.x, LAW.y, navRoom)) a.direct = { x: LAW.x + (player.vehicle && LAW.seen ? player.vehicle.vx * 0.5 : 0), y: LAW.y + (player.vehicle && LAW.seen ? player.vehicle.vy * 0.5 : 0) };
        else {
          a.direct = null; const fx = Math.cos(c.angle), fy = Math.sin(c.angle), z = hC(c, c.x, c.y), from = nearestNode(c.x + fx * 6, c.y + fy * 6, z), to = nearestNode(LAW.x, LAW.y, gH(player)), r = roadRoute(from, to);
          if (r && r.length) { a.route = r; a.ri = 1; a.cur = r[0]; a.hx = fx; a.hy = fy; a.path = []; a.i = 0; a.arrived = false; if (r.length < 2) a.direct = { x: LAW.x, y: LAW.y }; }
        }
        if (pd > 330 || a.backs > 5) { removeCar(c); u.gone = true; }
      }
    } else if (live.every((e) => d2(e.x, e.y, player.x, player.y) > 85 * 85) || (u.age > 20 && player.vehicle && Math.abs(player.vehicle.speed) > 8 && live.every((e) => d2(e.x, e.y, player.x, player.y) > 45 * 45))) {
      for (const e of live) freeNpc(e); u.gone = true; if (!c.gone && c !== player.vehicle) { c.keep = false; c.traffic = true; c.siren = false; }
    }
    if (s) for (const e of live) if (!e.vehicle) { const D = player.vehicle ? carDist(e, player.vehicle) : Math.hypot(e.x - player.x, e.y - player.y) - 0.6; if (D < 1.3 && Math.abs(gH(e) - gH(player)) < 2 && (player.vehicle ? Math.abs(player.vehicle.speed) < 2 : player.spd < 5.2)) near = true; }
  }
  LAW.arrest = near ? LAW.arrest + dt : Math.max(0, LAW.arrest - dt * 1.5);
  if (LAW.arrest > (player.vehicle ? 2.2 : 1.6)) { LAW.arrest = 0; rpBusted(); }
  for (let i = entities.length - 1; i >= 0; i--) { const e = entities[i]; if (e.npc === 'cop' && !e.vehicle && !e.unit && !e.job && e.alive && d2(e.x, e.y, player.x, player.y) > 120 * 120) freeNpc(e); }
  sirenSound();
}
function updateCop(e, dt) {
  const s = stars(), a = e.ai; if (!s || !e.unit) { if (!a.cur) { const q = nearestNode(e.x, e.y, gH(e)); e.ai = { path: [], cur: q, prev: null, hx: q.dx, hy: q.dy, sd: 1, spd: 0.3, cd: 0, t: 0, idle: 1, flee: 0 }; } e.ads = false; updatePed(e, dt); return; }
  const p = player, dx = p.x - e.x, dy = p.y - e.y, D = Math.hypot(dx, dy);
  a.lt = (a.lt || 0) - dt; if (a.lt <= 0) { a.lt = rand(0.25, 0.4); a.see = D < 70 && los(e.x, e.y, gH(e) + 1.5, p.x, p.y, gH(p) + 1.2); }
  const lethal = s >= 3 || (gameTime - LAW.shotT < 12 && curWeapon(p));
  let mx = 0, my = 0, ang = Math.atan2(dy, dx); e.wantSprint = false; e.ads = false; e.stamina = 100;
  if (lethal && a.see && D < 45) {
    const sl = e.weapons[0] ? 0 : 2; if (e.slot !== sl) switchSlot(e, sl); e.ammo['9mm'] = 120;
    const n = { x: dx / (D || 1), y: dy / (D || 1) }; e.strafeT -= dt; if (e.strafeT <= 0) { e.strafe = pick([-1, 0, 1]); e.strafeT = rand(0.8, 2); }
    const rad = D > 17 ? 0.8 : D < 7 ? -0.5 : 0; mx = n.x * rad - n.y * e.strafe * 0.45; my = n.y * rad + n.x * e.strafe * 0.45;
    a.nt = (a.nt || 0) - dt; if (a.nt <= 0) { const er = 0.075 * (p.moving ? 1.35 : 1) * (p.vehicle ? 1.5 : 1); a.nx = rand(-er, er); a.ny = rand(-er, er) * 0.6; a.nt = rand(0.25, 0.5); }
    const th = gH(p) + (p.posture === 'crouch' ? 0.8 : 1.2); e.pitch = Math.atan2(th - gH(e) - 1.4, D); e.ads = D > 12;
    if (canShoot(e) && Math.abs(angDiff(e.angle, ang)) < 0.2) { const w = curWeapon(e); if (w && Math.random() < dt * (w.auto ? 7 : 2.4)) { const g = ang + a.nx; tryShoot(e, e.x + Math.cos(g) * D, e.y + Math.sin(g) * D, th + a.ny * D); } }
    if (curWeapon(e) && curWeapon(e).mag <= 0) startReload(e);
  } else {
    if (e.slot >= 0) switchSlot(e, -1); const gx = LAW.seen ? p.x : LAW.x, gy = LAW.seen ? p.y : LAW.y, G = Math.hypot(gx - e.x, gy - e.y);
    if (G > 1.1) { const q = navSteer(e, gx, gy); mx = q.x * 0.95; my = q.y * 0.95; e.wantSprint = true; if (!a.see || D > 6) ang = Math.atan2(my, mx); } e.pitch = 0;
    if (D < 1.3 && e.punchT <= 0 && Math.random() < dt * 0.8) e.punchT = 0.25;
  }
  move(e, mx, my, dt); e.angle += angDiff(e.angle, ang) * Math.min(1, dt * 8);
  if (e.spd < 0.4 && Math.hypot(mx, my) > 0.5) { a.sk = (a.sk || 0) + dt; if (a.sk > 0.7) { jump(e); a.sk = 0; } } else a.sk = 0;
}
function updateNpc(e, dt) {
  if (e.vehicle) { if (e.vehicle.driver !== e && !e.ride) e.vehicle = null; return; }
  if (e.npc === 'bot') { updateBot(e, dt); return; }
  if (e.npc === 'cop') updateCop(e, dt); else if (e.npc === 'ped') updatePed(e, dt); else if (e.npc === 'thief') updateThief(e, dt); else move(e, 0, 0, dt);
}
// ---------- siren: one sound, as loud as the nearest police car ----------
let siren = null;
function sirenSound() {
  let best = 1e9; for (const c of cars) if (c.siren) best = Math.min(best, Math.hypot(c.x - player.x, c.y - player.y));
  const vol = actx && !muted && state === 'play' && !matchPaused() ? Math.pow(clamp(1 - best / 150, 0, 1), 1.8) * 0.05 : 0;
  if (!siren && vol > 0) { const o = actx.createOscillator(), l = actx.createOscillator(), lg = actx.createGain(), g = actx.createGain(), f = actx.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = 900; l.type = 'sine'; l.frequency.value = 0.45; lg.gain.value = 330; l.connect(lg); lg.connect(o.frequency); f.type = 'lowpass'; f.frequency.value = 2400; o.connect(f); f.connect(g); g.gain.value = 0; g.connect(AOUT); o.start(); l.start(); siren = g; }
  if (siren) siren.gain.setTargetAtTime(vol, actx.currentTime, 0.2);
}
