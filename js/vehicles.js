'use strict';
// ---------- kendaraan ----------
const CAR_CIRCLES = [-1.45, 0, 1.45];
const CAR_R = 0.98;

function spawnCars() {
  if (cars) for (const c of cars) scene.remove(c.mesh);
  cars = [];
  let tries = 0;
  while (cars.length < 16 && tries++ < 600) {
    let x, y, angle;
    if (cars.length < 12) {
      const r = pick(roads);
      if (r.horiz) { x = rand(20, WORLD - 20); y = r.y + r.h / 2 + (Math.random() < 0.5 ? -2 : 2); angle = Math.random() < 0.5 ? 0 : Math.PI; }
      else { y = rand(20, WORLD - 20); x = r.x + r.w / 2 + (Math.random() < 0.5 ? -2 : 2); angle = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2; }
    } else { x = rand(20, WORLD - 20); y = rand(20, WORLD - 20); angle = rand(-Math.PI, Math.PI); }
    if (!circleFree(x, y, 3)) continue;
    if (cars.some((c) => d2(c.x, c.y, x, y) < 15 * 15)) continue;
    const kind = Math.random() < 0.4 ? 'pickup' : 'sedan';
    const c = { x, y, angle, speed: 0, vx: 0, vy: 0, roll: 0, pitchA: 0, steer: 0, hp: 500, maxHp: 500, driver: null, kind, wreck: false, burnT: 0, lastHit: null, wheelRot: 0 };
    c.mesh = buildCar(kind, pick(CAR_COLORS));
    scene.add(c.mesh);
    cars.push(c);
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
function nearestCar(e, r) {
  let best = null, bd = r * r;
  for (const c of cars) {
    if (c.wreck || c.driver) continue;
    const d = d2(e.x, e.y, c.x, c.y);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
function enterVehicle(e, c) {
  if (!c || c.wreck || c.driver || e.vehicle) return;
  c.driver = e; e.vehicle = c; e.posture = 'sit'; e.ads = false; e.reloadT = 0; e.healT = 0; e.sprinting = false;
  if (e.isPlayer) { e.angle = c.angle; pitch = -0.12; startEngine(); announce(isTouch ? 'Joystick kiri untuk gas dan belok' : 'W/S gas-rem, A/D belok, F turun'); }
}
function exitVehicle(e, force) {
  const c = e.vehicle;
  if (!c) return;
  if (!force && Math.abs(c.speed) > 9) return;
  c.driver = null; e.vehicle = null; e.posture = 'stand';
  const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
  const sides = [[-fy, fx], [fy, -fx], [-fx, -fy], [fx, fy]];
  for (const [sx, sy] of sides) {
    const x = c.x + sx * 2.1, y = c.y + sy * 2.1;
    if (!blocked3(x, y, 0.5) && x > 1 && y > 1 && x < WORLD - 1 && y < WORLD - 1) { e.x = x; e.y = y; break; }
  }
  if (Math.abs(c.speed) > 3) damage(e, Math.abs(c.speed) * 2, null);
  if (e.isPlayer) stopEngine();
}
function damageCar(c, amount, src) {
  if (c.wreck) return;
  c.hp -= amount;
  if (src) c.lastHit = src;
  if (c.hp <= 0) explodeCar(c);
}
function explodeCar(c) {
  c.wreck = true; c.hp = 0; c.speed = 0; c.burnT = 8;
  const u = c.mesh.userData;
  u.paint.color.set(0x1e1b18); u.paint.metalness = 0; u.paint.roughness = 1;
  for (let i = 0; i < 40; i++) addSpark(c.x + rand(-1, 1), c.y + rand(-1, 1), rand(0.5, 1.5), 1, rand(0.3, 0.7), 0.1, 1, rand(0.4, 1.0), 8);
  sfx('boom', c.x, c.y);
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
      if (Math.random() < 0.5) addSpark(c.x + rand(-1, 1), c.y + rand(-1.5, 1.5), 1.3, 1, rand(0.35, 0.6), 0.05, 1, rand(0.3, 0.7), 1.5);
    }
    if (c.wreck) continue;
    let throttle = 0, steerIn = 0, brake = false;
    const d = c.driver;
    if (d && d.isPlayer) {
      throttle = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      steerIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      brake = !!keys.Space;
      if (touch.move) {
        const dx = touch.move.x - touch.move.ox, dy = touch.move.y - touch.move.oy;
        if (Math.abs(dx) > 8) steerIn = clamp(dx / 45, -1, 1);
        if (!touch.gas && !touch.brake && Math.abs(dy) > 14) throttle = clamp(-dy / 45, -1, 1);
      }
      if (touch.gas) throttle = 1;
      if (touch.brake) throttle = -1;
    }
    const roadMul = onRoad(c.x, c.y, 0) ? 1 : 0.72;
    const maxF = 30 * roadMul, maxR = -8;
    if (throttle > 0) c.speed += (c.speed < 0 ? 16 : 8.5) * throttle * dt;
    else if (throttle < 0) c.speed += (c.speed > 0 ? -16 : -6) * -throttle * dt;
    else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 3.5 * dt);
    if (brake) c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 20 * dt);
    if (c.speed > maxF) c.speed -= Math.min(c.speed - maxF, 10 * dt);
    c.speed = clamp(c.speed, maxR, 34);
    c.steer += (steerIn * 0.6 - c.steer) * Math.min(1, dt * 6);
    const turnFactor = 1 / (1 + Math.abs(c.speed) * 0.035);
    const yawRate = (c.speed * Math.tan(c.steer * turnFactor) / 2.7);
    c.angle += yawRate * dt;
    const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
    // tyre grip: velocity is pulled toward the heading; low grip = drift
    const grip = brake ? 1.8 : roadMul === 1 ? 9 : 5.5;
    const k = Math.min(1, grip * dt);
    c.vx += (fx * c.speed - c.vx) * k; c.vy += (fy * c.speed - c.vy) * k;
    c.x += c.vx * dt; c.y += c.vy * dt;
    // body roll & pitch for feel
    const accel = (c.speed - (c.prevSpeed || 0)) / dt; c.prevSpeed = c.speed;
    c.roll += (clamp(-yawRate * Math.abs(c.speed) * 0.006, -0.08, 0.08) - c.roll) * Math.min(1, dt * 5);
    c.pitchA += (clamp(-accel * 0.006, -0.06, 0.06) - c.pitchA) * Math.min(1, dt * 5);
    if (brake && Math.abs(c.speed) > 8 && Math.random() < 0.5) addSpark(c.x - fx * 1.4, c.y - fy * 1.4, 0.1, 0.5, 0.5, 0.5, 1, 0.6, 0.5);
    // collisions with the world
    let hit = 0;
    for (const p of carCircles(c)) {
      const e = { x: p.x, y: p.y, r: CAR_R };
      const ox = e.x, oy = e.y;
      for (const o of cellAt(p.x, p.y)) {
        if (!o.solid || o.ht < 0.4) continue;
        if (o.kind === 'circle') {
          const dx = e.x - o.x, dy = e.y - o.y, m = e.r + o.r, dd = dx * dx + dy * dy;
          if (dd < m * m && dd > 1e-6) { const dd2 = Math.sqrt(dd); e.x = o.x + (dx / dd2) * m; e.y = o.y + (dy / dd2) * m; }
        } else collideRect(e, o);
      }
      e.x = clamp(e.x, 2, WORLD - 2); e.y = clamp(e.y, 2, WORLD - 2);
      if (e.x !== ox || e.y !== oy) { c.x += e.x - ox; c.y += e.y - oy; hit = Math.max(hit, 1); }
    }
    // other cars
    for (const o of cars) {
      if (o === c) continue;
      for (const p of carCircles(c)) for (const q of carCircles(o)) {
        const dx = p.x - q.x, dy = p.y - q.y, dd = dx * dx + dy * dy, m = CAR_R * 2;
        if (dd < m * m && dd > 1e-6) {
          const dd2 = Math.sqrt(dd), push = (m - dd2) / 2;
          c.x += (dx / dd2) * push; c.y += (dy / dd2) * push;
          if (!o.wreck) { o.x -= (dx / dd2) * push; o.y -= (dy / dd2) * push; o.speed *= 0.9; }
          hit = Math.max(hit, 1);
        }
      }
    }
    if (hit) {
      const impact = Math.abs(c.speed);
      if (impact > 7) {
        damageCar(c, impact * 3, null);
        if (d && impact > 13) damage(d, (impact - 13) * 2.5, null);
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
          if (Math.abs(c.speed) > 4) { damage(e, Math.abs(c.speed) * 4.5, d || null); c.speed *= 0.85; }
          break;
        }
      }
    }
    if (d) { d.x = c.x - fx * 0.2 + fy * 0.42; d.y = c.y - fy * 0.2 - fx * 0.42; d.jy = 0.25; d.moving = false; d.spd = 0; d.vx = c.vx; d.vy = c.vy; }
    c.wheelRot += c.speed * dt / 0.38;
  }
}
function syncCars() {
  for (const c of cars) {
    c.mesh.position.set(c.x, 0, c.y);
    c.mesh.rotation.y = Math.PI / 2 - c.angle;
    const b = c.mesh.userData.body;
    b.rotation.z = c.roll; b.rotation.x = c.pitchA;
    b.position.y = Math.abs(c.speed) > 1 && !onRoad(c.x, c.y, 0) ? Math.sin(performance.now() / 70) * 0.015 : 0;
    for (const w of c.mesh.userData.wheels) {
      w.wheel.rotation.x = c.wheelRot;
      if (w.front) w.pivot.rotation.y = -c.steer;
    }
  }
}
// does a bullet at (x, y, h) hit a car? returns the car
function bulletHitsCar(x, y, h, owner) {
  if (h > 1.65) return null;
  for (const c of cars) {
    if (owner && owner.vehicle === c) continue;
    const dx = x - c.x, dy = y - c.y;
    if (dx * dx + dy * dy > 9) continue;
    const fx = Math.cos(c.angle), fy = Math.sin(c.angle);
    const along = dx * fx + dy * fy, side = -dx * fy + dy * fx;
    if (Math.abs(along) < 2.15 && Math.abs(side) < 0.95 && h > 0.2) return c;
  }
  return null;
}

// ---------- engine sound ----------
let engineOsc = null, engineGain = null;
function startEngine() {
  if (!actx || muted || engineOsc) return;
  engineOsc = actx.createOscillator(); engineOsc.type = 'sawtooth';
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
  engineGain = actx.createGain(); engineGain.gain.value = 0.05;
  engineOsc.connect(f); f.connect(engineGain); engineGain.connect(actx.destination);
  engineOsc.frequency.value = 40;
  engineOsc.start();
}
function stopEngine() {
  if (engineOsc) { try { engineOsc.stop(); } catch (e) {} engineOsc = null; }
}
function updateEngine() {
  if (!engineOsc || !player.vehicle) return;
  engineOsc.frequency.value = 38 + Math.abs(player.vehicle.speed) * 3.2;
  engineGain.gain.value = 0.035 + Math.min(0.04, Math.abs(player.vehicle.speed) * 0.002);
}
