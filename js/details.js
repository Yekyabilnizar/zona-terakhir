'use strict';
// Detail pulau: area bernama, rambu, bangku, pagar, ladang panel surya, kincir angin, menara air, mercusuar,
// pelabuhan kontainer, pohon kelapa, batu pantai dan alang-alang di tepi sungai. Semuanya ringan (instancing).
let areas = [], areaDeco = null, areaLast = null, areaT = 0, turbines = [];
function genDetails() {
  areas = []; turbines = [];
  areaDeco = { dock: null, signs: [], palms: [], towers: [], light: null, reeds: [], umbrellas: [] };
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
    areas.push({ name: 'PELABUHAN LAUT', x: port.x, y: port.y, r: 28 });
    const ux = -Math.sin(port.a), uy = Math.cos(port.a);   // along the coast
    for (let row = 0; row < 2; row++) for (let i = -3; i <= 3; i++) {
      const cx = port.x + ux * i * 7 + Math.cos(port.a) * (row * 9 - 4.5), cy = port.y + uy * i * 7 + Math.sin(port.a) * (row * 9 - 4.5);
      const horiz = Math.abs(ux) > Math.abs(uy), w = horiz ? 6.1 : 2.45, h = horiz ? 2.45 : 6.1;
      if (Math.random() < 0.15 || rectHitsRoad(cx - w / 2, cy - h / 2, w, h, 1)) continue;
      const o = addRect(cx - w / 2, cy - h / 2, w, h, 0, 2.6, 'container', 'container'); o.color = pick([0x9a5444, 0x52708c, 0x5d7754, 0xb09a5e, 0x80807a, 0xa8402e]);
      if (Math.random() < 0.45) { const t = addRect(cx - w / 2, cy - h / 2, w, h, 2.6, 5.2, 'container', 'container'); t.color = pick([0x52708c, 0xb09a5e, 0x9a5444, 0x5d7754]); }
    }
  }

  // ---- ship harbour on the river: quay, moored ships, cranes, warehouse and containers (away from the island centre) ----
  if (river && river.pts.length > 40) {
    const P = river.pts, order = [];
    for (let i = 10; i < P.length - 10; i++) order.push(i);
    order.sort(() => Math.random() - 0.5);
    let found = null;
    for (const ext of [24, 12]) for (const tol of [0.13, 0.22, 0.32]) {
      if (found) break;
      for (const minD of [115, 85]) {
        for (const i of order) {
          const q = P[i], hw = river.hw[i];
          if (Math.hypot(q.x - C, q.y - C) < minD * MAPK || islandD(q.x, q.y) < 55) continue;
          const t0 = { x: P[i + 6].x - P[i - 6].x, y: P[i + 6].y - P[i - 6].y }, t1 = { x: P[i + 10].x - P[i - 10].x, y: P[i + 10].y - P[i - 10].y };
          const ok = (t) => Math.min(Math.abs(t.x), Math.abs(t.y)) / Math.max(Math.abs(t.x), Math.abs(t.y)) < tol;
          if (!ok(t0) || !ok(t1)) continue;
          const alx = Math.abs(t0.x) > Math.abs(t0.y);
          const al = alx ? { x: Math.sign(t0.x) || 1, y: 0 } : { x: 0, y: Math.sign(t0.y) || 1 };
          for (const sd of [1, -1]) {
            const nr = alx ? { x: 0, y: sd } : { x: sd, y: 0 };
            let bad = false;
            for (let u = -22; u <= 22 && !bad; u += 5) for (let v = -hw - 2; v <= hw + ext && !bad; v += 5) {
              const x = q.x + al.x * u + nr.x * v, y = q.y + al.y * u + nr.y * v;
              if (islandD(x, y) < 9 || onRoad(x, y, 3) || insideB(x, y, 3) || railDist(x, y) < 9) bad = true;
              else if (v > hw + 4 && riverD(x, y) < 1.5) bad = true;       // the bank bends back into the river
            }
            if (!bad) { found = { q, hw, al, nr, i, full: ext > 12 }; break; }
          }
          if (found) break;
        }
        if (found) break;
      }
      if (found) break;
    }
    if (found) {
      const { q, hw, al, nr, full } = found;
      const W = (u, v) => ({ x: q.x + al.x * u + nr.x * v, y: q.y + al.y * u + nr.y * v });
      const rectUV = (u0, u1, v0, v1, base, ht, type, mat) => {
        const a = W(u0, v0), b = W(u1, v1);
        return addRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y), base, ht, type, mat);
      };
      // level the land behind the quay (a flat pad at road height, feathered into the terrain)
      {
        const rr = hw + 32, x0 = Math.max(0, Math.floor((q.x - rr) / HM_STEP)), x1 = Math.min(HM_N - 1, Math.ceil((q.x + rr) / HM_STEP));
        const y0 = Math.max(0, Math.floor((q.y - rr) / HM_STEP)), y1 = Math.min(HM_N - 1, Math.ceil((q.y + rr) / HM_STEP));
        for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
          const dx = ix * HM_STEP - q.x, dy = iy * HM_STEP - q.y, u = dx * al.x + dy * al.y, v = dx * nr.x + dy * nr.y;
          const w = (1 - smooth01(14, 22, Math.abs(u))) * smooth01(hw + 0.3, hw + 2.8, v) * (1 - smooth01(hw + 17, hw + 24, v));
          if (w <= 0) continue;
          const i = iy * HM_N + ix;
          HM[i] = lerp(HM[i], 0.5, w); HM_RAW[i] = lerp(HM_RAW[i], 0.5, w);
        }
      }
      const mid = W(0, hw + 8);
      clearArea(mid.x, mid.y, 30);
      const D = { q, hw, al, nr, decks: [], boats: [], cranes: [], U0: -12, U1: 12 };
      areaDeco.dock = D;
      // quay deck (top at 0.55 above sea level); it sticks a little over the water
      const deck = rectUV(-12, 12, hw - 1.2, hw + 7, 0, 0.55, 'dock', 'dock'); deck.gy = 0; D.decks.push(deck);
      // ships moored along the quay
      const mkBoat = (u0, u1, col, big) => {
        const o = rectUV(u0, u1, hw - 4.6, hw - 1.4, 0, 1.3, 'boat', 'boat'); o.gy = -0.75; o.color = col; o.big = big; o.u1 = u1; o.u0 = u0;
        D.boats.push(o); return o;
      };
      mkBoat(-11, 3, 0x2f4f6e, true); mkBoat(5.5, 11.5, 0xa8402e, false);
      // warehouse and container stacks behind the quay
      const wh = full ? rectUV(-11, 1, hw + 12, hw + 20, 0, 5.2, 'wall', 'wall') : null; D.wh = wh;
      for (let k = 0; full && k < 4; k++) {
        const u = 3.5 + (k % 2) * 6.6, v = hw + 10 + Math.floor(k / 2) * 2.7;
        const o = rectUV(u, u + 6.1, v, v + 2.45, 0, 2.6, 'container', 'container'); o.color = pick([0x9a5444, 0x52708c, 0x5d7754, 0xb09a5e, 0xa8402e]);
        if (k === 1 || k === 2) { const t = rectUV(u, u + 6.1, v, v + 2.45, 2.6, 5.2, 'container', 'container'); t.color = pick([0x52708c, 0xb09a5e, 0x9a5444]); }
      }
      // two gantry cranes
      for (const u of [-6, 9]) {
        const a = W(u, hw + 0.8), b = W(u, hw + 5.6);
        addObs({ kind: 'circle', x: a.x, y: a.y, r: 0.55, base: 0, ht: 14, type: 'crane' });
        addObs({ kind: 'circle', x: b.x, y: b.y, r: 0.55, base: 0, ht: 14, type: 'crane' });
        const m = W(u, hw + 3.2); D.cranes.push({ x: m.x, y: m.y });
      }
      areas.push({ name: 'PELABUHAN SUNGAI', x: mid.x, y: mid.y, r: 28 });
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
    if (areaDeco.dock && Math.hypot(x - areaDeco.dock.q.x, y - areaDeco.dock.q.y) < 22) continue;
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

  // ship harbour visuals
  if (D.dock) {
    const K = D.dock, rs = (o, d) => { d.position.set(o.x + o.w / 2, o.gy + (o.base + o.ht) / 2, o.y + o.h / 2); d.scale.set(o.w, o.ht - o.base, o.h); };
    instanced(GEO.box, std({ color: 0x6f5c49, roughness: 0.95 }), K.decks, rs);
    const al = K.al, nr = K.nr, W = (u, v) => ({ x: K.q.x + al.x * u + nr.x * v, y: K.q.y + al.y * u + nr.y * v });
    // pilings under the quay edge and a neon strip along it
    const piles = []; for (let u = -12; u <= 12; u += 3) piles.push(W(u, K.hw - 1.0));
    instanced(GEO.cyl, std({ color: 0x4a3b2c, roughness: 1 }), piles, (p, d) => { d.position.set(p.x, -0.4, p.y); d.scale.set(0.32, 1.9, 0.32); }, false);
    const e0 = W(0, K.hw - 1.0), ex = Math.abs(al.x) > 0.5;
    instanced(GEO.box, MAT.neonCyan, [e0], (p, d) => { d.position.set(p.x, 0.58, p.y); d.scale.set(ex ? 24 : 0.14, 0.06, ex ? 0.14 : 24); }, false);
    // ships: hull, pointed bow, cabin, funnel / mast
    const hullM = std({ color: 0xffffff, roughness: 0.6 }), cabM = std({ color: 0xe9e6dc, roughness: 0.6 });
    instanced(GEO.box, hullM, K.boats, (o, d) => { rs(o, d); return new T.Color(o.color); });
    const bows = K.boats.map((o) => { const wd = ex ? o.h : o.w, c = W(o.u1, (o.big ? K.hw - 3.0 : K.hw - 3.0)); return { o, wd, x: c.x, y: c.y }; });
    instanced(GEO.box, hullM, bows, (b, d) => { d.position.set(b.x, b.o.gy + b.o.ht / 2, b.y); d.rotation.y = Math.PI / 4; d.scale.set(b.wd * 0.707, b.o.ht, b.wd * 0.707); return new T.Color(b.o.color); });
    const cabs = K.boats.map((o) => { const c = W(o.u0 + (o.u1 - o.u0) * 0.22, K.hw - 3.0); return { x: c.x, y: c.y, big: o.big, len: o.u1 - o.u0 }; });
    instanced(GEO.box, cabM, cabs, (c, d) => { d.position.set(c.x, 0.55 + 0.9 + (c.big ? 0.6 : 0), c.y); const L = c.len * (c.big ? 0.26 : 0.4), Wd = 2.3; d.scale.set(ex ? L : Wd, c.big ? 3.0 : 1.8, ex ? Wd : L); });
    instanced(GEO.cyl, std({ color: 0xcf3b2f, roughness: 0.6 }), cabs, (c, d) => { d.position.set(c.x, 0.55 + (c.big ? 3.6 : 2.4), c.y); d.scale.set(0.6, c.big ? 1.6 : 1.2, 0.6); });
    // deck cargo on the big ship
    const big = K.boats.find((o) => o.big);
    if (big) { const cg = []; for (let k = 0; k < 3; k++) cg.push(W(big.u0 + 6 + k * 2.6, K.hw - 3.0)); instanced(GEO.box, MAT.container, cg, (p, d) => { d.position.set(p.x, 0.55 + 1.2, p.y); d.scale.set(ex ? 2.4 : 2.45, 2.4, ex ? 2.45 : 2.4); return new T.Color(0x9a5444); }); }
    // warehouse details: dark roller doors facing the quay
    if (K.wh) { const o = K.wh, c = W(-5, K.hw + 11.9); instanced(GEO.box, std({ color: 0x2c3a46, roughness: 0.7 }), [c], (p, d) => { d.position.set(p.x, o.gy + 1.6, p.y); d.scale.set(ex ? 7 : 0.15, 3.2, ex ? 0.15 : 7); }, false); instanced(GEO.box, MAT.neonCyan, [W(-5, K.hw + 11.95)], (p, d) => { d.position.set(p.x, o.gy + 5.0, p.y); d.scale.set(ex ? 10 : 0.12, 0.1, ex ? 0.12 : 10); }, false); }
    // cranes (a few plain meshes each)
    const crM = std({ color: 0xe3a52b, roughness: 0.5, metalness: 0.3 });
    for (const c of K.cranes) {
      const g = new T.Group(); g.position.set(c.x, 0.55, c.y); g.rotation.y = Math.atan2(-nr.y, nr.x);
      const add = (sx, sy, sz, px, py, pz) => { const m = new T.Mesh(GEO.box, crM); m.scale.set(sx, sy, sz); m.position.set(px, py, pz); m.castShadow = true; g.add(m); };
      add(0.5, 13.4, 0.5, -2.4, 6.7, 0); add(0.5, 13.4, 0.5, 2.4, 6.7, 0);
      add(13.5, 0.7, 0.9, -1.3, 13.6, 0);       // girder out over the water
      add(2.6, 1.3, 1.6, -3.4, 14.5, 0);        // trolley cab
      add(5.6, 0.25, 0.25, 0, 4.0, 0);          // cross brace
      const cab = new T.Mesh(GEO.box, MAT.neonCyan); cab.scale.set(13.5, 0.08, 0.12); cab.position.set(-1.3, 14.0, 0.5); g.add(cab);
      group.add(g);
    }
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
