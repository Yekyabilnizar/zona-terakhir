'use strict';
// ---------- street furniture and building details ----------
// Benches, bins, hydrants, road signs, bus shelters, planters and road-work barriers along the streets, and
// wall AC units, awnings, roof water tanks, roof fans and satellite dishes on the buildings.
// Pure decoration (no collision). Every prop is folded into one vertex-coloured mesh per 60 m tile, so a whole
// tile of detail costs a single draw call, and tiles past the fog-friendly distance are hidden by updateWorldCull.
const SP_TILE = 60;
const SP_GEO = { box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 8), dish: new T.CylinderGeometry(1, 0.18, 1, 10), ico: new T.IcosahedronGeometry(1, 1) };
const SP_MAT = std({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
let streetMeshes = [], streetSpots = [];
function buildStreetProps(group) {
  const rnd0 = Math.random;
  Math.random = mulberry32(4242);   // own stream: adding detail never moves loot, trees or bots
  const buckets = new Map();
  streetSpots = [];
  const mP = new T.Matrix4(), mL = new T.Matrix4(), q = new T.Quaternion(), eu = new T.Euler(), v = new T.Vector3(), s = new T.Vector3();
  const C = (h) => new T.Color(h);
  // one placed prop: origin (x, y on the map, ground height gy), facing yaw; add parts in its local frame (+z = front)
  const prop = (x, y, gy, yaw, set) => {
    const key = set + ':' + Math.floor(x / SP_TILE) + ',' + Math.floor(y / SP_TILE);
    let b = buckets.get(key);
    if (!b) buckets.set(key, b = { set, pos: [], nor: [], col: [], idx: [], n: 0 });
    mP.makeRotationY(yaw).setPosition(x, gy, y);
    return (geo, col, lx, ly, lz, sx, sy, sz, rx, rz) => {
      eu.set(rx || 0, 0, rz || 0); q.setFromEuler(eu);
      mL.compose(v.set(lx, ly, lz), q, s.set(sx, sy, sz)).premultiply(mP);
      const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index;
      const nm = new T.Matrix3().getNormalMatrix(mL), base = b.n;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(mL); b.pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); b.nor.push(v.x, v.y, v.z);
        b.col.push(col.r, col.g, col.b);
      }
      if (I) for (let i = 0; i < I.count; i++) b.idx.push(base + I.getX(i));
      else for (let i = 0; i < P.count; i++) b.idx.push(base + i);
      b.n += P.count;
    };
  };
  const { box, cyl, dish, ico } = SP_GEO;
  const wood = C(0x8a5a33), iron = C(0x2f3337), steel = C(0x8d949a), conc = C(0xa7a59f), white = C(0xe9ebe8);
  const inB = (x, y, m) => nearBld(x, y).some((b) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m);
  const free = (x, y, r) => circleFree(x, y, r) && !onRoad(x, y, 0.5) && !inB(x, y, r + 0.4) && railDist(x, y) > r + 3 && islandD(x, y) > 6;

  // ---- along the streets ----
  const KINDS = [['bench', 26], ['bin', 22], ['hydrant', 12], ['sign', 12], ['planter', 12], ['stop', 7], ['works', 6], ['bollards', 6]];
  const tot = KINDS.reduce((a, k) => a + k[1], 0);
  const pickKind = () => { let r = Math.random() * tot; for (const k of KINDS) if ((r -= k[1]) < 0) return k[0]; return 'bench'; };
  for (const r of roads) {
    if (r.ramp || r.fly) continue;
    const step = r.tol ? 45 : r.estate ? 15 : 14;
    for (let d = 12 + Math.random() * 10; d < r.len - 8; d += step * (0.7 + Math.random() * 0.6)) {
      const p = pathAt(r, d), side = Math.random() < 0.5 ? 1 : -1;
      const kind = r.tol ? (Math.random() < 0.5 ? 'sign' : 'works') : pickKind();
      const big = kind === 'stop' || kind === 'works';
      const off = r.w / 2 + (big ? 2.6 : 1.9 + Math.random() * 1.2);
      const x = p.x - p.dy * off * side, y = p.y + p.dx * off * side;
      if (!free(x, y, big ? 2.2 : 0.9)) continue;
      const yaw = Math.atan2(p.dy * side, -p.dx * side), gy = hAt(x, y) - 0.03;   // +z faces the road
      const a = prop(x, y, gy, yaw, 'st');
      streetSpots.push({ kind, x, y });
      if (kind === 'bench') {
        a(box, wood, 0, 0.46, 0.02, 1.7, 0.06, 0.46);
        a(box, wood, 0, 0.78, -0.23, 1.7, 0.36, 0.05, -0.18);
        for (const sx of [-0.72, 0.72]) { a(box, iron, sx, 0.23, 0.02, 0.07, 0.46, 0.44); a(box, iron, sx, 0.62, -0.22, 0.06, 0.5, 0.05, -0.18); }
      } else if (kind === 'bin') {
        const c = Math.random() < 0.5 ? C(0x2f5a3a) : C(0x3a4f7a);
        a(cyl, c, 0, 0.42, 0, 0.27, 0.84, 0.27); a(cyl, iron, 0, 0.87, 0, 0.29, 0.07, 0.29);
        a(box, C(0xe0c050), 0, 0.55, 0.27, 0.2, 0.12, 0.01);
      } else if (kind === 'hydrant') {
        const red = C(0xc0302a);
        a(cyl, red, 0, 0.32, 0, 0.13, 0.64, 0.13); a(cyl, red, 0, 0.7, 0, 0.1, 0.14, 0.1); a(cyl, C(0xd8d8d0), 0, 0.79, 0, 0.06, 0.05, 0.06);
        a(box, red, 0, 0.44, 0, 0.38, 0.09, 0.09); a(cyl, conc, 0, 0.02, 0, 0.22, 0.04, 0.22);
      } else if (kind === 'sign') {
        const c = [C(0x2a5fa8), C(0xb8322b), C(0xd9b232), C(0x2f7d4a)][Math.floor(Math.random() * 4)];
        a(cyl, steel, 0, 1.35, 0, 0.04, 2.7, 0.04);
        // the plate faces the traffic (along the road), white rim behind the colour
        a(box, white, 0, 2.35, 0, 0.66, 0.66, 0.03, 0, 0); a(box, c, 0, 2.35, 0.018, 0.58, 0.58, 0.02);
        a(box, white, 0, 2.35, 0.03, 0.34, 0.08, 0.01);
      } else if (kind === 'planter') {
        a(box, conc, 0, 0.3, 0, 1.3, 0.6, 1.3); a(box, C(0x4a3626), 0, 0.61, 0, 1.15, 0.04, 1.15);
        const g = [C(0x4f7a3c), C(0x5f8a44), C(0x6b8f3f)][Math.floor(Math.random() * 3)];
        a(ico, g, 0, 1.0, 0, 0.62, 0.55, 0.62); a(ico, g, 0.25, 1.25, 0.1, 0.4, 0.4, 0.4);
      } else if (kind === 'stop') {
        const frame = C(0x5d6468), roofC = C(0xdfe3e4), panel = C(0x9fc0cc);
        for (const sx of [-1.55, 1.55]) for (const sz of [-0.62, 0.55]) a(cyl, frame, sx, 1.22, sz, 0.045, 2.44, 0.045);
        a(box, roofC, 0, 2.48, -0.02, 3.5, 0.09, 1.65, 0.05); a(box, C(0x2c7fb8), 0, 2.39, 0.8, 3.5, 0.16, 0.04);
        a(box, panel, 0, 1.35, -0.64, 3.1, 1.7, 0.03); a(box, panel, -1.56, 1.35, -0.05, 0.03, 1.7, 1.1);
        a(box, C(0xe9e2d0), 1.0, 1.35, -0.6, 1.0, 1.4, 0.02);   // a poster
        a(box, wood, 0, 0.47, -0.32, 2.4, 0.06, 0.42); for (const sx of [-1.0, 1.0]) a(box, iron, sx, 0.23, -0.32, 0.06, 0.46, 0.38);
        a(cyl, steel, 2.1, 1.4, 0.3, 0.04, 2.8, 0.04); a(box, C(0x2c7fb8), 2.1, 2.55, 0.3, 0.05, 0.5, 0.5);
      } else if (kind === 'works') {
        const or = C(0xe06a1f);
        for (const sx of [-1.1, 1.1]) { a(box, or, sx, 0.45, 0, 0.08, 0.9, 0.5); }
        a(box, white, 0, 0.82, 0, 2.6, 0.18, 0.08); a(box, or, 0, 0.62, 0, 2.6, 0.18, 0.08); a(box, white, 0, 0.42, 0, 2.6, 0.16, 0.08);
        for (let k = 0; k < 3; k++) { const cx = -1.6 + k * 1.6; a(cyl, or, cx, 0.33, 1.0, 0.03, 0.62, 0.03, 0, 0); a(dish, or, cx, 0.3, 1.0, 0.17, 0.6, 0.17); a(box, iron, cx, 0.02, 1.0, 0.42, 0.04, 0.42); a(cyl, white, cx, 0.38, 1.0, 0.115, 0.1, 0.115); }
      } else if (kind === 'bollards') {
        for (let k = -2; k <= 2; k++) { a(cyl, C(0x3b4045), k * 1.1, 0.42, 0.4, 0.1, 0.84, 0.1); a(cyl, C(0xe0c050), k * 1.1, 0.72, 0.4, 0.105, 0.08, 0.105); }
      }
    }
  }

  // ---- on the buildings ----
  for (const b of buildings) {
    if (b.tower || b.station) continue;
    const gy = b.obs && b.obs[0] ? b.obs[0].gy : hAt(b.x + b.w / 2, b.y + b.h / 2);
    const walls = [
      { x0: b.x, y0: b.y, dx: 1, dy: 0, len: b.w, nx: 0, ny: -1 }, { x0: b.x, y0: b.y + b.h, dx: 1, dy: 0, len: b.w, nx: 0, ny: 1 },
      { x0: b.x, y0: b.y, dx: 0, dy: 1, len: b.h, nx: -1, ny: 0 }, { x0: b.x + b.w, y0: b.y, dx: 0, dy: 1, len: b.h, nx: 1, ny: 0 },
    ];
    const storeys = b.two ? Math.max(2, Math.round(b.rh / FLOOR2)) : 1;
    // AC units hang just under each slab / the roof
    const nAC = Math.floor(Math.random() * 3) + (b.two ? 1 : 0);
    for (let i = 0; i < nAC; i++) {
      const w = walls[Math.floor(Math.random() * 4)];
      if (w.len < 4) continue;
      const t = 1.2 + Math.random() * (w.len - 2.4), f = Math.floor(Math.random() * storeys);
      const top = storeys > 1 ? (f + 1) * FLOOR2 : b.rh;
      const x = w.x0 + w.dx * t + w.nx * 0.2, y = w.y0 + w.dy * t + w.ny * 0.2;
      const a = prop(x, y, gy + top - 0.62, Math.atan2(w.nx, w.ny), 'bd');
      a(box, C(0xd5d8d6), 0, 0, 0, 0.86, 0.58, 0.32); a(cyl, C(0x3a3f44), -0.12, 0, 0.165, 0.2, 0.02, 0.2, Math.PI / 2);
      a(box, C(0x9aa0a4), 0.3, 0, 0.165, 0.18, 0.44, 0.02); a(box, iron, 0, -0.33, -0.05, 0.8, 0.04, 0.3);
      a(cyl, white, 0.4, -0.8, -0.1, 0.025, 1.0, 0.025);
    }
    // shop awning on a ground-floor wall of town buildings
    if (!b.estate && Math.random() < 0.38) {
      const w = walls[Math.floor(Math.random() * 4)];
      if (w.len >= 5) {
        const len = Math.min(w.len - 1.6, 3 + Math.random() * 3), t = 0.8 + len / 2 + Math.random() * (w.len - 1.6 - len);
        const x = w.x0 + w.dx * t + w.nx * 0.55, y = w.y0 + w.dy * t + w.ny * 0.55;
        const c = [C(0xb8322b), C(0x2f7d4a), C(0x2a5fa8), C(0xd98a1f), C(0x6a3f8a)][Math.floor(Math.random() * 5)];
        const a = prop(x, y, gy + Math.min(b.rh, FLOOR2) - 0.75, Math.atan2(w.nx, w.ny), 'bd');
        const st = Math.max(2, Math.round(len / 0.6));
        for (let k = 0; k < st; k++) a(box, k % 2 ? white : c, -len / 2 + (k + 0.5) * len / st, 0, 0, len / st + 0.002, 0.05, 1.15, 0.3);
        a(box, c, 0, -0.27, 0.56, len, 0.26, 0.03);
        for (const sx of [-len / 2, len / 2]) a(box, iron, sx, 0.05, -0.05, 0.03, 0.03, 1.1, 0.3);
      }
    }
    if (pitched(b)) continue;   // tiled roofs carry no tanks or railings
    // roof clutter
    const rt = gy + b.rh + 0.3, rp = () => ({ x: b.x + 1.3 + Math.random() * Math.max(0.1, b.w - 2.6), y: b.y + 1.3 + Math.random() * Math.max(0.1, b.h - 2.6) });
    if (Math.random() < 0.55) {
      const p = rp(), a = prop(p.x, p.y, rt, Math.random() * 6.3, 'bd');
      const c = Math.random() < 0.5 ? C(0x2d6fa8) : C(0xe6e4dc);
      for (const sx of [-0.45, 0.45]) for (const sz of [-0.45, 0.45]) a(box, iron, sx, 0.3, sz, 0.06, 0.6, 0.06);
      a(box, iron, 0, 0.62, 0, 1.1, 0.05, 1.1); a(cyl, c, 0, 1.25, 0, 0.6, 1.2, 0.6); a(cyl, c, 0, 1.9, 0, 0.45, 0.12, 0.45);
    }
    if (Math.random() < 0.5 && b.w > 6 && b.h > 6) {
      const p = rp(), a = prop(p.x, p.y, rt, Math.floor(Math.random() * 4) * Math.PI / 2, 'bd');
      a(box, C(0xbfc4c6), 0, 0.42, 0, 1.3, 0.84, 1.0); a(cyl, C(0x2f3337), 0, 0.86, 0, 0.4, 0.05, 0.4); a(box, C(0x7d8386), 0, 0.42, 0.51, 1.1, 0.6, 0.02);
    }
    if (Math.random() < 0.35) {
      const p = rp(), a = prop(p.x, p.y, rt, Math.random() * 6.3, 'bd');
      a(cyl, steel, 0, 0.35, 0, 0.03, 0.7, 0.03); a(dish, white, 0, 0.75, 0.05, 0.42, 0.1, 0.42, 0.9); a(cyl, iron, 0, 0.85, 0.3, 0.015, 0.45, 0.015, 0.9);
    }
    if (b.two && Math.random() < 0.6) {   // roof parapet rail
      const a = prop(b.x + b.w / 2, b.y + b.h / 2, rt, 0, 'bd');
      for (const [sx, sz, lx, lz] of [[b.w, 0.06, 0, -b.h / 2 + 0.1], [b.w, 0.06, 0, b.h / 2 - 0.1], [0.06, b.h, -b.w / 2 + 0.1, 0], [0.06, b.h, b.w / 2 - 0.1, 0]]) a(box, steel, lx, 0.95, lz, sx, 0.05, sz);
      for (let k = 0; k <= Math.floor(b.w / 2.5); k++) for (const lz of [-b.h / 2 + 0.1, b.h / 2 - 0.1]) a(box, steel, -b.w / 2 + 0.1 + k * (b.w - 0.2) / Math.floor(b.w / 2.5), 0.48, lz, 0.05, 0.95, 0.05);
    }
  }
  Math.random = rnd0;

  // ---- one mesh per tile ----
  streetMeshes = [];
  for (const b of buckets.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(b.col, 3));
    g.setIndex(b.n > 65535 ? new T.Uint32BufferAttribute(b.idx, 1) : new T.Uint16BufferAttribute(b.idx, 1));
    g.computeBoundingSphere();
    const m = new T.Mesh(g, SP_MAT);
    m.castShadow = true; m.receiveShadow = true;
    m.userData.keep = true; m.userData.maxD = b.set === 'st' ? 190 : 330;
    group.add(m); streetMeshes.push(m);
  }
}
