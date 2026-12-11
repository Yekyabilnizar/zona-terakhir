'use strict';
// ---------- model buatan kode: manusia bersendi, senjata, mobil, item ----------

const GM = {
  metal: std({ color: 0x2a2c30, metalness: 0.6, roughness: 0.45 }),
  polymer: std({ color: 0x1d1f22, roughness: 0.7 }),
  tan: std({ color: 0x9c8a66, roughness: 0.8 }),
  wood: std({ color: 0x7a4a26, roughness: 0.6 }),
  olive: std({ color: 0x4d5a36, roughness: 0.8 }),
  lens: std({ color: 0x223a55, metalness: 0.8, roughness: 0.15 }),
  red: new T.MeshBasicMaterial({ color: 0xff3030 }),
  brass: std({ color: 0xb8913a, metalness: 0.7, roughness: 0.35 }),
};
function part(geo, mat, sx, sy, sz, x, y, z, rx, ry, rz) {
  const m = new T.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x || 0, y || 0, z || 0);
  if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
  m.castShadow = true;
  return m;
}
// cylinder along Z
function tube(mat, r, len, x, y, z) { return part(GEO.cyl, mat, r, len, r, x, y, z, Math.PI / 2, 0, 0); }

// gun model: muzzle points to +Z, origin at the grip
function buildGun(id, scope) {
  const g = new T.Group();
  const D = WEAPONS[id];
  const M = GM.metal, P = GM.polymer;
  const stockMat = D.wood ? GM.wood : P;
  let muzzleZ = 0.5, topY = 0.06;
  if (id === 'p9') {
    g.add(part(GEO.box, M, 0.032, 0.035, 0.19, 0, 0.055, 0.06));
    g.add(part(GEO.box, P, 0.03, 0.1, 0.045, 0, -0.005, -0.01, 0.25, 0, 0));
    g.add(part(GEO.box, P, 0.012, 0.03, 0.05, 0, 0.015, 0.04));
    muzzleZ = 0.16; topY = 0.075;
  } else if (id === 'smg') {
    g.add(part(GEO.box, P, 0.05, 0.08, 0.32, 0, 0.04, 0.08));
    g.add(tube(M, 0.014, 0.12, 0, 0.055, 0.29));
    g.add(part(GEO.box, P, 0.035, 0.16, 0.04, 0, -0.07, 0.12, 0.1, 0, 0));
    g.add(part(GEO.box, P, 0.035, 0.09, 0.04, 0, -0.03, -0.02, 0.3, 0, 0));
    g.add(part(GEO.box, M, 0.012, 0.012, 0.2, 0, 0.05, -0.15));
    g.add(part(GEO.box, P, 0.03, 0.07, 0.03, 0, 0.03, -0.25));
    muzzleZ = 0.36; topY = 0.085;
  } else if (id === 'sg') {
    g.add(part(GEO.box, M, 0.05, 0.075, 0.24, 0, 0.04, 0.04));
    g.add(tube(M, 0.016, 0.62, 0, 0.07, 0.45));
    g.add(tube(M, 0.014, 0.5, 0, 0.035, 0.4));
    g.add(part(GEO.box, GM.wood, 0.05, 0.05, 0.16, 0, 0.035, 0.34));
    g.add(part(GEO.box, GM.wood, 0.045, 0.1, 0.32, 0, 0.0, -0.22, -0.12, 0, 0));
    g.add(part(GEO.box, GM.wood, 0.035, 0.08, 0.04, 0, -0.03, -0.04, 0.3, 0, 0));
    muzzleZ = 0.77; topY = 0.085;
  } else if (id === 'ar5' || id === 'rk7') {
    const ak = id === 'rk7';
    g.add(part(GEO.box, ak ? M : GM.tan, 0.055, 0.075, 0.34, 0, 0.045, 0.06));
    g.add(part(GEO.box, ak ? GM.wood : P, 0.06, 0.065, 0.24, 0, 0.045, 0.34));
    g.add(tube(M, 0.012, 0.22, 0, 0.055, 0.56));
    g.add(part(GEO.box, M, 0.024, 0.03, 0.05, 0, 0.055, 0.68));
    // curved magazine (two angled pieces)
    g.add(part(GEO.box, ak ? GM.brass : P, 0.03, 0.12, 0.06, 0, -0.04, 0.13, 0.2, 0, 0));
    g.add(part(GEO.box, ak ? GM.brass : P, 0.03, 0.08, 0.06, 0, -0.13, 0.16, 0.45, 0, 0));
    g.add(part(GEO.box, P, 0.035, 0.09, 0.04, 0, -0.035, -0.04, 0.35, 0, 0));
    g.add(part(GEO.box, stockMat, 0.045, 0.085, 0.26, 0, 0.02, -0.24, -0.08, 0, 0));
    if (!ak) g.add(part(GEO.box, M, 0.02, 0.012, 0.3, 0, 0.088, 0.1));
    muzzleZ = 0.7; topY = 0.09;
  } else if (id === 'dmr') {
    g.add(part(GEO.box, GM.olive, 0.055, 0.075, 0.42, 0, 0.045, 0.1));
    g.add(part(GEO.box, GM.olive, 0.055, 0.06, 0.3, 0, 0.045, 0.45));
    g.add(tube(M, 0.012, 0.36, 0, 0.055, 0.75));
    g.add(part(GEO.box, P, 0.03, 0.09, 0.06, 0, -0.03, 0.12, 0.12, 0, 0));
    g.add(part(GEO.box, P, 0.035, 0.09, 0.04, 0, -0.035, -0.04, 0.35, 0, 0));
    g.add(part(GEO.box, GM.olive, 0.05, 0.1, 0.3, 0, 0.02, -0.26, -0.06, 0, 0));
    muzzleZ = 0.93; topY = 0.09;
  } else if (id === 'sr') {
    g.add(part(GEO.box, GM.wood, 0.06, 0.07, 0.75, 0, 0.03, 0.12));
    g.add(part(GEO.box, GM.wood, 0.05, 0.12, 0.3, 0, -0.005, -0.32, -0.1, 0, 0));
    g.add(part(GEO.box, M, 0.045, 0.05, 0.25, 0, 0.075, 0.05));
    g.add(tube(M, 0.014, 0.55, 0, 0.075, 0.68));
    g.add(part(GEO.box, M, 0.015, 0.015, 0.06, 0.04, 0.08, -0.03, 0, 0.6, 0));
    g.add(part(GEO.sphere, M, 0.016, 0.016, 0.016, 0.07, 0.08, -0.05));
    muzzleZ = 0.95; topY = 0.1;
  }
  if (scope && id !== 'p9') {
    if (scope === 1) {
      g.add(part(GEO.box, M, 0.04, 0.035, 0.06, 0, topY + 0.02, 0.06));
      g.add(part(GEO.box, GM.lens, 0.032, 0.028, 0.005, 0, topY + 0.045, 0.06));
    } else {
      const len = 0.16 + scope * 0.015;
      g.add(tube(M, 0.022 + scope * 0.001, len, 0, topY + 0.04, 0.06));
      g.add(tube(M, 0.03, 0.04, 0, topY + 0.04, 0.06 + len / 2));
      g.add(part(GEO.box, M, 0.02, 0.03, 0.02, 0, topY + 0.015, 0.02));
      g.add(part(GEO.box, M, 0.02, 0.03, 0.02, 0, topY + 0.015, 0.1));
    }
  }
  g.userData.muzzleZ = muzzleZ;
  return g;
}

// ---------- humanoid ----------
const SKIN_TONES = [0xe0b48c, 0xc68e64, 0xa86e45, 0x8d5a36, 0xf0c8a4];
const SHIRTS = [0x4a5a3a, 0x5a4a3a, 0x3a4a5a, 0x7a7466, 0x2f3540, 0x6a3a32, 0x4f6a5e, 0x8a7a5a, 0x3d3d3d, 0x5e6e7e];
const PANTS = [0x2d3036, 0x3a3428, 0x2b3a2e, 0x41444a, 0x56503e, 0x24324a];
function cap(mat, r, len) { const m = new T.Mesh(new T.CapsuleGeometry(r, len, 4, 10), mat); m.castShadow = true; return m; }

function buildHuman(opts) {
  const mats = {
    skin: std({ color: opts.skin, roughness: 0.75 }),
    shirt: std({ color: opts.shirt, roughness: 0.9, emissive: 0xff2200, emissiveIntensity: 0 }),
    pants: std({ color: opts.pants, roughness: 0.95 }),
    boot: std({ color: 0x241c15, roughness: 0.8 }),
    vest: std({ color: 0x3e4a33, roughness: 0.85 }),
    helmet: std({ color: 0x4a5236, roughness: 0.6, metalness: 0.15 }),
    hair: std({ color: opts.hair, roughness: 1 }),
    glove: std({ color: 0x2a2620, roughness: 0.9 }),
    pack: std({ color: 0x5a5036, roughness: 0.9 }),
  };
  const root = new T.Group();           // positioned in world, yaw
  const body = new T.Group();           // posture rotation (prone/dead)
  root.add(body);
  const hips = new T.Group(); hips.position.y = 0.95; body.add(hips);
  hips.add(Object.assign(part(GEO.box, mats.pants, 0.34, 0.2, 0.22, 0, 0, 0)));
  // belt
  hips.add(part(GEO.box, mats.boot, 0.35, 0.04, 0.23, 0, 0.09, 0));
  const spine = new T.Group(); spine.position.y = 0.1; hips.add(spine);
  const torso = part(GEO.box, mats.shirt, 0.38, 0.5, 0.23, 0, 0.26, 0); spine.add(torso);
  // chest taper
  spine.add(part(GEO.box, mats.shirt, 0.42, 0.18, 0.24, 0, 0.44, 0));
  const vest = new T.Group(); spine.add(vest);
  vest.add(part(GEO.box, mats.vest, 0.4, 0.42, 0.27, 0, 0.3, 0));
  vest.add(part(GEO.box, mats.vest, 0.1, 0.1, 0.05, -0.1, 0.2, 0.14));
  vest.add(part(GEO.box, mats.vest, 0.1, 0.1, 0.05, 0.1, 0.2, 0.14));
  const pack = new T.Group(); spine.add(pack);
  pack.add(part(GEO.box, mats.pack, 0.28, 0.36, 0.14, 0, 0.32, -0.19));
  pack.add(part(GEO.box, mats.boot, 0.3, 0.05, 0.17, 0, 0.12, -0.2));
  const neck = part(GEO.cyl, mats.skin, 0.06, 0.1, 0.06, 0, 0.58, 0); spine.add(neck);
  const head = new T.Group(); head.position.y = 0.72; spine.add(head);
  head.add(part(GEO.sphere, mats.skin, 0.105, 0.125, 0.115, 0, 0, 0));
  head.add(part(GEO.box, mats.skin, 0.03, 0.04, 0.03, 0, -0.01, 0.115));                // nose
  head.add(part(GEO.box, mats.skin, 0.13, 0.06, 0.08, 0, -0.08, 0.05));                 // jaw
  head.add(part(GEO.sphere, mats.boot, 0.014, 0.014, 0.01, -0.04, 0.025, 0.105));       // eyes
  head.add(part(GEO.sphere, mats.boot, 0.014, 0.014, 0.01, 0.04, 0.025, 0.105));
  head.add(part(GEO.sphere, mats.skin, 0.025, 0.035, 0.02, -0.105, 0, 0));              // ears
  head.add(part(GEO.sphere, mats.skin, 0.025, 0.035, 0.02, 0.105, 0, 0));
  const hair = part(GEO.sphere, mats.hair, 0.11, 0.09, 0.12, 0, 0.045, -0.01); head.add(hair);
  const helmet = new T.Group(); head.add(helmet);
  helmet.add(part(new T.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.helmet, 0.135, 0.12, 0.145, 0, 0.02, -0.005));
  helmet.add(part(GEO.box, mats.helmet, 0.27, 0.025, 0.3, 0, 0.02, -0.005));
  // arms: aim group rotates with pitch
  const aim = new T.Group(); aim.position.y = 0.48; spine.add(aim);
  const mkArm = (side) => {
    const sh = new T.Group(); sh.position.set(side * 0.24, 0, 0); aim.add(sh);
    const up = cap(mats.shirt, 0.055, 0.2); up.position.y = -0.14; sh.add(up);
    const el = new T.Group(); el.position.y = -0.29; sh.add(el);
    const fo = cap(mats.skin, 0.045, 0.2); fo.position.y = -0.13; el.add(fo);
    const hand = part(GEO.box, mats.glove, 0.06, 0.09, 0.05, 0, -0.27, 0); el.add(hand);
    return { sh, el, hand };
  };
  const armR = mkArm(-1), armL = mkArm(1);
  const gunMount = new T.Group(); gunMount.position.set(-0.12, -0.06, 0.38); aim.add(gunMount);
  const mkLeg = (side) => {
    const hip = new T.Group(); hip.position.set(side * 0.1, -0.06, 0); hips.add(hip);
    const th = cap(mats.pants, 0.075, 0.3); th.position.y = -0.22; hip.add(th);
    const kn = new T.Group(); kn.position.y = -0.44; hip.add(kn);
    const sh = cap(mats.pants, 0.062, 0.3); sh.position.y = -0.2; kn.add(sh);
    const boot = part(GEO.box, mats.boot, 0.1, 0.1, 0.24, 0, -0.42, 0.04); kn.add(boot);
    return { hip, kn };
  };
  const legR = mkLeg(-1), legL = mkLeg(1);
  root.userData = { mats, body, hips, spine, head, aim, armR, armL, legR, legL, gunMount, helmet, vest, pack, hair, gun: null, gunKey: '' };
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return root;
}
function randomLook() {
  return { skin: pick(SKIN_TONES), shirt: pick(SHIRTS), pants: pick(PANTS), hair: pick([0x1a1410, 0x2b1d12, 0x4a3420, 0x111111]) };
}

// pose the humanoid. posture: stand|crouch|prone|sit|dead
function poseHuman(u, e, dt) {
  const moving = e.moving, run = e.sprinting;
  const k = Math.min(1, dt * 12);
  let hipsY = 0.95, bodyRx = 0, spineRx = 0, legAmp = 0, kneeBase = 0, hipBase = 0;
  if (e.posture === 'crouch') { hipsY = 0.62; hipBase = -1.15; kneeBase = 1.9; spineRx = 0.25; }
  if (e.posture === 'prone') { hipsY = 0.2; bodyRx = Math.PI / 2; hipBase = 0; kneeBase = 0.1; }
  if (e.posture === 'sit') { hipsY = 0.55; hipBase = -1.5; kneeBase = 1.4; }
  if (e.posture === 'dead') { hipsY = 0.14; bodyRx = -Math.PI / 2; }
  if (moving && e.posture !== 'sit' && e.posture !== 'dead') legAmp = e.posture === 'prone' ? 0.25 : run ? 0.95 : 0.6;
  if (moving && e.posture === 'stand') spineRx = run ? 0.28 : 0.06;
  const ph = e.walkPh;
  u.hips.position.y = lerp(u.hips.position.y, hipsY + (moving && e.posture === 'stand' ? Math.abs(Math.sin(ph)) * (run ? 0.06 : 0.03) : 0), k);
  u.body.rotation.x = lerp(u.body.rotation.x, bodyRx, k);
  u.spine.rotation.x = lerp(u.spine.rotation.x, spineRx, k);
  const crouchWalk = e.posture === 'crouch' ? 0.5 : 1;
  u.legR.hip.rotation.x = hipBase + Math.sin(ph) * legAmp * crouchWalk;
  u.legL.hip.rotation.x = hipBase - Math.sin(ph) * legAmp * crouchWalk;
  u.legR.kn.rotation.x = kneeBase + Math.max(0, Math.sin(ph + 1.6)) * legAmp * 1.3;
  u.legL.kn.rotation.x = kneeBase + Math.max(0, Math.sin(ph + 1.6 + Math.PI)) * legAmp * 1.3;
  // arms
  const armed = !!curWeapon(e);
  const P = e.posture === 'prone' ? 0 : (e.pitch || 0);
  const sprintNoAim = run && e.posture === 'stand';
  u.aim.rotation.x = lerp(u.aim.rotation.x, e.posture === 'prone' ? -Math.PI / 2 - P * 0.6 : (sprintNoAim ? 0.5 : -P - spineRx), k);
  if (e.posture === 'dead') {
    u.armR.sh.rotation.set(-0.3, 0, -0.9); u.armL.sh.rotation.set(-0.3, 0, 0.9);
    u.armR.el.rotation.x = u.armL.el.rotation.x = -0.2;
  } else if (e.posture === 'sit') {
    u.aim.rotation.x = 0;
    u.armR.sh.rotation.set(-1.0, 0, 0.15); u.armL.sh.rotation.set(-1.0, 0, -0.15);
    u.armR.el.rotation.x = u.armL.el.rotation.x = -0.4;
  } else if (armed) {
    u.armR.sh.rotation.set(-1.35, 0.0, 0.35); u.armR.el.rotation.x = -0.9;
    u.armL.sh.rotation.set(-1.45, 0.0, -0.55); u.armL.el.rotation.x = -0.35;
  } else {
    const sw = moving ? Math.sin(ph) * legAmp * 0.8 : 0;
    u.armR.sh.rotation.set(-sw, 0, 0.08); u.armL.sh.rotation.set(sw, 0, -0.08);
    u.armR.el.rotation.x = u.armL.el.rotation.x = -0.3 - (run ? 0.8 : 0);
    if (e.punchT > 0) { u.armR.sh.rotation.set(-1.5, 0, 0.1); u.armR.el.rotation.x = -0.1; }
  }
  u.gunMount.visible = armed && e.posture !== 'sit' && e.posture !== 'dead';
  u.helmet.visible = e.helmet > 0;
  u.hair.visible = e.helmet <= 0;
  u.vest.visible = e.vest > 0;
  u.mats.shirt.emissiveIntensity = e.hitT > 0 ? 0.6 : 0;
}
function syncGunModel(u, e) {
  const w = curWeapon(e);
  const key = w ? w.id + ':' + (e.scope || 0) : '';
  if (key === u.gunKey) return;
  u.gunKey = key;
  if (u.gun) { u.gunMount.remove(u.gun); u.gun = null; }
  if (w) { u.gun = buildGun(w.id, e.scope); u.gunMount.add(u.gun); }
}

// ---------- vehicles ----------
const CAR_COLORS = [0xb03a2e, 0x2e5ea8, 0xd8d8d8, 0x2a2a2a, 0x3c6e3a, 0xd9a53a, 0x6b6f75];
function buildCar(kind, color) {
  const g = new T.Group();
  const paint = std({ color, metalness: 0.45, roughness: 0.35 });
  const dark = std({ color: 0x1b1b1d, roughness: 0.8 });
  const chrome = std({ color: 0xcccccc, metalness: 0.9, roughness: 0.2 });
  const L = 4.3, Wd = 1.9;
  if (kind === 'pickup') {
    g.add(part(GEO.box, paint, Wd, 0.55, L, 0, 0.75, 0));
    g.add(part(GEO.box, paint, Wd - 0.1, 0.6, 1.6, 0, 1.3, 0.35));
    g.add(part(GEO.box, MAT.glass, Wd - 0.06, 0.45, 0.04, 0, 1.33, 1.17, -0.25, 0, 0));
    g.add(part(GEO.box, MAT.glass, Wd - 0.04, 0.4, 1.4, 0, 1.35, 0.35));
    g.add(part(GEO.box, dark, Wd - 0.1, 0.35, 0.06, 0, 1.15, -1.55));
    g.add(part(GEO.box, dark, 0.06, 0.35, 1.6, -Wd / 2 + 0.05, 1.15, -1.0));
    g.add(part(GEO.box, dark, 0.06, 0.35, 1.6, Wd / 2 - 0.05, 1.15, -1.0));
  } else {
    g.add(part(GEO.box, paint, Wd, 0.6, L, 0, 0.72, 0));
    g.add(part(GEO.box, paint, Wd - 0.12, 0.55, 2.1, 0, 1.27, -0.15));
    g.add(part(GEO.box, MAT.glass, Wd - 0.08, 0.42, 0.04, 0, 1.28, 0.93, -0.45, 0, 0));
    g.add(part(GEO.box, MAT.glass, Wd - 0.08, 0.4, 0.04, 0, 1.28, -1.23, 0.45, 0, 0));
    g.add(part(GEO.box, MAT.glass, Wd - 0.06, 0.36, 1.7, 0, 1.3, -0.15));
  }
  g.add(part(GEO.box, chrome, Wd - 0.1, 0.12, 0.08, 0, 0.55, L / 2));
  g.add(part(GEO.box, chrome, Wd - 0.1, 0.12, 0.08, 0, 0.55, -L / 2));
  const lightM = new T.MeshStandardMaterial({ color: 0xfff6d0, emissive: 0xfff2c0, emissiveIntensity: 0.6 });
  g.add(part(GEO.box, lightM, 0.3, 0.12, 0.04, -0.62, 0.82, L / 2 + 0.01));
  g.add(part(GEO.box, lightM, 0.3, 0.12, 0.04, 0.62, 0.82, L / 2 + 0.01));
  const tailM = new T.MeshStandardMaterial({ color: 0x8a1010, emissive: 0x600000, emissiveIntensity: 0.5 });
  g.add(part(GEO.box, tailM, 0.25, 0.1, 0.04, -0.68, 0.85, -L / 2 - 0.01));
  g.add(part(GEO.box, tailM, 0.25, 0.1, 0.04, 0.68, 0.85, -L / 2 - 0.01));
  const tyre = std({ color: 0x151515, roughness: 0.9 });
  const wheels = [];
  for (const [x, z] of [[-0.92, 1.35], [0.92, 1.35], [-0.92, -1.35], [0.92, -1.35]]) {
    const pivot = new T.Group(); pivot.position.set(x, 0.38, z); g.add(pivot);
    const wheel = new T.Group(); pivot.add(wheel);
    wheel.add(part(GEO.cyl, tyre, 0.38, 0.26, 0.38, 0, 0, 0, 0, 0, Math.PI / 2));
    wheel.add(part(GEO.cyl, chrome, 0.2, 0.27, 0.2, 0, 0, 0, 0, 0, Math.PI / 2));
    wheels.push({ pivot, wheel, front: z > 0 });
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { wheels, paint };
  return g;
}

// ---------- loot item models ----------
function buildLootModel(l) {
  if (l.type === 'weapon') {
    const flat = new T.Group();
    const gun = buildGun(l.id, 0);
    gun.rotation.z = Math.PI / 2; gun.position.y = 0.05;
    flat.add(gun);
    return flat;
  }
  const g = new T.Group();
  if (l.type === 'ammo') {
    const m = std({ color: 0x4d5a36 });
    g.add(part(GEO.box, m, 0.32, 0.18, 0.2, 0, 0.09, 0));
    g.add(part(GEO.box, new T.MeshBasicMaterial({ color: AMMO[l.ammo].color }), 0.33, 0.05, 0.21, 0, 0.12, 0));
  } else if (l.type === 'heal') {
    if (l.id === 'bandage') g.add(part(GEO.cyl, std({ color: 0xf0f0ea }), 0.06, 0.1, 0.06, 0, 0.06, 0, 0, 0, Math.PI / 2));
    else if (l.id === 'drink') g.add(part(GEO.cyl, std({ color: 0x2c8ed6, metalness: 0.6, roughness: 0.3 }), 0.035, 0.13, 0.035, 0, 0.065, 0));
    else {
      const big = l.id === 'medkit';
      g.add(part(GEO.box, std({ color: big ? 0xd23c3c : 0xe8e2c8 }), big ? 0.4 : 0.26, big ? 0.14 : 0.1, big ? 0.28 : 0.18, 0, 0.07, 0));
      g.add(part(GEO.box, new T.MeshBasicMaterial({ color: 0x2f9f5a }), 0.1, 0.01, 0.03, 0, big ? 0.145 : 0.105, 0));
      g.add(part(GEO.box, new T.MeshBasicMaterial({ color: 0x2f9f5a }), 0.03, 0.01, 0.1, 0, big ? 0.145 : 0.105, 0));
    }
  } else if (l.type === 'helmet') {
    const c = [0, 0x6a6a52, 0x4a5236, 0x2f3528][l.level];
    g.add(part(new T.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: c, metalness: 0.2, roughness: 0.6 }), 0.16, 0.14, 0.17, 0, 0, 0));
  } else if (l.type === 'vest') {
    const c = [0, 0x8a8060, 0x3e4a33, 0x2a2f2a][l.level];
    g.add(part(GEO.box, std({ color: c }), 0.45, 0.1, 0.5, 0, 0.05, 0));
  } else if (l.type === 'scope') {
    const s = l.level;
    if (s === 1) g.add(part(GEO.box, GM.metal, 0.06, 0.05, 0.08, 0, 0.03, 0));
    else g.add(tube(GM.metal, 0.03, 0.16 + s * 0.02, 0, 0.035, 0));
  }
  return g;
}
