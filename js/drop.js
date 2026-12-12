'use strict';
// Awal pertandingan: pesawat terbang melintasi pulau, semua pemain terjun bebas lalu membuka parasut.
// Status per pemain: e.drop = 'plane' | 'fall' | 'chute' | null (sudah mendarat).
const PLANE_ALT = 150, PLANE_SPD = 42, FALL_VZ = 42, CHUTE_VZ = 5.5, CHUTE_AT = 55;
let drop = null, planeMesh = null;
const chutePool = [];
function chuteMesh() {
  const g = new T.Group();
  const cols = [0xc9a45a, 0x8a9a6a, 0xd8d2c0];
  const can = new T.Mesh(new T.SphereGeometry(2.6, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.42),
    new T.MeshStandardMaterial({ color: pick(cols), roughness: 0.9, side: T.DoubleSide }));
  can.scale.set(1.25, 0.55, 0.9); can.position.y = 4.2; can.castShadow = true; g.add(can);
  const pts = [];
  for (const [x, z] of [[-2.6, -1.6], [2.6, -1.6], [-2.6, 1.6], [2.6, 1.6], [0, -2.1], [0, 2.1]]) { pts.push(new T.Vector3(x * 1.05, 4.4, z * 0.85), new T.Vector3(x > 0 ? 0.25 : x < 0 ? -0.25 : 0, 1.5, 0)); }
  g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x2a2a2a })));
  scene.add(g);
  return g;
}
function startDrop() {
  if (!planeMesh) { planeMesh = buildPlane(); scene.add(planeMesh); }
  const a = rand(0, Math.PI * 2);
  const cx = WORLD / 2 + rand(-90, 90), cy = WORLD / 2 + rand(-90, 90);
  const half = WORLD * 0.85;
  const dx = Math.cos(a), dy = Math.sin(a);
  drop = { ax: cx - dx * half, ay: cy - dy * half, dx, dy, len: half * 2, s: 0, active: true, done: false };
  planeMesh.visible = true;
  for (const e of entities) {
    e.drop = 'plane'; e.vx = 0; e.vy = 0; e.jv = 0; e.dropV = 0;
    e.mesh.rotation.order = 'YXZ';
    if (!e.isPlayer) {
      // pick a landing spot near the flight line and jump when the plane passes it
      let tx, ty, tries = 0;
      do {
        const s = rand(0.18, 0.82) * drop.len, off = rand(-110, 110) * (Math.random() < 0.6 ? 0.6 : 1);
        tx = drop.ax + dx * s - dy * off; ty = drop.ay + dy * s + dx * off;
      } while ((tx < 15 || ty < 15 || tx > WORLD - 15 || ty > WORLD - 15 || islandD(tx, ty) < 15 || !circleFree(tx, ty, 1)) && tries++ < 40);
      e.dropTarget = { x: clamp(tx, 15, WORLD - 15), y: clamp(ty, 15, WORLD - 15) };
      const proj = (e.dropTarget.x - drop.ax) * dx + (e.dropTarget.y - drop.ay) * dy;
      e.dropAt = clamp(proj - rand(20, 60), drop.len * 0.12, drop.len * 0.9);
    }
  }
  placeInPlane();
  initDropAudio();
}
function planePos() { return { x: drop.ax + drop.dx * drop.s, y: drop.ay + drop.dy * drop.s }; }
function placeInPlane() {
  const p = planePos();
  const x = clamp(p.x, 2, WORLD - 2), y = clamp(p.y, 2, WORLD - 2);
  for (const e of entities) if (e.drop === 'plane') { e.x = x; e.y = y; e.jy = PLANE_ALT - 2 - hAt(x, y); }
}
const inMap = (x, y, m) => x > 0 && y > 0 && x < WORLD && y < WORLD && islandD(x, y) > m;
function dropJump(e) {
  if (!drop || e.drop !== 'plane') return;
  const p = planePos();
  if (!inMap(p.x, p.y, 8)) { if (e.isPlayer) announce('Tunggu sampai pesawat di atas pulau'); return; }
  e.drop = 'fall';
  e.vx = drop.dx * PLANE_SPD * 0.5; e.vy = drop.dy * PLANE_SPD * 0.5;
  if (e.isPlayer) { announce('Terjun! Parasut terbuka otomatis'); sfx('door'); }
}
function openChute(e) {
  if (e.drop !== 'fall') return;
  e.drop = 'chute';
  if (e.isPlayer) sfx('door');
}
const dropping = (e) => !!(e && e.drop);
function playerDropInput() {
  let fwd = 0, side = 0;
  if (keys.KeyW || keys.ArrowUp) fwd += 1;
  if (keys.KeyS || keys.ArrowDown) fwd -= 1;
  if (keys.KeyD || keys.ArrowRight) side += 1;
  if (keys.KeyA || keys.ArrowLeft) side -= 1;
  if (touch.move) {
    const dx = touch.move.x - touch.move.ox, dy = touch.move.y - touch.move.oy;
    if (Math.hypot(dx, dy) > 8) { side = clamp(dx / 55, -1, 1); fwd = clamp(-dy / 55, -1, 1); }
  }
  const fx = Math.cos(player.angle), fy = Math.sin(player.angle);
  return { x: fx * fwd - fy * side, y: fy * fwd + fx * side, fwd };
}
function updateDrop(dt) {
  if (!drop || drop.done) return;
  if (drop.active) {
    drop.s += PLANE_SPD * dt;
    placeInPlane();
    for (const e of entities) if (e.drop === 'plane' && !e.isPlayer && drop.s >= e.dropAt) dropJump(e);
    // everyone still inside jumps at the end of the island
    const p = planePos();
    if (drop.s > drop.len * 0.5 && !inMap(p.x, p.y, 25)) {
      for (const e of entities) if (e.drop === 'plane') { e.x = clamp(p.x, 30, WORLD - 30); e.y = clamp(p.y, 30, WORLD - 30); dropJump(e); }
    }
    if (drop.s > drop.len + 200) { drop.active = false; planeMesh.visible = false; }
    planeMesh.position.set(p.x, PLANE_ALT + 1.5, p.y);
    planeMesh.rotation.set(Math.sin(gameTime * 0.7) * 0.02, -Math.atan2(drop.dy, drop.dx), 0);
    for (const pr of planeMesh.userData.props) pr.rotation.x += dt * 40;
  }
  let airborne = 0;
  for (const e of entities) {
    if (e.drop !== 'fall' && e.drop !== 'chute') continue;
    airborne++;
    const g = hAt(clamp(e.x, 0, WORLD), clamp(e.y, 0, WORLD));
    const fall = e.drop === 'fall';
    let wx = 0, wy = 0, maxH = fall ? 17 : 8;
    if (e.isPlayer) {
      const inp = playerDropInput();
      wx = inp.x; wy = inp.y;
      if (fall && inp.fwd > 0.3) maxH = 22;
    } else if (e.dropTarget) {
      const tx = e.dropTarget.x - e.x, ty = e.dropTarget.y - e.y, d = Math.hypot(tx, ty);
      if (d > 2) { wx = tx / d; wy = ty / d; }
      e.angle = Math.atan2(wy || Math.sin(e.angle), wx || Math.cos(e.angle));
    }
    const k = Math.min(1, dt * (fall ? 1.6 : 2.2));
    e.vx += (wx * maxH - e.vx) * k; e.vy += (wy * maxH - e.vy) * k;
    e.x = clamp(e.x + e.vx * dt, 6, WORLD - 6); e.y = clamp(e.y + e.vy * dt, 6, WORLD - 6);
    { const j0 = e.jy, g1 = hAt(e.x, e.y); collide(e); e.jy = j0 + g1 - hAt(e.x, e.y); }
    const vz = fall ? FALL_VZ : CHUTE_VZ;
    e.dropV += (vz - e.dropV) * Math.min(1, dt * (fall ? 1.5 : 2.5));
    e.jy -= e.dropV * dt;
    const g2 = hAt(e.x, e.y);
    e.jy += g - g2; // keep absolute altitude while moving over hills
    if (fall && e.jy < CHUTE_AT) openChute(e);
    const floor = supportTop(e.x, e.y, g2 + e.jy + 0.3) - g2;
    if (e.jy <= floor) { e.jy = floor; land(e); }
  }
  if (!drop.active && airborne === 0) drop.done = true;
  updateDropAudio();
}
function land(e) {
  e.drop = null; e.jv = 0; e.vx = 0; e.vy = 0; e.dropTarget = null; e.landT = gameTime; e.mesh.rotation.x = 0; e.dropTilt = 0; e.air = 0;
  // landed on a roof, tower, rail deck...: stay there; only move out if stuck inside something solid
  { const j0 = e.jy, g1 = hAt(e.x, e.y); collide(e); e.jy = j0 + g1 - hAt(e.x, e.y); }
  if (blocked3(e.x, e.y, gH(e) + 1)) {
    e.jy = 0;
    for (let r = 1; r < 30; r += 1) {
      let ok = false;
      for (let a = 0; a < 12; a++) {
        const x = e.x + Math.cos(a / 12 * Math.PI * 2) * r, y = e.y + Math.sin(a / 12 * Math.PI * 2) * r;
        if (inMap(x, y, 4) && circleFree(x, y, 0.6)) { e.x = x; e.y = y; ok = true; break; }
      }
      if (ok) break;
    }
  }
  if (e.isPlayer) { footstep(e); announce('Mendarat! Cari senjata'); }
}
// zone timer waits until the plane has left and everyone landed
const dropBusy = () => !!(drop && !drop.done && (drop.active || entities.some((e) => e.drop === 'fall' || e.drop === 'chute')));

// visuals: freefall body tilt + parachute canopies near the camera
function syncDropVisuals(e, dt) {
  if (e.drop === 'plane') { e.mesh.visible = false; return; }
  const tilt = e.drop === 'fall' ? 1.15 : 0;
  e.dropTilt = (e.dropTilt || 0) + (tilt - (e.dropTilt || 0)) * Math.min(1, dt * 4);
  e.mesh.rotation.x = e.dropTilt;
  if (e.drop === 'chute' && e.mesh.visible) {
    if (!e.chute) e.chute = chutePool.pop() || chuteMesh();
    e.chute.visible = true;
    e.chute.position.set(e.x, gH(e), e.y);
    e.chute.rotation.y = Math.PI / 2 - e.angle;
    e.chute.rotation.z = clamp(-(e.vx * Math.sin(e.angle) - e.vy * Math.cos(e.angle)) * 0.03, -0.25, 0.25);
  } else if (e.chute) { e.chute.visible = false; chutePool.push(e.chute); e.chute = null; }
}
function endDrop() {
  if (planeMesh) planeMesh.visible = false;
  for (const c of scene.children.filter((o) => o.isGroup && chutePool.includes(o))) c.visible = false;
  if (entities) for (const e of entities) { if (e.chute) { e.chute.visible = false; chutePool.push(e.chute); e.chute = null; } e.drop = null; }
  drop = null;
  stopDropAudio();
}

// sound: plane engines + wind while falling
let dropSnd = null;
function initDropAudio() {
  stopDropAudio();
  if (!actx || muted) return;
  const out = AOUT || actx.destination;
  const eng = actx.createGain(); eng.gain.value = 0; eng.connect(out);
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.connect(eng);
  const oscs = [62, 63.5, 124].map((f) => { const o = actx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); return o; });
  const wind = actx.createGain(); wind.gain.value = 0; wind.connect(out);
  const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.7; bp.connect(wind);
  const ns = actx.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true; ns.connect(bp); ns.start();
  dropSnd = { eng, wind, bp, oscs, ns };
}
function updateDropAudio() {
  if (!dropSnd) return;
  const t = actx.currentTime;
  let engV = 0;
  if (drop && drop.active) {
    const p = planePos();
    const d = Math.hypot(p.x - camera.position.x, PLANE_ALT - camera.position.y, p.y - camera.position.z);
    engV = player.drop === 'plane' ? 0.22 : clamp(0.25 - d / 1400, 0, 0.2);
  }
  dropSnd.eng.gain.setTargetAtTime(engV, t, 0.3);
  const windV = player.drop === 'fall' ? 0.3 : player.drop === 'chute' ? 0.06 : 0;
  dropSnd.wind.gain.setTargetAtTime(windV, t, 0.25);
  dropSnd.bp.frequency.setTargetAtTime(player.drop === 'fall' ? 900 : 400, t, 0.4);
  if (drop && drop.done) stopDropAudio();
}
function stopDropAudio() {
  if (!dropSnd) return;
  const s = dropSnd; dropSnd = null;
  try { s.eng.gain.setTargetAtTime(0, actx.currentTime, 0.2); s.wind.gain.setTargetAtTime(0, actx.currentTime, 0.2); } catch (e) {}
  setTimeout(() => { try { s.oscs.forEach((o) => o.stop()); s.ns.stop(); } catch (e) {} }, 800);
}

// HUD: hint, altitude, flight path on the maps
function drawDropHUD() {
  if (!drop || !player || !player.alive || !player.drop) return;
  const small = Math.min(W, H) < 500;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let msg = '';
  if (player.drop === 'plane') {
    const p = planePos();
    msg = inMap(p.x, p.y, 8) ? (isTouch ? 'Ketuk TERJUN untuk melompat dari pesawat' : 'Tekan F atau Spasi untuk terjun') : 'Pesawat menuju pulau...';
  } else if (player.drop === 'fall') msg = isTouch ? 'Arahkan dengan joystick · ketuk PARASUT untuk membuka' : 'Arahkan dengan WASD · F / Spasi buka parasut';
  else msg = 'Arahkan parasut ke tempat mendarat';
  ctx.font = `600 ${small ? 13 : 16}px system-ui, sans-serif`;
  const w = ctx.measureText(msg).width + 28, y = H * (small ? 0.4 : 0.36);
  ctx.fillStyle = 'rgba(12,16,24,0.6)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - w / 2, y - 17, w, 34, 10) : ctx.rect(W / 2 - w / 2, y - 17, w, 34); ctx.fill();
  ctx.fillStyle = '#ffe2a8'; ctx.fillText(msg, W / 2, y);
  // altitude
  const alt = Math.max(0, Math.round(player.jy));
  const bh = small ? 80 : 140, ax = small ? 34 : W - 80, ay = small ? H * 0.47 : H * 0.5;
  ctx.fillStyle = 'rgba(12,16,24,0.55)'; ctx.fillRect(ax - 16, ay - bh / 2, 32, bh);
  ctx.fillStyle = '#ffc65a'; const hh = clamp(alt / PLANE_ALT, 0, 1) * (bh - 10); ctx.fillRect(ax - 4, ay + bh / 2 - 5 - hh, 8, hh);
  ctx.fillStyle = '#fff'; ctx.font = `700 ${small ? 11 : 13}px system-ui, sans-serif`; ctx.fillText(alt + ' m', ax, ay - bh / 2 - 10);
  ctx.textAlign = 'left';
}
function drawDropPath(x0, y0, s) {
  if (!drop || !drop.active) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,230,160,0.85)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(x0 + drop.ax * s, y0 + drop.ay * s); ctx.lineTo(x0 + (drop.ax + drop.dx * drop.len) * s, y0 + (drop.ay + drop.dy * drop.len) * s); ctx.stroke();
  ctx.setLineDash([]);
  const p = planePos();
  ctx.translate(x0 + p.x * s, y0 + p.y * s); ctx.rotate(Math.atan2(drop.dy, drop.dx));
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -5); ctx.lineTo(-3, 0); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
}
