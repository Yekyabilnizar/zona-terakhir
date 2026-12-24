'use strict';
// ---------- waktu dan cuaca: siang, senja, malam, hujan (diacak tiap pertandingan, atau tetap siang lewat Opsi) ----------
// top/bottom = sky, sun = colour/strength, off = where the light comes from, see = how far bots notice people
const WEATHER = {
  siang: { name: 'Siang cerah', w: 45, top: 0x6a95c4, bottom: 0xdfe7ea, fog: 0xd3dde2, dens: 1, sun: 0xffe9cf, sunI: 2.25, hemi: 1.25, hs: 0xd9e6ef, hg: 0x77735a, amb: 0.3, off: [55, 60, 38], env: 1, cloud: 1, glow: 0, see: 1 },
  senja: { name: 'Senja', w: 25, top: 0x41598f, bottom: 0xf2b78c, fog: 0xe0b093, dens: 1.15, sun: 0xffa866, sunI: 2.1, hemi: 1.25, hs: 0xd8c0cc, hg: 0x6d5a4c, amb: 0.28, off: [78, 34, 30], env: 0.7, cloud: 0.85, glow: 0.55, see: 0.95 },
  malam: { name: 'Malam', w: 12, top: 0x0d1a3a, bottom: 0x3a5480, fog: 0x33496e, dens: 1.35, sun: 0x9dbcf2, sunI: 1.35, hemi: 1.35, hs: 0x8fabde, hg: 0x3a4456, amb: 0.5, off: [-40, 70, 35], env: 0.22, cloud: 0.18, glow: 1.15, see: 0.75 },
  hujan: { name: 'Hujan', w: 18, top: 0x6d7a86, bottom: 0xb4bec4, fog: 0xa8b3ba, dens: 2.1, sun: 0xdbe3ea, sunI: 1.1, hemi: 1.75, hs: 0xc3ced6, hg: 0x74776a, amb: 0.5, off: [30, 75, 25], env: 0.6, cloud: 0.55, glow: 0.35, see: 0.8, rain: true },
};
let WX = WEATHER.siang;
const skyU = skyDome.material.uniforms, wxAmb = scene.children.find((o) => o.isAmbientLight);
skyU.top.value = SKY_TOP.clone(); skyU.bottom.value = SKY_BOTTOM.clone();   // the reflection map keeps the day colours
skyU.disc = { value: new T.Vector2(1, 1) };
skyDome.material.fragmentShader = 'uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec2 disc; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6, 0.0, 1.0); vec3 c = mix(bottom, top, pow(h, 0.8)); float s = max(dot(vP, sunDir), 0.0); c += vec3(1.0,0.92,0.78) * (pow(s, 900.0) * 2.2 * disc.x + pow(s, 10.0) * 0.22 * disc.y);'
  + ' if (disc.y < 0.2 && vP.y > 0.04) { vec3 q = floor(vP * 210.0); float n = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); c += vec3(0.85,0.9,1.0) * step(0.9975, n) * min(1.0, vP.y * 3.0) * 0.75; } gl_FragColor = vec4(c, 1.0); }';
skyDome.material.needsUpdate = true;
function pickWeather() { return opts.wx === 'siang' ? 'siang' : weighted(Object.fromEntries(Object.entries(WEATHER).map(([k, v]) => [k, v.w]))); }
function setWeather(id) {
  WX = WEATHER[id];
  skyU.top.value.set(WX.top); skyU.bottom.value.set(WX.bottom);
  if (id !== 'siang') { skyU.top.value.convertLinearToSRGB(); skyU.bottom.value.convertLinearToSRGB(); }   // the sky shader writes screen colours directly; the day colours were tuned without this
  SUN_OFF.set(...WX.off); skyU.sunDir.value.copy(SUN_OFF).normalize();
  skyU.disc.value.set(WX.rain ? 0 : id === 'malam' ? 0.45 : 1, WX.rain ? 0.3 : id === 'malam' ? 0.1 : 1);
  scene.fog.color.set(WX.fog); scene.background.set(WX.fog);
  sun.color.set(WX.sun); sun.intensity = WX.sunI;
  hemi.color.set(WX.hs); hemi.groundColor.set(WX.hg); hemi.intensity = WX.hemi; wxAmb.intensity = WX.amb;
  for (const c of clouds) c.material.color.setScalar(WX.cloud);
  // lit windows after sunset
  MAT.glass.emissive.set(0xffc878); MAT.glass.emissiveIntensity = WX.glow * 0.55;
  MAT.tower.emissive.set(0xffe2b0); MAT.tower.emissiveMap = TEX.tower; MAT.tower.emissiveIntensity = WX.glow * 0.5;
  // reflections follow the light outside (they show the day sky)
  const seen = new Set();
  scene.traverse((o) => {
    for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
      if (seen.has(m) || !m.envMap) continue; seen.add(m);
      if (m.userData.env0 === undefined) m.userData.env0 = m.envMapIntensity;
      m.envMapIntensity = m.userData.env0 * WX.env;
    }
  });
  rain.visible = !!WX.rain;
  // a wet road shines a little
  MAT.road.roughness = WX.rain ? 0.45 : 0.95; MAT.road.metalness = WX.rain ? 0.15 : 0;
}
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
