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
// round soft dots instead of hard squares (they used to fill the screen as white blocks right in front of the camera)
const dotTex = canvasTex(32, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
const sparks = new T.Points(spGeo, new T.PointsMaterial({ size: 0.06, vertexColors: true, map: dotTex, transparent: true, alphaTest: 0.05, depthWrite: false }));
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
function flash(x, h, y, size, time) {
  const f = flashes[flashIdx++ % flashes.length];
  f.s.position.set(x, h, y); f.s.visible = true; f.t = time || 0.05;
  f.s.scale.set(size || 0.35, size || 0.35, 1);
}
// spent brass flicked out to the right of the gun
function ejectShell(e, D) {
  if (D.kind === 'shotgun' && Math.random() < 0.5) return;
  if (d2(e.x, e.y, camera.position.x, camera.position.z) > 40 * 40) return;
  const fx = Math.cos(e.angle), fy = Math.sin(e.angle), rx = -fy, ry = fx;
  const h = gH(e) + (e.posture === 'prone' ? 0.3 : e.posture === 'crouch' ? 0.95 : 1.33);
  const sp = rand(1.6, 2.6);
  particles.push({ x: e.x + fx * 0.25 + rx * 0.12, y: e.y + fy * 0.25 + ry * 0.12, h, vx: rx * sp - fx * 0.4 + rand(-0.3, 0.3), vy: ry * sp - fy * 0.4 + rand(-0.3, 0.3), vh: rand(1.2, 2.2), life: 0.9, r: 0.95, g: 0.72, b: 0.3 });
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
      if (blocked3(bl.x, bl.y, bl.h)) {
        dead = true;
        addSpark(bl.x, bl.y, Math.max(hAt(bl.x, bl.y) + 0.05, bl.h), 0.9, 0.8, 0.55, 3);
        break;
      }
      if (bl.h > 5 && bulletHitsTrain(bl.x, bl.y, bl.h)) { addSpark(bl.x, bl.y, bl.h, 0.9, 0.9, 0.9, 3); dead = true; break; }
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
          const dmgV = falloff(bl);
          if (bl.owner && bl.owner.isPlayer) { hitMarker = hz === 2 ? 0.3 : 0.15; sfx('hit', undefined, undefined, hz === 2 ? 'head' : 'body'); addDmgNum(bl.x, bl.y, bl.h + 0.3, dmgV * (hz === 2 ? 2 : 1), hz === 2); }
          damage(e, dmgV, bl.owner, hz === 2);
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
    if (p.life <= 0 || p.h < hAt(p.x, p.y)) particles.splice(i, 1);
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
    const puffs = c.burnT > 0 || c.fuse > 0 ? 25 : RP && !c.wreck && c.hp < c.maxHp * LIMP && d2(c.x, c.y, player.x, player.y) < 6400 ? 9 : 0;
    for (let i = 0; i < puffs && s < 200; i++) {
      const ph = (t * 0.4 + i / 25) % 1;
      smokePos[s * 3] = c.x + Math.sin(i * 7.1 + t) * (0.4 + ph * 1.5);
      smokePos[s * 3 + 1] = hC(c, c.x, c.y) + 1.2 + ph * 7;
      smokePos[s * 3 + 2] = c.y + Math.cos(i * 3.3 + t) * (0.4 + ph * 1.5);
      s++;
    }
  }
  smokeGeo.setDrawRange(0, s);
  smokeGeo.attributes.position.needsUpdate = true;
}
function announce(text) { announces.push({ text, t: 2.6 }); if (announces.length > 3) announces.shift(); }

// ---------- audio ----------
let actx = null, noiseBuf = null, muted = false, sndBudget = 0, AOUT = null;
function initAudio() {
  if (actx) return;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    AOUT = actx.createGain(); AOUT.gain.value = opts.vol / 100;
    const comp = actx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.18;
    AOUT.connect(comp); comp.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 1.0, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    warmGuns();
  } catch (e) { actx = null; }
}
// stereo pan + distance volume relative to the camera
function spatial(x, y, maxD) {
  const listener = player.alive ? player : (spectate && spectate.alive ? spectate : player);
  const d = Math.hypot(x - listener.x, y - listener.y);
  let vol = clamp(1 - d / maxD, 0, 1); vol *= vol;
  const a = Math.atan2(y - camera.position.z, x - camera.position.x);
  const yaw = listener.angle;
  const pan = d < 1 ? 0 : clamp(Math.sin(a - yaw), -1, 1) * 0.8;
  return { vol, pan };
}
function panNode(pan) {
  if (!actx.createStereoPanner) return null;
  const p = actx.createStereoPanner(); p.pan.value = pan; p.connect(AOUT); return p;
}
// footstep: surface-dependent short noise burst
function footstep(e) {
  if (!actx || muted || !player || sndBudget > 30) return;
  const sp = spatial(e.x, e.y, e.isPlayer ? 60 : 45);
  if (sp.vol < 0.01) return;
  sndBudget++;
  const surf = onRoad(e.x, e.y, 0) ? 'road' : buildings.some((b) => e.x > b.x && e.x < b.x + b.w && e.y > b.y && e.y < b.y + b.h) ? 'floor' : 'grass';
  let loud = e.sprinting ? 1.4 : e.posture === 'crouch' ? 0.45 : e.posture === 'prone' ? 0.25 : 1;
  if (e.isPlayer) loud *= 0.55;
  const t = actx.currentTime;
  const out = panNode(sp.pan) || AOUT;
  const g = actx.createGain(); g.connect(out);
  const src = actx.createBufferSource(); src.buffer = noiseBuf;
  src.playbackRate.value = rand(0.85, 1.15);
  const f = actx.createBiquadFilter();
  let dur, vol;
  if (surf === 'grass') { f.type = 'bandpass'; f.frequency.value = rand(700, 1300); f.Q.value = 0.7; dur = 0.13; vol = 0.11; }
  else if (surf === 'road') { f.type = 'highpass'; f.frequency.value = rand(1500, 2400); dur = 0.06; vol = 0.09; }
  else { f.type = 'bandpass'; f.frequency.value = rand(350, 520); f.Q.value = 1.6; dur = 0.08; vol = 0.2; }
  src.connect(f); f.connect(g);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol * loud * sp.vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  src.start(t, rand(0, 0.8)); src.stop(t + dur + 0.02);
  // heel thump on hard floors and roads
  if (surf !== 'grass') {
    const o = actx.createOscillator(), og = actx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(surf === 'floor' ? 140 : 110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.06);
    o.connect(og); og.connect(out);
    og.gain.setValueAtTime(0.12 * loud * sp.vol, t); og.gain.exponentialRampToValueAtTime(0.0005, t + 0.07);
    o.start(t); o.stop(t + 0.08);
  }
}
// ---- gun sounds: crack + body + low thump + a short room tail, different for every weapon ----
let REV = null;
function reverbIn() {
  if (REV) return REV;
  const len = (actx.sampleRate * 1.1) | 0, b = actx.createBuffer(2, len, actx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8); }
  REV = actx.createConvolver(); REV.buffer = b;
  const wg = actx.createGain(); wg.gain.value = 0.55; REV.connect(wg); wg.connect(AOUT);
  return REV;
}
// ---- gunshots: each weapon is synthesised once into a stereo sample (near and far versions) ----
// near: hard muzzle blast (saturated), chest-thump boom, action clack, then an outdoor rolling echo with
// slapbacks off hills and buildings. far: the high end is gone, supersonic rifles keep a sharp crack that
// arrives before the dull boom, and the echo dominates.
const GUNS = {
  //       blast decay s, brightness Hz, boom Hz, boom decay, drive, mech clack, tail s, echo amount, supersonic, loud
  p9:  { bd: 0.010, br: 5200, bh: 95,  bdc: 0.060, dr: 2.2, mech: 0.22, tail: 1.0, echo: 0.42, sup: 0,   amp: 0.78 },
  smg: { bd: 0.008, br: 6000, bh: 110, bdc: 0.045, dr: 2.0, mech: 0.28, tail: 0.9, echo: 0.36, sup: 0,   amp: 0.70 },
  sg:  { bd: 0.020, br: 3000, bh: 62,  bdc: 0.140, dr: 3.0, mech: 0.18, tail: 1.8, echo: 0.62, sup: 0,   amp: 1.05 },
  ar5: { bd: 0.011, br: 6800, bh: 82,  bdc: 0.080, dr: 2.8, mech: 0.26, tail: 1.6, echo: 0.55, sup: 1,   amp: 0.92 },
  rk7: { bd: 0.014, br: 4800, bh: 70,  bdc: 0.100, dr: 3.2, mech: 0.24, tail: 1.8, echo: 0.60, sup: 1,   amp: 1.0 },
  dmr: { bd: 0.015, br: 5600, bh: 66,  bdc: 0.120, dr: 3.0, mech: 0.20, tail: 2.1, echo: 0.68, sup: 1,   amp: 1.02 },
  sr:  { bd: 0.022, br: 4600, bh: 52,  bdc: 0.180, dr: 3.6, mech: 0.16, tail: 2.6, echo: 0.80, sup: 1.3, amp: 1.15 },
};
const GUN_BUF = {};
function synthGun(G, far) {
  const sr = actx.sampleRate, len = Math.floor((G.tail + 0.25) * sr);
  const buf = actx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  const dry = new Float32Array(Math.floor(0.35 * sr));
  const op = (fc) => 1 - Math.exp(-2 * Math.PI * fc / sr);
  // dry shot (mono)
  let lp1 = 0, lp2 = 0, ph = 0, hp = 0, hpx = 0;
  const aB = op(far ? 900 : G.br), aB2 = op(far ? 500 : G.br * 0.35);
  const delay = far ? Math.floor(rand(0.05, 0.12) * sr * (G.sup ? 1 : 0)) : 0;   // supersonic crack outruns the boom
  for (let i = 0; i < dry.length; i++) {
    const t = i / sr, tb = (i - delay) / sr;
    let x = 0, y0 = 0;
    if (tb >= 0) {
      const n = Math.random() * 2 - 1;
      const env = tb < 0.0004 ? tb / 0.0004 : Math.exp(-(tb - 0.0004) / G.bd) + 0.22 * Math.exp(-tb / (G.bd * 5));
      lp1 += aB * (n - lp1); lp2 += aB2 * (lp1 - lp2);
      x += (lp1 * 0.75 + lp2 * 0.9) * env * 1.6;
      const f = G.bh * (1 + 1.8 * Math.exp(-tb / 0.008));
      ph += 2 * Math.PI * f / sr;
      const benv = (tb < 0.0015 ? tb / 0.0015 : 1) * Math.exp(-tb / G.bdc);
      y0 += Math.sin(ph) * benv * (far ? 0.75 : 0.42);
      // action: bolt/slide clack ~25-60 ms after the shot (only audible close)
      if (!far && G.mech) {
        const tm = tb - 0.028 - G.bd;
        if (tm > 0 && tm < 0.06) { const e2 = Math.exp(-tm / 0.006); y0 += (Math.sin(tm * 2 * Math.PI * 2900) * 0.6 + Math.sin(tm * 2 * Math.PI * 4700) * 0.4 + n * 0.5) * e2 * G.mech * 0.5; }
      }
    }
    if (far && G.sup) {   // sharp N-wave crack
      const n = Math.random() * 2 - 1; hp = 0.85 * (hp + n - hpx); hpx = n;
      if (t < 0.004) x += hp * (t < 0.0003 ? t / 0.0003 : Math.exp(-(t - 0.0003) / 0.0012)) * 1.4 * G.sup;
    }
    dry[i] = Math.tanh(x * G.dr) / Math.tanh(G.dr) + y0;
  }
  // place dry + echoes; tail noise decorrelated per side
  const echoes = far ? [[0.11, 0.5], [0.24, 0.42], [0.42, 0.33], [0.7, 0.24], [1.05, 0.15]] : [[0.085, 0.32], [0.19, 0.28], [0.36, 0.22], [0.62, 0.16], [0.95, 0.1]];
  for (let c = 0; c < 2; c++) {
    const D = c ? R : L;
    for (let i = 0; i < dry.length; i++) D[i] += dry[i] * (far ? 0.75 : 1);
    for (const [dt0, g0] of echoes) {
      const off = Math.floor((dt0 + rand(-0.02, 0.03)) * sr), g = g0 * G.echo * rand(0.7, 1.15) * (far ? 1.6 : 1.3);
      const ae = op(lerp(1800, 600, dt0));
      let y = 0;
      for (let i = 0; i < dry.length && off + i < len; i++) { y += ae * (dry[i] - y); D[off + i] += y * g; }
    }
    // diffuse roll: lowpassed noise, cutoff sliding down as it dies away
    let y = 0, y2 = 0;
    const amt = G.echo * (far ? 0.8 : 0.5), td = G.tail * 0.36;
    for (let i = Math.floor(0.01 * sr); i < len; i++) {
      const t = i / sr, env = (t < 0.05 ? t / 0.05 : 1) * Math.exp(-t / td);
      const a1 = op(lerp(1400, 250, Math.min(1, t / G.tail)));
      y += a1 * ((Math.random() * 2 - 1) - y); y2 += a1 * (y - y2);
      D[i] += y2 * env * amt * 2.2;
    }
  }
  let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const k = 0.95 / (pk || 1); for (let i = 0; i < len; i++) { L[i] *= k; R[i] *= k; }
  return buf;
}
function gunBuf(wid, far) {
  const k = wid + (far ? '_f' : '_n');
  if (!GUN_BUF[k]) GUN_BUF[k] = [synthGun(GUNS[wid] || GUNS.p9, far), synthGun(GUNS[wid] || GUNS.p9, far)];   // two takes so repeats don't sound identical
  const arr = GUN_BUF[k]; return arr[(Math.random() * arr.length) | 0];
}
// build the samples a few at a time after audio starts, so the first shot doesn't stall the frame
function warmGuns() { const ids = Object.keys(GUNS); let i = 0; const step = () => { if (i >= ids.length * 2) return; gunBuf(ids[i >> 1], i & 1); i++; setTimeout(step, 60); }; setTimeout(step, 400); }
function noiseSrc(t, rate) { const s = actx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rate || 1; s.start(t, rand(0, 0.7)); return s; }
function gunShot(wid, vol, d, pan, own) {
  const G = GUNS[wid] || GUNS.p9, t = actx.currentTime, far = clamp((d - 25) / 220, 0, 1);
  const out = actx.createGain(); out.gain.value = 1;
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lerp(16000, 2500, far); lp.connect(out);
  if (pan && actx.createStereoPanner) { const pn = actx.createStereoPanner(); pn.pan.value = pan; out.connect(pn); pn.connect(AOUT); } else out.connect(AOUT);
  const rate = rand(0.96, 1.04);
  const play = (b, g) => { if (g < 0.01) return; const s = actx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const gg = actx.createGain(); gg.gain.value = g; s.connect(gg); gg.connect(lp); s.start(t); };
  const base = vol * G.amp * (own ? 0.62 : 0.55);
  play(gunBuf(wid, false), base * (1 - far));
  play(gunBuf(wid, true), base * far * 1.15);
}
// small mechanical click: bandpassed noise plus a knock
function click(t, freq, amp, dur, knock) {
  const s = noiseSrc(t, rand(0.9, 1.1)), f = actx.createBiquadFilter(), g = actx.createGain();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2.2; s.connect(f); f.connect(g); g.connect(AOUT);
  g.gain.setValueAtTime(amp, t); g.gain.exponentialRampToValueAtTime(0.001, t + (dur || 0.04)); s.stop(t + (dur || 0.04) + 0.02);
  if (knock) { const o = actx.createOscillator(), og = actx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(knock, t); o.frequency.exponentialRampToValueAtTime(knock * 0.5, t + 0.06);
    o.connect(og); og.connect(AOUT); og.gain.setValueAtTime(amp * 0.9, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.07); o.start(t); o.stop(t + 0.08); }
}
function reloadSound(wid, vol) {
  const t = actx.currentTime, a = 0.32 * vol;
  if (wid === 'sg') { for (let i = 0; i < 4; i++) click(t + 0.25 + i * 0.42, 1500, a * 0.9, 0.05, 220); click(t + 2.1, 900, a, 0.08, 120); return; }
  if (wid === 'p9') { click(t, 1800, a, 0.04, 260); click(t + 0.55, 1300, a * 1.1, 0.05, 200); click(t + 1.1, 2200, a * 0.8, 0.03, 0); return; }
  if (wid === 'sr' || wid === 'dmr') { click(t, 1700, a, 0.05, 240); click(t + 0.7, 1200, a * 1.1, 0.06, 180); click(t + 1.5, 1000, a, 0.07, 150); click(t + 1.75, 1800, a * 0.9, 0.04, 0); return; }
  click(t, 1700, a, 0.045, 240); click(t + 0.75, 1200, a * 1.1, 0.06, 190); click(t + 1.4, 1900, a, 0.04, 0);
}
function sfx(type, x, y, wid, quiet) {
  if (!actx || muted || !player) return;
  if (sndBudget > 25) return;
  sndBudget++;
  const listener = player.alive ? player : (spectate && spectate.alive ? spectate : player);
  let vol = 1, dist = 0;
  if (x !== undefined) {
    const d = Math.hypot(x - listener.x, y - listener.y); dist = d;
    vol = clamp(1 - d / (wid === 'sr' || type === 'boom' ? 450 : 260), 0, 1);
    vol = Math.pow(vol, 1.6);
    if (quiet) vol = d > 60 ? 0 : vol * 0.35;   // silencer
    if (vol < 0.02) return;
  }
  const t = actx.currentTime;
  if (type === 'shot') {
    let pan = 0;
    if (x !== undefined && dist > 2) { const a = Math.atan2(y - camera.position.z, x - camera.position.x); pan = clamp(Math.sin(a - listener.angle), -1, 1) * 0.8; }
    gunShot(wid, vol, dist, pan, dist < 2); return;
  }
  if (type === 'reload') { reloadSound(wid, vol); return; }
  if (type === 'hit') {
    // body hit: dull tick; headshot: tick plus a short bright ding
    click(t, wid === 'head' ? 2800 : 1900, 0.34 * vol, 0.03, wid === 'head' ? 0 : 520);
    const o = actx.createOscillator(), og = actx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(wid === 'head' ? 1500 : 640, t); o.frequency.exponentialRampToValueAtTime(wid === 'head' ? 1150 : 330, t + 0.14);
    o.connect(og); og.connect(AOUT); og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime((wid === 'head' ? 0.2 : 0.12) * vol, t + 0.004); og.gain.exponentialRampToValueAtTime(0.001, t + (wid === 'head' ? 0.22 : 0.09));
    o.start(t); o.stop(t + 0.25);
    return;
  }
  if (type === 'hurt') {
    const s = noiseSrc(t, 0.8), f = actx.createBiquadFilter(), g = actx.createGain();
    f.type = 'lowpass'; f.frequency.value = 520; s.connect(f); f.connect(g); g.connect(AOUT); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); s.stop(t + 0.18);
    const o = actx.createOscillator(), og = actx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.14);
    o.connect(og); og.connect(AOUT); og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.16); o.start(t); o.stop(t + 0.18);
    return;
  }
  if (type === 'horn') {   // two-tone car horn
    for (const f of [392, 494]) { const o = actx.createOscillator(), og = actx.createGain(), lp = actx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 1500; o.connect(lp); lp.connect(og); og.connect(AOUT); og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.07 * vol, t + 0.02); og.gain.setValueAtTime(0.07 * vol, t + 0.3); og.gain.exponentialRampToValueAtTime(0.001, t + 0.4); o.start(t); o.stop(t + 0.42); }
    return;
  }
  if (type === 'cash' || type === 'radio' || type === 'msg') {
    const N = type === 'cash' ? [[1320, 0], [1760, 0.07], [2217, 0.14]] : type === 'msg' ? [[880, 0], [1175, 0.1]] : [[520, 0], [520, 0.12], [390, 0.24]];
    for (const [f, d] of N) { const o = actx.createOscillator(), og = actx.createGain(); o.type = type === 'radio' ? 'square' : 'sine'; o.frequency.value = f; o.connect(og); og.connect(AOUT); og.gain.setValueAtTime(0.0001, t + d); og.gain.linearRampToValueAtTime((type === 'radio' ? 0.03 : 0.09) * vol, t + d + 0.008); og.gain.exponentialRampToValueAtTime(0.0008, t + d + (type === 'cash' ? 0.25 : 0.1)); o.start(t + d); o.stop(t + d + 0.3); }
    return;
  }
  const g = actx.createGain();
  g.connect(AOUT);
  if (type === 'death' || type === 'boom' || type === 'crash') {
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const f = actx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.value = type === 'boom' ? 300 : type === 'crash' ? 900 : 500;
    src.connect(f); f.connect(g);
    const dur = type === 'boom' ? 1.2 : type === 'crash' ? 0.35 : 0.3;
    g.gain.setValueAtTime((type === 'boom' ? 0.8 : 0.32) * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.start(t); src.stop(t + dur);
  } else if (type === 'door') {
    // latch click + low thud
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 3;
    src.connect(f); f.connect(g);
    g.gain.setValueAtTime(0.18 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.start(t); src.stop(t + 0.06);
    const o = actx.createOscillator(), og = actx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(120, t + 0.02); o.frequency.exponentialRampToValueAtTime(50, t + 0.18);
    o.connect(og); og.connect(AOUT);
    og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.3 * vol, t + 0.03); og.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.start(t); o.stop(t + 0.22);
  } else {
    const o = actx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(type === 'pick' ? 660 : 300, t);
    if (type === 'pick') o.frequency.linearRampToValueAtTime(990, t + 0.08);
    o.connect(g);
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.start(t); o.stop(t + 0.1);
  }
}
