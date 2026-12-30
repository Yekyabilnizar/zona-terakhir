'use strict';
// ---------- warga kota: tubuh berpakaian biasa di atas kerangka (rig) yang sama dengan karakter utama ----------
// Seluruh badan adalah satu mesh berwarna per titik (kulit, baju, celana, sepatu, rambut), dibuat dari cincin di
// sekeliling tulang. Ruang mesh: x = kanan, y = depan, z = atas, dalam sentimeter (pose T).
const CIV_SEG = 14;
const TOPS = { kaos: 'Kaos', kemeja: 'Kemeja', jaket: 'Jaket' }, BOTTOMS = { panjang: 'Celana panjang', pendek: 'Celana pendek', rok: 'Rok' };
const HAIRS = { pendek: 'Pendek', cepak: 'Cepak', panjang: 'Panjang', cepol: 'Cepol', hijab: 'Hijab', topi: 'Topi', botak: 'Botak' };
const CIV_C = {
  top: [0xe8e4da, 0x2f4d73, 0x8e2f2f, 0x3d6b4f, 0xd9a441, 0x30343b, 0x9fb8c9, 0xc96f4a, 0x6a4a7a, 0xf4f4f4, 0x557a8a, 0xb9455b],
  bottom: [0x27303f, 0x3a3a3c, 0x6b5a44, 0x4a5a70, 0x1f2226, 0x8a7a5e],
  shoe: [0x1c1c1e, 0xe9e9e9, 0x5a3a26, 0x8a2a2a], hair: [0x120e0c, 0x1d1612, 0x3a2618, 0x5a5552],
};
const DEFAULT_CIV = { female: false, skin: 0xc68e64, top: 'kemeja', topC: 0x2f4d73, bottom: 'panjang', botC: 0x27303f, shoeC: 0xe9e9e9, hair: 'pendek', hairC: 0x1d1612 };
const COP_LOOK = { civ: true, female: false, skin: 0xb67a50, top: 'kemeja', topC: 0x8f7a58, bottom: 'panjang', botC: 0x3b2f26, shoeC: 0x141414, hair: 'topi', hairC: 0x2b231d, beltC: 0x101010, badge: true };
const MEDIC_LOOK = { civ: true, female: false, skin: 0xc68e64, top: 'kaos', topC: 0xf2f2f2, bottom: 'panjang', botC: 0x24507a, shoeC: 0x1c1c1e, hair: 'pendek', hairC: 0x1d1612, badge: true };
function civLook() {
  const f = Math.random() < 0.48, hair = f ? weighted({ panjang: 30, cepol: 22, hijab: 40, pendek: 8 }) : weighted({ pendek: 52, cepak: 22, topi: 20, botak: 6 });
  const bottom = f ? weighted({ panjang: 55, rok: 45 }) : weighted({ panjang: 74, pendek: 26 });
  return { civ: true, female: f, skin: pick(SKIN_TONES), top: hair === 'hijab' ? 'kemeja' : pick(Object.keys(TOPS)), topC: pick(CIV_C.top), bottom: hair === 'hijab' && bottom === 'pendek' ? 'panjang' : bottom,
    botC: pick(CIV_C.bottom), shoeC: pick(CIV_C.shoe), hair, hairC: hair === 'hijab' || hair === 'topi' ? pick(CIV_C.top) : pick(CIV_C.hair) };
}
// a fixed cast of townspeople, so their body shapes are made once and reused
const civCast = [];
function castLook() {
  if (civCast.length < 22) { const l = civLook(); civCast.push(l); return l; }
  return pick(civCast);
}
const civCache = new Map();
function civGeometry(L) {
  const key = JSON.stringify([L.female, L.skin, L.top, L.topC, L.bottom, L.botC, L.shoeC, L.hair, L.hairC, L.badge]);
  if (civCache.has(key)) return civCache.get(key);
  let sk = null; RIG.scene.traverse((o) => { if (o.isSkinnedMesh && !/visor/i.test(o.name)) sk = o; });
  const bi = {}, bp = {};
  sk.skeleton.bones.forEach((b, i) => { const n = b.name.replace('mixamorig', ''); bi[n] = i; bp[n] = new T.Vector3().setFromMatrixPosition(sk.skeleton.boneInverses[i].clone().invert()); });
  const P = [], C = [], SI = [], SW = [], IX = [];
  const F = L.female, col = {};
  const skin = new T.Color(L.skin), top = new T.Color(L.topC), bot = new T.Color(L.botC), shoe = new T.Color(L.shoeC), hair = new T.Color(L.hairC);
  col.skin = skin; col.top = top; col.bot = bot; col.shoe = shoe; col.hair = hair;
  col.dark = new T.Color(0x15130f); col.sole = new T.Color(0xd8d5cc); col.white = new T.Color(0xf4f2ee); col.lip = skin.clone().multiplyScalar(0.62).add(new T.Color(0.09, 0, 0.01));
  col.brow = L.hair === 'hijab' || L.hair === 'topi' ? new T.Color(0x1a1411) : hair.clone().multiplyScalar(0.8); col.iris = new T.Color(0x20140d); col.gold = new T.Color(0xd8b04a);
  col.topD = top.clone().multiplyScalar(0.72); col.inner = L.top === 'jaket' ? new T.Color(0xe9e6df) : col.topD;
  const push = (x, y, z, c, w, k) => {
    P.push(x, y, z);
    const n = 1 + (Math.sin(x * 0.9 + z * 0.35) * Math.cos(y * 0.8 + z * 0.22)) * 0.035; k = (k || 1) * n;
    C.push(c.r * k, c.g * k, c.b * k);
    const a = [0, 0, 0, 0], b = [0, 0, 0, 0]; let s = 0; w.forEach(([bn, v], i) => { if (i < 4) { a[i] = bi[bn]; b[i] = v; s += v; } });
    SI.push(...a); SW.push(...b.map((v) => v / s));
    return P.length / 3 - 1;
  };
  // a tube through rings {c:[x,y,z], u:[..], v:[..], ru, rv, w, col, k, sq}; u x v points along the tube
  const loft = (rings, capA, capB, seg) => {
    seg = seg || CIV_SEG; const rows = [];
    for (const r of rings) {
      const row = [], sq = r.sq || 0.86;
      for (let i = 0; i < seg; i++) {
        const a = i / seg * Math.PI * 2; let ca = Math.cos(a), sa = Math.sin(a);
        ca = Math.sign(ca) * Math.pow(Math.abs(ca), sq); sa = Math.sign(sa) * Math.pow(Math.abs(sa), sq);
        const ru = r.ru * ca, rv = (sa < 0 && r.rb ? r.rb : r.rv) * sa;
        const c = r.colAt ? r.colAt(a) : r.col;
        row.push(push(r.c[0] + r.u[0] * ru + r.v[0] * rv, r.c[1] + r.u[1] * ru + r.v[1] * rv, r.c[2] + r.u[2] * ru + r.v[2] * rv, c, r.w, r.k));
      }
      rows.push(row);
    }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) { const a = rows[j][i], b = rows[j][(i + 1) % seg], c = rows[j + 1][i], d = rows[j + 1][(i + 1) % seg]; IX.push(a, b, d, a, d, c); }
    for (const [on, row, r, flip] of [[capA, rows[0], rings[0], true], [capB, rows[rows.length - 1], rings[rings.length - 1], false]]) if (on) {
      const m = push(r.c[0], r.c[1], r.c[2], r.colAt ? r.colAt(0) : r.col, r.w, r.k);
      for (let i = 0; i < seg; i++) { const a = row[i], b = row[(i + 1) % seg]; if (flip) IX.push(m, b, a); else IX.push(m, a, b); }
    }
  };
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const mixW = (a, b, t) => { t = clamp(t, 0, 1); return t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]]; };
  // spine weight by height
  const spineW = (z) => z < 106 ? [['Hips', 1]] : z < 116 ? mixW('Hips', 'Spine', (z - 106) / 10) : z < 127 ? mixW('Spine', 'Spine1', (z - 116) / 11) : z < 140 ? mixW('Spine1', 'Spine2', (z - 127) / 13) : z < 151 ? [['Spine2', 1]] : mixW('Spine2', 'Neck', (z - 151) / 4);
  // ---- trunk ----
  const open = L.top === 'jaket' || L.top === 'kemeja';
  const front = (z) => (a) => {   // placket or open jacket down the front (a = 90 degrees is the front)
    const d = Math.abs(angDiff(a, Math.PI / 2));
    if (L.top === 'jaket' && d < 0.3) return col.inner;
    if (L.top === 'kemeja' && d < 0.05) return col.topD;
    return z < 98.5 ? col.topD : col.top;
  };
  const loose = L.top === 'jaket' ? 1.2 : L.top === 'kemeja' ? 0.5 : 0;
  const TR = F ? [[92, 17.2, 11, 11.5, 0.4], [98, 17, 11, 11.5, 0.2], [106, 14.8, 10, 9.8, 0], [114, 13.4, 9.6, 9, -0.4], [123, 14.4, 10.8, 9, -1.2], [131, 15.6, 13.6, 9.2, -1.8], [138, 16.4, 12.2, 9.4, -2.6], [144, 16.2, 9.6, 9, -3.6], [148.5, 14.5, 7.8, 8, -4.2], [151.5, 10, 6.8, 7, -4.4], [153.5, 6.6, 5.6, 5.8, -4.5]]
    : [[92, 17.4, 11.2, 11.4, 0.4], [98, 17.2, 11.2, 11.2, 0.2], [106, 16.6, 11, 10.4, 0], [114, 16.4, 10.8, 9.8, -0.4], [123, 17.6, 11.4, 10, -1.2], [131, 19, 12, 10.4, -1.8], [138, 19.8, 11.6, 10.4, -2.6], [144, 19.4, 10, 9.8, -3.6], [148.5, 16.8, 8.4, 8.8, -4.2], [151.5, 11, 7.2, 7.4, -4.4], [153.8, 7.2, 6, 6.2, -4.5]];
  const hem = L.top === 'kaos' ? 1 : 0;
  loft(TR.slice(hem).map(([z, rx, rf, rb, cy]) => ({ c: [0, cy, z], u: X, v: Y, ru: rx + loose, rv: rf + loose, rb: rb + loose, w: spineW(z), colAt: open ? front(z) : null, col: col.top, k: z < 99 ? 0.86 : z > 150 ? 0.92 : 1 })), true, false, 20);
  if (open) loft([[151, 9.4, 7.6, -4.2], [155.5, 7.6, 6.8, -4.4], [155.2, 6.6, 5.9, -4.4]].map(([z, rx, ry, cy]) => ({ c: [0, cy, z], u: X, v: Y, ru: rx, rv: ry, w: spineW(z), col: col.topD })), false, false, 16);   // collar
  // pelvis + belt
  loft([[86, 12, 8.6, 9.6, 0], [90, 16, 10.2, 11, 0.2], [98, 16.6, 10.6, 11, 0.2], [104, 15.6, 10, 9.8, 0]].map(([z, rx, rf, rb, cy]) => ({ c: [0, cy, z], u: X, v: Y, ru: rx, rv: rf, rb, w: [['Hips', 1]], col: col.bot, k: 0.95 })), true, false, 20);
  // ---- arms ----
  const longS = L.top !== 'kaos', sleeve = longS ? 66.5 : 35;
  for (const s of [-1, 1]) {
    const N = s < 0 ? 'Left' : 'Right', A = bp[N + 'Arm'], y0 = A.y, z0 = A.z, fat = F ? 0.86 : 1;
    const aw = (x) => x < 26 ? mixW('Spine2', N + 'Arm', (x - 13) / 11) : x < 38 ? [[N + 'Arm', 1]] : x < 50 ? mixW(N + 'Arm', N + 'ForeArm', (x - 38) / 12) : x < 63 ? [[N + 'ForeArm', 1]] : mixW(N + 'ForeArm', N + 'Hand', (x - 63) / 8);
    const ring = (x, r, c, k, dz) => ({ c: [s * x, y0 + (x < 20 ? 1.2 : 0.4), z0 + (dz || 0)], u: s > 0 ? Y : [0, -1, 0], v: Z, ru: r * fat, rv: r * fat, w: aw(x), col: c, k });
    const sl = [ring(11, 5, col.top, 0.94, -3), ring(16, 5.8, col.top, 1, -2.2), ring(20.5, 6, col.top, 1, -1.3), ring(25, 5.9, col.top, 1, -0.5), ring(30, 5.8, col.top), ring(35, 5.9, col.top)];
    if (longS) sl.push(ring(40, 5.4, col.top), ring(44, 5.2, col.top), ring(48, 5.1, col.top), ring(56, 4.7, col.top), ring(63, 4.2, col.top), ring(66.5, 4.1, col.topD));
    else sl.push(ring(35.5, 5.2, col.topD));
    loft(sl, false, false, 12);
    const sk0 = longS ? [ring(64, 2.9, col.skin)] : [ring(32, 4.7, col.skin), ring(38, 4.5, col.skin), ring(44, 4.1, col.skin), ring(49, 4.3, col.skin), ring(57, 3.7, col.skin)];
    sk0.push(ring(65, 2.8, col.skin), ring(69, 2.7, col.skin));
    for (const [x, ry, rz] of [[72, 3.6, 1.9], [76, 4.4, 1.8], [80, 4.4, 1.6], [82.5, 3.9, 1.3]]) sk0.push(Object.assign(ring(x, 1, col.skin), { ru: ry * fat, rv: rz * fat, w: [[N + 'Hand', 1]] }));
    loft(sk0, false, true, 12);
    for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
      const q = [1, 2, 3, 4].map((k) => bp[N + 'Hand' + f + k]).filter(Boolean); if (q.length < 2) continue;
      const d = q[q.length - 1].clone().sub(q[0]).normalize(), up = Math.abs(d.z) > 0.8 ? new T.Vector3(0, 1, 0) : new T.Vector3(0, 0, 1), u = up.clone().cross(d).normalize(), v = d.clone().cross(u);
      if (q.length < 4) q.push(q[q.length - 1].clone().addScaledVector(d, 2));
      loft(q.map((c, i) => ({ c: c.toArray(), u: u.toArray(), v: v.toArray(), ru: [1.05, 0.95, 0.85, 0.6][i] * fat, rv: [1, 0.9, 0.8, 0.55][i] * fat, w: [[[3, 2, 1].map((k) => N + 'Hand' + f + Math.min(k, i + 1)).find((n) => bi[n] !== undefined) || N + 'Hand', 1]], col: col.skin })), false, true, 6);
    }
  }
  // ---- legs ----
  for (const s of [-1, 1]) {
    const N = s < 0 ? 'Left' : 'Right', hx = 9.8, fat = F ? 0.95 : 1;
    const lw = (z) => z > 92 ? mixW('Hips', N + 'UpLeg', (103 - z) / 11) : z > 64 ? [[N + 'UpLeg', 1]] : z > 50 ? mixW(N + 'UpLeg', N + 'Leg', (64 - z) / 14) : z > 16 ? [[N + 'Leg', 1]] : mixW(N + 'Leg', N + 'Foot', (16 - z) / 6);
    const ring = (z, rx, ry, cy, c, k) => ({ c: [s * hx, cy, z], u: [-1, 0, 0], v: Y, ru: rx * fat, rv: ry * fat, w: lw(z), col: c, k });
    const pants = [ring(99, 8.4, 9.6, 0, col.bot, 0.95), ring(92, 8.9, 10, 0.2, col.bot), ring(84, 8.6, 9.6, 0.4, col.bot), ring(74, 7.9, 8.8, 0.8, col.bot), ring(66, 7.3, 8, 1.2, col.bot), ring(60, 7, 7.6, 1.4, col.bot)];
    if (L.bottom === 'panjang') pants.push(ring(55, 6.9, 7.4, 1.2, col.bot), ring(46, 6.7, 7.4, 0, col.bot), ring(34, 6.4, 7, -1.2, col.bot), ring(20, 6.1, 6.8, -1.8, col.bot), ring(10, 6.1, 7, -1, col.bot, 0.88));
    if (L.bottom === 'pendek') pants.push(ring(56, 7.4, 8, 1.4, col.bot, 0.88));
    if (L.bottom !== 'rok') loft(pants, false, false, 14);
    if (L.bottom !== 'panjang') loft([...(L.bottom === 'rok' ? [] : [ring(94, 7.6, 8.6, 0.4, col.skin), ring(74, 6.8, 7.6, 0.8, col.skin)]), ...(L.bottom === 'rok' ? [] : [ring(60, 5.4, 5.9, 1.4, col.skin), ring(54, 5.2, 5.6, 1, col.skin)]), ring(43, 5.3, 6, -0.8, col.skin), ring(30, 4.4, 5, -1.6, col.skin), ring(14, 3.5, 4, -2, col.skin), ring(8, 3.6, 4.4, -1.5, col.skin)], false, false, 12);
    // shoe: heel to toe
    const sw = (y) => mixW(N + 'Foot', N + 'ToeBase', (y - 8) / 7);
    const sh = (y, rx, h, c, dx) => ({ c: [s * (10.2 + (dx || 0)), y, h / 2 + 0.6], u: [1, 0, 0], v: Z, ru: rx, rv: h / 2, sq: 0.62, w: sw(y), col: c });
    const shoeR = [sh(-9.5, 2.4, 5, col.shoe), sh(-8, 3.8, 8, col.shoe), sh(-3, 4.3, 10, col.shoe), sh(3, 4.3, 9, col.shoe, 0.2), sh(9, 4.7, 6.6, col.shoe, 0.7), sh(14, 4.6, 5.2, col.shoe, 1), sh(17.5, 3.6, 4, col.shoe, 1), sh(19, 1.8, 2.6, col.shoe, 1)];
    shoeR.forEach((r) => { r.u = [-1, 0, 0]; r.v = Z; });
    loft(shoeR, true, true, 12);
    loft([sh(-9.6, 3, 1.4, col.sole), sh(-6, 4.4, 1.5, col.sole), sh(4, 4.6, 1.5, col.sole, 0.2), sh(12, 5.1, 1.5, col.sole, 0.8), sh(18, 3.8, 1.5, col.sole, 1)].map((r) => { r.u = [-1, 0, 0]; r.c[2] = 0.7; return r; }), true, true, 10);
  }
  if (L.bottom === 'rok') {
    // skirt: follows both legs, weights split by side
    const rows = [[103, 15.8, 10.2, 0], [94, 17.6, 11.6, 0.2], [82, 18.6, 12.6, 0.4], [70, 19.4, 13.4, 0.6], [58, 20, 14, 0.6], [46, 20.8, 14.8, 0], [L.hair === 'hijab' ? 14 : 38, 21.4, 15.4, -0.4]], seg = 22, idx = [];
    for (const [z, rx, ry, cy] of rows) {
      const row = [];
      for (let i = 0; i < seg; i++) {
        const a = i / seg * Math.PI * 2, x = Math.cos(a) * rx, y = cy + Math.sin(a) * ry, t = clamp((103 - z) / 26, 0, 1), r = clamp(x / 14 * 0.5 + 0.5, 0, 1), kn = clamp((62 - z) / 18, 0, 0.94);
        row.push(push(x, y, z, col.bot, [['Hips', Math.max(0.12, 1 - t)], ['LeftUpLeg', t * (1 - r) * (1 - kn)], ['RightUpLeg', t * r * (1 - kn)], [r > 0.5 ? 'RightLeg' : 'LeftLeg', t * kn]], 0.9 + 0.1 * Math.cos(a * 11)));
      }
      idx.push(row);
    }
    for (let j = 0; j < idx.length - 1; j++) for (let i = 0; i < seg; i++) { const a = idx[j][i], b = idx[j][(i + 1) % seg], c = idx[j + 1][i], d = idx[j + 1][(i + 1) % seg]; IX.push(a, d, b, a, c, d); }
  }
  // ---- neck, head, face ----
  loft([[149, 6.4, 6.2, -4.6], [154, 5.4, 5.6, -4.2], [159, 5.1, 5.6, -3.4], [163, 5.2, 5.8, -2.6]].map(([z, rx, ry, cy]) => ({ c: [0, cy, z], u: X, v: Y, ru: rx * (F ? 0.88 : 1), rv: ry * (F ? 0.88 : 1), w: mixW('Spine2', 'Neck', (z - 148) / 5).concat(z > 157 ? [['Head', (z - 156) / 4]] : []), col: col.skin, k: 0.93 })), false, false, 12);
  const M = new T.Matrix4(), V = new T.Vector3(), HX = 0, HY = -2.2, HZ = 169.5;
  // geometry in head space (metres: x = the character's left, y = up, z = forward)
  const head = (geo, c, x, y, z, sx, sy, sz, rx, ry, rz, k) => {
    M.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz));
    const pa = geo.attributes.position, base = [];
    for (let i = 0; i < pa.count; i++) { V.fromBufferAttribute(pa, i).applyMatrix4(M); base.push(push(HX - V.x * 100, HY + V.z * 100, HZ + V.y * 100, c, [['Head', 1]], k)); }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) IX.push(base[geo.index.getX(i)]); else for (let i = 0; i < pa.count; i++) IX.push(base[i]);
  };
  const hs = F ? 0.9 : 0.93, eyeW = 0.036 * hs;
  head(HG.head, col.skin, 0, 0, 0, hs * 0.93, 0.98, hs);
  head(HG.nose, col.skin, 0, -0.008, 0.094 * hs, F ? 0.8 : 1, F ? 0.85 : 1, F ? 0.8 : 1);
  head(GEO.sphere, col.lip, 0, -0.056, 0.093 * hs, F ? 0.021 : 0.022, 0.0065, 0.008); head(GEO.sphere, col.lip, 0, -0.064, 0.091 * hs, 0.017, 0.0065, 0.008);
  for (const x of [-1, 1]) {
    head(GEO.sphere, col.white, x * eyeW, 0.016, 0.086 * hs, 0.0155, 0.0085, 0.009); head(GEO.sphere, col.iris, x * eyeW, 0.016, 0.0925 * hs, 0.0072, 0.0072, 0.005);
    head(GEO.sphere, F ? col.dark : col.skin, x * eyeW, 0.0235, 0.0885 * hs, 0.0172, F ? 0.0026 : 0.0036, 0.009);
    head(GEO.sphere, col.brow, x * eyeW, 0.039, 0.089 * hs, 0.018, F ? 0.0028 : 0.0042, 0.007, 0, 0, x * -0.14);
    if (L.hair !== 'hijab') head(HG.ear, col.skin, x * 0.086 * hs, 0.0, -0.01, 0.011, 0.028, 0.02, 0, x * 0.3, 0);
  }
  const H = L.hair;
  const shell = (c, sx, sy, sz, y, z, phi) => head(new T.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI * (phi || 0.5)), c, 0, y, z, sx, sy, sz, -0.5, 0, 0);
  if (H === 'pendek') { shell(col.hair, 0.0935, 0.122, 0.113, 0.016, -0.008, 0.55); head(GEO.sphere, col.hair, 0.008, 0.108, 0.035, 0.066, 0.026, 0.058, 0.3, 0, 0.08); }
  if (H === 'cepak') shell(col.hair, 0.0895, 0.12, 0.112, 0.01, -0.006, 0.53);
  if (H === 'panjang') { shell(col.hair, 0.095, 0.123, 0.116, 0.014, -0.008, 0.56); head(GEO.sphere, col.hair, 0, -0.06, -0.066, 0.088, 0.135, 0.045); for (const x of [-1, 1]) head(GEO.sphere, col.hair, x * 0.082, -0.03, -0.012, 0.018, 0.1, 0.045); }
  if (H === 'cepol') { shell(col.hair, 0.0925, 0.121, 0.114, 0.012, -0.008, 0.55); head(GEO.sphere, col.hair, 0, 0.075, -0.115, 0.045, 0.042, 0.04); }
  if (H === 'topi') {
    shell(col.dark, 0.087, 0.1, 0.108, -0.006, -0.012, 0.52);
    head(new T.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), col.hair, 0, 0.048, -0.002, 0.097, 0.092, 0.115, -0.1, 0, 0); head(GEO.cyl, col.hair, 0, 0.058, 0.108, 0.074, 0.006, 0.07, 0.14);
    if (L.badge) head(GEO.sphere, col.gold, 0, 0.088, 0.104, 0.014, 0.016, 0.006);
  }
  if (H === 'hijab') {
    // cloth around the face, down over the shoulders
    const pts = [], N2 = 26, rows = [[0.118, 0.0, 0.02, 0.0], [0.1, 0.075, 0.086, 0.0], [0.06, 0.099, 0.112, -0.004], [0.0, 0.106, 0.118, -0.008], [-0.06, 0.1, 0.112, -0.012], [-0.11, 0.09, 0.1, -0.02], [-0.155, 0.115, 0.108, -0.03], [-0.2, 0.165, 0.125, -0.036], [-0.26, 0.185, 0.14, -0.03]];
    for (const [y, rx, rz, cz] of rows) {
      const row = [];
      for (let i = 0; i < N2; i++) {
        const a = i / N2 * Math.PI * 2, fr = Math.sin(a);   // 1 = front
        let z = cz + fr * rz, x = Math.cos(a) * rx, yy = y;
        const face = y > -0.1 && y < 0.1 ? Math.max(0, fr - 0.42) / 0.58 : 0;   // pulled back behind the face opening
        if (face > 0) { z = Math.min(z, 0.052); x = Math.sign(x || 1) * Math.max(Math.abs(x), 0.086); }
        const wz = y < -0.13 ? [['Spine2', 0.75], ['Neck', 0.25]] : y < -0.09 ? [['Head', 0.4], ['Neck', 0.6]] : [['Head', 1]];
        row.push(push(HX - x * 100, HY + z * 100, HZ + yy * 100, col.hair, wz, face > 0 ? 0.8 : 0.94 + 0.06 * Math.cos(a * 7 + y * 30)));
      }
      pts.push(row);
    }
    for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < N2; i++) {
      const y = rows[j][0], fr = Math.sin((i + 0.5) / N2 * Math.PI * 2);
      if (y <= 0.1 && y > -0.1 && rows[j + 1][0] >= -0.11 && fr > 0.45) continue;   // the face opening
      const a = pts[j][i], b = pts[j][(i + 1) % N2], c = pts[j + 1][i], d = pts[j + 1][(i + 1) % N2]; IX.push(a, b, d, a, d, c);
    }
    shell(col.hair, 0.096, 0.112, 0.112, 0.012, -0.004, 0.44);
  }
  if (L.badge) {   // badge and shoulder marks
    const at = (x, y, z, sx, sy, sz, c, bn) => { const g = GEO.box, pa = g.attributes.position, b0 = []; for (let i = 0; i < pa.count; i++) b0.push(push(x + pa.getX(i) * sx, y + pa.getY(i) * sy, z + pa.getZ(i) * sz, c, [[bn, 1]])); for (let i = 0; i < g.index.count; i++) IX.push(b0[g.index.getX(i)]); };
    at(-8, 9.2, 137, 4, 1.6, 4.6, col.gold, 'Spine2');
    loft([[99.5, 17.6, 11.6, 0.2], [103.5, 17.2, 11.3, 0.1]].map(([z, rx, ry, cy]) => ({ c: [0, cy, z], u: X, v: Y, ru: rx + 0.7, rv: ry + 0.7, w: [['Hips', 1]], col: col.dark })), false, false, 20);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(SW, 4));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2));
  g.setIndex(IX); g.computeVertexNormals(); g.computeBoundingSphere();
  civCache.set(key, g);
  return g;
}
const _buildSoldier = buildHuman;
buildHuman = function (opts) {
  if (!opts.civ || !RIG) return _buildSoldier(opts);
  const root = new T.Group(), model = SkeletonUtils.clone(RIG.scene); root.add(model);
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: T.DoubleSide, emissive: 0xff2200, emissiveIntensity: 0 });
  model.traverse((o) => { if (!o.isMesh) return; if (/visor/i.test(o.name)) { o.visible = false; return; } o.geometry = civGeometry(opts); o.material = mat; o.castShadow = true; o.frustumCulled = false; });
  const B = (n) => model.getObjectByName('mixamorig' + n), bones = {};
  for (const [k, n] of Object.entries({ hips: 'Hips', spine: 'Spine', spine1: 'Spine1', spine2: 'Spine2', neck: 'Neck', head: 'Head', lArm: 'LeftArm', lFore: 'LeftForeArm', lHand: 'LeftHand', rArm: 'RightArm', rFore: 'RightForeArm', rHand: 'RightHand', lUp: 'LeftUpLeg', lLeg: 'LeftLeg', lFoot: 'LeftFoot', lToe: 'LeftToeBase', rUp: 'RightUpLeg', rLeg: 'RightLeg', rFoot: 'RightFoot', rToe: 'RightToeBase' })) bones[k] = B(n);
  const sc = opts.female ? 0.93 : opts.isPlayerLook ? 1 : 0.98; model.scale.setScalar(sc);
  const mixer = new T.AnimationMixer(model), act = {};
  for (const n of ['idle', 'walk', 'run']) if (RIG.clips[n]) { act[n] = mixer.clipAction(RIG.clips[n]); act[n].play(); act[n].setEffectiveWeight(n === 'idle' ? 1 : 0); act[n].time = Math.random() * RIG.clips[n].duration; }
  const gunMount = new T.Group(); root.add(gunMount);
  root.userData = { rig: true, civ: true, model, bones, mixer, act, gunMount, gun: null, gunKey: '', sc, mats: { shirt: mat }, head: { visible: true }, helmet: { visible: true }, hair: { visible: true }, vest: { visible: true }, pack: { visible: true },
    w: { idle: 1, walk: 0, run: 0 }, crouch: 0, prone: 0, sit: 0, dead: 0, pitch: 0, legYaw: 0, ads: 0, lowGun: 0, frameSkip: 0, lens: null, gear: null };
  return root;
};
