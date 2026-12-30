'use strict';
// ---------- karakter realistis: model 3D bertekstur dengan kerangka (rig) ----------
// Model: Soldier.glb dari contoh three.js (karakter Mixamo, animasi Idle/Walk/Run).
// Animasi dasar dimainkan AnimationMixer; jongkok, tiarap, bidik, pegang senjata, isi peluru,
// duduk di mobil dan mati dibuat di atasnya dengan IK (inverse kinematics) pada tulang.

let RIG = null;           // { scene, clips }
const RED_TINTS = [0xd24b3e, 0xc23b30, 0xd85a46, 0xb9473a, 0xe0604c].map((c) => new T.Color(c));
const RIG_TINTS = [0x8e9aa8, 0x9aa6b2, 0xa8b09c, 0xbab0a0, 0x8f9aa8, 0xa4aab0, 0x9ca692].map((c) => new T.Color(c));   // graphite, urban blue-grey, sage, sand...
const _buildHumanProc = buildHuman, _poseHumanProc = poseHuman;
// uniform schemes: the soldier texture's armour plates, cloth and stripe colours are repainted per scheme
// (plate, cloth, accent, unlock level). The black undersuit and metal fittings are kept.
const UNIFORMS = [
  { name: 'Urban',   plate: 0x8a919a, cloth: 0x3d434c, acc: 0x35d6ff, lvl: 1 },
  { name: 'Hutan',   plate: 0x707c55, cloth: 0x3a4630, acc: 0xd8b040, lvl: 1 },
  { name: 'Gurun',   plate: 0xb09c7a, cloth: 0x6e6248, acc: 0xb8402e, lvl: 2 },
  { name: 'Malam',   plate: 0x343c4a, cloth: 0x20252d, acc: 0x5fe4ff, lvl: 3 },
  { name: 'Arktik',  plate: 0xdde3e8, cloth: 0x8a95a2, acc: 0x2e6fd8, lvl: 5 },
  { name: 'Rimba',   plate: 0x4f6a48, cloth: 0x2c3a26, acc: 0xff8a2a, lvl: 7 },
  { name: 'Baja',    plate: 0x5d646d, cloth: 0x2a2d32, acc: 0xff3b3b, lvl: 9 },
  { name: 'Emas',    plate: 0xc9a24a, cloth: 0x2a2620, acc: 0xffe08a, lvl: 12 },
  { name: 'Samudra', plate: 0x3f6f9a, cloth: 0x1e2f45, acc: 0x7fe3ff, lvl: 14 },
  { name: 'Lava',    plate: 0x7a2f24, cloth: 0x231512, acc: 0xff6a1f, lvl: 17 },
  { name: 'Zamrud',  plate: 0x2f8a63, cloth: 0x16281f, acc: 0x9bffca, lvl: 21 },
  { name: 'Nusantara', plate: 0xd9dcdf, cloth: 0x8e1f1f, acc: 0xff4040, lvl: 25 },
  { name: 'Legenda', plate: 0x43367a, cloth: 0x17142b, acc: 0xc9a7ff, lvl: 32 },
];
const BOT_UNIFORMS = [0, 1, 2, 3, 5, 6];
const uniTex = {};
function uniformTex(map, k) {
  if (uniTex[k]) return uniTex[k];
  const img = map.image, w = img.width, h = img.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c2 = cv.getContext('2d', { willReadFrequently: true }); c2.drawImage(img, 0, 0);
  const id = c2.getImageData(0, 0, w, h), d = id.data, U = UNIFORMS[k];
  const P = new T.Color(U.plate), C = new T.Color(U.cloth), A = new T.Color(U.acc);
  // work in sRGB bytes; reference brightness of the original plate / cloth / stripe paint
  const pr = [P.r * 255, P.g * 255, P.b * 255].map((v) => v), cr = [C.r * 255, C.g * 255, C.b * 255], ar = [A.r * 255, A.g * 255, A.b * 255];
  const lin = (v) => v; // colours above were given in sRGB hex: T.Color keeps them as-is in r158 legacy mode
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], L = 0.3 * r + 0.59 * g + 0.11 * b;
    let tgt = null, ref = 1, wgt = 0;
    if (r > 110 && g < r * 0.55 && b < r * 0.55) { tgt = ar; ref = 150; wgt = Math.min(1, (r - g) / 80); }              // red stripe
    else if (r > 70 && r > b + 25 && g > b && r >= g) { tgt = pr; ref = 205; wgt = Math.min(1, (r - b - 25) / 30); }   // tan armour
    else if (g >= r * 0.92 && g > b + 8 && L > 35 && L < 140) { tgt = cr; ref = 85; wgt = Math.min(1, (g - b - 8) / 18); } // olive cloth
    if (!tgt) continue;
    const s2 = L / ref;
    d[i] = lin(r + (Math.min(255, tgt[0] * s2) - r) * wgt);
    d[i + 1] = lin(g + (Math.min(255, tgt[1] * s2) - g) * wgt);
    d[i + 2] = lin(b + (Math.min(255, tgt[2] * s2) - b) * wgt);
  }
  c2.putImageData(id, 0, 0);
  const t = new T.CanvasTexture(cv);
  t.flipY = map.flipY; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = map.anisotropy;
  if (map.colorSpace !== undefined) t.colorSpace = map.colorSpace; if (map.encoding !== undefined) t.encoding = map.encoding;
  return uniTex[k] = t;
}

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

// ---------- modern tactical gear on the bones: helmet with a lit visor band, plate carrier, slim pack, knee pads ----------
// Built once per slot in bone space (metres; x = the character's left, y = up the bone, z = forward) and shared.
let GEAR = null;
const GEAR_ACC = { player: new T.MeshBasicMaterial({ color: 0x35d6ff }), bot: new T.MeshBasicMaterial({ color: 0xff5a3c }) };
function gearSlots() {
  if (GEAR) return GEAR;
  const shell = std({ color: 0x2c3238, roughness: 0.45, metalness: 0.35 }), soft = std({ color: 0x3a4148, roughness: 0.85 }), plate = std({ color: 0x4a525b, roughness: 0.55, metalness: 0.25 });
  const lens = new T.MeshStandardMaterial({ color: 0x0b1118, roughness: 0.05, metalness: 0.9, envMap: ENV });
  const ACC = GEAR_ACC.player;
  const dome = new T.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const slot = (build) => { const g = new T.Group(); build(g); return mergeByMaterial(g); };
  GEAR = {
    head: slot((g) => {
      g.add(part(dome, shell, 0.132, 0.125, 0.145, 0, 0.1, -0.006));                       // ballistic shell
      for (const sd of [-1, 1]) {
        g.add(part(GEO.box, shell, 0.018, 0.03, 0.13, sd * 0.13, 0.1, -0.005));            // side rails
        g.add(part(GEO.cyl, soft, 0.05, 0.035, 0.05, sd * 0.118, 0.055, 0.0, 0, 0, Math.PI / 2));   // ear cups
        g.add(part(GEO.box, ACC, 0.006, 0.012, 0.05, sd * 0.14, 0.1, -0.02));              // side lights
      }
      g.add(part(GEO.box, ACC, 0.13, 0.012, 0.008, 0, 0.13, -0.148));                        // rear light band
      g.add(part(GEO.box, shell, 0.06, 0.035, 0.03, 0, 0.17, 0.13));                         // front mount
      g.add(part(GEO.box, lens, 0.17, 0.045, 0.03, 0, 0.115, 0.14, -0.15, 0, 0));           // smoked visor band
      g.add(part(GEO.box, ACC, 0.16, 0.006, 0.004, 0, 0.093, 0.153, -0.15, 0, 0));          // lit visor edge
    }),
    chest: slot((g) => {
      g.add(part(GEO.box, plate, 0.31, 0.3, 0.05, 0, -0.03, 0.135));                        // front plate
      g.add(part(GEO.box, plate, 0.31, 0.32, 0.05, 0, -0.03, -0.13));                       // back plate
      for (const sd of [-1, 1]) {
        g.add(part(GEO.box, soft, 0.04, 0.16, 0.25, sd * 0.165, -0.1, 0.0));                // side cummerbund
        g.add(part(GEO.box, soft, 0.065, 0.025, 0.27, sd * 0.1, 0.135, 0.0));               // shoulder straps
      }
      for (const x of [-0.095, 0, 0.095]) g.add(part(GEO.box, soft, 0.085, 0.1, 0.045, x, -0.1, 0.18));   // magazine pouches
      g.add(part(GEO.box, ACC, 0.27, 0.01, 0.005, 0, 0.1, 0.161));                          // lit strip across the chest
      g.add(part(GEO.box, ACC, 0.012, 0.012, 0.005, 0.1, 0.05, 0.161));                     // status light
      // slim pack on the back with two lit seams
      g.add(part(GEO.box, shell, 0.26, 0.34, 0.12, 0, -0.06, -0.215));
      for (const sd of [-1, 1]) g.add(part(GEO.box, ACC, 0.01, 0.28, 0.005, sd * 0.1, -0.06, -0.277));
    }),
    knee: slot((g) => {
      g.add(part(GEO.box, shell, 0.1, 0.11, 0.04, 0, 0.03, -0.075));
      g.add(part(GEO.box, ACC, 0.06, 0.008, 0.004, 0, 0.0, -0.097));
    }),
  };
  return GEAR;
}
function attachGear(bone, proto, acc, ws) {
  const g = new T.Group();
  for (const m of proto.children) { const c = new T.Mesh(m.geometry, m.material === GEAR_ACC.player ? acc : m.material); c.castShadow = true; g.add(c); }
  g.scale.setScalar(1 / ws);
  bone.add(g);
  return g;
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
    else {
      bodyMat = o.material; bodyMat.emissive = new T.Color(0xff2200); bodyMat.emissiveIntensity = 0;
      if (bodyMat.map && !opts.red) {
        const k = opts.uniform !== undefined ? opts.uniform : opts.isPlayerLook ? 0 : pick(BOT_UNIFORMS);
        try { bodyMat.map = uniformTex(bodyMat.map, k % UNIFORMS.length); bodyMat.color.setRGB(1, 1, 1).multiplyScalar(opts.isPlayerLook ? 1 : rand(0.9, 1)); }
        catch (er) { bodyMat.color.copy(tint); }
      } else bodyMat.color.copy(tint);
    }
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
  // gear on the bones (the bones carry the model's centimetre scale)
  const GS = gearSlots(), acc = opts.red ? GEAR_ACC.bot : GEAR_ACC.player;
  model.updateMatrixWorld(true);
  const ws = bones.head.getWorldScale(new T.Vector3()).x / sc;
  const gear = [attachGear(bones.head, GS.head, acc, ws), attachGear(bones.spine2, GS.chest, acc, ws), attachGear(bones.lLeg, GS.knee, acc, ws), attachGear(bones.rLeg, GS.knee, acc, ws)];
  const gunMount = new T.Group(); root.add(gunMount);
  const headProxy = { visible: true };
  root.userData = {
    rig: true, model, bones, mixer, act, gunMount, gun: null, gunKey: '', sc,
    mats: { shirt: bodyMat || new T.MeshStandardMaterial() },
    head: headProxy, helmet: visor || { visible: true }, hair: { visible: true }, vest: { visible: true }, pack: { visible: true },
    w: { idle: 1, walk: 0, run: 0 }, crouch: 0, prone: 0, sit: 0, dead: 0, pitch: 0, legYaw: 0, ads: 0, lowGun: 0, frameSkip: 0,
    lens: null, gear,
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
// freefall arch and canopy flight, in the body's own frame (the whole mesh is tilted face-down in freefall)
function poseSkydive(u, e, root) {
  const B = u.bones, q = root.getWorldQuaternion(new T.Quaternion());
  const bUp = new T.Vector3(0, 1, 0).applyQuaternion(q), bFwd = new T.Vector3(0, 0, 1).applyQuaternion(q);
  // "right" from the skeleton itself (left hip -> right hip), so each limb is pushed out on its own side and the legs never cross
  const bRight = B.rUp.getWorldPosition(new T.Vector3()).sub(B.lUp.getWorldPosition(new T.Vector3()));
  bRight.addScaledVector(bUp, -bRight.dot(bUp)).normalize();
  const t = gameTime + (e.x % 7), fall = e.drop === 'fall';
  const flut = fall ? Math.sin(t * 9) * 0.025 : 0;
  // body: arch the back in freefall, a slight forward slump in the harness
  _q1.setFromAxisAngle(bRight, fall ? 0.22 : -0.08); rotBoneWorld(B.spine1, _q1);
  _q1.setFromAxisAngle(bRight, fall ? 0.35 : 0.1); rotBoneWorld(B.neck, _q1);
  for (const sd of [-1, 1]) {
    const arm = sd > 0 ? B.rArm : B.lArm, fore = sd > 0 ? B.rFore : B.lFore, hand = sd > 0 ? B.rHand : B.lHand;
    const sh = arm.getWorldPosition(new T.Vector3());
    let tgt, pole;
    if (fall) {
      // the classic box position: upper arms out, forearms up beside the head
      tgt = sh.clone().addScaledVector(bRight, sd * (0.4 + flut)).addScaledVector(bUp, 0.24).addScaledVector(bFwd, 0.1);
      pole = sh.clone().addScaledVector(bRight, sd * 0.6).addScaledVector(bUp, -0.35).addScaledVector(bFwd, 0.1);
    } else {
      // hands up on the steering toggles, pulling a little on the side of the turn
      const turn = clamp(-(e.vx * Math.sin(e.angle) - e.vy * Math.cos(e.angle)) * 0.03, -0.2, 0.2) * sd;
      tgt = sh.clone().addScaledVector(bRight, sd * 0.2).addScaledVector(bUp, 0.5 - Math.max(0, turn)).addScaledVector(bFwd, 0.06);
      pole = sh.clone().addScaledVector(bRight, sd * 0.6).addScaledVector(bFwd, -0.15);
    }
    ik2(arm, fore, hand, tgt, pole);
  }
  for (const sd of [-1, 1]) {
    const up = sd > 0 ? B.rUp : B.lUp, lg = sd > 0 ? B.rLeg : B.lLeg, ft = sd > 0 ? B.rFoot : B.lFoot;
    const hip = up.getWorldPosition(new T.Vector3());
    let tgt, pole;
    if (fall) {
      // knees apart and bent, shins up behind
      tgt = hip.clone().addScaledVector(bRight, sd * (0.26 + flut)).addScaledVector(bUp, -0.5).addScaledVector(bFwd, -0.5);
      pole = hip.clone().addScaledVector(bRight, sd * 0.25).addScaledVector(bUp, -0.6).addScaledVector(bFwd, 0.5);
    } else {
      // legs hang loose, swinging a little, ready to flare
      const sw = Math.sin(t * 1.6 + sd) * 0.04;
      tgt = hip.clone().addScaledVector(bRight, sd * 0.14).addScaledVector(bUp, -0.83).addScaledVector(bFwd, 0.08 + sw);
      pole = hip.clone().addScaledVector(bRight, sd * 0.1).addScaledVector(bUp, -0.45).addScaledVector(bFwd, 1);
    }
    ik2(up, lg, ft, tgt, pole);
  }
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
  // the gear is small detail: drawn only for characters near the camera (saves draw calls on phones)
  const gearOn = dCam < 50 || state === 'lobby';
  if (u.gear && u.gearOn !== gearOn) { u.gearOn = gearOn; for (const g of u.gear) g.visible = gearOn; }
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
  // --- unarmed and standing still: feet together under the hips, legs nearly straight (the idle clip is a fighting stance) ---
  u.rest = lerp(u.rest || 0, !moving && posture === 'stand' && !curWeapon(e) && !((e.air || 0) > 0.05) && !(e.punchT > 0) ? 1 : 0, Math.min(1, adt * 6));
  if (u.rest > 0.02) {
    const L = [[B.lUp, B.lLeg, B.lFoot, -1], [B.rUp, B.rLeg, B.rFoot, 1]].map(([up, lg, ft, sd]) => {
      const f = ft.getWorldPosition(new T.Vector3()), h = up.getWorldPosition(new T.Vector3()), k0 = lg.getWorldPosition(new T.Vector3()), len = h.distanceTo(k0) + k0.distanceTo(f);
      return { up, lg, ft, f, h, len, t: h.clone().addScaledVector(right, sd * 0.035).addScaledVector(fwd, sd * 0.045 + 0.02), k: k0.clone().addScaledVector(fwd, 0.6).addScaledVector(right, sd * 0.06) };
    });
    const y = Math.min(L[0].f.y, L[1].f.y), lift = clamp(y + Math.min(L[0].len, L[1].len) * 0.992 - Math.min(L[0].h.y, L[1].h.y), 0, 0.14) * u.rest;
    m.position.y += lift; m.updateMatrixWorld(true);
    for (const q of L) { q.t.y = y; ik2(q.up, q.lg, q.ft, q.f.lerp(q.t, u.rest), q.k); }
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
  const armed = !!w && posture !== 'sit' && !e.drop;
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
  } else if (e.drop === 'fall' || e.drop === 'chute') {
    poseSkydive(u, e, root);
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
