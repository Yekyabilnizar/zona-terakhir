'use strict';
// ---------- karakter realistis: model 3D bertekstur dengan kerangka (rig) ----------
// Model: Soldier.glb dari contoh three.js (karakter Mixamo, animasi Idle/Walk/Run).
// Animasi dasar dimainkan AnimationMixer; jongkok, tiarap, bidik, pegang senjata, isi peluru,
// duduk di mobil dan mati dibuat di atasnya dengan IK (inverse kinematics) pada tulang.

let RIG = null;           // { scene, clips }
const RED_TINTS = [0xd24b3e, 0xc23b30, 0xd85a46, 0xb9473a, 0xe0604c].map((c) => new T.Color(c));
const RIG_TINTS = [0xffffff, 0xd8e0c8, 0xe0d4bc, 0xc4ccd8, 0xc8d0b0, 0xe8dcc8, 0xb8c0a8].map((c) => new T.Color(c));
const _buildHumanProc = buildHuman, _poseHumanProc = poseHuman;

function loadRig(done) {
  if (!window.GLTFNS || !window.SkeletonUtils) { console.error('rig: loader missing', !!window.GLTFNS, !!window.SkeletonUtils); done(false); return; }
  let finished = false;
  const fin = (ok) => { if (!finished) { finished = true; done(ok); } };
  setTimeout(() => fin(false), 25000);
  new GLTFNS.GLTFLoader().load('assets/soldier.json', (g) => {
    try { setupRig(g); fin(true); } catch (er) { console.error('rig', er); fin(false); }
  }, undefined, (er) => { console.error('rig load', er); fin(false); });
}
function setupRig(g) {
  {
    g.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
        if (o.material) { o.material.roughness = 0.75; o.material.metalness = Math.min(o.material.metalness, 0.2); }
      }
    });
    const clips = {};
    for (const c of g.animations) clips[c.name.toLowerCase()] = c;
    RIG = { scene: g.scene, clips };
  }
}

buildHuman = function (opts) {
  if (!RIG) return _buildHumanProc(opts);
  const root = new T.Group();
  const model = SkeletonUtils.clone(RIG.scene);
  root.add(model);
  const B = (n) => model.getObjectByName('mixamorig' + n);
  const bones = {
    hips: B('Hips'), spine: B('Spine'), spine1: B('Spine1'), spine2: B('Spine2'), neck: B('Neck'), head: B('Head'),
    lArm: B('LeftArm'), lFore: B('LeftForeArm'), lHand: B('LeftHand'), rArm: B('RightArm'), rFore: B('RightForeArm'), rHand: B('RightHand'),
    lUp: B('LeftUpLeg'), lLeg: B('LeftLeg'), lFoot: B('LeftFoot'), lToe: B('LeftToeBase'), rUp: B('RightUpLeg'), rLeg: B('RightLeg'), rFoot: B('RightFoot'), rToe: B('RightToeBase'),
  };
  // per-character material (tint + red flash when hit)
  let bodyMat = null, visor = null;
  const tint = opts.red ? pick(RED_TINTS) : opts.tint !== undefined ? RIG_TINTS[opts.tint % RIG_TINTS.length] : opts.isPlayerLook ? RIG_TINTS[0] : pick(RIG_TINTS);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    if (/visor/i.test(o.name)) { visor = o; o.material.envMap = ENV; o.material.envMapIntensity = 1.2; o.material.roughness = 0.2; }
    else { bodyMat = o.material; bodyMat.color.copy(tint); bodyMat.emissive = new T.Color(0xff2200); bodyMat.emissiveIntensity = 0; }
  });
  const sc = opts.isPlayerLook ? 1 : rand(0.96, 1.04);
  model.scale.setScalar(sc);
  const mixer = new T.AnimationMixer(model);
  const act = {};
  for (const n of ['idle', 'walk', 'run']) {
    if (!RIG.clips[n]) continue;
    act[n] = mixer.clipAction(RIG.clips[n]);
    act[n].play(); act[n].setEffectiveWeight(n === 'idle' ? 1 : 0);
    act[n].time = Math.random() * RIG.clips[n].duration;
  }
  const gunMount = new T.Group(); root.add(gunMount);
  const headProxy = { visible: true };
  root.userData = {
    rig: true, model, bones, mixer, act, gunMount, gun: null, gunKey: '', sc,
    mats: { shirt: bodyMat || new T.MeshStandardMaterial() },
    head: headProxy, helmet: visor || { visible: true }, hair: { visible: true }, vest: { visible: true }, pack: { visible: true },
    w: { idle: 1, walk: 0, run: 0 }, crouch: 0, prone: 0, sit: 0, dead: 0, pitch: 0, legYaw: 0, ads: 0, lowGun: 0, frameSkip: 0,
    lens: null,
  };
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return root;
};

poseHuman = function (u, e, dt) {
  if (!u.rig) return _poseHumanProc(u, e, dt);
  poseRig(u, e, dt);
};

// ---------- small vector helpers (re-used, no garbage) ----------
const RV = () => new T.Vector3();
const _a = RV(), _b = RV(), _c = RV(), _d = RV(), _e = RV(), _f = RV(), _g = RV(), _h = RV();
const _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion();
const UP = new T.Vector3(0, 1, 0);
// rotate a bone (in world space) by quaternion q
function rotBoneWorld(bone, q) {
  bone.parent.getWorldQuaternion(_q2);
  _q3.copy(_q2).invert().multiply(q).multiply(_q2);
  bone.quaternion.premultiply(_q3);
  bone.updateMatrixWorld(true);
}
// rotate a bone so that its child points at a world target
function pointBone(bone, child, target) {
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  _b.sub(_a).normalize();
  _c.copy(target).sub(_a);
  if (_c.lengthSq() < 1e-8) return;
  _c.normalize();
  _q1.setFromUnitVectors(_b, _c);
  rotBoneWorld(bone, _q1);
}
// two-bone IK: upper -> mid -> end reaches target; pole = world point the middle joint bends toward
function ik2(upper, mid, end, target, pole) {
  upper.getWorldPosition(_d); mid.getWorldPosition(_e); end.getWorldPosition(_f);
  const a = _d.distanceTo(_e), b = _e.distanceTo(_f);
  _g.copy(target).sub(_d);
  let dist = _g.length();
  if (dist < 1e-4) return;
  _g.divideScalar(dist);
  dist = clamp(dist, Math.abs(a - b) + 0.01, a + b - 0.002);
  const cosA = clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  _h.copy(pole).sub(_d);
  _h.addScaledVector(_g, -_h.dot(_g));
  if (_h.lengthSq() < 1e-8) _h.set(0, -1, 0);
  _h.normalize();
  const elbow = _e.copy(_d).addScaledVector(_g, a * cosA).addScaledVector(_h, a * sinA);
  const tgt = _f.copy(_d).addScaledVector(_g, dist);
  const el = elbow.clone(), tg = tgt.clone();
  pointBone(upper, mid, el);
  pointBone(mid, end, tg);
}
// left-hand position on each gun (gun space, metres from the grip)
const GUN_FORE = { p9: 0.02, smg: 0.17, sg: 0.42, ar5: 0.33, rk7: 0.33, dmr: 0.4, sr: 0.38 };

function poseRig(u, e, dt) {
  const k = Math.min(1, dt * 10);
  const dead = !e.alive, posture = dead ? 'dead' : e.posture;
  const spd = e.spd || 0;
  const moving = spd > 0.4 && posture !== 'sit' && !dead;
  // distance LOD: far characters animate at a lower rate
  const dCam = Math.hypot(e.x - camera.position.x, e.y - camera.position.z);
  u.frameSkip = (u.frameSkip + 1) % (dCam > 90 ? 4 : dCam > 45 ? 2 : 1);
  if (u.frameSkip !== 0 && u.lastPosed) return;
  const adt = dt * (dCam > 90 ? 4 : dCam > 45 ? 2 : 1);
  u.lastPosed = true;
  // --- base locomotion blend ---
  const run = moving && (e.sprinting || spd > 5.2) && posture === 'stand';
  const tw = { idle: moving ? 0 : 1, walk: moving && !run ? 1 : 0, run: run ? 1 : 0 };
  const kb = Math.min(1, adt * 8);
  for (const n in tw) {
    u.w[n] = lerp(u.w[n], tw[n], kb);
    if (u.act[n]) u.act[n].setEffectiveWeight(u.w[n]);
  }
  if (u.act.walk) u.act.walk.timeScale = clamp(spd / 1.5, 0.5, 2.2) * (posture === 'prone' ? 0.6 : 1);
  if (u.act.run) u.act.run.timeScale = clamp(spd / 5.5, 0.7, 1.5);
  if (!dead) u.mixer.update(adt); else if (!u.deadFrozen) { u.mixer.update(0); u.deadFrozen = true; }
  if (!dead) u.deadFrozen = false;

  // --- posture blend values ---
  u.crouch = lerp(u.crouch, posture === 'crouch' ? 1 : 0, k);
  u.prone = lerp(u.prone, posture === 'prone' ? 1 : 0, k);
  u.sit = posture === 'sit' ? 1 : lerp(u.sit, 0, k);
  u.dead = lerp(u.dead, dead ? 1 : 0, Math.min(1, adt * 5));
  u.pitch = lerp(u.pitch, clamp(e.pitch || 0, -1.0, 1.0), Math.min(1, adt * 14));
  u.ads = lerp(u.ads, e.ads ? 1 : 0, Math.min(1, adt * 12));

  // strafing / walking backwards: legs turn toward the movement, chest keeps facing the aim
  let legYaw = 0;
  if (moving && posture !== 'prone') {
    const rel = angDiff(e.angle, Math.atan2(e.vy, e.vx));
    const back = Math.abs(rel) > Math.PI * 0.6;
    legYaw = clamp(back ? angDiff(Math.PI, rel) : rel, -1.0, 1.0);
    if (back && u.act.walk) u.act.walk.timeScale *= -1;
  }
  u.legYaw = lerp(u.legYaw, -legYaw, k);

  const m = u.model, B = u.bones;
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0);
  // whole-body transforms for prone / dead / sitting
  if (u.dead > 0.01) {
    m.rotation.x = -Math.PI / 2 * u.dead;
    m.position.set(0, 0.12 * u.dead, 0.9 * u.dead);
  } else if (u.prone > 0.01) {
    m.rotation.x = Math.PI / 2 * u.prone;
    m.position.set(0, 0.14 * u.prone, -0.85 * u.prone);
  }
  m.rotation.y = Math.PI + u.legYaw * (1 - u.prone);   // the model faces -Z; turn it to face forward
  m.parent.updateMatrixWorld(true);
  if (dead) return;
  const root = m.parent;
  const fwd = _a.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(_q1)).clone();
  const right = new T.Vector3().crossVectors(fwd, UP).normalize();        // character's right

  // counter-rotate the chest so it faces the aim direction again
  if (Math.abs(u.legYaw) > 0.01 && u.prone < 0.5) {
    _q1.setFromAxisAngle(UP, -u.legYaw * 0.5); rotBoneWorld(B.spine1, _q1);
    _q1.setFromAxisAngle(UP, -u.legYaw * 0.5); rotBoneWorld(B.spine2, _q1);
  }
  // --- crouch / sit: lower the hips, keep the feet planted with leg IK ---
  const drop = 0.42 * u.crouch + 0.5 * u.sit;
  if (drop > 0.01) {
    const lf = B.lFoot.getWorldPosition(new T.Vector3()), rf = B.rFoot.getWorldPosition(new T.Vector3());
    B.hips.getWorldPosition(_b);
    m.position.y -= drop;
    if (u.sit > 0.5) {
      // seated: feet forward on the pedals
      lf.copy(_b).addScaledVector(fwd, 0.55).addScaledVector(UP, -0.85).addScaledVector(right, -0.14);
      rf.copy(_b).addScaledVector(fwd, 0.55).addScaledVector(UP, -0.85).addScaledVector(right, 0.14);
    } else {
      lf.addScaledVector(fwd, 0.12); rf.addScaledVector(fwd, 0.12);
    }
    m.updateMatrixWorld(true);
    const kneeL = B.lLeg.getWorldPosition(new T.Vector3()).addScaledVector(fwd, 1.0);
    const kneeR = B.rLeg.getWorldPosition(new T.Vector3()).addScaledVector(fwd, 1.0);
    ik2(B.lUp, B.lLeg, B.lFoot, lf, kneeL);
    ik2(B.rUp, B.rLeg, B.rFoot, rf, kneeR);
    // lean the chest forward a little when crouching
    _q1.setFromAxisAngle(right, -0.25 * u.crouch); rotBoneWorld(B.spine, _q1);
  }
  // prone: legs stretched straight back, feet on the ground
  if (u.prone > 0.5) {
    B.hips.getWorldPosition(_b);
    const gy = root.position.y + 0.1;
    const kick = Math.sin((e.walkPh || 0) * 2) * (moving ? 0.12 : 0);
    for (const [up, lg, ft, side] of [[B.lUp, B.lLeg, B.lFoot, -1], [B.rUp, B.rLeg, B.rFoot, 1]]) {
      const p = _b.clone().addScaledVector(fwd, -0.95 + kick * side).addScaledVector(right, side * 0.17); p.y = gy;
      ik2(up, lg, ft, p, lg.getWorldPosition(new T.Vector3()).addScaledVector(UP, -1));
    }
  }
  // tuck the legs in a jump
  if ((e.air || 0) > 0.05 && u.prone < 0.5 && !e.drop) {
    for (const [up, lg, ft] of [[B.lUp, B.lLeg, B.lFoot], [B.rUp, B.rLeg, B.rFoot]]) {
      const p = ft.getWorldPosition(new T.Vector3()).addScaledVector(UP, Math.min(0.3, (e.air || 0) * 0.4)).addScaledVector(fwd, 0.05);
      ik2(up, lg, ft, p, lg.getWorldPosition(new T.Vector3()).addScaledVector(fwd, 1));
    }
  }
  // --- aim: bend the spine toward the view pitch ---
  const w = curWeapon(e);
  const armed = !!w && posture !== 'sit';
  const pit = u.pitch * (u.prone > 0.5 ? 0.4 : 1);
  if (u.prone < 0.5) {
    _q1.setFromAxisAngle(right, pit * 0.3); rotBoneWorld(B.spine1, _q1);
    _q1.setFromAxisAngle(right, pit * 0.3); rotBoneWorld(B.spine2, _q1);
  } else {
    // prone: lift the chest and head to look forward
    _q1.setFromAxisAngle(right, -0.35 - pit * 0.3); rotBoneWorld(B.spine2, _q1);
  }
  _q1.setFromAxisAngle(right, pit * 0.3 + (u.prone > 0.5 ? -0.5 : 0)); rotBoneWorld(B.neck, _q1);
  // first-person: hide the head of the local player
  B.head.scale.setScalar(u.head.visible ? 1 : 0.001);

  // --- gun placement in an aim frame anchored at the chest ---
  const gm = u.gunMount;
  gm.visible = armed;
  const chest = B.spine2.getWorldPosition(new T.Vector3());
  const yawQ = root.getWorldQuaternion(new T.Quaternion());
  const aimQ = new T.Quaternion().setFromAxisAngle(right, u.pitch).multiply(yawQ);
  if (armed) {
    const id = w.id;
    const pistol = id === 'p9';
    const busy = e.healT > 0 ? 1 : 0;
    u.lowGun = lerp(u.lowGun, (busy || (e.sprinting && moving)) ? 1 : e.relaxed ? 0.5 : 0, k);
    // offset from the chest in the aim frame (x = left, y = up, z = forward)
    const off = new T.Vector3(
      lerp(-0.13, -0.06, u.ads) + (pistol ? 0.06 : 0),
      lerp(0.06, 0.16, u.ads) - u.lowGun * 0.22 + (u.prone > 0.5 ? -0.02 : 0),
      (pistol ? lerp(0.38, 0.45, u.ads) : lerp(0.22, 0.12, u.ads)) - u.lowGun * 0.05);
    // weapon kick: the gun snaps back and tips up right after a shot, then settles
    const kt = e.kickAt !== undefined ? (gameTime - e.kickAt) : 9, kick = kt < 0.16 ? Math.pow(1 - kt / 0.16, 2) * (e.kickAmp || 0.5) : 0;
    off.z -= kick * 0.07; off.y += kick * 0.012;
    off.applyQuaternion(aimQ);
    const gp = chest.clone().add(off);
    root.worldToLocal(gp);
    gm.position.copy(gp);
    gm.quaternion.copy(yawQ).invert().multiply(aimQ);
    if (u.lowGun > 0.01) { const lq = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), u.lowGun * 0.7); gm.quaternion.multiply(lq); const sq = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (e.relaxed && !busy ? 0.1 : 0.4) * u.lowGun); gm.quaternion.multiply(sq); }
    if (kick > 0.001) { const kq = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -kick * 0.09); gm.quaternion.multiply(kq); }
    if (e.reloadT > 0) { const rq = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.35); gm.quaternion.multiply(rq); }
    gm.updateMatrixWorld(true);
    // hand targets on the gun
    const rT = gm.localToWorld(new T.Vector3(0, -0.035, -0.015));
    let lT;
    if (e.reloadT > 0) {
      const ph = performance.now() / 260;
      lT = gm.localToWorld(new T.Vector3(0.02, -0.1 - Math.abs(Math.sin(ph)) * 0.12, 0.12));
    } else if (busy) {
      lT = chest.clone().addScaledVector(fwd, 0.25).addScaledVector(UP, -0.1);
    } else lT = gm.localToWorld(new T.Vector3(0, pistol ? -0.04 : 0.0, GUN_FORE[id] || 0.3));
    const down = new T.Vector3(0, -1, 0);
    const poleR = chest.clone().addScaledVector(right, 0.6).addScaledVector(down, 0.5).addScaledVector(fwd, -0.2);
    const poleL = chest.clone().addScaledVector(right, -0.6).addScaledVector(down, 0.7);
    ik2(B.rArm, B.rFore, B.rHand, rT, poleR);
    ik2(B.lArm, B.lFore, B.lHand, lT, poleL);
    // wrists follow the gun
    const gunFwd = new T.Vector3(0, 0, 1).applyQuaternion(gm.getWorldQuaternion(new T.Quaternion()));
    const rDir = gunFwd.clone().addScaledVector(right, -0.6).addScaledVector(down, 0.3).normalize();
    pointBone(B.rHand, B.rHand.children[0] || B.rHand, B.rHand.getWorldPosition(new T.Vector3()).addScaledVector(rDir, 0.1));
    const lDir = right.clone().multiplyScalar(-1).addScaledVector(gunFwd, 0.6).addScaledVector(down, 0.2).normalize();
    pointBone(B.lHand, B.lHand.children[0] || B.lHand, B.lHand.getWorldPosition(new T.Vector3()).addScaledVector(lDir, 0.1));
  } else if (posture === 'sit') {
    // hands on the steering wheel
    const wheel = chest.clone().addScaledVector(fwd, 0.45).addScaledVector(UP, -0.1);
    const lT = wheel.clone().addScaledVector(right, -0.17), rT = wheel.clone().addScaledVector(right, 0.17);
    const down = new T.Vector3(0, -1, 0);
    ik2(B.rArm, B.rFore, B.rHand, rT, chest.clone().addScaledVector(right, 0.6).addScaledVector(down, 0.6));
    ik2(B.lArm, B.lFore, B.lHand, lT, chest.clone().addScaledVector(right, -0.6).addScaledVector(down, 0.6));
  } else if (e.healT > 0) {
    const tgt = chest.clone().addScaledVector(fwd, 0.28).addScaledVector(UP, -0.12);
    const down = new T.Vector3(0, -1, 0);
    ik2(B.rArm, B.rFore, B.rHand, tgt.clone().addScaledVector(right, 0.05), chest.clone().addScaledVector(right, 0.6).addScaledVector(down, 0.6));
    ik2(B.lArm, B.lFore, B.lHand, tgt.clone().addScaledVector(right, -0.05), chest.clone().addScaledVector(right, -0.6).addScaledVector(down, 0.6));
  } else if (e.punchT > 0) {
    const tgt = chest.clone().addScaledVector(fwd, 0.62).addScaledVector(UP, 0.12).addScaledVector(right, 0.1);
    ik2(B.rArm, B.rFore, B.rHand, tgt, chest.clone().addScaledVector(right, 0.6).addScaledVector(UP, -0.5));
  }
};
