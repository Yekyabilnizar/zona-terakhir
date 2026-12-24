'use strict';
// ---------- granat, asap, dan aksesori senjata ----------
const NADES = {
  frag:  { name: 'Granat', fuse: 3.4, max: 4, color: 0x4a5a34 },
  smoke: { name: 'Granat asap', fuse: 1.8, max: 3, color: 0x8a949c },
};
// attachments work on every gun the owner carries, like scopes do
const ATTS = {
  supp: { name: 'Peredam', txt: 'tembakan tidak terdengar jauh' },
  grip: { name: 'Gagang depan', txt: 'senjata lebih stabil' },
  mag:  { name: 'Magasin besar', txt: 'isi peluru 40% lebih banyak' },
};
const magOf = (e, D) => (e.atts && e.atts.mag ? Math.round(D.mag * 1.4) : D.mag);

// ---------- throwing ----------
let nades = [], smokes = [];
const nadeAim = { on: false, id: 'frag' };
function clearNades() {
  for (const n of nades) scene.remove(n.mesh);
  for (const s of smokes) for (const p of s.puffs) scene.remove(p);
  nades = []; smokes = []; nadeAim.on = false; nadeAim.id = 'frag'; arcLine.visible = false;
}
const nadeModels = {};
function nadeModel(id) {
  if (!nadeModels[id]) {
    const g = new T.Group(), m = std({ color: NADES[id].color, roughness: 0.6, metalness: 0.3 });
    g.add(id === 'frag' ? part(GEO.sphere, m, 0.055, 0.065, 0.055, 0, 0.065, 0) : part(GEO.cyl, m, 0.045, 0.16, 0.045, 0, 0.08, 0));
    g.add(part(GEO.cyl, GM.metal, 0.02, 0.05, 0.02, 0, id === 'frag' ? 0.145 : 0.18, 0));
    g.add(part(GEO.box, GM.metal, 0.012, 0.09, 0.03, 0.035, id === 'frag' ? 0.12 : 0.14, 0, 0, 0, 0.35));
    nadeModels[id] = bakeStatic(g);
  }
  return nadeModels[id].clone();
}
const canThrow = (e) => e.alive && !e.vehicle && !e.drop && !e.seat && !e.zip && e.healT <= 0 && !(e.throwT > gameTime);
// start point and speed for a throw along a view direction
function throwVel(e, yaw, pit, speed) {
  const p = Math.min(1.2, pit + 0.22), c = Math.cos(p);
  return { x: e.x + Math.cos(yaw) * 0.5, y: e.y + Math.sin(yaw) * 0.5, h: gH(e) + eyeH(e), vx: Math.cos(yaw) * c * speed + (e.vx || 0) * 0.4, vy: Math.sin(yaw) * c * speed + (e.vy || 0) * 0.4, vh: Math.sin(p) * speed };
}
const THROW_V = 17;
function throwNade(e, id, yaw, pit, speed) {
  if (!canThrow(e) || !(e.nades[id] > 0)) return false;
  e.nades[id]--; e.throwT = gameTime + 0.9; e.cool = Math.max(e.cool, 0.5); e.punchT = 0.25; e.reloadT = 0;
  const v = throwVel(e, yaw, pit, speed || THROW_V);
  if (blocked3(v.x, v.y, v.h)) { v.x = e.x; v.y = e.y; }
  const n = Object.assign(v, { id, t: NADES[id].fuse, owner: e, mesh: nadeModel(id), spin: rand(4, 9) });
  scene.add(n.mesh); nades.push(n);
  sfx('door', e.x, e.y);
  return true;
}
// one step of the flight; bounces off the ground, walls and floors
function nadeMove(n, dt) {
  n.vh -= GRAV * dt;
  const nx = n.x + n.vx * dt, ny = n.y + n.vy * dt, nh = n.h + n.vh * dt;
  if (blocked3(nx, n.y, n.h)) { n.vx *= -0.35; n.vy *= 0.7; } else n.x = nx;
  if (blocked3(n.x, ny, n.h)) { n.vy *= -0.35; n.vx *= 0.7; } else n.y = ny;
  if (nh < hAt(n.x, n.y) + 0.06 || blocked3(n.x, n.y, nh)) {
    if (n.vh < -2.5) n.bounced = true;
    n.vh = Math.abs(n.vh) > 1.5 ? -n.vh * 0.32 : 0; n.vx *= 0.62; n.vy *= 0.62;
    n.h = Math.max(n.h, hAt(n.x, n.y) + 0.06);
  } else n.h = nh;
}
function updateNades(dt) {
  for (let i = nades.length - 1; i >= 0; i--) {
    const n = nades[i], steps = Math.ceil(dt / 0.02);
    for (let k = 0; k < steps; k++) nadeMove(n, dt / steps);
    n.mesh.position.set(n.x, n.h - 0.05, n.y);
    if (Math.hypot(n.vx, n.vy) > 0.6) { n.mesh.rotation.x += n.spin * dt; n.mesh.rotation.z += n.spin * 0.7 * dt; }
    n.t -= dt;
    if (n.t > 0) continue;
    scene.remove(n.mesh); nades.splice(i, 1);
    if (n.id === 'frag') explodeAt(n.x, n.y, n.h, n.owner); else makeSmoke(n.x, n.y, n.h);
  }
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i]; s.t -= dt; s.age += dt;
    if (s.t <= 0) { for (const p of s.puffs) { scene.remove(p); p.material.dispose(); } smokes.splice(i, 1); continue; }
    s.r = SMOKE_R * Math.min(1, s.age / 1.6);
    const a = Math.min(1, s.age / 0.8) * Math.min(1, s.t / 3);
    for (const p of s.puffs) { const u = p.userData; p.position.set(s.x + u.x * s.r, s.h + 0.4 + u.h * s.r + s.age * 0.03, s.y + u.y * s.r); p.scale.setScalar(s.r * u.s); p.material.opacity = a * 0.92; p.material.rotation = u.a + s.age * u.w; }
  }
  updateArc();
}
function explodeAt(x, y, h, src) {
  const R = 8.5;
  sfx('boom', x, y);
  flash(x, h + 0.5, y, 5, 0.12);
  for (let i = 0; i < 26; i++) addSpark(x, y, h + 0.2, 1, rand(0.35, 0.75), 0.15, 1, rand(0.3, 0.8), 9);
  for (let i = 0; i < 14; i++) addSpark(x, y, h + 0.2, 0.3, 0.27, 0.22, 1, rand(0.6, 1.1), 5);
  for (const e of entities) {
    if (!e.alive || e.drop) continue;
    const eh = gH(e) + bodyTop(e) * 0.6, d = Math.hypot(e.x - x, e.y - y, eh - h);
    if (d > R) continue;
    const open = los(x, y, h + 0.35, e.x, e.y, eh);
    const amt = 125 * Math.pow(1 - d / R, 0.8) * (open ? 1 : 0.12) * (e.vehicle ? 0.4 : 1) * (e.posture === 'prone' ? 0.7 : 1);
    if (amt < 2) continue;
    if (src && src.isPlayer && e !== src) { hitMarker = 0.25; addDmgNum(e.x, e.y, eh + 0.6, amt, false); }
    damage(e, amt, src, false);
  }
  for (const c of cars) { const d = carDist({ x, y }, c); if (!c.wreck && d < 6 && Math.abs(hC(c, c.x, c.y) - h) < 4) damageCar(c, 330 * (1 - d / 6), src); }
  const pd = player ? Math.hypot(player.x - x, player.y - y) : 99;
  if (pd < 30) { camShake = Math.min(0.2, camShake + 0.2 * (1 - pd / 30)); buzz(100); }
  botsHear({ x, y, isPlayer: src && src.isPlayer }, 70);
}

// ---------- smoke: hides people from bots as well as from the player ----------
const SMOKE_R = 5.5;
const smokeTex = canvasTex(128, (g, s) => {
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, d = s * 0.24 * Math.sqrt(i / 26), x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d, r = s * 0.24;
    const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(226,230,233,0.3)'); q.addColorStop(1, 'rgba(226,230,233,0)');
    g.fillStyle = q; g.fillRect(0, 0, s, s);
  }
});
function makeSmoke(x, y, h) {
  const s = { x, y, h, t: 16, age: 0, r: 0.5, puffs: [] };
  for (let i = 0; i < (MOBILE ? 11 : 16); i++) {
    const p = new T.Sprite(new T.SpriteMaterial({ map: smokeTex, transparent: true, opacity: 0, depthWrite: false, color: 0xe2e6e8 }));
    const a = i * 2.4, d = 0.62 * Math.sqrt(i / 12);
    p.userData = { x: Math.cos(a) * d, y: Math.sin(a) * d, h: rand(0.02, 0.42), s: rand(1.0, 1.35), a: rand(0, 6.3), w: rand(-0.15, 0.15) };
    scene.add(p); s.puffs.push(p);
  }
  smokes.push(s); sfx('door', x, y);
}
function smokeBlocks(ax, ay, bx, by) {
  for (const s of smokes) {
    if (s.r < 2) continue;
    const dx = bx - ax, dy = by - ay, t = clamp(((s.x - ax) * dx + (s.y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    if (d2(ax + dx * t, ay + dy * t, s.x, s.y) < (s.r * 0.85) ** 2 && d2(ax, ay, bx, by) > 9) return true;
  }
  return false;
}

// ---------- the player's throw: hold the button to see the arc, let go to throw ----------
const ARC_N = 40;
const arcLine = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.85, depthTest: false }));
arcLine.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(ARC_N * 3), 3));
arcLine.frustumCulled = false; arcLine.visible = false; arcLine.renderOrder = 9; scene.add(arcLine);
function nadePick() { const p = player; if (!(p.nades[nadeAim.id] > 0)) { const o = nadeAim.id === 'frag' ? 'smoke' : 'frag'; if (p.nades[o] > 0) nadeAim.id = o; } return p.nades[nadeAim.id] > 0 ? nadeAim.id : null; }
function nadeHold() { if (player && canThrow(player) && nadePick()) nadeAim.on = true; }
function nadeRelease() {
  if (!nadeAim.on) return;
  nadeAim.on = false;
  if (state === 'play') throwNade(player, nadeAim.id, player.angle, pitch);
}
function nadeSwap() { nadeAim.id = nadeAim.id === 'frag' ? 'smoke' : 'frag'; if (!nadePick()) return; announce(NADES[nadeAim.id].name + ' dipilih'); }
function updateArc() {
  if (nadeAim.on && (state !== 'play' || !canThrow(player))) nadeAim.on = false;
  arcLine.visible = nadeAim.on;
  if (!nadeAim.on) return;
  const n = throwVel(player, player.angle, pitch, THROW_V), P = arcLine.geometry.attributes.position;
  let c = 0;
  for (let i = 0; i < ARC_N; i++) { P.setXYZ(i, n.x, n.h, n.y); c = i + 1; for (let k = 0; k < 3 && !n.bounced; k++) nadeMove(n, 0.025); if (n.bounced) break; }
  arcLine.geometry.setDrawRange(0, c); P.needsUpdate = true;
}
// a live grenade close to the player: an arrow around the middle of the screen
function drawNadeWarning() {
  if (!player || !player.alive || state !== 'play') return;
  for (const n of nades) {
    if (n.id !== 'frag') continue;
    const d = Math.hypot(n.x - player.x, n.y - player.y);
    if (d > 12) continue;
    const a = angDiff(player.angle, Math.atan2(n.y - player.y, n.x - player.x)) - Math.PI / 2, R = Math.min(W, H) * 0.24, x = W / 2 + Math.cos(a) * R, y = H / 2 + Math.sin(a) * R;
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(gameTime * 14);
    ctx.fillStyle = '#ff4a2e'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); ctx.lineTo(x + Math.cos(a + 2.4) * 11, y + Math.sin(a + 2.4) * 11); ctx.lineTo(x + Math.cos(a - 2.4) * 11, y + Math.sin(a - 2.4) * 11); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.font = '700 12px system-ui, sans-serif'; ctx.strokeText('GRANAT', x, y - 18); ctx.fillStyle = '#fff'; ctx.fillText('GRANAT', x, y - 18);
  }
}

// ---------- bots ----------
// lob a grenade at an enemy who sits still or just went out of sight; easier levels do it less often
function botNade(b, x, y, h) {
  if (!canThrow(b) || !(b.nades.frag > 0) || gameTime < (b.nadeT || 0)) return;
  b.nadeT = gameTime + rand(5, 9);
  if (Math.random() > diff.cover * 0.6) return;
  const d = Math.hypot(x - b.x, y - b.y);
  if (d < 12 || d > 30) return;
  // speed that lands there with the usual upward throw (45 degrees or so), a little off
  const p = 0.7, dh = h - gH(b) - 1.5, c = Math.cos(p + 0.22), q = d * Math.tan(p + 0.22) - dh;
  if (q <= 0) return;
  const v = Math.sqrt(GRAV * d * d / (2 * c * c * q)) * 0.93 * rand(0.93, 1.07);
  throwNade(b, 'frag', Math.atan2(y - b.y, x - b.x) + rand(-0.09, 0.09), p, v);
}
// run from a live grenade that is close (returns a direction or null)
function nadeFlee(b) {
  for (const n of nades) if (n.id === 'frag' && n.t < 2.4 && d2(n.x, n.y, b.x, b.y) < 49) { const d = Math.hypot(b.x - n.x, b.y - n.y) || 1; return { x: (b.x - n.x) / d, y: (b.y - n.y) / d }; }
  return null;
}
