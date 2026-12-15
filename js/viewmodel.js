'use strict';
// ---------- first-person viewmodel: the held gun with gloved hands, attached to the camera ----------
// In first person the full body is hidden from the camera (it stays on layer 1, which only the sun's shadow
// camera renders, so the player still casts a shadow) and this rig is drawn instead: hip position low right,
// sights centred when aiming, with walk bob, look sway, recoil kick, reload dip, sprint carry and weapon raise.
const VM = { group: new T.Group(), gun: null, key: '', bob: 0, kick: 0, lastKick: -1, ads: 0, sx: 0, sy: 0, lastYaw: 0, lastPitch: 0, raise: 1, sightY: 0.09, muzzleZ: 0.5, flash: null, flashT: 0, bodyHidden: false };
VM.group.visible = false;
scene.add(camera);
camera.add(VM.group);
sun.shadow.camera.layers.enable(1);
const VM_GLOVE = std({ color: 0x23262b, roughness: 0.75 });
const VM_SLEEVE = std({ color: 0x4a5240, roughness: 0.9 });
const VM_FLASH = new T.SpriteMaterial({ map: flashMat.map, color: 0xffd27a, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending });

function vmLimb(mat, r0, r1, a, b) {
  const len = a.distanceTo(b);
  const m = new T.Mesh(new T.CylinderGeometry(r1, r0, len, 10), mat);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}
function vmHand(mat, x, y, z, rx) {
  const h = new T.Group();
  const palm = new T.Mesh(new T.BoxGeometry(0.05, 0.085, 0.09), mat); h.add(palm);
  const fing = new T.Mesh(new T.BoxGeometry(0.052, 0.03, 0.08), mat); fing.position.set(0.0, -0.045, 0.02); h.add(fing);
  const thumb = new T.Mesh(new T.BoxGeometry(0.022, 0.022, 0.06), mat); thumb.position.set(-0.03, 0.02, 0.03); h.add(thumb);
  h.position.set(x, y, z); h.rotation.x = rx || 0;
  return h;
}
function buildViewGun(id, scope, skin) {
  const g = buildGun(id, scope, skin);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const box = new T.Box3().setFromObject(g);
  const pistol = id === 'p9';
  // hands: right on the pistol grip, left under the handguard (or wrapped round the right on a pistol)
  const rH = vmHand(VM_GLOVE, 0, -0.05, -0.01, 0.35); g.add(rH);
  const lz = pistol ? 0.0 : id === 'smg' ? 0.2 : id === 'sg' ? 0.36 : 0.3;
  const lH = vmHand(VM_GLOVE, pistol ? -0.03 : 0, pistol ? -0.055 : -0.012, lz, pistol ? 0.35 : -0.2); lH.rotation.z = pistol ? 0.3 : 0.15; g.add(lH);
  const sleeve = VM_SLEEVE;
  g.add(vmLimb(VM_GLOVE, 0.03, 0.032, new T.Vector3(0.01, -0.08, -0.05), new T.Vector3(0.035, -0.16, -0.2)));
  g.add(vmLimb(sleeve, 0.04, 0.05, new T.Vector3(0.035, -0.15, -0.18), new T.Vector3(0.09, -0.3, -0.5)));
  const le = new T.Vector3(pistol ? -0.04 : -0.02, -0.04, lz - 0.03);
  g.add(vmLimb(VM_GLOVE, 0.03, 0.032, le, new T.Vector3(-0.07, -0.11, lz - 0.17)));
  g.add(vmLimb(sleeve, 0.04, 0.05, new T.Vector3(-0.065, -0.1, lz - 0.15), new T.Vector3(-0.2, -0.28, lz - 0.45)));
  const fl = new T.Sprite(VM_FLASH); fl.scale.set(0.16, 0.16, 1); fl.position.set(0, (g.userData.topY || 0.05) * 0.5, g.userData.muzzleZ + 0.05); fl.visible = false; fl.renderOrder = 10; g.add(fl);
  VM.flash = fl;
  VM.sightY = box.max.y - (scope ? 0.03 : 0.012);
  VM.muzzleZ = g.userData.muzzleZ;
  return g;
}
function setBodyHidden(on) {
  if (VM.bodyHidden === on || !player || !player.mesh) return;
  VM.bodyHidden = on;
  player.mesh.traverse((o) => { if (on) o.layers.set(1); else o.layers.set(0); });
}
function vmFlash() { if (VM.flash) { VM.flashT = 0.045; VM.flash.visible = true; VM.flash.material.rotation = Math.random() * 6.28; } }
const _vmE = new T.Euler();
function updateViewModel(dt) {
  const w = player && curWeapon(player);
  const show = state === 'play' && fpMode && player.alive && !!w && !(player.ads && player.scope >= 2) && !player.vehicle && !player.zip && !player.seat;
  setBodyHidden(state === 'play' && fpMode && player.alive && !(player.ads && player.scope >= 2));
  VM.group.visible = show;
  if (VM.flashT > 0) { VM.flashT -= dt; if (VM.flashT <= 0 && VM.flash) VM.flash.visible = false; }
  if (!show) { VM.lastYaw = player ? player.angle : 0; VM.lastPitch = pitch; return; }
  const skin = profile.gunSkin || 0, key = w.id + ':' + (player.scope || 0) + ':' + skin;
  if (key !== VM.key) {
    if (VM.gun) VM.group.remove(VM.gun);
    VM.gun = buildViewGun(w.id, player.scope, skin); VM.group.add(VM.gun);
    if (VM.key.split(':')[0] !== w.id) VM.raise = 1;
    VM.key = key;
  }
  const g = VM.gun, k1 = (r) => 1 - Math.exp(-dt * r);
  VM.ads += ((player.ads ? 1 : 0) - VM.ads) * k1(16);
  VM.raise += (0 - VM.raise) * k1(7);
  // recoil
  if (player.kickAt !== VM.lastKick && player.kickAt > gameTime - 0.1) { VM.lastKick = player.kickAt; VM.kick = Math.min(1.4, VM.kick + (player.kickAmp || 0.6)); vmFlash(); }
  VM.kick += (0 - VM.kick) * k1(15);
  // look sway: the gun lags behind the view a little
  const dy = angDiff(VM.lastYaw, player.angle), dp = pitch - VM.lastPitch;
  VM.lastYaw = player.angle; VM.lastPitch = pitch;
  VM.sx += (clamp(dy * 1.6, -0.06, 0.06) - VM.sx) * k1(10);
  VM.sy += (clamp(-dp * 1.6, -0.05, 0.05) - VM.sy) * k1(10);
  // walk / run bob
  const spd = player.spd || 0, moving = spd > 0.3;
  VM.bob += dt * (moving ? 3 + spd * 1.3 : 1.2);
  const bobA = (moving ? Math.min(1, spd / 5) : 0.15) * (1 - VM.ads * 0.85);
  const sprint = player.sprinting && moving && !player.ads ? 1 : 0;
  VM.sprint = (VM.sprint || 0) + (sprint - (VM.sprint || 0)) * k1(9);
  const busy = player.reloadT > 0 ? 1 : player.healT > 0 ? 2 : 0;
  VM.busy = (VM.busy || 0) + ((busy ? 1 : 0) - (VM.busy || 0)) * k1(9);
  const hip = { x: 0.16, y: -0.19, z: -0.44 }, aim = { x: 0, y: -VM.sightY, z: w.id === 'p9' ? -0.38 : -0.44 };
  const a = VM.ads;
  let x = lerp(hip.x, aim.x, a) + Math.sin(VM.bob) * 0.008 * bobA + VM.sx * 0.5;
  let y = lerp(hip.y, aim.y, a) - Math.abs(Math.cos(VM.bob)) * 0.01 * bobA + VM.sy * 0.4 - VM.raise * 0.2 - VM.sprint * 0.05 - VM.busy * (busy === 2 ? 0.22 : 0.07);
  let z = lerp(hip.z, aim.z, a) + VM.kick * (0.035 + a * 0.01);
  g.position.set(x, y, z);
  // gun faces -Z (camera forward); small inward yaw at the hip, recoil lifts the muzzle
  _vmE.set(-VM.kick * 0.07 + VM.sy * 0.6 + VM.busy * 0.35 + VM.raise * 0.5, Math.PI + (1 - a) * 0.035 + VM.sprint * 0.75 + VM.sx * 0.8, (1 - a) * 0.05 + VM.busy * 0.55 + VM.sprint * 0.25, 'YXZ');
  g.rotation.copy(_vmE);
}
