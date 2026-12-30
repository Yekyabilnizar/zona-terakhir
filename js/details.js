'use strict';
// Detail pulau: area bernama, rambu, kompleks perumahan, pelabuhan, dll. (instancing)
let riverTex = null, areas = [], areaDeco = null, areaLast = null, areaT = 0, turbines = [];
// ---------- housing estate: a tidy modern neighbourhood on a flat pad, with its own streets, sidewalks, parks and a gated entrance ----------
// does a new street run through some road other than the one it is meant to join? (no four-way crossings)
function crossesOther(pts, tr) {
  for (let k = 0; k < pts.length; k += 2) {
    const p = pts[k];
    for (const r of roads) { if (r === tr) continue; for (let i = 0; i < r.pts.length; i += 2) { const q = r.pts[i]; if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < (r.w / 2 + 3.5) ** 2) return true; } }
  }
  return false;
}
function genEstate() {
  estate = null;
  const C = WORLD / 2, HX = 68, HY = 58;
  let best = null, bs = 1e9;
  const nearBridge = (x, y) => bridges.some((b) => b.pts.some((p, i) => i % 3 === 0 && d2(p.x, p.y, x, y) < 75 * 75));
  const rv = typeof flyBridge !== 'undefined' && flyBridge && flyBridge.reserve;
  for (const lvl of [0, 1, 2]) {
    // lvl 0: generous margins; lvl 1: tighter margins when the first pass finds nothing; lvl 2: the elevated line may pass close by
    const mI = lvl ? 20 : 30, mR = lvl ? 16 : 24, mRoad = lvl ? 7 : 12, mRail = lvl === 2 ? 7 : lvl ? 14 : 22, pad = lvl ? 8 : 14;
    for (let k = 0; k < 1200; k++) {
      const cx = rand(120, WORLD - 120), cy = rand(120, WORLD - 120), dc = Math.hypot(cx - C, cy - C);
      if (dc < 140 * SQK * 0.8 || dc > 330 * MAPK) continue;
      if (islandD(cx, cy) < mI + 60 || riverD(cx, cy) < mR + 25 || railDist(cx, cy) < mRail + 30) continue;
      if (rv && Math.hypot(cx - rv.x, cy - rv.y) < 150) continue;
      let ok = true;
      for (let x = cx - HX - pad; x <= cx + HX + pad && ok; x += 22) for (let y = cy - HY - pad; y <= cy + HY + pad && ok; y += 22) {
        if (islandD(x, y) < mI || riverD(x, y) < mR || roadDist(x, y, 2) < mRoad || railDist(x, y) < mRail) ok = false;
      }
      if (!ok || nearBridge(cx, cy)) continue;
      if (buildings.some((b) => b.x + b.w > cx - HX - 14 && b.x < cx + HX + 14 && b.y + b.h > cy - HY - 14 && b.y < cy + HY + 14)) continue;
      const sc = Math.abs(dc - 230 * MAPK * 0.7);
      if (sc < bs) { bs = sc; best = { cx, cy }; }
    }
    if (best) break;
  }
  if (!best) return;
  const { cx, cy } = best;
  estate = { cx, cy, x0: cx - HX, x1: cx + HX, y0: cy - HY, y1: cy + HY, deco: { walks: [], fountain: null, plazas: [], gate: null, lawns: [] }, houses: 0 };
  const E = estate;
  // gate on the side whose nearest outside road is closer
  const near = (px, py) => { let bd = 1e9, bp = null; for (const r of roads) for (let k = 0; k < r.pts.length; k += 3) { const p = r.pts[k], d = d2(p.x, p.y, px, py); if (d < bd && !inEstate(p.x, p.y, 6)) { bd = d; bp = p; } } return { d: Math.sqrt(bd), p: bp }; };
  const west = near(E.x0 - 20, cy), east = near(E.x1 + 20, cy), side = west.d <= east.d ? -1 : 1;
  E.gateSide = side;
  const line = (x0, y0, x1, y1, step) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step)), pts = []; for (let i = 0; i <= n; i++) pts.push({ x: lerp(x0, x1, i / n), y: lerp(y0, y1, i / n) }); return pts; };
  const street = (x0, y0, x1, y1, wd) => { const r = finishPath({ pts: line(x0, y0, x1, y1, 6), w: wd, closed: false, estate: true }); roads.push(r); E.deco.walks.push({ x0, y0, x1, y1, w: wd }); return r; };
  const SPW = 9, CRW = 7;
  street(E.x0 + 2, cy, E.x1 - 2, cy, SPW);
  const xs = [cx - 34, cx + 34];
  street(xs[0], cy - 50, xs[0], cy, CRW); street(xs[1], cy, xs[1], cy + 50, CRW);   // two T junctions, no four-way crossing
  // access road from the gate to the nearest outside road
  {
    const gx = side < 0 ? E.x0 : E.x1, gate = { x: gx, y: cy }, outP = { x: gx + side * 28, y: cy }, tgt = (side < 0 ? west : east).p;
    if (tgt) {
      const mid = { x: (outP.x + tgt.x) / 2, y: (outP.y + tgt.y) / 2 }, pts = splinePts([{ x: gx - side * 2, y: cy }, outP, mid, { x: tgt.x, y: tgt.y }], false, 4);
      let ok = true;
      for (let k = 0; k < pts.length && ok; k += 2) { const p = pts[k]; if (riverD(p.x, p.y) < 8 || railDist(p.x, p.y) < 8 || islandD(p.x, p.y) < 8 || bridges.some((b) => b.pts.some((bp) => d2(bp.x, bp.y, p.x, p.y) < 14 * 14))) ok = false; }
      if (ok) { roads.push(finishPath({ pts, w: 9, closed: false, estate: true })); E.access = true; }
    }
    E.gate = gate;
  }
  buildRoadGrid();
  // houses: facing their street, set back behind a sidewalk and a small yard
  const put = (x, y, w, h, front) => {
    addBuilding(x, y, w, h, 'estate', { front, mat: 'wall', neon: E.houses % 2 ? 2 : 0 });
    E.houses++;
  };
  const rw = () => rand(10.4, 11.6), rh = () => rand(8.6, 9.6);
  const clearX = (x, w) => xs.every((xc) => x + w < xc - 7 || x > xc + 7);
  for (let x = E.x0 + 8; x + 11 < E.x1 - 6; x += 16.5) {
    const w = rw(); if (!clearX(x, w)) continue;
    const hN = rh(), hS = rh();
    put(x, cy - 4.5 - 6.5 - hN, w, hN, 's');
    put(x, cy + 4.5 + 6.5, w, hS, 'n');
  }
  for (const [xi, xc] of xs.entries()) for (const y of (xi === 0 ? [cy - 49, cy - 36.5] : [cy + 25.5, cy + 38.5])) {
    const dw = rh(), dh = rw();
    put(xc - 3.5 - 6.5 - dw, y, dw, dh, 'e');
    put(xc + 3.5 + 6.5, y, dw, dh, 'w');
  }
  // perimeter wall with a gate gap on the entrance side
  const wallH = 1.6, wt = 0.5, gapHalf = 7;
  addRect(E.x0, E.y0, E.x1 - E.x0, wt, 0, wallH, 'fence', 'concrete');
  addRect(E.x0, E.y1 - wt, E.x1 - E.x0, wt, 0, wallH, 'fence', 'concrete');
  for (const sx of [-1, 1]) {
    const wx = sx < 0 ? E.x0 : E.x1 - wt;
    if (sx === side) { addRect(wx, E.y0 + wt, wt, cy - gapHalf - E.y0 - wt, 0, wallH, 'fence', 'concrete'); addRect(wx, cy + gapHalf, wt, E.y1 - wt - cy - gapHalf, 0, wallH, 'fence', 'concrete'); }
    else addRect(wx, E.y0 + wt, wt, E.y1 - E.y0 - 2 * wt, 0, wallH, 'fence', 'concrete');
  }
  const gx = side < 0 ? E.x0 : E.x1;
  for (const sy of [-1, 1]) addRect(gx - 0.7, cy + sy * (gapHalf + 0.7) - 0.7, 1.4, 1.4, 0, 4.6, 'wall', 'concrete');
  E.deco.gate = { x: gx, y: cy, half: gapHalf + 0.7, side };
  // trees: along the sidewalks, inside the wall and in the parks
  const doors = buildings.filter((b) => b.estate).map((b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, b }));
  const hitsHouse = (x, y, m) => buildings.some((b) => b.estate && x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m);
  const onStreet = (x, y, m) => roadDist(x, y, 1) < m;
  const tree = (x, y, s) => {
    if (hitsHouse(x, y, 2.4) || onStreet(x, y, 5.2) || Math.abs(x - gx) < 9 && Math.abs(y - cy) < 9) return;
    addObs({ kind: 'circle', x, y, r: 0.3, ht: 9.4, type: 'tree', s: s || 0.95, pine: false });
  };
  for (let x = E.x0 + 6; x < E.x1 - 4; x += 9) { tree(x, cy - 8.4, 0.9); tree(x + 4.5, cy + 8.4, 0.9); }
  for (const [xi, xc] of xs.entries()) for (let y = cy - 48; y < cy + 49; y += 9) { if (Math.abs(y - cy) < 12 || (xi === 0) !== (y < cy)) continue; tree(xc - 5.6, y, 0.85); tree(xc + 5.6, y + 4.5, 0.85); }
  for (let x = E.x0 + 4; x < E.x1 - 3; x += 8) { tree(x, E.y0 + 3.4, 1.0); tree(x + 4, E.y1 - 3.4, 1.0); }
  for (let y = E.y0 + 8; y < E.y1 - 6; y += 8) { tree(E.x0 + 3.4, y, 1.0); tree(E.x1 - 3.4, y + 4, 1.0); }
  // parks: a green block to the north, a plaza with a fountain to the south
  for (const [px, py] of [[-10, -36], [10, -36], [-10, -44], [10, -44], [0, -30], [-10, 30], [10, 30], [-10, 44], [10, 44]]) tree(cx + px, cy + py, 1.05);
  addObs({ kind: 'circle', x: cx, y: cy + 37, r: 3.4, base: 0, ht: 0.9, type: 'fountain' });
  E.deco.fountain = { x: cx, y: cy + 37 };
  E.deco.plazas.push({ x: cx, y: cy + 37, w: 30, h: 26 }, { x: cx, y: cy - 37, w: 30, h: 26, park: true });
  for (const [bx, by, horiz] of [[-8, -37, 1], [8, -37, 1], [0, -45, 0], [-9, 37, 1], [9, 37, 1], [0, 45, 0]]) {
    const hz = !!horiz; addRect(cx + bx - (hz ? 0.8 : 0.25), cy + by - (hz ? 0.25 : 0.8), hz ? 1.6 : 0.5, hz ? 0.5 : 1.6, 0, 0.5, 'cover', 'concrete');
  }
  E.areaR = 60;
}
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
  if (estate) areas.push({ name: 'KOMPLEK PERMATA', x: estate.cx, y: estate.cy, r: 62 });
  areas.push({ name: 'PUSAT KOTA', x: C, y: C, r: 80 * SQK });
  const names = ['BUKIT ELANG', 'BUKIT SURYA', 'BUKIT KABUT'];
  hillList.slice().sort((a, b) => b.h - a.h).slice(0, 3).forEach((h, i) => areas.push({ name: names[i], x: h.x, y: h.y, r: h.rx * 1.1 }));
  for (const st of rail.stations) areas.push({ name: st.name, x: st.x, y: st.y, r: 30 });
  if (river && river.pts.length) {
    const ends = river.pts.filter((p) => islandD(p.x, p.y) > 6);
    if (ends.length) { areas.push({ name: 'MUARA SUNGAI', x: ends[0].x, y: ends[0].y, r: 30 }); const e2 = ends[ends.length - 1]; areas.push({ name: 'HULU SUNGAI', x: e2.x, y: e2.y, r: 30 }); }
  }
  // keep the station stairs and platforms free of trees, rocks and crates
  for (const st of rail.stations) {
    const f = railAt(st.s), sx = -f.dy * st.side, sy = f.dx * st.side;
    for (let lx = -20 - (st.run || 16); lx <= 20; lx += 6) clearArea(f.x + f.dx * lx + sx * 5, f.y + f.dy * lx + sy * 5, 7);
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

  // ---- ship harbour on the river: concrete quay, cargo ship, cranes, warehouse and control tower (off-centre, in front of the flyover) ----
  if (river && river.pts.length > 40) {
    const P = river.pts, order = [], WIDEN = 6;
    for (let i = 10; i < P.length - 10; i++) order.push(i);
    const rv = flyBridge && flyBridge.reserve;
    order.sort(rv ? (a, b) => Math.hypot(P[a].x - rv.x, P[a].y - rv.y) - Math.hypot(P[b].x - rv.x, P[b].y - rv.y) : () => Math.random() - 0.5);
    const fb = flyBridge ? flyBridge.pts[flyBridge.pts.length >> 1] : null;
    let found = null;
    for (const near of fb ? [[45, 115], [30, 170], [0, 1e9]] : [[0, 1e9]]) for (const ext of [28, 14]) for (const tol of [0.13, 0.22, 0.32]) {
      if (found) break;
      for (const minD of [115, 85]) {
        for (const i of order) {
          const q = P[i], hw = river.hw[i] + WIDEN;
          if (Math.hypot(q.x - C, q.y - C) < minD * MAPK || islandD(q.x, q.y) < 55) continue;
          if (fb) { const dd = Math.hypot(q.x - fb.x, q.y - fb.y); if (dd < near[0] || dd > near[1]) continue; }
          const t0 = { x: P[i + 6].x - P[i - 6].x, y: P[i + 6].y - P[i - 6].y }, t1 = { x: P[i + 10].x - P[i - 10].x, y: P[i + 10].y - P[i - 10].y };
          const ok = (t) => Math.min(Math.abs(t.x), Math.abs(t.y)) / Math.max(Math.abs(t.x), Math.abs(t.y)) < tol;
          if (!ok(t0) || !ok(t1)) continue;
          const alx = Math.abs(t0.x) > Math.abs(t0.y);
          const al = alx ? { x: Math.sign(t0.x) || 1, y: 0 } : { x: 0, y: Math.sign(t0.y) || 1 };
          // the river centre line must stay within ~1 m of the straight quay line along the whole berth
          let dev = 0, hwDev = 0;
          for (let j = Math.max(0, i - 14); j < Math.min(P.length, i + 15); j++) {
            const du = (P[j].x - q.x) * al.x + (P[j].y - q.y) * al.y, dv = alx ? P[j].y - q.y : P[j].x - q.x;
            if (Math.abs(du) <= 36) { dev = Math.max(dev, Math.abs(dv)); hwDev = Math.max(hwDev, Math.abs(river.hw[j] - river.hw[i])); }
          }
          if (dev > 7) continue;      // straightened below
          for (const sd of [1, -1]) {
            const nr = alx ? { x: 0, y: sd } : { x: sd, y: 0 };
            let bad = false;
            const lim = tol < 0.2 ? 9 : 1e9;
            for (let u = -30; u <= 30 && !bad; u += 10) for (const fv of [-hw - 5, -hw - 11]) { if (hAt(q.x + al.x * u + nr.x * fv, q.y + al.y * u + nr.y * fv) > lim) bad = true; }   // no cliff on the far bank
            for (let u = -34; u <= 34 && !bad; u += 6) for (let v = -hw - 2; v <= hw + ext && !bad; v += 5) {
              const x = q.x + al.x * u + nr.x * v, y = q.y + al.y * u + nr.y * v;
              if (islandD(x, y) < 9 || onRoad(x, y, 3) || insideB(x, y, 3) || railDist(x, y) < 9 || inEstate(x, y, 8)) bad = true;
              else if (v > hw + 4 && riverD(x, y) < 1.5) bad = true;       // the bank bends back into the river
            }
            if (!bad) { found = { q, hw, al, nr, i, full: ext > 14 }; break; }
          }
          if (found) break;
        }
        if (found) break;
      }
    }
    if (found) {
      const { q, al, nr, full } = found, ex = Math.abs(al.x) > 0.5;
      const hw = found.hw;
      // straighten, widen and deepen the river around the harbour, then rebuild the bed in the height map
      const s0 = river.cum[found.i], hw0 = river.hw[found.i] - 0;
      for (let j = 0; j < P.length; j++) {
        const du = (P[j].x - q.x) * al.x + (P[j].y - q.y) * al.y, dv = (P[j].x - q.x) * nr.x + (P[j].y - q.y) * nr.y, wgt = 1 - smooth01(38, 54, Math.abs(du));
        if (wgt > 0) {
          const nv = dv * (1 - wgt);
          P[j].x = q.x + al.x * du + nr.x * nv; P[j].y = q.y + al.y * du + nr.y * nv;
          river.hw[j] = lerp(river.hw[j], hw0, wgt);
        }
      }
      finishPath(river);
      for (let j = 0; j < P.length; j++) river.hw[j] += WIDEN * (1 - smooth01(30, 62, Math.abs(river.cum[j] - river.cum[found.i])));
      {
        const rr = hw + 90, x0 = Math.max(0, Math.floor((q.x - rr) / HM_STEP)), x1 = Math.min(HM_N - 1, Math.ceil((q.x + rr) / HM_STEP));
        const y0 = Math.max(0, Math.floor((q.y - rr) / HM_STEP)), y1 = Math.min(HM_N - 1, Math.ceil((q.y + rr) / HM_STEP));
        for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
          const x = ix * HM_STEP, y = iy * HM_STEP;
          if (bridges.some((b) => b.pts.some((p) => d2(p.x, p.y, x, y) < 144))) continue;    // never touch a bridge deck
          hmNode(ix, iy);
        }
      }
      const W = (u, v) => ({ x: q.x + al.x * u + nr.x * v, y: q.y + al.y * u + nr.y * v });
      const rectUV = (u0, u1, v0, v1, base, ht, type, mat) => {
        const a = W(u0, v0), b = W(u1, v1);
        return addRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y), base, ht, type, mat);
      };
      let accessMade = false;
      // access road: from the back of the quay out to the nearest road on the same bank
      {
        const start = W(0, hw + 9.2), out0 = W(0, hw + 24), cands = [];
        for (const r of roads) for (let k = 0; k < r.pts.length; k += 3) {
          const p = r.pts[k], v = (p.x - q.x) * nr.x + (p.y - q.y) * nr.y, u = (p.x - q.x) * al.x + (p.y - q.y) * al.y;
          if (v < hw + 34 || Math.abs(u) > 150) continue;
          const dd = Math.hypot(p.x - start.x, p.y - start.y); if (dd < 150) cands.push({ p, dd, r });
        }
        cands.sort((a, b) => a.dd - b.dd);
        let made = false; const why = { n: cands.length, river: 0, bld: 0, rail: 0, isl: 0, br: 0 };
        for (const c of cands.slice(0, 40)) {
          const tgt = { x: c.p.x, y: c.p.y }, mid = { x: (out0.x + tgt.x) / 2, y: (out0.y + tgt.y) / 2 };
          const pts = splinePts([start, out0, mid, tgt], false, 4);
          let ok = true;
          for (let k = 0; k < pts.length && ok; k += 2) { const p = pts[k]; if (riverD(p.x, p.y) < (k < 12 ? 5 : 10)) { ok = false; why.river++; } else if ((insideB(p.x, p.y, 4) || inEstate(p.x, p.y, 8))) { ok = false; why.bld++; } else if (railDist(p.x, p.y) < 8) { ok = false; why.rail++; } else if (islandD(p.x, p.y) < 8) { ok = false; why.isl++; } else if (bridges.some((b) => b.pts.some((bp) => d2(bp.x, bp.y, p.x, p.y) < 14 * 14))) { ok = false; why.br++; } }
          // no hairpins: the street must not double back past its own start
      if (ok) for (let k = 10; k < pts.length && ok; k++) for (let j = 0; j < Math.min(6, k - 8); j++) if (d2(pts[k].x, pts[k].y, pts[j].x, pts[j].y) < 16 * 16) { ok = false; break; }
      if (ok) for (let k = 1; k < pts.length - 1 && ok; k++) { const a = pts[k - 1], b = pts[k], c2 = pts[k + 1], t1 = Math.atan2(b.y - a.y, b.x - a.x), t2 = Math.atan2(c2.y - b.y, c2.x - b.x); let da = Math.abs(t2 - t1); if (da > Math.PI) da = 2 * Math.PI - da; if (da > 0.5) ok = false; }
      if (!ok || crossesOther(pts.slice(2, -7), c.r)) continue;
          const rd = finishPath({ pts, w: 8, closed: false, access: true });
          roads.push(rd); buildRoadGrid();
          for (let k = 0; k < pts.length; k += 3) clearArea(pts[k].x, pts[k].y, 9);
          for (let k = 0; k < pts.length; k += 2) { const p = pts[k], x0 = Math.floor((p.x - 14) / HM_STEP), x1 = Math.ceil((p.x + 14) / HM_STEP), y0 = Math.floor((p.y - 14) / HM_STEP), y1 = Math.ceil((p.y + 14) / HM_STEP);
            for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) { if (ix < 0 || iy < 0 || ix >= HM_N || iy >= HM_N) continue; const x = ix * HM_STEP, y = iy * HM_STEP; if (bridges.some((b) => b.pts.some((bp) => d2(bp.x, bp.y, x, y) < 144))) continue; hmNode(ix, iy); } }
          made = true; break;
        }
        accessMade = made; window.__accWhy = why;
      }
      // level the land behind the quay (a flat pad at road height, feathered into the terrain)
      {
        const rr = hw + 50, x0 = Math.max(0, Math.floor((q.x - rr) / HM_STEP)), x1 = Math.min(HM_N - 1, Math.ceil((q.x + rr) / HM_STEP));
        const y0 = Math.max(0, Math.floor((q.y - rr) / HM_STEP)), y1 = Math.min(HM_N - 1, Math.ceil((q.y + rr) / HM_STEP));
        for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
          const dx = ix * HM_STEP - q.x, dy = iy * HM_STEP - q.y, u = dx * al.x + dy * al.y, v = dx * nr.x + dy * nr.y;
          const w = (1 - smooth01(30, 44, Math.abs(u))) * smooth01(hw - 2.4, hw - 0.7, v) * (1 - smooth01(hw + (full ? 19 : 9), hw + (full ? 27 : 15), v));   // quay: flat land right up to a steep concrete edge
          if (w <= 0) continue;
          const i = iy * HM_N + ix;
          HM[i] = lerp(HM[i], 0.5, w); HM_RAW[i] = lerp(HM_RAW[i], 0.5, w);
        }
      }
      // grade the far bank into a gentle slope (no cliff right behind the ships)
      {
        const rr = hw + 60, x0 = Math.max(0, Math.floor((q.x - rr) / HM_STEP)), x1 = Math.min(HM_N - 1, Math.ceil((q.x + rr) / HM_STEP));
        const y0 = Math.max(0, Math.floor((q.y - rr) / HM_STEP)), y1 = Math.min(HM_N - 1, Math.ceil((q.y + rr) / HM_STEP));
        for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
          const dx = ix * HM_STEP - q.x, dy = iy * HM_STEP - q.y, u = dx * al.x + dy * al.y, v = dx * nr.x + dy * nr.y, dist = -v - hw;
          if (dist <= 0 || dist > 70) continue;
          const wu = 1 - smooth01(34, 50, Math.abs(u)), cap = 0.7 + 0.45 * dist, i = iy * HM_N + ix;
          if (HM[i] > cap) HM[i] = lerp(HM[i], cap, wu);
          if (HM_RAW[i] > cap) HM_RAW[i] = lerp(HM_RAW[i], cap, wu);
        }
      }
      const mid = W(0, hw + 8);
      clearArea(mid.x, mid.y, 42);
      for (const uu of [-36, -18, 0, 18, 36]) { const c = W(uu, 0); clearArea(c.x, c.y, 22); }
      const D = { q, hw, al, nr, decks: [], boats: [], cranes: [], masts: [], full, wh: null, tower: null };
      areaDeco.dock = D; D.access = accessMade;
      // concrete quay (top at 0.55 above sea level)
      const deck = rectUV(-28, 28, hw - 0.2, hw + 9, 0, 0.55, 'dock', 'dock'); deck.gy = 0; D.decks.push(deck);
      // cargo ship (44 m) and a tug moored along the quay; the hull top is the collision block
      const mk = (u0, u1, v0, v1, ht, big, col) => { const o = rectUV(u0, u1, v0, v1, 0, ht, 'boat', 'boat'); o.gy = -1.95; o.ht = ht + 1.95; o.big = big; o.u0 = u0; o.u1 = u1; o.vm = (v0 + v1) / 2; o.wd = Math.abs(v1 - v0); o.color = col; D.boats.push(o); };
      mk(-30, 26, hw - 8.4, hw - 1.8, 2.0, true, 0x1f3a5a);   // 56 m cargo ship: the hull top is the walkable main deck (2.0 m)
      mk(27.5, 34.5, hw - 5.0, hw - 1.8, 3.2, false, 0xb5392b);
      const zq = (nr.x * -al.y + nr.y * al.x) > 0 ? 1 : -1;   // sign of the ship's local z that points at the quay
      const ship = D.boats[0], uc = (ship.u0 + ship.u1) / 2, L = ship.u1 - ship.u0, DK = 2.0;
      D.zq = zq; ship.zq = zq;
      const aabb = (u0, u1, v0, v1) => { const a = W(u0, v0), b = W(u1, v1); return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }; };
      const faceOf = (dx, dy) => Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'w' : 'e') : (dy < 0 ? 'n' : 's');
      const inBuilding = (bb, gz) => { bb.gz = gz; for (const o of bb.obs) o.gy = gz; for (const wn of bb.wins) wn.gy = gz + (wn.lift || 0); return bb; };
      // gangway: concrete steps on the quay up to a landing that bridges the gap to the main deck
      D.steps = [];
      {
        const mkStep = (u0, u1, v0, v1, top) => { const o = rectUV(u0, u1, v0, v1, 0, top, 'step', 'concrete'); o.gy = 0; D.steps.push(o); return o; };
        for (let j = 1; j <= 3; j++) mkStep(-26 + j, -25 + j, hw + 0.2, hw + 2.6, 0.55 + 0.36 * j);
        const lp = mkStep(-22, -19.6, hw - 1.9, hw + 2.6, DK); D.landing = lp;
      }
      // deckhouse (enterable): door on the quay-side wall, a room with loot inside
      {
        const cu0 = -29.4, cu1 = -23.0, cv0 = hw - 7.9, cv1 = hw - 3.7, bb = aabb(cu0, cu1, cv0, cv1);
        addBuilding(bb.x, bb.y, bb.w, bb.h, 'ship', { front: faceOf(nr.x, nr.y), mat: 'wall', neon: 0 });
        ship.cabin = inBuilding(buildings[buildings.length - 1], DK); ship.cabin.keep = true;
        ship.cabinUV = { u0: cu0, u1: cu1, v0: cv0, v1: cv1 };
      }
      // container stacks along the river side of the deck (solid, climbable only as a joke)
      ship.bays = [];
      {
        const x0 = uc - L / 2 + 9.5, nb = Math.floor((L - 16) / 6.4);
        for (let i = 0; i < nb; i++) {
          const th = Math.min(3, 2 + ((i * 7 + 3) % 3 === 0 ? 1 : 0) + (i % 2)), u = x0 + i * 6.4 + 0.15;
          for (let t = 0; t < th; t++) { const o = rectUV(u, u + 6.1, hw - 8.1, hw - 5.7, 0, 2.5 + 0.1 * 0, 'shipcont', 'container'); o.gy = DK + t * 2.6; o.color = pick([0x9a5444, 0x52708c, 0x5d7754, 0xb09a5e, 0xa8402e, 0x3f6f8a, 0xd0d0c8, 0x7a4b8c]); }
          ship.bays.push(th);
        }
        const wc = W(uc + L / 2 - 5.5, hw - 5.1); const wo = addRect(wc.x - 0.8, wc.y - 0.8, 1.6, 1.6, 0, 0.8, 'winch', 'concrete'); wo.gy = DK;
      }
      if (full) {
        // port terminal: an enterable hall with a wide door facing the quay
        const bb = aabb(-28, -4, hw + 12, hw + 26);
        addBuilding(bb.x, bb.y, bb.w, bb.h, 'dockhall', { front: faceOf(-nr.x, -nr.y), mat: 'wall', neon: 0 });
        D.hall = inBuilding(buildings[buildings.length - 1], 0.5); D.hall.keep = true;
        D.wh = { u0: -28, u1: -4, v0: hw + 12, v1: hw + 26, gy: 0.5 };
        D.tower = rectUV(9, 11.4, hw + 14, hw + 16.4, 0, 14, 'wall', 'dockw');
        for (let k = 0; k < 4; k++) {
          const u = 15 + (k % 2) * 6.6, v = hw + 11 + Math.floor(k / 2) * 2.7;
          const o = rectUV(u, u + 6.1, v, v + 2.45, 0, 2.6, 'container', 'container'); o.color = pick([0x9a5444, 0x52708c, 0x5d7754, 0xb09a5e, 0xa8402e]);
          if (k === 1 || k === 2) { const t = rectUV(u, u + 6.1, v, v + 2.45, 2.6, 5.2, 'container', 'container'); t.color = pick([0x52708c, 0xb09a5e, 0x9a5444]); }
        }
      }
      // gantry cranes and light masts
      for (const u of [-16, 4]) {
        const a = W(u, hw + 1.0), b = W(u, hw + 6.6);
        addObs({ kind: 'circle', x: a.x, y: a.y, r: 0.55, base: 0, ht: 16, type: 'crane' });
        addObs({ kind: 'circle', x: b.x, y: b.y, r: 0.55, base: 0, ht: 16, type: 'crane' });
        const m = W(u, hw + 3.8); D.cranes.push({ x: m.x, y: m.y, hang: u === -16 });
      }
      for (const u of [-26, -8, 14, 26]) { const m = W(u, hw + 8.2); addObs({ kind: 'circle', x: m.x, y: m.y, r: 0.25, base: 0, ht: 11, type: 'crane' }); D.masts.push({ x: m.x, y: m.y }); }
      areas.push({ name: 'PELABUHAN SUNGAI', x: mid.x, y: mid.y, r: 34 });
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
  // ---- station access roads: a street that runs straight to the foot of each station's stairs ----
  for (const st of rail.stations) {
    const f = railAt(st.s), sx = -f.dy * st.side, sy = f.dx * st.side, run = st.run || 24;
    const P0 = { x: f.x - f.dx * (20 + run + 2) + sx * 4.3, y: f.y - f.dy * (20 + run + 2) + sy * 4.3 };
    st.access = false; st.why = { n: 0, river: 0, isl: 0, est: 0, bld: 0, rail: 0, br: 0 };
    sv: for (const [bk, lt] of [[16, 4], [30, 3], [8, -3], [44, 2]]) {
    const P1 = { x: P0.x - f.dx * bk + sx * lt, y: P0.y - f.dy * bk + sy * lt };
    const cands = [];
    for (const r of roads) { if (r.estate || r.access) continue; for (let k = 0; k < r.pts.length; k += 3) { const p = r.pts[k], dd = Math.hypot(p.x - P1.x, p.y - P1.y); if (dd > 18 && dd < 220) cands.push({ p, dd, r }); } }
    // the station often sits up on a hill: prefer a street far enough away for a gentle climb (about 1 in 8)
    const h0 = hAt(P0.x, P0.y), grade = (c) => Math.abs(h0 - hAt(c.p.x, c.p.y)) / (c.dd + 16);
    cands.sort((a, b) => (a.dd + Math.max(0, grade(a) - 0.12) * 4000) - (b.dd + Math.max(0, grade(b) - 0.12) * 4000)); st.why.n += cands.length;
    for (const c of cands.slice(0, 120)) {
      const mid = { x: (P1.x + c.p.x) / 2, y: (P1.y + c.p.y) / 2 }, pts = splinePts([P0, P1, mid, { x: c.p.x, y: c.p.y }], false, 4);
      let ok = true; const hit = new Set();
      for (let k = 0; k < pts.length && ok; k += 2) {
        const p = pts[k];
        const W_ = st.why;
        if (riverD(p.x, p.y) < (k < 8 ? 2.5 : 8)) { ok = false; W_.river++; } else if (islandD(p.x, p.y) < 8) { ok = false; W_.isl++; } else if (inEstate(p.x, p.y, 8)) { ok = false; W_.est++; } else { for (const b of buildings) { const m = (b.station || b.estate || b.keep) ? 2.5 : 5; if (p.x > b.x - m && p.x < b.x + b.w + m && p.y > b.y - m && p.y < b.y + b.h + m) { if (b.estate || b.keep || (b.station && k >= 8)) { ok = false; W_.bld++; } else if (!b.station) hit.add(b); } } if (hit.size > 14) { ok = false; W_.bld++; } }
        if (!ok) { }
        else if (false) { }
        else if (k >= 14 && railDist(p.x, p.y) < 8) { ok = false; W_.rail++; }
        else if (bridges.some((b) => b.pts.some((bp) => d2(bp.x, bp.y, p.x, p.y) < (b.over && k < pts.length - 10 ? 10 : 15) ** 2))) { ok = false; W_.br++; }
      }
      // no hairpins: the street must not double back past its own start
      if (ok) for (let k = 10; k < pts.length && ok; k++) for (let j = 0; j < Math.min(6, k - 8); j++) if (d2(pts[k].x, pts[k].y, pts[j].x, pts[j].y) < 16 * 16) { ok = false; break; }
      if (ok) for (let k = 1; k < pts.length - 1 && ok; k++) { const a = pts[k - 1], b = pts[k], c2 = pts[k + 1], t1 = Math.atan2(b.y - a.y, b.x - a.x), t2 = Math.atan2(c2.y - b.y, c2.x - b.x); let da = Math.abs(t2 - t1); if (da > Math.PI) da = 2 * Math.PI - da; if (da > 0.5) ok = false; }
      if (!ok || crossesOther(pts.slice(2, -7), c.r)) continue;
      for (const b of hit) {   // knock down the few houses that stand in the way of the new street
        const dead = new Set(b.obs); obstacles = obstacles.filter((o) => !dead.has(o));
        for (const wn of b.wins) { const i = buildings.windows.indexOf(wn); if (i >= 0) buildings.windows.splice(i, 1); }
        buildings.splice(buildings.indexOf(b), 1);
      }
      const rdA = finishPath({ pts, w: 8, closed: false, access: true }); roads.push(rdA); buildRoadGrid();
      addRamp(rdA, h0, hAt(c.p.x, c.p.y));
      for (let k = 0; k < pts.length; k += 3) clearArea(pts[k].x, pts[k].y, 9);
      for (let k = 0; k < pts.length; k += 2) { const p = pts[k], x0 = Math.floor((p.x - 19) / HM_STEP), x1 = Math.ceil((p.x + 19) / HM_STEP), y0 = Math.floor((p.y - 19) / HM_STEP), y1 = Math.ceil((p.y + 19) / HM_STEP);
        for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) { if (ix < 0 || iy < 0 || ix >= HM_N || iy >= HM_N) continue; const x = ix * HM_STEP, y = iy * HM_STEP; if (bridges.some((b) => b.pts.some((bp) => d2(bp.x, bp.y, x, y) < 144))) continue; hmNode(ix, iy); } }
      st.access = true; stationStairs(st); break sv;
    }
    }
    // sky bridge from the hall's top floor onto the platform itself: a gentle ramp out from the door,
    // then a short level run that lands on the platform between two canopy columns (straight in the station frame)
    if (st.big && st.bld.skyDoor) {
      const b = st.bld, sd = b.skyDoor, f2 = railAt(st.s), ph = f2.h, lvl = b.gz + (sd.lvl || FLOOR2);
      const W = (lx, lz) => ({ x: f2.x + f2.dx * lx - f2.dy * st.side * lz, y: f2.y + f2.dy * lx + f2.dx * st.side * lz });
      const A = { x: sd.x + sd.dx * 0.2, y: sd.y + sd.dy * 0.2 }, aL = stationLocal(st, A.x, A.y);
      const lxB = [-12, 0, 12].reduce((m, v) => (Math.abs(v - aL.lx) < Math.abs(m - aL.lx) ? v : m), -12);
      const lzW = clamp(aL.lz - 1.2, 7.3, 8.6), C = W(aL.lx, lzW), B = W(lxB, lzW), E = W(lxB, 5.4);   // the walk runs just clear of the hall's front wall and the stair rail   // straight out of the door, along the track, then onto the platform
      st.sky = { ax: A.x, ay: A.y, Jx: E.x, Jy: E.y, lvl, ph, segs: [{ a: A, b: C, h0: lvl, h1: lvl }, { a: C, b: B, h0: lvl, h1: ph }, { a: B, b: E, h0: ph, h1: ph }], pts: [] };
      for (const sg of st.sky.segs) {
        const L = Math.hypot(sg.b.x - sg.a.x, sg.b.y - sg.a.y), n = Math.max(2, Math.ceil(L / 0.8));
        for (let k = 0; k <= n; k++) {
          const t = k / n, x = lerp(sg.a.x, sg.b.x, t), y = lerp(sg.a.y, sg.b.y, t), top = lerp(sg.h0, sg.h1, t);
          const o = addRect(x - 1.0, y - 1.0, 2.0, 2.0, top - b.gz - 0.55, top - b.gz, 'skywalk', 'skyw'); o.gy = b.gz; st.sky.pts.push({ x, y, h: top });
          const rf = addRect(x - 1.0, y - 1.0, 2.0, 2.0, top - b.gz + 2.32, top - b.gz + 2.52, 'skywalk', 'skyw'); rf.gy = b.gz;   // glass roof
        }
      }
      // glass side walls: solid posts every 0.35 m along both edges, left open where another part of the walk joins and onto the platform
      const segs = st.sky.segs, dSeg = (x, y, sg) => { const vx = sg.b.x - sg.a.x, vy = sg.b.y - sg.a.y, l2 = vx * vx + vy * vy || 1, t = clamp(((x - sg.a.x) * vx + (y - sg.a.y) * vy) / l2, 0, 1); return Math.hypot(x - sg.a.x - vx * t, y - sg.a.y - vy * t); };
      for (const [si, sg] of segs.entries()) {
        const L = Math.max(0.01, Math.hypot(sg.b.x - sg.a.x, sg.b.y - sg.a.y)), ux = (sg.b.x - sg.a.x) / L, uy = (sg.b.y - sg.a.y) / L;
        // walls run 1.4 m past a joint (and close it with an end cap) so the outer corner of every bend is sealed
        const e0 = si > 0 ? 1.4 : 0, e1 = si < segs.length - 1 ? 1.4 : 0, n = Math.ceil((L + e0 + e1) / 0.35), spots = [];
        for (let k = 0; k <= n; k++) { const d = -e0 + (L + e0 + e1) * k / n; for (const sd of [-1, 1]) spots.push([d, sd * 1.38]); }
        for (const [d, has] of [[-e0, e0], [L + e1, e1]]) if (has) for (let q = -1.38; q <= 1.381; q += 0.35) spots.push([d, q]);
        for (const [d, off] of spots) {
          const t = clamp(d / L, 0, 1), x = sg.a.x + ux * d - uy * off, y = sg.a.y + uy * d + ux * off, top = lerp(sg.h0, sg.h1, t);
          if (segs.some((o) => o !== sg && dSeg(x, y, o) < 1.3)) continue;
          if (Math.hypot(x - sd.x, y - sd.y) < 1.0) continue;   // keep the door itself open
          if (stationLocal(st, x, y).lz < 6.5 && Math.abs(stationLocal(st, x, y).lx) < 20.5) continue;   // the platform end stays open
          const w = addRect(x - 0.15, y - 0.15, 0.3, 0.3, top - b.gz - 0.1, top - b.gz + 2.4, 'skywall', 'skyw'); w.gy = b.gz;
        }
      }
    }
    // plaza in front of the hall: clear of trees, rocks and crates
    { const bb = st.bld; clearArea(bb.x + bb.w / 2, bb.y + bb.h / 2, Math.hypot(bb.w, bb.h) / 2 + 12); }
    st.plaza = { x: st.bld.x + st.bld.w / 2, y: st.bld.y + st.bld.h / 2, w: st.bld.w + 8, h: st.bld.h + 8 };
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
  for (let k = 0; k < 400 && n < Math.round(60 * MAPK); k++) {
    const a = rand(0, Math.PI * 2), d = rand(8, 24), r = coastR(a) - d, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
    if (onRoad(x, y, 2) || riverD(x, y) < 3 || insideB(x, y, 3) || hAt(x, y) > 2.2) continue;
    if (obstacles.some((o) => o.kind === 'circle' && d2(o.x, o.y, x, y) < 9)) continue;
    areaDeco.palms.push(addObs({ kind: 'circle', x, y, r: 0.22, base: 0, ht: 7, type: 'palm' })); n++;
  }
  for (let k = 0, m = 0; k < 300 && m < Math.round(26 * MAPK); k++) {
    const a = rand(0, Math.PI * 2), r = coastR(a) - rand(5, 14), x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
    if (onRoad(x, y, 3) || riverD(x, y) < 3 || obstacles.some((o) => o.kind === 'circle' && d2(o.x, o.y, x, y) < 12)) continue;
    const rr = rand(0.6, 1.6); addObs({ kind: 'circle', x, y, r: rr, ht: rr * 1.4, type: 'rock', s: 1 }); m++;
  }
  // beach umbrellas (decorative)
  for (let k = 0; k < 120 && areaDeco.umbrellas.length < Math.round(8 * MAPK); k++) {
    const a = rand(0, Math.PI * 2), r = coastR(a) - rand(5, 9), x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
    if (onRoad(x, y, 3) || riverD(x, y) < 4 || obstacles.some((o) => d2(o.x, o.y, x, y) < 10)) continue;
    areaDeco.umbrellas.push({ x, y, c: pick([0xd8483a, 0xf2f2e8, 0x2d8fd0, 0xe9b72c]) });
  }
  // reeds along the river banks
  if (river) for (let k = 0; k < 2200 && areaDeco.reeds.length < Math.round(420 * MAPK); k++) {
    const i = randi(0, river.pts.length - 1), q = river.pts[i], a = rand(0, 6.28), d = river.hw[i] + rand(-0.3, 2.4);
    const x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d;
    if (riverD(x, y) > 2.2 || riverD(x, y) < -0.2 || islandD(x, y) < 6 || onRoad(x, y, 2)) continue;
    if (areaDeco.dock && Math.hypot(x - areaDeco.dock.q.x, y - areaDeco.dock.q.y) < 38) continue;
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
    const K = D.dock, al = K.al, nr = K.nr, ex = Math.abs(al.x) > 0.5, hw = K.hw;
    const Wp = (u, v) => ({ x: K.q.x + al.x * u + nr.x * v, y: K.q.y + al.y * u + nr.y * v });
    const rs = (o, d) => { d.position.set(o.x + o.w / 2, o.gy + (o.base + o.ht) / 2, o.y + o.h / 2); d.scale.set(o.w, o.ht - o.base, o.h); };
    const sz = (lu, lv, hh) => (ex ? [lu, hh, lv] : [lv, hh, lu]);          // box size from along / across / height
    const concreteM = std({ color: 0x3b4650, roughness: 0.85 }), darkM = std({ color: 0x27323c, roughness: 0.55, metalness: 0.35 });
    const whiteM = std({ color: 0xe8eef1, roughness: 0.45, metalness: 0.25 }), glassM = std({ color: 0x14212c, roughness: 0.15, metalness: 0.7, emissive: 0x0a2a3a });
    const neon = MAT.neonCyan;
    const box = (g, m, sx, sy, sz2, px, py, pz, shadow) => { const k = new T.Mesh(GEO.box, m); k.scale.set(sx, sy, sz2); k.position.set(px, py, pz); k.castShadow = shadow !== false; g.add(k); return k; };
    // quay: concrete deck with a sheer front wall, neon edge and lane lines
    instanced(GEO.box, concreteM, K.decks, rs);
    const addBox = (m, u, v, y, lu, lv, hh, shadow) => { const p = Wp(u, v), z = sz(lu, lv, hh); const k = box(group, m, z[0], z[1], z[2], p.x, y, p.y, shadow); return k; };
    addBox(concreteM, 0, hw - 0.35, -0.8, 56, 0.3, 2.7, false);
    addBox(neon, 0, hw - 0.1, 0.58, 56, 0.16, 0.06, false);
    addBox(neon, 0, hw + 8.8, 0.58, 56, 0.1, 0.06, false);
    for (let u = -26; u <= 26; u += 4) addBox(whiteM, u, hw + 4.2, 0.57, 1.8, 0.14, 0.04, false);
    for (let u = -27; u <= 27; u += 9) addBox(darkM, u, hw + 0.6, 0.75, 0.5, 0.5, 0.45, false);   // bollards
    // ships
    const hullGeo = (L, w, h, bowF) => {
      const sh = new T.Shape(), bw = L * bowF;
      sh.moveTo(-L / 2, -w / 2); sh.lineTo(L / 2 - bw, -w / 2); sh.quadraticCurveTo(L / 2 - bw * 0.15, -w / 2 * 0.92, L / 2, 0);
      sh.quadraticCurveTo(L / 2 - bw * 0.15, w / 2 * 0.92, L / 2 - bw, w / 2); sh.lineTo(-L / 2, w / 2); sh.lineTo(-L / 2, -w / 2);
      const g = new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 6 }); g.rotateX(-Math.PI / 2); return g;
    };
    const redM = std({ color: 0x7d2321, roughness: 0.7 }), deckM = std({ color: 0x5c6267, roughness: 0.8 });
    const contCols = [0x9a5444, 0x52708c, 0x5d7754, 0xb09a5e, 0xa8402e, 0x3f6f8a, 0xd0d0c8, 0x7a4b8c].map((c) => new T.Color(c));
    for (const o of K.boats) {
      const L = o.u1 - o.u0, wd = o.wd, c = Wp((o.u0 + o.u1) / 2, o.vm), g = new T.Group();
      g.position.set(c.x, 0, c.y); g.rotation.y = Math.atan2(-al.y, al.x);
      const top = o.big ? 2.0 : 0.9, hullM = std({ color: o.color, roughness: 0.6 });
      const low = new T.Mesh(hullGeo(L, wd * 0.94, 1.35, o.big ? 0.22 : 0.3), redM); low.position.y = -1.6; low.castShadow = true; g.add(low);
      const up = new T.Mesh(hullGeo(L, wd, top + 0.25, o.big ? 0.22 : 0.3), hullM); up.position.y = -0.25; up.castShadow = true; g.add(up);
      const dk = new T.Mesh(hullGeo(L * 0.985, wd * 0.93, 0.08, o.big ? 0.22 : 0.3), deckM); dk.position.y = top; g.add(dk);
      box(g, neon, L * 0.78, 0.07, 0.09, -L * 0.04, top + 0.06, wd / 2 - 0.12, false); box(g, neon, L * 0.78, 0.07, 0.09, -L * 0.04, top + 0.06, -wd / 2 + 0.12, false);
      box(g, whiteM, L * 0.7, 0.18, 0.05, -L * 0.04, 0.5, wd / 2 + 0.01, false); box(g, whiteM, L * 0.7, 0.18, 0.05, -L * 0.04, 0.5, -wd / 2 - 0.01, false);   // load line
      if (o.big) {
        // stern superstructure: the enterable deckhouse (real walls) with two bridge tiers above it, funnel and radar mast
        const sx = -L / 2 + 4.2, zq = o.zq || 1, zc = -zq * 0.7, UP = 0.95;
        box(g, whiteM, 5.0, 2.0, 4.4, sx, top + 3.2 + 0.55 + UP, zc); box(g, whiteM, 3.4, 1.9, 4.0, sx + 0.2, top + 5.2 + UP, zc);
        box(g, glassM, 3.5, 0.8, 4.05, sx + 0.25, top + 5.4 + UP, zc, false);
        box(g, neon, 3.6, 0.07, 4.05, sx + 0.2, top + 6.2 + UP, zc, false);
        const fn = new T.Mesh(GEO.cyl, std({ color: 0xcf3b2f, roughness: 0.6 })); fn.scale.set(1.5, 3.0, 1.5); fn.position.set(sx - 2.2, top + 5.4 + UP, zc); fn.castShadow = true; g.add(fn);
        const fb = new T.Mesh(GEO.cyl, neon); fb.scale.set(1.56, 0.22, 1.56); fb.position.set(sx - 2.2, top + 5.9 + UP, zc); g.add(fb);
        const mast = new T.Mesh(GEO.cyl, MAT.metal); mast.scale.set(0.12, 3.2, 0.12); mast.position.set(sx + 0.3, top + 7.8 + UP, zc); g.add(mast);
        box(g, darkM, 0.2, 0.15, 2.4, sx + 0.3, top + 9.1 + UP, zc, false);
        // bow: anchor winch, mooring post, deck lamps
        box(g, darkM, 1.6, 0.8, 1.6, L / 2 - 5.5, top + 0.4, 0); box(g, whiteM, 0.5, 1.4, 0.5, L / 2 - 8.5, top + 0.7, zq * 2.4);
        for (let k = 0; k < 4; k++) { const lx = -L / 2 + 12 + k * 12; box(g, MAT.metal, 0.12, 3.0, 0.12, lx, top + 1.5, zq * 2.9); box(g, neon, 0.5, 0.12, 0.3, lx, top + 3.05, zq * 2.9, false); }
        // deck railing on the quay side
        box(g, neon, L * 0.9, 0.05, 0.05, -L * 0.04, top + 1.0, zq * (wd / 2 - 0.2), false);
      } else {
        // tug: wheelhouse, funnel, fender
        box(g, whiteM, 3.0, 1.7, wd * 0.8, -L * 0.1, top + 0.85, 0); box(g, glassM, 3.1, 0.5, wd * 0.82, -L * 0.1, top + 1.2, 0, false);
        const fn = new T.Mesh(GEO.cyl, std({ color: 0x1f2a33, roughness: 0.6 })); fn.scale.set(0.8, 1.6, 0.8); fn.position.set(-L * 0.16, top + 2.4, 0); g.add(fn);
        box(g, darkM, 0.4, 0.5, wd * 0.9, L / 2 - 0.6, top - 0.1, 0, false);
      }
      group.add(g);
    }
    // warehouse: dark metal hall with a solar roof, neon bands, a lit sign facing the river
    if (K.wh) {
      const w = K.wh, cu = (w.u0 + w.u1) / 2, cv = (w.v0 + w.v1) / 2, lu = w.u1 - w.u0, lv = w.v1 - w.v0, p = Wp(cu, cv), z = sz(lu, lv, 7);
      // (the hall itself is a real building with walls, a door and an interior)
      const bp = Wp(cu - 4, w.v0 - 0.2), bz = sz(12, 0.3, 2.6); box(group, darkM, bz[0], bz[1], bz[2], bp.x, w.gy + 4.7, bp.y);
      const nf = Wp(cu - 4, w.v0 - 0.4), nz = sz(12.2, 0.1, 0.12); box(group, neon, nz[0], nz[1], nz[2], nf.x, w.gy + 3.45, nf.y, false);
      const pr = Wp(cu, w.v0 - 1.6), pz = sz(5.6, 3.4, 0.2); box(group, std({ color: 0xe8eef2, roughness: 0.4 }), pz[0], pz[1], pz[2], pr.x, w.gy + 3.45, pr.y);   // entrance canopy
      const cv2 = document.createElement('canvas'); cv2.width = 512; cv2.height = 96; const g2 = cv2.getContext('2d');
      g2.fillStyle = '#06141d'; g2.fillRect(0, 0, 512, 96); g2.strokeStyle = '#74d6f5'; g2.lineWidth = 5; g2.strokeRect(5, 5, 502, 86);
      g2.fillStyle = '#74d6f5'; g2.font = 'bold 46px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('PELABUHAN SUNGAI', 256, 50);
      const sg = new T.Mesh(new T.PlaneGeometry(10, 1.9), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv2) }));
      const sp = Wp(cu - 4, w.v0 - 0.5); sg.position.set(sp.x, w.gy + 4.7, sp.y); sg.rotation.y = Math.atan2(-nr.x, -nr.y); group.add(sg);
    }
    // control tower: slim shaft, glass cab with neon ring, antenna
    if (K.tower) {
      const t = K.tower, p = { x: t.x + t.w / 2, y: t.y + t.h / 2 };
      box(group, whiteM, 1.5, 12, 1.5, p.x, t.gy + 6, p.y); box(group, glassM, 4.4, 2.2, 4.4, p.x, t.gy + 13, p.y); box(group, whiteM, 4.8, 0.3, 4.8, p.x, t.gy + 14.2, p.y);
      box(group, neon, 4.5, 0.1, 4.5, p.x, t.gy + 11.8, p.y, false);
      const an = new T.Mesh(GEO.cyl, MAT.metal); an.scale.set(0.1, 3.5, 0.1); an.position.set(p.x, t.gy + 16, p.y); group.add(an);
      const rl = new T.Mesh(GEO.sphere, MAT.redLight); rl.scale.setScalar(0.3); rl.position.set(p.x, t.gy + 17.8, p.y); group.add(rl);
    }
    // light masts along the quay
    for (const m of K.masts) {
      box(group, MAT.metal, 0.18, 10.5, 0.18, m.x, 5.3, m.y, false);
      const hd = box(group, neon, ex ? 0.5 : 1.8, 0.2, ex ? 1.8 : 0.5, m.x, 10.6, m.y, false); void hd;
    }
    // futuristic gantry cranes: white frame, neon strips, hanging container
    const frameM = std({ color: 0xe8eef2, roughness: 0.4, metalness: 0.4 });
    for (const c of K.cranes) {
      const g = new T.Group(); g.position.set(c.x, 0.55, c.y); g.rotation.y = Math.atan2(-nr.y, nr.x);
      const bx = (m, sx, sy, sz2, px, py, pz, sh) => box(g, m, sx, sy, sz2, px, py, pz, sh);
      bx(frameM, 0.6, 15.4, 0.6, -2.8, 7.7, 0); bx(frameM, 0.6, 15.4, 0.6, 2.8, 7.7, 0);
      bx(frameM, 0.2, 14, 0.2, -2.8, 7.7, 0.38, false).material = neon;
      bx(frameM, 20.5, 1.1, 1.0, -3.8, 15.6, 0);             // girder out over the ship
      bx(neon, 20.5, 0.07, 0.12, -3.8, 16.2, 0.52, false);
      bx(frameM, 5.6, 0.3, 0.3, 0, 5.5, 0); bx(frameM, 5.6, 0.3, 0.3, 0, 11.0, 0);
      bx(darkM, 2.4, 1.2, 1.5, -9, 16.9, 0);
      if (c.hang) { bx(MAT.metal, 0.06, 2.4, 0.06, -9.8, 14.4, 0.5, false); bx(MAT.metal, 0.06, 2.4, 0.06, -9.8, 14.4, -0.5, false); bx(darkM, 6.2, 0.35, 2.5, -9.8, 13.1, 0); bx(std({ color: 0xb09a5e, roughness: 0.6 }), 6.1, 2.4, 2.4, -9.8, 11.7, 0); }
      group.add(g);
    }
  }
  // station halls: glass atrium on the roof, entrance canopy with columns, plaza and a big lit name sign
  if (typeof rail !== 'undefined' && rail && rail.stations) {
    const clearG = new T.MeshStandardMaterial({ color: 0xbfe9f5, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide }), plazaM = std({ color: 0xb9bfc3, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), glassS = std({ color: 0x16303f, roughness: 0.12, metalness: 0.7, emissive: 0x0c3a4d }), whiteS = std({ color: 0xeef2f4, roughness: 0.45, metalness: 0.2 });
    const bx = (m, sx, sy, sz, px, py, pz, sh) => { const k = new T.Mesh(GEO.box, m); k.scale.set(sx, sy, sz); k.position.set(px, py, pz); k.castShadow = sh !== false; group.add(k); return k; };
    for (const st of rail.stations) {
      const b = st.bld; if (!b || !st.big) continue;
      const cx = b.x + b.w / 2, cz = b.y + b.h / 2, g = b.gz, F = st.front;
      // paving around the hall (a ring, so it never overlaps the hall's own floor), a little above the levelled ground
      for (const [px, pz, sx, sz] of [[cx, b.y - 2.25, b.w + 9, 4.5], [cx, b.y + b.h + 2.25, b.w + 9, 4.5], [b.x - 2.25, cz, 4.5, b.h], [b.x + b.w + 2.25, cz, 4.5, b.h]]) bx(plazaM, sx, 0.3, sz, px, g - 0.09, pz, false);
      const RH = b.rh || 3.2;
      bx(glassS, b.w * 0.62, 3.2, b.h * 0.5, cx, g + RH + 0.3 + 1.6, cz);
      bx(MAT.neonCyan, b.w * 0.64, 0.08, b.h * 0.52, cx, g + RH + 3.55, cz, false);
      bx(whiteS, b.w * 0.66, 0.3, b.h * 0.56, cx, g + RH + 3.75, cz);
      const horiz = F === 'n' || F === 's', sg = F === 'n' || F === 'w' ? -1 : 1;
      const fx = horiz ? cx : (sg < 0 ? b.x : b.x + b.w), fz = horiz ? (sg < 0 ? b.y : b.y + b.h) : cz;
      // ground-floor entrance: glass doors framed in white with a neon lintel
      bx(glassS, horiz ? 4.2 : 0.12, 2.6, horiz ? 0.12 : 4.2, fx + (horiz ? 0 : sg * 0.2), g + 1.3, fz + (horiz ? sg * 0.2 : 0), false);
      bx(MAT.neonCyan, horiz ? 4.6 : 0.1, 0.1, horiz ? 0.1 : 4.6, fx + (horiz ? 0 : sg * 0.25), g + 2.75, fz + (horiz ? sg * 0.25 : 0), false);
      // covered glass sky walk from the top floor onto the platform: one tilted tube per segment
      if (st.sky) {
        for (const [i, sgm] of st.sky.segs.entries()) {
          const ax = sgm.a.x, ay = sgm.a.y, L0 = Math.hypot(sgm.b.x - ax, sgm.b.y - ay), L = L0 + 2.8, yaw = -Math.atan2(sgm.b.y - ay, sgm.b.x - ax);
          const pitch = Math.atan2(sgm.h1 - sgm.h0, L0), mx = (ax + sgm.b.x) / 2, mz = (ay + sgm.b.y) / 2, my = (sgm.h0 + sgm.h1) / 2;
          const sw = new T.Group(); sw.position.set(mx, my, mz); sw.rotation.set(0, yaw, pitch); group.add(sw);
          const sb = (m, sx, sy, sz, px, py, pz, sh) => { const q = new T.Mesh(GEO.box, m); q.scale.set(sx, sy, sz); q.position.set(px, py, pz); q.castShadow = sh !== false; sw.add(q); return q; };
          sb(whiteS, L, 0.5, 2.8, 0, -0.27, 0);                        // deck
          for (const z of [-1.35, 1.35]) {
            sb(clearG, L, 2.3, 0.06, 0, 1.15, z, false);               // clear glass side
            sb(whiteS, L, 0.12, 0.14, 0, 2.36, z); sb(whiteS, L, 0.1, 0.12, 0, 1.05, z, false);   // top rail and handrail
            sb(MAT.neonCyan, L, 0.06, 0.1, 0, 0.05, z, false);
          }
          sb(clearG, L, 0.06, 2.8, 0, 2.42, 0, false);                 // clear glass roof
          for (let f = -L / 2; f <= L / 2 + 0.01; f += Math.max(1.5, L / Math.max(1, Math.round(L / 3)))) { sb(whiteS, 0.12, 0.12, 2.84, f, 2.42, 0, false); for (const z of [-1.35, 1.35]) sb(whiteS, 0.1, 2.3, 0.1, f, 1.15, z, false); }   // frame ribs
          if (i === 1) {   // pillars down to the ground (vertical in world space)
            const nP = Math.max(1, Math.floor(L0 / 7));
            for (let k = 1; k < nP; k++) { const t = k / nP, px = lerp(ax, sgm.b.x, t), pz = lerp(ay, sgm.b.y, t), top = lerp(sgm.h0, sgm.h1, t) - 0.55, gy = hAt(px, pz);
              const q = new T.Mesh(GEO.box, MAT.metal); q.scale.set(0.35, top - gy, 0.35); q.position.set(px, (top + gy) / 2, pz); q.castShadow = true; group.add(q); }
          }
        }
      }
      // name sign on top, readable from both sides
      const sgn = new T.Mesh(new T.PlaneGeometry(14, 2.0), new T.MeshBasicMaterial({ map: stationSign(st.name), transparent: true }));
      sgn.position.set(horiz ? cx : fx + sg * 0.4, g + (b.rh || 3.2) + 5.0, horiz ? fz + sg * 0.4 : cz); if (horiz) sgn.rotation.y = sg < 0 ? Math.PI : 0; else sgn.rotation.y = sg < 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(sgn);
      const pst = bx(MAT.metal, 0.2, 2.4, 0.2, horiz ? cx - 5 : fx, g + (b.rh || 3.2) + 4.6, horiz ? fz : cz - 5, false); void pst;
    }
  }
  // housing estate: sidewalks, plazas, fountain, gate
  if (typeof estate !== 'undefined' && estate) {
    const E = estate, cy = E.cy, cx = E.cx, walkM = std({ color: 0xc9cdd0, roughness: 0.85 }), paveM = std({ color: 0xb9bfc3, roughness: 0.8 });
    const segs = [];
    const xs = [cx - 34, cx + 34];
    for (const sg of [-1, 1]) {
      const y = cy + sg * (4.5 + 1.4), cuts = [E.x0 + 2, xs[0] - 5, xs[0] + 5, xs[1] - 5, xs[1] + 5, E.x1 - 2];
      for (let i = 0; i < cuts.length; i += 2) segs.push({ x: (cuts[i] + cuts[i + 1]) / 2, y, sx: cuts[i + 1] - cuts[i], sz: 2.2 });
      for (const [xi, xc] of xs.entries()) for (const sx of [-1, 1]) {
        const x = xc + sx * (3.5 + 1.4);
        if (xi === 0 && sg < 0) segs.push({ x, y: (cy - 50 + cy - 6.8) / 2, sx: 2.2, sz: (cy - 6.8) - (cy - 50) });
        if (xi === 1 && sg > 0) segs.push({ x, y: (cy + 6.8 + cy + 50) / 2, sx: 2.2, sz: (cy + 50) - (cy + 6.8) });
      }
    }
    instanced(GEO.box, walkM, segs, (s, d) => { d.position.set(s.x, 0.57, s.y); d.scale.set(s.sx, 0.1, s.sz); }, false);
    // plazas: paving with a neon edge; the southern one holds the fountain
    for (const p of E.deco.plazas) {
      instanced(GEO.box, paveM, [p], (q, d) => { d.position.set(q.x, 0.56, q.y); d.scale.set(q.w, 0.08, q.h); }, false);
      const edges = [{ x: p.x, y: p.y - p.h / 2, sx: p.w, sz: 0.18 }, { x: p.x, y: p.y + p.h / 2, sx: p.w, sz: 0.18 }, { x: p.x - p.w / 2, y: p.y, sx: 0.18, sz: p.h }, { x: p.x + p.w / 2, y: p.y, sx: 0.18, sz: p.h }];
      instanced(GEO.box, MAT.neonCyan, edges, (q, d) => { d.position.set(q.x, 0.62, q.y); d.scale.set(q.sx, 0.05, q.sz); }, false);
      if (p.park) {
        const lawn = [{ x: p.x, y: p.y }];
        instanced(GEO.box, std({ color: 0x4f8a45, roughness: 1 }), lawn, (q, d) => { d.position.set(q.x, 0.6, q.y); d.scale.set(p.w - 4, 0.06, p.h - 4); }, false);
        instanced(GEO.box, paveM, [{ x: p.x, y: p.y }, { x: p.x, y: p.y }], (q, d, i) => { d.position.set(q.x, 0.64, q.y); d.scale.set(3, 0.05, p.h - 2); }, false);
      }
    }
    if (E.deco.fountain) {
      const f = E.deco.fountain;
      instanced(GEO.cyl, std({ color: 0xdfe4e6, roughness: 0.5 }), [f], (q, d) => { d.position.set(q.x, 0.55 + 0.45, q.y); d.scale.set(6.8, 0.9, 6.8); });
      instanced(GEO.cyl, std({ color: 0x2a8fb0, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.85 }), [f], (q, d) => { d.position.set(q.x, 1.38, q.y); d.scale.set(6.1, 0.06, 6.1); }, false);
      instanced(GEO.cyl, std({ color: 0xdfe4e6, roughness: 0.5 }), [f], (q, d) => { d.position.set(q.x, 1.9, q.y); d.scale.set(0.9, 1.9, 0.9); });
      instanced(GEO.sphere, MAT.neonCyan, [f], (q, d) => { d.position.set(q.x, 3.0, q.y); d.scale.set(0.6, 0.6, 0.6); }, false);
      instanced(GEO.cyl, MAT.neonCyan, [f], (q, d) => { d.position.set(q.x, 1.0, q.y); d.scale.set(6.9, 0.07, 6.9); }, false);
    }
    // entrance gate: a beam across the opening with the estate name
    if (E.deco.gate) {
      const g = E.deco.gate, beam = new T.Mesh(GEO.box, std({ color: 0x2b3640, roughness: 0.5, metalness: 0.4 }));
      beam.scale.set(0.9, 0.7, g.half * 2 + 1.4); beam.position.set(g.x, 5.0, g.y); beam.castShadow = true; group.add(beam);
      const nb = new T.Mesh(GEO.box, MAT.neonCyan); nb.scale.set(0.95, 0.07, g.half * 2 + 1.5); nb.position.set(g.x, 4.62, g.y); group.add(nb);
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const gg = cv.getContext('2d');
      gg.fillStyle = '#10202c'; gg.fillRect(0, 0, 512, 96); gg.strokeStyle = '#74d6f5'; gg.lineWidth = 5; gg.strokeRect(5, 5, 502, 86);
      gg.fillStyle = '#e8f6fb'; gg.font = 'bold 46px sans-serif'; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillText('KOMPLEK PERMATA', 256, 50);
      const sg = new T.Mesh(new T.PlaneGeometry(g.half * 2 * 0.9, g.half * 2 * 0.9 * 96 / 512), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), side: T.DoubleSide }));
      sg.position.set(g.x, 5.0, g.y); sg.rotation.y = Math.PI / 2; sg.position.x += 0.47 * (g.side || 1); group.add(sg);
      const sg2 = sg.clone(); sg2.position.x = g.x - 0.47 * (g.side || 1); sg2.rotation.y = -Math.PI / 2; group.add(sg2);
    }
  }
  // umbrellas
  instanced(GEO.cyl, MAT.metal, D.umbrellas, (u, d) => { d.position.set(u.x, hAt(u.x, u.y) + 1.1, u.y); d.scale.set(0.04, 2.2, 0.04); }, false);
  instanced(GEO.cyl, std({ color: 0xffffff, roughness: 0.8 }), D.umbrellas, (u, d) => { d.position.set(u.x, hAt(u.x, u.y) + 2.15, u.y); d.scale.set(1.2, 0.3, 1.2); return new T.Color(u.c); }, false);
  // reeds
  instanced(WG.blades, std({ vertexColors: true, side: T.DoubleSide, roughness: 1 }), D.reeds, (t, d) => { d.position.set(t.x, hAt(t.x, t.y) - 0.05, t.y); d.rotation.y = t.r; d.scale.set(t.s, t.s * 1.5, t.s); return new T.Color(0x8c9a52); }, false);
}
function updateDetails(dt) {
  if (riverTex) { riverTex.a.offset.y -= dt * 0.05; riverTex.a.offset.x = Math.sin(performance.now() / 3500) * 0.03; riverTex.b.offset.y += dt * 0.032; riverTex.b.offset.x += dt * 0.012; }
  for (const r of turbines) r.rotation.x += dt * 0.9;
  areaT -= dt;
  if (areaT > 0 || !player || !player.alive || typeof announce !== 'function') return;
  areaT = 0.6;
  let inA = null, best = 1e9;
  for (const a of areas) { const d = Math.hypot(player.x - a.x, player.y - a.y); if (d < a.r && d < best) { best = d; inA = a; } }
  if (inA !== areaLast) { areaLast = inA; if (inA) areaBanner = { text: inA.name, t: 3 }; }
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
  const y = (Math.min(W, H) < 500 ? 120 : 175) + 28;   // under the minimap, like a street name
  ctx.font = '800 16px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,20,30,0.8)'; ctx.strokeText(areaBanner.text, W - 12, y);
  ctx.fillStyle = '#ffe9a8'; ctx.fillText(areaBanner.text, W - 12, y);
  ctx.restore();
}
