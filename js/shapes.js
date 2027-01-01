'use strict';
// ---------- bentuk pohon, semak, palem, trotoar, dan tembok rumah ----------
// Daun memakai kartu bertekstur (bukan bola), jadi pohon tampak rimbun dengan segitiga lebih sedikit.
// Each card is built twice, once per side, with the same outward normal: both sides are lit like one soft crown.
{
  const seeded = mulberry32(81), R = (a, b) => a + seeded() * (b - a);
  const leafCard = (long) => canvasTex(256, (g, s) => {
    g.clearRect(0, 0, s, s); g.fillStyle = 'rgba(150,150,140,0.01)'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 230; i++) {
      const a = R(0, 6.3), r = Math.sqrt(seeded()) * s * 0.4, x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r, l = R(11, 19), v = Math.round(R(135, 250) - i * 0.05);
      g.save(); g.translate(x, y); g.rotate(a + R(-0.9, 0.9)); g.fillStyle = `rgb(${v},${v},${Math.round(v * 0.9)})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill();
      g.strokeStyle = 'rgba(60,70,40,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore();
    }
  });
  const frondTex = canvasTex(256, (g, s) => {
    g.clearRect(0, 0, s, s); g.lineCap = 'round';
    for (let i = 0; i < 46; i++) for (const k of [-1, 1]) { const t = i / 46, x = 6 + t * (s - 12), l = s * 0.44 * Math.pow(Math.sin(Math.PI * (0.1 + t * 0.86)), 0.7), v = Math.round(R(150, 245)); g.strokeStyle = `rgb(${v},${v},${Math.round(v * 0.85)})`; g.lineWidth = R(3, 5); g.beginPath(); g.moveTo(x, s / 2); g.quadraticCurveTo(x + l * 0.35, s / 2 + k * l * 0.5, x + l * 0.55, s / 2 + k * l); g.stroke(); }
    g.strokeStyle = '#d8d2a0'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, s / 2); g.lineTo(s - 8, s / 2); g.stroke();
  });
  const cards = (n, size, seed) => {
    const P = [], N = [], U = [], C = [], I = [], rnd = mulberry32(seed), q = (a, b) => a + rnd() * (b - a), d = new T.Vector3(), u = new T.Vector3(), w = new T.Vector3(), f = new T.Vector3();
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + seed, r = Math.sqrt(1 - y * y); d.set(Math.cos(a) * r, y, Math.sin(a) * r);
      f.set(d.x + q(-0.55, 0.55), d.y + q(-0.35, 0.55), d.z + q(-0.55, 0.55)).normalize(); u.set(q(-1, 1), q(-1, 1), q(-1, 1)).cross(f).normalize(); w.crossVectors(f, u);
      const k = q(0.6, 0.78), sz = size * q(0.85, 1.15), sh = 0.62 + 0.38 * (y * 0.5 + 0.5);
      for (const back of [0, 1]) {
        const o = P.length / 3; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(d.x * k + (u.x * x + w.x * z) * sz, d.y * k + (u.y * x + w.y * z) * sz, d.z * k + (u.z * x + w.z * z) * sz); N.push(d.x, d.y * 0.7 + 0.35, d.z); U.push((x + 1) / 2, (z + 1) / 2); C.push(sh, sh, sh); }
        if (back) I.push(o, o + 2, o + 1, o, o + 3, o + 2); else I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
    }
    return geoOf(P, N, U, C, I);
  };
  const geoOf = (P, N, U, C, I) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
  GEO.crown = cards(MOBILE ? 20 : 30, 0.5, 5); GEO.crownLo = cards(10, 0.72, 5); GEO.bush = cards(MOBILE ? 14 : 20, 0.55, 9); GEO.bushLo = cards(7, 0.8, 9);
  const leaf = leafCard();
  for (const m of [MAT.crown, MAT.bush]) { m.map = leaf; m.alphaTest = 0.42; m.roughness = 0.9; m.needsUpdate = true; }
  // palm crown: arched fronds, each a strip of 4 quads that droops and folds a little along its rib
  const palm = (n) => {
    const P = [], N = [], U = [], C = [], I = [];
    for (let k = 0; k < n; k++) {
      const a = k * 2.39996, up = 0.75 - 1.05 * (k / n), L = 1, ca = Math.cos(a), sa = Math.sin(a), rows = [];
      let x = 0.05, y = 0, t = up; for (let i = 0; i <= 4; i++) { rows.push([x, y]); x += Math.cos(t) * L / 4; y += Math.sin(t) * L / 4; t -= 0.42; }
      for (const back of [0, 1]) for (const s of [-1, 1]) {
        const o = P.length / 3; rows.forEach(([x, y], i) => { const wd = 0.27, fold = 0.1; for (const e of [0, 1]) { const ox = -sa * wd * e * s, oz = ca * wd * e * s; P.push(ca * x + ox, y - fold * e, sa * x + oz); N.push(ca * 0.25, 0.95, sa * 0.25); U.push(i / 4, 0.5 + 0.5 * e * s); const c = 0.75 + 0.25 * i / 4; C.push(c, c, c); } });
        for (let i = 0; i < 4; i++) { const p = o + i * 2, f = (s > 0) !== !!back; if (f) I.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); else I.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
      }
    }
    return geoOf(P, N, U, C, I);
  };
  GEO.palm = palm(13); GEO.palmLo = palm(8);
  MAT.palm = std({ color: 0xffffff, map: frondTex, vertexColors: true, alphaTest: 0.35, roughness: 0.85 });
  MAT.palmTrunk = std({ color: 0x94795a, roughness: 1 });
  GEO.palmTrunk = (() => { const g = new T.CylinderGeometry(0.55, 1, 1, MOBILE ? 5 : 7, 5, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.1 * (Math.round((p.getY(i) + 0.5) * 5) % 2); p.setX(i, p.getX(i) * k + 0); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return g; })();
  // pavers for the pavements, plaster and real brick for the houses, clay roof tiles
  TEX.pave = canvasTex(256, (g, s) => {
    noiseFill(g, s, '#bdb9b1', ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.09)'], 1500, 2, 2);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = `rgba(${seeded() < 0.5 ? '255,250,240' : '70,62,54'},${R(0.03, 0.12)})`; g.fillRect(x * 64, y * 64, 64, 64); }
    g.fillStyle = 'rgba(70,66,60,0.5)'; for (let i = 0; i < 4; i++) { g.fillRect(0, i * 64, s, 2); g.fillRect(i * 64, 0, 2, s); }
  });
  MAT.pave = std({ map: TEX.pave, roughness: 0.92 });
  MAT.wall.map = TEX.wall = canvasTex(256, (g, s) => {
    noiseFill(g, s, '#eceae4', ['rgba(120,110,95,0.05)', 'rgba(255,255,255,0.16)', 'rgba(90,84,74,0.035)'], 2600, 3, 3);
    for (let i = 0; i < 9; i++) { const gr = g.createLinearGradient(0, 0, 0, R(60, 170)), x = R(0, s); gr.addColorStop(0, 'rgba(90,80,66,0.13)'); gr.addColorStop(1, 'rgba(90,80,66,0)'); g.fillStyle = gr; g.fillRect(x, 0, R(3, 12), 170); }
    g.fillStyle = '#a39c90'; g.fillRect(0, s - 30, s, 30); g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, s - 31, s, 2);
  });
  MAT.brick.map = TEX.brick = canvasTex(256, (g, s) => {
    g.fillStyle = '#cfc6b8'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 20; y++) for (let x = -1; x < 6; x++) { const v = R(-18, 18); g.fillStyle = `rgb(${Math.round(176 + v)},${Math.round(104 + v * 0.8)},${Math.round(78 + v * 0.7)})`; g.fillRect(x * 51.2 + (y % 2) * 25.6 + 1, y * 12.8 + 1, 49, 10.6); }
    g.fillStyle = '#9b948a'; g.fillRect(0, s - 26, s, 26);
  });
  TEX.tiles = canvasTex(256, (g, s) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const gr = g.createLinearGradient(x * 32, 0, x * 32 + 32, 0), v = R(0.86, 1), c = (k) => `rgb(${Math.round(255 * k * v)},${Math.round(252 * k * v)},${Math.round(248 * k * v)})`; gr.addColorStop(0, c(0.55)); gr.addColorStop(0.35, c(1)); gr.addColorStop(1, c(0.6)); g.fillStyle = gr; g.fillRect(x * 32, y * 32, 32, 32); g.fillStyle = 'rgba(30,15,8,0.5)'; g.fillRect(x * 32, y * 32 + 28, 32, 4); }
  });
  MAT.tiles = std({ color: 0xffffff, map: TEX.tiles, roughness: 0.9 });
}
// a hipped roof over a w x h house: eaves 0.55 m out, about 28 degrees; merged per map tile
const TILE_C = [0xb5573a, 0xa8482f, 0x8f4a36, 0xc0693f, 0x6b6f75, 0x7a5a48];
const pitched = (b) => !b.tower && !b.station && b.rh && b.gz !== undefined && !(b.keep) && (b.estate || Math.abs(Math.floor(b.x * 3.7 + b.y * 1.9)) % 10 < 7);
function buildTiledRoofs() {
  const B = new Map(), col = new T.Color();
  for (const b of buildings) {
    if (!pitched(b)) continue; const k = Math.floor(b.x / INST_TILE) + ',' + Math.floor(b.y / INST_TILE); let q = B.get(k); if (!q) B.set(k, q = { P: [], U: [], C: [], I: [] });
    const e = 0.75, x0 = b.x - e, x1 = b.x + b.w + e, y0 = b.y - e, y1 = b.y + b.h + e, W = x1 - x0, H = y1 - y0, hw = Math.min(W, H) / 2, z0 = b.gz + b.rh + 0.28, z1 = z0 + hw * 0.52, hor = W >= H, cy = (y0 + y1) / 2, cx = (x0 + x1) / 2;
    const r0 = hor ? [x0 + hw, cy] : [cx, y0 + hw], r1 = hor ? [x1 - hw, cy] : [cx, y1 - hw]; col.setHex(TILE_C[Math.abs(Math.floor(b.x * 5.1 + b.y * 2.3)) % TILE_C.length]);
    const face = (pts, ux, uy) => { const o = q.P.length / 3, sl = Math.hypot(1, 0.52); for (const [x, y, z] of pts) { q.P.push(x, z, y); q.U.push((x * ux + y * uy) / 2.2, ((z - z0) / 0.52) * sl / 2.2); q.C.push(col.r, col.g, col.b); } for (let i = 1; i < pts.length - 1; i++) q.I.push(o, o + i, o + i + 1); };
    const a = [x0, y0, z0], c = [x1, y0, z0], d = [x1, y1, z0], f = [x0, y1, z0], m = [...r0, z1], n = [...r1, z1];
    if (hor) { face([c, a, m, n], 1, 0); face([f, d, n, m], 1, 0); face([a, f, m], 0, 1); face([d, c, n], 0, 1); } else { face([c, a, m], 1, 0); face([f, d, n], 1, 0); face([a, f, n, m], 0, 1); face([d, c, m, n], 0, 1); }
    // soffit under the eaves
    { const o = q.P.length / 3; for (const [x, y, z] of [a, c, d, f]) { q.P.push(x, z, y); q.U.push(0.02, 0.02); q.C.push(0.5, 0.47, 0.42); } q.I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  }
  for (const q of B.values()) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(q.P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(q.U, 2)); g.setAttribute('color', new T.Float32BufferAttribute(q.C, 3)); g.setIndex(q.I); g.computeVertexNormals(); MAT.tiles.vertexColors = true; const m = new T.Mesh(g, MAT.tiles); m.castShadow = m.receiveShadow = true; m.userData.own = true; worldGroup.add(m); }
}
