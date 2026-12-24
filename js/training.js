'use strict';
// ---------- shooting range (lobby > Latihan) ----------
// 90 seconds on a clear lane of the island: soldier-shaped targets stand at 12-110 m (some walk side to side),
// fall when hit hard enough and stand up again. Score = hits, kills, headshots and range. Ammo never runs out.
let training = null, lastTraining = false;
const TRAIN_TIME = 90;
const TRAIN_DIST = [12, 18, 26, 34, 44, 56, 70, 88, 110];

// clear shot from the lane start (eye height) to a target's chest, sampled every 0.5 m
function laneClear(L, d, side) {
  const ca = Math.cos(L.a), sa = Math.sin(L.a), tx = L.x + ca * d - sa * side, ty = L.y + sa * d + ca * side;
  if (!circleFree(tx, ty, 0.9)) return false;
  const eye = hAt(L.x, L.y) + 1.6, th = hAt(tx, ty) + 1.2, n = Math.ceil(Math.hypot(tx - L.x, ty - L.y) / 0.5);
  for (let k = 2; k < n; k++) {
    const f = k / n, px = L.x + (tx - L.x) * f, py = L.y + (ty - L.y) * f, ph = eye + (th - eye) * f;
    if (ph < hAt(px, py) + 0.15 || blocked3(px, py, ph) || blocked3(px, py, ph - 0.5)) return false;
  }
  return true;
}
// a side offset for a target at distance d with a clear shot (walking ones: their whole path)
function laneSide(L, d, walk) {
  for (let k = 0; k < 24; k++) {
    const side = (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 2 + d * 0.05);
    if (walk ? [-5, 0, 5].every((o) => laneClear(L, d, side + o)) : laneClear(L, d, side)) return side;
  }
  return null;
}
// find a lane: open, roughly level ground with a clear line of sight for ~115 m
function trainingLane() {
  // coarse test (level, open, no water, mostly clear) on many candidates, then the one where the most
  // target distances get a clear shot wins; stop early on a perfect lane
  let best = null, bestN = -1;
  for (let k = 0; k < 1500 && bestN < TRAIN_DIST.length; k++) {
    const x = rand(60, WORLD - 60), y = rand(60, WORLD - 60), a = rand(0, Math.PI * 2);
    const h0 = hAt(x, y);
    if (!circleFree(x, y, 2) || onRoad(x, y, 2) || inWater(x, y)) continue;
    let ok = true;
    for (let d = 6; d <= 112 && ok; d += 8) {
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, h = hAt(px, py);
      if (Math.abs(h - h0) > 6 || islandD(px, py) < 10 || inWater(px, py) || (k < 900 && onRoad(px, py, 2))) ok = false;
    }
    if (!ok) continue;
    const L = { x, y, a };
    let n = 0;
    for (let i = 0; i < TRAIN_DIST.length; i++) if (laneSide(L, TRAIN_DIST[i], i % 3 === 2) !== null) n++;
    if (n > bestN) { bestN = n; best = L; }
  }
  return best || { x: WORLD / 2 + 90, y: WORLD / 2 + 90, a: 0, fallback: true };
}

function startTraining() {
  MUSIC.stop();
  initAudio();
  if (actx && actx.state === 'suspended') actx.resume();
  if (isTouch) goLandscape();
  diff = Object.assign({}, DIFFS.normal, { bots: 0 });
  stopEngine(); endDrop();
  matchNo++;
  newWorld();
  spawnAll(playerName());
  initZone(); zone.r = zone.toR = zone.fromR = WORLD * 2;   // no zone on the range
  clearLoot();
  setWeather('siang');
  const L = trainingLane();
  player.x = L.x; player.y = L.y; player.angle = L.a; player.landT = 0;
  // loadout: rifle, sniper, pistol, 2x scope; ammo is topped up all the time
  player.weapons = [{ id: 'ar5', mag: WEAPONS.ar5.mag, auto: true }, { id: 'sr', mag: WEAPONS.sr.mag, auto: false }, { id: 'p9', mag: WEAPONS.p9.mag, auto: false }];
  player.slot = 0; player.scope = 2;
  for (const a in player.ammo) player.ammo[a] = 300;
  training = { t: TRAIN_TIME, score: 0, hits: 0, kills: 0, heads: 0, shots: 0, lane: L, targets: [], longest: 0 };
  lastTraining = true;
  const ca = Math.cos(L.a), sa = Math.sin(L.a);
  TRAIN_DIST.forEach((d, i) => {
    const walk = i % 3 === 2, side = laneSide(L, d, walk);
    if (side === null) return;   // no clear spot at this range on this lane
    const x = L.x + ca * d - sa * side, y = L.y + sa * d + ca * side;
    const e = makeEntity(x, y, 'Sasaran', Object.assign(botLook(), { uniform: 7 }), false);
    e.dummy = { d, side, ph: rand(0, 6.3), walk, spd: rand(0.6, 1.0), respawnT: 0 };
    e.angle = Math.atan2(L.y - y, L.x - x);
    entities.push(e); training.targets.push(e);
  });
  gameTime = 0; spectate = null; hitMarker = 0; playerRank = 0; pitch = -0.03; recoilKick = 0; dmgFlash = 0;
  adsToggle = adsHold = false; mapOpen = false; toggleBag(false); camSmooth.init = false; camSmooth.ai = false;
  touch.fire = touch.sprint = touch.ads = false; touch.move = touch.look = null; lookQ.x = lookQ.y = 0;
  warmShaders();
  document.querySelectorAll('#touchUI .t').forEach((x) => x.classList.remove('on'));
  state = 'play';
  $('#menu').classList.add('hidden'); $('#lobby').classList.add('hidden'); $('#end').classList.add('hidden');
  closeOptions();
  $('#touchUI').classList.toggle('hidden', !isTouch);
  $('#trainBox').classList.remove('hidden');
  updateTrainBox();
  announce('Latihan menembak: kenai sasaran sebanyak mungkin dalam 90 detik!');
  requestLock();
}

function updateTrainBox() {
  if (!training) return;
  const t = Math.max(0, Math.ceil(training.t));
  $('#trTime').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  $('#trTime').style.color = t <= 10 ? '#ff7a6b' : '';
  $('#trScore').textContent = training.score;
  $('#trHits').textContent = training.hits;
  $('#trAcc').textContent = training.shots ? Math.round(Math.min(1, training.hits / training.shots) * 100) + '%' : '-';
}

// per frame, from update()
function updateTraining(dt) {
  if (!training || state !== 'play') return;
  training.t -= dt;
  for (const a in player.ammo) if (player.ammo[a] < 120) player.ammo[a] = 300;
  const L = training.lane, ca = Math.cos(L.a), sa = Math.sin(L.a);
  for (const e of training.targets) {
    const D = e.dummy;
    if (e.alive) {
      if (D.walk) {
        D.ph += dt * D.spd;
        const s = D.side + Math.sin(D.ph) * 5;
        const nx = L.x + ca * D.d - sa * s, ny = L.y + sa * D.d + ca * s;
        e.moving = true; e.spd = Math.hypot(nx - e.x, ny - e.y) / Math.max(dt, 1e-3);
        e.x = nx; e.y = ny;
      }
      e.angle = Math.atan2(player.y - e.y, player.x - e.x);
      e.hitT = Math.max(0, e.hitT - dt);
    } else if ((D.respawnT -= dt) <= 0) {
      D.side = laneSide(L, D.d, D.walk) ?? D.side;
      e.x = L.x + ca * D.d - sa * D.side; e.y = L.y + sa * D.d + ca * D.side;
      e.alive = true; e.hp = 100; e.posture = 'stand'; e.deadT = 0; e.mesh.visible = true;
    }
  }
  if (Math.floor((training.t + dt) * 4) !== Math.floor(training.t * 4)) updateTrainBox();
  if (training.t <= 0) endTraining(false);
}

// damage() hands hits on targets here
function trainingHit(t, amount, src, head) {
  if (!t.alive || !training || src !== player) return;
  t.hp -= amount * (head ? 2 : 1); t.hitT = 0.12;
  training.hits++; if (head) training.heads++;
  const dist = Math.hypot(t.x - player.x, t.y - player.y);
  training.score += head ? 25 : 10;
  if (t.hp <= 0) {
    t.alive = false; t.hp = 0; t.posture = 'dead'; t.deadT = 0; t.dummy.respawnT = 2.2;
    const pts = 100 + Math.round(dist) + (head ? 50 : 0) + (t.dummy.walk ? 40 : 0);
    training.score += pts; training.kills++; training.longest = Math.max(training.longest, dist);
    announce(`${head ? 'Headshot! ' : ''}+${pts} · ${Math.round(dist)} m`);
    sfx('death', t.x, t.y);
  }
  updateTrainBox();
}

function endTraining(quit) {
  if (!training) return;
  const T0 = training; training = null;
  $('#trainBox').classList.add('hidden');
  stopEngine();
  if (quit) { enterLobby(); return; }
  state = 'won';
  if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  const best = T0.score > profile.trainBest;
  profile.trainBest = Math.max(profile.trainBest, T0.score); profile.trainRuns++;
  saveProfile();
  const coins = addCoins(Math.min(150, T0.score / 40));
  const acc = T0.shots ? Math.round(Math.min(1, T0.hits / T0.shots) * 100) : 0;
  $('#endTitle').textContent = best ? 'REKOR BARU!' : 'LATIHAN SELESAI';
  $('#endTitle').style.color = '#f2c14e';
  $('#endStats').innerHTML = `Skor <b>${T0.score}</b> · rekor ${profile.trainBest}` +
    `<div class="endGrid"><div><b>${T0.kills}</b><span>Jatuh</span></div><div><b>${T0.heads}</b><span>Headshot</span></div><div><b>${acc}%</b><span>Akurasi</span></div><div><b>${Math.round(T0.longest)} m</b><span>Terjauh</span></div></div>` +
    `<div class="endXp">+${coins} koin</div>`;
  $('#againBtn').textContent = 'LATIHAN LAGI';
  $('#touchUI').classList.add('hidden');
  $('#end').classList.remove('hidden');
}

// count the player's shots for the accuracy figure
{
  const shoot0 = tryShoot;
  tryShoot = function (e) {
    const r = shoot0.apply(this, arguments);
    if (r && training && e === player) training.shots++;
    return r;
  };
}
$('#lbTrain').addEventListener('click', () => playTraining());
