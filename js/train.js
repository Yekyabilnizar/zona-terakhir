'use strict';
// Kereta layang yang berkeliling pulau dan berhenti di setiap stasiun.
const TRAIN_CARS = 4, CAR_LEN = 14, CAR_GAP = 1.2, TRAIN_MAX = 22, TRAIN_ACC = 2.4, STOP_T = 9;
let train = null;
function buildTrainCar(head, tail) {
  const g = new T.Group();
  const body = std({ color: 0xeef1f2, roughness: 0.35, metalness: 0.35 });
  const glass = new T.MeshStandardMaterial({ color: 0x223240, roughness: 0.08, metalness: 0.7, envMap: ENV });
  const m = (geo, mat, x, y, z, sx, sy, sz) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o); return o; };
  m(GEO.box, body, 0, 1.75, 0, CAR_LEN - (head || tail ? 3 : 0), 2.9, 3.0);
  m(GEO.box, glass, 0, 2.15, 0, CAR_LEN - (head || tail ? 3.4 : 0.6), 0.95, 3.04);
  m(GEO.box, MAT.neonCyan, 0, 1.12, 0, CAR_LEN - (head || tail ? 3 : 0.2), 0.09, 3.04);
  m(GEO.box, MAT.metal, 0, 0.35, 0, CAR_LEN - 1, 0.5, 2.2);
  for (const end of [head ? 1 : 0, tail ? -1 : 0]) {
    if (!end) continue;
    // sloped aerodynamic nose
    const sq = new T.Mesh(new T.SphereGeometry(1.5, 20, 12, 0, Math.PI), body);
    sq.scale.set(1, 0.97, 1.6); sq.rotation.y = end > 0 ? Math.PI / 2 : -Math.PI / 2; sq.position.set(end * (CAR_LEN / 2 - 1.5), 1.75, 0);
    sq.castShadow = true; g.add(sq);
    const ws = new T.Mesh(new T.SphereGeometry(1.52, 20, 12, 0, Math.PI, 0, Math.PI * 0.45), glass);
    ws.scale.set(1.01, 0.97, 1.61); ws.rotation.y = end > 0 ? Math.PI / 2 : -Math.PI / 2; ws.position.set(end * (CAR_LEN / 2 - 1.5), 1.78, 0);
    g.add(ws);
    m(GEO.box, MAT.lampHead, end * (CAR_LEN / 2 + 0.4), 1.2, 0, 0.1, 0.12, 1.4);
  }
  return g;
}
function initTrain() {
  if (!rail) return;
  if (!train) {
    train = { cars: [], s: 0, v: 0, stopT: 0, next: 0, snd: null };
    for (let i = 0; i < TRAIN_CARS; i++) { const c = buildTrainCar(i === 0, i === TRAIN_CARS - 1); scene.add(c); train.cars.push(c); }
  }
  const st = rail.stations[0];
  train.s = st ? st.s : 0; train.v = 0; train.stopT = 4; train.next = st ? 1 % rail.stations.length : 0;
  syncTrain();
}
function updateTrain(dt) {
  if (!train || !rail) return;
  if (train.stopT > 0) { train.stopT -= dt; train.v = 0; syncTrain(); return; }
  const st = rail.stations[train.next];
  let dist = st ? ((st.s - train.s) % rail.len + rail.len) % rail.len : 1e9;
  const brake = (train.v * train.v) / (2 * TRAIN_ACC) + 2;
  if (dist < brake) train.v = Math.max(1.2, train.v - TRAIN_ACC * dt);
  else train.v = Math.min(TRAIN_MAX, train.v + TRAIN_ACC * dt);
  train.s = (train.s + train.v * dt) % rail.len;
  dist = st ? ((st.s - train.s) % rail.len + rail.len) % rail.len : 1e9;
  if (st && (dist < 0.6 || dist > rail.len - 3)) { train.s = st.s; train.stopT = STOP_T; train.next = (train.next + 1) % rail.stations.length; }
  syncTrain();
  updateTrainSound();
}
function syncTrain() {
  for (let i = 0; i < train.cars.length; i++) {
    const car0 = train.cars[i], ox = car0.position.x, oz = car0.position.z, oyaw = car0.rotation.y, had = car0.userData.placed;
    const s = train.s - i * (CAR_LEN + CAR_GAP);
    const a = railAt(s - CAR_LEN * 0.4), b = railAt(s + CAR_LEN * 0.4), c = railAt(s);
    const car = train.cars[i];
    car.position.set(c.x, c.h + 0.15, c.y);
    car.rotation.order = 'YZX';
    car.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
    car.rotation.z = Math.atan2(b.h - a.h, Math.hypot(b.x - a.x, b.y - a.y));
    if (had && train.v > 0) carryOnTrain(car, car.position.x - ox, car.position.z - oz, -(car.rotation.y - oyaw));
    car.userData.placed = true;
  }
}
// trains are elevated: they only block bullets
function bulletHitsTrain(x, y, h) {
  if (!train) return false;
  for (const car of train.cars) {
    if (Math.abs(h - car.position.y - 1.6) > 1.7) continue;
    const dx = x - car.position.x, dy = y - car.position.z, a = -car.rotation.y;
    const lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(lx) < CAR_LEN / 2 + 1 && Math.abs(ly) < 1.6) return true;
  }
  return false;
}
function updateTrainSound() {
  if (!actx || muted || state !== 'play') { if (train.snd) train.snd.g.gain.value = 0; return; }
  if (!train.snd) {
    const g = actx.createGain(); g.gain.value = 0; g.connect(AOUT || actx.destination);
    const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.connect(g);
    const n = actx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.connect(f); n.start();
    const o = actx.createOscillator(); o.type = 'sine'; o.frequency.value = 180; const og = actx.createGain(); og.gain.value = 0.25; o.connect(og); og.connect(f); o.start();
    train.snd = { g, f, o };
  }
  const c = train.cars[1].position;
  const d = Math.hypot(c.x - camera.position.x, c.y - camera.position.y, c.z - camera.position.z);
  const v = clamp(1 - d / 160, 0, 1) * (0.05 + train.v / TRAIN_MAX * 0.3);
  train.snd.g.gain.setTargetAtTime(v, actx.currentTime, 0.2);
  train.snd.f.frequency.setTargetAtTime(300 + train.v * 30, actx.currentTime, 0.3);
  train.snd.o.frequency.setTargetAtTime(120 + train.v * 9, actx.currentTime, 0.3);
}
