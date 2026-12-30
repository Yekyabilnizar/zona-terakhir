'use strict';
// ---------- waktu dan cuaca: siang, senja, malam, hujan. Jam kota (roleplay.js) mencampur keduanya pelan-pelan ----------
// top/bottom = sky, sun = colour/strength, off = where the light comes from, see = how far bots notice people
const WEATHER = {
  siang: { name: 'Siang cerah', w: 45, top: 0x6a95c4, bottom: 0xdfe7ea, fog: 0xd3dde2, dens: 1, sun: 0xffe9cf, sunI: 2.25, hemi: 1.25, hs: 0xd9e6ef, hg: 0x77735a, amb: 0.3, off: [55, 60, 38], env: 1, cloud: 1, glow: 0, see: 1 },
  senja: { name: 'Senja', w: 25, top: 0x41598f, bottom: 0xf2b78c, fog: 0xe0b093, dens: 1.15, sun: 0xffa866, sunI: 2.1, hemi: 1.25, hs: 0xd8c0cc, hg: 0x6d5a4c, amb: 0.28, off: [78, 34, 30], env: 0.7, cloud: 0.85, glow: 0.55, see: 0.95 },
  malam: { name: 'Malam', w: 12, top: 0x0d1a3a, bottom: 0x3a5480, fog: 0x33496e, dens: 1.35, sun: 0x9dbcf2, sunI: 1.35, hemi: 1.35, hs: 0x8fabde, hg: 0x3a4456, amb: 0.5, off: [-40, 70, 35], env: 0.22, cloud: 0.18, glow: 1.15, see: 0.75 },
  hujan: { name: 'Hujan', w: 18, top: 0x6d7a86, bottom: 0xb4bec4, fog: 0xa8b3ba, dens: 2.1, sun: 0xdbe3ea, sunI: 1.1, hemi: 1.75, hs: 0xc3ced6, hg: 0x74776a, amb: 0.5, off: [30, 75, 25], env: 0.6, cloud: 0.55, glow: 0.35, see: 0.8, rain: true },
};
let WX = { ...WEATHER.siang, wet: 0 };
const skyU = skyDome.material.uniforms, wxAmb = scene.children.find((o) => o.isAmbientLight);
skyU.top.value = SKY_TOP.clone(); skyU.bottom.value = SKY_BOTTOM.clone();   // the reflection map keeps the day colours
skyU.disc = { value: new T.Vector2(1, 1) };
skyDome.material.fragmentShader = 'uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec2 disc; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6, 0.0, 1.0); vec3 c = mix(bottom, top, pow(h, 0.8)); float s = max(dot(vP, sunDir), 0.0); c += vec3(1.0,0.92,0.78) * (pow(s, 900.0) * 2.2 * disc.x + pow(s, 10.0) * 0.22 * disc.y);'
  + ' if (disc.y < 0.2 && vP.y > 0.04) { vec3 q = floor(vP * 210.0); float n = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); c += vec3(0.85,0.9,1.0) * step(0.9975, n) * min(1.0, vP.y * 3.0) * 0.75; } gl_FragColor = vec4(c, 1.0); }';
skyDome.material.needsUpdate = true;
// numbers ready to use for each kind of sky; the sky shader writes screen colours directly, the day colours were tuned without that
const WXR = {};
for (const id in WEATHER) {
  const W0 = WEATHER[id], C = (h, conv) => { const c = new T.Color(h); return conv ? c.convertLinearToSRGB() : c; };
  WXR[id] = { ...W0, top: C(W0.top, id !== 'siang'), bottom: C(W0.bottom, id !== 'siang'), fog: C(W0.fog), sun: C(W0.sun), hs: C(W0.hs), hg: C(W0.hg), d0: W0.rain ? 0 : id === 'malam' ? 0.45 : 1, d1: W0.rain ? 0.3 : id === 'malam' ? 0.1 : 1, wet: W0.rain ? 1 : 0 };
}
WXR.basah = { ...WXR.hujan }; { const a = WXR.malam, b = WXR.basah; for (const k of ['top', 'bottom', 'fog', 'sun', 'hs', 'hg']) b[k] = a[k].clone().lerp(WXR.hujan[k], 0.12); Object.assign(b, { sunI: a.sunI * 0.7, hemi: a.hemi, amb: a.amb, off: a.off, env: a.env, cloud: 0.14, glow: a.glow, see: 0.65, dens: 2, d0: 0, d1: 0.1 }); }
const mixWX = (a, b, t) => { const o = { name: t < 0.5 ? a.name : b.name }; for (const k in a) { if (typeof a[k] === 'number') o[k] = lerp(a[k], b[k], t); else if (a[k] && a[k].isColor) o[k] = a[k].clone().lerp(b[k], t); } o.off = a.off.map((v, i) => lerp(v, b.off[i], t)); return o; };
let wxMats = null, wxMatT = 0;
function applySky(W0) {
  W0.rain = W0.wet > 0.45; WX = W0;
  skyU.top.value.copy(W0.top); skyU.bottom.value.copy(W0.bottom);
  SUN_OFF.set(...W0.off); skyU.sunDir.value.copy(SUN_OFF).normalize(); skyU.disc.value.set(W0.d0, W0.d1);
  scene.fog.color.copy(W0.fog); scene.background.copy(W0.fog);
  sun.color.copy(W0.sun); sun.intensity = W0.sunI;
  hemi.color.copy(W0.hs); hemi.groundColor.copy(W0.hg); hemi.intensity = W0.hemi; wxAmb.intensity = W0.amb;
  for (const c of clouds) c.material.color.setScalar(W0.cloud);
  // lit windows after sunset
  MAT.glass.emissive.set(0xffc878); MAT.glass.emissiveIntensity = W0.glow * 0.55;
  MAT.tower.emissive.set(0xffe2b0); MAT.tower.emissiveMap = TEX.tower; MAT.tower.emissiveIntensity = W0.glow * 0.5; apartmentGlow(W0.glow);
  // reflections follow the light outside (they show the day sky); the list of shiny materials is refreshed now and then
  if (!wxMats || performance.now() - wxMatT > 4000) { wxMatT = performance.now(); wxMats = new Set(); scene.traverse((o) => { for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) if (m.envMap) wxMats.add(m); }); }
  for (const m of wxMats) { if (m.userData.env0 === undefined) m.userData.env0 = m.envMapIntensity; m.envMapIntensity = m.userData.env0 * W0.env; }
  rain.visible = W0.rain;
  // a wet road shines a little
  MAT.road.roughness = lerp(0.95, 0.45, W0.wet); MAT.road.metalness = 0.15 * W0.wet;
}
function setWeather(id) { applySky(mixWX(WXR[id], WXR[id], 0)); }
function blendSky(a, b, t, wet) { let W0 = mixWX(WXR[a], WXR[b], clamp(t, 0, 1)); if (wet > 0.01) W0 = mixWX(W0, mixWX(WXR.hujan, WXR.basah, clamp((W0.glow - 0.4) / 0.7, 0, 1)), wet); applySky(W0); }
MAT.tower.emissiveMap = TEX.tower;   // set before the first shader is made, so evening needs no new one
// ---------- rain: streaks in a box that travels with the camera ----------
const RAIN_N = MOBILE ? 420 : 900, RAIN_R = 16, RAIN_H = 14;
const rain = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0xc9d6e0, transparent: true, opacity: 0.34, depthWrite: false }));
const rainP = new Float32Array(RAIN_N * 6), rainD = Array.from({ length: RAIN_N }, () => ({ x: rand(-RAIN_R, RAIN_R), y: rand(-RAIN_R, RAIN_R), h: rand(0, RAIN_H), v: rand(17, 23) }));
rain.geometry.setAttribute('position', new T.BufferAttribute(rainP, 3)); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
let rainSnd = null, rainRoof = 0;
function updateWeather(dt) {
  if (rain.visible) {
    const cx = camera.position.x, cy = camera.position.z, ch = camera.position.y;
    const wrap = (v, c) => c + ((((v - c) + RAIN_R) % (2 * RAIN_R)) + 2 * RAIN_R) % (2 * RAIN_R) - RAIN_R;
    // under a roof: no drops around you
    rainRoof -= dt;
    if (rainRoof <= 0) { rainRoof = 0.25; rain.userData.in = [3, 5.5, 8].some((h) => blocked3(cx, cy, ch + h)); }
    rain.material.opacity += ((rain.userData.in ? 0 : 0.34) - rain.material.opacity) * Math.min(1, dt * 6);
    rainD.forEach((d, i) => {
      d.h -= d.v * dt; if (d.h < 0) { d.h += RAIN_H; d.x = cx + rand(-RAIN_R, RAIN_R); d.y = cy + rand(-RAIN_R, RAIN_R); }
      d.x = wrap(d.x, cx); d.y = wrap(d.y, cy);
      const h = ch - RAIN_H * 0.45 + d.h, k = i * 6;
      rainP[k] = d.x; rainP[k + 1] = h; rainP[k + 2] = d.y; rainP[k + 3] = d.x + 0.05; rainP[k + 4] = h + 0.55; rainP[k + 5] = d.y + 0.02;
    });
    rain.geometry.attributes.position.needsUpdate = true;
  }
  const want = state === 'play' && WX.rain && actx && !muted && !matchPaused();
  if (want && !rainSnd) {
    const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.4; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(AOUT); s.start(); rainSnd = { s, f, g };
  }
  if (rainSnd) {
    rainSnd.g.gain.setTargetAtTime(want ? (rain.userData.in ? 0.035 : 0.075) : 0, actx.currentTime, 0.3);
    rainSnd.f.frequency.setTargetAtTime(rain.userData.in ? 700 : 2600, actx.currentTime, 0.3);
  }
}
