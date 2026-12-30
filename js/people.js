'use strict';
// ---------- warga kota: manusia realistis (tubuh, wajah, rambut, dan baju dari MakeHuman, CC0) ----------
// assets/people_{male,female}.json berisi bagian-bagian tubuh dan baju (3 tingkat detail, dibuat oleh tools/people),
// people_*.webp satu tekstur untuk semuanya. Baju dan rambut berwarna abu-abu di tekstur lalu diwarnai per titik.
// Ruang mesh: x = kanan, y = depan, z = atas, dalam sentimeter. Animasinya memakai klip dari karakter utama.
const TOPS = { kaos: 'Kaos', kemeja: 'Kemeja', jaket: 'Jaket' }, BOTTOMS = { panjang: 'Celana panjang', pendek: 'Celana pendek', rok: 'Rok' };
const FACES = { 0: '1', 1: '2', 2: '3' };
const HAIRS = { pendek: 'Pendek', cepak: 'Cepak', panjang: 'Panjang', cepol: 'Cepol', hijab: 'Hijab', topi: 'Topi', botak: 'Botak' };
const CIV_C = {
  top: [0xe8e4da, 0x2f4d73, 0x8e2f2f, 0x3d6b4f, 0xd9a441, 0x30343b, 0x9fb8c9, 0xc96f4a, 0x6a4a7a, 0xf4f4f4, 0x557a8a, 0xb9455b],
  bottom: [0x27303f, 0x3a3a3c, 0x6b5a44, 0x4a5a70, 0x1f2226, 0x8a7a5e],
  shoe: [0x1c1c1e, 0xe9e9e9, 0x5a3a26, 0x8a2a2a], hair: [0x120e0c, 0x1d1612, 0x3a2618, 0x5a5552],
};
const DEFAULT_CIV = { female: false, face: 0, skin: 0xc68e64, top: 'kemeja', topC: 0x2f4d73, bottom: 'panjang', botC: 0x27303f, shoeC: 0xe9e9e9, hair: 'pendek', hairC: 0x1d1612 };
const COP_LOOK = { civ: true, female: false, skin: 0xb67a50, top: 'kemeja', topC: 0x8f7a58, bottom: 'panjang', botC: 0x3b2f26, shoeC: 0x141414, hair: 'topi', hairC: 0x2b231d, beltC: 0x101010, badge: true };
const MEDIC_LOOK = { civ: true, female: false, skin: 0xc68e64, top: 'kaos', topC: 0xf2f2f2, bottom: 'panjang', botC: 0x24507a, shoeC: 0x1c1c1e, hair: 'pendek', hairC: 0x1d1612, badge: true };
function civLook() {
  const f = Math.random() < 0.48, hair = f ? weighted({ panjang: 30, cepol: 22, hijab: 40, pendek: 8 }) : weighted({ pendek: 52, cepak: 22, topi: 20, botak: 6 });
  const bottom = f ? weighted({ panjang: 55, rok: 45 }) : weighted({ panjang: 74, pendek: 26 });
  return { civ: true, face: randi(0, 2), female: f, skin: pick(SKIN_TONES), top: hair === 'hijab' ? 'kemeja' : pick(Object.keys(TOPS)), topC: pick(CIV_C.top), bottom: hair === 'hijab' && bottom === 'pendek' ? 'panjang' : bottom,
    botC: pick(CIV_C.bottom), shoeC: pick(CIV_C.shoe), hair, hairC: hair === 'hijab' || hair === 'topi' ? pick(CIV_C.top) : pick(CIV_C.hair) };
}
// a fixed cast of townspeople, so their body shapes are made once and reused
const civCast = [];
function castLook() {
  if (civCast.length < 22) { const l = civLook(); civCast.push(l); return l; }
  return pick(civCast);
}
const PEOPLE = {};   // per sex: { d, buf, part, map, inv, clips, k }
const _loadRigBase = loadRig;
loadRig = function (done) {
  let n = 3, bad = false, over = false;
  const step = (ok) => { if (over) return; if (!ok) bad = true; if (--n === 0 || bad) { over = true; if (bad) RIG = null; done(!bad); } };
  _loadRigBase((ok) => { if (ok) for (const s in PEOPLE) peopleClips(PEOPLE[s]); step(ok); });
  for (const s of ['male', 'female']) loadPeople(s).then(() => step(true), (er) => { console.error('people', er); step(false); });
};
async function loadPeople(sex) {
  const get = async (u) => { const r = await fetch('assets/' + u); if (!r.ok && r.status !== 0) throw new Error(u + ' ' + r.status); return r; };
  const [d, blob] = await Promise.all([get(`people_${sex}.json`).then((r) => r.json()), get(`people_${sex}.webp`).then((r) => r.blob())]);
  const s = atob(d.bin), u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); d.bin = null;
  let map;
  try { map = new T.Texture(await createImageBitmap(blob, Object.assign({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, MOBILE ? { resizeWidth: 1024, resizeHeight: 1024, resizeQuality: 'high' } : {}))); }
  catch (e) { const im = new Image(); im.src = URL.createObjectURL(blob); await im.decode(); map = new T.Texture(im); }
  map.flipY = false; map.colorSpace = T.SRGBColorSpace; map.anisotropy = MOBILE ? 2 : 8; map.needsUpdate = true;
  const part = {}; for (const p of d.parts) part[p.name] = p;
  const inv = []; for (let i = 0; i < d.bones.length; i++) inv.push(new T.Matrix4().fromArray(d.inv, i * 16));
  PEOPLE[sex] = { d, buf: u8.buffer, part, map, inv }; if (RIG) peopleClips(PEOPLE[sex]);
}
// the clips turn the joints; only the hips also move, scaled to this body's leg length
function peopleClips(Q) {
  if (Q.clips) return; Q.clips = {}; const k = Q.d.hips[2] / 106.1;
  for (const n of ['idle', 'walk', 'run']) { const c = RIG.clips[n]; if (!c) continue; Q.clips[n] = new T.AnimationClip(n, c.duration, c.tracks.filter((t) => /quaternion$/.test(t.name) || /Hips\.position$/.test(t.name)).map((t) => { if (/quaternion$/.test(t.name)) return t; const u = t.clone(); u.values = u.values.map((v) => v * k); return u; })); }
}
const civCache = new Map();
const CIV_BIT = { kaos: 1, kemeja: 2, jaket: 4, panjang: 8, pendek: 16, rok: 32, shoes: 64, hijab: 128 };
// one mesh per look, in three levels of detail that share their vertices
function civGeometry(L) {
  const H = L.hair, key = JSON.stringify([L.female, L.face, L.skin, L.top, L.topC, L.bottom, L.botC, L.shoeC, H, L.hairC, L.badge]);
  if (civCache.has(key)) return civCache.get(key);
  const Q = PEOPLE[L.female ? 'female' : 'male'], D = Q.d, face = (L.face | 0) % 3, long = L.bottom === 'rok' && H === 'hijab';
  let bot = L.bottom; if (!L.female && bot === 'rok') bot = 'panjang';
  const lin = (h, base, max) => { const c = new T.Color(h); return [c.r / base, c.g / base, c.b / base].map((v) => Math.min(max || 1.6, v)); };
  const sk = new T.Color(L.skin), av = new T.Color().setRGB(D.skin[0] / 255, D.skin[1] / 255, D.skin[2] / 255, T.SRGBColorSpace), skin = [sk.r / av.r, sk.g / av.g, sk.b / av.b].map((v) => lerp(v, 1, 0.12));
  const hairC = H === 'hijab' || H === 'topi' ? 0x15100d : L.hairC, hair = lin(hairC, 0.42), cover = lin(L.hairC, 0.79), white = [1, 1, 1];
  const list = [['head', skin], ['body', skin], ['eyes', white], ['brows', lin(hairC, 0.95)], ['lash', white], ['shoes', lin(L.shoeC, 0.7)], [L.top, lin(L.topC, 0.79)], [long ? 'rokp' : bot, lin(L.botC, bot === 'rok' ? 0.79 : 0.46)]];
  if (H === 'topi') list.push(['h_topi', cover], [L.female ? 'h_cepol' : 'h_cepak', hair]); else if (H === 'hijab') list.push(['h_hijab', cover]); else if (Q.part['h_' + H]) list.push(['h_' + H, hair]); else if (H === 'panjang' || H === 'cepol') list.push(['h_pendek', hair]);
  const mask = CIV_BIT.shoes | CIV_BIT[L.top] | CIV_BIT[bot] | (long ? CIV_BIT.panjang : 0) | (H === 'hijab' ? CIV_BIT.hijab : 0);
  const P = [], N = [], U = [], C = [], SI = [], SW = [], IX = [[], [], []], B = Q.buf;
  for (const [name, col] of list) {
    const p = Q.part[name]; if (!p) continue;
    const v = p.pos.length > 1 ? face : 0, pos = new Int16Array(B, p.pos[v], p.n * 3), nor = new Int8Array(B, p.nor[v], p.n * 3), uv = new Uint16Array(B, p.uv, p.n * 2), si = new Uint8Array(B, p.si, p.n * 4), sw = new Uint8Array(B, p.sw, p.n * 4), bits = p.bits !== undefined ? new Uint8Array(B, p.bits, p.n) : null, map = new Int32Array(p.n).fill(-1);
    p.lod.forEach(([off, n], l) => {
      const ix = new Uint16Array(B, off, n);
      for (let i = 0; i < n; i += 3) {
        if (bits && (bits[ix[i]] & mask) && (bits[ix[i + 1]] & mask) && (bits[ix[i + 2]] & mask)) continue;   // skin under the clothes
        for (let k = 0; k < 3; k++) {
          const j = ix[i + k]; let q = map[j];
          if (q < 0) { q = map[j] = P.length / 3; P.push(pos[j * 3] / 100, pos[j * 3 + 1] / 100, pos[j * 3 + 2] / 100); N.push(nor[j * 3], nor[j * 3 + 1], nor[j * 3 + 2]); U.push(uv[j * 2], uv[j * 2 + 1]); C.push(col[0], col[1], col[2]); SI.push(si[j * 4], si[j * 4 + 1], si[j * 4 + 2], si[j * 4 + 3]); SW.push(sw[j * 4], sw[j * 4 + 1], sw[j * 4 + 2], sw[j * 4 + 3]); }
          IX[l].push(q);
        }
      }
    });
  }
  if (L.badge) {   // a metal badge on the shirt, and one on the cap
    const pl = Q.part.h_topi, uv = new Uint16Array(B, pl.uv, 2), gold = lin(0xd8b04a, 0.79);
    const at = (tx, tz, w, h, bone, y0) => {
      let by = -1e9; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i] - tx) < 3 && Math.abs(P[i + 2] - tz) < 3) by = Math.max(by, P[i + 1]); if (by < y0) return;
      const g = GEO.box.attributes, o = P.length / 3; for (let i = 0; i < g.position.count; i++) { P.push(tx + g.position.getX(i) * w, by + 0.1 + g.position.getY(i) * 0.9, tz + g.position.getZ(i) * h); N.push(g.normal.getX(i) * 127, g.normal.getY(i) * 127, g.normal.getZ(i) * 127); U.push(uv[0], uv[1]); C.push(...gold); SI.push(D.bones.indexOf(bone), 0, 0, 0); SW.push(255, 0, 0, 0); }
      for (let i = 0; i < GEO.box.index.count; i++) { IX[0].push(o + GEO.box.index.getX(i)); IX[1].push(o + GEO.box.index.getX(i)); }
    };
    at(-7.5, D.hips[2] * 1.3, 3.4, 4.2, 'Spine2', 2); if (H === 'topi') at(0, D.hips[2] * 1.745, 2.4, 2.8, 'Head', 2);
  }
  const A = { position: new T.Float32BufferAttribute(P, 3), normal: new T.BufferAttribute(Int8Array.from(N), 3, true), uv: new T.BufferAttribute(Uint16Array.from(U), 2, true), color: new T.Float32BufferAttribute(C, 3), skinIndex: new T.BufferAttribute(Uint8Array.from(SI), 4), skinWeight: new T.BufferAttribute(Uint8Array.from(SW), 4, true) };
  const out = IX.map((ix) => { const g = new T.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(ix); g.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 90), 130); return g; });
  civCache.set(key, out);
  return out;
}
// the detail follows the distance to the camera
const CIV_LOD = MOBILE ? [5, 20] : [9, 34];
function civDetail(u, e) {
  const d = Math.hypot(e.x - camera.position.x, e.y - camera.position.z), l = state === 'lobby' || lookEd.open ? 0 : d < CIV_LOD[0] ? 0 : d < CIV_LOD[1] ? 1 : 2;
  if (l !== u.lod) { u.lod = l; u.skinMesh.geometry = u.lods[l]; }
}
const _buildSoldier = buildHuman;
buildHuman = function (opts) {
  const Q = PEOPLE[opts.female ? 'female' : 'male']; if (!opts.civ || !RIG || !Q) return _buildSoldier(opts);
  peopleClips(Q); const lods = civGeometry(opts); let skinMesh = null;
  const root = new T.Group(), model = SkeletonUtils.clone(RIG.scene); root.add(model);
  const mat = new T.MeshStandardMaterial({ map: Q.map, vertexColors: true, roughness: 0.78, metalness: 0, side: T.DoubleSide, alphaTest: 0.45, emissive: 0xff2200, emissiveIntensity: 0 });
  model.traverse((o) => { if (!o.isMesh) return; if (/visor/i.test(o.name)) { o.visible = false; return; } o.geometry = lods[1]; o.material = mat; o.castShadow = true; o.frustumCulled = false; skinMesh = o; });
  const bn = Q.d.bones.map((n) => model.getObjectByName('mixamorig' + n));
  bn.forEach((b, i) => { if (Q.d.loc[i]) b.position.fromArray(Q.d.loc[i]); });
  skinMesh.bind(new T.Skeleton(bn, Q.inv), skinMesh.bindMatrix);
  const B = (n) => model.getObjectByName('mixamorig' + n), bones = {};
  for (const [k, n] of Object.entries({ hips: 'Hips', spine: 'Spine', spine1: 'Spine1', spine2: 'Spine2', neck: 'Neck', head: 'Head', lArm: 'LeftArm', lFore: 'LeftForeArm', lHand: 'LeftHand', rArm: 'RightArm', rFore: 'RightForeArm', rHand: 'RightHand', lUp: 'LeftUpLeg', lLeg: 'LeftLeg', lFoot: 'LeftFoot', lToe: 'LeftToeBase', rUp: 'RightUpLeg', rLeg: 'RightLeg', rFoot: 'RightFoot', rToe: 'RightToeBase' })) bones[k] = B(n);
  const sc = opts.isPlayerLook ? 1 : opts.female ? rand(0.97, 1.03) : rand(0.95, 1.01); model.scale.setScalar(sc);
  const mixer = new T.AnimationMixer(model), act = {};
  for (const n of ['idle', 'walk', 'run']) if (Q.clips[n]) { act[n] = mixer.clipAction(Q.clips[n]); act[n].play(); act[n].setEffectiveWeight(n === 'idle' ? 1 : 0); act[n].time = Math.random() * RIG.clips[n].duration; }
  const gunMount = new T.Group(); root.add(gunMount);
  root.userData = { rig: true, civ: true, lods, lod: 1, skinMesh, model, bones, mixer, act, gunMount, gun: null, gunKey: '', sc, mats: { shirt: mat }, head: { visible: true }, helmet: { visible: true }, hair: { visible: true }, vest: { visible: true }, pack: { visible: true },
    w: { idle: 1, walk: 0, run: 0 }, crouch: 0, prone: 0, sit: 0, dead: 0, pitch: 0, legYaw: 0, ads: 0, lowGun: 0, frameSkip: 0, lens: null, gear: null };
  return root;
};
const _poseCiv = poseHuman;
poseHuman = function (u, e, dt) { if (u.lods) civDetail(u, e); _poseCiv(u, e, dt); };
