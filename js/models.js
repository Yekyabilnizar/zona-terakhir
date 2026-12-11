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
    skin: std({ color: opts.skin, roughness: 0.7 }),
    shirt: std({ color: opts.shirt, roughness: 0.92, emissive: 0xff2200, emissiveIntensity: 0 }),
    pants: std({ color: opts.pants, roughness: 0.95 }),
    boot: std({ color: 0x2a2018, roughness: 0.75 }),
    sole: std({ color: 0x111111, roughness: 0.9 }),
    vest: std({ color: 0x46503a, roughness: 0.88 }),
    strap: std({ color: 0x2b2f26, roughness: 0.9 }),
    helmet: std({ color: 0x4d553a, roughness: 0.55, metalness: 0.15 }),
    hair: std({ color: opts.hair, roughness: 1 }),
    glove: std({ color: 0x262420, roughness: 0.85 }),
    pack: std({ color: 0x5a5036, roughness: 0.9 }),
    eye: std({ color: 0xf2f2f2, roughness: 0.4 }),
    iris: std({ color: 0x2a1c12, roughness: 0.3 }),
    lip: std({ color: new T.Color(opts.skin).multiplyScalar(0.78), roughness: 0.6 }),
  };
  const S = GEO.sphere;
  const root = new T.Group();
  const body = new T.Group(); root.add(body);
  const hips = new T.Group(); hips.position.y = 0.95; body.add(hips);
  hips.add(part(S, mats.pants, 0.165, 0.11, 0.115, 0, -0.01, 0));
  hips.add(part(GEO.cyl, mats.strap, 0.16, 0.045, 0.115, 0, 0.07, 0));                   // belt
  hips.add(part(GEO.box, mats.strap, 0.07, 0.08, 0.05, 0.13, 0.02, 0.07));               // pouch
  hips.add(part(GEO.box, mats.strap, 0.05, 0.12, 0.06, -0.17, -0.02, 0, 0, 0, 0.1));     // holster
  const spine = new T.Group(); spine.position.y = 0.07; hips.add(spine);
  const abd = cap(mats.shirt, 0.135, 0.12); abd.scale.z = 0.78; abd.position.y = 0.12; spine.add(abd);
  const chest = cap(mats.shirt, 0.165, 0.12); chest.scale.set(1.12, 1, 0.72); chest.position.y = 0.33; spine.add(chest);
  spine.add(part(S, mats.shirt, 0.08, 0.075, 0.075, -0.2, 0.43, 0));                     // shoulders
  spine.add(part(S, mats.shirt, 0.08, 0.075, 0.075, 0.2, 0.43, 0));
  spine.add(part(GEO.cyl, mats.shirt, 0.075, 0.05, 0.065, 0, 0.5, 0));                   // collar
  const vest = new T.Group(); spine.add(vest);
  const vb = cap(mats.vest, 0.17, 0.16); vb.scale.set(1.12, 1, 0.8); vb.position.y = 0.3; vest.add(vb);
  for (const x of [-0.09, 0, 0.09]) vest.add(part(GEO.box, mats.vest, 0.075, 0.1, 0.05, x, 0.2, 0.135));
  vest.add(part(GEO.box, mats.strap, 0.05, 0.3, 0.02, -0.12, 0.38, 0.12, 0.1, 0, 0));
  vest.add(part(GEO.box, mats.strap, 0.05, 0.3, 0.02, 0.12, 0.38, 0.12, 0.1, 0, 0));
  const pack = new T.Group(); spine.add(pack);
  const pk = cap(mats.pack, 0.13, 0.2); pk.scale.set(1.05, 1, 0.6); pk.position.set(0, 0.32, -0.19); pack.add(pk);
  pack.add(part(GEO.cyl, mats.strap, 0.07, 0.26, 0.07, 0, 0.5, -0.19, 0, 0, Math.PI / 2));   // bedroll
  pack.add(part(GEO.box, mats.strap, 0.04, 0.34, 0.02, -0.11, 0.36, 0.11));
  pack.add(part(GEO.box, mats.strap, 0.04, 0.34, 0.02, 0.11, 0.36, 0.11));
  const neck = part(GEO.cyl, mats.skin, 0.055, 0.1, 0.055, 0, 0.55, 0.005); spine.add(neck);
  const head = new T.Group(); head.position.set(0, 0.68, 0.01); spine.add(head);
  head.add(part(S, mats.skin, 0.1, 0.118, 0.11, 0, 0.01, -0.005));                       // skull
  head.add(part(S, mats.skin, 0.082, 0.07, 0.088, 0, -0.055, 0.025));                     // jaw / cheeks
  head.add(part(S, mats.skin, 0.03, 0.025, 0.03, 0, -0.1, 0.06));                        // chin
  head.add(part(GEO.box, mats.skin, 0.026, 0.045, 0.04, 0, -0.012, 0.11, -0.25, 0, 0));   // nose
  head.add(part(GEO.box, mats.lip, 0.045, 0.01, 0.01, 0, -0.06, 0.1));                   // mouth
  for (const x of [-0.037, 0.037]) {
    head.add(part(S, mats.eye, 0.017, 0.011, 0.008, x, 0.018, 0.097));
    head.add(part(S, mats.iris, 0.008, 0.008, 0.006, x, 0.018, 0.103));
    head.add(part(GEO.box, mats.hair, 0.038, 0.009, 0.012, x, 0.042, 0.1, 0, 0, x > 0 ? -0.12 : 0.12));
    head.add(part(S, mats.skin, 0.016, 0.03, 0.022, x * 2.75, 0, -0.005));               // ears
  }
  const hair = part(S, mats.hair, 0.106, 0.1, 0.115, 0, 0.04, -0.015); head.add(hair);
  const helmet = new T.Group(); head.add(helmet);
  helmet.add(part(new T.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 1.85), mats.helmet, 0.128, 0.128, 0.14, 0, 0.025, -0.01));
  helmet.add(part(GEO.box, mats.strap, 0.012, 0.09, 0.012, -0.095, -0.05, 0.02));
  helmet.add(part(GEO.box, mats.strap, 0.012, 0.09, 0.012, 0.095, -0.05, 0.02));
  helmet.add(part(GEO.box, mats.strap, 0.07, 0.035, 0.03, 0, 0.09, 0.1));               // NV mount
  const aim = new T.Group(); aim.position.y = 0.43; spine.add(aim);
  const mkArm = (side) => {
    const sh = new T.Group(); sh.position.set(side * 0.215, 0, 0); aim.add(sh);
    const up = cap(mats.shirt, 0.056, 0.19); up.position.y = -0.13; sh.add(up);
    const el = new T.Group(); el.position.y = -0.28; sh.add(el);
    const fo = cap(mats.shirt, 0.048, 0.17); fo.position.y = -0.12; el.add(fo);
    el.add(part(GEO.cyl, mats.skin, 0.04, 0.05, 0.04, 0, -0.235, 0));                    // wrist
    const hand = new T.Group(); hand.position.y = -0.29; el.add(hand);
    hand.add(part(GEO.box, mats.glove, 0.05, 0.085, 0.035, 0, -0.01, 0));
    hand.add(part(GEO.box, mats.glove, 0.018, 0.045, 0.02, side * -0.03, 0.005, 0.02, 0, 0, side * 0.5));
    return { sh, el, hand };
  };
  const armR = mkArm(-1), armL = mkArm(1);
  const gunMount = new T.Group(); gunMount.position.set(-0.13, -0.05, 0.36); aim.add(gunMount);
  const mkLeg = (side) => {
    const hip = new T.Group(); hip.position.set(side * 0.09, -0.05, 0); hips.add(hip);
    const th = cap(mats.pants, 0.082, 0.27); th.position.y = -0.21; hip.add(th);
    hip.add(part(GEO.box, mats.pants, 0.05, 0.12, 0.09, side * 0.085, -0.2, 0.01));      // cargo pocket
    const kn = new T.Group(); kn.position.y = -0.43; hip.add(kn);
    kn.add(part(S, mats.strap, 0.06, 0.06, 0.04, 0, 0, 0.06));                           // knee pad
    const shn = cap(mats.pants, 0.064, 0.29); shn.position.y = -0.2; kn.add(shn);
    const foot = new T.Group(); foot.position.y = -0.43; kn.add(foot);
    const bt = cap(mats.boot, 0.06, 0.14); bt.rotation.x = Math.PI / 2; bt.scale.set(1.05, 1, 0.9); bt.position.set(0, -0.01, 0.05); foot.add(bt);
    foot.add(part(GEO.cyl, mats.boot, 0.068, 0.12, 0.068, 0, 0.04, 0));
    foot.add(part(GEO.box, mats.sole, 0.11, 0.025, 0.27, 0, -0.065, 0.05));
    return { hip, kn, foot };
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
  const k = Math.min(1, dt * 10), kf = Math.min(1, dt * 16);
  const spd = e.spd || 0;
  const moving = spd > 0.4 && e.posture !== 'sit' && e.posture !== 'dead';
  const run = e.sprinting;
  const t = performance.now() / 1000;
  // movement direction relative to facing (for strafing / walking backwards)
  let rel = 0;
  if (moving) rel = angDiff(e.angle, Math.atan2(e.vy, e.vx));
  const back = Math.abs(rel) > Math.PI * 0.6;
  let legYaw = back ? angDiff(Math.PI, rel) : rel;      // where the legs point relative to the chest
  legYaw = clamp(legYaw, -0.9, 0.9);
  if (!moving || e.posture === 'prone') legYaw = 0;
  const dir = back ? -1 : 1;
  let hipsY = 0.95, bodyRx = 0, spineRx = 0, legAmp = 0, kneeBase = 0.05, hipBase = 0;
  if (e.posture === 'crouch') { hipsY = 0.6; hipBase = -1.2; kneeBase = 2.0; spineRx = 0.3; }
  if (e.posture === 'prone') { hipsY = 0.18; bodyRx = Math.PI / 2; kneeBase = 0.1; }
  if (e.posture === 'sit') { hipsY = 0.55; hipBase = -1.45; kneeBase = 1.35; }
  if (e.posture === 'dead') { hipsY = 0.13; bodyRx = -Math.PI / 2; }
  const strideK = clamp(spd / 4.7, 0, 1.5);
  if (moving) legAmp = e.posture === 'prone' ? 0.35 : run ? 0.9 : 0.55 * Math.max(0.5, strideK);
  if (moving && e.posture === 'stand') spineRx = run ? 0.32 : 0.07;
  // jumping: tuck legs
  if (e.jy > 0.05) { hipBase = -0.6; kneeBase = 1.0; legAmp = 0; }
  const ph = e.walkPh;
  const bob = moving && e.posture === 'stand' ? Math.abs(Math.sin(ph)) * (run ? 0.07 : 0.035) : 0;
  const breathe = Math.sin(t * 2.2 + e.x) * 0.006;
  u.hips.position.y = lerp(u.hips.position.y, hipsY + bob, kf);
  u.hips.rotation.y = lerp(u.hips.rotation.y, -legYaw, k);
  u.hips.rotation.z = moving && e.posture === 'stand' ? Math.sin(ph) * 0.05 : lerp(u.hips.rotation.z, 0, k);
  u.body.rotation.x = lerp(u.body.rotation.x, bodyRx, Math.min(1, dt * 7));
  u.spine.rotation.x = lerp(u.spine.rotation.x, spineRx + breathe, k);
  u.spine.rotation.y = lerp(u.spine.rotation.y, legYaw, k);
  // lean into turns
  const turn = e.turnRate || 0;
  u.spine.rotation.z = lerp(u.spine.rotation.z, clamp(turn * 0.04, -0.15, 0.15) * (moving ? 1 : 0.3), k);
  const cw = e.posture === 'crouch' ? 0.55 : 1;
  const sw = Math.sin(ph) * legAmp * cw * dir;
  u.legR.hip.rotation.x = lerp(u.legR.hip.rotation.x, hipBase + sw, kf);
  u.legL.hip.rotation.x = lerp(u.legL.hip.rotation.x, hipBase - sw, kf);
  const kr = Math.max(0, Math.sin(ph + 1.7 * dir)) * legAmp * 1.4, kl = Math.max(0, Math.sin(ph + 1.7 * dir + Math.PI)) * legAmp * 1.4;
  u.legR.kn.rotation.x = lerp(u.legR.kn.rotation.x, kneeBase + kr, kf);
  u.legL.kn.rotation.x = lerp(u.legL.kn.rotation.x, kneeBase + kl, kf);
  u.legR.foot.rotation.x = -u.legR.kn.rotation.x * 0.3 - u.legR.hip.rotation.x * 0.3;
  u.legL.foot.rotation.x = -u.legL.kn.rotation.x * 0.3 - u.legL.hip.rotation.x * 0.3;
  // arms
  const armed = !!curWeapon(e);
  const P = e.posture === 'prone' ? 0 : (e.pitch || 0);
  const sprintNoAim = run && e.posture === 'stand';
  const gunBob = moving ? Math.sin(ph * 2) * (run ? 0.06 : 0.025) : breathe * 2;
  let aimX = e.posture === 'prone' ? -Math.PI / 2 - P * 0.5 : sprintNoAim ? 0.55 : -P - spineRx + gunBob;
  if (e.reloadT > 0) aimX += 0.35;
  u.aim.rotation.x = lerp(u.aim.rotation.x, aimX, kf);
  u.aim.rotation.y = lerp(u.aim.rotation.y, sprintNoAim ? 0.5 : 0, k);
  const setArm = (a, x, y, z, el) => {
    a.sh.rotation.x = lerp(a.sh.rotation.x, x, kf); a.sh.rotation.y = lerp(a.sh.rotation.y, y, kf); a.sh.rotation.z = lerp(a.sh.rotation.z, z, kf);
    a.el.rotation.x = lerp(a.el.rotation.x, el, kf);
  };
  if (e.posture === 'dead') { setArm(u.armR, -0.3, 0, -1.0, -0.2); setArm(u.armL, -0.3, 0, 1.0, -0.2); }
  else if (e.posture === 'sit') { u.aim.rotation.x = 0; setArm(u.armR, -1.05, 0, 0.18, -0.45); setArm(u.armL, -1.05, 0, -0.18, -0.45); }
  else if (e.healT > 0) { setArm(u.armR, -0.9, 0, 0.5, -1.4); setArm(u.armL, -0.9, 0, -0.5, -1.4); }
  else if (armed) {
    const pistol = curWeapon(e).id === 'p9';
    if (pistol) { setArm(u.armR, -1.5, 0, 0.2, -0.15); setArm(u.armL, -1.5, 0, -0.35, -0.2); }
    else { setArm(u.armR, -1.3, 0, 0.32, -0.95); setArm(u.armL, -1.45, 0, -0.55, -0.4); }
  } else {
    const swing = moving ? Math.sin(ph) * legAmp * 0.9 * dir : Math.sin(t * 1.3) * 0.02;
    setArm(u.armR, -swing, 0, 0.1, -0.25 - (run ? 0.9 : 0.15));
    setArm(u.armL, swing, 0, -0.1, -0.25 - (run ? 0.9 : 0.15));
    if (e.punchT > 0) { u.armR.sh.rotation.set(-1.55, 0, 0.15); u.armR.el.rotation.x = -0.05; }
  }
  u.head.rotation.x = lerp(u.head.rotation.x, e.posture === 'prone' ? -1.2 : -(e.pitch || 0) * 0.35, k);
  u.gunMount.visible = armed && e.posture !== 'sit' && e.posture !== 'dead' && e.healT <= 0;
  u.helmet.visible = e.helmet > 0;
  u.hair.visible = e.helmet <= 0;
  u.vest.visible = e.vest > 0;
  u.mats.shirt.emissiveIntensity = e.hitT > 0 ? 0.5 : 0;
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
  const body = new T.Group(); g.add(body);
  const paint = std({ color, metalness: 0.55, roughness: 0.32 });
  const dark = std({ color: 0x1b1b1d, roughness: 0.8 });
  const trim = std({ color: 0x2a2a2c, roughness: 0.5, metalness: 0.3 });
  const chrome = std({ color: 0xd0d0d0, metalness: 0.95, roughness: 0.18 });
  const L = 4.4, Wd = 1.86;
  const B = (m, sx, sy, sz, x, y, z, rx, ry, rz) => body.add(part(GEO.box, m, sx, sy, sz, x, y, z, rx, ry, rz));
  // chassis / lower body
  B(trim, Wd - 0.04, 0.22, L - 0.1, 0, 0.42, 0);
  B(paint, Wd, 0.42, L - 0.5, 0, 0.72, 0);
  // bumpers
  B(trim, Wd - 0.02, 0.22, 0.28, 0, 0.55, L / 2 - 0.12);
  B(trim, Wd - 0.02, 0.22, 0.28, 0, 0.55, -L / 2 + 0.12);
  B(paint, Wd - 0.04, 0.2, 0.3, 0, 0.78, L / 2 - 0.28, 0.25, 0, 0);
  // grille & lights
  B(dark, 0.9, 0.16, 0.04, 0, 0.72, L / 2 - 0.12);
  const lightM = new T.MeshStandardMaterial({ color: 0xfff6d0, emissive: 0xfff2c0, emissiveIntensity: 0.5, roughness: 0.2 });
  B(lightM, 0.34, 0.12, 0.05, -0.66, 0.76, L / 2 - 0.13);
  B(lightM, 0.34, 0.12, 0.05, 0.66, 0.76, L / 2 - 0.13);
  const tailM = new T.MeshStandardMaterial({ color: 0x8a1010, emissive: 0x500000, emissiveIntensity: 0.6, roughness: 0.3 });
  B(tailM, 0.3, 0.14, 0.05, -0.68, 0.8, -L / 2 + 0.11);
  B(tailM, 0.3, 0.14, 0.05, 0.68, 0.8, -L / 2 + 0.11);
  B(chrome, 0.5, 0.1, 0.03, 0, 0.5, -L / 2 - 0.02);
  // wheel arches
  for (const z of [1.38, -1.38]) for (const x of [-1, 1]) B(dark, 0.08, 0.42, 0.95, x * (Wd / 2 + 0.005), 0.55, z);
  if (kind === 'pickup') {
    B(paint, Wd - 0.08, 0.18, 1.3, 0, 0.99, 1.45, -0.05, 0, 0);          // hood
    B(paint, Wd - 0.1, 0.62, 1.45, 0, 1.24, 0.25);                       // cab
    B(MAT.glass, Wd - 0.16, 0.5, 0.05, 0, 1.27, 1.0, -0.35, 0, 0);       // windscreen
    B(MAT.glass, Wd - 0.06, 0.38, 1.1, 0, 1.3, 0.25);                    // side windows
    B(paint, Wd - 0.1, 0.06, 1.3, 0, 1.58, 0.2);                         // roof
    B(dark, Wd - 0.08, 0.05, 1.7, 0, 0.94, -1.25);                       // bed floor
    B(paint, 0.07, 0.4, 1.8, -Wd / 2 + 0.04, 1.12, -1.25);
    B(paint, 0.07, 0.4, 1.8, Wd / 2 - 0.04, 1.12, -1.25);
    B(paint, Wd - 0.08, 0.4, 0.07, 0, 1.12, -2.12);
    B(trim, Wd - 0.1, 0.08, 0.08, 0, 1.36, -0.5);
  } else {
    B(paint, Wd - 0.08, 0.12, 1.15, 0, 0.97, 1.55, -0.06, 0, 0);         // hood
    B(paint, Wd - 0.08, 0.12, 0.8, 0, 0.98, -1.75, 0.08, 0, 0);          // trunk
    B(paint, Wd - 0.16, 0.08, 1.3, 0, 1.52, -0.2);                       // roof
    B(MAT.glass, Wd - 0.2, 0.52, 0.05, 0, 1.24, 0.72, -0.85, 0, 0);      // windscreen
    B(MAT.glass, Wd - 0.2, 0.48, 0.05, 0, 1.24, -1.12, 0.8, 0, 0);       // rear glass
    B(MAT.glass, Wd - 0.1, 0.42, 1.5, 0, 1.25, -0.2);                    // side windows
    B(paint, 0.06, 0.48, 0.08, -Wd / 2 + 0.06, 1.26, -0.2);              // B pillars
    B(paint, 0.06, 0.48, 0.08, Wd / 2 - 0.06, 1.26, -0.2);
  }
  // mirrors, handles
  B(paint, 0.18, 0.1, 0.08, -Wd / 2 - 0.08, 1.12, 0.62);
  B(paint, 0.18, 0.1, 0.08, Wd / 2 + 0.08, 1.12, 0.62);
  B(chrome, 0.02, 0.03, 0.14, -Wd / 2 - 0.01, 0.98, 0.1);
  B(chrome, 0.02, 0.03, 0.14, Wd / 2 + 0.01, 0.98, 0.1);
  // seat & steering wheel (visible through the glass)
  B(dark, 0.5, 0.5, 0.1, 0.42, 1.0, -0.3, -0.15, 0, 0);
  B(dark, 0.5, 0.5, 0.1, -0.42, 1.0, -0.3, -0.15, 0, 0);
  body.add(part(new T.TorusGeometry(0.17, 0.025, 6, 16), dark, 1, 1, 1, 0.42, 1.1, 0.38, -0.5, 0, 0));
  const tyre = std({ color: 0x141414, roughness: 0.95 });
  const rim = std({ color: 0x9a9da2, metalness: 0.85, roughness: 0.3 });
  const tyreGeo = new T.CylinderGeometry(0.37, 0.37, 0.27, 20);
  const rimGeo = new T.CylinderGeometry(0.22, 0.22, 0.28, 10);
  const wheels = [];
  for (const [x, z] of [[-0.9, 1.38], [0.9, 1.38], [-0.9, -1.38], [0.9, -1.38]]) {
    const pivot = new T.Group(); pivot.position.set(x, 0.37, z); g.add(pivot);
    const wheel = new T.Group(); pivot.add(wheel);
    wheel.add(part(tyreGeo, tyre, 1, 1, 1, 0, 0, 0, 0, 0, Math.PI / 2));
    wheel.add(part(rimGeo, rim, 1, 1, 1, 0, 0, 0, 0, 0, Math.PI / 2));
    for (let i = 0; i < 5; i++) wheel.add(part(GEO.box, trim, 0.29, 0.04, 0.3, 0, 0, 0, i * Math.PI / 5, 0, 0));
    wheels.push({ pivot, wheel, front: z > 0 });
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { wheels, paint, body };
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
