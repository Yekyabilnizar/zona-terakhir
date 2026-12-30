'use strict';
// ---------- mobil: bentuk badan, kaca, lampu, dan data tiap model ----------
// Nama dan logo asli buatan sendiri. Gaya wajahnya (gril hitam dengan braket perak, lampu tipis di atas, lampu T)
// mengikuti bahasa desain mobil Jepang masa kini. Depan mobil = +z, atas = +y, kiri = +x (setir di kanan).
// Satu bentuk per model dibuat sekali lalu dipakai bersama; hanya cat dan lampu rem yang milik tiap mobil.
const CAR_COLORS = [0xe9ebec, 0xb9bdc1, 0x24272b, 0x9c1c22, 0x1d3f73, 0x5c6b52, 0x7a4a2c, 0xd8dcdf, 0x4a5057, 0xc4641f];
// gh = kaca samping: [z bawah depan, z atas depan, z atas belakang, z bawah belakang]; v = m/s; acc = tarikan; fuel = liter per km dalam game
const CAR_KINDS = {
  kei:    { name: 'Kancil', txt: 'Mobil kota kecil, irit', W: 1.62, f: 1.84, r: -1.82, wf: 1.2, wr: -1.2, R: 0.3, sill: 0.25, nose: 0.86, cowl: 1.0, belt: 0.98, deck: 0.98, roof: 1.66, gh: [1.12, 0.52, -1.5, -1.76], face: 'kei', tail: 'tall', seat: 0.2, v: 30, acc: 6.6, hp: 380, tank: 32, price: 6500, seats: 4 },
  evo:    { name: 'Satria RS', txt: 'Sedan reli, paling lincah', W: 1.82, f: 2.26, r: -2.24, wf: 1.36, wr: -1.31, R: 0.34, sill: 0.2, nose: 0.78, cowl: 0.95, belt: 0.95, deck: 1.02, roof: 1.44, gh: [0.98, 0.32, -0.86, -1.5], face: 'evo', tail: 'wide', wing: true, seat: 0.03, v: 48, acc: 12.5, hp: 520, tank: 48, price: 46000, seats: 5 },
  mpv:    { name: 'Nusa X7', txt: 'Mobil keluarga 7 kursi', W: 1.8, f: 2.3, r: -2.24, wf: 1.42, wr: -1.36, R: 0.34, sill: 0.28, nose: 0.98, cowl: 1.12, belt: 1.06, deck: 1.08, roof: 1.75, gh: [1.36, 0.5, -1.78, -2.14], face: 'shield', tail: 'ell', float: true, clad: true, seat: 0.22, v: 35, acc: 7.8, hp: 520, tank: 45, price: 18000, seats: 7 },
  cross:  { name: 'Lintas X', txt: 'Crossover ringkas', W: 1.82, f: 2.18, r: -2.12, wf: 1.34, wr: -1.31, R: 0.37, sill: 0.3, nose: 1.0, cowl: 1.1, belt: 1.06, deck: 1.08, roof: 1.67, gh: [1.16, 0.38, -1.4, -2.0], face: 'tee', tail: 'tee', clad: true, two: true, seat: 0.2, v: 38, acc: 8.8, hp: 540, tank: 42, price: 26000, seats: 5 },
  suv:    { name: 'Rimba Sport', txt: 'SUV tangguh 4x4', W: 1.86, f: 2.36, r: -2.3, wf: 1.42, wr: -1.38, R: 0.4, sill: 0.38, nose: 1.1, cowl: 1.2, belt: 1.16, deck: 1.18, roof: 1.86, gh: [1.18, 0.46, -1.78, -2.2], face: 'shield', tail: 'tall', clad: true, rails: true, seat: 0.32, v: 39, acc: 8.6, hp: 700, tank: 68, price: 39000, seats: 7 },
  pickup: { name: 'Badak 4x4', txt: 'Pikap kabin ganda', W: 1.86, f: 2.42, r: -2.44, wf: 1.5, wr: -1.42, R: 0.4, sill: 0.4, nose: 1.1, cowl: 1.18, belt: 1.14, deck: 1.16, roof: 1.8, gh: [1.26, 0.6, -0.72, -0.92], face: 'shield', tail: 'tall', clad: true, bed: true, seat: 0.3, v: 37, acc: 8.4, hp: 760, tank: 75, price: 34000, seats: 5 },
  box:    { name: 'Angkut 300', txt: 'Truk boks untuk kurir', W: 1.84, f: 2.3, r: -2.42, wf: 1.36, wr: -1.42, R: 0.36, sill: 0.4, nose: 1.06, cowl: 1.12, belt: 1.12, deck: 0.8, roof: 1.98, gh: [2.18, 1.9, 0.84, 0.8], face: 'cab', tail: 'low', cargo: true, seat: 0.36, sz: 1.35, v: 29, acc: 6.0, hp: 760, tank: 70, price: 22000, seats: 3 },
};
const CAR_MAT = {
  trim: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35, envMap: ENV, envMapIntensity: 0.55 }),
  glass: new T.MeshStandardMaterial({ color: 0x141c24, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.72, envMap: ENV, envMapIntensity: 1.3 }),
  lamp: new T.MeshBasicMaterial({ vertexColors: true }),
  wheel: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35, envMap: ENV, envMapIntensity: 0.6 }),
  shadow: null,
};
const carGeoCache = {};
function carShape(kind) {
  if (carGeoCache[kind]) return carGeoCache[kind];
  const K = CAR_KINDS[kind], hw = K.W / 2, layers = {};
  const C = { black: 0x101113, dark: 0x1d1f22, grey: 0x3c4045, chrome: 0xdfe3e6, silver: 0xa9aeb3, seat: 0x2c2a2b, white: 0xeef3f8, amber: 0xffa030, plate: 0x0f0f10, plateT: 0xf2f2f2, main: 0xc9d6e2 };
  const col = {}; for (const k in C) col[k] = new T.Color(C[k]);
  const L = (n) => layers[n] || (layers[n] = { p: [], n: [], c: [] });
  const _m = new T.Matrix4(), _n = new T.Matrix3(), _v = new T.Vector3();
  const put = (layer, geo, m, c) => {   // add a transformed copy of a shape to a layer
    const G = geo.index ? geo.toNonIndexed() : geo, P = G.attributes.position, N = G.attributes.normal, A = L(layer); _n.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(m); A.p.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); A.n.push(_v.x, _v.y, _v.z); A.c.push(c ? c.r : 1, c ? c.g : 1, c ? c.b : 1); }
  };
  const box = (layer, c, sx, sy, sz, x, y, z, rx, ry, rz) => { _m.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(sx, sy, sz)); put(layer, GEO.box, _m, c); };
  const box2 = (layer, c, sx, sy, sz, x, y, z, rx, ry, rz) => { for (const s of [-1, 1]) box(layer, c, sx, sy, sz, x * s, y, z, rx, (ry || 0) * s, (rz || 0) * s); };
  const V = (a) => new T.Vector3(...a);
  // a bar from a to b: h = size across (towards `up`), t = the other thickness
  const bar = (layer, c, a, b, h, t, up) => {
    const A = V(a), B = V(b), z = B.clone().sub(A), len = z.length(); if (len < 1e-4) return; z.normalize();
    const u = V(up || [0, 1, 0]), x = u.clone().cross(z); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const y = z.clone().cross(x);
    _m.makeBasis(x, y, z).scale(new T.Vector3(t, h, len)).setPosition(A.add(B).multiplyScalar(0.5)); put(layer, GEO.box, _m, c);
  };
  const bar2 = (layer, c, a, b, h, t, up) => { bar(layer, c, a, b, h, t, up); const f = (p) => [-p[0], p[1], p[2]]; bar(layer, c, f(a), f(b), h, t, up ? f(up) : up); };
  const mesh = (layer, verts, faces, c) => {   // smooth shaded triangles
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); g.setIndex(faces); g.computeVertexNormals(); put(layer, g, new T.Matrix4(), c);
  };
  // ---- plan and side curves ----
  const upright = K.face === 'cab' ? 0.2 : 0.4;
  const plan = (z) => { const df = K.f - z, dr = z - K.r, q = (d, D, k) => (d >= D ? 0 : k * Math.pow(1 - d / D, 2.2)); return 1 - q(df, upright, 0.17) - q(dr, 0.34, 0.12); };
  const faceZ = (x, end) => {   // z of the nose (end 1) or tail (-1) skin at lateral distance x
    const D = end > 0 ? upright : 0.34, k = end > 0 ? 0.17 : 0.12, q = clamp((1 - Math.abs(x) / hw) / k, 0, 1), d = D * (1 - Math.pow(q, 1 / 2.2));
    return end > 0 ? K.f - d : K.r + d;
  };
  const F = (x0, y, end, off) => { const x = x0 * 0.972, z = faceZ(x, end), n = clamp((Math.abs(x) / hw - 0.8) / 0.2, 0, 1); return [x + Math.sign(x) * n * (off || 0), y, z + end * (1 - n * 0.4) * (off || 0)]; };
  const strip = (layer, c, end, pts, h, t, off) => {   // a bar that follows the nose or tail, on both sides
    for (let i = 0; i < pts.length - 1; i++) { const n = 4; for (let k = 0; k < n; k++) { const a = k / n, b = (k + 1) / n, P = (q) => F(lerp(pts[i][0], pts[i + 1][0], q), lerp(pts[i][1], pts[i + 1][1], q), end, off === undefined ? 0.012 : off); const steep = Math.abs(pts[i + 1][1] - pts[i][1]) > Math.abs(pts[i + 1][0] - pts[i][0]); bar2(layer, c, P(a), P(b + 0.04), h, t, steep ? [1, 0, 0] : [0, 1, 0]); } }
  };
  const [zA0, zA1, zD1, zD0] = K.gh, Ra = K.R + 0.075;
  const top = (z) => {
    if (z > zA0) { const t = (z - zA0) / (K.f - zA0 || 1); return lerp(K.cowl, K.nose, Math.pow(t, 1.5)) - 0.05 * Math.pow(clamp((z - K.f + 0.14) / 0.14, 0, 1), 2); }
    if (z > zD0) return lerp(K.deck, K.cowl, smooth01(zD0, zD0 + 0.5, z) * 0 + (z - zD0) / (zA0 - zD0));
    return K.deck - 0.03 * Math.pow(clamp((K.r + 0.12 - z) / 0.12, 0, 1), 2);
  };
  const st = [];
  for (let z = K.r; z < K.f; z += 0.16) st.push([z]);
  for (const d of [0, 0.03, 0.08, 0.15, 0.24]) st.push([K.f - d], [K.r + d]);
  for (const w of [K.wf, K.wr]) { for (let i = 1; i < 14; i++) st.push([w + Math.cos(i / 14 * Math.PI) * Ra]); st.push([w - Ra, K.sill], [w - Ra + 0.001, K.R], [w + Ra - 0.001, K.R], [w + Ra, K.sill]); }
  for (const z of [zA0, zD0, zA0 + 0.004, zD0 - 0.004]) st.push([z]);
  st.sort((a, b) => a[0] - b[0]);
  const S = st.filter((s, i) => !i || s[0] - st[i - 1][0] > 0.0005 || s[1] !== undefined).map(([z, y]) => {
    let yb = y; if (yb === undefined) { yb = K.sill + 0.05 * clamp((z - K.f + 0.4) / 0.4, 0, 1) + 0.09 * clamp((K.r + 0.4 - z) / 0.4, 0, 1); for (const w of [K.wf, K.wr]) if (Math.abs(z - w) < Ra) yb = K.R + Math.sqrt(Ra * Ra - (z - w) * (z - w)); }
    return { z, yb };
  });
  const rowsT = [0, 0.18, 0.36, 0.52, 0.66, 0.78, 0.88, 0.95, 1], capF = [0.972, 0.93, 0.8, 0.55, 0.28, 0];
  const sections = S.map(({ z, yb }) => {
    const yt = top(z), ys = yt - 0.075, w = hw * plan(z), pts = [];
    const bulge = [K.wf, K.wr].reduce((a, q) => a + 0.022 * Math.exp(-Math.pow((z - q) / 0.42, 2)), 0);
    for (const t of rowsT) {
      const y = lerp(yb, ys, t), h = (y - K.sill) / (ys - K.sill);
      let x = w - 0.045 * Math.pow(1 - clamp(h / 0.45, 0, 1), 2) - 0.035 * Math.pow(clamp((h - 0.62) / 0.38, 0, 1), 1.6);
      const mid = Math.exp(-Math.pow((z - (K.wf + K.wr) / 2) / 0.75, 2));
      x -= 0.022 * mid * Math.exp(-Math.pow((h - 0.4) / 0.2, 2)) + 0.012 * mid * (h > 0.7 ? 0 : 0.5);
      pts.push([x - 0.02 + bulge, y]);
    }
    for (const f of capF) pts.push([(w - 0.055) * f, yt - (f > 0.95 ? 0.028 : f > 0.9 ? 0.006 : 0) + 0.035 * (1 - f * f) * (z > zA0 || z < zD0 ? 1 : 0)]);
    return pts;
  });
  for (const sg of [-1, 1]) {
    const v = [], f = [], n = sections[0].length;
    sections.forEach((q, i) => q.forEach(([x, y]) => v.push(x * sg, y, S[i].z)));
    for (let i = 0; i < S.length - 1; i++) {
      const cab = S[i].z >= zD0 - 0.002 && S[i + 1].z <= zA0 + 0.002;
      for (let j = 0; j < n - 1; j++) { if (cab && j >= rowsT.length + 1) break; const a = i * n + j, b = a + 1, c = a + n, d = c + 1; if (sg > 0) f.push(a, b, d, a, d, c); else f.push(a, d, b, a, c, d); }
    }
    mesh('paint', v, f);
  }
  for (const end of [0, S.length - 1]) { const q = sections[end], v = [], f = []; q.forEach(([x, y]) => v.push(x, y, S[end].z, -x, y, S[end].z)); for (let j = 0; j < q.length - 1; j++) { const a = j * 2; if (end) f.push(a, a + 3, a + 1, a, a + 2, a + 3); else f.push(a, a + 1, a + 3, a, a + 3, a + 2); } mesh('paint', v, f); }
  // ---- greenhouse ----
  const wb = hw - 0.09, wr = hw - (K.face === 'cab' ? 0.14 : 0.26), yR = K.roof, yr = yR - 0.05;
  const gw = (y) => lerp(wb, wr, clamp((y - K.belt) / (yr - K.belt), 0, 1));
  const A0 = [wb - 0.02, K.cowl - 0.02, zA0], A1 = [wr, yr, zA1], D1 = [wr, yr - 0.015, zD1], D0 = [wb - 0.02, K.deck - 0.02, zD0], m1 = (p) => [-p[0], p[1], p[2]];
  const quad = (layer, a, b, c, d, cc) => mesh(layer, [...a, ...b, ...c, ...d], [0, 1, 2, 0, 2, 3], cc);
  quad('glass', A0, A1, m1(A1), m1(A0)); quad('glass', D0, m1(D0), m1(D1), D1); quad('glass', A0, D0, D1, A1); quad('glass', m1(A0), m1(A1), m1(D1), m1(D0));
  {   // roof: a gently crowned lid with rounded edges
    const v = [], f = [], NZ = 8, xs = [-1, -0.97, -0.85, -0.5, 0, 0.5, 0.85, 0.97, 1];
    for (let i = 0; i <= NZ; i++) { const t = i / NZ, z = lerp(zD1 - 0.05, zA1 + 0.05, t), e = Math.pow(Math.abs(t * 2 - 1), 4); for (const x of xs) v.push(x * (wr + 0.025), yR - 0.055 * Math.pow(Math.abs(x), 6) - 0.05 * e - 0.015 * x * x, z); }
    for (let i = 0; i < NZ; i++) for (let j = 0; j < xs.length - 1; j++) { const a = i * xs.length + j, b = a + 1, c = a + xs.length, d = c + 1; f.push(a, d, b, a, c, d); }
    mesh(K.two ? 'trim' : 'paint', v, f, K.two ? col.black : undefined);
  }
  const P = K.two ? 'trim' : 'paint', pc = K.two ? col.black : undefined, side = [1, 0, 0];
  bar2(P, pc, A0, A1, 0.055, 0.06, side); bar2(P, pc, A1, D1, 0.06, 0.055, side);
  const lat = (z, y) => [gw(y) + 0.004, y, z];
  const zB = lerp(zA0, zD0, K.face === 'cab' ? 0.92 : K.bed ? 0.52 : 0.44), slope = (z0) => lerp(z0, z0 - 0.05, 1);
  if (!K.cargo) bar2('trim', col.black, lat(zB, K.belt), lat(slope(zB), yr), 0.09, 0.03, side);
  if (!K.bed && !K.cargo) {   // rear door edge and the last pillar
    const z2 = lerp(zA0, zD0, K.roof > 1.7 ? 0.74 : 0.8); if (K.roof > 1.6) bar2('trim', col.black, lat(z2, K.belt), lat(z2 - 0.06, yr), 0.07, 0.03, side);
    bar2(K.float ? 'trim' : P, K.float ? col.black : pc, D0, D1, K.roof > 1.6 ? 0.2 : 0.12, 0.05, side);
    if (K.float) bar2('paint', undefined, [gw(yr) - 0.0, yr - 0.02, zD1 + 0.42], [gw(K.belt + 0.3), K.belt + 0.28, zD0 + 0.12], 0.07, 0.06, side);
  } else bar2(P, pc, D0, D1, 0.13, 0.06, side);
  bar2('trim', col.chrome, [wb + 0.004, K.cowl - 0.035, zA0 - 0.05], [wb + 0.004, K.deck - 0.035, zD0 + 0.08], 0.016, 0.02, side);   // belt line
  // ---- sides: door seams, handles, sill, arches, mirrors ----
  const sideX = (z, h) => { let i = 0; while (i < S.length - 2 && S[i + 1].z < z) i++; return sections[i][Math.round(h * (rowsT.length - 1))][0]; };
  const seams = K.cargo ? [1.92, 0.86] : K.bed ? [zA0 - 0.12, zB, zD0 + 0.05] : [zA0 - 0.1, zB, lerp(zA0, zD0, K.roof > 1.7 ? 0.72 : 0.78)];
  for (const z of seams) { if (Math.abs(z - K.wr) < Ra + 0.02 || Math.abs(z - K.wf) < Ra + 0.02) { bar2('trim', col.black, [sideX(z, 0.75) + 0.001, K.R + Ra + 0.06, z], [sideX(z, 1) + 0.001, K.belt - 0.08, z], 0.01, 0.012, side); continue; } let py = K.sill + 0.06; for (let i = 1; i < 7; i++) { const y = lerp(K.sill + 0.06, K.belt - 0.08, i / 6), h0 = (py - K.sill) / (K.belt - 0.075 - K.sill), h1 = (y - K.sill) / (K.belt - 0.075 - K.sill), X = (h) => { const q = h * 8, a = Math.floor(clamp(q, 0, 7)), i0 = S.findIndex((s) => s.z >= z); const pr = sections[i0]; const t = clamp(h, 0, 1); let k = 0; while (k < rowsT.length - 2 && rowsT[k + 1] < t) k++; return lerp(pr[k][0], pr[k + 1][0], (t - rowsT[k]) / (rowsT[k + 1] - rowsT[k])); }; bar2('trim', col.black, [X(h0) + 0.001, py, z], [X(h1) + 0.001, y, z], 0.01, 0.008, side); py = y; } }
  for (const z of seams.slice(1)) box2('trim', K.clad ? col.dark : col.chrome, 0.03, 0.03, 0.17, sideX(z + 0.14, 0.85) + 0.012, K.belt - 0.17, z + 0.14);
  box2('trim', col.dark, 0.05, K.clad ? 0.13 : 0.08, K.wf - K.wr - 2 * Ra, hw - 0.045, K.sill + 0.03, (K.wf + K.wr) / 2);
  if (K.clad) box2('trim', col.silver, 0.012, 0.02, (K.wf - K.wr) * 0.42, hw - 0.012, K.sill + 0.15, (K.wf + K.wr) / 2);
  for (const w of [K.wf, K.wr]) for (const s of [-1, 1]) {
    const g = new T.TorusGeometry(Ra + (K.clad ? 0.022 : 0.006), K.clad ? 0.034 : 0.016, 6, 22, Math.PI + 0.3); g.rotateZ(-0.15); g.rotateY(Math.PI / 2); g.scale(K.clad ? 0.75 : 1, 1, 1);
    put(K.clad ? 'trim' : 'paint', g, new T.Matrix4().makeTranslation(s * (hw - 0.012), K.R, w), K.clad ? col.dark : undefined);
    const well = new T.CylinderGeometry(Ra + 0.02, Ra + 0.02, 0.3, 20, 1, true, -0.1, Math.PI + 0.2); well.rotateZ(Math.PI / 2);
    const inv = well.index.array; for (let i = 0; i < inv.length; i += 3) { const q = inv[i]; inv[i] = inv[i + 1]; inv[i + 1] = q; }
    put('trim', well, new T.Matrix4().makeTranslation(s * (hw - 0.17), K.R, w), col.black);
    box('trim', col.black, 0.05, 0.62, Ra * 2, s * (hw - 0.33), K.R + 0.1, w);
  }
  box2('paint', undefined, 0.2, 0.13, 0.1, hw + 0.07, K.belt + 0.06, zA0 - 0.22 - (K.cargo ? 0.05 : 0)); box2('glass', undefined, 0.17, 0.1, 0.01, hw + 0.07, K.belt + 0.06, zA0 - 0.275 - (K.cargo ? 0.05 : 0));
  // ---- floor, interior ----
  box('trim', col.black, K.W - 0.62, 0.16, K.f - K.r - 0.3, 0, K.sill + 0.12, (K.f + K.r) / 2); box('trim', col.black, K.W - 0.2, 0.06, K.wf - K.wr - 2 * Ra, 0, K.sill + 0.07, (K.f + K.r) / 2);
  const sz = K.sz !== undefined ? K.sz : -0.2, sy = K.seat + 0.48, bk = Math.min(0.62, K.roof - 0.4 - sy);
  const rows = K.cargo || K.bed && 0 ? [0] : K.seats > 5 ? [0, -0.82, -1.5] : [0, -0.82];
  for (const dz of rows) for (const x of [-0.4, 0.4]) { if (sz + dz < zD0 + 0.25 && rows.length > 1 && dz) continue; box('trim', col.seat, 0.48, 0.14, 0.48, x, sy, sz + dz + 0.05); box('trim', col.seat, 0.46, bk, 0.13, x, sy + bk / 2, sz + dz - 0.27, -0.14); box('trim', col.seat, 0.25, 0.15, 0.09, x, sy + bk + 0.07, sz + dz - 0.33, -0.14); }
  const zdash = Math.min(zA0 - 0.12, sz + 0.98); box('trim', col.dark, K.W - 0.24, 0.24, 0.36, 0, K.cowl - 0.12, zdash); box('lamp', new T.Color(0x24506a), 0.24, 0.13, 0.01, 0, K.cowl + 0.02, zdash - 0.19, -0.2);
  { const g = new T.TorusGeometry(0.17, 0.018, 6, 20); put('trim', g, new T.Matrix4().compose(new T.Vector3(-0.42, Math.min(K.cowl + 0.02, sy + 0.42), sz + 0.56), new T.Quaternion().setFromEuler(new T.Euler(-0.45, 0, 0)), new T.Vector3(1, 1, 1)), col.black); }
  // ---- nose ----
  const yN = K.nose - 0.06, yb = K.sill + 0.05, face = K.face;
  const mirrorPanel = (pts, c, off) => { const v = [], f = []; const n = 7; for (const [x, y] of pts) for (let i = 0; i <= n; i++) v.push(...F(lerp(-x, x, i / n), y, 1, off)); for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, q = a + n + 1, d = q + 1; f.push(a, b, d, a, d, q); } mesh('trim', v, f, c); };   // pts: half width at rising heights
  const lampBox = (x, y, w, h, c) => { const p = F(x, y, 1, 0.012), a = Math.atan2(F(x + 0.05, y, 1)[2] - F(x - 0.05, y, 1)[2], -0.1) ; for (const s of [-1, 1]) box('lamp', c, w, h, 0.035, p[0] * s, p[1], p[2], 0, s * (Math.PI - a) * -1, 0); };
  if (face === 'shield' || face === 'tee' || face === 'cab') {
    const wTop = face === 'cab' ? 0.5 : 0.44;
    mirrorPanel([[0.5, yb + 0.04], [0.42, yb + 0.2], [0.4, lerp(yb, yN, 0.55)], [wTop, yN - 0.02]], col.black, 0.008);
    const nb = 4; for (let i = 0; i < nb; i++) strip('trim', i ? col.grey : col.chrome, 1, [[0, yN - 0.045 - i * 0.075], [wTop - 0.02 - i * 0.012, yN - 0.045 - i * 0.075]], 0.022, 0.03, 0.012);
    // silver brackets that hold the grille from both sides
    const yM = lerp(yb, yN, 0.42);
    strip('trim', col.chrome, 1, [[0.62, yN - 0.13], [0.45, yM + 0.06], [0.45, yM - 0.05], [0.6, yb + 0.05]], 0.05, 0.04, 0.02);
    strip('trim', col.silver, 1, [[0, yb + 0.035], [0.46, yb + 0.035]], 0.06, 0.04, 0.01);
    if (face === 'tee') {   // T-shaped lamps
      strip('lamp', col.white, 1, [[0.5, yN - 0.03], [hw * 0.985, yN - 0.03]], 0.026, 0.03); strip('lamp', col.white, 1, [[0.7, yN - 0.03], [0.7, yM - 0.02]], 0.03, 0.03); strip('lamp', col.white, 1, [[0.7, lerp(yN, yM, 0.55)], [hw * 0.97, lerp(yN, yM, 0.55)]], 0.02, 0.03);
      lampBox(0.79, lerp(yN, yM, 0.3), 0.1, 0.07, col.main); lampBox(0.79, lerp(yN, yM, 0.85), 0.1, 0.06, col.main);
    } else {
      strip('trim', col.black, 1, [[0.47, yN - 0.05], [hw * 0.985, yN - 0.03]], 0.1, 0.03, 0.006);
      strip('lamp', col.white, 1, [[0.48, yN - 0.03], [hw * 0.985, yN - 0.005]], 0.024, 0.03, 0.02);
      strip('trim', col.black, 1, [[0.71, yM + 0.08], [0.71, yb + 0.1]], 0.2, 0.03, 0.006);
      lampBox(0.71, yM + 0.03, 0.13, 0.085, col.main); lampBox(0.71, yM - 0.08, 0.13, 0.07, col.main); lampBox(0.71, yb + 0.12, 0.13, 0.025, col.amber);
    }
  } else if (face === 'evo') {
    mirrorPanel([[0.6, yb + 0.02], [0.5, yb + 0.22], [0.3, lerp(yb, yN, 0.62)], [0.36, yN - 0.03]], col.black, 0.008);
    for (let i = 0; i < 4; i++) strip('trim', col.grey, 1, [[0, yb + 0.06 + i * 0.07], [0.52 - i * 0.04, yb + 0.06 + i * 0.07]], 0.014, 0.03, 0.012);
    strip('paint', undefined, 1, [[0, lerp(yb, yN, 0.63)], [0.36, lerp(yb, yN, 0.63)]], 0.07, 0.03, 0.012);
    strip('trim', col.chrome, 1, [[0.4, yN - 0.05], [0.34, lerp(yb, yN, 0.62)], [0.6, yb + 0.05]], 0.022, 0.03, 0.02);
    strip('trim', col.black, 1, [[0.43, yN - 0.09], [hw * 0.985, yN - 0.05]], 0.15, 0.03, 0.004); strip('lamp', col.white, 1, [[0.44, yN - 0.15], [0.62, yN - 0.16], [hw * 0.98, yN - 0.05]], 0.02, 0.03, 0.016);
    lampBox(0.57, yN - 0.085, 0.1, 0.075, col.main); lampBox(0.72, yN - 0.07, 0.09, 0.07, col.main); strip('trim', col.black, 1, [[0.72, yb + 0.12], [0.8, yb + 0.12]], 0.16, 0.03, 0.004);
    strip('trim', col.black, 1, [[0, yb - 0.03], [0.8, yb - 0.03]], 0.03, 0.12, 0.02);   // splitter
    // bonnet vents
    const hoodA = Math.atan2(K.cowl - K.nose, K.f - zA0); box('trim', col.black, 0.34, 0.02, 0.2, 0, top(1.62) + 0.032, 1.62, hoodA); box2('trim', col.black, 0.16, 0.02, 0.26, 0.46, top(1.5) + 0.02, 1.5, hoodA, 0.12); for (let i = 0; i < 3; i++) box('trim', col.grey, 0.32, 0.026, 0.02, 0, top(1.56 + i * 0.06) + 0.034, 1.56 + i * 0.06, hoodA);
  } else {
    mirrorPanel([[0.42, yb + 0.03], [0.46, yb + 0.24]], col.black, 0.008); strip('trim', col.black, 1, [[0, yN - 0.12], [0.34, yN - 0.12]], 0.05, 0.03, 0.006); strip('trim', col.chrome, 1, [[0, yb + 0.26], [0.47, yb + 0.26], [0.56, yb + 0.06]], 0.022, 0.03, 0.014);
    lampBox(0.58, yN - 0.12, 0.2, 0.17, col.main); strip('lamp', col.white, 1, [[0.47, yN - 0.03], [hw * 0.97, yN - 0.03]], 0.02, 0.03, 0.02); lampBox(0.66, yb + 0.12, 0.1, 0.05, col.amber);
  }
  const plate = (end, y) => { const p = end > 0 ? K.f + 0.028 : K.r - 0.022; box('trim', col.plate, 0.44, 0.12, 0.012, 0, y, p); box('trim', col.plateT, 0.34, 0.045, 0.014, 0, y + 0.01, p + end * 0.002); box('trim', col.plateT, 0.16, 0.018, 0.014, 0, y - 0.037, p + end * 0.002); };
  plate(1, yb + (face === 'evo' ? 0.31 : 0.13));
  // ---- tail ----
  const yD = K.deck - 0.05, red = new T.Color(0xffffff), tl = K.tail, yT = K.cargo ? 0.66 : yD;
  if (tl === 'wide') { strip('tail', red, -1, [[0.36, yD - 0.13], [hw * 0.985, yD - 0.1]], 0.12, 0.03); strip('trim', col.black, -1, [[0, yD - 0.14], [0.36, yD - 0.14]], 0.05, 0.03); strip('trim', col.black, -1, [[0, yb + 0.12], [0.62, yb + 0.12]], 0.18, 0.04, 0.006); for (const s of [-1, 1]) { const g = new T.CylinderGeometry(0.055, 0.055, 0.1, 14); g.rotateX(Math.PI / 2); put('trim', g, new T.Matrix4().makeTranslation(s * 0.5, yb + 0.07, K.r - 0.03), col.chrome); } }
  if (tl === 'tee') { strip('tail', red, -1, [[0.34, yD - 0.08], [hw * 0.985, yD - 0.08]], 0.045, 0.04); strip('tail', red, -1, [[0.7, yD - 0.08], [0.7, yD - 0.36]], 0.06, 0.04); strip('tail', red, -1, [[0.7, yD - 0.2], [hw * 0.98, yD - 0.2]], 0.035, 0.04); }
  if (tl === 'ell') { strip('tail', red, -1, [[0.3, yD - 0.09], [hw * 0.985, yD - 0.07]], 0.06, 0.04); strip('tail', red, -1, [[0.74, yD - 0.07], [0.76, yD - 0.38]], 0.07, 0.04); strip('trim', col.chrome, -1, [[0, yD - 0.09], [0.3, yD - 0.09]], 0.03, 0.03); }
  if (tl === 'tall') { strip('tail', red, -1, [[0.8, yD + 0.02], [0.79, lerp(yb, yD, 0.24)]], 0.1, 0.05); if (!K.bed) strip('trim', col.chrome, -1, [[0, yD - 0.17], [0.42, yD - 0.17]], 0.035, 0.03); }
  if (tl === 'low') strip('tail', red, -1, [[0.52, 0.6], [0.8, 0.6]], 0.09, 0.05);
  if (tl !== 'wide') { strip('trim', col.dark, -1, [[0, yb + 0.05], [hw * 0.98, yb + 0.05]], 0.16, 0.05, 0.01); strip('trim', col.silver, -1, [[0, yb + 0.03], [0.4, yb + 0.03]], 0.06, 0.04, 0.03); }
  plate(-1, K.cargo ? yT - 0.02 : tl === 'wide' ? yD - 0.31 : lerp(yb, yD, 0.5));
  // ---- extras ----
  if (K.wing) { const y = K.deck + 0.31, z = K.r + 0.18; box2('trim', col.black, 0.035, 0.3, 0.2, 0.5, K.deck + 0.15, z + 0.02, 0.12); box('paint', undefined, 1.56, 0.03, 0.27, 0, y, z, 0.1); box('paint', undefined, 1.56, 0.02, 0.08, 0, y + 0.035, z - 0.13, 0.6); box2('paint', undefined, 0.02, 0.16, 0.3, 0.785, y - 0.01, z); }
  else if (!K.bed && !K.cargo) { box(P, pc, wr * 2 - 0.04, 0.035, 0.2, 0, yR - 0.055, zD1 - 0.12, 0.12); box('tail', red, 0.3, 0.018, 0.02, 0, yR - 0.08, zD1 - 0.22); }
  if (K.rails || K.clad && !K.bed && K.roof > 1.7) bar2('trim', col.silver, [wr - 0.06, yR + 0.025, zA1 - 0.15], [wr - 0.06, yR + 0.015, zD1 + 0.2], 0.03, 0.035);
  if (K.bed) { box('trim', col.black, K.W - 0.34, 0.02, zD0 - K.r - 0.22, 0, K.deck + 0.03, (zD0 + K.r) / 2); bar2('trim', col.dark, [hw - 0.12, K.deck + 0.035, zD0 - 0.02], [hw - 0.12, K.deck + 0.035, K.r + 0.08], 0.05, 0.09); bar('trim', col.dark, [-hw + 0.1, K.deck + 0.03, K.r + 0.07], [hw - 0.1, K.deck + 0.03, K.r + 0.07], 0.04, 0.08); const zs = zD0 - 0.2; bar2('trim', col.black, [0.62, K.deck, zs - 0.25], [0.58, K.deck + 0.56, zs], 0.07, 0.07); bar('trim', col.black, [-0.6, K.deck + 0.56, zs], [0.6, K.deck + 0.56, zs], 0.07, 0.07); }
  if (K.cargo) { const z0 = K.r + 0.02, z1 = 0.72, h = 1.5, y = 0.84 + h / 2; box('box', undefined, K.W + 0.04, h, z1 - z0, 0, y, (z0 + z1) / 2); for (const s of [-1, 1]) for (const yy of [0.86, 0.84 + h - 0.02]) box('trim', col.silver, 0.03, 0.05, z1 - z0 + 0.03, s * (hw + 0.02), yy, (z0 + z1) / 2); for (const x of [-hw, -0.01, hw]) box('trim', col.silver, 0.04, h, 0.03, x, y, z0 - 0.01); box2('trim', col.grey, 0.025, h * 0.8, 0.03, 0.12, y, z0 - 0.03); box('stripe', undefined, K.W + 0.05, 0.2, z1 - z0 - 0.02, 0, y - 0.3, (z0 + z1) / 2); }
  // ---- wheel ----
  const R = K.R, wh = { p: [], n: [], c: [] }; layers.wheel = wh;
  { const g = new T.LatheGeometry([[R * 0.66, -0.105], [R * 0.93, -0.11], [R * 0.99, -0.085], [R, -0.05], [R, 0.05], [R * 0.99, 0.085], [R * 0.93, 0.11], [R * 0.66, 0.105]].map(([x, y]) => new T.Vector2(x, y)), 26); g.rotateZ(Math.PI / 2); put('wheel', g, new T.Matrix4(), col.black);
    const rim = new T.CylinderGeometry(R * 0.7, R * 0.7, 0.13, 24); rim.rotateZ(Math.PI / 2); put('wheel', rim, new T.Matrix4(), col.dark);
    const n = K.wing ? 10 : K.cargo ? 0 : K.clad ? 6 : 5, sc = K.cargo ? col.silver : col.chrome;
    for (const s of [-1, 1]) {
      const ringG = new T.TorusGeometry(R * 0.68, 0.014, 5, 26); ringG.rotateY(Math.PI / 2); put('wheel', ringG, new T.Matrix4().makeTranslation(s * 0.098, 0, 0), sc);
      for (let i = 0; i < n; i++) for (const k of K.wing ? [0] : [-0.11, 0.11]) { const a = i / n * Math.PI * 2 + k; box('wheel', sc, 0.022, R * 0.64, K.wing ? 0.024 : 0.034, s * 0.085, Math.cos(a) * R * 0.35, Math.sin(a) * R * 0.35, a - k * 1.4); }
      if (K.cargo) for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, g2 = new T.CylinderGeometry(0.035, 0.035, 0.02, 8); g2.rotateZ(Math.PI / 2); put('wheel', g2, new T.Matrix4().makeTranslation(s * 0.075, Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.45), col.silver); }
      const hub = new T.CylinderGeometry(R * 0.17, R * 0.2, 0.03, 12); hub.rotateZ(s * Math.PI / 2); put('wheel', hub, new T.Matrix4().makeTranslation(s * 0.095, 0, 0), sc);
    } }
  const out = {};
  for (const n in layers) { const A = layers[n], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(A.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(A.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(A.c, 3)); g.computeBoundingSphere(); out[n] = g; }
  return carGeoCache[kind] = out;
}
const carExtra = {};
function buildCar(kind, color, role) {
  if (!CAR_KINDS[kind]) kind = 'mpv';
  const K = CAR_KINDS[kind], G = carShape(kind), g = new T.Group(), body = new T.Group(); g.add(body);
  const paint = new T.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.08, envMap: ENV, envMapIntensity: 0.95 });
  if (MOBILE) { paint.clearcoat = 0; paint.roughness = 0.26; }
  const tail = new T.MeshBasicMaterial({ color: 0x8c0d10 });
  const mats = { paint, tail, trim: CAR_MAT.trim, glass: CAR_MAT.glass, lamp: CAR_MAT.lamp };
  const add = (geo, mat, to, shadow) => { const m = new T.Mesh(geo, mat); m.castShadow = !!shadow; to.add(m); return m; };
  for (const n of ['paint', 'trim', 'lamp', 'tail', 'glass']) if (G[n]) add(G[n], mats[n], body, n === 'paint' || n === 'trim');
  if (G.box) { add(G.box, carExtra.box || (carExtra.box = std({ color: 0xf0f1ef, roughness: 0.6 })), body, true); add(G.stripe, paint, body); }
  if (!CAR_MAT.shadow) CAR_MAT.shadow = new T.MeshBasicMaterial({ map: contactShadowTex(), transparent: true, depthWrite: false, opacity: 0.75 });
  const cs = add(carExtra.quad || (carExtra.quad = new T.PlaneGeometry(1, 1)), CAR_MAT.shadow, g); cs.rotation.x = -Math.PI / 2; cs.position.set(0, 0.04, (K.f + K.r) / 2); cs.scale.set(K.W + 0.6, K.f - K.r + 0.6, 1); cs.renderOrder = -1;
  const wheels = [];
  for (const [x, z] of [[-1, K.wf], [1, K.wf], [-1, K.wr], [1, K.wr]]) { const pivot = new T.Group(); pivot.position.set(x * (K.W / 2 - 0.135), K.R, z); g.add(pivot); wheels.push({ pivot, wheel: add(G.wheel, CAR_MAT.wheel, pivot, true), front: z > 0 }); }
  g.userData = { wheels, paint, body, tail, kind };
  if (role) carRole(g, K, role);
  return g;
}
// police light bar and stripes, taxi roof sign, ambulance markings
function carRole(g, K, role) {
  const b = g.userData.body, zc = (K.gh[1] + K.gh[2]) / 2 + 0.3, y = K.roof;
  const E = carExtra, B = (mat, sx, sy, sz, x, yy, z) => { const m = part(GEO.box, mat, sx, sy, sz, x, yy, z); b.add(m); return m; };
  E.dark = E.dark || std({ color: 0x17181a, roughness: 0.6 }); E.label = E.label || {};
  const label = (key, text, fg, bg, w, h, x, yy, z, ry) => {
    if (!E.label[key]) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const q = c.getContext('2d'); if (bg) { q.fillStyle = bg; q.fillRect(0, 0, 256, 64); } q.fillStyle = fg; q.font = '900 46px system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, 128, 35, 244); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; E.label[key] = new T.MeshBasicMaterial({ map: t, transparent: !bg, side: T.DoubleSide }); }
    const m = new T.Mesh(E.quad || (E.quad = new T.PlaneGeometry(1, 1)), E.label[key]); m.scale.set(w, h, 1); m.position.set(x, yy, z); m.rotation.y = ry; b.add(m);
  };
  const W2 = K.W / 2 + 0.008;
  if (role === 'police' || role === 'ambulance') {
    B(E.dark, 1.05, 0.05, 0.24, 0, y + 0.03, zc);
    E.red = E.red || new T.MeshBasicMaterial({ color: 0xff2a22 }); E.blue = E.blue || new T.MeshBasicMaterial({ color: 0x2a6cff });
    g.userData.beacon = [B(E.red, 0.46, 0.1, 0.2, 0.26, y + 0.1, zc), B(role === 'police' ? E.blue : E.red, 0.46, 0.1, 0.2, -0.26, y + 0.1, zc)];
    for (const s of [-1, 1]) label(role, role === 'police' ? 'POLISI' : 'AMBULANS', role === 'police' ? '#ffffff' : '#c8161d', role === 'police' ? '#1d3f73' : null, 1.05, 0.22, s * W2, K.belt - 0.3, -0.05, s * Math.PI / 2);
  } else if (role === 'taxi') {
    B(E.dark, 0.62, 0.03, 0.2, 0, y + 0.02, zc); label('taxi', 'TAKSI', '#14233c', '#ffe9a0', 0.6, 0.17, 0, y + 0.12, zc + 0.05, 0); label('taxi', '', '', '', 0.6, 0.17, 0, y + 0.12, zc - 0.05, Math.PI);
    for (const s of [-1, 1]) label('taxi2', 'TAKSI KOTA', '#ffffff', null, 0.95, 0.2, s * W2, K.belt - 0.3, -0.05, s * Math.PI / 2);
  }
}
// small picture of a car for shops
const carThumbs = {};
function carThumb(kind, color) {
  const key = kind + color; if (carThumbs[key]) return carThumbs[key];
  const w = 360, h = 170, sc = new T.Scene(); sc.add(new T.HemisphereLight(0xe8f0ff, 0x606870, 2)); const k = new T.DirectionalLight(0xffffff, 2.6); k.position.set(3, 5, 4); sc.add(k);
  const cam = new T.PerspectiveCamera(kind === 'kei' ? 19 : 21, w / h, 0.1, 40); cam.position.set(5.6, 2.6, 8.6); cam.lookAt(0, 0.78, 0);
  const car = buildCar(kind, color); sc.add(car);
  const rt = new T.WebGLRenderTarget(w, h, { samples: 4 }), px = new Uint8Array(w * h * 4), prev = renderer.getRenderTarget(), al = renderer.getClearAlpha();
  rt.texture.colorSpace = T.SRGBColorSpace; const sh = renderer.shadowMap.enabled; 
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); renderer.setRenderTarget(prev); renderer.setClearAlpha(al); rt.dispose(); car.userData.paint.dispose(); car.userData.tail.dispose();
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const q = cv.getContext('2d'), im = q.createImageData(w, h);
  for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  q.putImageData(im, 0, 0);
  return carThumbs[key] = cv.toDataURL();
}
