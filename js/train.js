'use strict';
// Kereta layang yang berkeliling pulau dan berhenti di setiap stasiun.
const TRAIN_CARS = 4, CAR_LEN = 14, CAR_GAP = 1.2, TRAIN_MAX = 22, TRAIN_ACC = 2.4, STOP_T = 9;
let train = null;
// car layout (local frame: x along the track, z = across, y up; origin on the deck centreline)
const TR = { FLOOR: 0.28, ROOF: 3.2, CEIL: 3.0, IN_W: 1.36, OUT_W: 1.5, BENCH_W: 0.92, DOORS: [-3.5, 3.5], DOOR_HW: 0.78, GANG_HW: 0.6, WIN0: 1.25, WIN1: 2.45, DOOR_H: 2.35 };
const TRAIN_STOP_OFF = 1.5 * (CAR_LEN + CAR_GAP);   // stop with the middle of the train at the platform
// panorama seats right behind the glass nose of the first car (facing forward) and the last car (facing back)
function trainSeats() {
  const out = [], hs = carSpan(0), ts = carSpan(TRAIN_CARS - 1);
  for (const ly of [-0.55, 0.55]) { out.push({ car: 0, lx: hs.x1 - 0.75, ly, yaw: 0 }); out.push({ car: TRAIN_CARS - 1, lx: ts.x0 + 0.75, ly, yaw: Math.PI }); }
  return out;
}
function seatWorld(st) {
  const car = train.cars[st.car], a = -car.rotation.y;
  return { x: car.position.x + st.lx * Math.cos(a) - st.ly * Math.sin(a), y: car.position.z + st.lx * Math.sin(a) + st.ly * Math.cos(a), h: carBase(car, st.lx) + TR.FLOOR, yaw: a + st.yaw };
}
function trainSeatNear(e) {
  if (!train || !train.seats || e.vehicle || e.seat) return null;
  let best = null, bd = 1.5;
  for (const st of train.seats) {
    if (st.by && st.by.alive && st.by.seat === st) continue;
    const w = seatWorld(st), d = Math.hypot(w.x - e.x, w.y - e.y);
    if (d < bd && Math.abs(gH(e) - w.h) < 0.9) { bd = d; best = st; }
  }
  return best;
}
function sitOnSeat(e, st) {
  e.seatYaw = undefined; e.seat = st; st.by = e; e.posture = 'sit'; e.ads = false; e.sprinting = false; e.jv = 0;
  const w = seatWorld(st); e.angle = w.yaw;
  if (e.isPlayer) { pitch = -0.05; announce(isTouch ? 'Duduk. Tekan tombol aksi untuk berdiri' : 'Duduk menikmati pemandangan · F / Spasi berdiri'); }
}
function standFromSeat(e) {
  const st = e.seat; if (!st) return;
  e.seat = null; st.by = null; e.posture = 'stand';
  // step back into the aisle behind the seat
  const car = train.cars[st.car], a = -car.rotation.y, lx = st.lx + (st.yaw ? 0.9 : -0.9), ly = 0;
  e.x = car.position.x + lx * Math.cos(a) - ly * Math.sin(a); e.y = car.position.z + lx * Math.sin(a) + ly * Math.cos(a);
  e.jy = carBase(car, lx) + TR.FLOOR - hAt(e.x, e.y); e.jv = 0; e.zAbs = undefined;
}
function carSpan(i) {
  const hl = CAR_LEN / 2, head = i === 0, tail = i === TRAIN_CARS - 1;
  return { hl, head, tail, x0: tail ? -(hl - 1.5) : -hl, x1: head ? hl - 1.5 : hl };
}
function benchSegs(sp) {
  const a = sp.x0 + 0.3, b = sp.x1 - 0.3, out = [];
  for (const [p, q] of [[a, TR.DOORS[0] - TR.DOOR_HW - 0.1], [TR.DOORS[0] + TR.DOOR_HW + 0.1, TR.DOORS[1] - TR.DOOR_HW - 0.1], [TR.DOORS[1] + TR.DOOR_HW + 0.1, b]]) if (q - p > 0.6) out.push([p, q]);
  return out;
}
function buildTrainCar(i) {
  const sp = carSpan(i), { head, tail, x0, x1, hl } = sp;
  const g = new T.Group();
  const body = std({ color: 0xeef1f2, roughness: 0.35, metalness: 0.35 });
  const glassDark = new T.MeshStandardMaterial({ color: 0x223240, roughness: 0.08, metalness: 0.7, envMap: ENV });
  const glass = new T.MeshStandardMaterial({ color: 0x8fb4c8, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.28, depthWrite: false, side: T.DoubleSide, envMap: ENV });
  const inner = std({ color: 0xdfe3e6, roughness: 0.6 });
  const floorM = std({ color: 0x3a3f45, roughness: 0.9 });
  const seatM = std({ color: 0x2f6f8f, roughness: 0.7 });
  const chrome = std({ color: 0xd8dde2, metalness: 1, roughness: 0.2, envMap: ENV });
  const lightM = new T.MeshBasicMaterial({ color: 0xf4fbff });
  const yellow = std({ color: 0xe8c23a, roughness: 0.7 });
  const m = (mat, x, y, z, sx, sy, sz, geo) => { const o = new T.Mesh(geo || GEO.box, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o); return o; };
  const len = x1 - x0, cx = (x0 + x1) / 2;
  // floor, roof, undercarriage, skirt with neon strip
  m(MAT.metal, cx, 0.02, 0, len - 0.6, 0.26, 2.3);
  m(floorM, cx, (TR.FLOOR + 0.12) / 2, 0, len, TR.FLOOR - 0.12, 2.96);
  m(body, cx, (TR.CEIL + TR.ROOF) / 2, 0, len, TR.ROOF - TR.CEIL, 3.0);
  m(inner, cx, TR.CEIL - 0.02, 0, len - 0.1, 0.03, 2.7);
  for (const z of [-0.55, 0.55]) m(lightM, cx, TR.CEIL - 0.04, z, len - 0.8, 0.02, 0.14);
  // side walls with a window band and door openings
  const gaps = TR.DOORS.map((d) => [d - TR.DOOR_HW - 0.02, d + TR.DOOR_HW + 0.02]);
  const segs = []; let p = x0;
  for (const [a, b] of gaps) { segs.push([p, a]); p = b; } segs.push([p, x1]);
  for (const s of [-1, 1]) {
    const z = s * (TR.OUT_W - 0.07);
    for (const [a, b] of segs) {
      const w = b - a, c = (a + b) / 2;
      m(body, c, (TR.FLOOR + TR.WIN0) / 2, z, w, TR.WIN0 - TR.FLOOR, 0.14);
      m(body, c, (TR.WIN1 + TR.CEIL) / 2, z, w, TR.CEIL - TR.WIN1, 0.14);
      m(glass, c, (TR.WIN0 + TR.WIN1) / 2, z, w, TR.WIN1 - TR.WIN0, 0.04);
      for (let x = a + 1.6; x < b - 0.4; x += 1.6) m(body, x, (TR.WIN0 + TR.WIN1) / 2, z, 0.12, TR.WIN1 - TR.WIN0, 0.14);   // window mullions
      m(MAT.neonCyan, c, 1.12, s * TR.OUT_W, w, 0.08, 0.02);
    }
    for (const [a, b] of gaps) {
      m(body, (a + b) / 2, (TR.DOOR_H + TR.CEIL) / 2, z, b - a, TR.CEIL - TR.DOOR_H, 0.14);   // door header
      m(MAT.neonCyan, (a + b) / 2, TR.DOOR_H + 0.18, s * (TR.IN_W - 0.02), 0.5, 0.12, 0.02);   // info screen above the door
      m(yellow, (a + b) / 2, TR.FLOOR + 0.005, s * (TR.IN_W - 0.15), b - a, 0.01, 0.2);        // door-zone floor marking
    }
  }
  // end walls: gangway openings between cars, cab partitions at the nose ends
  for (const [x, end] of [[x1, 1], [x0, -1]]) {
    const nose = end > 0 ? head : tail;
    if (nose) {
      // the cab wall is a glass screen with a slim frame, so the panorama seats look straight out of the nose
      m(glass, x - end * 0.05, (TR.FLOOR + TR.CEIL) / 2, 0, 0.04, TR.CEIL - TR.FLOOR, 2.9);
      m(inner, x - end * 0.05, TR.FLOOR + 0.35, 0, 0.1, 0.7, 2.9);
      for (const z of [-1.4, 1.4]) m(inner, x - end * 0.05, (TR.FLOOR + TR.CEIL) / 2, z, 0.1, TR.CEIL - TR.FLOOR, 0.12);
      // two panorama seats facing out of the nose, with a neon strip on the floor in front
      for (const z of [-0.55, 0.55]) {
        const sx = x - end * 0.75;
        m(seatM, sx, TR.FLOOR + 0.45, z, 0.55, 0.1, 0.55);
        m(inner, sx, TR.FLOOR + 0.22, z, 0.45, 0.4, 0.45);
        m(seatM, sx - end * 0.3, TR.FLOOR + 0.85, z, 0.08, 0.75, 0.55);
      }
      m(MAT.neonCyan, x - end * 0.22, TR.FLOOR + 0.01, 0, 0.06, 0.02, 2.0);
    } else {
      for (const s of [-1, 1]) m(inner, x - end * 0.06, (TR.FLOOR + TR.CEIL) / 2, s * (TR.GANG_HW + TR.OUT_W) / 2, 0.12, TR.CEIL - TR.FLOOR, TR.OUT_W - TR.GANG_HW);
      m(inner, x - end * 0.06, (2.3 + TR.CEIL) / 2, 0, 0.12, TR.CEIL - 2.3, TR.GANG_HW * 2);
      if (end > 0) {   // flexible gangway to the car in front
        m(floorM, x + CAR_GAP / 2, TR.FLOOR - 0.04, 0, CAR_GAP + 0.2, 0.08, TR.GANG_HW * 2 + 0.1);
        for (const s of [-1, 1]) m(MAT.metal, x + CAR_GAP / 2, 1.3, s * (TR.GANG_HW + 0.05), CAR_GAP + 0.2, 2.1, 0.06);
        m(MAT.metal, x + CAR_GAP / 2, 2.35, 0, CAR_GAP + 0.2, 0.06, TR.GANG_HW * 2 + 0.1);
      }
    }
  }
  // interior: longitudinal benches, grab poles, overhead rails
  for (const [a, b] of benchSegs(sp)) for (const s of [-1, 1]) {
    const w = b - a, c = (a + b) / 2;
    m(seatM, c, TR.FLOOR + 0.42, s * (TR.BENCH_W + TR.IN_W) / 2, w, 0.1, TR.IN_W - TR.BENCH_W);
    m(inner, c, TR.FLOOR + 0.2, s * (TR.BENCH_W + TR.IN_W) / 2 + s * 0.05, w, 0.36, TR.IN_W - TR.BENCH_W - 0.1);
    m(seatM, c, TR.FLOOR + 0.8, s * (TR.IN_W - 0.06), w, 0.62, 0.08);
  }
  const poleGeo = new T.CylinderGeometry(0.025, 0.025, 1, 8);
  for (const d of TR.DOORS) for (const dx of [-TR.DOOR_HW - 0.15, TR.DOOR_HW + 0.15]) for (const s of [-1, 1]) m(chrome, d + dx, (TR.FLOOR + TR.CEIL) / 2, s * 0.85, 1, TR.CEIL - TR.FLOOR, 1, poleGeo);
  const railGeo = new T.CylinderGeometry(0.02, 0.02, 1, 6);
  for (const s of [-1, 1]) { const r = m(chrome, cx, 2.3, s * 0.85, 1, len - 0.6, 1, railGeo); r.rotation.z = Math.PI / 2; }
  // sliding doors (plug doors slide along the outside of the wall)
  const doors = [];
  for (const s of [-1, 1]) for (const d of TR.DOORS) {
    const leaves = [];
    for (const k of [-1, 1]) {
      const leaf = new T.Group(); leaf.position.set(d + k * TR.DOOR_HW / 2, 0, s * (TR.OUT_W - 0.03)); g.add(leaf);
      const pm = new T.Mesh(GEO.box, body); pm.scale.set(TR.DOOR_HW, TR.DOOR_H - TR.FLOOR, 0.06); pm.position.y = (TR.FLOOR + TR.DOOR_H) / 2; pm.castShadow = true; leaf.add(pm);
      const gm = new T.Mesh(GEO.box, glassDark); gm.scale.set(TR.DOOR_HW - 0.2, 0.9, 0.07); gm.position.y = 1.75; leaf.add(gm);
      leaves.push({ leaf, k, pane: gm });
    }
    doors.push({ s, d, leaves });
  }
  // aerodynamic nose
  for (const end of [head ? 1 : 0, tail ? -1 : 0]) {
    if (!end) continue;
    const ny = (TR.FLOOR + TR.ROOF) / 2 + 0.02;
    const sq = new T.Mesh(new T.SphereGeometry(1.5, 20, 12, 0, Math.PI, Math.PI * 0.45, Math.PI * 0.55), body);   // lower nose; the top is the clear windscreen
    sq.scale.set(1, (TR.ROOF - TR.FLOOR + 0.3) / 3, 1.6); sq.rotation.y = end > 0 ? Math.PI / 2 : -Math.PI / 2; sq.position.set(end * (hl - 1.5), ny, 0);
    sq.castShadow = true; g.add(sq);
    const ws = new T.Mesh(new T.SphereGeometry(1.52, 20, 12, 0, Math.PI, 0, Math.PI * 0.45), glass);   // clear windscreen: the view from the panorama seats
    ws.scale.set(1.01, (TR.ROOF - TR.FLOOR + 0.3) / 3, 1.61); ws.rotation.y = end > 0 ? Math.PI / 2 : -Math.PI / 2; ws.position.set(end * (hl - 1.5), ny + 0.03, 0);
    g.add(ws);
    m(MAT.lampHead, end * (CAR_LEN / 2 + 0.4), 1.0, 0, 0.1, 0.12, 1.4);
    m(MAT.neonCyan, end * (hl - 1.5), 1.12, 0, 0.02, 0.08, 3.02).visible = false;
  }
  g.userData.doors = doors;
  const leafSet = new Set(); for (const d of doors) for (const q of d.leaves) leafSet.add(q.leaf);
  bakeStatic(g, (o) => leafSet.has(o));
  return g;
}
function initTrain() {
  if (!rail) return;
  if (!train) {
    train = { cars: [], s: 0, v: 0, stopT: 0, next: 0, snd: null };
    for (let i = 0; i < TRAIN_CARS; i++) { const c = buildTrainCar(i); scene.add(c); train.cars.push(c); }
    train.seats = trainSeats();
  }
  const st = rail.stations[0];
  for (const q of train.seats) q.by = null;
  train.s = st ? (st.s + TRAIN_STOP_OFF) % rail.len : 0; train.v = 0; train.stopT = 4; train.door = 0; train.doorSide = st ? st.side : 1; train.next = st ? 1 % rail.stations.length : 0;
  syncTrain();
}
function updateTrain(dt) {
  if (!train || !rail) return;
  if (train.stopT > 0) {
    train.stopT -= dt; train.v = 0;
    train.door = train.stopT > 1.3 ? Math.min(1, train.door + dt * 1.4) : Math.max(0, train.door - dt * 1.4);
    syncTrain(); return;
  }
  train.door = 0;
  const st = rail.stations[train.next];
  const stopS = (s) => (s.s + TRAIN_STOP_OFF) % rail.len;
  let dist = st ? ((stopS(st) - train.s) % rail.len + rail.len) % rail.len : 1e9;
  const brake = (train.v * train.v) / (2 * TRAIN_ACC) + 2;
  if (dist < brake) train.v = Math.max(1.2, train.v - TRAIN_ACC * dt);
  else train.v = Math.min(TRAIN_MAX, train.v + TRAIN_ACC * dt);
  train.s = (train.s + train.v * dt) % rail.len;
  dist = st ? ((stopS(st) - train.s) % rail.len + rail.len) % rail.len : 1e9;
  if (st && (dist < 0.6 || dist > rail.len - 3)) { train.s = stopS(st); train.stopT = STOP_T; train.doorSide = st.side; train.next = (train.next + 1) % rail.stations.length; }
  syncTrain();
  updateTrainSound();
}
function syncTrain() {
  // people standing on a floor or roof keep their place in the car while it moves
  const riders = [];
  if (entities && train.cars[0].userData.placed) for (const e of entities) {
    if (e.vehicle || e.drop || e.zip || e.seat) continue;
    const feet = gH(e);
    for (let i = 0; i < train.cars.length; i++) {
      const car = train.cars[i], l = trainCarLocal(car, e.x, e.y);
      if (Math.abs(l.lx) > CAR_LEN / 2 + CAR_GAP / 2 || Math.abs(l.ly) > TR.OUT_W + 0.2) continue;
      const base = carBase(car, l.lx), dh = feet - base;
      if (Math.abs(dh - TR.FLOOR) < 0.4 || Math.abs(dh - TR.ROOF) < 0.4) { riders.push({ e, car, lx: l.lx, ly: l.ly, dh, yaw: car.rotation.y }); break; }
    }
  }
  for (let i = 0; i < train.cars.length; i++) {
    const s = train.s - i * (CAR_LEN + CAR_GAP);
    const a = railAt(s - CAR_LEN * 0.4), b = railAt(s + CAR_LEN * 0.4), c = railAt(s);
    const car = train.cars[i];
    car.position.set(c.x, c.h + 0.15, c.y); car.visible = d2(c.x, c.y, camera.position.x, camera.position.z) < (MOBILE ? 420 * 420 : 900 * 900);
    car.rotation.order = 'YZX';
    car.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
    car.rotation.z = Math.atan2(b.h - a.h, Math.hypot(b.x - a.x, b.y - a.y));
    car.userData.placed = true;
    // doors on the platform side slide open while stopped
    const sideL = train.doorSide, close = d2(c.x, c.y, camera.position.x, camera.position.z) < 110 * 110;   // the little door windows only show up close
    for (const d of car.userData.doors) {
      const o = d.s === sideL ? train.door : 0;
      for (const { leaf, k, pane } of d.leaves) { pane.visible = close; leaf.position.x = d.d + k * (TR.DOOR_HW / 2 + o * (TR.DOOR_HW - 0.02)); }
    }
  }
  for (const r of riders) {
    const car = r.car, a = -car.rotation.y;
    r.e.x = car.position.x + r.lx * Math.cos(a) - r.ly * Math.sin(a);
    r.e.y = car.position.z + r.lx * Math.sin(a) + r.ly * Math.cos(a);
    r.e.angle -= car.rotation.y - r.yaw;
    r.e.jy = carBase(car, r.lx) + r.dh - hAt(r.e.x, r.e.y);
    r.e.zAbs = carBase(car, r.lx) + r.dh; r.e.zx = r.e.x; r.e.zy = r.e.y;
  }
  // seated passengers ride in their seat; the view turns with the train
  if (entities) for (const e of entities) {
    if (!e.seat) continue;
    if (!e.alive) { e.seat.by = null; e.seat = null; continue; }
    const w = seatWorld(e.seat), yaw0 = e.seatYaw === undefined ? w.yaw : e.seatYaw;
    e.x = w.x; e.y = w.y; e.jy = w.h - 0.05 - hAt(e.x, e.y); e.jv = 0; e.posture = 'sit';
    e.angle += w.yaw - yaw0; e.seatYaw = w.yaw; e.vx = e.vy = 0; e.moving = false;
  }
}
// bullets: the car shell is solid, windows and open doors let shots through
function bulletHitsTrain(x, y, h) { return trainShell(x, y, h, false); }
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
