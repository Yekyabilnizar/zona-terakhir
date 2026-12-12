'use strict';
// Detail pulau: area bernama, rambu, bangku, pagar, ladang panel surya, kincir angin, menara air, mercusuar,
// pelabuhan kontainer, pohon kelapa, batu pantai dan alang-alang di tepi sungai. Semuanya ringan (instancing).
let areas = [], areaDeco = null, areaLast = null, areaT = 0, turbines = [];
function genDetails() {
  areas = []; turbines = [];
  areaDeco = { signs: [], palms: [], towers: [], light: null, reeds: [], umbrellas: [] };
  const C = WORLD / 2;
  const insideB = (x, y, m) => buildings.some((b) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m);
  // remove loose vegetation and cover from an area that is about to get a landmark
  const clearArea = (x, y, r) => {
    obstacles = obstacles.filter((o) => !((o.type === 'tree' || o.type === 'rock' || o.type === 'crate' || o.type === 'cover' || o.type === 'container') && Math.hypot((o.kind === 'rect' ? o.x + o.w / 2 : o.x) - x, (o.kind === 'rect' ? o.y + o.h / 2 : o.y) - y) < r));
    for (let i = bushes.length - 1; i >= 0; i--) if (Math.hypot(bushes[i].x - x, bushes[i].y - y) < r) bushes.splice(i, 1);
  };
  const spot = (r, pred, tries) => {
    for (let k = 0; k < (tries || 300); k++) {
      const x = rand(20, WORLD - 20), y = rand(20, WORLD - 20);
      if (islandD(x, y) < 22 || onRoad(x, y, r + 3) || insideB(x, y, r + 3) || railDist(x, y) < r + 6) continue;
      if (pred && !pred(x, y)) continue;
      clearArea(x, y, r + 2);
      return { x, y };
    }
    return null;
  };
  const flat = (x, y, r) => Math.abs(hAt(x - r, y) - hAt(x + r, y)) < 0.8 && Math.abs(hAt(x, y - r) - hAt(x, y + r)) < 0.8;
  // ---- named areas ----
  areas.push({ name: 'PUSAT KOTA', x: C, y: C, r: 80 });
  const names = ['BUKIT ELANG', 'BUKIT SURYA', 'BUKIT KABUT'];
  hillList.slice().sort((a, b) => b.h - a.h).slice(0, 3).forEach((h, i) => areas.push({ name: names[i], x: h.x, y: h.y, r: h.rx * 1.1 }));
  for (const st of rail.stations) areas.push({ name: st.name, x: st.x, y: st.y, r: 30 });
  if (river && river.pts.length) {
    const ends = river.pts.filter((p) => islandD(p.x, p.y) > 6);
    if (ends.length) { areas.push({ name: 'MUARA SUNGAI', x: ends[0].x, y: ends[0].y, r: 30 }); const e2 = ends[ends.length - 1]; areas.push({ name: 'HULU SUNGAI', x: e2.x, y: e2.y, r: 30 }); }
  }
  // ---- harbour: two rows of stacked containers near the coast ----
  let port = null;
  for (let k = 0; k < 400 && !port; k++) {
    const a = rand(0, Math.PI * 2), r = coastR(a) - 62, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
    if (islandD(x, y) < 30 || onRoad(x, y, 16) || riverD(x, y) < 18 || railDist(x, y) < 24 || insideB(x, y, 14) || !flat(x, y, 10)) continue;
    port = { x, y, a };
  }
  if (port) {
    clearArea(port.x, port.y, 26);
    areas.push({ name: 'PELABUHAN', x: port.x, y: port.y, r: 28 });
    const ux = -Math.sin(port.a), uy = Math.cos(port.a);   // along the coast
    for (let row = 0; row < 2; row++) for (let i = -3; i <= 3; i++) {
      const cx = port.x + ux * i * 7 + Math.cos(port.a) * (row * 9 - 4.5), cy = port.y + uy * i * 7 + Math.sin(port.a) * (row * 9 - 4.5);
      const horiz = Math.abs(ux) > Math.abs(uy), w = horiz ? 6.1 : 2.45, h = horiz ? 2.45 : 6.1;
      if (Math.random() < 0.15 || rectHitsRoad(cx - w / 2, cy - h / 2, w, h, 1)) continue;
      const o = addRect(cx - w / 2, cy - h / 2, w, h, 0, 2.6, 'container', 'container'); o.color = pick([0x9a5444, 0x52708c, 0x5d7754, 0xb09a5e, 0x80807a, 0xa8402e]);
      if (Math.random() < 0.45) { const t = addRect(cx - w / 2, cy - h / 2, w, h, 2.6, 5.2, 'container', 'container'); t.color = pick([0x52708c, 0xb09a5e, 0x9a5444, 0x5d7754]); }
    }
  }
  // ---- lighthouse on the opposite side of the island ----
  {
    const a = port ? port.a + Math.PI + rand(-0.4, 0.4) : rand(0, 6.28);
    for (let k = 0; k < 40 && !areaDeco.light; k++) {
      const aa = a + rand(-0.5, 0.5), r = coastR(aa) - 16, x = C + Math.cos(aa) * r, y = C + Math.sin(aa) * r;
      if (!circleFree(x, y, 3.5) || onRoad(x, y, 6) || riverD(x, y) < 10) continue;
      const o = addObs({ kind: 'circle', x, y, r: 1.7, base: 0, ht: 19, type: 'lighthouse' });
      areaDeco.light = o; areas.push({ name: 'MERCU SUAR', x, y, r: 26 });
    }
  }
  // ---- road signs ----
  for (const r of roads) {
    let side = 1;
    for (let d = 25; d < r.len - 10; d += 60) {
      const p = pathAt(r, d + rand(-6, 6)), off = r.w / 2 + 2.3, x = p.x - p.dy * off * side, y = p.y + p.dx * off * side;
      side = -side;
      if (!circleFree(x, y, 0.5) || onRoad(x, y, 1.6)) continue;
      const o = addObs({ kind: 'circle', x, y, r: 0.1, base: 0, ht: 2.6, type: 'sign' });
      o.ang = Math.atan2(p.dy, p.dx); o.col = pick([0x2d6fb8, 0xeeeeee, 0xe3b92c, 0x2f9f5a]); o.side = -side;
      areaDeco.signs.push(o);
    }
  }
  // ---- benches beside the roads near houses ----
  for (let k = 0; k < 16; k++) {
    const b = pick(buildings.filter((q) => !q.tower));
    const q = randomRoadSpot(), off = q.r.w / 2 + 2.2, side = Math.random() < 0.5 ? -1 : 1;
    const x = q.x - q.dy * off * side, y = q.y + q.dx * off * side;
    if (!b || !circleFree(x, y, 1.2) || onRoad(x, y, 1.2) || insideB(x, y, 1) || riverD(x, y) < 4) continue;
    const horiz = Math.abs(q.dx) > Math.abs(q.dy);
    addRect(x - (horiz ? 0.8 : 0.25), y - (horiz ? 0.25 : 0.8), horiz ? 1.6 : 0.5, horiz ? 0.5 : 1.6, 0, 0.5, 'cover', 'concrete');
  }
  // ---- low fences flanking house entrances (gap in the middle) ----
  let fences = 0;
  for (const b of buildings) {
    if (b.tower || b.station || Math.random() < 0.55) continue;
    const mids = [[b.x + b.w / 2, b.y - 3.2, true], [b.x + b.w / 2, b.y + b.h + 3.2, true], [b.x - 3.2, b.y + b.h / 2, false], [b.x + b.w + 3.2, b.y + b.h / 2, false]];
    mids.sort((m, n) => roadDist(m[0], m[1], 2) - roadDist(n[0], n[1], 2));
    const [mx, my, horiz] = mids[0];
    const len = (horiz ? b.w : b.h) + 2, gap = 3.2, seg = (len - gap) / 2;
    for (const sg of [-1, 1]) {
      const c = sg * (gap / 2 + seg / 2);
      const x = horiz ? mx + c - seg / 2 : mx - 0.1, y = horiz ? my - 0.1 : my + c - seg / 2, w = horiz ? seg : 0.2, h = horiz ? 0.2 : seg;
      if (rectHitsRoad(x, y, w, h, 0.8) || rectNearRiver(x, y, w, h, 2) || islandD(x, y) < 12 || overlapsObs(x, y, w, h)) continue;
      addRect(x, y, w, h, 0, 1.1, 'fence', 'concrete'); fences++;
    }
  }
  // ---- solar fields ----
  for (let f = 0; f < 3; f++) {
    const s = spot(10, (x, y) => flat(x, y, 8) && riverD(x, y) > 14);
    if (!s) continue;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 0; j++) {
      const x = s.x + i * 4.2 - 1.6, y = s.y + j * 3.2 - 0.8;
      if (circleFree(x + 1.6, y + 0.8, 1.9)) addRect(x, y, 3.2, 1.6, 0, 0.95, 'solar', 'roof');
    }
    if (f === 0) areas.push({ name: 'LADANG SURYA', x: s.x, y: s.y, r: 18 });
  }
  // ---- wind turbines on the biggest hills ----
  hillList.slice().sort((a, b) => b.h - a.h).slice(0, 4).forEach((h) => {
    const x = h.x + rand(-6, 6), y = h.y + rand(-6, 6);
    if (!circleFree(x, y, 2) || onRoad(x, y, 6)) return;
    const o = addObs({ kind: 'circle', x, y, r: 0.45, base: 0, ht: 26, type: 'turbine' });
    areaDeco.towers.push(o);
  });
  // ---- water towers ----
  for (let k = 0; k < 2; k++) { const s = spot(3, null); if (s) areaDeco.towers.push(addObs({ kind: 'circle', x: s.x, y: s.y, r: 1.0, base: 0, ht: 13, type: 'watertower' })); }
  // ---- palms and beach rocks along the coast ----
  let n = 0;
  for (let k = 0; k < 400 && n < 60; k++) {
    const a = rand(0, Math.PI * 2), d = rand(8, 24), r = coastR(a) - d, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
    if (onRoad(x, y, 2) || riverD(x, y) < 3 || insideB(x, y, 3) || hAt(x, y) > 2.2) continue;
    if (obstacles.some((o) => o.kind === 'circle' && d2(o.x, o.y, x, y) < 9)) continue;
    areaDeco.palms.push(addObs({ kind: 'circle', x, y, r: 0.22, base: 0, ht: 7, type: 'palm' })); n++;
  }
  for (let k = 0, m = 0; k < 300 && m < 26; k++) {
    const a = rand(0, Math.PI * 2), r = coastR(a) - rand(5, 14), x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
    if (onRoad(x, y, 3) || riverD(x, y) < 3 || obstacles.some((o) => o.kind === 'circle' && d2(o.x, o.y, x, y) < 12)) continue;
    const rr = rand(0.6, 1.6); addObs({ kind: 'circle', x, y, r: rr, ht: rr * 1.4, type: 'rock', s: 1 }); m++;
  }
  // beach umbrellas (decorative)
  for (let k = 0; k < 120 && areaDeco.umbrellas.length < 8; k++) {
    const a = rand(0, Math.PI * 2), r = coastR(a) - rand(5, 9), x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
    if (onRoad(x, y, 3) || riverD(x, y) < 4 || obstacles.some((o) => d2(o.x, o.y, x, y) < 10)) continue;
    areaDeco.umbrellas.push({ x, y, c: pick([0xd8483a, 0xf2f2e8, 0x2d8fd0, 0xe9b72c]) });
  }
  // reeds along the river banks
  if (river) for (let k = 0; k < 2200 && areaDeco.reeds.length < 420; k++) {
    const i = randi(0, river.pts.length - 1), q = river.pts[i], a = rand(0, 6.28), d = river.hw[i] + rand(-0.3, 2.4);
    const x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d;
    if (riverD(x, y) > 2.2 || riverD(x, y) < -0.2 || islandD(x, y) < 6 || onRoad(x, y, 2)) continue;
    areaDeco.reeds.push({ x, y, s: rand(1.2, 2.1), r: rand(0, 6.3) });
  }
}
function overlapsObs(x, y, w, h) {
  return obstacles.some((o) => o.kind === 'rect' ? (x < o.x + o.w + 0.4 && x + w + 0.4 > o.x && y < o.y + o.h + 0.4 && y + h + 0.4 > o.y) : (o.x > x - 0.5 && o.x < x + w + 0.5 && o.y > y - 0.5 && o.y < y + h + 0.5));
}
function buildDetailMeshes(group) {
  const D = areaDeco; if (!D) return;
  const white = std({ color: 0xf0f0ee, roughness: 0.5 }), steel = std({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.6 });
  // signs: pole + coloured plate facing the road
  instanced(GEO.cyl, MAT.metal, D.signs, (o, d) => { d.position.set(o.x, o.gy + 1.3, o.y); d.scale.set(0.05, 2.6, 0.05); }, false);
  instanced(GEO.box, std({ color: 0xffffff, roughness: 0.6 }), D.signs, (o, d) => { d.position.set(o.x, o.gy + 2.3, o.y); d.rotation.y = -o.ang; d.scale.set(0.05, 0.55, 0.8); return new T.Color(o.col); }, false);
  // palms
  const trunkM = std({ color: 0x8a6a48, roughness: 1 }), frondM = std({ color: 0x4f8a3e, roughness: 0.9, side: T.DoubleSide });
  instanced(GEO.cyl, trunkM, D.palms, (o, d) => { d.position.set(o.x, o.gy + 3.4, o.y); d.rotation.z = Math.sin(o.x) * 0.12; d.scale.set(0.2, 6.8, 0.2); }, false);
  const fr = [];
  for (const o of D.palms) for (let k = 0; k < 5; k++) fr.push({ o, a: k / 5 * Math.PI * 2 + o.x });
  instanced(GEO.box, frondM, fr, (q, d) => { d.position.set(q.o.x + Math.cos(q.a) * 0.9, q.o.gy + 6.7, q.o.y + Math.sin(q.a) * 0.9); d.rotation.set(0, -q.a, -0.35); d.scale.set(2.1, 0.06, 0.55); }, false);
  // wind turbines + water towers + lighthouse
  const tur = D.towers.filter((o) => o.type === 'turbine'), wt = D.towers.filter((o) => o.type === 'watertower');
  instanced(GEO.cyl, white, tur, (o, d) => { d.position.set(o.x, o.gy + 13, o.y); d.scale.set(0.42, 26, 0.42); });
  instanced(GEO.box, white, tur, (o, d) => { d.position.set(o.x, o.gy + 26.2, o.y); d.scale.set(1.0, 0.9, 0.9); });
  turbines = [];
  for (const o of tur) {
    const rotor = new T.Group(); rotor.position.set(o.x + 0.7, o.gy + 26.2, o.y);
    for (let k = 0; k < 3; k++) { const b = new T.Mesh(GEO.box, white); b.scale.set(0.12, 8.5, 0.35); b.position.y = 0; const piv = new T.Group(); piv.rotation.x = k * Math.PI * 2 / 3; b.position.y = 4.3; piv.add(b); rotor.add(piv); }
    group.add(rotor); turbines.push(rotor);
  }
  instanced(GEO.cyl, steel, wt, (o, d) => { d.position.set(o.x, o.gy + 5, o.y); d.scale.set(0.9, 10, 0.9); });
  instanced(GEO.cyl, std({ color: 0xb9c2c6, roughness: 0.5, metalness: 0.3 }), wt, (o, d) => { d.position.set(o.x, o.gy + 11.5, o.y); d.scale.set(3.3, 3.2, 3.3); });
  instanced(GEO.cyl, MAT.neonCyan, wt, (o, d) => { d.position.set(o.x, o.gy + 11.7, o.y); d.scale.set(3.35, 0.15, 3.35); }, false);
  if (D.light) {
    const o = D.light, bands = [];
    for (let i = 0; i < 4; i++) bands.push({ y: o.gy + 2.4 + i * 4.4, c: i % 2 ? 0xd8302a : 0xf3f1ea, r: 1.55 - i * 0.12 });
    instanced(GEO.cyl, std({ color: 0xffffff, roughness: 0.6 }), bands, (b, d) => { d.position.set(o.x, b.y, o.y); d.scale.set(b.r, 4.4, b.r); return new T.Color(b.c); });
    instanced(GEO.cyl, MAT.metal, [o], (q, d) => { d.position.set(o.x, o.gy + 19.2, o.y); d.scale.set(1.45, 0.4, 1.45); });
    instanced(GEO.sphere, new T.MeshBasicMaterial({ color: 0xfff2b8 }), [o], (q, d) => { d.position.set(o.x, o.gy + 20.2, o.y); d.scale.set(0.9, 0.9, 0.9); }, false);
    instanced(GEO.cyl, MAT.redLight, [o], (q, d) => { d.position.set(o.x, o.gy + 21.2, o.y); d.scale.set(0.2, 0.9, 0.2); }, false);
  }
  // umbrellas
  instanced(GEO.cyl, MAT.metal, D.umbrellas, (u, d) => { d.position.set(u.x, hAt(u.x, u.y) + 1.1, u.y); d.scale.set(0.04, 2.2, 0.04); }, false);
  instanced(GEO.cyl, std({ color: 0xffffff, roughness: 0.8 }), D.umbrellas, (u, d) => { d.position.set(u.x, hAt(u.x, u.y) + 2.15, u.y); d.scale.set(1.2, 0.3, 1.2); return new T.Color(u.c); }, false);
  // reeds
  instanced(WG.blades, std({ vertexColors: true, side: T.DoubleSide, roughness: 1 }), D.reeds, (t, d) => { d.position.set(t.x, hAt(t.x, t.y) - 0.05, t.y); d.rotation.y = t.r; d.scale.set(t.s, t.s * 1.5, t.s); return new T.Color(0x8c9a52); }, false);
}
function updateDetails(dt) {
  for (const r of turbines) r.rotation.x += dt * 0.9;
  areaT -= dt;
  if (areaT > 0 || !player || !player.alive || typeof announce !== 'function') return;
  areaT = 0.6;
  let inA = null, best = 1e9;
  for (const a of areas) { const d = Math.hypot(player.x - a.x, player.y - a.y); if (d < a.r && d < best) { best = d; inA = a; } }
  if (inA !== areaLast) { areaLast = inA; if (inA && !player.drop) areaBanner = { text: inA.name, t: 3 }; }
}
let areaBanner = null;
function drawAreaLabels(x0, y0, s) {
  ctx.save();
  ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const a of areas) {
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,20,30,0.75)'; ctx.strokeText(a.name, x0 + a.x * s, y0 + a.y * s);
    ctx.fillStyle = '#fff3c4'; ctx.fillText(a.name, x0 + a.x * s, y0 + a.y * s);
  }
  ctx.restore();
}
function drawAreaBanner(dt) {
  if (!areaBanner) return;
  areaBanner.t -= dt;
  if (areaBanner.t <= 0) { areaBanner = null; return; }
  const a = Math.min(1, areaBanner.t, 3 - areaBanner.t + 0.01) ;
  ctx.save(); ctx.globalAlpha = clamp(a * 1.6, 0, 1);
  ctx.font = '800 20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,20,30,0.8)'; ctx.strokeText('📍 ' + areaBanner.text, W / 2, 96);
  ctx.fillStyle = '#ffe9a8'; ctx.fillText('📍 ' + areaBanner.text, W / 2, 96);
  ctx.restore();
}
