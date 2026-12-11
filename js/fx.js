'use strict';
// ---------- peluru, efek, suara ----------
const MAX_TR = 600;
const trPos = new Float32Array(MAX_TR * 6);
const trGeo = new T.BufferGeometry();
trGeo.setAttribute('position', new T.BufferAttribute(trPos, 3));
const tracers = new T.LineSegments(trGeo, new T.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.75 }));
tracers.frustumCulled = false;
scene.add(tracers);
const MAX_SP = 500;
const spPos = new Float32Array(MAX_SP * 3);
const spCol = new Float32Array(MAX_SP * 3);
const spGeo = new T.BufferGeometry();
spGeo.setAttribute('position', new T.BufferAttribute(spPos, 3));
spGeo.setAttribute('color', new T.BufferAttribute(spCol, 3));
const sparks = new T.Points(spGeo, new T.PointsMaterial({ size: 0.1, vertexColors: true }));
sparks.frustumCulled = false;
scene.add(sparks);
const smokePos = new Float32Array(200 * 3);
const smokeGeo = new T.BufferGeometry();
smokeGeo.setAttribute('position', new T.BufferAttribute(smokePos, 3));
const smoke = new T.Points(smokeGeo, new T.PointsMaterial({ size: 0.9, color: 0x6a6a6a, transparent: true, opacity: 0.45, depthWrite: false }));
smoke.frustumCulled = false;
scene.add(smoke);
// muzzle flash
const flashMat = new T.SpriteMaterial({ map: canvasTex(64, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(0.35, 'rgba(255,180,60,0.8)'); r.addColorStop(1, 'rgba(255,120,0,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); }), color: 0xffd27a, transparent: true, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending });
const flashes = [];
for (let i = 0; i < 12; i++) { const s = new T.Sprite(flashMat); s.scale.set(0.35, 0.35, 1); s.visible = false; scene.add(s); flashes.push({ s, t: 0 }); }
let flashIdx = 0;
function flash(x, h, y) {
  const f = flashes[flashIdx++ % flashes.length];
  f.s.position.set(x, h, y); f.s.visible = true; f.t = 0.05;
}
function addSpark(x, y, h, r, g, b, n, life, spd) {
  spd = spd || 3;
  for (let i = 0; i < n; i++) particles.push({ x, y, h, vx: rand(-spd, spd), vy: rand(-spd, spd), vh: rand(0, spd * 1.3), life: life || rand(0.15, 0.35), r, g, b });
  if (particles.length > MAX_SP) particles.splice(0, particles.length - MAX_SP);
}
function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const bl = bullets[i];
    const stepLen = Math.hypot(bl.vx, bl.vy, bl.vh) * dt;
    const steps = Math.max(1, Math.ceil(stepLen / 0.5));
    let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      const sdt = dt / steps;
      bl.vh -= GRAV * sdt;
      bl.x += bl.vx * sdt; bl.y += bl.vy * sdt; bl.h += bl.vh * sdt;
      bl.dist += stepLen / steps;
      if (bl.x < 0 || bl.y < 0 || bl.x > WORLD || bl.y > WORLD || bl.h > 80) { dead = true; break; }
      if (bl.h <= 0 || blocked3(bl.x, bl.y, bl.h)) {
        dead = true;
        addSpark(bl.x, bl.y, Math.max(0.05, bl.h), 0.9, 0.8, 0.55, 3);
        break;
      }
      const car = bulletHitsCar(bl.x, bl.y, bl.h, bl.owner);
      if (car) {
        // shots through the windows can hit the driver
        const dr = car.driver;
        if (dr && bl.h > 1.05 && d2(bl.x, bl.y, dr.x, dr.y) < 1.2 * 1.2 && Math.random() < 0.6) {
          damage(dr, falloff(bl), bl.owner, bl.h > 1.38);
          if (bl.owner && bl.owner.isPlayer) { hitMarker = 0.15; sfx('hit'); }
        } else {
          damageCar(car, falloff(bl) * 0.7, bl.owner);
          addSpark(bl.x, bl.y, bl.h, 1, 0.9, 0.6, 3);
          if (bl.owner && bl.owner.isPlayer) hitMarker = 0.08;
        }
        dead = true; break;
      }
      for (const e of entities) {
        if (!e.alive || e === bl.owner || e.vehicle) continue;
        const hz = hitTest(e, bl.x, bl.y, bl.h);
        if (hz) {
          damage(e, falloff(bl), bl.owner, hz === 2);
          if (bl.owner && bl.owner.isPlayer) { hitMarker = hz === 2 ? 0.3 : 0.15; sfx('hit'); }
          addSpark(bl.x, bl.y, bl.h, 0.6, 0.05, 0.05, 6, 0.4, 2);
          dead = true;
          break;
        }
      }
    }
    bl.life -= dt;
    if (dead || bl.life <= 0) bullets.splice(i, 1);
  }
}
function falloff(bl) {
  const k = bl.dist / bl.range;
  return bl.dmg * (k < 0.5 ? 1 : Math.max(0.5, 1 - (k - 0.5) * 0.6));
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; p.vh -= 10 * dt;
    p.life -= dt;
    if (p.life <= 0 || p.h < 0) particles.splice(i, 1);
  }
  for (const f of flashes) if (f.t > 0) { f.t -= dt; if (f.t <= 0) f.s.visible = false; }
}
function syncFx() {
  let n = 0;
  for (const b of bullets) {
    if (n >= MAX_TR) break;
    const tl = 0.012;
    let tx = b.x - b.vx * tl, ty = b.y - b.vy * tl, th = b.h - b.vh * tl;
    if (d2(tx, ty, b.sx, b.sy) > d2(b.x, b.y, b.sx, b.sy)) { tx = b.sx; ty = b.sy; th = b.sh; }
    const k = n * 6;
    trPos[k] = tx; trPos[k + 1] = th; trPos[k + 2] = ty;
    trPos[k + 3] = b.x; trPos[k + 4] = b.h; trPos[k + 5] = b.y;
    n++;
  }
  trGeo.setDrawRange(0, n * 2);
  trGeo.attributes.position.needsUpdate = true;
  let m = 0;
  for (const p of particles) {
    if (m >= MAX_SP) break;
    spPos[m * 3] = p.x; spPos[m * 3 + 1] = p.h; spPos[m * 3 + 2] = p.y;
    spCol[m * 3] = p.r; spCol[m * 3 + 1] = p.g; spCol[m * 3 + 2] = p.b;
    m++;
  }
  spGeo.setDrawRange(0, m);
  spGeo.attributes.position.needsUpdate = true;
  spGeo.attributes.color.needsUpdate = true;
  // smoke from burning wrecks
  let s = 0;
  const t = performance.now() / 1000;
  for (const c of cars) {
    if (c.burnT <= 0) continue;
    for (let i = 0; i < 25 && s < 200; i++) {
      const ph = (t * 0.4 + i / 25) % 1;
      smokePos[s * 3] = c.x + Math.sin(i * 7.1 + t) * (0.4 + ph * 1.5);
      smokePos[s * 3 + 1] = 1.2 + ph * 7;
      smokePos[s * 3 + 2] = c.y + Math.cos(i * 3.3 + t) * (0.4 + ph * 1.5);
      s++;
    }
  }
  smokeGeo.setDrawRange(0, s);
  smokeGeo.attributes.position.needsUpdate = true;
}
function announce(text) { announces.push({ text, t: 2.6 }); if (announces.length > 3) announces.shift(); }

// ---------- audio ----------
let actx = null, noiseBuf = null, muted = false, sndBudget = 0;
function initAudio() {
  if (actx) return;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 1.0, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { actx = null; }
}
function sfx(type, x, y, wid) {
  if (!actx || muted || !player) return;
  if (sndBudget > 25) return;
  sndBudget++;
  const listener = player.alive ? player : (spectate && spectate.alive ? spectate : player);
  let vol = 1;
  if (x !== undefined) {
    const d = Math.hypot(x - listener.x, y - listener.y);
    vol = clamp(1 - d / (wid === 'sr' || type === 'boom' ? 400 : 200), 0, 1);
    vol *= vol;
    if (vol < 0.02) return;
  }
  const t = actx.currentTime;
  const g = actx.createGain();
  g.connect(actx.destination);
  if (type === 'shot' || type === 'death' || type === 'boom' || type === 'crash') {
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const f = actx.createBiquadFilter(); f.type = 'lowpass';
    const big = wid === 'sr' || wid === 'sg' || wid === 'dmr' || wid === 'rk7';
    f.frequency.value = type === 'boom' ? 300 : type === 'crash' ? 900 : type === 'death' ? 500 : big ? 1500 : wid === 'smg' || wid === 'p9' ? 3200 : 2400;
    src.connect(f); f.connect(g);
    const dur = type === 'boom' ? 1.2 : type === 'crash' ? 0.35 : type === 'death' ? 0.3 : big ? 0.32 : 0.12;
    g.gain.setValueAtTime((type === 'boom' ? 0.8 : 0.32) * vol * (big ? 1.3 : 1), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.start(t); src.stop(t + dur);
  } else {
    const o = actx.createOscillator();
    o.type = type === 'hit' ? 'square' : 'triangle';
    o.frequency.setValueAtTime(type === 'hit' ? 900 : type === 'pick' ? 660 : 300, t);
    if (type === 'pick') o.frequency.linearRampToValueAtTime(990, t + 0.08);
    o.connect(g);
    g.gain.setValueAtTime(type === 'hit' ? 0.05 : 0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.start(t); o.stop(t + 0.1);
  }
}
