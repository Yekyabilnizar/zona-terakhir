'use strict';
// Rasa menembak: recoil halus (naik cepat, turun pelan), bantuan bidik, crosshair, tanda kena, angka damage.
let rcPend = 0, rcYawPend = 0, rcBack = 0, rcShots = 0, rcLast = 0;
let aimSlow = 1, crossOnEnemy = false, killMark = 0, lookFrameDx = 0;
let dmgNums = [];

function addRecoil(kick) {
  rcPend += kick;
  rcBack += kick * 0.75;
  rcYawPend += kick * 0.3 * (Math.sin(rcShots * 0.85) * 0.8 + rand(-0.35, 0.35));
  rcShots = Math.min(rcShots + 1, 30);
  rcLast = gameTime;
  camShake = Math.min(0.018, camShake + kick * 0.25);
}
function resetAimFeel() { rcPend = rcYawPend = rcBack = 0; rcShots = 0; aimSlow = 1; crossOnEnemy = false; killMark = 0; dmgNums = []; }
// pulling the mouse/finger down already fights the recoil: don't recover twice
function recoilManualPull(dPitch) { if (dPitch < 0) rcBack = Math.max(0, rcBack + dPitch); }

function updateAimFeel(dt, firing) {
  // recoil: apply the kick over a few frames, then recover most of it when the trigger is released
  const a = rcPend * Math.min(1, dt * 28), y = rcYawPend * Math.min(1, dt * 22);
  pitch = clamp(pitch + a, -1.3, 1.1); rcPend -= a;
  player.angle += y; rcYawPend -= y;
  if (gameTime - rcLast > 0.12 && rcBack > 0) {
    const r = Math.min(rcBack, dt * (0.25 + rcBack * 6));
    pitch -= r; rcBack -= r;
  }
  if (gameTime - rcLast > 0.25) rcShots = Math.max(0, rcShots - dt * 30);
  // scoped breathing sway (calmer when crouched or prone)
  if (player.ads && player.scope >= 2 && !player.vehicle) {
    const calm = player.posture === 'prone' ? 0.25 : player.posture === 'crouch' ? 0.5 : 1, amp = 0.00045 * calm * (player.scope / 4);
    pitch = clamp(pitch + Math.sin(gameTime * 1.3) * amp, -1.3, 1.1); player.angle += Math.cos(gameTime * 0.9) * amp * 0.8;
  }
  aimAssist(dt, firing);
}

function aimAssist(dt, firing) {
  aimSlow = 1; crossOnEnemy = false;
  const w = curWeapon(player);
  if (!w || player.vehicle || player.drop) { lookFrameDx = 0; return; }
  const D = WEAPONS[w.id];
  const level = opts.aim || 'off';
  const cx = camera.position.x, cy = camera.position.z, ch = camera.position.y;
  let best = null, bestA = 1e9, bYaw = 0, bPit = 0, bDist = 0;
  const maxD = Math.min(D.range, 170);
  for (const e of entities) {
    if (!e.alive || e === player || e.drop) continue;
    const ex = e.x, ey = e.y, eh = gH(e) + bodyTop(e) * 0.72;
    const dx = ex - cx, dy = ey - cy, dh = eh - ch, hd = Math.hypot(dx, dy);
    if (hd > maxD || hd < 1) continue;
    const yawE = angDiff(player.angle, Math.atan2(dy, dx)), pitE = Math.atan2(dh, hd) - pitch;
    const ang = Math.hypot(yawE, pitE);
    if (ang > 0.25 || ang >= bestA) continue;
    if (!los(cx, cy, ch, ex, ey, eh)) continue;
    best = e; bestA = ang; bYaw = yawE; bPit = pitE; bDist = hd;
  }
  // the player is swiping away from the target: no friction and no pull, the turn goes where the finger says
  const swipe = lookFrameDx; lookFrameDx = 0;
  if (best && Math.abs(swipe) > 1.5 && Math.sign(swipe) !== Math.sign(bYaw)) { crossOnEnemy = bestA < Math.atan2(0.45, bDist) * 1.2; return; }
  if (!best) return;
  const bodyAng = Math.atan2(0.45, bDist);
  crossOnEnemy = bestA < bodyAng * 1.2;
  if (level === 'off') return;
  const high = level === 'high';
  const engaged = firing || player.ads || (isTouch && touch.look);
  const cone = (high ? 0.11 : 0.06) * (player.ads ? 0.6 : 1) + bodyAng;
  if (bestA > cone) return;
  // friction: slower look while the crosshair is on a target
  if (bestA < bodyAng * 2.2) aimSlow = high ? 0.55 : 0.75;
  if (!engaged) return;
  const k = 1 - Math.exp(-(high ? 6 : 3) * (firing ? 1 : 0.6) * dt);
  player.angle += bYaw * k;
  pitch = clamp(pitch + bPit * k * 0.85, -1.3, 1.1);
}

function addDmgNum(x, y, h, v, head) {
  dmgNums.push({ x, y, h, v: Math.max(1, Math.round(v)), head, t: 0.9 });
  if (dmgNums.length > 14) dmgNums.shift();
}
function playerKilledSomeone() {
  killMark = 0.7;
  if (!actx || muted) return;
  const t = actx.currentTime;
  for (const [f, d] of [[880, 0], [1320, 0.07]]) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(AOUT || actx.destination);
    g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.09, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.22);
    o.start(t + d); o.stop(t + d + 0.25);
  }
}
const _pv = new THREE.Vector3();
let _hudT = 0;
function drawAimHud() {
  const now = performance.now(), dt = Math.min(0.05, _hudT ? (now - _hudT) / 1000 : 0.016); _hudT = now;
  const w = curWeapon(player);
  const cxs = W / 2, cys = H / 2;
  const line = (x0, y0, x1, y1) => { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
  // crosshair: four lines + dot, dark outline so it reads on bright and dark backgrounds
  if (!fpMode && !player.vehicle && !player.drop) {
    const D = w ? WEAPONS[w.id] : null;
    const spread = D ? D.spread * (player.ads ? 0.3 : 1) * (player.moving ? 1.7 : 1) * (player.posture === 'prone' ? 0.45 : player.posture === 'crouch' ? 0.75 : 1) : 0.02;
    const gap = 4 + spread * (H / 2) / Math.tan((camera.fov * Math.PI) / 360) * 1.2 + Math.min(10, rcShots * 0.8);
    const L = 7;
    const col = crossOnEnemy ? '#ff8f7f' : '#ffffff';
    const path = () => {
      ctx.beginPath();
      line(cxs - gap - L, cys, cxs - gap, cys); line(cxs + gap, cys, cxs + gap + L, cys);
      line(cxs, cys + gap, cxs, cys + gap + L);
      if (!D || D.kind !== 'shotgun') line(cxs, cys - gap - L, cxs, cys - gap);
    };
    ctx.lineCap = 'round';
    path(); ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 3.6; ctx.stroke();
    path(); ctx.strokeStyle = col; ctx.lineWidth = 1.7; ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; circle(cxs, cys, 2.4); ctx.fill();
    ctx.fillStyle = col; circle(cxs, cys, 1.3); ctx.fill();
  }
  // hit marker (white), headshot (red), kill (big red X)
  if (hitMarker > 0 || killMark > 0) {
    const kill = killMark > 0, head = hitMarker > 0.16;
    const s = kill ? 9 + (0.7 - killMark) * 10 : 6, o = kill ? 17 + (0.7 - killMark) * 8 : 13;
    const path = () => { ctx.beginPath(); line(cxs - o, cys - o, cxs - s, cys - s); line(cxs + o, cys - o, cxs + s, cys - s); line(cxs - o, cys + o, cxs - s, cys + s); line(cxs + o, cys + o, cxs + s, cys + s); };
    ctx.globalAlpha = kill ? clamp(killMark / 0.3, 0, 1) : 1;
    path(); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = kill ? 6 : 4.5; ctx.stroke();
    path(); ctx.strokeStyle = kill || head ? '#ff4d3d' : '#ffffff'; ctx.lineWidth = kill ? 3.5 : 2.4; ctx.stroke();
    ctx.globalAlpha = 1;
  }
  killMark = Math.max(0, killMark - dt);
  // floating damage numbers
  ctx.textAlign = 'center';
  for (const n of dmgNums) {
    n.t -= dt;
    if (n.t <= 0) continue;
    _pv.set(n.x, n.h, n.y).project(camera);
    if (_pv.z > 1) continue;
    const sx = (_pv.x + 1) / 2 * W, sy = (1 - _pv.y) / 2 * H - (0.9 - n.t) * 36;
    ctx.globalAlpha = clamp(n.t / 0.4, 0, 1);
    ctx.font = `800 ${n.head ? 18 : 14}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(n.v, sx + 1, sy + 1);
    ctx.fillStyle = n.head ? '#ff6b5a' : '#ffffff'; ctx.fillText(n.v, sx, sy);
  }
  ctx.globalAlpha = 1;
  dmgNums = dmgNums.filter((n) => n.t > 0);
}
