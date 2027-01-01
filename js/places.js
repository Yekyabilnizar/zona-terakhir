'use strict';
// ---------- tempat-tempat kota: toko, kantor, rumah, SPBU, dengan papan nama dan lingkaran penanda ----------
const PLACE_T = {
  balai: { name: 'Balai Kota', ico: '🏛️', c: 0x3f7fd6 }, bank: { name: 'Bank Nusa', ico: '🏦', c: 0x2f9e6e }, atm: { name: 'ATM', ico: '🏧', c: 0x2f9e6e },
  rs: { name: 'Rumah Sakit', ico: '🏥', c: 0xd64545 }, polisi: { name: 'Kantor Polisi', ico: '👮', c: 0x2c56b0 }, dealer: { name: 'Dealer Mobil', ico: '🚗', c: 0xe0922b },
  spbu: { name: 'SPBU', ico: '⛽', c: 0xd64545, car: true }, bengkel: { name: 'Bengkel', ico: '🔧', c: 0x8a93a0, car: true }, baju: { name: 'Toko Baju', ico: '👕', c: 0xb05ad0 },
  warung: { name: 'Warung Makan', ico: '🍜', c: 0xe8a23a }, senjata: { name: 'Toko Senjata', ico: '🔫', c: 0x6b6f75 }, taksi: { name: 'Pangkalan Taksi', ico: '🚕', c: 0xe8c23a },
  kurir: { name: 'Gudang Kurir', ico: '📦', c: 0xb07a45 }, ikan: { name: 'Dermaga Nelayan', ico: '🎣', c: 0x3aa0c8 }, rumah: { name: 'Rumah', ico: '🏠', c: 0x5fc26a }, kos: { name: 'Kamar Kos', ico: '🛏️', c: 0x5fc26a },
};
const HOUSE_NAMES = ['Permata 1', 'Permata 2', 'Permata 3', 'Permata 4', 'Permata 5', 'Permata 6', 'Permata 7', 'Permata 8', 'Permata 9', 'Permata 10'];
const SIGN_D = MOBILE ? 150 : 260;   // wall signs are unreadable further away
let places = [], placeGroup = null, placeRings = [], jobRing = null, pumps = [];
const dirOf = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
// the spot in front of a building on the side that faces the nearest street
function frontOf(b, only) {
  let best = null;
  for (const k in dirOf) {
    if (only && k !== only) continue; const [nx, ny] = dirOf[k], hor = ny !== 0, L = hor ? b.w : b.h, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    for (const o of [0, 1.8, -1.8, 3.2, -3.2]) {
      if (Math.abs(o) > L / 2 - 1) continue; const x = cx + nx * (b.w / 2 + 1.7) + (hor ? o : 0), y = cy + ny * (b.h / 2 + 1.7) + (hor ? 0 : o), rd = roadDist(x, y, 1);
      if (rd > 16 || rd < 0.3 || inWater(x, y) || Math.abs(hAt(x, y) - b.gz) > 1.2) continue;
      if (obstacles.near(x, y).some((q) => (q.kind === 'circle' ? d2(x, y, q.x, q.y) < (q.r + 0.7) ** 2 : d2(x, y, clamp(x, q.x, q.x + q.w), clamp(y, q.y, q.y + q.h)) < 0.5) && q.base < 2 && q.ht > 0.3)) continue;
      const s = rd + Math.abs(o) * 0.3; if (!best || s < best.s) best = { s, x, y, nx, ny, L };
    }
  }
  return best;
}
// petrol stations need open ground beside a road: the sites are kept free while the blocks around them fill up
let pumpSites = [];
function planPumps() {
  pumpSites = []; const rnd = mulberry32(77), C = WORLD / 2;
  for (let k = 0; k < 9000 && pumpSites.length < 5; k++) {
    const r = roads[Math.floor(rnd() * roads.length)], s = rnd() * r.len, p = pathAt(r, s), sd = rnd() < 0.5 ? 1 : -1, off = r.w / 2 + 6.6, x = p.x - p.dy * off * sd, y = p.y + p.dx * off * sd, dc = Math.hypot(x - C, y - C);
    if (r.ramp || r.estate || bridges.some((b) => b.r === r && b.pts.some((u) => d2(u.x, u.y, x, y) < 400)) || (pumpSites.length < 2 ? dc > CITY_R2 * 1.25 : dc < CITY_R2 * 1.3) || islandD(x, y) < 25 || riverD(x, y) < 25 || railDist(x, y) < 13 || inEstate(x, y, 14) || pumpSites.some((q) => d2(q.x, q.y, x, y) < 260 * 260)) continue;
    const L = (u, v) => ({ x: x + p.dx * u - p.dy * v * sd, y: y + p.dy * u + p.dx * v * sd }); let ok = true, h0 = hAt(x, y);
    for (let u = -9; u <= 9 && ok; u += 3) for (let v = -4.5; v <= 4.5; v += 3) { const q = L(u, v); if (roadDist(q.x, q.y, 1) < 0.6 || !circleFree(q.x, q.y, 1.6) || Math.abs(hAt(q.x, q.y) - h0) > 0.45) { ok = false; break; } }
    if (!ok) continue; const S = { x, y, a: Math.atan2(p.dy, p.dx), h: h0, L, sd, dx: p.dx, dy: p.dy }; pumpSites.push(S);
  }
}
function makePlaces() {
  places = []; const C = WORLD / 2, grd = new Map(), key = (i, j) => i * 1000 + j;
  for (const o of obstacles) { const x0 = o.kind === 'circle' ? o.x - o.r : o.x, y0 = o.kind === 'circle' ? o.y - o.r : o.y, x1 = o.kind === 'circle' ? o.x + o.r : o.x + o.w, y1 = o.kind === 'circle' ? o.y + o.r : o.y + o.h; for (let i = Math.floor(x0 / 8); i <= Math.floor(x1 / 8); i++) for (let j = Math.floor(y0 / 8); j <= Math.floor(y1 / 8); j++) { const k = key(i, j); if (!grd.has(k)) grd.set(k, []); grd.get(k).push(o); } }
  obstacles.near = (x, y) => { const s = new Set(), i = Math.floor(x / 8), j = Math.floor(y / 8); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of grd.get(key(i + a, j + b)) || []) s.add(o); return [...s]; };
  const cand = buildings.filter((b) => !b.tower && !b.station && !b.estate && b.two && !areas.some((a) => /PELABUHAN/.test(a.name) && d2(a.x, a.y, b.x, b.y) < 60 * 60)).map((b) => ({ b, cx: b.x + b.w / 2, cy: b.y + b.h / 2, f: frontOf(b) })).filter((q) => q.f);
  const used = new Set(), add = (type, b, f, extra) => { const p = Object.assign({ type, ...PLACE_T[type], x: f.x, y: f.y, nx: f.nx, ny: f.ny, L: f.L, b }, extra); p.id = type + places.filter((q) => q.type === type).length; places.push(p); return p; };
  // t = [angle in degrees, distance from the centre as a share of the outer ring, how big the building should be]
  const put = (type, deg, k, big, extra) => {
    const a = deg * Math.PI / 180, tx = C + Math.cos(a) * CITY_R2 * k, ty = C + Math.sin(a) * CITY_R2 * k; let best = null, bs = 1e9;
    for (const q of cand) { if (used.has(q.b)) continue; const s = Math.hypot(q.cx - tx, q.cy - ty) - (big || 0) * Math.sqrt(q.b.w * q.b.h) * 3 + (places.some((p) => d2(p.x, p.y, q.f.x, q.f.y) < 22 * 22) ? 120 : 0); if (s < bs) { bs = s; best = q; } }
    if (best) { used.add(best.b); return add(type, best.b, best.f, extra); }
  };
  put('balai', 250, 0.45, 2); put('rs', 20, 0.75, 2); put('polisi', 130, 0.6, 2); put('dealer', 310, 0.95, 2); put('bank', 80, 0.4, 1); put('bank', 215, 1.0, 1);
  put('taksi', 285, 0.55); put('kurir', 175, 1.15, 2); put('baju', 50, 0.5); put('baju', 230, 0.8); put('senjata', 105, 1.1); put('kos', 268, 0.62, 0, { price: 4500, label: 'Kos Melati' }); put('kos', 350, 0.95, 0, { price: 7500, label: 'Kos Anggrek' });
  for (const [d, k] of [[260, 0.5], [40, 0.9], [120, 0.85], [195, 0.7], [335, 0.6], [90, 1.7], [200, 2.0], [320, 2.1]]) put('warung', d, k);
  for (const [d, k] of [[245, 0.7], [15, 0.55], [150, 0.95], [300, 0.8], [70, 1.5]]) put('atm', d, k);
  put('bengkel', 330, 1.15, 1); put('bengkel', 150, 1.5, 1);
  // estate houses, dearer when bigger
  buildings.filter((b) => b.estate).forEach((b, i) => { const f = frontOf(b); if (f && places.filter((p) => p.type === 'rumah').length < 10) add('rumah', b, f, { price: 38000 + Math.round(b.w * b.h * 180 / 500) * 500, label: 'Rumah ' + HOUSE_NAMES[places.filter((p) => p.type === 'rumah').length] }); });
  // fishing spots: the beach nearest to the sea harbour, and one on the other side of the island
  const pt = areas.find((a) => a.name === 'PELABUHAN LAUT') || { x: C + 500, y: C };
  for (const a0 of [Math.atan2(pt.y - C, pt.x - C) + 0.12, Math.atan2(pt.y - C, pt.x - C) + Math.PI]) for (let k = 0; k < 80; k++) { const a = a0 + (k & 1 ? 1 : -1) * k * 0.008, r = coastR(a) - 5, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r; if (riverD(x, y) < 20 || obstacles.near(x, y).some((q) => q.kind === 'circle' && d2(x, y, q.x, q.y) < 9)) continue; add('ikan', null, { x, y, nx: Math.cos(a), ny: Math.sin(a), L: 4 }); break; }
  // petrol stations need open ground beside a road; the roof, columns and pumps are real obstacles
  pumps = [];
  for (const S of pumpSites) {
    const { L, sd, dx, dy } = S; S.h = hAt(S.x, S.y); pumps.push(S);
    for (const u of [-5, 5]) { const q = L(u, 0); addObs({ kind: 'circle', x: q.x, y: q.y, r: 0.28, base: 0, ht: 4.4, type: 'column' }); }
    for (const u of [-2, 2]) { const q = L(u, 0); addObs({ kind: 'circle', x: q.x, y: q.y, r: 0.42, base: 0, ht: 1.6, type: 'column' }); }
    add('spbu', null, { x: L(0, 2.4).x, y: L(0, 2.4).y, nx: -dy * sd, ny: dx * sd, L: 4 }, { S });
  }
  for (const p of places) p.h = hAt(p.x, p.y);
}
function signTex(p, wide) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d'), col = '#' + p.c.toString(16).padStart(6, '0');
  g.fillStyle = '#141a22'; g.fillRect(0, 0, 512, 112); g.fillStyle = col; g.fillRect(0, 0, 112, 112); g.fillRect(0, 104, 512, 8);
  g.font = '64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.ico, 56, 58);
  g.fillStyle = '#ffffff'; g.font = '800 50px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText((p.label || p.name).toUpperCase(), 130, 56, 370);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
function iconSprite(p) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = 'rgba(16,22,30,0.85)'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.lineWidth = 7; g.strokeStyle = '#' + p.c.toString(16).padStart(6, '0'); g.stroke();
  g.font = '62px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(p.ico, 64, 70); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function buildPlaceMeshes() {
  if (placeGroup) return; placeGroup = new T.Group(); scene.add(placeGroup); placeRings = [];
  const fade = canvasTex(64, (g, s) => { g.clearRect(0, 0, s, s); const q = g.createLinearGradient(0, 0, 0, s); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,0.75)'); g.fillStyle = q; g.fillRect(0, 0, s, s); });
  const ringG = new T.CylinderGeometry(1, 1, 1, 28, 1, true), discG = new T.CircleGeometry(1, 28), icons = {}, frame = std({ color: 0x20262e, roughness: 0.5, metalness: 0.3 }), plane = new T.PlaneGeometry(1, 1);
  for (const p of places) {
    const g = new T.Group(); g.position.set(p.x, p.h, p.y); placeGroup.add(g); const R = p.car ? 2.6 : 0.85;
    if (p.type !== 'rumah' && p.type !== 'kos') { const m = new T.Mesh(ringG, new T.MeshBasicMaterial({ color: p.c, map: fade, transparent: true, side: T.DoubleSide, depthWrite: false, fog: true })); m.scale.set(R, 0.9, R); m.position.y = 0.45; g.add(m); }
    const dk = new T.Mesh(discG, new T.MeshBasicMaterial({ color: p.c, transparent: true, opacity: 0.28, depthWrite: false })); dk.rotation.x = -Math.PI / 2; dk.scale.set(R, R, 1); dk.position.y = 0.04; g.add(dk);
    const sp = new T.Sprite(icons[p.type] || (icons[p.type] = new T.SpriteMaterial({ map: iconSprite(p), transparent: true, depthWrite: false }))); sp.scale.setScalar(0.62); sp.position.y = 2.35; g.add(sp); p.g = g; p.sp = sp; placeRings.push(g);
    if (p.b && p.type !== 'rumah') {   // sign on the wall
      const w = Math.min(5.4, p.L - 0.8), t = p.type === 'atm' ? 2.6 : w, h = t * 0.219, hor = p.ny !== 0, off = 0.12, bx = p.nx ? (p.nx > 0 ? p.b.x + p.b.w + off : p.b.x - off) : p.b.x + p.b.w / 2, by = p.ny ? (p.ny > 0 ? p.b.y + p.b.h + off : p.b.y - off) : p.b.y + p.b.h / 2;
      const m = new T.Mesh(plane, new T.MeshBasicMaterial({ map: signTex(p) })); m.scale.set(t, h, 1); m.position.set(bx + p.nx * 0.06, p.b.gz + 3.35, by + p.ny * 0.06); m.rotation.y = Math.atan2(p.nx, p.ny); placeGroup.add(m); p.wall = [m];
      const fr = new T.Mesh(GEO.box, frame); fr.scale.set(hor ? t + 0.16 : 0.1, h + 0.16, hor ? 0.1 : t + 0.16); fr.position.set(bx, p.b.gz + 3.35, by); placeGroup.add(fr); p.wall.push(fr);
    }
    if (p.type === 'atm') { const m = new T.Mesh(GEO.box, frame), s = new T.Mesh(plane, new T.MeshBasicMaterial({ color: 0x59d6a4 })); m.scale.set(p.ny ? 0.8 : 0.4, 1.7, p.ny ? 0.4 : 0.8); m.position.set(p.x - p.nx * 1.45, p.h + 0.85, p.y - p.ny * 1.45); s.scale.set(0.42, 0.3, 1); s.position.set(p.x - p.nx * 1.24, p.h + 1.3, p.y - p.ny * 1.24); s.rotation.y = Math.atan2(p.nx, p.ny); placeGroup.add(m, s); }
    if (p.S) buildStation(p);
  }
  jobRing = new T.Group(); const jm = new T.MeshBasicMaterial({ color: 0xffc93a, map: fade, transparent: true, side: T.DoubleSide, depthWrite: false }); const a = new T.Mesh(ringG, jm); a.scale.set(1, 1.3, 1); a.position.y = 0.65; const b = new T.Mesh(ringG, new T.MeshBasicMaterial({ color: 0xffc93a, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false, fog: false })); b.scale.set(0.35, 60, 0.35); b.position.y = 30; jobRing.add(a, b); jobRing.visible = false; scene.add(jobRing);
}
function buildStation(p) {
  const S = p.S, g = new T.Group(); g.position.set(S.x, S.h, S.y); g.rotation.y = -S.a; placeGroup.add(g);
  const white = std({ color: 0xf1f2f0, roughness: 0.5 }), red = std({ color: 0xc92f2f, roughness: 0.45 }), grey = std({ color: 0x4a5058, roughness: 0.6 }), pad = std({ color: 0x8d9092, roughness: 0.9 }), B = (m, sx, sy, sz, x, y, z) => { const o = new T.Mesh(GEO.box, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  B(pad, 17, 0.5, 9.6, 0, -0.2, 0).castShadow = false; for (const u of [-5, 5]) B(white, 0.45, 4.5, 0.45, u, 2.2, 0); B(white, 14, 0.5, 8, 0, 4.7, 0); B(red, 14.06, 0.22, 8.06, 0, 4.72, 0); const l = B(MAT.lampHead, 9, 0.05, 0.4, 0, 4.42, 0); l.castShadow = false;
  for (const u of [-2, 2]) { B(red, 0.75, 1.0, 0.5, u, 0.55, 0); B(white, 0.75, 0.6, 0.5, u, 1.35, 0); for (const s of [-1, 1]) { B(grey, 0.5, 0.3, 0.02, u, 1.4, s * 0.26); } }
  for (const s of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(5.4, 1.18), new T.MeshBasicMaterial({ map: signTex(p) })); m.position.set(0, 5.5, s * 4.0); if (s < 0) m.rotation.y = Math.PI; g.add(m); }
  bakeStatic(g, () => false);
}
const placeById = (id) => places.find((p) => p.id === id);
function nearestPlace(type, x, y) { let b = null, bd = 1e9; for (const p of places) if (p.type === type) { const d = d2(p.x, p.y, x, y); if (d < bd) { bd = d; b = p; } } return b; }
// a free kerbside spot for a car near (x, y)
function kerbSpot(x, y) {
  let best = null, bs = 1e9;
  for (const q of nodesNear(x, y, 90)) { if (q.off || q.r.ramp || overDeck(q.x, q.y, 4) !== null) continue; for (const f of [1, -1]) { const off = q.r.w / 2 - 0.9, px = q.x + q.dy * f * off, py = q.y - q.dx * f * off, d = Math.hypot(px - x, py - y); if (d < bs && nodeRoomy(px, py, 6.5) && !blocked3(px, py, hAt(px, py) + 0.7)) { bs = d; best = { x: px, y: py, angle: Math.atan2(q.dy * f, q.dx * f) }; } } }
  return best;
}
function syncPlaces() {
  const cx = camera.position.x, cz = camera.position.z, t = performance.now() / 1000;
  for (const p of places) { const d = d2(p.x, p.y, cx, cz), on = d < 120 * 120; if (p.g.visible !== on) p.g.visible = on; if (p.wall) for (const m of p.wall) m.visible = d < SIGN_D * SIGN_D; if (on) p.sp.position.y = 2.35 + Math.sin(t * 2 + p.x) * 0.08; }
}
