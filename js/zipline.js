'use strict';
// Zipline: kabel baja dari puncak menara dan bukit ke tanah. Dekati tiangnya lalu tekan F
// (atau tombol "Zipline" di HP) untuk meluncur; F / Spasi untuk melepas.
const ZIP_HANG = 2.2, ZIP_POST = 3.4;
let ziplines = [];
let zipTrolley = null;
function zipH(z, t) { return lerp(z.ah, z.bh, t) - z.sag * 4 * t * (1 - t); }
function zipPos(z, t) { return { x: lerp(z.ax, z.bx, t), y: lerp(z.ay, z.by, t), h: zipH(z, t) }; }
function makeZip(ax, ay, ah, bx, by, bh) {
  const len = Math.hypot(bx - ax, by - ay);
  return { ax, ay, ah, bx, by, bh, len, sag: Math.min(3.5, len * 0.022), m: 1.3 / len };
}
// the rider's body must clear the ground, buildings, rocks and the rail (trees are soft)
function zipClear(z) {
  const n = Math.ceil(z.len / 1.5);
  for (let i = 1; i < n; i++) {
    const t = i / n, p = zipPos(z, t), d = t * z.len, dEnd = Math.min(d, z.len - d);
    const feet = p.h - ZIP_HANG;
    if (dEnd > 3 && feet < hAt(p.x, p.y) + 0.8) return false;
    if (dEnd < 3) continue;
    for (const o of cellAt(p.x, p.y)) {
      if (o.type === 'tree') continue;
      const top = o.gy + o.ht, bot = o.gy + o.base;
      if (top < feet - 0.2 || bot > feet + 2) continue;
      if (o.kind === 'circle' ? d2(p.x, p.y, o.x, o.y) < (o.r + 0.6) ** 2 : (p.x > o.x - 0.6 && p.x < o.x + o.w + 0.6 && p.y > o.y - 0.6 && p.y < o.y + o.h + 0.6)) return false;
    }
    const r = railNear(p.x, p.y);
    if (r && r.d < 4 && feet < r.h + 4 && feet + 2 > r.h - 1.3) return false;
  }
  return true;
}
function addZipPost(x, y, gy, ht) {
  const o = addObs({ kind: 'circle', x, y, r: 0.16, ht, type: 'pole' });
  if (gy !== undefined) { o.gy = gy; }
  gridAdd(o);
  return o;
}
function genZiplines() {
  ziplines = [];
  const groundOk = (x, y) => x > 10 && y > 10 && x < WORLD - 10 && y < WORLD - 10 && islandD(x, y) > 16 && !onRoad(x, y, 1.5) && circleFree(x, y, 2.2);
  // towers: one line from each roof down to the ground
  for (const b of buildings.filter((q) => q.tower && !q.apt && !q.villa)) {
    const o = b.obs[0], top = o.gy + o.ht, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    for (let k = 0; k < 40; k++) {
      const a = rand(0, Math.PI * 2), L = rand(110, 175), ex = Math.cos(a), ey = Math.sin(a);
      const inset = Math.min(b.w, b.h) / 2 - 1.3;
      const ax = cx + ex * inset, ay = cy + ey * inset, bx = cx + ex * L, by = cy + ey * L;
      if (!groundOk(bx, by)) continue;
      const z = makeZip(ax, ay, top + ZIP_POST, bx, by, hAt(bx, by) + ZIP_POST);
      if (!zipClear(z)) continue;
      z.aRoof = top;
      ziplines.push(z);
      addZipPost(ax, ay, top, ZIP_POST + 0.4);
      addZipPost(bx, by, undefined, ZIP_POST + 0.7);
      break;
    }
  }
  // hill tops: a few long lines across the valleys
  const peaks = hillList.filter((h) => h.h > 8).map((h) => ({ x: h.x, y: h.y })).filter((p) => groundOk(p.x, p.y));
  let hills = 0;
  for (let i = 0; i < peaks.length && hills < 3; i++) for (let j = i + 1; j < peaks.length && hills < 3; j++) {
    const A = peaks[i], B = peaks[j], d = Math.hypot(A.x - B.x, A.y - B.y);
    if (d < 90 || d > 230) continue;
    if (ziplines.some((z) => d2(z.ax, z.ay, A.x, A.y) < 100 || d2(z.bx, z.by, A.x, A.y) < 100 || d2(z.ax, z.ay, B.x, B.y) < 100 || d2(z.bx, z.by, B.x, B.y) < 100)) continue;
    const z = makeZip(A.x, A.y, hAt(A.x, A.y) + ZIP_POST + 1.2, B.x, B.y, hAt(B.x, B.y) + ZIP_POST + 1.2);
    if (!zipClear(z)) continue;
    ziplines.push(z); hills++;
    addZipPost(A.x, A.y, undefined, ZIP_POST + 1.9);
    addZipPost(B.x, B.y, undefined, ZIP_POST + 1.9);
  }
}
// meshes: sagging steel cable, posts with a neon band, ground pads
function buildZipMeshes(group) {
  const cableM = std({ color: 0x2b2e33, metalness: 0.8, roughness: 0.35 });
  const postM = std({ color: 0x5c6670, metalness: 0.6, roughness: 0.4 });
  const padM = std({ color: 0x8d9298, roughness: 0.9 });
  const post = new T.CylinderGeometry(0.12, 0.16, 1, 10);
  for (const z of ziplines) {
    const pts = [];
    for (let i = 0; i <= 32; i++) { const p = zipPos(z, i / 32); pts.push(new T.Vector3(p.x, p.h, p.y)); }
    const cable = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 64, 0.035, 5, false), cableM);
    group.add(cable);
    for (const [x, y, h, roof] of [[z.ax, z.ay, z.ah, z.aRoof], [z.bx, z.by, z.bh]]) {
      const g0 = roof !== undefined ? roof : hAt(x, y) - 0.3;
      const pm = new T.Mesh(post, postM); pm.scale.set(1, h - g0 + 0.4, 1); pm.position.set(x, (g0 + h + 0.4) / 2, y); pm.castShadow = true; group.add(pm);
      const band = new T.Mesh(post, MAT.neonCyan); band.scale.set(1.15, 0.18, 1.15); band.position.set(x, h - 0.5, y); group.add(band);
      const arm = new T.Mesh(GEO.box, postM); arm.scale.set(0.5, 0.1, 0.1); arm.position.set(x, h, y); arm.rotation.y = -Math.atan2(z.by - z.ay, z.bx - z.ax); group.add(arm);
      if (roof === undefined) { const pad = new T.Mesh(GEO.box, padM); pad.scale.set(2.6, 0.25, 2.6); pad.position.set(x, hAt(x, y) + 0.02, y); pad.receiveShadow = true; group.add(pad); }
    }
  }
  if (!zipTrolley) {
    zipTrolley = new T.Group();
    const dark = std({ color: 0x24272b, metalness: 0.7, roughness: 0.4 }), yel = std({ color: 0xe8b43a, roughness: 0.5 });
    const add = (m, sx, sy, sz, x, y, z) => { const o = new T.Mesh(GEO.box, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); zipTrolley.add(o); };
    add(yel, 0.42, 0.18, 0.14, 0, -0.08, 0);
    add(dark, 0.04, 0.5, 0.04, 0, -0.38, 0);
    add(dark, 0.5, 0.04, 0.04, 0, -0.62, 0);
    zipTrolley.visible = false;
    scene.add(zipTrolley);
  }
}
// near an end of a line (standing on the ground / roof next to the post)?
function zipNear(e) {
  if (!ziplines.length || e.vehicle || e.drop) return null;
  const feet = gH(e);
  for (const z of ziplines) for (const end of [0, 1]) {
    const t = end ? 1 - z.m * 1.4 : z.m * 1.4, p = zipPos(z, t);
    if (d2(e.x, e.y, p.x, p.y) < 2.8 * 2.8 && Math.abs(feet - (p.h - ZIP_HANG)) < 3.2) return { z, t, dir: end ? -1 : 1 };
  }
  return null;
}
function startZip(e, n) {
  e.zip = { z: n.z, t: n.t, dir: n.dir, v: 3 };
  e.jv = 0; e.ads = false; e.mvx = e.mvy = 0;
  if (e.posture !== 'stand') setPosture(e, 'stand');
  if (e.isPlayer) announce(isTouch ? 'Ketuk LEPAS untuk turun dari zipline' : 'Meluncur! Tekan F / Spasi untuk melepas');
}
function stopZip(e) {
  if (!e.zip) return;
  e.mvx = e.vx * 0.6; e.mvy = e.vy * 0.6; e.jv = 0;
  e.zip = null;
}
function updateZip(e, dt) {
  const zz = e.zip, z = zz.z;
  const t2 = clamp(zz.t + zz.dir * 0.01, 0, 1);
  const slope = (zipH(z, t2) - zipH(z, zz.t)) / (Math.abs(t2 - zz.t) * z.len || 1);
  const target = clamp(13 - slope * 40, 9, 19);   // fast downhill, slow winch uphill
  zz.v += (target - zz.v) * Math.min(1, dt * 1.6);
  const ox = e.x, oy = e.y;
  zz.t += zz.dir * zz.v * dt / z.len;
  const endT = zz.dir > 0 ? 1 - z.m : z.m;
  const done = zz.dir > 0 ? zz.t >= endT : zz.t <= endT;
  if (done) zz.t = endT;
  const p = zipPos(z, zz.t);
  e.x = p.x; e.y = p.y; e.jy = p.h - ZIP_HANG - hAt(p.x, p.y); e.jv = 0; e.air = 1;
  e.vx = (e.x - ox) / dt; e.vy = (e.y - oy) / dt; e.spd = Math.hypot(e.vx, e.vy); e.moving = false;
  if (done) { e.vx *= 0.2; e.vy *= 0.2; stopZip(e); }
}
// trolley above the player's head while riding, plus the hum of the cable
function syncZipTrolley() {
  if (!zipTrolley) return;
  const z = player && player.zip;
  zipTrolley.visible = !!z;
  if (!z) return;
  const p = zipPos(z.z, z.t);
  zipTrolley.position.set(p.x, p.h, p.y);
  zipTrolley.rotation.y = -Math.atan2(z.z.by - z.z.ay, z.z.bx - z.z.ax);
}
function drawZipMap(g, k) {
  g.strokeStyle = 'rgba(255,190,80,0.95)'; g.lineWidth = 1.4; g.setLineDash([2, 2]);
  for (const z of ziplines) { g.beginPath(); g.moveTo(z.ax / k, z.ay / k); g.lineTo(z.bx / k, z.by / k); g.stroke(); }
  g.setLineDash([]);
  g.fillStyle = '#ffbe50';
  for (const z of ziplines) for (const [x, y] of [[z.ax, z.ay], [z.bx, z.by]]) { g.beginPath(); g.arc(x / k, y / k, 2.2, 0, Math.PI * 2); g.fill(); }
}
