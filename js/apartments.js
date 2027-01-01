'use strict';
// ---------- gedung apartemen: mengisi pusat kota dan pinggir jalan besar dengan gedung 5 sampai 15 lantai ----------
// Gedungnya padat (tidak bisa dimasuki): satu kotak untuk tabrakan, dinding dengan jendela berulang, balkon, toko di
// lantai dasar, dan toren air di atap. Dinding digabung per bahan dan per petak peta, balkon digambar sebagai instance.
const APT_FLOOR = 3.1, APT_BAY = 3.6, APT_G = 4.2;   // storey height, window spacing, height of the shop floor
const APT_TINT = [0xfff6e6, 0xfbe3c8, 0xf5c9ad, 0xfdfbf6, 0xf7ddd6, 0xcfe6dc, 0xf3dcae, 0xd6e4f0, 0xf2c4bb, 0xffffff];   // cream, peach, coral, mint: sunny coast colours
function addApartments(n, near, blocked) {
  let k = 0, tries = 0; const C = WORLD / 2;
  while (k < n && tries++ < 16000) {
    let w = Math.round(rand(3.6, 6.4)) * APT_BAY, h = Math.round(rand(3.4, 4.6)) * APT_BAY, x, y; if (Math.random() < 0.5) [w, h] = [h, w];
    if (tries % 3) { const q = randomRoadSpot(), side = Math.random() < 0.5 ? -1 : 1, gap = q.r.w / 2 + rand(4.6, 7.5) + (Math.abs(q.dy) * w + Math.abs(q.dx) * h) / 2; if (q.r.tol || q.r.ramp) continue; x = q.x - q.dy * gap * side - w / 2; y = q.y + q.dx * gap * side - h / 2; }
    else { const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * Math.min(near, CITY_R2 * 1.2); x = C + Math.cos(a) * r - w / 2; y = C + Math.sin(a) * r - h / 2; }
    const dc = Math.hypot(x + w / 2 - C, y + h / 2 - C); if (dc > near || blocked(x, y, w, h)) continue;
    const fl = Math.round(clamp(rand(5, 9) + (1 - dc / near) * rand(1, 8), 5, 15)), ht = APT_G + fl * APT_FLOOR;
    const o = addRect(x, y, w, h, 0, ht, 'apartment', 'apartment');
    buildings.push({ x, y, w, h, tower: true, mat: 'apartment', obs: [o], wins: [], apt: { fl, style: randi(0, 2), tint: pick(APT_TINT), balc: Math.random() < 0.75, step: fl > 8 && Math.random() < 0.5, seed: randi(0, 999) } });
    k++;
  }
  return k;
}
// the rest of the island: rows of buildings along every street, then the gaps behind them
function fillIsland() {
  const C = WORLD / 2, cell = (v) => clamp(Math.floor(v / CELL), 0, GN - 1);
  const rectFree = (x, y, w, h, m) => {
    syncFreeGrid();
    for (let j = cell(y - m); j <= cell(y + h + m); j++) for (let i = cell(x - m); i <= cell(x + w + m); i++) for (const o of freeGrid.cells[j * GN + i] || []) {
      const ox = clamp(x + w / 2, o.kind === 'circle' ? o.x - o.r : o.x, o.kind === 'circle' ? o.x + o.r : o.x + o.w), oy = clamp(y + h / 2, o.kind === 'circle' ? o.y - o.r : o.y, o.kind === 'circle' ? o.y + o.r : o.y + o.h);
      if (ox > x - m && ox < x + w + m && oy > y - m && oy < y + h + m) return false;
    }
    return true;
  };
  const keep = areas.filter((a) => /PELABUHAN|MERCU/.test(a.name)).map((a) => ({ x: a.x, y: a.y, r: a.r + 6 })).concat(pumpSites.map((p) => ({ x: p.x, y: p.y, r: 15 })), LUX.keep);
  const stairs = []; for (const st of rail.stations) { const f = railAt(st.s); for (let lx = -24 - (st.run || 24); lx <= 24; lx += 5) stairs.push({ x: f.x + f.dx * lx - f.dy * 4.3 * st.side, y: f.y + f.dy * lx + f.dx * 4.3 * st.side }); }
  const elev = []; for (const b of bridges) b.pts.forEach((p, i) => { if (i % 3 === 0) elev.push({ x: p.x, y: p.y, r: b.w / 2 + 3 }); });
  const clash = (x, y, w, h, m) => {
    const cx = x + w / 2, cy = y + h / 2, R = Math.hypot(w, h) / 2;
    if (islandD(cx, cy) < R + 9 || Math.hypot(cx - C, cy - C) < CITY_R || rectHitsRoad(x, y, w, h, 4) || !rectFree(x, y, w, h, m) || riverD(cx, cy) < R + 5 || railDist(cx, cy) < R + 4 || inEstate(cx, cy, R + 3)) return true;
    if (keep.some((k) => d2(k.x, k.y, cx, cy) < (k.r + R * 0.8) ** 2) || stairs.some((k) => d2(k.x, k.y, cx, cy) < (R + 5) ** 2) || elev.some((k) => distRect(k.x, k.y, x, y, w, h) < k.r)) return true;
    let lo = 1e9, hi = -1e9; for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h], [cx, cy]]) { const g = hAt(px, py); lo = Math.min(lo, g); hi = Math.max(hi, g); } return hi - lo > 2.2 || lo < 0.35;
  };
  const near = (x, y) => clamp(1 - (Math.hypot(x - C, y - C) - CITY_R2) / 420, 0, 1);
  const put = (x, y, w, h) => {
    const k = near(x + w / 2, y + h / 2), u = Math.random(), low = u < 0.2 - k * 0.1, fl = low ? randi(1, 3) : Math.round(rand(4, 8) + k * rand(0, 6) + (u > 0.9 ? 5 : 0)), ht = APT_G + fl * APT_FLOOR;
    const o = addRect(x, y, w, h, 0, ht, 'apartment', 'apartment'); let g = -1e9; for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) g = Math.max(g, hAt(px, py)); o.gy = g;
    buildings.push({ x, y, w, h, gz: g, tower: true, mat: 'apartment', obs: [o], wins: [], apt: { fl, style: randi(0, 2), tint: pick(APT_TINT), balc: !low && Math.random() < 0.45, step: fl > 8 && Math.random() < 0.4, seed: randi(0, 999), low, off: !low && fl > 5 && Math.random() < 0.28 } });
  };
  placeVillas(clash);
  const size = () => [randi(3, 6) * APT_BAY, randi(3, 4) * APT_BAY];
  // rows along the roads: each side is walked from end to end
  for (const r of roads.slice().sort((a, b) => (b.town ? 1 : 0) - (a.town ? 1 : 0))) {
    if (r.estate) continue;
    for (const sd of [-1, 1]) for (let s = 6; s < r.len - 4;) {
      const p = pathAt(r, s), hor = Math.abs(p.dx) > Math.abs(p.dy), [l, t] = size(); let done = false;
      for (const [L, D] of [[l, t], [3 * APT_BAY, 3 * APT_BAY]]) {
        const w = hor ? L : D, h = hor ? D : L, q = pathAt(r, s + L / 2), gap = r.w / 2 + 4.3 + (r.tol ? 3 : 0) + (Math.abs(q.dy) * w + Math.abs(q.dx) * h) / 2, x = q.x - q.dy * gap * sd - w / 2, y = q.y + q.dx * gap * sd - h / 2;
        if (!clash(x, y, w, h, 2.1)) { put(x, y, w, h); s += L + 2.4; done = true; break; }
      }
      if (!done) s += 4;
    }
  }
  // what is left behind the rows
  for (let k = 0; k < 16000; k++) { const [l, t] = k % 2 ? size() : [3 * APT_BAY, 3 * APT_BAY], w = k & 2 ? l : t, h = k & 2 ? t : l, x = rand(30, WORLD - 30 - w), y = rand(30, WORLD - 30 - h); if (!clash(x, y, w, h, 2.8)) put(x, y, w, h); }
}
// one facade texture = 4 windows x 4 storeys; the matching glow map lights some of the windows in the evening
const APT_TEX = [0, 1, 2].map((st) => {
  const S = 512, c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = c.height = e.width = e.height = S; const g = c.getContext('2d'), q = e.getContext('2d'), u = S / 4;
  g.fillStyle = '#e9e7e2'; g.fillRect(0, 0, S, S); q.fillStyle = '#000'; q.fillRect(0, 0, S, S);
  const im = g.getImageData(0, 0, S, S); for (let i = 0; i < im.data.length; i += 4) { const v = (Math.random() - 0.5) * 9; im.data[i] += v; im.data[i + 1] += v; im.data[i + 2] += v; } g.putImageData(im, 0, 0);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = i * u, y = j * u, R = (a, b) => a + Math.random() * (b - a); let wx, wy, ww, wh;
    if (st === 0) { wx = 26; wy = 30; ww = 76; wh = 66; } else if (st === 1) { wx = 14; wy = 34; ww = 100; wh = 58; } else { wx = i % 2 ? 20 : 34; wy = i % 2 ? 22 : 34; ww = i % 2 ? 88 : 60; wh = i % 2 ? 96 : 58; }
    if (st === 1) { g.fillStyle = 'rgba(120,116,110,0.35)'; g.fillRect(x, y + 24, u, 78); }
    g.fillStyle = 'rgba(60,55,50,0.28)'; g.fillRect(x + wx - 3, y + wy + wh, ww + 6, 13); g.fillStyle = '#f6f5f2'; g.fillRect(x + wx - 5, y + wy - 5, ww + 10, wh + 10);
    const gr = g.createLinearGradient(x, y + wy, x + ww * 0.5, y + wy + wh); gr.addColorStop(0, '#6f8ea3'); gr.addColorStop(0.5, '#3a4d5c'); gr.addColorStop(1, '#22303b'); g.fillStyle = gr; g.fillRect(x + wx, y + wy, ww, wh);
    if (Math.random() < 0.6) { g.fillStyle = ['rgba(226,214,190,0.75)', 'rgba(190,205,214,0.7)', 'rgba(214,176,160,0.7)'][Math.floor(R(0, 3))]; const cw = ww * R(0.18, 0.42); g.fillRect(x + wx, y + wy, cw, wh); if (Math.random() < 0.5) g.fillRect(x + wx + ww - cw, y + wy, cw, wh); }
    g.fillStyle = '#f0efeb'; g.fillRect(x + wx + ww / 2 - 2, y + wy, 4, wh); if (st === 2 && i % 2) g.fillRect(x + wx, y + wy + 26, ww, 4);
    g.fillStyle = '#d8d5cf'; g.fillRect(x + wx - 8, y + wy + wh + 4, ww + 16, 6);
    if (Math.random() < 0.4 && st !== 2) { g.fillStyle = '#f4f4f2'; g.fillRect(x + 4, y + 104, 28, 18); g.strokeStyle = '#a9adb0'; g.lineWidth = 2; g.beginPath(); g.arc(x + 15, y + 113, 6, 0, 7); g.stroke(); }
    g.fillStyle = 'rgba(90,84,76,0.16)'; g.fillRect(x + wx + 4, y + wy + wh + 11, 3, 20); g.fillStyle = 'rgba(110,105,98,0.45)'; g.fillRect(x, y, u, 3);
    if (Math.random() < 0.42) { q.fillStyle = ['#ffd99a', '#ffe9c4', '#cfe4ff'][Math.floor(R(0, 3))]; q.globalAlpha = R(0.45, 1); q.fillRect(x + wx, y + wy, ww, wh); q.globalAlpha = 1; q.fillStyle = '#000'; q.fillRect(x + wx + ww / 2 - 2, y + wy, 4, wh); }
  }
  const mk = (cv, srgb) => { const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = MOBILE ? 2 : 8; return t; };
  return { map: mk(c), glow: mk(e) };
});
// shop fronts for the ground floor: 8 units of 3.6 m in a row
const APT_SHOP = (() => {
  const c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = e.width = 2048; c.height = e.height = 256; const g = c.getContext('2d'), q = e.getContext('2d'); q.fillStyle = '#000'; q.fillRect(0, 0, 2048, 256);
  const S = [['MINIMARKET', '#c33b2f'], ['LAUNDRY', '#2f7fb5'], ['', ''], ['KOPI', '#5b3c28'], ['APOTEK', '#2d8a55'], ['', ''], ['SALON', '#a2487f'], ['BAKMIE', '#c9862a']];
  S.forEach(([n, col], i) => {
    const x = i * 256; g.fillStyle = '#cfc9be'; g.fillRect(x, 0, 256, 256); g.fillStyle = '#8e887e'; g.fillRect(x, 0, 10, 256); g.fillRect(x + 246, 0, 10, 256); g.fillStyle = '#6f6a62'; g.fillRect(x, 240, 256, 16);
    if (!n) { if (i === 2) { g.fillStyle = '#2f3940'; g.fillRect(x + 66, 56, 124, 184); g.fillStyle = '#6d8796'; g.fillRect(x + 74, 64, 50, 168); g.fillRect(x + 132, 64, 50, 168); g.fillStyle = '#b8b2a7'; g.fillRect(x + 40, 40, 176, 12); q.fillStyle = '#8f9a9c'; q.fillRect(x + 74, 64, 108, 168); } else { g.fillStyle = '#a4a9ab'; g.fillRect(x + 20, 50, 216, 190); g.fillStyle = 'rgba(60,64,68,0.5)'; for (let y = 54; y < 240; y += 11) g.fillRect(x + 20, y, 216, 2); } return; }
    g.fillStyle = col; g.fillRect(x + 6, 14, 244, 50); g.fillStyle = '#fff'; g.font = '800 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x + 128, 40, 226);
    q.fillStyle = col; q.globalAlpha = 0.55; q.fillRect(x + 6, 14, 244, 50); q.globalAlpha = 1; q.fillStyle = '#fff'; q.font = g.font; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(n, x + 128, 40, 226);
    const gr = g.createLinearGradient(0, 80, 0, 240); gr.addColorStop(0, '#5d7381'); gr.addColorStop(1, '#2c373f'); g.fillStyle = '#e8e6e1'; g.fillRect(x + 18, 84, 220, 156); g.fillStyle = gr; g.fillRect(x + 24, 90, 132, 144); g.fillRect(x + 164, 90, 68, 150); q.fillStyle = '#c9b48c'; q.fillRect(x + 24, 90, 132, 144); q.fillRect(x + 164, 90, 68, 150);
    for (let k = 0; k < 9; k++) { g.fillStyle = `hsl(${(k * 67 + i * 40) % 360},45%,62%)`; g.fillRect(x + 32 + k * 13, 176 + (k % 3) * 8, 9, 50 - (k % 3) * 8); }
    g.fillStyle = '#f2f2f0'; g.fillRect(x + 168, 160, 4, 26);
    for (let k = 0; k < 11; k++) { g.fillStyle = k % 2 ? '#f4f1ea' : col; g.fillRect(x + 6 + k * 22.2, 64, 22.2, 20); }
  });
  const mk = (cv) => { const t = new T.CanvasTexture(cv); t.wrapS = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = MOBILE ? 2 : 8; return t; };
  return { map: mk(c), glow: mk(e) };
})();
const APT_MAT = APT_TEX.map((t) => new T.MeshStandardMaterial({ map: t.map, vertexColors: true, roughness: 0.85, emissive: 0xffffff, emissiveMap: t.glow, emissiveIntensity: 0 }));
APT_MAT.push(new T.MeshStandardMaterial({ map: APT_SHOP.map, roughness: 0.75, emissive: 0xffffff, emissiveMap: APT_SHOP.glow, emissiveIntensity: 0 }));
// glass curtain wall for the office blocks around downtown
{
  const mk = (glow) => canvasTex(256, (g, s) => { const u = s / 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = (i * 7 + j * 13) % 5; if (glow) g.fillStyle = v < 2 ? '#ffdfa6' : '#0a0d10'; else { const q = g.createLinearGradient(i * u, j * u, i * u + u, j * u + u); q.addColorStop(0, ['#8fc0d8', '#7db2cf', '#a3cfe0', '#6fa5c4', '#93c4d6'][v]); q.addColorStop(1, '#3c6d8c'); g.fillStyle = q; } g.fillRect(i * u, j * u, u, u); g.fillStyle = glow ? '#000' : '#e8edf0'; g.fillRect(i * u, j * u, u, 7); g.fillRect(i * u, j * u, 4, u); } });
  APT_MAT.push(new T.MeshStandardMaterial({ map: mk(false), roughness: 0.14, metalness: 0.45, envMap: ENV, emissive: 0xffffff, emissiveMap: mk(true), emissiveIntensity: 0 }));
}
function apartmentGlow(k) { APT_MAT.forEach((m, i) => { m.emissiveIntensity = k * (i === 3 ? 0.8 : 0.62); }); }
function buildApartments() {
  const list = buildings.filter((b) => b.apt); if (!list.length) return;
  for (const b of list) b.apt.style = (Math.floor(b.x / INST_TILE) * 7 + Math.floor(b.y / INST_TILE) * 5) % 3;   // one facade per map tile keeps the draw calls down
  for (const b of list) if (b.apt.off && Math.hypot(b.x - WORLD / 2, b.y - WORLD / 2) < CITY_R2 * 2.4) { b.apt.style = 4; b.apt.balc = false; }
  const B = new Map(), slab = [], rail = [], roof = [], tank = [], col = new T.Color();
  const quad = (mat, bx, by, p, n, uv, c) => {
    const key = mat + ':' + Math.floor(bx / INST_TILE) + ',' + Math.floor(by / INST_TILE); let q = B.get(key); if (!q) B.set(key, q = { mat, P: [], N: [], U: [], C: [], I: [] });
    const o = q.P.length / 3; for (const v of p) q.P.push(v[0], v[1], v[2]); for (let i = 0; i < 4; i++) { q.N.push(n[0], n[1], n[2]); q.C.push(c.r, c.g, c.b); } q.U.push(...uv); q.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  for (const b of list) {
    const o = b.obs[0], A = b.apt, g = o.gy, top = g + o.ht, cx = b.x + b.w / 2, cy = b.y + b.h / 2; col.setHex(A.tint); const white = WHITE_C;
    const ring = (x0, y0, x1, y1, z0, z1, mat, perV, v0, c, shift) => {
      for (const [ax, ay, bx, by, nx, ny] of [[x1, y0, x0, y0, 0, -1], [x0, y1, x1, y1, 0, 1], [x0, y0, x0, y1, -1, 0], [x1, y1, x1, y0, 1, 0]]) {
        const L = Math.hypot(bx - ax, by - ay), nb = Math.max(1, Math.round(L / APT_BAY)), s = (shift + (nx ? 3 : 0) + (nx + ny > 0 ? 5 : 0)) % 8, u0 = s / perV, u1 = (s + nb) / perV;
        quad(mat, cx, cy, [[ax, z0, ay], [bx, z0, by], [bx, z1, by], [ax, z1, ay]], [nx, 0, ny], [u0, v0[0], u1, v0[0], u1, v0[1], u0, v0[1]], c);
      }
    };
    ring(b.x, b.y, b.x + b.w, b.y + b.h, g, g + APT_G, 3, 8, [0, 1], white, A.seed);
    const cut = A.step ? 3 : 0, f1 = A.fl - cut, z1 = g + APT_G + f1 * APT_FLOOR; ring(b.x, b.y, b.x + b.w, b.y + b.h, g + APT_G, z1, A.style, 4, [0, f1 / 4], col, A.seed);
    let rx0 = b.x, ry0 = b.y, rx1 = b.x + b.w, ry1 = b.y + b.h;
    if (cut) { roof.push({ x: cx, y: cy, z: z1 + 0.1, w: b.w + 0.3, h: b.h + 0.3, t: 0.3 }); const e = APT_BAY / 2; rx0 += e; ry0 += e; rx1 -= e; ry1 -= e; ring(rx0, ry0, rx1, ry1, z1, top, A.style, 4, [f1 / 4, A.fl / 4], col, A.seed + 1); }
    // roof slab, parapet, stair house and water tanks
    const W = rx1 - rx0, H = ry1 - ry0; roof.push({ x: cx, y: cy, z: top - 0.1, w: W, h: H, t: 0.3 });
    for (const [x, y, w, h] of [[cx, ry0, W + 0.4, 0.25], [cx, ry1, W + 0.4, 0.25], [rx0, cy, 0.25, H], [rx1, cy, 0.25, H]]) roof.push({ x, y, z: top + 0.4, w, h, t: 1.1 });
    roof.push({ x: cx - W * 0.18, y: cy, z: top + 1.4, w: 4.2, h: 3.4, t: 2.8 }); tank.push({ x: cx + W * 0.24, y: cy - 1.3, z: top + 1.5, c: A.seed % 2 ? 0xd8742c : 0x3b78b4 }, { x: cx + W * 0.24, y: cy + 1.3, z: top + 1.5, c: A.seed % 2 ? 0xd8742c : 0x3b78b4 });
    roof.push({ x: cx, y: cy, z: g + 0.02, w: b.w + 4.4, h: b.h + 4.4, t: 0.12 });   // paved forecourt
    // a ledge above the shops, and balconies on the two long sides
    slab.push({ x: cx, y: cy, z: g + APT_G, w: b.w + 1.6, h: b.h + 1.6, t: 0.22, c: col.clone() });
    if (!A.balc) continue; const hor = b.w >= b.h, L = hor ? b.w : b.h, nb = Math.round(L / APT_BAY);
    for (const s of [-1, 1]) for (let i = A.seed % 2; i < nb; i += 2) for (let f = 1; f < f1; f++) {
      const a = -L / 2 + (i + 0.5) * APT_BAY, d = (hor ? b.h : b.w) / 2, z = g + APT_G + f * APT_FLOOR, at = (out) => (hor ? [cx + a, cy + s * (d + out)] : [cx + s * (d + out), cy + a]), sz = (l, t) => (hor ? { w: l, h: t } : { w: t, h: l }), p = at(0.55), r = at(1.08);
      slab.push({ x: p[0], y: p[1], z: z + 0.05, ...sz(3.1, 1.15), t: 0.14, c: white }); rail.push({ x: r[0], y: r[1], z: z + 0.6, ...sz(3.1, 0.07), t: 0.95, c: col.clone().multiplyScalar(0.8) });
    }
  }
  for (const q of B.values()) {
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(q.P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(q.N, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(q.U, 2)); if (q.mat < 3) geo.setAttribute('color', new T.Float32BufferAttribute(q.C, 3)); geo.setIndex(q.I);
    const m = new T.Mesh(geo, APT_MAT[q.mat]); m.castShadow = q.mat !== 3; m.receiveShadow = true; m.userData.own = true; worldGroup.add(m);
  }
  const put = (r, d) => { d.position.set(r.x, r.z, r.y); d.scale.set(r.w, r.t, r.h); return r.c; }, plain = std({ color: 0xffffff, roughness: 0.85 });
  instanced(GEO.box, std({ color: 0x9a9c9c, roughness: 0.95 }), roof, put); instanced(GEO.box, plain, slab, put, false); instanced(GEO.box, plain, rail, put, false);
  instanced(GEO.cyl, std({ color: 0xffffff, roughness: 0.5 }), tank, (t, d) => { d.position.set(t.x, t.z, t.y); d.scale.set(0.95, 2.1, 0.95); return new T.Color(t.c); });
}
