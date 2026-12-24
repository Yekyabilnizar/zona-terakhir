'use strict';
// ---------- kamera, loop utama, input ----------

const keys = {};
const mouse = { down: false, firedThisPress: false, rightDownT: 0 };
let adsHold = false, adsToggle = false;
let isTouch = false, pointerLocked = false, lockFailed = false;
const touch = { move: null, look: null, fire: false, sprint: false, ads: false, gas: false, brake: false, left: false, right: false };

function camForward() {
  return { x: Math.cos(pitch) * Math.cos(player.angle), y: Math.cos(pitch) * Math.sin(player.angle), h: Math.sin(pitch) };
}
// march from the camera along the view ray to find what the crosshair points at
function aimPoint() {
  const f = camForward();
  const cx = camera.position.x, cy = camera.position.z, ch = camera.position.y;
  const startD = fpMode ? 0.4 : Math.hypot(cx - player.x, cy - player.y, ch - (gH(player) + eyeH(player))) + 0.5;
  const maxD = 700;
  let step = 0.35;
  for (let d = startD; d < maxD; d += step) {
    if (d > 60) step = 0.8;
    const x = cx + f.x * d, y = cy + f.y * d, h = ch + f.h * d;
    if (x < 0 || y < 0 || x > WORLD || y > WORLD) return { x, y, h };
    if (blocked3(x, y, h) || bulletHitsCar(x, y, h, player)) return { x, y, h };
    for (const e of entities) {
      if (!e.alive || e === player || e.vehicle) continue;
      if (hitTest(e, x, y, h)) return { x, y, h };
    }
  }
  return { x: cx + f.x * maxD, y: cy + f.y * maxD, h: ch + f.h * maxD };
}
function updatePlayer(dt) {
  const p = player;
  p.pitch = pitch;
  if (p.seat) { p.ads = false; p.moving = false; p.spd = 0; if (keys.Space) standFromSeat(p); return; }   // sitting on a train seat: just look around
  if (p.vehicle) {
    p.ads = false;
    // camera slowly swings back behind the car while driving
    const c = p.vehicle;
    if (Math.abs(c.speed) > 1.5 && performance.now() - lastLookT > 700) {
      p.angle += angDiff(p.angle, c.angle) * Math.min(1, dt * 3.5);
      pitch += (-0.12 - pitch) * Math.min(1, dt * 2);
    }
    return;
  }
  let fwd = 0, side = 0;
  if (keys.KeyW || keys.ArrowUp) fwd += 1;
  if (keys.KeyS || keys.ArrowDown) fwd -= 1;
  if (keys.KeyD || keys.ArrowRight) side += 1;
  if (keys.KeyA || keys.ArrowLeft) side -= 1;
  let stickRun = false;
  if (touch.move) {
    const dx = touch.move.x - touch.move.ox, dy = touch.move.y - touch.move.oy;
    if (Math.hypot(dx, dy) > 8) { side = clamp(dx / 55, -1, 1); fwd = clamp(-dy / 55, -1, 1); stickRun = dy < -75; }
  }
  const fx = Math.cos(p.angle), fy = Math.sin(p.angle);
  const mx = fx * fwd - fy * side, my = fy * fwd + fx * side;
  const firing = mouse.down || touch.fire;
  p.ads = (adsHold || adsToggle || touch.ads) && p.healT <= 0 && !!curWeapon(p);
  if (!p.ads) adsToggle = adsToggle && !!curWeapon(p);
  p.wantSprint = (keys.ShiftLeft || keys.ShiftRight || touch.sprint || stickRun) && !firing && fwd > 0.3;
  if (p.wantSprint && p.posture === 'crouch') setPosture(p, 'stand');
  move(p, mx, my, dt);
  const w = curWeapon(p);
  if (firing) {
    if (!w) { if (!mouse.firedThisPress || touch.fire) { punch(p); mouse.firedThisPress = true; } }
    else if (canShoot(p) && (w.auto || !mouse.firedThisPress)) {
      if (w.mag <= 0) { startReload(p); mouse.firedThisPress = true; }
      else {
        const a = aimPoint();
        if (tryShoot(p, a.x, a.y, a.h)) mouse.firedThisPress = true;
      }
    }
  }
  updateAimFeel(dt, firing);
}

// ---------- camera ----------
function focusEntity() {
  if (player.alive) return player;
  if (spectate && spectate.alive) return spectate;
  const alive = entities.filter((e) => e.alive);
  spectate = alive.length ? alive[0] : null;
  return spectate || player;
}
const tmpV = new T.Vector3();
const camSmooth = { x: 0, y: 0, h: 0, init: false };
function updateCamera(dt) {
  const f = focusEntity();
  const isMe = f === player && player.alive;
  const yaw = f.angle;
  const pit = isMe ? pitch : -0.12;
  const ads = isMe && player.ads;
  const inCar = isMe && player.vehicle;
  fpMode = isMe && !inCar && !player.drop && ((ads && player.scope >= 1) || fppView);
  let targetFov = 72;
  if (ads) targetFov = player.scope >= 1 ? SCOPE_FOV[player.scope] : (fpMode ? 55 : 52);
  if (inCar) targetFov = 75;
  if (isMe && player.zip) targetFov = 80;
  curFov += (targetFov - curFov) * Math.min(1, dt * 14);
  if (Math.abs(camera.fov - curFov) > 0.01) { camera.fov = curFov; camera.updateProjectionMatrix(); }
  const fx = Math.cos(pit) * Math.cos(yaw), fy = Math.cos(pit) * Math.sin(yaw), fh = Math.sin(pit);
  const rx = -Math.sin(yaw), ry = Math.cos(yaw);
  let px, py, ph;
  if (fpMode) {
    const eh = gH(f) + eyeH(f) + 0.03;
    const fwdOff = f.posture === 'prone' ? 0.55 : 0.12;
    px = f.x + Math.cos(yaw) * fwdOff; py = f.y + Math.sin(yaw) * fwdOff; ph = eh;
  } else {
    let headX = f.x, headY = f.y, headH = gH(f) + eyeH(f) + 0.1;
    let dist = ads ? 1.6 : 3.2, sideOff = ads ? 0.55 : 0.7, up = ads ? 0.2 : 0.35;
    if (f.posture === 'prone') { dist = 2.6; up = 0.5; }
    if (f.vehicle) { const c = f.vehicle; headX = c.x; headY = c.y; headH = hC(c, c.x, c.y) + 1.8; dist = 7.5; sideOff = 0; up = 1.4; }
    if (f.drop === 'plane' && drop) { const p = planePos(); headX = p.x; headY = p.y; headH = PLANE_ALT + 2; dist = 34; sideOff = 0; up = 7; }
    else if (f.drop) { dist = 6.5; sideOff = 0; up = 1.6; }
    // on foot: smooth only the point the camera orbits (body bob, steps, landings) and the zoom distance;
    // turning is applied at once, so aiming answers the finger/mouse with no trailing lag
    if (!f.vehicle && camSmooth.ai && !(f.drop === 'plane')) {
      const riding = f.zip || (train && f.alive && trainRiding(f));
      const ka = 1 - Math.exp(-dt * (riding ? 60 : 30)), kd = 1 - Math.exp(-dt * 12);
      headX = lerp(camSmooth.ax, headX, ka); headY = lerp(camSmooth.ay, headY, ka); headH = lerp(camSmooth.ah, headH, ka);
      dist = lerp(camSmooth.d, dist, kd); sideOff = lerp(camSmooth.so, sideOff, kd); up = lerp(camSmooth.up, up, kd);
    }
    camSmooth.ax = headX; camSmooth.ay = headY; camSmooth.ah = headH; camSmooth.d = dist; camSmooth.so = sideOff; camSmooth.up = up; camSmooth.ai = !f.vehicle;
    let t = 1;
    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const x = headX + (-fx * dist + rx * sideOff) * k, y = headY + (-fy * dist + ry * sideOff) * k, h = headH + (-fh * dist + up) * k;
      if (blocked3(x, y, h) || h < hAt(x, y) + 0.25) { t = Math.max(0.12, (i - 1.5) / steps); break; }
    }
    // a wall in the way pulls the camera in at once; it eases back out when the view is clear again
    if (camSmooth.ai && camSmooth.t !== undefined && t > camSmooth.t) t = lerp(camSmooth.t, t, 1 - Math.exp(-dt * 8));
    camSmooth.t = t;
    px = headX + (-fx * dist + rx * sideOff) * t;
    py = headY + (-fy * dist + ry * sideOff) * t;
    ph = Math.max(hAt(px, py) + 0.3, headH + (-fh * dist + up) * t);
  }
  // smooth camera position (third person only) so movement doesn't feel rigid
  if (fpMode) camSmooth.ai = false;
  if (!fpMode && camSmooth.init && f.vehicle) {
    const k = 1 - Math.exp(-dt * 10);
    px = lerp(camSmooth.x, px, k); py = lerp(camSmooth.y, py, k); ph = lerp(camSmooth.h, ph, k);
  }
  camSmooth.x = px; camSmooth.y = py; camSmooth.h = ph; camSmooth.init = true;
  const sh = camShake;
  camera.position.set(px + rand(-sh, sh), ph + rand(-sh, sh), py + rand(-sh, sh));
  tmpV.set(camera.position.x + fx * 10, camera.position.y + fh * 10, camera.position.z + fy * 10);
  camera.lookAt(tmpV);
  skyDome.position.copy(camera.position);
  const sg = hAt(f.x, f.y);
  sun.position.set(f.x + SUN_OFF.x, sg + SUN_OFF.y, f.y + SUN_OFF.z);
  sun.target.position.set(f.x, sg, f.y);
  const fk = clamp(1 - (camera.position.y - 30) / 260, 0.3, 1);
  scene.fog.density = 0.0026 * fk * WX.dens;
  // on phones, stop drawing what the fog has already hidden (at 950 m the fog is ~99% opaque)
  const far = MOBILE && fk > 0.85 ? 950 : 1400;
  if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); skyDome.scale.setScalar(far < 1100 ? 0.8 : 1); }
}
const LOOT_VIEW = MOBILE ? { low: 45, mid: 60 } : {};
const LOOT_SHADOW = 14;   // small items only cast a shadow this close (metres); further away it is a speck
const viewFr = new T.Frustum(), viewM = new T.Matrix4(), viewS = new T.Sphere();
function syncScene(dt) {
  const cx = camera.position.x, cy = camera.position.z;
  camera.updateMatrixWorld(); viewFr.setFromProjectionMatrix(viewM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  if (entities) for (const e of entities) {
    const u = e.mesh.userData;
    const far = d2(e.x, e.y, cx, cy) > 260 * 260;
    if (!e.alive) { e.deadT += dt; if (e.deadT > 12) { e.mesh.visible = false; continue; } }
    e.mesh.visible = !far;
    if (far) { releaseChute(e); continue; }
    e.mesh.position.set(e.x, gH(e), e.y);
    // skinned soldiers are drawn without culling (their bind-pose bounds are wrong), so skip the ones behind the
    // camera here: saves their vertex skinning and the IK pose. Near ones stay, their shadow can fall into view.
    if (e !== player && !e.drop && !e.chute && d2(e.x, e.y, cx, cy) > 30 * 30) {
      viewS.center.copy(e.mesh.position); viewS.center.y += 1; viewS.radius = 2.5;
      if (!viewFr.intersectsSphere(viewS)) { e.mesh.visible = false; continue; }
    }
    // bots turn their body smoothly; the player follows the camera directly
    if (e.visYaw === undefined) e.visYaw = e.angle;
    e.visYaw += angDiff(e.visYaw, e.vehicle ? e.vehicle.angle : e.seat && e.seatYaw !== undefined ? e.seatYaw : e.angle) * (e === player ? 1 : Math.min(1, dt * 12));
    e.mesh.rotation.y = Math.PI / 2 - e.visYaw;
    if (!e.alive) e.spd = 0;
    syncGunModel(u, e);
    poseHuman(u, e, dt);
    u.head.visible = !(e === player && fpMode);
    if (e.drop || e.dropTilt || e.chute) syncDropVisuals(e, dt);
    if (e === player && fpMode && player.ads && player.scope >= 2) e.mesh.visible = false;
  }
  const lootD = LOOT_VIEW[opts.gfx] || 75;
  for (const l of loot) {
    const d = d2(l.x, l.y, cx, cy), near = d < LOOT_SHADOW * LOOT_SHADOW;
    l.mesh.visible = d < lootD * lootD;
    if (near !== !!l.shade) { l.shade = near; l.mesh.traverse((o) => { if (o.isMesh) o.castShadow = near; }); }
  }
  syncCars();
  zoneWall.scale.set(Math.max(zone.r, 0.01), 1, Math.max(zone.r, 0.01));
  zoneWall.position.x = zone.x; zoneWall.position.z = zone.y; zoneWall.material.uniforms.t.value = gameTime;
  nextRing.visible = zone.stage !== 'done';
  nextRing.scale.set(Math.max(zone.toR, 0.01), 1, Math.max(zone.toR, 0.01));
  nextRing.position.x = zone.toX; nextRing.position.z = zone.toY;
  syncFx();
}

// zone visuals
// soft blue curtain that fades out upwards (no hard band across the sky)
const zoneWall = new T.Mesh(new T.CylinderGeometry(1, 1, 120, 160, 1, true),
  new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false, fog: false,
    uniforms: { col: { value: new T.Color(0x4a7dff) }, t: { value: 0 } },
    vertexShader: 'varying float vY; varying vec2 vUv; void main(){ vY = position.y / 120.0 + 0.5; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 col; uniform float t; varying float vY; varying vec2 vUv; void main(){ float a = pow(1.0 - clamp(vY, 0.0, 1.0), 3.0) * 0.38; a *= 0.8 + 0.2 * sin(vUv.x * 900.0 + vY * 40.0 - t * 2.0); gl_FragColor = vec4(col, a); }' }));
zoneWall.position.y = 59;
scene.add(zoneWall);
// next safe zone: thin white wall that is visible over hills
const nextRing = new T.Mesh(new T.CylinderGeometry(1, 1, 60, 160, 1, true),
  new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: T.DoubleSide, depthWrite: false, fog: false }));
nextRing.position.y = 28;
scene.add(nextRing);

// ---------- game flow ----------
let worldLook = null, gfxSlow = false, matchNo = 0;   // graphics the meshes were made for; the match ran slowly; number of this match (late timers check it)
function newWorld() {
  clearLoot();
  clearNades();
  bullets = []; particles = []; feed = []; announces = []; shotPings = [];
  // the island never changes, so it is made once; only the grass depends on the graphics setting
  if (!HM) { generateMap(); buildNav(); }
  if (worldLook !== opts.gfx) { buildWorldMeshes(); worldLook = opts.gfx; }
  spawnMapLoot();
  spawnCars();
  initTrain();
}
// compile every material the match can show now (with all distant pieces visible), instead of
// stalling for a shader compile the first time a building or prop comes into view while playing
function warmShaders() {
  try {
    for (const e of worldCull) e.o.visible = true;
    if (entities) for (const e of entities) e.mesh.visible = true;
    renderer.compile(scene, camera);
  } catch (err) { console.warn(err); }
}
function startGame() {
  lastTraining = false; training = null; $('#trainBox').classList.add('hidden'); $('#againBtn').textContent = 'MAIN LAGI';
  MUSIC.stop();
  initAudio();
  if (actx && actx.state === 'suspended') actx.resume();
  if (isTouch) goLandscape();
  diff = Object.assign({}, DIFFS[selectedDiff]); diff.bots = Math.round(diff.bots * MODE.botMul);
  const name = ($('#nameInput').value || 'Pemain').trim().slice(0, 14) || 'Pemain';
  try { localStorage.setItem('zt_name', name); } catch (e) {}
  stopEngine();
  endDrop();
  if (gfxSlow) lowerGfx();
  gfxSlow = false; matchNo++;
  fpsLog.n = fpsLog.sum = fpsLog.low = 0;
  newWorld();
  spawnAll(name);
  initZone();
  startDrop();
  setWeather(pickWeather());
  resetAimFeel();
  gameTime = 0; spectate = null; hitMarker = 0; playerRank = 0; pitch = -0.06; recoilKick = 0; dmgFlash = 0;
  adsToggle = adsHold = false; mapOpen = false; toggleBag(false); camSmooth.init = false; camSmooth.ai = false;
  touch.fire = touch.sprint = touch.ads = false; touch.move = touch.look = null; lookQ.x = lookQ.y = 0;
  warmShaders();
  coachReset();
  document.querySelectorAll('#touchUI .t').forEach((x) => x.classList.remove('on'));
  state = 'play';
  $('#menu').classList.add('hidden');
  $('#lobby').classList.add('hidden');
  $('#end').classList.add('hidden');
  closeOptions();
  $('#touchUI').classList.toggle('hidden', !isTouch);
  announce(`${entities.length} pemain naik pesawat. Pilih tempat terjun!`);
  if (WX !== WEATHER.siang) announce('Cuaca: ' + WX.name);
  requestLock();
}
function showEnd(win) {
  if (state !== 'play') return;
  state = win ? 'won' : 'lost';
  const rank = win ? 1 : playerRank;
  const xp = recordMatch(win, rank, player.kills);
  const coins = profileAfterMatch({ win, rank, kills: player.kills, heads: player.heads, heals: player.healsUsed, drive: player.driveDist, time: gameTime - (player.landT || 0) });
  const fin = missionsAfterMatch({ win, rank, kills: player.kills, heads: player.heads, heals: player.healsUsed, drive: player.driveDist, loot: player.lootCount, time: gameTime - (player.landT || 0) });
  const mins = Math.floor(gameTime / 60), secs = Math.floor(gameTime % 60).toString().padStart(2, '0');
  $('#endTitle').textContent = win ? 'JUARA #1!' : `PERINGKAT #${playerRank}`;
  $('#endTitle').style.color = win ? '#f2c14e' : '#ff7a6b';
  $('#endStats').innerHTML = (win ? 'Kamu yang terakhir bertahan di pulau.' : 'Kamu tersingkir. Coba lagi!') +
    `<div class="endGrid"><div><b>#${rank}</b><span>Peringkat</span></div><div><b>${player.kills}</b><span>Eliminasi</span></div><div><b>${player.heads}</b><span>Headshot</span></div><div><b>${mins}:${secs}</b><span>Waktu</span></div></div>` +
    `<div class="endXp">+${xp + fin.reduce((a, q) => a + q.xp, 0)} XP · +${coins + fin.reduce((a, q) => a + q.coins, 0)} koin</div>` +
    (fin.length ? `<div class="endMs">${fin.map((q) => `<div>✔ Misi selesai: ${q.text} <em>+${q.xp} XP</em></div>`).join('')}</div>` : '');
  $('#end').classList.remove('hidden');
  $('#touchUI').classList.add('hidden');
  touch.move = touch.look = null; touch.fire = false;
  mouse.down = false; adsHold = adsToggle = false;
  stopEngine();
  if (document.exitPointerLock && pointerLocked) document.exitPointerLock();
}
function update(dt) {
  gameTime += dt;
  sndBudget = Math.max(0, sndBudget - dt * 40);
  if (!dropBusy() && !training) updateZone(dt * MODE.zoneSpeed);
  updateTraining(dt);
  navStep(2); navBudget = 3;
  updateDrop(dt);
  updateTrain(dt);
  syncZipTrolley();
  updateDetails(dt);
  if (player.vehicle) player.driveDist += Math.abs(player.vehicle.speed || 0) * dt;
  for (const l of loot) if (l.cool > 0) l.cool -= dt;
  if (player.alive && state === 'play' && !player.drop) updatePlayer(dt);
  for (const e of entities) {
    if (e.dummy) continue;
    if (!e.alive && !e.drop && !e.vehicle) { verticalMove(e, dt); continue; }   // bodies fall to the ground / stay on their floor
    if (!e.alive || e.drop || e.dummy) continue;
    if (!e.isPlayer) updateBot(e, dt);
    updateEntity(e, dt);
  }
  updateCars(dt);
  updateEngine(dt);
  updateBullets(dt);
  updateNades(dt);
  updateParticles(dt);
  for (const f of feed) f.t -= dt;
  for (const p of shotPings) p.t -= dt;
  if (shotPings.length) shotPings = shotPings.filter((p) => p.t > 0);
  for (const a of announces) a.t -= dt;
  announces = announces.filter((a) => a.t > 0);
  hitMarker -= dt; dmgFlash = Math.max(0, dmgFlash - dt);
  camShake *= 0.85;
}

// ---------- main loop ----------
let last = performance.now();
let menuT = 0;
// adaptive resolution: if the phone can't hold ~40 fps, lower the render scale a little (and raise it again when it's easy)
let perfAcc = 0, perfN = 0, shadowTick = 0, perfGood = 0, perfSlow = 0, perfDropT = -99, scaleCap = 1;
function adaptPerf(raw) {
  if (state !== 'play' || raw > 0.25) return;
  perfAcc += raw; perfN++;
  if (perfN < 60) return;
  const avg = perfAcc / perfN; perfAcc = 0; perfN = 0;
  // every change of render scale reallocates the frame buffers (a visible hitch), so change rarely:
  // drop when it is clearly slow, climb back only after several good checks, and if climbing made it slow
  // again, stay at the lower level for the rest of the match (no up-down-up stutter)
  const floor = MOBILE ? 0.65 : opts.gfx === 'low' ? 0.75 : 0.85, now = performance.now() / 1000;
  let ns = autoScale;
  // still under about 26 fps for ~10 checks at the lowest resolution: this phone needs a lighter setting next match
  if (avg > 0.038 && autoScale <= floor + 0.01) { if (++perfSlow >= 10) gfxSlow = true; } else if (perfSlow) perfSlow--;
  if (avg > 0.031 && autoScale > floor) {
    if (now - perfDropT < 12 && autoScale >= scaleCap) scaleCap = Math.max(floor, autoScale - 0.1);
    ns = Math.max(floor, autoScale - (avg > 0.045 ? 0.15 : 0.1)); perfGood = 0; perfDropT = now;
  } else if (avg < 0.020 && autoScale < scaleCap) {
    if (++perfGood >= 4) { ns = Math.min(scaleCap, autoScale + 0.1); perfGood = 0; perfDropT = now; }
  } else perfGood = 0;
  if (Math.abs(ns - autoScale) > 1e-3) { autoScale = ns; resize(); }
}
// on-screen FPS meter (Options > Tampilkan FPS): frames per second, slowest frame, render scale and draw calls
const fpsM = { t: 0, n: 0, worst: 0 };
function fpsMeter(raw) {
  const box = $('#fpsBox'), on = opts.fps && (state === 'play' || state === 'lobby');
  if (box.classList.contains('hidden') === on) box.classList.toggle('hidden', !on);
  if ((!on && state !== 'play') || raw > 1) return;
  fpsM.t += raw; fpsM.n++; fpsM.worst = Math.max(fpsM.worst, raw);
  if (fpsM.t < 0.5) return;
  const fps = Math.round(fpsM.n / fpsM.t);
  if (state === 'play' && !matchPaused()) fpsNote(fps);
  if (!on) { fpsM.t = 0; fpsM.n = 0; fpsM.worst = 0; return; }
  const c = fps >= 50 ? '#7fd36a' : fps >= 30 ? '#f2c14e' : '#e64a3a';
  box.innerHTML = `<b style="color:${c}">${fps} FPS</b> · ${Math.round(fpsM.worst * 1000)} ms · ${renderer.getPixelRatio().toFixed(2)}× · ${renderer.info.render.calls} dc`;
  fpsM.t = 0; fpsM.n = 0; fpsM.worst = 0;
}
function loop(now) {
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, raw);
  last = now;
  adaptPerf(raw);
  fpsMeter(raw);
  // phones: shadows are redrawn every frame (smooth); on 'Sedang', or at the lowest render scale, every other frame
  // (static shadows stay exact, moving ones trail by one frame)
  if (MOBILE && renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = (autoScale > 0.66 && opts.gfx !== 'mid') || (++shadowTick & 1) === 0 || state !== 'play';
  try {
    for (const c of clouds) { c.position.x += dt * 3; if (c.position.x > WORLD + 600) c.position.x = -600; }
    TEX.waves.offset.x = (TEX.waves.offset.x + dt * 0.012) % 1; TEX.waves.offset.y = Math.sin(now / 4000) * 0.02;
    if (state === 'lobby') {
      updateLobby(dt);
      if (rainSnd) updateWeather(0);
    } else if (state !== 'menu' && entities && matchPaused()) {
      updateCamera(0); syncScene(0);   // paused: keep drawing the frozen match behind the menu
    } else if (state !== 'menu' && entities) {
      applyTouchLook(raw > 0.1 ? 0.016 : raw);
      update(dt);
      updateCamera(dt);
      updateWorldCull();
      syncScene(dt);
      updateViewModel(dt);
      updateCoach(dt);
      updateWeather(dt);
    } else {
      menuT += dt * 0.04;
      camera.fov = 60; camera.updateProjectionMatrix();
      camera.position.set(WORLD / 2 + Math.cos(menuT) * 190, 75, WORLD / 2 + Math.sin(menuT) * 190);
      camera.lookAt(WORLD / 2, 0, WORLD / 2);
      skyDome.position.copy(camera.position);
      sun.position.set(WORLD / 2 + SUN_OFF.x, SUN_OFF.y, WORLD / 2 + SUN_OFF.z); sun.target.position.set(WORLD / 2, 0, WORLD / 2);
      if (cars) syncCars();
      if (zone) { zoneWall.visible = false; nextRing.visible = false; }
    }
    if (state !== 'menu') zoneWall.visible = true;
    if (state !== 'lobby') renderer.render(scene, camera);
    drawHUD();
    $('#tOpt').classList.toggle('hidden', state !== 'play');
    updateHtmlHud(dt);
    // the hint shows for a few seconds each time the mouse comes unlocked, then gets out of the way
    const wantHint = state === 'play' && !isTouch && !pointerLocked && player && player.alive && !bagOpen && !mapOpen;
    if (!wantHint) lockHintT = -1; else if (lockHintT < 0) lockHintT = performance.now();
    $('#lockHint').classList.toggle('hidden', !wantHint || performance.now() - lockHintT > 4000);
    $('#rotate').classList.toggle('hidden', !(isTouch && innerHeight > innerWidth));
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(loop);
}

// ---------- desktop input ----------
// mouse lock: hides the cursor so the view can turn without limit. A failed or released lock is never permanent:
// the next click (or closing the bag) asks again. Browsers refuse a new lock for about a second after Esc.
let lastLockTry = -1e9;
let lockHintT = -1;
function requestLock() {
  if (isTouch || pointerLocked || state !== 'play') return;
  const now = performance.now();
  if (now - lastLockTry < 1200) return;
  lastLockTry = now;
  try {
    const r = glCanvas.requestPointerLock && glCanvas.requestPointerLock();
    if (r && r.catch) r.catch(() => { lockFailed = true; });
  } catch (e) { lockFailed = true; }
  setTimeout(() => { if (!pointerLocked && state === 'play') lockFailed = true; }, 900);
}
document.addEventListener('pointerlockchange', () => { pointerLocked = document.pointerLockElement === glCanvas; if (pointerLocked) lockFailed = false; else { mouse.down = false; adsHold = false; } });
document.addEventListener('pointerlockerror', () => { lockFailed = true; });
function interact() {
  if (!player.alive) return;
  if (player.vehicle) { exitVehicle(player); return; }
  if (player.seat) { standFromSeat(player); return; }
  if (player.zip) { stopZip(player); return; }
  { const ts = trainSeatNear(player); if (ts) { sitOnSeat(player, ts); return; } }
  const zn = zipNear(player);
  if (zn) { startZip(player, zn); return; }
  const c = nearestCar(player, 5);
  const items = nearbyLoot(player, 2.4).filter((l) => l.type === 'weapon' || !lootWanted(player, l));
  if (c && (!items.length || d2(player.x, player.y, c.x, c.y) < d2(player.x, player.y, items[0].x, items[0].y))) { enterVehicle(player, c); return; }
  if (items.length) playerTake(items[0]);
}
function useHeal(id) { if (player.alive) startHeal(player, id); }
function toggleFireMode() {
  const w = curWeapon(player);
  if (!w || !WEAPONS[w.id].auto) return;
  w.auto = !w.auto;
  announce(w.auto ? 'Mode tembak: otomatis' : 'Mode tembak: tunggal');
}
addEventListener('keydown', (e) => {
  if (e.code === 'Tab') e.preventDefault();
  keys[e.code] = true;
  if (state !== 'play' || !player || e.repeat) return;
  if (e.code === 'KeyM') mapOpen = !mapOpen;
  if (e.code === 'Escape') { mapOpen = false; toggleBag(false); }
  if (!player.alive) return;
  if (player.drop) {
    if (e.code === 'KeyF' || e.code === 'Space') { if (player.drop === 'plane') dropJump(player); else openChute(player); e.preventDefault(); }
    return;
  }
  switch (e.code) {
    case 'KeyR': startReload(player); break;
    case 'KeyF': interact(); break;
    case 'KeyC': setPosture(player, player.posture === 'crouch' ? 'stand' : 'crouch'); break;
    case 'KeyZ': setPosture(player, player.posture === 'prone' ? 'stand' : 'prone'); break;
    case 'Space': if (!player.vehicle) jump(player); break;
    case 'KeyB': toggleFireMode(); break;
    case 'KeyG': nadeHold(); break;
    case 'KeyH': nadeSwap(); break;
    case 'Digit1': switchSlot(player, 0); break;
    case 'Digit2': switchSlot(player, 1); break;
    case 'Digit3': switchSlot(player, 2); break;
    case 'KeyX': switchSlot(player, -1); break;
    case 'Digit7': useHeal('bandage'); break;
    case 'Digit8': useHeal('fak'); break;
    case 'Digit9': useHeal('medkit'); break;
    case 'Digit0': useHeal('drink'); break;
    case 'Tab': toggleBag(); break;
    case 'KeyV': fppView = !fppView; break;
    case 'KeyN': muted = !muted; if (muted) stopEngine(); break;
  }
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'KeyG') nadeRelease(); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; adsHold = false; });
const SENS = 0.0022;
let lastLookT = 0;
// touch drags arrive at their own rate (60-240 Hz, uneven per frame); collect them and turn the camera once per frame,
// spreading the movement over ~2 frames so turning stays smooth instead of jumping in steps
const lookQ = { x: 0, y: 0 };
function applyTouchLook(dt) {
  if (!lookQ.x && !lookQ.y) return;
  const k = Math.min(1, 1 - Math.exp(-dt * 40)), dx = Math.abs(lookQ.x) < 0.3 ? lookQ.x : lookQ.x * k, dy = Math.abs(lookQ.y) < 0.3 ? lookQ.y : lookQ.y * k;
  lookQ.x -= dx; lookQ.y -= dy;
  look(dx, dy, 1.7);
}
function look(dx, dy, mul) {
  if (state !== 'play' || !player || !player.alive || bagOpen) return;
  if (Math.abs(dx) > 1) lastLookT = performance.now();
  lookFrameDx += dx * mul;
  const zoomMul = curFov / 72 * opts.sens * (player.ads ? opts.ads : 1) * aimSlow;
  player.angle += dx * SENS * mul * zoomMul;
  pitch = clamp(pitch - dy * SENS * mul * zoomMul, -1.3, 1.1);
  recoilManualPull(-dy * SENS * mul * zoomMul);
}
glCanvas.addEventListener('mousemove', (e) => {
  if (isTouch) return;
  if (pointerLocked || lockFailed) look(e.movementX, e.movementY, 1);
});
glCanvas.addEventListener('mousedown', (e) => {
  if (isTouch || state !== 'play') return;
  if (mapOpen) { mapOpen = false; return; }
  if (!pointerLocked) { const first = !lockFailed; requestLock(); if (first) return; }   // fallback while the browser refuses: aim with the visible cursor, keep asking
  if (e.button === 0) { mouse.down = true; mouse.firedThisPress = false; }
  if (e.button === 2) { adsHold = true; mouse.rightDownT = performance.now(); }
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) { mouse.down = false; mouse.firedThisPress = false; }
  if (e.button === 2 && adsHold) {
    adsHold = false;
    if (performance.now() - mouse.rightDownT < 250) adsToggle = !adsToggle;
    else adsToggle = false;
  }
});
glCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
glCanvas.addEventListener('wheel', (e) => {
  if (state !== 'play' || !player.alive) return;
  const order = [0, 1, 2].filter((s) => player.weapons[s]);
  if (!order.length) return;
  let i = order.indexOf(player.slot);
  i = (i + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length;
  switchSlot(player, order[i]);
}, { passive: true });
document.querySelectorAll('#slots .slot').forEach((el) => {
  const act = (ev) => { ev.preventDefault(); ev.stopPropagation(); if (player && player.alive) switchSlot(player, +el.dataset.slot); };
  el.addEventListener('mousedown', act);
  el.addEventListener('touchstart', act, { passive: false });
});
$('#bagClose').addEventListener('click', () => toggleBag(false));

// ---------- touch input ----------
function enableTouch() {
  if (isTouch) return;
  isTouch = true;
  document.body.classList.add('touch');
  if (state === 'play') $('#touchUI').classList.remove('hidden');
}
function goLandscape() {
  const el = document.documentElement;
  try {
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen ? el.webkitRequestFullscreen() : null;
    const lock = () => { try { const r = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (r && r.catch) r.catch(() => {}); } catch (e) {} };
    if (p && p.then) p.then(lock).catch(lock); else lock();
  } catch (e) {}
}
function inMinimap(x, y) { const m = Math.min(W, H) < 500 ? 120 : 175; return x > W - m - 10 && y < m + 10; }
glCanvas.addEventListener('touchstart', (e) => {
  enableTouch();
  e.preventDefault();
  if (state !== 'play') return;
  for (const t of e.changedTouches) {
    if (mapOpen) { mapOpen = false; continue; }
    if (inMinimap(t.clientX, t.clientY)) { mapOpen = true; continue; }
    if (t.clientX < W * 0.4 && t.clientY > H * 0.3 && !touch.move) touch.move = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY };
    else if (!touch.look) touch.look = { id: t.identifier, x: t.clientX, y: t.clientY };
  }
}, { passive: false });
glCanvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (touch.move && touch.move.id === t.identifier) { touch.move.x = t.clientX; touch.move.y = t.clientY; }
    if (touch.look && touch.look.id === t.identifier) {
      lookQ.x += t.clientX - touch.look.x; lookQ.y += t.clientY - touch.look.y;
      touch.look.x = t.clientX; touch.look.y = t.clientY;
    }
  }
}, { passive: false });
function touchEnd(e) {
  for (const t of e.changedTouches) {
    if (touch.move && touch.move.id === t.identifier) touch.move = null;
    if (touch.look && touch.look.id === t.identifier) touch.look = null;
  }
}
glCanvas.addEventListener('touchend', touchEnd);
glCanvas.addEventListener('touchcancel', touchEnd);
for (const btn of document.querySelectorAll('#touchUI .t')) {
  const act = btn.dataset.act;
  const drag = { id: null, x: 0, y: 0 };
  btn.addEventListener('touchstart', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (editing) return;
    if (state !== 'play' || !player.alive) return;
    const t = e.changedTouches[0]; drag.id = t.identifier; drag.x = t.clientX; drag.y = t.clientY;
    switch (act) {
      case 'fire': touch.fire = true; mouse.firedThisPress = false; break;
      case 'aim': touch.ads = !touch.ads; btn.classList.toggle('on', touch.ads); break;
      case 'jump': jump(player); break;
      case 'drop': if (player.drop === 'plane') dropJump(player); else openChute(player); break;
      case 'crouch': setPosture(player, player.posture === 'crouch' ? 'stand' : 'crouch'); break;
      case 'prone': setPosture(player, player.posture === 'prone' ? 'stand' : 'prone'); break;
      case 'reload': startReload(player); break;
      case 'heal': { const h = bestHeal(player) || Object.keys(HEALS).find((k) => canHeal(player, k)); if (h) startHeal(player, h); else announce('Tidak ada obat yang bisa dipakai'); break; }
      case 'nade': nadeHold(); break;
      case 'sprint': touch.sprint = !touch.sprint; btn.classList.toggle('on', touch.sprint); break;
      case 'bag': toggleBag(); break;
      case 'view': fppView = !fppView; btn.classList.toggle('on', fppView); break;
      case 'car': interactCar(); break;
      case 'gas': touch.gas = true; btn.classList.add('on'); break;
      case 'brake': touch.brake = true; btn.classList.add('on'); break;
      case 'left': touch.left = true; btn.classList.add('on'); break;
      case 'right': touch.right = true; btn.classList.add('on'); break;
    }
  }, { passive: false });
  if (act === 'gas' || act === 'brake' || act === 'left' || act === 'right') {
    const stop = () => { touch[act] = false; btn.classList.remove('on'); };
    btn.addEventListener('touchend', stop);
    btn.addEventListener('touchcancel', stop);
  }
  if (act === 'nade') { btn.addEventListener('touchend', nadeRelease); btn.addEventListener('touchcancel', () => { nadeAim.on = false; }); }
  if (act === 'fire' || act === 'nade') {   // sliding the finger on these buttons turns the view
    btn.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        if (t.identifier !== drag.id) continue;
        lookQ.x += t.clientX - drag.x; lookQ.y += t.clientY - drag.y;
        drag.x = t.clientX; drag.y = t.clientY;
      }
    }, { passive: false });
    const stop = () => { if (act === 'fire') { touch.fire = false; mouse.firedThisPress = false; } };
    btn.addEventListener('touchend', stop);
    btn.addEventListener('touchcancel', stop);
  }
}
function interactCar() {
  if (player.seat) { standFromSeat(player); return; }
  { const ts = !player.vehicle && trainSeatNear(player); if (ts) { sitOnSeat(player, ts); return; } }
  if (player.zip) { stopZip(player); return; }
  if (!player.vehicle) { const zn = zipNear(player); if (zn) { startZip(player, zn); return; } }
  if (player.vehicle) exitVehicle(player);
  else { const c = nearestCar(player, 5); if (c) enterVehicle(player, c); }
}
if (MOBILE) enableTouch();

// ---------- menu ----------
for (const b of document.querySelectorAll('.diff:not(.modeSeg) button')) {
  b.addEventListener('click', () => {
    document.querySelectorAll('.diff:not(.modeSeg) button').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    selectedDiff = b.dataset.diff;
  });
}
try { $('#nameInput').value = localStorage.getItem('zt_name') || 'Pemain'; } catch (e) {}
$('#startBtn').addEventListener('click', () => playMatch());
$('#againBtn').addEventListener('click', () => (lastTraining ? playTraining() : playMatch()));
$('#menuBtn').addEventListener('click', enterLobby);

// world behind the menu
newWorld();
zone = { x: WORLD / 2, y: WORLD / 2, r: WORLD * 0.72, toX: WORLD / 2, toY: WORLD / 2, toR: WORLD * 0.36, stage: 'wait', t: 0 };
requestAnimationFrame(loop);
