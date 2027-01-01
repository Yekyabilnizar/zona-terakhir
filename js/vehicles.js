'use strict';
// ---------- kendaraan ----------
const CAR_CIRCLES = [-1.45, 0, 1.45];
const CAR_R = 0.98;

function spawnCars() {
  if (cars) for (const c of cars.slice()) { c.driver = null; removeCar(c); }
  cars = [];
  // parked at the kerb, facing along the road, with clear space ahead and behind
  const want = MOBILE ? 30 : 44, mid = WORLD / 2;
  let tries = 0;
  while (cars.length < want && tries++ < 5000) {
    const q = randomRoadSpot(), lane = Math.random() < 0.5 ? -1 : 1, inCity = Math.hypot(q.x - mid, q.y - mid) < CITY_R2 + 90;
    if (q.r.ramp || q.r.tol || q.r.ring || (!inCity && Math.random() < 0.6)) continue;
    const off = q.r.w / 2 + 0.1, x = q.x + q.dy * off * lane, y = q.y - q.dx * off * lane, angle = Math.atan2(q.dy, q.dx) + (lane > 0 ? 0 : Math.PI);
    const fx0 = Math.cos(angle), fy0 = Math.sin(angle);
    if (x < 30 || y < 30 || x > WORLD - 30 || y > WORLD - 30 || inWater(x, y)) continue;
    if (![-4, -2, 0, 2, 4].every((o) => circleFree(x + fx0 * o, y + fy0 * o, CAR_R + 0.1))) continue;
    if (overDeck(x, y, 4) !== null || nodesNear(x, y, 14).some((n) => n.hop.length)) continue;
    if (Math.abs(hAt(x + fx0 * 2, y + fy0 * 2) - hAt(x - fx0 * 2, y - fy0 * 2)) > 0.9 || Math.abs(hAt(x - fy0, y + fx0) - hAt(x + fy0, y - fx0)) > 0.4) continue;
    if (cars.some((c) => d2(c.x, c.y, x, y) < 26 * 26)) continue;
    newCar(x, y, angle, weighted({ kei: 20, mpv: 26, cross: 18, suv: 14, pickup: 12, evo: 5 }), pick(CAR_COLORS));
  }
}
function carCircles(c) {
  const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
  return CAR_CIRCLES.map((o) => ({ x: c.x + fx * o, y: c.y + fy * o }));
}
function collideWithCar(e, c) {
  if (e.vehicle === c) return;
  for (const p of carCircles(c)) {
    const dx = e.x - p.x, dy = e.y - p.y, m = e.r + CAR_R, dd = dx * dx + dy * dy;
    if (dd < m * m && dd > 1e-6) { const d = Math.sqrt(dd); e.x = p.x + (dx / d) * m; e.y = p.y + (dy / d) * m; }
  }
}
// distance from an entity to a car's body (0 when touching)
function carDist(e, c) {
  let m = 1e9;
  for (const p of carCircles(c)) m = Math.min(m, Math.hypot(e.x - p.x, e.y - p.y) - CAR_R);
  return Math.max(0, m);
}
// steal = also cars with someone at the wheel, when they are nearly standing still
function nearestCar(e, r, steal) {
  let best = null, bd = r;
  for (const c of cars) {
    if (c.wreck || (c.driver && !(steal && c.driver.npc && Math.abs(c.speed) < 4))) continue;
    if (d2(e.x, e.y, c.x, c.y) > 100) continue;
    if (Math.abs(gH(e) - hC(c, c.x, c.y)) > 2) continue;   // not a car on the deck above you (or the road below)
    const d = carDist(e, c);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
function enterVehicle(e, c) {
  if (!c || c.wreck || e.vehicle) return;
  if (e.isPlayer && RP && !rpMayEnter(c)) return;
  if (c.driver) { if (!e.isPlayer || !c.driver.npc) return; const o = c.driver; exitVehicle(o, true); fleeFrom(o, e.x, e.y, 10); }
  // the car keeps the level it stands on (deck or the road below); the driver sits in it with no extra lift
  if (c.zr === undefined) c.zr = hLay(c.x, c.y, gH(e));
  c.driver = e; e.vehicle = c; e.posture = 'sit'; e.ads = false; e.reloadT = 0; e.healT = 0; e.sprinting = false; e.jy = 0; e.jv = 0;
  c.speed = 0; c.vx = 0; c.vy = 0;
  sfx('door', c.x, c.y);
  if (e.isPlayer) { e.angle = c.angle; pitch = -0.12; lastLookT = 0; startEngine(); if (RP) rpEntered(c); }
}
function exitVehicle(e, force) {
  const c = e.vehicle;
  if (!c) return;
  // too fast to step out: the car brakes by itself and the door opens as soon as it is slow (see updateCars)
  if (!force && !c.gone && Math.abs(c.speed) > 3) { if (e.isPlayer) { if (c.driver === e && !c.outT) announce('Mengerem, lalu turun'); c.outT = c.driver === e ? 5 : 0; if (c.driver === e) return; } if (Math.abs(c.speed) > 9) { if (e.isPlayer) announce('Tunggu mobilnya pelan'); return; } }
  c.outT = 0;
  if (c.driver === e) c.driver = null; e.vehicle = null; e.posture = 'stand';   // a passenger leaves the driver in place
  const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
  const sides = [[-fy, fx], [fy, -fx], [-fx, -fy], [fx, fy]];   // the driver sits on the right
  // step out on the car's own level (a flyover deck stays a deck, the road underneath stays the road)
  let lv = hC(c, c.x, c.y);
  // the four sides first, then wider and wider rings: a car wedged between walls never keeps anyone inside
  let out = false;
  const roomAt = (x, y, dz) => {
    const h = hC(c, x, y); if (Math.abs(h - lv) > dz || x < 3 || y < 3 || x > WORLD - 3 || y > WORLD - 3) return false;
    for (const [ax, ay] of [[0, 0], [0.32, 0], [-0.32, 0], [0, 0.32], [0, -0.32]]) if (blocked3(x + ax, y + ay, h + 0.5) || blocked3(x + ax, y + ay, h + 1.4)) return false;
    if (cars.some((o) => o !== c && d2(o.x, o.y, x, y) < 16 && Math.abs(hC(o, o.x, o.y) - h) < 2 && carCircles(o).some((p) => d2(p.x, p.y, x, y) < (CAR_R + 0.4) ** 2))) return false;
    e.x = x; e.y = y; lv = h; return true;
  };
  for (const [i, [sx, sy]] of sides.entries()) if ((out = roomAt(c.x + sx * (i < 2 ? 1.75 : 3), c.y + sy * (i < 2 ? 1.75 : 3), 1.2))) break;
  for (let r = 3; r < 26 && !out; r += r < 8 ? 1 : 2) for (let k = 0; k < 16 && !out; k++) { const a = c.angle + Math.PI / 2 + k * Math.PI / 8; out = roomAt(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 1.2 + r * 0.15); }
  e.jy = Math.max(0, lv - hAt(e.x, e.y)); e.jv = 0; e.zAbs = hAt(e.x, e.y) + e.jy; e.zx = e.x; e.zy = e.y;
  if (Math.abs(c.speed) > 3) damage(e, Math.abs(c.speed) * 2, null);
  sfx('door', c.x, c.y);
  if (e.isPlayer) {
    stopEngine();
    touch.gas = touch.brake = touch.left = touch.right = false;
    document.querySelectorAll('#touchUI .drive').forEach((b) => b.classList.remove('on'));
  }
}
function damageCar(c, amount, src, crash) {
  if (c.wreck) return;
  const k0 = c.hp / c.maxHp, mine = player && player.vehicle === c;
  if (crash && RP) c.hp = Math.min(c.hp, Math.max(c.maxHp * 0.04, c.hp - amount)); else c.hp -= amount;   // a bump wrecks the engine, it never blows the car up
  if (src) c.lastHit = src;
  const k1 = c.hp / c.maxHp; if (RP && mine) for (const [k, t] of [[0.5, 'Mobil mulai rusak. Bengkel bisa memperbaikinya.'], [LIMP, 'Mesin rusak! Mobil cuma bisa jalan pelan ke bengkel.']]) if (k0 >= k && k1 < k) toast(t, 'bad');
  if (c.hp > 0) return;
  if (RP && mine) { if (!(c.fuse > 0)) { c.hp = 0; c.fuse = 5; sfx('crash', c.x, c.y); buzz(120); } } else explodeCar(c);   // time to get out first
}
const LIMP = 0.15;
function explodeCar(c) {
  c.wreck = true; c.fuse = 0; c.hp = 0; c.speed = 0; c.burnT = 8; if (c.job && typeof jobCarLost === 'function') jobCarLost(c);
  const u = c.mesh.userData;
  u.paint.color.set(0x1e1b18); u.paint.metalness = 0; u.paint.roughness = 1; u.paint.clearcoat = 0; u.paint.envMapIntensity = 0.1;
  for (let i = 0; i < 40; i++) addSpark(c.x + rand(-1, 1), c.y + rand(-1, 1), hC(c, c.x, c.y) + rand(0.5, 1.5), 1, rand(0.3, 0.7), 0.1, 1, rand(0.4, 1.0), 8);
  sfx('boom', c.x, c.y);
  if (player && d2(player.x, player.y, c.x, c.y) < 30 * 30) buzz(120);
  const src = c.lastHit;
  for (const e of entities) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - c.x, e.y - c.y);
    if (d < 7) {
      if (e.vehicle === c) exitVehicle(e, true);
      damage(e, (1 - d / 7) * 130, src && src !== e ? src : null);
    }
  }
}
function impactKeep(c) { return Math.abs(c.speed) > 7 ? -0.2 : 0.3; }
function updateCars(dt) {
  for (const c of cars) {
    if (c.burnT > 0) {
      c.burnT -= dt;
      if (Math.random() < 0.5) addSpark(c.x + rand(-1, 1), c.y + rand(-1.5, 1.5), hC(c, c.x, c.y) + 1.3, 1, rand(0.35, 0.6), 0.05, 1, rand(0.3, 0.7), 1.5);
    }
    if (c.wreck) continue;
    if (c.fuse > 0) { c.fuse -= dt; if (Math.random() < 0.4) addSpark(c.x + rand(-1, 1), c.y + rand(-1, 1), hC(c, c.x, c.y) + 1.1, 1, rand(0.35, 0.6), 0.05, 1, rand(0.3, 0.7), 1.5); if (c.fuse <= 0) { explodeCar(c); continue; } }
    // a parked car that nobody touches costs nothing
    if (!c.driver && Math.abs(c.speed) < 0.05 && c.slip < 0.05 && c.zr !== undefined && c.rest > 0.6) continue;
    c.rest = c.driver || Math.abs(c.speed) > 0.05 ? 0 : (c.rest || 0) + dt;
    const K = CAR_KINDS[c.kind];
    let throttle = 0, steerIn = 0, brake = false, steerUser = false;
    const d = c.driver;
    if (d && d.isPlayer) {
      throttle = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      steerIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      brake = !!keys.Space;
      if (touch.move) {
        const dx = touch.move.x - touch.move.ox, dy = touch.move.y - touch.move.oy;
        if (Math.abs(dx) > 6) steerIn = clamp((dx - Math.sign(dx) * 6) / 38, -1, 1);
        if (!touch.gas && !touch.brake && Math.abs(dy) > 14) throttle = clamp(-dy / 45, -1, 1);
      }
      if (touch.left) steerIn = -1;
      if (touch.right) steerIn = 1;
      if (touch.left && touch.right) steerIn = 0;
      if (touch.gas) throttle = 1;
      if (touch.brake) throttle = -1;
      steerUser = steerIn !== 0;
      if (c.outT > 0) { c.outT -= dt; throttle = 0; brake = true; if (Math.abs(c.speed) <= 3 || c.outT <= 0) { c.speed = clamp(c.speed, -3, 3); exitVehicle(d); continue; } }
      if (c.fuel <= 0) throttle = 0; else c.fuel = Math.max(0, c.fuel - (0.004 + Math.abs(c.speed) * 0.0011 * (K.acc / 8)) * dt);
    } else if (d) { const q = npcDrive(d, c, dt); throttle = q.throttle; steerIn = q.steer; brake = q.brake; }
    if (c.driver !== d) continue;
    // terrain under the car: pitch (nose up = +) and roll (on a flyover deck when the car is up there)
    if (c.zr === undefined) c.zr = hAt(c.x, c.y);
    const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
    const hf = hC(c, c.x + fx * 1.4, c.y + fy * 1.4), hb = hC(c, c.x - fx * 1.4, c.y - fy * 1.4);
    const hl = hC(c, c.x + fy * 0.8, c.y - fx * 0.8), hr = hC(c, c.x - fy * 0.8, c.y + fx * 0.8);
    const tp = Math.atan2(hf - hb, 2.8), tr = Math.atan2(hl - hr, 1.6);
    c.tp += (tp - c.tp) * Math.min(1, dt * 10); c.tr += (tr - c.tr) * Math.min(1, dt * 10);
    const road = onRoad(c.x, c.y, 0.5);
    const roadMul = road ? 1 : K.R > 0.38 ? 0.85 : 0.7;
    const maxF = K.v * roadMul * (RP && c.hp < c.maxHp * LIMP ? 0.28 : 1), maxR = -9;
    c.braking = brake || (throttle < 0 && c.speed > 0.5) || (c.driver && !throttle && Math.abs(c.speed) < 0.4);
    if (throttle > 0) c.speed += (c.speed < -0.5 ? 18 : K.acc * (1 - Math.max(0, c.speed) / (K.v * 1.18))) * throttle * dt;
    else if (throttle < 0) c.speed += (c.speed > 0.5 ? -18 : -6) * -throttle * dt;
    else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), (road ? 2.5 : 4) * dt);
    if (brake) c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 20 * dt);
    if (inWater(c.x, c.y)) c.speed -= c.speed * Math.min(1, dt * 2.6);   // river: the car bogs down
    // gravity on slopes (parked cars keep their handbrake on)
    if (d) c.speed -= GRAV * Math.sin(c.tp) * 0.85 * dt;
    if (c.speed > maxF) c.speed -= Math.min(c.speed - maxF, 10 * dt);
    c.speed = clamp(c.speed, maxR, K.v);
    // speed-sensitive steering: full lock when slow, gentle at speed, quick self-centering
    const absS = Math.abs(c.speed);
    const maxSteer = lerp(0.58, 0.1, clamp(absS / 26, 0, 1));
    const target = steerIn * maxSteer;
    c.steer += (target - c.steer) * Math.min(1, dt * (steerUser ? 5 : 9));
    let yawRate = c.speed * Math.tan(c.steer) / (K.wf - K.wr);
    const yawMax = Math.min(1.9, (brake ? 20 : 15) / Math.max(absS, 1));   // limit sideways g-force
    yawRate = clamp(yawRate, -yawMax, yawMax);
    c.angle += yawRate * dt;
    const nfx = Math.cos(c.angle), nfy = Math.sin(c.angle);
    // tyre grip: velocity is pulled toward the heading; low grip = drift
    const grip = brake ? 2.2 : road ? 12 : 8;
    const k = Math.min(1, grip * dt);
    c.vx += (nfx * c.speed - c.vx) * k; c.vy += (nfy * c.speed - c.vy) * k;
    const mx = c.vx * dt, my = c.vy * dt;   // moved in small steps below so fast cars can't skip through railings
    c.slip = Math.abs(-c.vx * nfy + c.vy * nfx);
    // body roll & pitch for feel
    const accel = (c.speed - (c.prevSpeed || 0)) / dt; c.prevSpeed = c.speed;
    c.roll += (clamp(-yawRate * absS * 0.006, -0.07, 0.07) - c.roll) * Math.min(1, dt * 5);
    c.pitchA += (clamp(-accel * 0.005, -0.05, 0.05) - c.pitchA) * Math.min(1, dt * 5);
    if ((brake || c.slip > 3) && absS > 8 && Math.random() < 0.5) addSpark(c.x - nfx * 1.4, c.y - nfy * 1.4, hC(c, c.x, c.y) + 0.1, 0.5, 0.5, 0.5, 1, 0.6, 0.5);
    // collisions with the world, in sub-steps of at most 0.35 m
    let hit = 0, hitCar = null;
    const nSub = Math.max(1, Math.ceil(Math.hypot(mx, my) / 0.35));
    for (let si = 0; si < nSub; si++) {
      c.x += mx / nSub; c.y += my / nSub;
      for (const p of carCircles(c)) {
        const e = { x: p.x, y: p.y, r: CAR_R };
        const ox = e.x, oy = e.y;
        for (const o of cellAt(p.x, p.y)) {
          if (!o.solid || o.ht < 0.4) continue;
          if (o.gy + o.base > c.zr + 2.2 || o.gy + o.ht < c.zr + 0.3) continue;   // above or below the car (flyover decks, the road underneath)
          if (o.kind === 'circle') {
            const dx = e.x - o.x, dy = e.y - o.y, m = e.r + o.r, dd = dx * dx + dy * dy;
            if (dd < m * m && dd > 1e-6) { const dd2 = Math.sqrt(dd); e.x = o.x + (dx / dd2) * m; e.y = o.y + (dy / dd2) * m; }
          } else collideRect(e, o);
        }
        e.x = clamp(e.x, 2, WORLD - 2); e.y = clamp(e.y, 2, WORLD - 2);
        keepOnIsland(e, -2);
        if (e.x !== ox || e.y !== oy) { c.x += e.x - ox; c.y += e.y - oy; hit = Math.max(hit, 1); }
      }
      c.zr = hLay(c.x, c.y, c.zr);
    }
    c.zr = hLay(c.x, c.y, c.zr);
    // other cars
    for (const o of cars) {
      if (o === c || d2(o.x, o.y, c.x, c.y) > 36 || Math.abs(hC(o, o.x, o.y) - hC(c, c.x, c.y)) > 1.8) continue;
      for (const p of carCircles(c)) for (const q of carCircles(o)) {
        const dx = p.x - q.x, dy = p.y - q.y, dd = dx * dx + dy * dy, m = CAR_R * 2;
        if (dd < m * m && dd > 1e-6) {
          const dd2 = Math.sqrt(dd), push = (m - dd2) / 2;
          c.x += (dx / dd2) * push; c.y += (dy / dd2) * push;
          if (!o.wreck) { o.x -= (dx / dd2) * push; o.y -= (dy / dd2) * push; o.speed *= 0.9; o.rest = 0; }
          hit = Math.max(hit, 1); hitCar = o;
        }
      }
    }
    if (hit) {
      const impact = Math.abs(c.speed);
      if (impact > 7) {
        if (!(c.hitT > gameTime)) { c.hitT = gameTime + 0.35; damageCar(c, impact * (d && d.isPlayer ? 1.5 : 1), null, true); } if (RP && d && d.isPlayer) rpCrash(c, impact, hitCar);
        // a hard crash hurts, but a crash alone never knocks anyone out
        if (d && d.isPlayer && impact > 17 && !(d.crashT > gameTime)) { d.crashT = gameTime + 1.2; const hurt = Math.min((impact - 15) * 1.3, d.hp - 12); if (hurt > 0) { damage(d, hurt, null); dmgFlash = 0.25; } }
        if (d && d.isPlayer) camShake = 0.12;
        sfx('crash', c.x, c.y);
      }
      c.speed *= impactKeep(c);
      c.vx *= 0.4; c.vy *= 0.4;
    }
    // running people over
    for (const e of entities) {
      if (!e.alive || e.vehicle) continue;
      for (const p of carCircles(c)) {
        if (d2(e.x, e.y, p.x, p.y) < (CAR_R + e.r) ** 2) {
          if (Math.abs(c.speed) > 4 && !(e.carT > gameTime)) { e.carT = gameTime + 0.6; damage(e, Math.abs(c.speed) * (d && d.isPlayer ? 5 : 2), d || null); c.speed *= 0.85; e.mvx = c.vx * 0.9; e.mvy = c.vy * 0.9; }
          break;
        }
      }
    }
    if (d) { const sz = K.sz === undefined ? -0.2 : K.sz; d.x = c.x + nfx * sz - nfy * 0.4; d.y = c.y + nfy * sz + nfx * 0.4; d.jy = K.seat + hC(c, c.x, c.y) - hLay(d.x, d.y, c.zr); /* gH() already puts a driver on the car's level */ d.zAbs = undefined; d.moving = false; d.spd = 0; d.vx = c.vx; d.vy = c.vy; }
    c.wheelRot += c.speed * dt / K.R;
  }
}
function syncCars() {
  const cx = camera.position.x, cz = camera.position.z;
  for (const c of cars) {
    const dc = d2(c.x, c.y, cx, cz), far = dc > (MOBILE ? 200 * 200 : 260 * 260) && c !== (player && player.vehicle);
    c.mesh.visible = !far;
    if (far) continue;
    // sit on the line through the front and rear wheel contact points (no floating on slopes / crests)
    const fx = Math.cos(c.angle), fy = Math.sin(c.angle), hc = hC(c, c.x, c.y);
    const hw = (hC(c, c.x + fx * 1.4, c.y + fy * 1.4) + hC(c, c.x - fx * 1.4, c.y - fy * 1.4)) / 2;
    c.mesh.position.set(c.x, Math.max(hw, hc - 0.25), c.y);
    c.mesh.rotation.order = 'YXZ';
    c.mesh.rotation.set(-c.tp, Math.PI / 2 - c.angle, c.tr);
    const b = c.mesh.userData.body;
    b.rotation.z = c.roll; b.rotation.x = c.pitchA;
    const u = c.mesh.userData, tl = c.wreck ? 0 : c.braking && c.driver ? 2 : c.driver && WX.glow > 0.3 ? 1 : 0;
    if (u.tl !== tl) { u.tl = tl; u.tail.color.setHex([0x8c0d10, 0xd01818, 0xff3a30][tl]); }
    if (u.beacon) { const on = c.siren, k = Math.floor(performance.now() / 160) % 4; u.beacon[0].visible = !on || k < 2; u.beacon[1].visible = !on || k >= 2; }
    b.position.y = Math.abs(c.speed) > 1 && !onRoad(c.x, c.y, 0) ? Math.sin(performance.now() / 70) * 0.015 : 0;
    const small = dc > 120 * 120;
    for (const w of c.mesh.userData.wheels) {
      w.wheel.castShadow = !small && dc < 45 * 45;
      w.wheel.rotation.x = c.wheelRot;
      if (w.front) w.pivot.rotation.y = -c.steer;
    }
  }
}
function hC(c, x, y) { return hLay(x, y, c.zr === undefined ? hAt(c.x, c.y) : c.zr); }
// does a bullet at (x, y, h) hit a car? returns the car
function bulletHitsCar(x, y, h, owner) {
  for (const c of cars) {
    if (owner && owner.vehicle === c) continue;
    const dx = x - c.x, dy = y - c.y;
    if (dx * dx + dy * dy > 9) continue;
    const hh = h - hC(c, c.x, c.y);
    if (hh > CAR_KINDS[c.kind].roof) continue;
    const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
    const along = dx * fx + dy * fy, side = -dx * fy + dy * fx;
    if (Math.abs(along) < CAR_KINDS[c.kind].f && Math.abs(side) < 0.95 && hh > 0.2) return c;
  }
  return null;
}

// ---------- engine + tyre sound (player's car) ----------
let eng = null, ENG_BUF = null;
// one second of a 4-cylinder idling at 1200 rpm (40 firing pulses): each pulse is an exhaust thump (damped
// low resonance + filtered noise burst), with a small per-cylinder imbalance so it burbles instead of buzzing.
// Played as a loop with playbackRate following rpm, so pitch and pulse rate rise together like a real engine.
function engineBuf() {
  if (ENG_BUF) return ENG_BUF;
  const sr = actx.sampleRate, len = sr, buf = actx.createBuffer(2, len, sr);
  const pulses = 40, per = len / pulses, cyl = [1, 0.82, 0.93, 0.76];
  for (let c = 0; c < 2; c++) {
    const D = buf.getChannelData(c);
    let lp = 0, lp2 = 0;
    const a = 1 - Math.exp(-2 * Math.PI * 900 / sr), a2 = 1 - Math.exp(-2 * Math.PI * 260 / sr);
    for (let i = 0; i < len; i++) {
      const k = Math.floor(i / per), tp = (i - k * per) / sr, amp = cyl[k % 4] * (c ? 0.97 : 1);
      const n = Math.random() * 2 - 1;
      lp += a * (n - lp); lp2 += a2 * (lp - lp2);
      const env = Math.exp(-tp / 0.0065);
      let x = Math.sin(2 * Math.PI * 95 * tp) * env * 0.9 + Math.sin(2 * Math.PI * 190 * tp + 0.6) * env * 0.35;
      x += lp2 * 3.2 * Math.exp(-tp / 0.012) + lp * 0.5 * env;
      D[i] = Math.tanh(x * amp * 1.6) * 0.8;
    }
    // crossfade the loop seam
    const fade = 256; for (let i = 0; i < fade; i++) { const w = i / fade; D[i] = D[i] * w + D[len - fade + i] * (1 - w); }
  }
  return ENG_BUF = buf;
}
function startEngine() {
  if (!actx || muted || eng) return;
  const t = actx.currentTime;
  const out = actx.createGain(); out.gain.value = 0; out.connect(AOUT);
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.8; lp.connect(out);
  const src = actx.createBufferSource(); src.buffer = engineBuf(); src.loop = true; src.playbackRate.value = 0.5;
  src.connect(lp);
  // intake / drivetrain whine under load
  const wh = actx.createBufferSource(); wh.buffer = noiseBuf; wh.loop = true;
  const whf = actx.createBiquadFilter(); whf.type = 'bandpass'; whf.frequency.value = 700; whf.Q.value = 3;
  const whg = actx.createGain(); whg.gain.value = 0;
  wh.connect(whf); whf.connect(whg); whg.connect(out);
  // tyre roll on asphalt / grass
  const rl = actx.createBufferSource(); rl.buffer = noiseBuf; rl.loop = true;
  const rlf = actx.createBiquadFilter(); rlf.type = 'lowpass'; rlf.frequency.value = 400;
  const rlg = actx.createGain(); rlg.gain.value = 0;
  rl.connect(rlf); rlf.connect(rlg); rlg.connect(AOUT);
  // tyre screech
  const sk = actx.createBufferSource(); sk.buffer = noiseBuf; sk.loop = true;
  const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 7;
  const skg = actx.createGain(); skg.gain.value = 0;
  sk.connect(bp); bp.connect(skg); skg.connect(AOUT);
  for (const n of [src, wh, rl, sk]) n.start(t);
  // starter: a few slow cranks, catch, rev flare, settle to idle
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.16, t + 0.15);
  src.playbackRate.setValueAtTime(0.18, t); src.playbackRate.linearRampToValueAtTime(0.3, t + 0.35);
  src.playbackRate.linearRampToValueAtTime(1.6, t + 0.6); src.playbackRate.linearRampToValueAtTime(0.75, t + 1.1);
  eng = { out, lp, src, wh, whg, whf, rl, rlg, rlf, sk, skg, rpm: 0.2, gear: 1, t0: t };
}
function stopEngine() {
  if (!eng) return;
  const e = eng; eng = null;
  const t = actx.currentTime;
  e.out.gain.cancelScheduledValues(t); e.out.gain.setValueAtTime(e.out.gain.value, t); e.out.gain.linearRampToValueAtTime(0, t + 0.4);
  e.skg.gain.value = 0;
  for (const n of [e.src, e.wh, e.rl, e.sk]) { try { n.stop(t + 0.45); } catch (er) {} }
  e.rlg.gain.value = 0;
}
const GEARS = [0, 7, 13, 19, 25, 40];
function updateEngine(dt) {
  if (!eng || !player.vehicle) return;
  const c = player.vehicle, s = Math.abs(c.speed);
  let g = 1;
  while (g < GEARS.length - 1 && s > GEARS[g]) g++;
  const lo = GEARS[g - 1], hi = GEARS[g];
  const throttle = (keys.KeyW || keys.ArrowUp || touch.gas) ? 1 : 0;
  let target = 0.18 + 0.82 * clamp((s - lo) / (hi - lo), 0, 1);
  if (g === 1) target = 0.18 + 0.7 * clamp(s / hi, 0, 1) + throttle * 0.12;
  eng.rpm += (target - eng.rpm) * Math.min(1, (dt || 0.016) * 6);
  const t = actx.currentTime;
  if (t - eng.t0 < 1.1) return;   // let the start-up flare play out
  // idle 0.75x (900 rpm) up to ~3.6x (4300 rpm)
  eng.src.playbackRate.setTargetAtTime(0.75 + eng.rpm * 2.85, t, 0.06);
  eng.lp.frequency.setTargetAtTime(700 + eng.rpm * 1800 + throttle * 900, t, 0.05);
  eng.out.gain.setTargetAtTime(0.13 + eng.rpm * 0.07 + throttle * 0.06, t, 0.08);
  eng.whf.frequency.setTargetAtTime(500 + eng.rpm * 1600, t, 0.06);
  eng.whg.gain.setTargetAtTime(throttle * (0.02 + eng.rpm * 0.05), t, 0.08);
  const onRd = onRoad(c.x, c.y, 0);
  eng.rlf.frequency.setTargetAtTime(onRd ? 380 + s * 18 : 900 + s * 25, t, 0.1);
  eng.rlg.gain.setTargetAtTime(clamp(s / 25, 0, 1) * (onRd ? 0.07 : 0.11), t, 0.1);
  const skid = c.slip > 2.5 && s > 6 ? clamp((c.slip - 2.5) / 6, 0, 1) * 0.12 : 0;
  eng.skg.gain.setTargetAtTime(skid, t, 0.05);
}
