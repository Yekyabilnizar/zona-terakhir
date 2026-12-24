'use strict';
// ---------- model buatan kode: manusia bersendi, senjata, mobil, item ----------

const GM = {
  metal: std({ color: 0x2a2c30, metalness: 0.6, roughness: 0.45 }),
  polymer: std({ color: 0x1d1f22, roughness: 0.7 }),
  tan: std({ color: 0x9c8a66, roughness: 0.8 }),
  wood: std({ color: 0x7a4a26, roughness: 0.6 }),
  olive: std({ color: 0x4d5a36, roughness: 0.8 }),
  lens: std({ color: 0x223a55, metalness: 0.8, roughness: 0.15 }),
  red: new T.MeshBasicMaterial({ color: 0xff3030 }),
  brass: std({ color: 0xb8913a, metalness: 0.7, roughness: 0.35 }),
  // modern two-tone furniture per weapon and a small lit accent
  furn: {
    p9: std({ color: 0x5a6470, roughness: 0.6 }), smg: std({ color: 0x3d4652, roughness: 0.6 }), sg: std({ color: 0x8c7a5c, roughness: 0.65 }),
    ar5: std({ color: 0xa08c68, roughness: 0.65 }), dmr: std({ color: 0x5c6650, roughness: 0.65 }), rk7: std({ color: 0x4a5058, roughness: 0.6 }), sr: std({ color: 0x6a7480, roughness: 0.6 }),
  },
  acc: new T.MeshBasicMaterial({ color: 0x35d6ff }),
};
function part(geo, mat, sx, sy, sz, x, y, z, rx, ry, rz) {
  const m = new T.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x || 0, y || 0, z || 0);
  if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
  m.castShadow = true;
  return m;
}
// cylinder along Z
function tube(mat, r, len, x, y, z) { return part(GEO.cyl, mat, r, len, r, x, y, z, Math.PI / 2, 0, 0); }

// ---------- senjata: siluet hasil ekstrusi profil samping ----------
// shape in (forward z, up y) -> extruded across x, centred
function prof(pts, w, mat, holes, bevel) {
  const sh = new T.Shape();
  pts.forEach((p, i) => (i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])));
  if (holes) for (const hp of holes) { const h = new T.Path(); hp.forEach((p, i) => (i ? h.lineTo(p[0], p[1]) : h.moveTo(p[0], p[1]))); sh.holes.push(h); }
  return extrudeShape(sh, w, mat, bevel === undefined ? Math.min(0.006, w * 0.18) : bevel);
}
function shapeMesh(sh, w, mat, bevel) { return extrudeShape(sh, w, mat, bevel === undefined ? Math.min(0.006, w * 0.18) : bevel); }
// cylinder from z0 to z1 at height y (optionally tapered)
function rod(mat, r0, r1, z0, z1, y, x) {
  const m = new T.Mesh(new T.CylinderGeometry(r1, r0, z1 - z0, 14), mat);
  m.rotation.x = Math.PI / 2; m.position.set(x || 0, y, (z0 + z1) / 2);
  return m;
}
function triggerGuard(g, z0, z1, y0, mat) {
  g.add(prof([[z0, y0], [z0 + 0.007, y0], [z0 + 0.01, y0 - 0.03], [z1 - 0.014, y0 - 0.032], [z1 - 0.007, y0], [z1, y0], [z1 - 0.004, y0 - 0.04], [z0 + 0.003, y0 - 0.038]], 0.014, mat, null, 0.002));
  g.add(prof([[z0 + 0.03, y0], [z0 + 0.038, y0], [z0 + 0.03, y0 - 0.026], [z0 + 0.024, y0 - 0.024]], 0.006, GM.metal, null, 0.001));
}
function pistolGrip(g, z, y, mat, len) {
  len = len || 0.1;
  g.add(prof([[z - 0.035, y], [z + 0.012, y], [z - 0.006, y - len * 0.5], [z - 0.02, y - len], [z - 0.062, y - len - 0.004], [z - 0.06, y - len * 0.6], [z - 0.05, y - 0.02]], 0.032, mat, null, 0.005));
}
function picatinny(g, z0, z1, y) {
  g.add(part(GEO.box, GM.metal, 0.022, 0.008, z1 - z0, 0, y + 0.004, (z0 + z1) / 2));
  for (let z = z0 + 0.006; z < z1; z += 0.012) g.add(part(GEO.box, GM.metal, 0.026, 0.006, 0.005, 0, y + 0.01, z));
}
// merge every mesh of a group into one mesh per material (fewer draw calls)
function mergeByMaterial(g) {
  g.updateMatrixWorld(true);
  const byMat = new Map();
  g.traverse((o) => {
    if (!o.isMesh) return;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(geo);
  });
  const out = new T.Group();
  for (const [mat, list] of byMat) {
    let n = 0; for (const geo of list) n += geo.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let k = 0;
    for (const geo of list) {
      pos.set(geo.attributes.position.array, k * 3);
      if (geo.attributes.normal) nor.set(geo.attributes.normal.array, k * 3);
      k += geo.attributes.position.count;
      geo.dispose();
    }
    const mg = new T.BufferGeometry();
    mg.setAttribute('position', new T.BufferAttribute(pos, 3));
    mg.setAttribute('normal', new T.BufferAttribute(nor, 3));
    const m = new T.Mesh(mg, mat); m.castShadow = true;
    out.add(m);
  }
  return out;
}
// bake the static meshes of a model into one mesh per material, in place (far fewer draw calls).
// Subtrees for which isDynamic(node) is true keep moving on their own and are baked separately.
function bakeStatic(root, isDynamic, tileFn) {
  root.updateMatrixWorld(true);
  const inv = new T.Matrix4().copy(root.matrixWorld).invert(), mtx = new T.Matrix4();
  const buckets = new Map(), done = [];  // done = meshes that were baked and must go
  const visit = (o) => {
    for (const c of o.children) {
      if (isDynamic && isDynamic(c)) { bakeStatic(c, isDynamic, tileFn); continue; }
      if (c.isMesh && !c.isSkinnedMesh && !c.isInstancedMesh && !Array.isArray(c.material) && c.visible && !c.children.length && !c.geometry.attributes.color && !c.userData.keep) {
        const key = c.material.uuid + (c.castShadow ? '1' : '0') + (c.renderOrder || 0) + (tileFn ? tileFn(c) : '');
        if (!buckets.has(key)) buckets.set(key, { mat: c.material, cast: c.castShadow, recv: c.receiveShadow, order: c.renderOrder, list: [], meshes: [] });
        mtx.multiplyMatrices(inv, c.matrixWorld);
        buckets.get(key).list.push({ geo: c.geometry, m: mtx.clone() });
        buckets.get(key).meshes.push(c);
      }
      visit(c);
    }
  };
  visit(root);
  for (const b of buckets.values()) {
    if (b.list.length < 2) continue;
    for (const c of b.meshes) done.push(c);
    let n = 0;
    const geos = b.list.map(({ geo, m }) => {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(m);
      if (m.determinant() < 0) {   // mirrored part: flip the winding
        const pa = g.attributes.position.array, na = g.attributes.normal && g.attributes.normal.array, ua = g.attributes.uv && g.attributes.uv.array;
        for (let t = 0; t < pa.length / 9; t++) for (let q = 0; q < 3; q++) {
          const a = t * 9 + 3 + q, c = t * 9 + 6 + q; [pa[a], pa[c]] = [pa[c], pa[a]]; if (na) [na[a], na[c]] = [na[c], na[a]];
        }
        if (ua) for (let t = 0; t < ua.length / 6; t++) for (let q = 0; q < 2; q++) { const a = t * 6 + 2 + q, c = t * 6 + 4 + q; [ua[a], ua[c]] = [ua[c], ua[a]]; }
      }
      n += g.attributes.position.count;
      return g;
    });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let k = 0;
    for (const g of geos) {
      pos.set(g.attributes.position.array, k * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, k * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, k * 2);
      k += g.attributes.position.count;
      g.dispose();
    }
    const mg = new T.BufferGeometry();
    mg.setAttribute('position', new T.BufferAttribute(pos, 3));
    mg.setAttribute('normal', new T.BufferAttribute(nor, 3));
    mg.setAttribute('uv', new T.BufferAttribute(uv, 2));
    mg.computeBoundingSphere();
    const mesh = new T.Mesh(mg, b.mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; mesh.renderOrder = b.order || 0;
    root.add(mesh);
  }
  // drop the originals (a mesh that still has children is only hidden)
  for (const c of done) { if (c.children.length) c.visible = false; else c.parent.remove(c); }
  return root;
}
GM.wood2 = std({ color: 0x6b3e1f, roughness: 0.55 });
GM.darkMetal = std({ color: 0x1c1d20, metalness: 0.7, roughness: 0.4 });
GM.akMag = std({ color: 0x5a3320, roughness: 0.6 });
GM.rubber = std({ color: 0x141414, roughness: 0.95 });
// surface detail: fine parkerised grain on metal, stipple on polymer, grain on wood; metal reflects the sky
{
  const grain = (base, lo, hi, n, streak) => canvasTex(256, (g, sz) => {
    g.fillStyle = base; g.fillRect(0, 0, sz, sz);
    for (let i = 0; i < n; i++) { const v = (lo + Math.random() * (hi - lo)) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * sz, Math.random() * sz, streak ? 6 + Math.random() * 18 : 1.5, streak ? 1 : 1.5); }
  }, 1);
  const metalT = grain('#e6e6e6', 190, 255, 9000, true), polyT = grain('#e8e8e8', 175, 255, 14000, false);
  const woodT = canvasTex(256, (g, sz) => {
    g.fillStyle = '#d8d0c8'; g.fillRect(0, 0, sz, sz);
    for (let y = 0; y < sz; y += 2) { const v = 170 + Math.sin(y * 0.21 + Math.sin(y * 0.05) * 3) * 30 + Math.random() * 25; g.fillStyle = `rgb(${v | 0},${(v * 0.95) | 0},${(v * 0.9) | 0})`; g.fillRect(0, y, sz, 1 + Math.random() * 2); }
  }, 1);
  for (const t of [metalT, polyT, woodT]) t.repeat.set(9, 9);
  const rough = (t) => { const r = t.clone(); r.colorSpace = T.NoColorSpace; r.needsUpdate = true; return r; };
  const metalR = rough(metalT), polyR = rough(polyT);
  for (const m of [GM.metal, GM.darkMetal]) { m.map = metalT; m.roughnessMap = metalR; m.envMap = ENV; m.envMapIntensity = 0.9; m.roughness = 0.5; }
  for (const m of [GM.polymer, GM.tan, GM.olive, GM.rubber, GM.akMag, ...Object.values(GM.furn)]) { m.map = polyT; m.roughnessMap = polyR; m.envMap = ENV; m.envMapIntensity = 0.35; }
  for (const m of [GM.wood, GM.wood2]) { m.map = woodT; m.envMap = ENV; m.envMapIntensity = 0.4; m.roughness = 0.5; }
  GM.lens.envMap = ENV; GM.lens.envMapIntensity = 1.6; GM.polyT = polyT; GM.polyR = polyR;
  GM.brass.envMap = ENV;
}
const gunCache = {};
// gun model: muzzle points to +Z, origin at the grip
// cosmetic finishes for the player's guns: replaces the furniture (stock, grip, handguard, wood) material
const GUN_SKINS = [
  { name: 'Standar', lvl: 1 },
  { name: 'Gurun', lvl: 1, c: 0xc4a676, r: 0.75 },
  { name: 'Hutan', lvl: 2, c: 0x55663e, r: 0.8 },
  { name: 'Arktik', lvl: 4, c: 0xdfe4e8, r: 0.6 },
  { name: 'Karbon', lvl: 6, c: 0x26292e, r: 0.35, m: 0.3 },
  { name: 'Merah Senja', lvl: 8, c: 0x8e2a22, r: 0.45, m: 0.2 },
  { name: 'Neon', lvl: 10, c: 0x14202a, r: 0.3, m: 0.4, e: 0x1fa8c8 },
  { name: 'Emas', lvl: 15, c: 0xd4af37, r: 0.25, m: 0.95 },
  { name: 'Biru Samudra', lvl: 13, c: 0x1f4f8f, r: 0.4, m: 0.35 },
  { name: 'Batik Tembaga', lvl: 18, c: 0xa8623a, r: 0.3, m: 0.85 },
  { name: 'Lava', lvl: 22, c: 0x2a100c, r: 0.4, m: 0.3, e: 0xff4a12 },
  { name: 'Zamrud', lvl: 26, c: 0x1f7a52, r: 0.2, m: 0.7 },
  { name: 'Bintang', lvl: 32, c: 0x2a2350, r: 0.2, m: 0.6, e: 0x7a5cff },
];
const skinMats = {};
function gunSkinMat(k) {
  if (skinMats[k]) return skinMats[k];
  const S = GUN_SKINS[k];
  const m = std({ color: S.c, roughness: S.r, metalness: S.m || 0, map: GM.polyT, roughnessMap: GM.polyR, envMap: ENV, envMapIntensity: S.m > 0.5 ? 1.2 : 0.4 });
  if (S.e) { m.emissive = new T.Color(S.e); m.emissiveIntensity = 0.35; }
  return skinMats[k] = m;
}
function buildGun(id, scope, skin) {
  const key = id + ':' + (scope || 0);
  if (!gunCache[key]) gunCache[key] = makeGun(id, scope);
  let src = gunCache[key];
  if (skin > 0 && GUN_SKINS[skin]) {
    const sk = key + ':' + skin;
    if (!gunCache[sk]) {
      const furn = new Set([GM.furn[id], GM.polymer, GM.tan, GM.olive, GM.wood, GM.wood2, GM.akMag].filter(Boolean));
      const c = src.clone(); c.userData = src.userData;
      const mat = gunSkinMat(skin);
      c.traverse((o) => { if (o.isMesh && furn.has(o.material)) o.material = mat; });
      gunCache[sk] = c;
    }
    src = gunCache[sk];
  }
  const c = src.clone();
  c.userData = { muzzleZ: src.userData.muzzleZ };
  return c;
}
function makeGun(id, scope) {
  const g = new T.Group();
  const M = GM.metal, P = GM.furn[id] || GM.polymer, DM = GM.darkMetal;
  let muzzleZ = 0.5, topY = 0.09, railZ = 0.0;
  if (id === 'p9') {
    // slide with serrations, frame, slanted grip
    g.add(prof([[-0.04, 0.036], [0.15, 0.036], [0.155, 0.042], [0.155, 0.07], [0.148, 0.076], [-0.03, 0.076], [-0.042, 0.068]], 0.028, DM));
    for (let i = 0; i < 6; i++) g.add(part(GEO.box, P, 0.03, 0.026, 0.003, 0, 0.056, -0.025 + i * 0.007));
    g.add(prof([[-0.045, 0.04], [0.135, 0.04], [0.135, 0.022], [0.04, 0.018], [0.02, 0.012], [0.0, -0.085], [-0.012, -0.095], [-0.055, -0.095], [-0.06, -0.085], [-0.052, 0.025]], 0.03, P, null, 0.004));
    triggerGuard(g, 0.005, 0.07, 0.02, P);
    g.add(rod(M, 0.007, 0.007, 0.14, 0.158, 0.055));
    g.add(part(GEO.box, M, 0.006, 0.01, 0.008, 0, 0.081, 0.145));
    g.add(part(GEO.box, M, 0.022, 0.01, 0.008, 0, 0.081, -0.03));
    muzzleZ = 0.16; topY = 0.077;
  } else if (id === 'smg') {
    g.add(prof([[-0.09, 0.02], [0.27, 0.02], [0.275, 0.03], [0.275, 0.085], [-0.07, 0.092], [-0.09, 0.08]], 0.05, P));
    g.add(rod(DM, 0.018, 0.018, 0.27, 0.33, 0.058));
    for (let z = 0.28; z < 0.33; z += 0.012) g.add(part(GEO.box, P, 0.04, 0.004, 0.006, 0, 0.078, z));
    g.add(rod(M, 0.01, 0.01, 0.33, 0.37, 0.058));
    pistolGrip(g, 0.0, 0.022, P);
    triggerGuard(g, 0.01, 0.075, 0.022, P);
    // straight stick magazine in front of the grip
    g.add(prof([[0.09, 0.022], [0.13, 0.022], [0.138, -0.17], [0.095, -0.17]], 0.028, DM, null, 0.003));
    g.add(prof([[0.11, 0.02], [0.2, 0.02], [0.19, -0.03], [0.115, -0.03]], 0.04, P, null, 0.004));   // forward grip area
    // skeleton stock
    g.add(prof([[-0.08, 0.08], [-0.33, 0.07], [-0.34, -0.05], [-0.3, -0.055], [-0.08, 0.035]], 0.03, P, [[[-0.11, 0.065], [-0.3, 0.055], [-0.305, -0.025], [-0.11, 0.048]]], 0.003));
    g.add(part(GEO.box, GM.rubber, 0.035, 0.13, 0.012, 0, 0.01, -0.343));
    picatinny(g, -0.05, 0.22, 0.092);
    g.add(part(GEO.box, M, 0.012, 0.02, 0.01, 0, 0.11, 0.25));
    muzzleZ = 0.37; topY = 0.1;
  } else if (id === 'sg') {
    g.add(prof([[-0.06, 0.008], [0.15, 0.008], [0.15, 0.092], [-0.02, 0.098], [-0.06, 0.085]], 0.052, DM));
    g.add(rod(M, 0.018, 0.017, 0.15, 0.8, 0.077));
    g.add(rod(M, 0.016, 0.016, 0.15, 0.66, 0.036));
    g.add(part(GEO.sphere, GM.brass, 0.006, 0.006, 0.006, 0, 0.1, 0.785));
    // ribbed pump
    g.add(prof([[0.3, 0.012], [0.53, 0.012], [0.535, 0.03], [0.53, 0.06], [0.3, 0.06], [0.295, 0.035]], 0.058, GM.wood2, null, 0.006));
    for (let z = 0.32; z < 0.52; z += 0.022) g.add(part(GEO.box, GM.rubber, 0.06, 0.006, 0.006, 0, 0.024, z));
    triggerGuard(g, 0.0, 0.07, 0.01, M);
    // stock with wrist and comb
    g.add(prof([[-0.06, 0.085], [-0.13, 0.07], [-0.45, 0.075], [-0.465, 0.065], [-0.465, -0.095], [-0.44, -0.105], [-0.16, -0.03], [-0.07, -0.02], [-0.06, 0.008]], 0.046, GM.wood2, null, 0.008));
    g.add(part(GEO.box, GM.rubber, 0.048, 0.175, 0.02, 0, -0.012, -0.47));
    muzzleZ = 0.8; topY = 0.1;
  } else if (id === 'ar5' || id === 'dmr') {
    const dmr = id === 'dmr';
    const C = dmr ? GM.olive : GM.tan;
    // upper + lower receiver with magwell
    g.add(prof([[-0.1, 0.045], [0.2, 0.045], [0.2, 0.092], [-0.08, 0.092], [-0.1, 0.085]], 0.05, C));
    g.add(prof([[-0.1, 0.002], [0.03, 0.0], [0.045, -0.04], [0.14, -0.04], [0.15, 0.0], [0.2, 0.002], [0.2, 0.047], [-0.1, 0.047]], 0.048, C));
    g.add(part(GEO.box, M, 0.008, 0.02, 0.05, 0.027, 0.068, 0.03));      // ejection port cover
    const hgEnd = dmr ? 0.62 : 0.5;
    g.add(prof([[0.2, 0.012], [hgEnd, 0.016], [hgEnd + 0.008, 0.03], [hgEnd + 0.008, 0.088], [hgEnd, 0.096], [0.2, 0.096]], 0.062, dmr ? GM.olive : P, null, 0.008));
    for (let z = 0.24; z < hgEnd - 0.04; z += 0.06) for (const x of [-1, 1]) g.add(part(GEO.box, GM.rubber, 0.004, 0.012, 0.03, x * 0.031, 0.055, z));
    const bEnd = dmr ? 0.88 : 0.66;
    g.add(rod(M, 0.012, 0.01, hgEnd, bEnd, 0.056));
    g.add(rod(DM, 0.015, 0.015, bEnd, bEnd + (dmr ? 0.06 : 0.05), 0.056));
    for (let i = 0; i < 3; i++) g.add(part(GEO.box, GM.rubber, 0.032, 0.004, 0.008, 0, 0.07, bEnd + 0.01 + i * 0.014));
    if (dmr) {
      g.add(prof([[0.05, -0.036], [0.14, -0.036], [0.152, -0.15], [0.068, -0.158]], 0.03, DM, null, 0.004));
      // folded bipod
      g.add(rod(M, 0.006, 0.006, hgEnd - 0.2, hgEnd - 0.02, 0.008, 0.018));
      g.add(rod(M, 0.006, 0.006, hgEnd - 0.2, hgEnd - 0.02, 0.008, -0.018));
    } else {
      // curved magazine
      const s = new T.Shape();
      s.moveTo(0.05, -0.035); s.lineTo(0.137, -0.035);
      s.quadraticCurveTo(0.148, -0.13, 0.185, -0.215); s.lineTo(0.105, -0.238);
      s.quadraticCurveTo(0.076, -0.14, 0.05, -0.035);
      g.add(shapeMesh(s, 0.028, P, 0.004));
    }
    pistolGrip(g, 0.0, 0.004, P, 0.1);
    triggerGuard(g, 0.005, 0.075, 0.004, C);
    // buffer tube + stock
    g.add(rod(DM, 0.016, 0.016, -0.3, -0.1, 0.064));
    if (dmr) g.add(prof([[-0.1, 0.09], [-0.18, 0.105], [-0.43, 0.105], [-0.44, 0.092], [-0.44, -0.085], [-0.41, -0.095], [-0.24, -0.02], [-0.1, 0.01]], 0.048, GM.olive, null, 0.008));
    else g.add(prof([[-0.2, 0.09], [-0.345, 0.092], [-0.352, -0.06], [-0.32, -0.072], [-0.255, 0.025], [-0.2, 0.038]], 0.048, P, null, 0.006));
    g.add(part(GEO.box, GM.rubber, 0.05, dmr ? 0.19 : 0.15, 0.014, 0, dmr ? 0.005 : 0.012, dmr ? -0.447 : -0.358));
    picatinny(g, -0.09, hgEnd - 0.01, 0.092);
    g.add(part(GEO.box, M, 0.04, 0.012, 0.02, 0, 0.098, -0.095));        // charging handle
    if (!scope) {
      g.add(prof([[-0.07, 0.1], [-0.03, 0.1], [-0.035, 0.125], [-0.06, 0.125]], 0.02, M, null, 0.002));
      g.add(prof([[hgEnd - 0.04, 0.1], [hgEnd - 0.01, 0.1], [hgEnd - 0.02, 0.135], [hgEnd - 0.03, 0.135]], 0.014, M, null, 0.002));
    }
    muzzleZ = bEnd + (dmr ? 0.06 : 0.05); topY = 0.1;
  } else if (id === 'rk7') {
    g.add(prof([[-0.12, 0.0], [0.22, 0.0], [0.22, 0.082], [0.03, 0.09], [-0.1, 0.088], [-0.12, 0.078]], 0.05, DM));
    g.add(rod(DM, 0.025, 0.025, -0.1, 0.03, 0.075));                         // rounded dust cover
    g.add(part(GEO.box, M, 0.012, 0.012, 0.06, 0.03, 0.06, 0.11));            // charging handle
    g.add(prof([[0.22, 0.01], [0.46, 0.022], [0.47, 0.04], [0.46, 0.075], [0.22, 0.078]], 0.058, GM.wood2, null, 0.008));
    g.add(rod(GM.wood2, 0.018, 0.017, 0.24, 0.45, 0.103));                    // upper handguard
    g.add(rod(M, 0.011, 0.011, 0.45, 0.56, 0.1));                              // gas tube
    g.add(part(GEO.box, M, 0.028, 0.05, 0.03, 0, 0.08, 0.57));                // gas block
    g.add(prof([[0.6, 0.065], [0.63, 0.065], [0.62, 0.125], [0.612, 0.125]], 0.012, M, null, 0.001)); // front sight post
    g.add(rod(M, 0.011, 0.011, 0.46, 0.67, 0.058));
    g.add(rod(DM, 0.015, 0.013, 0.66, 0.72, 0.058));
    g.add(prof([[0.21, 0.09], [0.26, 0.09], [0.24, 0.11], [0.215, 0.11]], 0.03, M, null, 0.002)); // rear sight
    // strongly curved magazine
    const s = new T.Shape();
    s.moveTo(0.06, 0.0); s.lineTo(0.145, 0.0);
    s.quadraticCurveTo(0.165, -0.12, 0.235, -0.2); s.lineTo(0.165, -0.245);
    s.quadraticCurveTo(0.1, -0.13, 0.06, 0.0);
    g.add(shapeMesh(s, 0.03, GM.akMag, 0.004));
    for (let i = 0; i < 4; i++) g.add(part(GEO.box, GM.akMag, 0.034, 0.008, 0.06, 0, -0.04 - i * 0.045, 0.12 + i * 0.022, 0.25 + i * 0.12, 0, 0));
    pistolGrip(g, 0.0, 0.0, GM.akMag, 0.1);
    triggerGuard(g, 0.005, 0.075, 0.0, M);
    g.add(prof([[-0.12, 0.072], [-0.46, 0.03], [-0.47, 0.02], [-0.47, -0.115], [-0.44, -0.12], [-0.13, -0.004]], 0.046, GM.wood2, null, 0.008));
    g.add(part(GEO.box, GM.rubber, 0.048, 0.14, 0.012, 0, -0.045, -0.475));
    muzzleZ = 0.72; topY = 0.1; railZ = 0.06;
  } else if (id === 'sr') {
    // one-piece wooden stock with pistol-grip wrist
    g.add(prof([[-0.48, -0.105], [-0.48, 0.065], [-0.3, 0.072], [-0.16, 0.06], [-0.08, 0.04], [0.56, 0.046], [0.57, 0.035], [0.56, 0.0], [0.1, -0.012], [0.065, -0.02], [0.025, -0.1], [-0.045, -0.105], [-0.055, -0.04], [-0.14, -0.035], [-0.44, -0.115]], 0.056, GM.wood2, [[[-0.04, -0.02], [0.01, -0.02], [-0.005, -0.075], [-0.03, -0.075]]], 0.01));
    g.add(part(GEO.box, GM.rubber, 0.058, 0.18, 0.02, 0, -0.02, -0.49));
    g.add(rod(DM, 0.021, 0.021, -0.08, 0.2, 0.066));                        // receiver
    g.add(rod(DM, 0.014, 0.011, 0.2, 0.9, 0.066));                           // tapered barrel
    g.add(rod(DM, 0.018, 0.018, 0.9, 0.97, 0.066));                          // muzzle brake
    for (const x of [-1, 1]) g.add(part(GEO.box, GM.rubber, 0.004, 0.012, 0.03, x * 0.018, 0.066, 0.94));
    // bolt handle sticking out to the right
    g.add(part(GEO.cyl, M, 0.006, 0.06, 0.006, -0.04, 0.062, -0.03, 0, 0, Math.PI / 2 - 0.3));
    g.add(part(GEO.sphere, M, 0.013, 0.013, 0.013, -0.068, 0.054, -0.03));
    triggerGuard(g, 0.005, 0.075, -0.012, M);
    g.add(part(GEO.box, M, 0.035, 0.012, 0.1, 0, -0.016, 0.11));             // floorplate
    muzzleZ = 0.97; topY = 0.088;
  }
  if (scope && id !== 'p9') {
    const y = topY, z = 0.04 + railZ;
    if (scope === 1) {
      // red-dot housing with tinted window
      g.add(prof([[z - 0.03, y], [z + 0.03, y], [z + 0.03, y + 0.012], [z + 0.022, y + 0.05], [z - 0.025, y + 0.05], [z - 0.03, y + 0.012]], 0.036, DM, [[[z - 0.018, y + 0.016], [z + 0.018, y + 0.016], [z + 0.014, y + 0.042], [z - 0.014, y + 0.042]]], 0.003));
      g.add(part(GEO.box, GM.lens, 0.024, 0.024, 0.002, 0, y + 0.029, z + 0.005));
      g.add(part(GEO.sphere, GM.red, 0.002, 0.002, 0.002, 0, y + 0.03, z - 0.001));
    } else {
      // riflescope: eyepiece, tube, turrets and flared objective bell
      const len = 0.18 + scope * 0.012, r = 0.015, cy = y + 0.042;
      const z0 = z - len * 0.45, z1 = z + len * 0.55;
      g.add(rod(DM, 0.019, 0.017, z0, z0 + 0.05, cy));
      g.add(rod(DM, r, r, z0 + 0.05, z1 - 0.06, cy));
      g.add(rod(DM, r, 0.024 + scope * 0.0012, z1 - 0.06, z1 - 0.02, cy));
      g.add(rod(DM, 0.024 + scope * 0.0012, 0.024 + scope * 0.0012, z1 - 0.02, z1, cy));
      g.add(part(GEO.cyl, GM.lens, 0.021 + scope * 0.0012, 0.002, 0.021 + scope * 0.0012, 0, cy, z1 + 0.001, Math.PI / 2, 0, 0));
      g.add(part(GEO.cyl, DM, 0.011, 0.025, 0.011, 0, cy + 0.022, z));
      g.add(part(GEO.cyl, DM, 0.011, 0.025, 0.011, 0.022, cy, z, 0, 0, Math.PI / 2));
      for (const zz of [z0 + 0.07, z1 - 0.08]) g.add(prof([[zz - 0.012, y], [zz + 0.012, y], [zz + 0.01, cy], [zz - 0.01, cy]], 0.026, M, null, 0.002));
    }
  }
  // lit accent lines on both sides of the receiver
  { const hw = id === 'p9' ? 0.0145 : id === 'sr' ? 0.022 : 0.026, z0 = id === 'p9' ? 0.0 : 0.02, z1 = id === 'p9' ? 0.12 : 0.16, y = id === 'p9' ? 0.062 : 0.05;
    for (const sd of [-1, 1]) g.add(part(GEO.box, GM.acc, 0.002, 0.005, z1 - z0, sd * hw, y, (z0 + z1) / 2)); }
  const merged = mergeByMaterial(g);
  merged.userData.muzzleZ = muzzleZ;
  return merged;
}

// ---------- humanoid ----------
const SKIN_TONES = [0xe0b48c, 0xc68e64, 0xa86e45, 0x8d5a36, 0xf0c8a4, 0xb67a50];
const SHIRTS = [0x4a5a3a, 0x5a4a3a, 0x3a4a5a, 0x7a7466, 0x2f3540, 0x6a3a32, 0x4f6a5e, 0x8a7a5a, 0x3d3d3d, 0x5e6e7e, 0x9a8f7a, 0x2e4a6a];
const PANTS = [0x2d3036, 0x3a3428, 0x2b3a2e, 0x41444a, 0x56503e, 0x24324a, 0x5a5444];
function cap(mat, r, len) { const m = new T.Mesh(new T.CapsuleGeometry(r, len, 4, 10), mat); m.castShadow = true; return m; }
// shared body geometries (built once, used by every character)
function latheGeo(profile, segs) {
  const g = new T.LatheGeometry(profile.map((p) => new T.Vector2(p[0], p[1])), segs || 14);
  g.computeVertexNormals();
  return g;
}
const HG = (() => {
  const G = {};
  // chest: broad at the shoulders, tapering to the waist (radius, height)
  G.torso = latheGeo([[0.001, 0], [0.128, 0], [0.132, 0.06], [0.135, 0.14], [0.15, 0.24], [0.168, 0.33], [0.175, 0.39], [0.165, 0.44], [0.13, 0.485], [0.07, 0.51], [0.001, 0.515]], 18);
  G.pelvis = latheGeo([[0.001, -0.13], [0.07, -0.128], [0.13, -0.1], [0.158, -0.04], [0.155, 0.03], [0.135, 0.09], [0.001, 0.1]], 16);
  G.upperArm = latheGeo([[0.001, 0.02], [0.05, 0.0], [0.058, -0.06], [0.056, -0.14], [0.047, -0.22], [0.043, -0.27], [0.001, -0.29]], 12);
  G.foreArm = latheGeo([[0.001, 0.01], [0.044, 0.0], [0.05, -0.05], [0.046, -0.12], [0.036, -0.21], [0.031, -0.25], [0.001, -0.26]], 12);
  G.thigh = latheGeo([[0.001, 0.03], [0.088, 0.0], [0.094, -0.07], [0.088, -0.2], [0.072, -0.34], [0.062, -0.42], [0.001, -0.44]], 14);
  G.shin = latheGeo([[0.001, 0.02], [0.062, 0.0], [0.067, -0.08], [0.062, -0.17], [0.05, -0.3], [0.045, -0.38], [0.001, -0.4]], 12);
  G.neck = new T.CylinderGeometry(0.05, 0.058, 0.12, 12);
  // head: sphere reshaped into skull + tapering jaw + flatter face
  const hg = new T.SphereGeometry(1, 24, 18);
  const p = hg.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < 0) { const t = -y; x *= 1 - 0.3 * t * t; z *= 1 - 0.12 * t; if (z > 0) z += 0.12 * t * (1 - Math.abs(x)); }
    if (z < 0 && y > -0.4) z *= 1.1;            // back of skull
    if (z > 0.75) z = 0.75 + (z - 0.75) * 0.5;  // flatter face
    p.setXYZ(i, x * 0.094, y * 0.122, z * 0.108);
  }
  hg.computeVertexNormals();
  G.head = hg;
  G.hairShort = new T.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  G.hairBack = new T.SphereGeometry(1, 20, 12, Math.PI * 0.55, Math.PI * 1.9, Math.PI * 0.35, Math.PI * 0.35);
  G.beard = new T.SphereGeometry(1, 16, 10, -Math.PI * 0.5, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38);
  G.helmet = new T.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 1.85);
  G.ear = new T.SphereGeometry(1, 10, 8);
  // nose wedge (side profile, extruded)
  const ns = new T.Shape(); ns.moveTo(0, 0.022); ns.lineTo(0.016, -0.01); ns.quadraticCurveTo(0.018, -0.02, 0.006, -0.021); ns.lineTo(0, -0.02);
  G.nose = new T.ExtrudeGeometry(ns, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2 });
  G.nose.translate(0, 0, -0.005); G.nose.rotateY(-Math.PI / 2); G.nose.computeVertexNormals();
  // boot side profile
  const bs = new T.Shape();
  bs.moveTo(-0.055, -0.075); bs.lineTo(0.16, -0.075); bs.quadraticCurveTo(0.2, -0.072, 0.19, -0.035);
  bs.quadraticCurveTo(0.17, -0.01, 0.1, 0.0); bs.lineTo(0.05, 0.03); bs.lineTo(0.05, 0.12); bs.lineTo(-0.05, 0.12); bs.lineTo(-0.065, -0.02);
  G.boot = new T.ExtrudeGeometry(bs, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2 });
  G.boot.translate(0, 0, -0.035); G.boot.rotateY(-Math.PI / 2); G.boot.computeVertexNormals();
  // hand: palm + curled fingers as one rounded block
  G.palm = new T.BoxGeometry(0.075, 0.085, 0.032, 1, 1, 1);
  G.fingers = new T.CapsuleGeometry(0.019, 0.05, 3, 8);
  G.finger = new T.CapsuleGeometry(0.0085, 0.026, 3, 6);
  G.thumb = new T.CapsuleGeometry(0.011, 0.03, 3, 6);
  return G;
})();
function mesh(geo, mat, x, y, z, sx, sy, sz) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  if (sx !== undefined) m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}
function buildHuman(opts) {
  const skinC = new T.Color(opts.skin);
  const mats = {
    skin: std({ color: opts.skin, roughness: 0.55, map: TEX.skin }),
    shirt: std({ color: opts.camo ? opts.camoTint || 0xb4bc94 : opts.shirt, map: opts.camo ? TEX.camo : TEX.fabric, bumpMap: TEX.fabric, bumpScale: 1.2, roughness: 0.95, emissive: 0xff2200, emissiveIntensity: 0 }),
    pants: std({ color: opts.camo ? opts.camoTint || 0xb4bc94 : opts.pants, map: opts.camo ? TEX.camo : TEX.fabric, bumpMap: TEX.fabric, bumpScale: 1.2, roughness: 0.97 }),
    boot: std({ color: opts.boot || 0x2a2018, roughness: 0.7 }),
    sole: std({ color: 0x111111, roughness: 0.9 }),
    vest: std({ color: 0x5a6448, map: TEX.fabric, bumpMap: TEX.fabric, bumpScale: 2, roughness: 0.9 }),
    strap: std({ color: 0x2b2f26, roughness: 0.9 }),
    helmet: std({ color: 0x4d553a, roughness: 0.55, metalness: 0.15 }),
    hair: std({ color: opts.hair, roughness: 1 }),
    glove: std({ color: opts.gloves ? 0x262420 : opts.skin, roughness: opts.gloves ? 0.85 : 0.62 }),
    pack: std({ color: 0x6e6444, map: TEX.fabric, bumpMap: TEX.fabric, bumpScale: 2, roughness: 0.92 }),
    eye: std({ color: 0xf2f2f2, roughness: 0.4 }),
    iris: std({ color: 0x2a1c12, roughness: 0.3 }),
    lip: std({ color: skinC.clone().multiplyScalar(0.72).add(new T.Color(0.05, 0, 0)), roughness: 0.6 }),
    brow: std({ color: new T.Color(opts.hair).multiplyScalar(0.9), roughness: 1 }),
    hat: std({ color: opts.hatColor || 0x3a3a30, roughness: 0.95 }),
  };
  const sleeveMat = opts.shortSleeve ? mats.skin : mats.shirt;
  const root = new T.Group();
  const body = new T.Group(); root.add(body);
  const hips = new T.Group(); hips.position.y = 0.95; body.add(hips);
  hips.add(mesh(HG.pelvis, mats.pants, 0, 0, 0, 1, 1, 0.72));
  for (const x of [-1, 1]) hips.add(part(GEO.sphere, mats.pants, 0.085, 0.09, 0.06, x * 0.07, -0.06, -0.06));   // glutes
  hips.add(part(GEO.cyl, mats.strap, 0.152, 0.045, 0.112, 0, 0.065, 0));                  // belt
  hips.add(part(GEO.box, GM.metal, 0.04, 0.03, 0.01, 0, 0.065, 0.112));                    // buckle
  hips.add(part(GEO.box, mats.strap, 0.07, 0.08, 0.05, 0.13, 0.02, 0.07));                 // pouch
  hips.add(part(GEO.box, mats.strap, 0.05, 0.12, 0.06, -0.165, -0.02, 0, 0, 0, 0.1));      // holster
  const spine = new T.Group(); spine.position.y = 0.07; hips.add(spine);
  const torso = mesh(HG.torso, mats.shirt, 0, 0.0, 0, 1, 1, 0.66); spine.add(torso);
  for (const x of [-1, 1]) {
    spine.add(part(GEO.sphere, mats.shirt, 0.072, 0.065, 0.068, x * 0.19, 0.43, 0));   // deltoids
    spine.add(part(GEO.sphere, mats.shirt, 0.09, 0.05, 0.06, x * 0.09, 0.47, -0.015, 0, 0, x * 0.35));  // trapezius
    spine.add(part(GEO.sphere, mats.shirt, 0.075, 0.07, 0.05, x * 0.075, 0.33, 0.065));  // chest
    spine.add(part(GEO.sphere, mats.shirt, 0.08, 0.12, 0.05, x * 0.08, 0.3, -0.07));    // shoulder blades / back
  }
  spine.add(part(GEO.box, mats.strap, 0.05, 0.035, 0.01, 0.07, 0.36, 0.108));          // chest pocket flap
  spine.add(part(GEO.cyl, mats.shirt, 0.072, 0.04, 0.065, 0, 0.5, 0.0));                 // collar
  if (!opts.shortSleeve) for (const x of [-0.05, 0.05]) spine.add(part(GEO.box, mats.shirt, 0.04, 0.03, 0.01, x, 0.49, 0.07, -0.3, 0, x > 0 ? -0.5 : 0.5)); // collar points
  const vest = new T.Group(); spine.add(vest);
  vest.add(mesh(HG.torso, mats.vest, 0, 0.1, 0, 1.1, 0.72, 0.8));
  for (const x of [-0.09, 0, 0.09]) vest.add(part(GEO.box, mats.vest, 0.075, 0.1, 0.05, x, 0.2, 0.125));
  for (const x of [-0.12, 0.12]) vest.add(part(GEO.box, mats.strap, 0.05, 0.3, 0.02, x, 0.38, 0.11, 0.1, 0, 0));
  const pack = new T.Group(); spine.add(pack);
  const pk = cap(mats.pack, 0.13, 0.2); pk.scale.set(1.05, 1, 0.6); pk.position.set(0, 0.3, -0.18); pack.add(pk);
  pack.add(part(GEO.box, mats.pack, 0.2, 0.1, 0.05, 0, 0.2, -0.25));
  pack.add(part(GEO.cyl, mats.strap, 0.065, 0.26, 0.065, 0, 0.48, -0.18, 0, 0, Math.PI / 2));   // bedroll
  for (const x of [-0.11, 0.11]) pack.add(part(GEO.box, mats.strap, 0.04, 0.34, 0.02, x, 0.34, 0.1));
  const neck = mesh(HG.neck, mats.skin, 0, 0.55, 0.0); spine.add(neck);
  const head = new T.Group(); head.position.set(0, 0.69, 0.012); spine.add(head);
  head.add(mesh(HG.head, mats.skin, 0, 0, 0));
  const nose = mesh(HG.nose, mats.skin, 0, -0.008, 0.1); head.add(nose);
  head.add(part(GEO.box, mats.lip, 0.042, 0.009, 0.012, 0, -0.058, 0.098));
  head.add(part(GEO.sphere, mats.lip, 0.02, 0.006, 0.008, 0, -0.066, 0.096));
  for (const x of [-0.035, 0.035]) {
    head.add(part(GEO.sphere, mats.eye, 0.015, 0.009, 0.008, x, 0.02, 0.093));
    head.add(part(GEO.sphere, mats.iris, 0.007, 0.007, 0.005, x, 0.02, 0.099));
    head.add(part(GEO.box, mats.brow, 0.03, 0.006, 0.008, x, 0.04, 0.099, 0, 0, x > 0 ? -0.12 : 0.12));
    head.add(part(GEO.sphere, mats.skin, 0.024, 0.008, 0.01, x * 1.15, 0.006, 0.092));    // cheekbone
    const ear = mesh(HG.ear, mats.skin, x * 2.62, 0.0, -0.01, 0.012, 0.03, 0.022); ear.rotation.y = x > 0 ? 0.3 : -0.3; head.add(ear);
  }
  if (opts.beard) head.add(mesh(HG.beard, mats.hair, 0, -0.018, 0.0, 0.09, 0.115, 0.1));
  const hair = new T.Group(); head.add(hair);
  const style = opts.hairStyle || 'short';
  if (style === 'short' || style === 'long') {
    hair.add(mesh(HG.hairShort, mats.hair, 0, 0.012, -0.005, 0.1, 0.122, 0.114));
    if (style === 'long') hair.add(mesh(HG.hairBack, mats.hair, 0, -0.01, -0.005, 0.104, 0.13, 0.116));
  } else if (style === 'buzz') {
    hair.add(mesh(HG.hairShort, mats.hair, 0, 0.004, -0.003, 0.097, 0.124, 0.111));
  } else if (style === 'cap') {
    hair.add(mesh(HG.hairShort, mats.hat, 0, 0.018, -0.004, 0.104, 0.11, 0.116));
    hair.add(part(GEO.cyl, mats.hat, 0.075, 0.008, 0.07, 0, 0.03, 0.12));                   // visor
  } else if (style === 'beanie') {
    hair.add(mesh(HG.hairShort, mats.hat, 0, 0.0, -0.004, 0.106, 0.14, 0.118));
    hair.add(part(GEO.cyl, mats.hat, 0.104, 0.03, 0.115, 0, 0.012, -0.002));
  }
  const helmet = new T.Group(); head.add(helmet);
  helmet.add(mesh(HG.helmet, mats.helmet, 0, 0.02, -0.01, 0.128, 0.13, 0.14));
  helmet.add(part(GEO.cyl, mats.helmet, 0.132, 0.012, 0.145, 0, 0.022, -0.01));
  for (const x of [-0.093, 0.093]) helmet.add(part(GEO.box, mats.strap, 0.005, 0.09, 0.008, x, -0.05, -0.01));
  helmet.add(part(GEO.box, mats.strap, 0.04, 0.025, 0.015, 0, 0.075, 0.13, -0.5, 0, 0));  // NV mount
  const aim = new T.Group(); aim.position.y = 0.43; spine.add(aim);
  const mkArm = (side) => {
    const sh = new T.Group(); sh.position.set(side * 0.205, 0, 0); aim.add(sh);
    sh.add(mesh(HG.upperArm, opts.shortSleeve ? mats.shirt : mats.shirt, 0, 0, 0));
    if (opts.shortSleeve) sh.add(mesh(HG.upperArm, mats.skin, 0, -0.12, 0, 0.92, 0.6, 0.92));
    const el = new T.Group(); el.position.y = -0.28; sh.add(el);
    el.add(mesh(HG.foreArm, sleeveMat, 0, 0, 0));
    if (!opts.shortSleeve) el.add(part(GEO.cyl, mats.shirt, 0.036, 0.03, 0.036, 0, -0.23, 0));  // cuff
    const hand = new T.Group(); hand.position.y = -0.27; el.add(hand);
    hand.add(mesh(HG.palm, mats.glove, 0, -0.03, 0));
    for (let i = 0; i < 4; i++) {
      const fx = (i - 1.5) * 0.018;
      const f1 = mesh(HG.finger, mats.glove, fx, -0.082 + Math.abs(i - 1.5) * 0.004, 0.008); f1.rotation.x = 0.5; hand.add(f1);
      const f2 = mesh(HG.finger, mats.glove, fx, -0.108 + Math.abs(i - 1.5) * 0.004, 0.03); f2.rotation.x = 1.5; f2.scale.y = 0.8; hand.add(f2);
    }
    const th = mesh(HG.thumb, mats.glove, side * -0.035, -0.035, 0.022); th.rotation.set(0.6, 0, side * 0.5); hand.add(th);
    return { sh, el, hand };
  };
  const armR = mkArm(-1), armL = mkArm(1);
  const gunMount = new T.Group(); gunMount.position.set(-0.13, -0.05, 0.36); aim.add(gunMount);
  const mkLeg = (side) => {
    const hip = new T.Group(); hip.position.set(side * 0.088, -0.05, 0); hips.add(hip);
    hip.add(mesh(HG.thigh, mats.pants, 0, 0, 0));
    hip.add(part(GEO.box, mats.pants, 0.035, 0.12, 0.09, side * 0.085, -0.2, 0.01));      // cargo pocket
    const kn = new T.Group(); kn.position.y = -0.43; hip.add(kn);
    kn.add(part(GEO.sphere, mats.strap, 0.055, 0.06, 0.035, 0, 0, 0.055));                 // knee pad
    kn.add(mesh(HG.shin, mats.pants, 0, 0, 0));
    const foot = new T.Group(); foot.position.y = -0.41; kn.add(foot);
    foot.add(mesh(HG.boot, mats.boot, 0, -0.005, 0));
    foot.add(part(GEO.box, mats.sole, 0.1, 0.022, 0.26, 0, -0.085, 0.065));
    return { hip, kn, foot };
  };
  const legR = mkLeg(-1), legL = mkLeg(1);
  root.userData = { mats, body, hips, spine, head, aim, armR, armL, legR, legL, gunMount, helmet, vest, pack, hair, gun: null, gunKey: '' };
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return root;
}
function botLook() {
  const l = randomLook();
  l.red = true; l.shirt = pick([0xb8352a, 0xc4402f, 0xa82e24]); l.camo = false;
  return l;
}
function randomLook() {
  const hair = pick([0x1a1410, 0x2b1d12, 0x4a3420, 0x111111, 0x6a4a2a]);
  return {
    skin: pick(SKIN_TONES), shirt: pick(SHIRTS), pants: pick(PANTS), hair,
    hairStyle: weighted({ short: 40, buzz: 20, cap: 15, beanie: 12, long: 13 }),
    hatColor: pick([0x3a3a30, 0x2a3a50, 0x6a2a2a, 0x2f2f2f, 0x5a5a40]),
    beard: Math.random() < 0.3, shortSleeve: Math.random() < 0.35, gloves: Math.random() < 0.5,
    tint: randi(0, 6), camo: Math.random() < 0.3, camoTint: pick([0xb4bc94, 0xc8b894, 0x9aa8b4, 0xa8b088]),
    boot: pick([0x2a2018, 0x3a2a1a, 0x1a1a1a, 0x5a4a32]),
  };
}

// pose the humanoid. posture: stand|crouch|prone|sit|dead
function poseHuman(u, e, dt) {
  const k = Math.min(1, dt * 10), kf = Math.min(1, dt * 16);
  const spd = e.spd || 0;
  const moving = spd > 0.4 && e.posture !== 'sit' && e.posture !== 'dead';
  const run = e.sprinting;
  const t = performance.now() / 1000;
  // movement direction relative to facing (for strafing / walking backwards)
  let rel = 0;
  if (moving) rel = angDiff(e.angle, Math.atan2(e.vy, e.vx));
  const back = Math.abs(rel) > Math.PI * 0.6;
  let legYaw = back ? angDiff(Math.PI, rel) : rel;      // where the legs point relative to the chest
  legYaw = clamp(legYaw, -0.9, 0.9);
  if (!moving || e.posture === 'prone') legYaw = 0;
  const dir = back ? -1 : 1;
  let hipsY = 0.95, bodyRx = 0, spineRx = 0, legAmp = 0, kneeBase = 0.05, hipBase = 0;
  if (e.posture === 'crouch') { hipsY = 0.6; hipBase = -1.2; kneeBase = 2.0; spineRx = 0.3; }
  if (e.posture === 'prone') { hipsY = 0.18; bodyRx = Math.PI / 2; kneeBase = 0.1; }
  if (e.posture === 'sit') { hipsY = 0.55; hipBase = -1.45; kneeBase = 1.35; }
  if (e.posture === 'dead') { hipsY = 0.13; bodyRx = -Math.PI / 2; }
  const strideK = clamp(spd / 4.7, 0, 1.5);
  if (moving) legAmp = e.posture === 'prone' ? 0.35 : run ? 0.9 : 0.55 * Math.max(0.5, strideK);
  if (moving && e.posture === 'stand') spineRx = run ? 0.32 : 0.07;
  // jumping: tuck legs
  if ((e.air || 0) > 0.05 && !e.drop) { hipBase = -0.6; kneeBase = 1.0; legAmp = 0; }
  const ph = e.walkPh;
  const bob = moving && e.posture === 'stand' ? Math.abs(Math.sin(ph)) * (run ? 0.07 : 0.035) : 0;
  const breathe = Math.sin(t * 2.2 + e.x) * 0.006;
  u.hips.position.y = lerp(u.hips.position.y, hipsY + bob, kf);
  u.hips.rotation.y = lerp(u.hips.rotation.y, -legYaw, k);
  u.hips.rotation.z = moving && e.posture === 'stand' ? Math.sin(ph) * 0.05 : lerp(u.hips.rotation.z, 0, k);
  u.body.rotation.x = lerp(u.body.rotation.x, bodyRx, Math.min(1, dt * 7));
  u.spine.rotation.x = lerp(u.spine.rotation.x, spineRx + breathe, k);
  u.spine.rotation.y = lerp(u.spine.rotation.y, legYaw, k);
  // lean into turns
  const turn = e.turnRate || 0;
  u.spine.rotation.z = lerp(u.spine.rotation.z, clamp(turn * 0.04, -0.15, 0.15) * (moving ? 1 : 0.3), k);
  const cw = e.posture === 'crouch' ? 0.55 : 1;
  const sw = Math.sin(ph) * legAmp * cw * dir;
  u.legR.hip.rotation.x = lerp(u.legR.hip.rotation.x, hipBase + sw, kf);
  u.legL.hip.rotation.x = lerp(u.legL.hip.rotation.x, hipBase - sw, kf);
  const kr = Math.max(0, Math.sin(ph + 1.7 * dir)) * legAmp * 1.4, kl = Math.max(0, Math.sin(ph + 1.7 * dir + Math.PI)) * legAmp * 1.4;
  u.legR.kn.rotation.x = lerp(u.legR.kn.rotation.x, kneeBase + kr, kf);
  u.legL.kn.rotation.x = lerp(u.legL.kn.rotation.x, kneeBase + kl, kf);
  u.legR.foot.rotation.x = -u.legR.kn.rotation.x * 0.3 - u.legR.hip.rotation.x * 0.3;
  u.legL.foot.rotation.x = -u.legL.kn.rotation.x * 0.3 - u.legL.hip.rotation.x * 0.3;
  // arms
  const armed = !!curWeapon(e);
  const P = e.posture === 'prone' ? 0 : (e.pitch || 0);
  const sprintNoAim = run && e.posture === 'stand';
  const gunBob = moving ? Math.sin(ph * 2) * (run ? 0.06 : 0.025) : breathe * 2;
  let aimX = e.posture === 'prone' ? -Math.PI / 2 - P * 0.5 : sprintNoAim ? 0.55 : -P - spineRx + gunBob;
  if (e.reloadT > 0) aimX += 0.35;
  u.aim.rotation.x = lerp(u.aim.rotation.x, aimX, kf);
  u.aim.rotation.y = lerp(u.aim.rotation.y, sprintNoAim ? 0.5 : 0, k);
  const setArm = (a, x, y, z, el) => {
    a.sh.rotation.x = lerp(a.sh.rotation.x, x, kf); a.sh.rotation.y = lerp(a.sh.rotation.y, y, kf); a.sh.rotation.z = lerp(a.sh.rotation.z, z, kf);
    a.el.rotation.x = lerp(a.el.rotation.x, el, kf);
  };
  if (e.posture === 'dead') { setArm(u.armR, -0.3, 0, -1.0, -0.2); setArm(u.armL, -0.3, 0, 1.0, -0.2); }
  else if (e.posture === 'sit') { u.aim.rotation.x = 0; setArm(u.armR, -1.05, 0, 0.18, -0.45); setArm(u.armL, -1.05, 0, -0.18, -0.45); }
  else if (e.healT > 0) { setArm(u.armR, -0.9, 0, 0.5, -1.4); setArm(u.armL, -0.9, 0, -0.5, -1.4); }
  else if (armed) {
    const pistol = curWeapon(e).id === 'p9';
    if (pistol) { setArm(u.armR, -1.5, 0, 0.2, -0.15); setArm(u.armL, -1.5, 0, -0.35, -0.2); }
    else { setArm(u.armR, -1.3, 0, 0.32, -0.95); setArm(u.armL, -1.45, 0, -0.55, -0.4); }
  } else {
    const swing = moving ? Math.sin(ph) * legAmp * 0.9 * dir : Math.sin(t * 1.3) * 0.02;
    setArm(u.armR, -swing, 0, 0.1, -0.25 - (run ? 0.9 : 0.15));
    setArm(u.armL, swing, 0, -0.1, -0.25 - (run ? 0.9 : 0.15));
    if (e.punchT > 0) { u.armR.sh.rotation.set(-1.55, 0, 0.15); u.armR.el.rotation.x = -0.05; }
  }
  u.head.rotation.x = lerp(u.head.rotation.x, e.posture === 'prone' ? -1.2 : -(e.pitch || 0) * 0.35, k);
  u.gunMount.visible = armed && e.posture !== 'sit' && e.posture !== 'dead' && e.healT <= 0;
  u.helmet.visible = e.helmet > 0;
  u.hair.visible = e.helmet <= 0;
  u.vest.visible = e.vest > 0;
  u.mats.shirt.emissiveIntensity = e.hitT > 0 ? 0.5 : 0;
}
function syncGunModel(u, e) {
  const w = curWeapon(e);
  const skin = (e.isPlayer || e.lobby) && typeof profile !== 'undefined' ? profile.gunSkin || 0 : 0;
  const key = w ? w.id + ':' + (e.scope || 0) + ':' + skin : '';
  if (key === u.gunKey) return;
  u.gunKey = key;
  if (u.gun) { u.gunMount.remove(u.gun); u.gun = null; }
  if (w) { u.gun = buildGun(w.id, e.scope, skin); u.gunMount.add(u.gun); }
}

// ---------- vehicles ----------
const CAR_COLORS = [0xb03a2e, 0x2e5ea8, 0xd8d8d8, 0x2a2a2a, 0x3c6e3a, 0xd9a53a, 0x6b6f75];
// side-profile extrusion helper: pts are [forward, up] pairs; extruded across the width (local X), centred
function extrudeSide(pts, width, mat, bevel) {
  const sh = new T.Shape();
  pts.forEach((p, i) => (i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])));
  return extrudeShape(sh, width, mat, bevel);
}
function extrudeShape(sh, width, mat, bevel) {
  const b = bevel === undefined ? Math.min(0.06, width * 0.2) : bevel;
  const geo = new T.ExtrudeGeometry(sh, { depth: Math.max(0.001, width - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 3, curveSegments: 10 });
  geo.translate(0, 0, -(width - 2 * b) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  const m = new T.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}
function carBodyShape(kind) {
  const s = new T.Shape();
  const arch = (cx, r) => { s.lineTo(cx + r + 0.04, 0.33); s.absarc(cx, 0.37, r, 0, Math.PI, false); s.lineTo(cx - r - 0.04, 0.33); };
  if (kind === 'jeep') {
    s.moveTo(-1.95, 0.42); s.lineTo(-2.0, 1.02); s.lineTo(-0.9, 1.05); s.lineTo(1.0, 1.08); s.lineTo(1.95, 1.0); s.lineTo(2.08, 0.62); s.lineTo(2.05, 0.38);
    arch(1.3, 0.47); arch(-1.3, 0.47); s.lineTo(-1.95, 0.42);
  } else if (kind === 'pickup') {
    s.moveTo(-2.3, 0.42); s.lineTo(-2.33, 1.08); s.lineTo(1.05, 1.1); s.lineTo(2.05, 1.02); s.lineTo(2.3, 0.78); s.lineTo(2.28, 0.42);
    arch(1.45, 0.46); arch(-1.45, 0.46); s.lineTo(-2.3, 0.42);
  } else {
    // low modern fastback: short rear deck with a ducktail lip, long sloping hood
    s.moveTo(-2.24, 0.34); s.quadraticCurveTo(-2.36, 0.5, -2.34, 0.7); s.quadraticCurveTo(-2.32, 0.94, -2.16, 1.02); s.lineTo(-1.98, 1.0);
    s.lineTo(1.12, 0.97); s.quadraticCurveTo(1.75, 0.9, 2.15, 0.8); s.quadraticCurveTo(2.38, 0.72, 2.37, 0.52); s.lineTo(2.3, 0.34);
    arch(1.4, 0.42); arch(-1.38, 0.42); s.lineTo(-2.24, 0.34);
  }
  return s;
}
let _csTex = null;
function contactShadowTex() {
  if (_csTex) return _csTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _csTex = new T.CanvasTexture(c);
  return _csTex;
}
// transport plane (original design): high wing, 4 propeller engines, T-tail. Nose points to local +X.
// modern twin-jet transport (original design): lathed fuselage, wraparound cockpit glass, high swept wing,
// two turbofans with glowing exhausts, T-tail, open rear ramp, light livery with a neon stripe and nav lights
function buildPlane() {
  const g = new T.Group(); g.rotation.order = 'YXZ';
  const body = std({ color: 0xe4e8ec, roughness: 0.35, metalness: 0.4 }), belly = std({ color: 0x3b434c, roughness: 0.5, metalness: 0.4 });
  const dark = std({ color: 0x23282e, roughness: 0.45, metalness: 0.6 }), metal = std({ color: 0xaab2ba, roughness: 0.3, metalness: 0.85 });
  const glass = new T.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.05, metalness: 0.9, envMap: ENV, envMapIntensity: 1.4 });
  const neon = new T.MeshBasicMaterial({ color: 0x35d6ff }), glow = new T.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0.85 });
  const add = (geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); if (sx) m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m); return m; };
  // fuselage: a lathe profile along +x (nose) to -x (tail upsweep)
  const prof = [[-17, 0.25], [-15.5, 0.75], [-13, 1.35], [-10, 1.85], [-6, 2.05], [4, 2.05], [7.5, 1.95], [9.5, 1.65], [11, 1.2], [12, 0.7], [12.6, 0.2], [12.7, 0]];
  const lathe = new T.LatheGeometry(prof.map(([x, r]) => new T.Vector2(r, x)).reverse(), 28);
  const fus = new T.Mesh(lathe, body); fus.rotation.z = -Math.PI / 2; fus.scale.set(1, 1, 0.92); fus.castShadow = true; g.add(fus);
  // the tail upsweeps: lift the rear part with a second short cone
  add(new T.CylinderGeometry(0.9, 1.8, 6, 24, 1, true), body, -14.2, 0.75, 0, 0, 0, Math.PI / 2 + 0.16, 1, 1, 0.92);
  // belly fairing and dark lower stripe
  add(new T.BoxGeometry(18, 0.3, 2.0), belly, -2, -1.8, 0);
  for (const sd of [-1, 1]) add(new T.BoxGeometry(23, 0.09, 0.05), neon, -1.5, -0.55, sd * 1.89);   // neon stripe along each side
  for (const sd of [-1, 1]) add(new T.BoxGeometry(23, 0.32, 0.04), belly, -1.5, -0.8, sd * 1.88);
  // wraparound cockpit glass
  add(new T.SphereGeometry(1, 20, 10, -Math.PI / 2, Math.PI, 0, Math.PI / 2.4), glass, 10.3, 0.55, 0, 0, Math.PI / 2, -0.45, 1.65, 0.75, 1.35);
  // cabin window band
  for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) add(new T.BoxGeometry(0.55, 0.42, 0.04), glass, 6.5 - i * 1.6, 0.55, sd * 1.92);
  // high swept wing with winglets
  const wingShape = new T.Shape(); wingShape.moveTo(0, 0); wingShape.lineTo(-5.5, 16); wingShape.lineTo(-7.4, 16); wingShape.lineTo(-4.6, 0); wingShape.lineTo(0, 0);
  for (const sd of [-1, 1]) {
    const wg = new T.ExtrudeGeometry(wingShape, { depth: 0.32, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 });
    // the extrusion depth points down for the right wing and up for the left one: shift so both sit between y 1.63 and 1.95
    const w = add(wg, body, 2.6, sd > 0 ? 1.95 : 1.63, 0, sd * Math.PI / 2, 0, 0);
    add(new T.BoxGeometry(1.6, 1.8, 0.14), body, -4.4, 2.8, sd * 16.1, 0, 0, 0.35);   // winglet
    add(new T.BoxGeometry(0.3, 0.12, 0.12), sd > 0 ? new T.MeshBasicMaterial({ color: 0x33ff66 }) : new T.MeshBasicMaterial({ color: 0xff3344 }), -4.6, 2.1, sd * 16.15);
    add(new T.BoxGeometry(6.6, 0.07, 0.06), neon, -2.9, 2.05, sd * 8.2, 0, -sd * 0.33, 0);   // neon line on the wing
  }
  add(new T.BoxGeometry(6, 0.7, 3.6), body, 0.5, 1.9, 0);   // wing root fairing
  // turbofans under the wing, fan discs spin (props), warm exhaust glow
  g.userData.props = [];
  for (const sd of [-1, 1]) {
    const z = sd * 6.2, x = 2.4 - 6.2 * 0.34;
    add(new T.BoxGeometry(2.2, 1.1, 0.35), dark, x - 0.4, 1.35, z);   // pylon
    const nac = add(new T.CylinderGeometry(0.95, 0.78, 4.2, 24, 1, true), body, x + 0.4, 0.65, z, 0, 0, Math.PI / 2);
    nac.material = body;
    add(new T.TorusGeometry(0.93, 0.1, 8, 24), metal, x + 2.5, 0.65, z, 0, Math.PI / 2, 0);    // intake lip
    add(new T.CylinderGeometry(0.62, 0.42, 1.0, 20), dark, x - 2.1, 0.65, z, 0, 0, Math.PI / 2);   // exhaust cone
    add(new T.CircleGeometry(0.55, 20), glow, x - 2.62, 0.65, z, 0, -Math.PI / 2, 0);
    const hub = new T.Group(); hub.position.set(x + 2.2, 0.65, z);
    hub.add(new T.Mesh(new T.ConeGeometry(0.3, 0.5, 16), metal)); hub.children[0].rotation.z = -Math.PI / 2;
    for (let k = 0; k < 14; k++) { const bl = new T.Mesh(new T.BoxGeometry(0.05, 0.82, 0.16), dark); bl.position.y = 0.42; const arm = new T.Group(); arm.rotation.x = k / 14 * Math.PI * 2; bl.rotation.y = 0.5; arm.add(bl); hub.add(arm); }
    g.add(hub); g.userData.props.push(hub);
  }
  // T-tail: swept fin with the stabiliser on top, neon on the leading edge
  const finS = new T.Shape(); finS.moveTo(0, 0); finS.lineTo(-3.2, 6.2); finS.lineTo(-5.2, 6.2); finS.lineTo(-4.6, 0); finS.lineTo(0, 0);
  const fin = add(new T.ExtrudeGeometry(finS, { depth: 0.3, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }), body, -12.8, 1.4, -0.15);
  add(new T.BoxGeometry(0.08, 6.6, 0.08), neon, -14.45, 4.5, 0, 0, 0, 0.47);
  const stS = new T.Shape(); stS.moveTo(0, 0); stS.lineTo(-1.8, 5.4); stS.lineTo(-3.0, 5.4); stS.lineTo(-2.6, 0); stS.lineTo(0, 0);
  for (const sd of [-1, 1]) { const st = add(new T.ExtrudeGeometry(stS, { depth: 0.18, bevelEnabled: false }), body, -16.2, 7.55, 0, sd > 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0); if (sd < 0) st.position.y = 7.73; }
  add(new T.SphereGeometry(0.12, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff }), -17.3, 7.7, 0);   // tail light
  // open rear ramp (people jump from here) with a lit cargo bay
  const ramp = add(new T.BoxGeometry(4.2, 0.14, 2.4), belly, -15.4, -1.0, 0, 0, 0, 0.32);
  add(new T.BoxGeometry(0.1, 1.9, 2.2), new T.MeshBasicMaterial({ color: 0x9ad8ff }), -13.5, -0.05, 0);   // the lit bay seen through the ramp
  // landing-gear pods and an anti-collision beacon on the spine
  for (const sd of [-1, 1]) add(new T.CapsuleGeometry(0.42, 3.2, 4, 12), body, -1.5, -1.55, sd * 1.75, 0, 0, Math.PI / 2);
  const beacon = add(new T.SphereGeometry(0.16, 10, 8), new T.MeshBasicMaterial({ color: 0xff2a2a }), -3, 2.45, 0);
  g.userData.beacon = beacon;
  // close the open ends (tail cone, nacelles) and draw every skin from both sides so nothing looks hollow from any angle
  add(new T.SphereGeometry(0.9, 16, 10), body, -17.1, 1.25, 0, 0, 0, 0, 1, 1, 0.92);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.material && !o.material.isMeshBasicMaterial) o.material.side = T.DoubleSide; } });
  return g;
}
function buildCar(kind, color) {
  const g = new T.Group();
  const body = new T.Group(); g.add(body);
  // clear-coated paint that reflects the sky
  const paint = kind === 'jeep'
    ? new T.MeshPhysicalMaterial({ color, metalness: 0.15, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3, envMap: ENV, envMapIntensity: 0.75 })
    : new T.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06, envMap: ENV, envMapIntensity: 1.1 });
  const dark = std({ color: 0x18181a, roughness: 0.8 });
  const trim = std({ color: 0x232325, roughness: 0.55, metalness: 0.3, envMap: ENV, envMapIntensity: 0.4 });
  const chrome = std({ color: 0xe0e0e0, metalness: 1, roughness: 0.12, envMap: ENV, envMapIntensity: 1.3 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x1a2630, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.78, envMap: ENV, envMapIntensity: 1.6, clearcoat: 1 });
  const interior = std({ color: 0x2a2724, roughness: 0.9 });
  const Wd = kind === 'pickup' ? 1.9 : kind === 'sedan' ? 1.82 : 1.84;
  body.add(extrudeShape(carBodyShape(kind), Wd, paint, 0.07));
  const B = (m, sx, sy, sz, x, y, z, rx, ry, rz) => body.add(part(GEO.box, m, sx, sy, sz, x, y, z, rx, ry, rz));
  const strut = (m, a, b, xs, thick) => {   // thin bar between two profile points on both sides
    const dz = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dz, dy);
    for (const x of xs) B(m, thick, thick, len, x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, -Math.atan2(dy, dz), 0, 0);
  };
  let front = 2.36, rear = -2.33;
  if (kind === 'sedan') {
    // fastback greenhouse: steep A-pillar, long flowing roof into the rear glass
    const gh = [[-1.98, 0.99], [-1.35, 1.2], [-0.6, 1.37], [0.1, 1.415], [0.48, 1.385], [1.13, 0.97]];
    body.add(extrudeSide(gh, Wd - 0.26, glass, 0.03));
    const xs = [-(Wd - 0.26) / 2, (Wd - 0.26) / 2];
    for (let i = 1; i < gh.length - 1; i++) strut(paint, gh[i], gh[i + 1], xs, 0.075);   // roof rails + A-pillars
    strut(paint, gh[1], gh[2], xs, 0.075);
    body.add(extrudeSide([[-1.35, 1.2], [-0.6, 1.37], [0.1, 1.415], [0.48, 1.385], [0.5, 1.405], [0.1, 1.44], [-0.6, 1.395], [-1.35, 1.225]], Wd - 0.3, paint, 0.02));   // roof skin
    strut(paint, [-1.98, 0.99], [-1.35, 1.2], xs, 0.05);
    // thick fastback C-pillar and gloss-black B-pillar
    for (const x of xs) B(dark, 0.065, 0.36, 0.09, x, 1.19, -0.12, -0.1, 0, 0);
    // character line along the flank, door seams, ducktail spoiler
    for (const sx of [-1, 1]) {
      const x = sx * (Wd / 2 + 0.006);
      B(dark, 0.01, 0.55, 0.012, x, 0.7, 0.12); B(dark, 0.01, 0.5, 0.012, x, 0.72, -0.98);
      B(chrome, 0.012, 0.012, 3.0, sx * (Wd / 2 - 0.005), 0.86, 0.05);
    }
    B(paint, Wd - 0.3, 0.04, 0.16, 0, 1.04, -2.14, 0.25, 0, 0);
  } else if (kind === 'pickup') {
    // modern double-cab: four-door cabin, short bed with a sports bar and bed rails
    const gh = [[-0.98, 1.1], [-0.92, 1.62], [0.42, 1.66], [1.12, 1.1]];
    body.add(extrudeSide(gh, Wd - 0.2, glass, 0.03));
    body.add(extrudeSide([[-0.95, 1.6], [0.46, 1.64], [0.46, 1.7], [-0.95, 1.66]], Wd - 0.18, paint, 0.03));
    const xs = [-(Wd - 0.2) / 2, (Wd - 0.2) / 2];
    strut(paint, gh[0], gh[1], xs, 0.1); strut(paint, gh[2], gh[3], xs, 0.07);
    for (const x of xs) { B(dark, 0.06, 0.5, 0.08, x, 1.36, -0.22); }                        // B-pillars
    for (const sx of [-1, 1]) { const x = sx * (Wd / 2 + 0.006); B(dark, 0.01, 0.5, 0.012, x, 0.75, 0.42); B(dark, 0.01, 0.5, 0.012, x, 0.75, -0.24); B(dark, 0.01, 0.5, 0.012, x, 0.75, -0.95); }
    B(interior, Wd - 0.3, 0.42, 0.14, 0, 1.08, -0.85, -0.15, 0, 0); B(interior, Wd - 0.3, 0.12, 0.45, 0, 0.88, -0.6);   // rear bench
    // bed
    B(dark, Wd - 0.2, 0.04, 1.3, 0, 0.98, -1.65);
    B(paint, 0.08, 0.45, 1.36, -Wd / 2 + 0.04, 1.3, -1.65); B(paint, 0.08, 0.45, 1.36, Wd / 2 - 0.04, 1.3, -1.65);
    B(paint, Wd, 0.45, 0.08, 0, 1.3, -2.3);
    for (const x of xs) B(trim, 0.05, 0.04, 1.3, x * 1.02, 1.545, -1.65);                     // bed rails
    // sports bar behind the cab
    for (const x of [-(Wd - 0.35) / 2, (Wd - 0.35) / 2]) B(trim, 0.07, 0.5, 0.07, x, 1.75, -1.08);
    B(trim, Wd - 0.3, 0.07, 0.07, 0, 2.0, -1.08); B(trim, Wd - 0.3, 0.05, 0.05, 0, 1.6, -1.08);
    rear = -2.35; front = 2.3;
  } else {
    // open-top jeep: windscreen frame + roll bar + spare wheel
    B(trim, Wd - 0.1, 0.05, 0.05, 0, 1.58, 0.92); B(trim, 0.05, 0.5, 0.05, -(Wd - 0.15) / 2, 1.33, 0.95); B(trim, 0.05, 0.5, 0.05, (Wd - 0.15) / 2, 1.33, 0.95);
    B(glass, Wd - 0.2, 0.45, 0.02, 0, 1.33, 0.93);
    for (const x of [-(Wd - 0.2) / 2, (Wd - 0.2) / 2]) { B(trim, 0.06, 0.75, 0.06, x, 1.4, -0.75); }
    B(trim, Wd - 0.2, 0.06, 0.06, 0, 1.77, -0.75);
    B(dark, Wd - 0.15, 0.05, 2.6, 0, 1.0, -0.4);
    B(dark, 0.55, 0.45, 0.1, 0.42, 1.25, -0.5, -0.1, 0, 0); B(dark, 0.55, 0.45, 0.1, -0.42, 1.25, -0.5, -0.1, 0, 0);
    const spare = new T.Mesh(new T.TorusGeometry(0.28, 0.1, 8, 18), dark); spare.position.set(0, 0.85, -2.08); spare.castShadow = true; body.add(spare);
    rear = -2.0; front = 2.08;
  }
  // interior: seats with headrests, dashboard, rear bench
  for (const x of [0.42, -0.42]) {
    B(interior, 0.5, 0.12, 0.5, x, 0.86, -0.1);
    B(interior, 0.5, kind === 'sedan' ? 0.4 : 0.55, 0.12, x, kind === 'sedan' ? 1.05 : 1.15, -0.38, -0.15, 0, 0);
    B(interior, 0.26, 0.16, 0.1, x, kind === 'sedan' ? 1.3 : 1.5, -0.45, -0.15, 0, 0);
  }
  if (kind === 'sedan') { B(interior, Wd - 0.3, 0.32, 0.14, 0, 1.0, -1.05, -0.2, 0, 0); B(interior, Wd - 0.3, 0.12, 0.45, 0, 0.84, -0.85); }
  B(dark, Wd - 0.25, 0.2, 0.45, 0, 1.0, kind === 'jeep' ? 0.72 : 0.8);
  B(std({ color: 0x5a7a8a, emissive: 0x1a3a4a, emissiveIntensity: 0.6 }), 0.22, 0.07, 0.02, 0.42, 1.11, kind === 'jeep' ? 0.5 : 0.58, -0.6, 0, 0);
  // dark wheel wells seen through the arches
  const wzw = kind === 'pickup' ? 1.45 : kind === 'jeep' ? 1.3 : 1.38;
  for (const z of [wzw, -wzw]) B(dark, Wd - 0.12, 0.5, 0.95, 0, 0.62, z);
  // side skirts, belt line trim, fuel cap
  for (const s of [-1, 1]) {
    B(trim, 0.03, 0.08, kind === 'pickup' ? 1.7 : 1.5, s * (Wd / 2 + 0.01), 0.42, 0);
    if (kind !== 'jeep') B(chrome, 0.012, 0.018, kind === 'pickup' ? 1.4 : 2.2, s * (Wd / 2 - 0.1), kind === 'pickup' ? 1.1 : 1.02, kind === 'pickup' ? 0.35 : 0.04);
  }
  if (kind === 'sedan') { body.add(part(GEO.cyl, trim, 0.06, 0.01, 0.06, Wd / 2 + 0.003, 0.82, -1.55, 0, 0, Math.PI / 2)); }
  // wipers
  if (kind !== 'jeep') for (const x of [-0.35, 0.35]) B(dark, 0.55, 0.015, 0.02, x, kind === 'pickup' ? 1.13 : 1.04, kind === 'pickup' ? 1.02 : 1.12, 0, 0, x > 0 ? 0.1 : -0.1);
  // soft contact shadow so the car sits on the ground even without shadow maps
  const cs = new T.Mesh(new T.PlaneGeometry(Wd + 0.6, (front - rear) + 0.6), new T.MeshBasicMaterial({ map: contactShadowTex(), transparent: true, depthWrite: false, opacity: 0.75 }));
  cs.rotation.x = -Math.PI / 2; cs.position.set(0, 0.04, (front + rear) / 2); cs.renderOrder = -1; g.add(cs);
  body.add(part(new T.TorusGeometry(0.17, 0.022, 6, 18), dark, 1, 1, 1, 0.42, 1.18, 0.55, -0.5, 0, 0));
  // bumpers, grille, lights, plates, mirrors, handles, exhaust
  if (kind === 'sedan') {
    const led = new T.MeshStandardMaterial({ color: 0xf4f8ff, emissive: 0xe8f2ff, emissiveIntensity: 0.9, roughness: 0.1 });
    const lens = new T.MeshPhysicalMaterial({ color: 0x0e1218, roughness: 0.05, metalness: 0.6, clearcoat: 1, envMap: ENV });
    // wide low intake with honeycomb bars, slim upper grille between the lamps
    B(dark, 1.3, 0.26, 0.04, 0, 0.5, front + 0.02);
    for (let i = 0; i < 3; i++) B(trim, 1.26, 0.012, 0.045, 0, 0.42 + i * 0.075, front + 0.03);
    B(lens, 0.82, 0.1, 0.04, 0, 0.77, front - 0.02, 0.35, 0, 0);
    for (const x of [-1, 1]) {
      B(lens, 0.46, 0.11, 0.06, x * 0.6, 0.8, front - 0.06, 0.35, x * 0.25, 0);       // slim swept headlamp
      B(led, 0.4, 0.022, 0.065, x * 0.6, 0.835, front - 0.04, 0.35, x * 0.25, 0);       // LED daytime strip
      B(dark, 0.2, 0.18, 0.04, x * 0.74, 0.48, front - 0.02, 0, x * 0.4, 0);             // corner vents
      B(new T.MeshBasicMaterial({ color: 0xffb040 }), 0.16, 0.025, 0.05, x * 0.72, 0.79, front - 0.08, 0.35, x * 0.25, 0);
    }
    const tailM = new T.MeshStandardMaterial({ color: 0x8a0c10, emissive: 0x6a0000, emissiveIntensity: 0.9, roughness: 0.2 });
    B(tailM, Wd - 0.22, 0.045, 0.04, 0, 0.94, rear - 0.07);                                       // full-width light bar
    for (const x of [-1, 1]) { B(tailM, 0.42, 0.11, 0.05, x * 0.68, 0.9, rear - 0.05); B(tailM, 0.08, 0.1, 0.25, x * (Wd / 2 - 0.02), 0.9, rear + 0.09); }
    B(dark, Wd - 0.35, 0.14, 0.06, 0, 0.4, rear - 0.01);                                          // diffuser
    for (const x of [-0.55, 0.55]) body.add(part(GEO.cyl, chrome, 0.05, 0.06, 0.05, x, 0.42, rear - 0.03, Math.PI / 2, 0, 0));
  } else {
  B(trim, Wd + 0.04, 0.18, 0.16, 0, 0.5, front - 0.02);
  B(trim, Wd + 0.04, 0.18, 0.16, 0, 0.5, rear + 0.02);
  B(dark, 0.86, 0.2, 0.03, 0, 0.76, front + 0.01);
  for (let i = 0; i < 4; i++) B(chrome, 0.84, 0.012, 0.035, 0, 0.69 + i * 0.045, front + 0.02);
  const lightM = new T.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c8, emissiveIntensity: 0.4, roughness: 0.1, metalness: 0.5 });
  for (const x of [-0.68, 0.68]) {
    B(chrome, 0.36, 0.17, 0.04, x, 0.8, front - 0.03);
    B(lightM, 0.32, 0.13, 0.05, x, 0.8, front - 0.01);
    body.add(part(GEO.sphere, lightM, 0.05, 0.05, 0.02, x + (x > 0 ? -0.07 : 0.07), 0.8, front + 0.02));
    B(new T.MeshBasicMaterial({ color: 0xffb040 }), 0.12, 0.05, 0.04, x * 1.12, 0.62, front - 0.01);   // indicator
  }
  const tailM = new T.MeshStandardMaterial({ color: 0x7a0c0c, emissive: 0x4a0000, emissiveIntensity: 0.7, roughness: 0.25 });
  B(tailM, 0.28, 0.16, 0.05, -0.7, 0.84, rear - 0.005); B(tailM, 0.28, 0.16, 0.05, 0.7, 0.84, rear - 0.005);
  }
  const plate = std({ color: 0xf2f2e6, roughness: 0.6 });
  if (kind === 'sedan') { B(plate, 0.42, 0.1, 0.02, 0, 0.36, front + 0.045); B(plate, 0.42, 0.11, 0.02, 0, 0.66, rear - 0.04); }
  else { B(plate, 0.42, 0.1, 0.02, 0, 0.5, front + 0.09); B(plate, 0.42, 0.1, 0.02, 0, 0.62, rear - 0.03); }
  for (const s of [-1, 1]) {
    B(dark, 0.16, 0.1, 0.06, s * (Wd / 2 + 0.07), 1.12, kind === 'pickup' ? 1.02 : 0.98);
    B(chrome, 0.015, 0.025, 0.12, s * (Wd / 2 + 0.005), 0.92, 0.25);
    if (kind === 'sedan') B(chrome, 0.015, 0.025, 0.12, s * (Wd / 2 + 0.005), 0.92, -0.6);
  }
  if (kind !== 'sedan') body.add(part(GEO.cyl, chrome, 0.035, 0.18, 0.035, 0.6, 0.36, rear - 0.05, Math.PI / 2, 0, 0));
  // wheels with tread and rims
  const tyre = std({ color: 0x121212, roughness: 0.95 });
  const rim = std({ color: kind === 'jeep' ? 0x2a2a2a : kind === 'sedan' ? 0x8d9196 : 0xa8abb0, metalness: 0.85, roughness: 0.3 });
  const spokeM = kind === 'sedan' ? std({ color: 0xc9ccd0, metalness: 0.95, roughness: 0.18, envMap: ENV }) : trim;
  const R = kind === 'jeep' ? 0.42 : kind === 'sedan' ? 0.36 : 0.37;
  // rounded sidewall profile (revolved), so tyres read as rubber instead of flat discs
  const tyreGeo = new T.LatheGeometry([[R * 0.6, -0.135], [R * 0.9, -0.138], [R * 0.985, -0.115], [R, -0.08], [R, 0.08], [R * 0.985, 0.115], [R * 0.9, 0.138], [R * 0.6, 0.135]].map(([x, y]) => new T.Vector2(x, y)), 28);
  const rimGeo = new T.CylinderGeometry(R * (kind === 'sedan' ? 0.74 : 0.6), R * (kind === 'sedan' ? 0.74 : 0.6), 0.285, 22);
  const wheels = [];
  const wz = kind === 'pickup' ? 1.45 : kind === 'jeep' ? 1.3 : 1.39;
  const wx = kind === 'sedan' ? 0.84 : 0.88;
  for (const [x, z] of [[-wx, wz], [wx, wz], [-wx, -wz], [wx, -wz]]) {
    const pivot = new T.Group(); pivot.position.set(x, R, z); g.add(pivot);
    const wheel = new T.Group(); pivot.add(wheel);
    wheel.add(part(tyreGeo, tyre, 1, 1, 1, 0, 0, 0, 0, 0, Math.PI / 2));
    if (kind !== 'sedan') for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; wheel.add(part(GEO.box, tyre, 0.26, 0.05, 0.09, 0, Math.cos(a) * R, Math.sin(a) * R, -a, 0, 0)); }
    wheel.add(part(rimGeo, rim, 1, 1, 1, 0, 0, 0, 0, 0, Math.PI / 2));
    if (kind === 'sedan') { for (let i = 0; i < 10; i++) wheel.add(part(GEO.box, spokeM, 0.295, 0.03, R * 0.68, 0, Math.cos(i * Math.PI / 5) * R * 0.36, Math.sin(i * Math.PI / 5) * R * 0.36, i * Math.PI / 5 - Math.PI / 2 + (i % 2 ? 0.12 : -0.12), 0, 0)); pivot.add(part(GEO.box, std({ color: 0xb02020, roughness: 0.4 }), 0.12, 0.2, 0.12, 0, R * 0.42, -R * 0.2)); }
    else for (let i = 0; i < 5; i++) wheel.add(part(GEO.box, trim, 0.292, 0.035, R * 1.1, 0, 0, 0, i * Math.PI / 5, 0, 0));
    wheel.add(part(GEO.cyl, chrome, 0.06, 0.3, 0.06, 0, 0, 0, 0, 0, Math.PI / 2));
    wheels.push({ pivot, wheel, front: z > 0 });
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const dyn = new Set([body]); for (const w of wheels) { dyn.add(w.pivot); dyn.add(w.wheel); }
  bakeStatic(g, (o) => dyn.has(o));
  g.userData = { wheels, paint, body };
  return g;
}

// ---------- loot item models ----------
// one model per kind of item; every copy on the ground shares its shapes and materials
const lootModels = {};
function buildLootModel(l) {
  const key = l.type + (l.id || l.ammo || l.level || '');
  const c = (lootModels[key] || (lootModels[key] = makeLootModel(l))).clone();
  c.traverse((o) => { if (o.isMesh) o.castShadow = false; });   // syncScene turns it on up close
  return c;
}
function makeLootModel(l) {
  if (l.type === 'weapon') {
    const flat = new T.Group();
    const gun = buildGun(l.id, 0);
    gun.rotation.z = Math.PI / 2; gun.position.y = 0.05;
    flat.add(gun);
    return flat;
  }
  const g = new T.Group();
  if (l.type === 'nade') { const n = nadeModel(l.id); n.scale.setScalar(1.6); g.add(n); return g; }
  if (l.type === 'att') {
    if (l.id === 'supp') g.add(tube(GM.darkMetal, 0.028, 0.26, 0, 0.035, 0));
    else if (l.id === 'grip') { g.add(part(GEO.cyl, GM.polymer, 0.028, 0.17, 0.028, 0, 0.04, 0, 0, 0, Math.PI / 2)); g.add(part(GEO.box, GM.metal, 0.03, 0.05, 0.07, 0.09, 0.04, 0)); }
    else { g.add(part(GEO.box, GM.darkMetal, 0.3, 0.05, 0.08, 0, 0.035, 0)); g.add(part(GEO.box, GM.brass, 0.03, 0.03, 0.06, 0.16, 0.035, 0)); }
    return bakeStatic(g);
  }
  if (l.type === 'ammo') {
    const m = std({ color: 0x4d5a36 });
    g.add(part(GEO.box, m, 0.32, 0.18, 0.2, 0, 0.09, 0));
    g.add(part(GEO.box, new T.MeshBasicMaterial({ color: AMMO[l.ammo].color }), 0.33, 0.05, 0.21, 0, 0.12, 0));
  } else if (l.type === 'heal') {
    if (l.id === 'bandage') g.add(part(GEO.cyl, std({ color: 0xf0f0ea }), 0.06, 0.1, 0.06, 0, 0.06, 0, 0, 0, Math.PI / 2));
    else if (l.id === 'drink') g.add(part(GEO.cyl, std({ color: 0x2c8ed6, metalness: 0.6, roughness: 0.3 }), 0.035, 0.13, 0.035, 0, 0.065, 0));
    else {
      const big = l.id === 'medkit';
      g.add(part(GEO.box, std({ color: big ? 0xd23c3c : 0xe8e2c8 }), big ? 0.4 : 0.26, big ? 0.14 : 0.1, big ? 0.28 : 0.18, 0, 0.07, 0));
      g.add(part(GEO.box, new T.MeshBasicMaterial({ color: 0x2f9f5a }), 0.1, 0.01, 0.03, 0, big ? 0.145 : 0.105, 0));
      g.add(part(GEO.box, new T.MeshBasicMaterial({ color: 0x2f9f5a }), 0.03, 0.01, 0.1, 0, big ? 0.145 : 0.105, 0));
    }
  } else if (l.type === 'helmet') {
    const c = [0, 0x6a6a52, 0x4a5236, 0x2f3528][l.level];
    g.add(part(new T.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: c, metalness: 0.2, roughness: 0.6 }), 0.16, 0.14, 0.17, 0, 0, 0));
  } else if (l.type === 'vest') {
    const c = [0, 0x8a8060, 0x3e4a33, 0x2a2f2a][l.level];
    g.add(part(GEO.box, std({ color: c }), 0.45, 0.1, 0.5, 0, 0.05, 0));
  } else if (l.type === 'scope') {
    const s = l.level;
    if (s === 1) g.add(part(GEO.box, GM.metal, 0.06, 0.05, 0.08, 0, 0.03, 0));
    else g.add(tube(GM.metal, 0.03, 0.16 + s * 0.02, 0, 0.035, 0));
  }
  return bakeStatic(g);
}
