'use strict';
// ---------- ornamen kota mewah ala Los Angeles: palem tinggi, tulisan di bukit, dermaga bianglala, vila berkolam, papan iklan ----------
// Semua titik dipilih saat peta dibuat (genLuxury -> placeVillas -> finishLuxury), lalu digambar sekali (buildLuxury).
// Parts are collected as plain boxes and cylinders with a colour, so a whole map tile costs one draw call per material.
const SIGN_TXT = 'ZONA TERAKHIR', PASTEL = [0xf7a8a0, 0xf9d58a, 0x9fd8cf, 0xa9c7ee, 0xf4b6d2, 0xfff1d8];
let LUX = null;
const luxAdd = (list, x0, y0, x1, y1, z0, z1, c) => { LUX[list].push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), t: z1 - z0, c }); };
const luxCyl = (list, x, y, z0, z1, r, c) => LUX[list].push({ x, y, z: (z0 + z1) / 2, r, t: z1 - z0, c });
const onPier = (x, y, m) => { const P = LUX && LUX.pier; return !!P && x > P.x0 - m && x < P.x1 + m && y > P.y0 - m && y < P.y1 + m; };
function genLuxury() {
  const C = WORLD / 2;
  LUX = { box: [], gold: [], glow: [], cyl: [], goldCyl: [], glass: [], pool: [], palms: [], signs: [], stars: [], keep: [], founts: [], letters: [], pier: null };
  // the big letters on the highest hill look at the city centre
  const k = hillList.find((q) => q.sign);
  if (k) {
    const L = Math.hypot(C - k.x, C - k.y), dx = (C - k.x) / L, dy = (C - k.y) / L, n = SIGN_TXT.length, st = 7.4, tops = [];
    for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * st, x = k.x + dx * 9 + dy * u, y = k.y + dy * 9 - dx * u; tops.push({ x, y, g: hAt(x, y) }); }
    const hi = Math.max(...tops.map((q) => q.g));
    tops.forEach((q, i) => {
      if (SIGN_TXT[i] === ' ') return; const z = hi + 4.6 + Math.sin(i * 2.3) * 0.8; LUX.letters.push({ x: q.x, y: q.y, z, i, a: Math.atan2(dx, dy) });
      for (const s of [-1.8, 1.8]) { const x = q.x + dy * s - dx * 0.7, y = q.y - dx * s - dy * 0.7, g = hAt(x, y); luxCyl('cyl', x, y, g - 0.3, z + 8, 0.16, 0xb9bcc0); addObs({ kind: 'circle', x, y, r: 0.3, ht: 6, type: 'column' }); }
    });
    LUX.keep.push({ x: k.x, y: k.y, r: 40 }, { x: k.x + dx * 48, y: k.y + dy * 48, r: 32 });
  }
  // pier: where the beach lies square to the map axes, so its deck and railings are straight rectangles
  let best = null;
  const port = areas.find((a) => a.name === 'PELABUHAN LAUT');
  for (let i = 0; i < 720; i++) {
    const a = i / 720 * Math.PI * 2, q = shorePt(a, 0), m = Math.max(Math.abs(q.nx), Math.abs(q.ny)); if (m < 0.97 || riverD(q.x, q.y) < 70) continue;
    const ax = Math.abs(q.nx) > 0.5 ? Math.sign(q.nx) : 0, ay = ax ? 0 : Math.sign(q.ny), far = { x: q.x + ax * 130, y: q.y + ay * 130 };
    if (far.x < 12 || far.y < 12 || far.x > WORLD - 12 || far.y > WORLD - 12 || (port && d2(port.x, port.y, q.x, q.y) < 130 * 130) || areas.some((s) => s.name === 'MERCU SUAR' && d2(s.x, s.y, q.x, q.y) < 60 * 60)) continue;
    let ok = true; for (let d = 12; d <= 110 && ok; d += 14) for (const s of [-18, 18]) if (islandD(q.x + ax * d + ay * s, q.y + ay * d + ax * s) > -d * 0.55) ok = false;
    const sc = m * 100 - Math.hypot(q.x - C, q.y - C) * 0.004; if (ok && (!best || sc > best.sc)) best = { sc, q, ax, ay };
  }
  if (best) genPier(best);
  // fountains on the green squares of the city
  for (let t = 0; t < 2500 && LUX.founts.length < 7; t++) {
    const a = rand(0, 6.283), r = Math.sqrt(Math.random()) * CITY_R2 * 1.3, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
    if (!circleFree(x, y, 8) || roadDist(x, y, 2) < 9.5 || nearBld(x, y).some((b) => distRect(x, y, b.x, b.y, b.w, b.h) < 8.5) || railDist(x, y) < 11 || pumpSites.some((p) => d2(p.x, p.y, x, y) < 900) || LUX.founts.some((f) => d2(f.x, f.y, x, y) < 75 * 75)) continue;
    const g = hAt(x, y); LUX.founts.push({ x, y, g }); LUX.keep.push({ x, y, r: 9 });
    luxCyl('cyl', x, y, g - 0.4, g + 0.1, 8, 0xe9dfcb); luxCyl('cyl', x, y, g - 0.2, g + 0.38, 6.1, 0xd9607e); luxCyl('cyl', x, y, g - 0.2, g + 0.85, 4.8, 0xf3ecdf); luxCyl('goldCyl', x, y, g + 0.85, g + 0.93, 4.9);
    luxCyl('pool', x, y, g + 0.9, g + 0.96, 4.4); luxCyl('cyl', x, y, g + 0.9, g + 2.4, 0.45, 0xf3ecdf); luxCyl('goldCyl', x, y, g + 2.3, g + 2.55, 1.7); luxCyl('pool', x, y, g + 2.5, g + 2.58, 1.5);
    addObs({ kind: 'circle', x, y, r: 4.9, ht: 1, type: 'fountain' }); addObs({ kind: 'circle', x, y, r: 0.9, ht: 3, type: 'fountain' });
    for (let i = 0; i < 4; i++) { const b = i * Math.PI / 2 + 0.78; LUX.palms.push({ x: x + Math.cos(b) * 7.1, y: y + Math.sin(b) * 7.1, h: 9.5 }); }
  }
  // lifeguard huts in beach colours
  for (let a = 0, last = null, i = 0; a < 6.283; a += 0.01) {
    const q = shorePt(a, 10); if (last && d2(q.x, q.y, last.x, last.y) < 210 * 210) continue; if (riverD(q.x, q.y) < 22 || onPier(q.x, q.y, 16) || !circleFree(q.x, q.y, 2.4)) continue; last = q;
    const g = hAt(q.x, q.y), c = PASTEL[i++ % 5], X = q.x, Y = q.y; for (const sx of [-1, 1]) for (const sy of [-1, 1]) luxCyl('cyl', X + sx * 1.1, Y + sy * 1.1, g - 0.5, g + 1.6, 0.1, 0xf4efe4);
    luxAdd('box', X - 2, Y - 2, X + 2, Y + 2, g + 1.55, g + 1.72, 0xf4efe4); luxAdd('box', X - 1.3, Y - 1.3, X + 1.3, Y + 1.3, g + 1.72, g + 3.9, c); luxAdd('box', X - 1.9, Y - 1.9, X + 1.9, Y + 1.9, g + 3.9, g + 4.08, 0xffffff); luxAdd('box', X - 1.34, Y - 0.8, X + 1.34, Y + 0.8, g + 2.6, g + 3.4, 0x35434f); luxAdd('box', X - 0.8, Y - 1.34, X + 0.8, Y + 1.34, g + 2.6, g + 3.4, 0x35434f);
    luxCyl('cyl', X + 1.7, Y + 1.7, g + 3.9, g + 6.4, 0.05, 0xffffff); luxAdd('box', X + 1.72, Y + 1.68, X + 2.7, Y + 1.72, g + 5.7, g + 6.35, 0xe2463a); addObs({ kind: 'circle', x: X, y: Y, r: 1.7, ht: 4.2, type: 'hut' });
  }
}
function genPier({ q, ax, ay }) {
  const In = 27, Out = 108, HW = 8, R = (u0, u1, v0, v1) => { const xs = [q.x + ax * u0 + ay * v0, q.x + ax * u1 + ay * v1], ys = [q.y + ay * u0 + ax * v0, q.y + ay * u1 + ax * v1]; return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  // beach palms, rocks and umbrellas make room
  const gone = R(-In - 3, 0, -HW - 2, HW + 2), inR = (o) => o.x > gone[0] && o.x < gone[2] && o.y > gone[1] && o.y < gone[3]; obstacles = obstacles.filter((o) => !(o.kind === 'circle' && inR(o))); for (const k in areaDeco) if (Array.isArray(areaDeco[k])) areaDeco[k] = areaDeco[k].filter((o) => !(o && typeof o.x === 'number' && inR(o)));
  const all = R(-In, Out, -HW, HW), s0 = { x: q.x - ax * (In - 1), y: q.y - ay * (In - 1) }, Z = Math.max(hAt(s0.x, s0.y), hAt(s0.x + ay * 6, s0.y + ax * 6), hAt(s0.x - ay * 6, s0.y - ax * 6)) + 0.16, solid = (r, z0, z1, type) => { const o = addRect(r[0], r[1], r[2] - r[0], r[3] - r[1], 0, 1, type, 'pier'); o.gy = -4; o.base = z0 + 4; o.ht = z1 + 4; o.solid = true; return o; };
  const end = R(66, Out, -19, 19); LUX.pier = { x0: Math.min(all[0], end[0]), y0: Math.min(all[1], end[1]), x1: Math.max(all[2], end[2]), y1: Math.max(all[3], end[3]), Z };
  // the walkable shape is a T: a narrow deck, then the square with the wheel
  LUX.pier.parts = [all, end]; solid(all, -4, Z, 'pier'); solid(end, -4, Z, 'pier');
  for (let u = -In, k = 0; u < Out; u += 1.5, k++) { const w = u >= 66 ? 19 : HW, r = R(u, Math.min(Out, u + 1.5), -w, w); luxAdd('box', r[0], r[1], r[2], r[3], Z - 0.35, Z, [0xb98f62, 0xa87f55, 0xc29a6c][k % 3]); }
  for (let u = 4; u <= Out - 2; u += 12) for (const v of u >= 66 ? [-17, -6, 6, 17] : [-6.5, 6.5]) { const r = R(u, u, v, v); luxCyl('cyl', r[0], r[1], -4.5, Z - 0.3, 0.38, 0x7d6a55); }
  const rail = (u0, u1, v0, v1) => { const r = R(u0, u1, v0, v1), e = 0.07; luxAdd('box', r[0] - e, r[1] - e, r[2] + e, r[3] + e, Z + 1.02, Z + 1.14, 0xffffff); luxAdd('box', r[0] - 0.03, r[1] - 0.03, r[2] + 0.03, r[3] + 0.03, Z + 0.5, Z + 0.58, 0xffffff); luxAdd('glow', r[0] - 0.05, r[1] - 0.05, r[2] + 0.05, r[3] + 0.05, Z + 1.14, Z + 1.19, 0xffd9a0); const L = Math.hypot(r[2] - r[0], r[3] - r[1]), n = Math.round(L / 2.5); for (let i = 0; i <= n; i++) luxCyl('cyl', lerp(r[0], r[2], i / n), lerp(r[1], r[3], i / n), Z, Z + 1.1, 0.06, 0xffffff); solid([r[0] - 0.15, r[1] - 0.15, r[2] + 0.15, r[3] + 0.15], Z - 0.3, Z + 1.15, 'railing'); };
  rail(-6, 66, -HW, -HW); rail(-6, 66, HW, HW); rail(66, 66, -19, -HW); rail(66, 66, HW, 19); rail(66, Out, -19, -19); rail(66, Out, 19, 19); rail(Out, Out, -19, 19);
  // gate with the name of the pier
  for (const v of [-6.6, 6.6]) { const r = R(-In + 3, -In + 3, v, v); luxCyl('cyl', r[0], r[1], Z - 1, Z + 6.6, 0.28, 0x2c8f9c); luxCyl('goldCyl', r[0], r[1], Z + 6.6, Z + 7, 0.4); addObs({ kind: 'circle', x: r[0], y: r[1], r: 0.3, ht: 6, type: 'column' }); }
  { const r = R(-In + 3, -In + 3, 0, 0); for (const s of [-1, 1]) LUX.signs.push({ x: r[0] + ax * s * 0.12, y: r[1] + ay * s * 0.12, z: Z + 5.6, w: 12.6, t: 2.4, nx: ax * s, ny: ay * s, k: 12 }); }
  // stalls with awnings
  [[14, -5.6], [30, 5.6], [46, -5.6], [74, -14.5], [74, 14.5], [101, -14.5], [101, 14.5]].forEach(([u, v], i) => { const r = R(u - 2.6, u + 2.6, v - 1.7, v + 1.7), c = PASTEL[i % 6], a = R(u - 3, u + 3, v - 2.4, v + 2.4); luxAdd('box', r[0], r[1], r[2], r[3], Z, Z + 2.7, c); luxAdd('box', a[0], a[1], a[2], a[3], Z + 2.7, Z + 2.9, 0xffffff); luxAdd('box', a[0] + 0.5, a[1] + 0.5, a[2] - 0.5, a[3] - 0.5, Z + 2.9, Z + 3.15, PASTEL[(i + 2) % 6]); luxAdd('box', r[0] - 0.04, r[1] - 0.04, r[2] + 0.04, r[3] + 0.04, Z + 1.1, Z + 2.2, 0x2b3742); luxAdd('glow', a[0] - 0.03, a[1] - 0.03, a[2] + 0.03, a[3] + 0.03, Z + 2.66, Z + 2.72, 0xff9f7a); solid(r, Z, Z + 2.9, 'stall'); });
  const w = R(88, 88, 0, 0); LUX.pier.wheel = { x: w[0], y: w[1], a: Math.atan2(ax, ay) }; for (const v of [-7.5, 7.5]) for (const s of [-2.3, 2.3]) { const r = R(88 + s, 88 + s, v, v); addObs({ kind: 'circle', x: r[0], y: r[1], r: 0.5, ht: 12, type: 'column' }); }
  areas.push({ name: 'DERMAGA BINTANG', x: q.x + ax * 50, y: q.y + ay * 50, r: 75 }); LUX.keep.push({ x: q.x - ax * 34, y: q.y - ay * 34, r: 17 });
}
// white two-storey villas with a pool, hedges and a garage; `clash` is the free-space test of fillIsland
function placeVillas(clash) {
  const C = WORLD / 2;
  for (let t = 0, n = 0; t < 7000 && n < 78; t++) {
    const q = randomRoadSpot(); if (q.r.tol || q.r.ramp || q.r.estate || Math.hypot(q.x - C, q.y - C) < CITY_R2 * 1.5) continue;
    const sd = Math.random() < 0.5 ? -1 : 1, nx = -q.dy * sd, ny = q.dx * sd, alongX = Math.abs(nx) < Math.abs(ny), w = alongX ? 25 : 20, h = alongX ? 20 : 25, gap = q.r.w / 2 + 4.4 + (Math.abs(nx) * w + Math.abs(ny) * h) / 2, cx = q.x + nx * gap, cy = q.y + ny * gap, x = cx - w / 2, y = cy - h / 2;
    if (clash(x, y, w, h, 1.6)) continue; let lo = 1e9, hi = -1e9; for (const fx of [0, 0.5, 1]) for (const fy of [0, 0.5, 1]) { const g = hAt(x + w * fx, y + h * fy); lo = Math.min(lo, g); hi = Math.max(hi, g); } if (hi - lo > 0.75) continue; n++;
    // u runs along the street, v points to the street
    const F = alongX ? { x: 0, y: -Math.sign(ny) } : { x: -Math.sign(nx), y: 0 }, m = n % 2 ? 1 : -1, R = (u0, u1, v0, v1) => { const P = (u, v) => [cx - F.y * u * m + F.x * v, cy + F.x * u * m + F.y * v], a = P(u0, v0), b = P(u1, v1); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
    const g = hi + 0.12, B = (l, u0, u1, v0, v1, z0, z1, c) => { const r = R(u0, u1, v0, v1); luxAdd(l, r[0], r[1], r[2], r[3], g + z0, g + z1, c); return r; }, solid = (r, z0, z1, type) => { const o = addRect(r[0], r[1], r[2] - r[0], r[3] - r[1], 0, 1, type, 'villa'); o.gy = g - 2; o.base = z0 + 2; o.ht = z1 + 2; o.solid = o.base < 3; return o; };
    const wall = [0xfbf8f2, 0xf6efe2, 0xf3e6dc, 0xeef1ee][n % 4], stone = [0x9a7b5e, 0x6e655d, 0xb08c66][n % 3];
    solid(B('box', -12.5, 12.5, -10, 10, -1.4, 0, 0xe3dccd), -2, 0, 'plinth'); B('box', -12.2, 12.2, 1.2, 9.7, -0.5, 0.03, 0x7fa04f);
    const main = B('box', -11, 3, -9, -0.5, 0, 3.5, wall); B('box', -9, 5.4, -8.6, -2, 3.7, 6.9, wall); B('box', -11.6, 3.6, -9.5, 0.9, 3.5, 3.75, 0xffffff); B('box', -9.6, 6.4, -9.1, -0.9, 6.9, 7.15, 0xffffff); B('box', 3, 3.9, -7, 0.6, 0, 7.6, stone);
    B('glass', -10.2, 2.4, -0.55, -0.4, 0.25, 3.1); B('glass', -8.4, 2.6, -2.05, -1.9, 4.1, 6.6); B('glass', -9.05, -8.9, -8, -3, 4.3, 6.4); B('box', -11.5, 3.5, 0.75, 0.85, 3.75, 4.6, 0xc9dfe6); for (const u of [-6.1, -2, 1.9]) B('box', u - 0.06, u + 0.06, -0.38, -0.34, 0.25, 3.1, 0x2b3238);
    B('box', 4.6, 11.4, -9.2, -2.4, 0, 3, wall); B('box', 4.3, 11.7, -9.5, -1.8, 3, 3.2, 0xffffff); B('box', 5.3, 10.7, -2.45, -2.3, 0, 2.5, 0x4b4f54); B('box', 5, 11, -2.3, 10, -0.5, 0.05, 0xcfc8ba);
    B('box', -10.6, 2.6, 2.6, 8.6, -0.4, 0.1, 0xf5f1e8); B('pool', -9.9, 1.9, 3.3, 7.9, 0.02, 0.14); B('glow', -9.9, 1.9, 3.2, 3.28, 0.1, 0.16, 0x8ff0ff); for (const u of [-9, -6.6, -4.2]) { B('box', u, u + 0.75, 1.0, 2.5, 0.25, 0.4, 0xffffff); B('box', u, u + 0.75, 0.9, 1.05, 0.3, 0.85, 0xffffff); }
    { const r = R(-5.6, -5.6, 1.7, 1.7); luxCyl('cyl', r[0], r[1], g, g + 2.4, 0.05, 0xffffff); luxCyl('cyl', r[0], r[1], g + 2.3, g + 2.45, 1.5, PASTEL[n % 5]); }
    for (const [a, b, c, d] of [[-12.4, 4.4, 9.2, 9.9], [-12.4, -11.8, -9.8, 9.2], [11.8, 12.4, -9.8, 9.9], [-11.8, 11.8, -9.95, -9.6]]) solid(B('box', a, b, c, d, 0, 1.15, 0x3f6b35), 0, 1.15, 'hedge');
    const o = solid(main, 0, 7.1, 'villa'); solid(R(3, 11.4, -9.2, -2.4), 0, 3.2, 'villa'); buildings.push({ x: main[0], y: main[1], w: main[2] - main[0], h: main[3] - main[1], gz: g, tower: true, villa: true, mat: 'villa', obs: [o], wins: [] });
    for (const [u, v] of [[3.6, 8], [-11.2, 1.9]]) { const r = R(u, u, v, v); LUX.palms.push({ x: r[0], y: r[1], h: rand(7.5, 10.5) }); addObs({ kind: 'circle', x: r[0], y: r[1], r: 0.24, ht: 7, type: 'lpalm' }); }
  }
}
// after the buildings: palm avenues, stars in the pavement and roof billboards
function finishLuxury() {
  const fine = (r, d) => bridgeDeckAt(r, d) === null;
  for (const r of roads) {
    if (r.tol || r.ramp || r.estate || r.access) continue; const grand = r.ring || r.inner || r.w >= 18;
    if (grand) for (let d = 10; d < r.len - 8; d += 21) for (const s of [-1, 1]) {
      const p = pathAt(r, d), off = r.w / 2 + 2.5, x = p.x - p.dy * off * s, y = p.y + p.dx * off * s;
      if (!fine(r, d) || roadDistEx(x, y, r) < 6 || riverD(x, y) < 9 || overDeck(x, y) !== null || railDist(x, y) < 5 || pumpSites.some((q) => d2(q.x, q.y, x, y) < 260) || !circleFree(x, y, 0.55)) continue;
      LUX.palms.push({ x, y, h: rand(11.5, 16) }); addObs({ kind: 'circle', x, y, r: 0.26, ht: 11, type: 'lpalm' });
    }
    if (r === roads[1] || r.w === 18) for (let d = 4; d < r.len - 4; d += 3.4) for (const s of [-1, 1]) { const p = pathAt(r, d), off = r.w / 2 + 1.75, x = p.x - p.dy * off * s, y = p.y + p.dx * off * s; if (fine(r, d) && roadDistEx(x, y, r) > 2) LUX.stars.push({ x, y, a: Math.atan2(p.dy, p.dx) + (s > 0 ? Math.PI : 0) }); }
  }
  let k = 0;
  for (const b of buildings) {
    if (!b.apt || b.apt.fl > 10 || b.apt.step || Math.random() > 0.13) continue; const o = b.obs[0], top = o.gy + o.ht, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const S = [[0, -1, b.w], [0, 1, b.w], [-1, 0, b.h], [1, 0, b.h]].map(([nx, ny, L]) => ({ nx, ny, L, d: roadDist(cx + nx * (b.w / 2 + 6), cy + ny * (b.h / 2 + 6), 2) })).sort((p, q) => p.d - q.d)[0]; if (S.d > 9) continue;
    const w = Math.min(12, S.L * 0.86), t = w / 2, x = cx + S.nx * (b.w / 2 - 0.9), y = cy + S.ny * (b.h / 2 - 0.9), z = top + 1.7 + t / 2; LUX.signs.push({ x: x + S.nx * 0.16, y: y + S.ny * 0.16, z, w, t, nx: S.nx, ny: S.ny, k: k++ % 12 });
    const e = (a, z0, z1, d) => { const px = x + S.ny * a, py = y + S.nx * a; luxAdd('box', px - (S.nx ? d : 0.12), py - (S.ny ? d : 0.12), px + (S.nx ? d : 0.12), py + (S.ny ? d : 0.12), z0, z1, 0x3c4248); }; for (const a of [-w * 0.36, w * 0.36]) e(a, top, z + t / 2, 0.1);
    const hw = w / 2 + 0.15, X = S.ny ? hw : 0.1, Y = S.nx ? hw : 0.1; luxAdd('box', x - X, y - Y, x + X, y + Y, z - t / 2 - 0.15, z + t / 2 + 0.15, 0x23282d); luxAdd('glow', x - X + S.nx * 0.2, y - Y + S.ny * 0.2, x + X + S.nx * 0.2, y + Y + S.ny * 0.2, z - t / 2 - 0.3, z - t / 2 - 0.15, 0xffe2b0);
  }
}
// ---------- bahan dan gambar ----------
const LXM = (() => {
  const std2 = (o) => std(o), ads = [['HOTEL BINTANG', 'Tidur seperti raja', '#1d1538', '#f0488a', '#ffd9a0'], ['PALMA CLUB', 'Pesta di tepi pantai', '#ff7e5f', '#feb47b', '#fff'], ['BIOSKOP EMAS', 'Film baru tiap Jumat', '#17120a', '#b8862b', '#ffe7a8'], ['KOPI SENJA', 'Dingin, manis, pas', '#2f6f73', '#8fd3c8', '#fff'], ['NUSA X7', 'Jalanan milikmu', '#10161d', '#3f5870', '#fff'], ['RADIO 88 FM', 'Musik sepanjang malam', '#41228a', '#e04fb0', '#fff'], ['VILA PERMATA', 'Kolam pribadi, laut di depan', '#1f7fa8', '#8fe0ee', '#fff'], ['TOKO MUTIARA', 'Perhiasan sejak 1988', '#f6ead8', '#dcb98a', '#4a3320'], ['SURYA SURF', 'Papan selancar', '#ffcf4d', '#ff8a4c', '#17324a'], ['KONSER KOTA', 'Malam ini, pusat kota', '#0b1030', '#3a51c9', '#7ff4ff'], ['AIR SEGAR', 'Langsung dari gunung', '#e7f7ff', '#8cc9f0', '#0c4a78'], ['ZONA TV', 'Selalu ada cerita', '#b3122c', '#f2553f', '#fff'], ['DERMAGA BINTANG', '', '#1b5f78', '#2ba3b3', '#fff6d8']];
  const atlas = document.createElement('canvas'); atlas.width = 1024; atlas.height = 2048; const g = atlas.getContext('2d');
  ads.forEach(([a, b, c0, c1, ink], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 256, W = 512, H = i === 12 ? 98 : 256; g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip(); const gr = g.createLinearGradient(x, y, x + W * 0.4, y + H); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.fillRect(x, y, W, H);
    if (i < 12) { g.globalAlpha = 0.5; g.fillStyle = ink; g.beginPath(); g.arc(x + 420, y + 110, 62, 0, 6.3); g.fill(); g.globalAlpha = 0.85; g.strokeStyle = c0; g.lineWidth = 8; g.beginPath(); g.moveTo(x + 440, y + 260); g.quadraticCurveTo(x + 428, y + 170, x + 446, y + 92); g.stroke(); g.lineWidth = 6; for (let k = 0; k < 9; k++) { const q = k / 8 * 3.9 - 3.5; g.beginPath(); g.moveTo(x + 446, y + 92); g.quadraticCurveTo(x + 446 + Math.cos(q) * 34, y + 80 + Math.sin(q) * 30, x + 446 + Math.cos(q) * 62, y + 104 + Math.sin(q) * 34); g.stroke(); } g.globalAlpha = 1; }
    g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = i === 12 ? 'center' : 'left'; let fs = i === 12 ? 56 : 62; g.font = `900 italic ${fs}px system-ui, sans-serif`; const room = i === 12 ? 470 : 380; while (g.measureText(a).width > room) g.font = `900 italic ${--fs}px system-ui, sans-serif`; g.fillText(a, i === 12 ? x + 256 : x + 26, i === 12 ? y + 52 : y + 108); if (b) { g.font = '600 27px system-ui, sans-serif'; g.fillText(b, x + 28, y + 170); } g.restore();
  });
  const at = new T.CanvasTexture(atlas); at.colorSpace = T.SRGBColorSpace; at.anisotropy = MOBILE ? 2 : 8;
  const lc = document.createElement('canvas'); lc.width = 2048; lc.height = 192; const q = lc.getContext('2d'), cw = 2048 / SIGN_TXT.length; q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '900 176px "Arial Black", Impact, system-ui, sans-serif'; [...SIGN_TXT].forEach((ch, i) => { q.save(); q.translate((i + 0.5) * cw, 100); const w = q.measureText(ch).width; q.scale(Math.min(1, (cw - 14) / w), 1.18); q.fillText(ch, 0, 0); q.restore(); });
  const lt = new T.CanvasTexture(lc); lt.colorSpace = T.SRGBColorSpace; lt.anisotropy = 4;
  const star = canvasTex(128, (c, s) => { c.fillStyle = '#3a3538'; c.fillRect(0, 0, s, s); for (let i = 0; i < 420; i++) { c.fillStyle = i % 3 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.25)'; c.fillRect((i * 53) % s, (i * 97) % s, 2, 2); } const p = (R, r) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, m = i % 2 ? r : R; c.lineTo(s / 2 + Math.cos(a) * m, s / 2 + 4 + Math.sin(a) * m); } c.closePath(); }; c.fillStyle = '#e0b04c'; p(60, 25); c.fill(); c.fillStyle = '#e57f86'; p(53, 21.5); c.fill(); c.fillStyle = '#e0b04c'; c.beginPath(); c.arc(s / 2, s / 2 + 2, 7, 0, 6.3); c.fill(); });
  return {
    solid: std({ color: 0xffffff, roughness: 0.75 }), gold: std({ color: 0xe6bb62, metalness: 0.85, roughness: 0.28, envMap: ENV }), glow: new T.MeshBasicMaterial({ color: 0xffffff }), glass: std({ color: 0x2f4d61, metalness: 0.65, roughness: 0.1, envMap: ENV, emissive: 0xffd9a0, emissiveIntensity: 0 }),
    pool: std({ color: 0x35c3d6, roughness: 0.06, metalness: 0.15, envMap: ENV, emissive: 0x18b7d6, emissiveIntensity: 0.25 }), sign: new T.MeshStandardMaterial({ map: at, roughness: 0.6, emissive: 0xffffff, emissiveMap: at, emissiveIntensity: 0.15 }), letter: new T.MeshStandardMaterial({ map: lt, alphaTest: 0.5, roughness: 0.7, side: T.DoubleSide, emissive: 0xffffff, emissiveMap: lt, emissiveIntensity: 0.12 }),
    star: std({ map: star, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), jet: new T.MeshBasicMaterial({ color: 0xe6fbff, transparent: true, opacity: 0.5, depthWrite: false }), beam: new T.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.07, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false }),
  };
})();
// flat pictures (billboards, letters) merged into one mesh: q = { x, y, z, w, t, nx, ny, u0, v0, u1, v1 }
function luxQuads(list, mat, dbl) {
  const P = [], N = [], U = [], I = [];
  for (const q of list) { const o = P.length / 3, rx = q.ny, ry = -q.nx; for (const [s, k] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { P.push(q.x + rx * s * q.w, q.z + k * q.t, q.y + ry * s * q.w); N.push(q.nx, 0, q.ny); U.push(s < 0 ? q.u0 : q.u1, k < 0 ? q.v0 : q.v1); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new T.Mesh(g, mat); m.userData.own = true; m.userData.keep = true; m.castShadow = !!dbl; worldGroup.add(m); return m;
}
let luxDyn = [];
function buildLuxury() {
  luxDyn = []; if (!LUX) return;
  const box = (l, m, sh) => instanced(GEO.box, m, l, (o, d) => { d.position.set(o.x, o.z, o.y); d.scale.set(o.w, o.t, o.h); return o.c === undefined ? null : new T.Color(o.c); }, sh), cyl = (l, m, sh) => instanced(GEO.cyl, m, l, (o, d) => { d.position.set(o.x, o.z, o.y); d.scale.set(o.r, o.t, o.r); return o.c === undefined ? null : new T.Color(o.c); }, sh);
  // downtown towers get a golden crown, a tall spire, lit corners and an entrance canopy
  const tw = buildings.filter((b) => b.tower && !b.apt && !b.villa), B2 = [], G2 = [], L2 = [], push = (l, x0, y0, x1, y1, z0, z1, c) => l.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, w: x1 - x0, h: y1 - y0, t: z1 - z0, c }), spires = [];
  tw.forEach((b, i) => {
    const o = b.obs[0], z = o.gy + o.ht, x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; push(G2, x0 - 0.35, y0 - 0.35, x1 + 0.35, y1 + 0.35, z - 0.9, z + 0.25); push(B2, x0 + 2, y0 + 2, x1 - 2, y1 - 2, z, z + 2.6, 0xe9eef1); push(G2, x0 + 1.8, y0 + 1.8, x1 - 1.8, y1 - 1.8, z + 2.6, z + 2.9); spires.push({ x: cx, y: cy, z: z + 9, r: 0.42, t: 13 });
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) push(L2, x - 0.16, y - 0.16, x + 0.16, y + 0.16, o.gy + 4, z - 1, i % 2 ? 0xffe2ae : 0xa9ecff); push(G2, x0 - 1.4, y0 - 1.4, x1 + 1.4, y1 + 1.4, o.gy + 3.7, o.gy + 3.95);
  });
  box(B2, LXM.solid); box(G2, LXM.gold); box(L2, LXM.glow, false); const from = worldGroup.children.length;
  box(LUX.box, LXM.solid); box(LUX.gold, LXM.gold); box(LUX.glow, LXM.glow, false); box(LUX.glass, LXM.glass, false); box(LUX.pool.filter((o) => o.w), LXM.pool, false); cyl(LUX.pool.filter((o) => o.r), LXM.pool, false); cyl(LUX.cyl.filter((o) => o.r < 3), LXM.solid); { const disc = new T.CylinderGeometry(1, 1, 1, 30); instanced(disc, LXM.solid, LUX.cyl.filter((o) => o.r >= 3), (o, d) => { d.position.set(o.x, o.z, o.y); d.scale.set(o.r, o.t, o.r); return new T.Color(o.c); }); } cyl(LUX.goldCyl, LXM.gold); instanced(new T.ConeGeometry(1, 1, 8), LXM.gold, spires, (o, d) => { d.position.set(o.x, o.z, o.y); d.scale.set(o.r, o.t, o.r); });
  // street-level ornaments stop drawing where they would be specks; the crowns of the towers stay visible
  for (let i = from; i < worldGroup.children.length; i++) { const m = worldGroup.children[i].material; worldGroup.children[i].userData.maxD = m === LXM.solid ? 420 : MOBILE ? 220 : 380; }
  palmTrees(LUX.palms.map((p) => ({ x: p.x, y: p.y, g: hAt(p.x, p.y), h: p.h, s: p.h > 11 ? 2.15 : 2.4 })));
  instanced(new T.PlaneGeometry(1.35, 1.35).rotateX(-Math.PI / 2), LXM.star, LUX.stars, (o, d) => { d.position.set(o.x, hAt(o.x, o.y) + 0.125, o.y); d.rotation.y = -o.a; }, false);
  { const tiles = new Map(); for (const q of LUX.signs) { const k = Math.floor(q.x / INST_TILE) + ',' + Math.floor(q.y / INST_TILE), c = q.k % 2, r = Math.floor(q.k / 2), v1 = 1 - r / 8; if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push({ ...q, u0: c / 2, u1: c / 2 + 0.5, v1, v0: v1 - (q.k === 12 ? 98 / 2048 : 1 / 8) }); } for (const l of tiles.values()) luxQuads(l, LXM.sign); }
  if (LUX.letters.length) { const n = SIGN_TXT.length, l = []; for (const q of LUX.letters) for (const d of [-0.5, -0.25, 0, 0.25, 0.5]) { const nx = Math.sin(q.a), ny = Math.cos(q.a); l.push({ x: q.x + nx * d, y: q.y + ny * d, z: q.z + 5.5, w: 7, t: 11, nx, ny, u0: q.i / n, u1: (q.i + 1) / n, v0: 0, v1: 1 }); } const m = luxQuads(l, LXM.letter, true); m.userData.maxD = 1400; }
  // fountain jets
  { const parts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); parts.push(new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(c * 4, 0, s * 4), new T.Vector3(c * 2.9, 3.6, s * 2.9), new T.Vector3(c * 1.2, 1.5, s * 1.2)), 7, 0.06, 4)); } parts.push(new T.CylinderGeometry(0.05, 0.24, 3.4, 7, 1, true).translate(0, 3.2, 0)); const jet = mergeGeo(parts); for (const f of LUX.founts) { const m = new T.Mesh(jet, LXM.jet); m.position.set(f.x, f.g + 0.95, f.y); m.userData.lux = 'jet'; m.renderOrder = 2; worldGroup.add(m); luxDyn.push(m); } }
  if (LUX.pier) buildWheel(LUX.pier);
  // searchlights over downtown at night
  const cone = new T.CylinderGeometry(7, 0.5, 130, 14, 1, true).translate(0, 65, 0);
  tw.slice().sort((a, b) => b.obs[0].ht - a.obs[0].ht).slice(0, 4).forEach((b, i) => { const o = b.obs[0], m = new T.Mesh(cone, LXM.beam); m.position.set(o.x + o.w / 2, o.gy + o.ht + 2, o.y + o.h / 2); m.rotation.order = 'YXZ'; m.rotation.x = 0.45; m.userData.lux = 'beam'; m.userData.k = i; m.visible = false; m.renderOrder = 3; worldGroup.add(m); luxDyn.push(m); });
}
function mergeGeo(list) { const P = [], N = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return g; }
function buildWheel(P) {
  const W = P.wheel, R = 13, hub = P.Z + R + 2.6, rot = new T.Group(); rot.rotation.order = 'YXZ'; rot.position.set(W.x, hub, W.y); rot.rotation.y = W.a; rot.userData.lux = 'wheel';
  const ring = [], spoke = []; for (const z of [-1.15, 1.15]) { ring.push(new T.TorusGeometry(R, 0.16, 5, 48).translate(0, 0, z), new T.TorusGeometry(R * 0.55, 0.1, 4, 32).translate(0, 0, z)); for (let i = 0; i < 16; i++) spoke.push(new T.BoxGeometry(0.12, R, 0.1).translate(0, R / 2, z).rotateZ(i * Math.PI / 8)); } spoke.push(new T.CylinderGeometry(0.9, 0.9, 3.4, 14).rotateX(Math.PI / 2));
  const add = (geo, mat) => { const m = new T.Mesh(geo, mat); m.userData.keep = true; rot.add(m); return m; }; add(mergeGeo(ring.concat(spoke)), LXM.solid).castShadow = true; add(mergeGeo([-1.35, 1.35].map((z) => new T.TorusGeometry(R + 0.05, 0.09, 4, 48).translate(0, 0, z))), new T.MeshBasicMaterial({ color: 0xff8fc0 }));
  for (let c = 0; c < 4; c++) { const g = []; for (let i = c; i < 16; i += 4) { const a = i * Math.PI / 8; g.push(new T.CylinderGeometry(0.95, 0.95, 1.9, 10).rotateX(Math.PI / 2).translate(Math.cos(a) * R, Math.sin(a) * R, 0)); } add(mergeGeo(g), std({ color: [0xf05a6b, 0xf7c64a, 0x3fb9b0, 0x5b8def][c], roughness: 0.5 })).castShadow = true; }
  worldGroup.add(rot); luxDyn.push(rot);
  // two A-frames carry the axle: side = along the axle, foot = along the beach
  const ax = { x: Math.sin(W.a), y: Math.cos(W.a) }, leg = []; for (const s of [-2.3, 2.3]) for (const f of [-7.5, 7.5]) { const a = new T.Vector3(W.x + ax.x * s + ax.y * f, P.Z, W.y + ax.y * s - ax.x * f), b = new T.Vector3(W.x + ax.x * s, hub, W.y + ax.y * s), L = a.distanceTo(b), g = new T.CylinderGeometry(0.28, 0.36, L, 8); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); leg.push(g); }
  const m = new T.Mesh(mergeGeo(leg), LXM.solid); m.castShadow = true; m.userData.keep = true; worldGroup.add(m);
}
function updateLuxury(dt) {
  const t = performance.now() / 1000, g = WX.glow, cx = camera.position.x, cz = camera.position.z;
  LXM.glow.color.setScalar(lerp(0.8, 1.25, Math.min(1, g))); LXM.sign.emissiveIntensity = lerp(0.12, 0.85, Math.min(1, g)); LXM.letter.emissiveIntensity = lerp(0.1, 0.75, Math.min(1, g)); LXM.glass.emissiveIntensity = g * 0.35; LXM.pool.emissiveIntensity = lerp(0.2, 0.7, Math.min(1, g));
  for (const o of luxDyn) {
    const k = o.userData.lux, d = d2(o.position.x, o.position.z, cx, cz);
    if (k === 'jet') { o.visible = d < (MOBILE ? 130 * 130 : 240 * 240); o.scale.y = 0.94 + 0.08 * Math.sin(t * 5 + o.position.x); }
    else if (k === 'wheel') { o.visible = d < (MOBILE ? 480 * 480 : 900 * 900); o.rotation.z += dt * 0.12; }
    else { o.visible = g > 0.35 && d < 800 * 800; o.rotation.y = o.userData.k * 1.7 + Math.sin(t * 0.22 + o.userData.k) * 1.6; o.rotation.x = 0.42 + 0.16 * Math.sin(t * 0.31 + o.userData.k * 2); }
  }
}
