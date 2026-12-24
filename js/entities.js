'use strict';
// ---------- pemain & bot ----------

function makeEntity(x, y, name, look, isPlayer) {
  const e = {
    x, y, r: 0.42, jy: 0, jv: 0, hp: 100, boost: 0,
    ammo: { '9mm': 0, '556': 0, '762': 0, '12g': 0, '300': 0 },
    heals: { bandage: 0, fak: 0, medkit: 0, drink: 0 },
    nades: { frag: 0, smoke: 0 }, atts: { supp: 0, grip: 0, mag: 0 },
    helmet: 0, helmetDur: 0, vest: 0, vestDur: 0, scope: 0,
    weapons: [null, null, null], slot: -1, posture: 'stand',
    stamina: 100, sprinting: false, wantSprint: false, ads: false,
    angle: rand(-Math.PI, Math.PI), pitch: 0, cool: 0, reloadT: 0, healT: 0, healId: null, hitT: 0, punchT: 0,
    name, isPlayer, alive: true, kills: 0, moving: false, inBush: false, deadT: 0, walkPh: 0, vx: 0, vy: 0,
    vehicle: null, lastAttacker: null, drop: null, heads: 0, healsUsed: 0, driveDist: 0, lootCount: 0, landT: 0,
    target: null, react: 0, thinkT: rand(0, 0.3), wander: null, wanderT: 0, strafe: 1, strafeT: 0, postureT: 0,
    lootGoal: null, alert: null, alertT: 0, stuckT: 0, unstickT: 0, unstickAng: 0, lastX: x, lastY: y, aimNoise: 0, aimNoiseP: 0, aimNoiseT: 0,
  };
  e.mesh = buildHuman(look);
  scene.add(e.mesh);
  return e;
}
const curWeapon = (e) => (e.slot >= 0 ? e.weapons[e.slot] : null);

// take a character out of a scene and free its bones and its own materials (the body, gear and gun shapes are shared)
function dropBody(mesh, from) {
  from.remove(mesh);
  mesh.traverse((o) => { if (o.isSkinnedMesh) { if (o.skeleton) o.skeleton.dispose(); o.material.dispose(); } });
}
function spawnAll(name) {
  if (entities) for (const e of entities) dropBody(e.mesh, scene);
  entities = [];
  const pts = [];
  const total = diff.bots + 1;
  let tries = 0;
  while (pts.length < total && tries++ < 10000) {
    const x = rand(10, WORLD - 10), y = rand(10, WORLD - 10);
    if (!circleFree(x, y, 1)) continue;
    if (pts.some((p) => d2(p.x, p.y, x, y) < 26 * 26)) continue;
    pts.push({ x, y });
  }
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  pts.forEach((p, i) => {
    if (i === 0) entities.push(player = makeEntity(p.x, p.y, name, playerLook(), true));
    else entities.push(makeEntity(p.x, p.y, names[(i - 1) % names.length] + randi(1, 99), botLook(), false));
  });
}

// ---------- zone ----------
function initZone() {
  zone = { x: WORLD / 2, y: WORLD / 2, r: WORLD * 0.72, phase: 0, stage: 'wait', t: PHASES[0].wait, dmg: 0.6, fromX: 0, fromY: 0, fromR: 0, toX: 0, toY: 0, toR: 0 };
  setupNextZone();
}
function setupNextZone() {
  const P = PHASES[zone.phase];
  const toR = zone.phase === 0 ? WORLD * 0.36 : zone.r * P.f;
  const off = Math.random() * Math.max(0, zone.r - toR) * 0.8;
  const a = rand(0, Math.PI * 2);
  zone.toR = toR;
  zone.toX = clamp(zone.x + Math.cos(a) * off, toR * 0.5 + 15, WORLD - toR * 0.5 - 15);
  zone.toY = clamp(zone.y + Math.sin(a) * off, toR * 0.5 + 15, WORLD - toR * 0.5 - 15);
  // keep most of the next circle on land
  for (let k = 0; k < 30 && islandD(zone.toX, zone.toY) < toR * 0.6 + 10; k++) { zone.toX += (WORLD / 2 - zone.toX) * 0.1; zone.toY += (WORLD / 2 - zone.toY) * 0.1; }
  if (!training) navGoal(zone.toX, zone.toY, toR);
}
function updateZone(dt) {
  if (zone.stage === 'done') return;
  zone.t -= dt;
  const P = PHASES[zone.phase];
  if (zone.stage === 'wait' && zone.t <= 0) {
    zone.stage = 'shrink'; zone.t = P.shrink;
    zone.fromX = zone.x; zone.fromY = zone.y; zone.fromR = zone.r;
    zone.dmg = P.dmg;
    announce('Zona mulai menyusut!');
  } else if (zone.stage === 'shrink') {
    const p = clamp(1 - zone.t / P.shrink, 0, 1);
    zone.x = zone.fromX + (zone.toX - zone.fromX) * p;
    zone.y = zone.fromY + (zone.toY - zone.fromY) * p;
    zone.r = zone.fromR + (zone.toR - zone.fromR) * p;
    if (zone.t <= 0) {
      zone.phase++;
      if (zone.phase >= PHASES.length) { zone.stage = 'done'; zone.dmg = PHASES[PHASES.length - 1].dmg; return; }
      zone.stage = 'wait'; zone.t = PHASES[zone.phase].wait;
      setupNextZone();
      if (zone.phase >= 1) announce('Zona berikutnya ditandai di peta');
    }
  }
}
const outsideZone = (e) => d2(e.x, e.y, zone.x, zone.y) > zone.r * zone.r;
function outsideZoneAt(x, y, margin) { return d2(x, y, zone.x, zone.y) > (zone.r + margin) * (zone.r + margin); }

// ---------- hitboxes ----------
function bodyTop(e) { return e.posture === 'crouch' ? 1.3 : e.posture === 'prone' ? 0.45 : e.posture === 'sit' ? 1.45 : 1.8; }
function eyeH(e) { return e.posture === 'crouch' ? 1.12 : e.posture === 'prone' ? 0.38 : 1.62; }
// returns 0 = miss, 1 = body, 2 = head
function hitTest(e, x, y, h) {
  const hh = h - gH(e) - (e.vehicle ? 0.1 : 0);
  if (e.posture === 'prone') {
    if (hh < 0 || hh > 0.5) return 0;
    const fx = Math.cos(e.angle), fy = Math.sin(e.angle);
    const dx = x - e.x, dy = y - e.y;
    const along = dx * fx + dy * fy, side = -dx * fy + dy * fx;
    if (along < -0.95 || along > 0.95 || Math.abs(side) > 0.3) return 0;
    return along > 0.62 ? 2 : 1;
  }
  const top = bodyTop(e);
  if (hh < 0 || hh > top) return 0;
  if (d2(x, y, e.x, e.y) > 0.36 * 0.36) return 0;
  return hh > top - 0.3 ? 2 : 1;
}

// ---------- combat ----------
function muzzle(e) {
  const fx = Math.cos(e.angle), fy = Math.sin(e.angle);
  const w = curWeapon(e);
  const len = w ? (w.id === 'p9' ? 0.55 : 1.0) : 0.5;
  const h = e.posture === 'prone' ? 0.3 : e.posture === 'crouch' ? 1.0 : 1.38;
  return { x: e.x + fx * len - fy * 0.12, y: e.y + fy * len + fx * 0.12, h: gH(e) + h };
}
function canShoot(e) {
  const w = curWeapon(e);
  return w && e.reloadT <= 0 && e.healT <= 0 && e.cool <= 0 && !e.vehicle && !e.seat;
}
// shoot toward a 3D point (tx, ty, th)
function tryShoot(e, tx, ty, th) {
  const w = curWeapon(e);
  if (!w || e.reloadT > 0 || e.healT > 0 || e.cool > 0 || e.vehicle || e.seat) return false;
  if (w.mag <= 0) { startReload(e); return false; }
  const D = WEAPONS[w.id];
  e.cool = D.rate;
  e.sprinting = false;
  w.mag--;
  const m = muzzle(e);
  if (blocked3(m.x, m.y, m.h)) { m.x = e.x; m.y = e.y; }
  const dx = tx - m.x, dy = ty - m.y, dh = th - m.h;
  const yaw = Math.atan2(dy, dx), horiz = Math.hypot(dx, dy), pit = Math.atan2(dh, horiz);
  const post = e.posture === 'prone' ? 0.45 : e.posture === 'crouch' ? 0.75 : 1;
  const acc = (e.ads ? 0.3 : 1) * (e.moving ? 1.7 : 1) * ((e.air || 0) > 0.05 ? 3 : 1) * post * (D.kind === 'shotgun' ? 1 : 1);
  const sp0 = D.speed, steady = e.atts.grip ? 0.82 : 1;
  for (let i = 0; i < D.pellets; i++) {
    const a = yaw + (Math.random() + Math.random() - 1) * D.spread * steady * (D.kind === 'shotgun' ? 1 : acc);
    const p = pit + (Math.random() + Math.random() - 1) * D.spread * steady * (D.kind === 'shotgun' ? 1 : acc);
    const sp = sp0 * rand(0.97, 1.03);
    bullets.push({ x: m.x, y: m.y, h: m.h, vx: Math.cos(a) * Math.cos(p) * sp, vy: Math.sin(a) * Math.cos(p) * sp, vh: Math.sin(p) * sp,
      dmg: D.dmg, owner: e, life: D.range / sp0 * 1.4, sx: m.x, sy: m.y, sh: m.h, dist: 0, range: D.range });
  }
  e.kickAt = gameTime; e.kickAmp = D.kind === 'shotgun' || D.kind === 'sniper' ? 1.0 : D.kind === 'dmr' ? 0.8 : D.kind === 'pistol' ? 0.7 : 0.5;
  if (!(e.isPlayer && fpMode)) { addSpark(m.x, m.y, m.h, 1, 0.85, 0.45, 3, 0.06); flash(m.x, m.h, m.y); }
  ejectShell(e, D);
  sfx('shot', e.x, e.y, w.id, e.atts.supp);
  if (!e.atts.supp || (player && d2(e.x, e.y, player.x, player.y) < 45 * 45)) addShotPing(e, w.id);   // a silenced shot only shows up close
  botsHear(e, e.atts.supp ? 22 : 0);
  if (e.isPlayer) {
    buzz(D.kind === 'shotgun' || D.kind === 'sniper' ? 22 : 8, 90);
    addRecoil(D.recoil * (e.ads ? 0.7 : 1) * post * (e.atts.grip ? 0.72 : 1));
  }
  if (w.mag <= 0 && e.ammo[D.ammo] > 0) startReload(e);
  return true;
}
function punch(e) {
  if (e.cool > 0 || e.healT > 0 || e.vehicle) return;
  e.cool = 0.55; e.punchT = 0.25;
  const fx = Math.cos(e.angle), fy = Math.sin(e.angle);
  for (const t of entities) {
    if (!t.alive || t === e || t.vehicle) continue;
    const dx = t.x - e.x, dy = t.y - e.y, d = Math.hypot(dx, dy);
    if (d < 1.3 && (dx * fx + dy * fy) / (d || 1) > 0.6) { damage(t, 11, e, false); sfx('hit', t.x, t.y); if (e.isPlayer) hitMarker = 0.15; break; }
  }
}
function startReload(e) {
  const w = curWeapon(e);
  if (!w || e.reloadT > 0 || e.healT > 0) return;
  const D = WEAPONS[w.id];
  if (w.mag >= magOf(e, D) || e.ammo[D.ammo] <= 0) return;
  e.reloadT = D.reload;
  if (e.isPlayer) sfx('reload', undefined, undefined, w.id);
}
function canHeal(e, id) {
  const H = HEALS[id];
  if (!H || e.heals[id] <= 0 || e.healT > 0 || e.vehicle && e.vehicle.driver === e && Math.abs(e.vehicle.speed) > 1) return false;
  if (id === 'drink') return e.boost < 95;
  return e.hp < H.cap;
}
function startHeal(e, id) {
  if (!canHeal(e, id)) return false;
  e.reloadT = 0; e.healT = HEALS[id].time; e.healId = id; e.ads = false;
  return true;
}
function bestHeal(e) {
  if (e.hp < 60 && e.heals.medkit) return 'medkit';
  if (e.hp < 70 && e.heals.fak) return 'fak';
  if (e.hp < 75 && e.heals.bandage) return 'bandage';
  if (e.boost < 60 && e.heals.drink) return 'drink';
  if (e.hp < 100 && e.heals.medkit) return 'medkit';
  return null;
}
function switchSlot(e, s) {
  if (s === e.slot) return;
  if (s >= 0 && !e.weapons[s]) return;
  e.slot = s; e.reloadT = 0; e.cool = Math.max(e.cool, 0.35);
}
function damage(t, amount, src, head) {
  if (!t.alive) return;
  if (t.dummy) { trainingHit(t, amount, src, head); return; }
  if (t.isPlayer && src && !src.isPlayer && diff) amount *= diff.dmgMul || 1;
  if (head) {
    amount *= 2.0;
    if (t.helmet > 0) { const ab = amount * ARMOR_RED[t.helmet]; t.helmetDur -= ab; amount -= ab; if (t.helmetDur <= 0) t.helmet = 0; }
  } else if (src && t.vest > 0) {
    const ab = amount * ARMOR_RED[t.vest]; t.vestDur -= ab; amount -= ab; if (t.vestDur <= 0) t.vest = 0;
  }
  t.hp -= amount;
  t.hitT = 0.12;
  if (src && src !== t) { t.alert = src; t.alertT = 5; t.lastAttacker = src; }
  if (t.isPlayer && src) { sfx('hurt'); camShake = Math.min(0.08, camShake + 0.03); dmgFlash = 0.4; dmgDir = Math.atan2(src.y - t.y, src.x - t.x); buzz(35, 120); }
  if (t.healT > 0 && src) { t.healT = 0; }
  if (t.hp <= 0) kill(t, src, head);
}
let dmgFlash = 0, dmgDir = 0;
// the result screen comes a moment later; by then the player may already be in another match
function endSoon(win, ms) { const n = matchNo; setTimeout(() => { if (n === matchNo) showEnd(win); }, ms); }
function kill(t, src, head) {
  if (t.vehicle) exitVehicle(t, true);
  t.zip = null;
  if (t.drop === 'chute') { t.drop = 'fall'; releaseChute(t); }
  t.alive = false; t.hp = 0; t.deadT = 0; t.posture = 'dead';
  const aliveNow = entities.filter((e) => e.alive).length;
  if (t.isPlayer) playerRank = aliveNow + 1;
  // loot crate with everything they carried
  const drop = (o) => addLoot(Object.assign({ x: t.x + rand(-1.1, 1.1), y: t.y + rand(-1.1, 1.1) }, o));
  for (const w of t.weapons) if (w) drop({ type: 'weapon', id: w.id, mag: w.mag });
  for (const a in t.ammo) if (t.ammo[a] > 0) drop({ type: 'ammo', ammo: a, amount: t.ammo[a] });
  for (const h in t.heals) for (let i = 0; i < t.heals[h]; i++) drop({ type: 'heal', id: h, amount: 1 });
  if (t.helmet) drop({ type: 'helmet', level: t.helmet });
  if (t.vest) drop({ type: 'vest', level: t.vest });
  if (t.scope) drop({ type: 'scope', level: t.scope });
  for (const n in t.nades) { if (t.nades[n]) drop({ type: 'nade', id: n, amount: t.nades[n] }); t.nades[n] = 0; }
  for (const a in t.atts) { if (t.atts[a]) drop({ type: 'att', id: a }); t.atts[a] = 0; }
  t.weapons = [null, null, null]; t.slot = -1; t.scope = 0; t.helmet = 0; t.vest = 0;
  for (const a in t.ammo) t.ammo[a] = 0;
  for (const h in t.heals) t.heals[h] = 0;
  let msg;
  const killer = src && src !== t ? src : null;
  if (killer && head) killer.heads++;
  if (killer && killer.isPlayer) playerKilledSomeone();
  if (killer) { killer.kills++; msg = `${killer.name} ⟶ ${t.name}${head ? ' (headshot)' : ''}`; }
  else if (t.lastAttacker && t.lastAttacker !== t) msg = `${t.name} tumbang`;
  else msg = `${t.name} tumbang di luar zona`;
  feed.unshift({ text: msg, t: 6, mine: (killer && killer.isPlayer) || t.isPlayer });
  if (feed.length > 6) feed.pop();
  sfx('death', t.x, t.y);
  if (killer && killer.isPlayer) buzz([25, 40, 25]);
  if (killer && killer.isPlayer) announce(head ? `Headshot! ${killer.kills} eliminasi` : `${killer.kills} eliminasi`);
  if (t.isPlayer) {
    spectate = killer && killer.alive ? killer : null;
    endSoon(false, 1800);
  } else if (aliveNow === 1 && player.alive) endSoon(true, 1200);
}

// ---------- loot pickup ----------
function lootWanted(e, l) {
  if (l.cool > 0) return false;
  if (l.type === 'ammo') return e.ammo[l.ammo] < 300;
  if (l.type === 'heal') return e.heals[l.id] < (l.id === 'medkit' ? 2 : l.id === 'fak' ? 5 : 10);
  if (l.type === 'helmet') return l.level > e.helmet || (l.level === e.helmet && e.helmetDur < ARMOR_DUR[e.helmet] * 0.6);
  if (l.type === 'vest') return l.level > e.vest || (l.level === e.vest && e.vestDur < ARMOR_DUR[e.vest] * 0.6);
  if (l.type === 'scope') return l.level > e.scope;
  if (l.type === 'nade') return e.nades[l.id] < NADES[l.id].max;
  if (l.type === 'att') return !e.atts[l.id];
  return false;
}
function takeLoot(e, i) {
  const l = loot[i];
  if (e.isPlayer) e.lootCount++;
  if (l.type === 'ammo') {
    const take = Math.min(l.amount, 300 - e.ammo[l.ammo]);
    e.ammo[l.ammo] += take; l.amount -= take;
    if (l.amount <= 0) removeLootAt(i);
  } else if (l.type === 'heal') { e.heals[l.id]++; removeLootAt(i); }
  else if (l.type === 'nade') {
    const take = Math.min(l.amount, NADES[l.id].max - e.nades[l.id]);
    e.nades[l.id] += take; l.amount -= take;
    if (l.amount <= 0) removeLootAt(i);
  } else if (l.type === 'att') {
    if (!e.atts[l.id]) { e.atts[l.id] = 1; removeLootAt(i); if (e.isPlayer) announce(`${ATTS[l.id].name} terpasang: ${ATTS[l.id].txt}`); }
  }
  else if (l.type === 'helmet' || l.type === 'vest') {
    const old = e[l.type];
    const oldDur = e[l.type + 'Dur'];
    e[l.type] = l.level; e[l.type + 'Dur'] = ARMOR_DUR[l.level];
    removeLootAt(i);
    if (old && oldDur > 20) addLoot({ x: e.x + rand(-0.5, 0.5), y: e.y + rand(-0.5, 0.5), type: l.type, level: old, cool: 3 });
  } else if (l.type === 'scope') {
    const old = e.scope;
    e.scope = l.level; removeLootAt(i);
    if (old) addLoot({ x: e.x + rand(-0.5, 0.5), y: e.y + rand(-0.5, 0.5), type: 'scope', level: old, cool: 3 });
    if (e.isPlayer) announce(`${SCOPES[e.scope]} terpasang`);
  } else if (l.type === 'weapon') {
    const D = WEAPONS[l.id];
    let slot;
    if (D.slot === 2) slot = 2;
    else if (!e.weapons[0]) slot = 0;
    else if (!e.weapons[1]) slot = 1;
    else slot = e.slot === 0 || e.slot === 1 ? e.slot : 0;
    const old = e.weapons[slot];
    e.weapons[slot] = { id: l.id, mag: l.mag || 0, auto: D.auto };
    removeLootAt(i);
    if (old) addLoot({ x: e.x + rand(-0.5, 0.5), y: e.y + rand(-0.5, 0.5), type: 'weapon', id: old.id, mag: old.mag, cool: 3 });
    if (e.slot < 0 || !e.weapons[e.slot] || !old && e.slot === 2 && slot !== 2) e.slot = slot;
    if (old && e.slot === slot) e.reloadT = 0;
  }
  if (e.isPlayer) sfx('pick');
}
// automatic pickup of ammo / heals / better armor & scopes, and weapons into empty slots
function pickupAuto(e) {
  for (let i = loot.length - 1; i >= 0; i--) {
    const l = loot[i];
    if (d2(e.x, e.y, l.x, l.y) > 1.3 * 1.3) continue;
    if (l.type === 'weapon') {
      if (l.cool > 0) continue;
      const D = WEAPONS[l.id];
      const empty = D.slot === 2 ? !e.weapons[2] : (!e.weapons[0] || !e.weapons[1]);
      const botWants = !e.isPlayer && D.slot !== 2 && e.weapons[0] && e.weapons[1] && D.tier > Math.min(WEAPONS[e.weapons[0].id].tier, WEAPONS[e.weapons[1].id].tier);
      if (empty) takeLoot(e, i);
      else if (botWants) { e.slot = WEAPONS[e.weapons[0].id].tier <= WEAPONS[e.weapons[1].id].tier ? 0 : 1; takeLoot(e, i); }
    } else if (lootWanted(e, l)) takeLoot(e, i);
  }
}
function nearbyLoot(e, r) {
  const out = [];
  for (let i = 0; i < loot.length; i++) {
    const l = loot[i];
    const d = d2(e.x, e.y, l.x, l.y);
    if (d < r * r) out.push({ l, d });
  }
  out.sort((a, b) => a.d - b.d);
  return out.map((o) => o.l);
}
function playerTake(l) {
  const i = loot.indexOf(l);
  if (i < 0 || !player.alive || d2(player.x, player.y, l.x, l.y) > 2.6 * 2.6) return;
  takeLoot(player, i);
}

// ---------- movement ----------
function collideRect(e, o) {
  const cx = clamp(e.x, o.x, o.x + o.w), cy = clamp(e.y, o.y, o.y + o.h);
  const dx = e.x - cx, dy = e.y - cy, dd = dx * dx + dy * dy;
  if (dd < e.r * e.r) {
    if (dd > 1e-6) { const d = Math.sqrt(dd); e.x = cx + (dx / d) * e.r; e.y = cy + (dy / d) * e.r; }
    else {
      const l = e.x - o.x, r = o.x + o.w - e.x, t = e.y - o.y, b = o.y + o.h - e.y, m = Math.min(l, r, t, b);
      if (m === l) e.x = o.x - e.r; else if (m === r) e.x = o.x + o.w + e.r; else if (m === t) e.y = o.y - e.r; else e.y = o.y + o.h + e.r;
    }
  }
}
function collide(e) {
  e.x = clamp(e.x, e.r, WORLD - e.r);
  e.y = clamp(e.y, e.r, WORLD - e.r);
  keepOnIsland(e, -1);
  for (const o of cellAt(e.x, e.y)) {
    if (!overlapsBody(e, o)) continue;
    if (o.kind === 'circle') {
      const dx = e.x - o.x, dy = e.y - o.y, m = e.r + o.r, dd = dx * dx + dy * dy;
      if (dd < m * m) { if (dd > 1e-6) { const d = Math.sqrt(dd); e.x = o.x + (dx / d) * m; e.y = o.y + (dy / d) * m; } else e.x = o.x + m; }
    } else collideRect(e, o);
  }
  for (const c of cars) { const ch = hC(c, c.x, c.y), f = gH(e); if (f - ch < 1.4 && ch - f < 1.6) collideWithCar(e, c); }
  collideElevated(e);
}
function move(e, mx, my, dt) {
  if (e.zip) { updateZip(e, dt); return; }
  let len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; len = 1; }
  const wants = len > 0.1;
  const canRun = e.posture === 'stand' && !e.ads && e.healT <= 0 && e.stamina > 0 && !(!e.sprinting && e.stamina < 15);
  e.sprinting = e.wantSprint && wants && canRun;
  if (e.sprinting) e.stamina = Math.max(0, e.stamina - 12 * dt);
  else e.stamina = Math.min(100, e.stamina + (wants ? 8 : 15) * dt);
  const postureMul = e.posture === 'crouch' ? 0.6 : e.posture === 'prone' ? 0.22 : 1;
  const boostMul = e.boost > 60 ? 1.06 : 1;
  const wade = !e.vehicle && inWater(e.x, e.y) && (e.air || 0) < 0.3 ? 0.68 : 1;
  const speed = 4.7 * wade * postureMul * boostMul * (e.healT > 0 ? 0.4 : 1) * (e.reloadT > 0 ? 0.85 : 1) * (e.sprinting ? 1.45 : 1) * (e.ads ? 0.55 : 1);
  // smooth acceleration instead of instant start/stop
  // hills: slower uphill, slightly faster downhill
  let slopeMul = 1;
  if (wants && !e.vehicle) {
    const sl = slopeAlong(e.x, e.y, mx / Math.max(len, 0.01), my / Math.max(len, 0.01));
    slopeMul = sl > 0 ? 1 - Math.min(0.5, sl * 1.1) : 1 + Math.min(0.12, -sl * 0.35);
  }
  const tvx = mx * speed * slopeMul, tvy = my * speed * slopeMul;
  const acc = Math.min(1, dt * (wants ? 8 : 11) * ((e.air || 0) > 0.05 ? 0.25 : 1));
  e.mvx = (e.mvx || 0) + (tvx - (e.mvx || 0)) * acc;
  e.mvy = (e.mvy || 0) + (tvy - (e.mvy || 0)) * acc;
  const ox = e.x, oy = e.y;
  e.x += e.mvx * dt;
  e.y += e.mvy * dt;
  collide(e);
  e.vx = (e.x - ox) / dt; e.vy = (e.y - oy) / dt;
  e.spd = Math.hypot(e.vx, e.vy);
  e.moving = e.spd > 0.4;
  if (e.moving) {
    const before = Math.floor(e.walkPh / Math.PI);
    e.walkPh += dt * e.spd * (e.posture === 'prone' ? 2.2 : e.posture === 'crouch' ? 2.6 : 1.85);
    if (Math.floor(e.walkPh / Math.PI) !== before && !((e.air || 0) > 0.05)) footstep(e);
  }
  // turn rate (for leaning)
  const da = angDiff(e.prevAngle === undefined ? e.angle : e.prevAngle, e.angle);
  e.turnRate = lerp(e.turnRate || 0, da / dt, Math.min(1, dt * 8));
  e.prevAngle = e.angle;
  verticalMove(e, dt);
}
function jump(e) {
  if (e.vehicle) return;
  if (e.zip) { stopZip(e); return; }
  if (e.posture !== 'stand') { setPosture(e, 'stand'); return; }
  if ((e.air || 0) > 0.05 || e.jv !== 0 || e.healT > 0) return;
  // vault: climb onto a ledge up to ~2 m high right in front
  const feet = gH(e), fx = Math.cos(e.angle), fy = Math.sin(e.angle);
  let ledge = 0, px = 0, py = 0;
  for (const d of [0.3, 0.6, 0.9]) {
    px = e.x + fx * (e.r + d); py = e.y + fy * (e.r + d);
    ledge = supportTop(px, py, feet + 2.1) - feet;
    if (ledge > STEP_UP) break;
  }
  if (ledge > STEP_UP && ledge <= 2.1 && !blocked3(px, py, feet + ledge + 0.9)) {
    e.jv = Math.sqrt(40 * (ledge + 0.35)); e.mvx = (e.mvx || 0) + fx * 1.5; e.mvy = (e.mvy || 0) + fy * 1.5;
  } else e.jv = 5.6;
  e.jy += 0.001;
}
function setPosture(e, p) {
  if (e.vehicle || e.posture === p) return;
  if (p === 'stand' && blocked3(e.x, e.y, gH(e) + 1.7)) return;
  e.posture = p;
}

function updateEntity(e, dt) {
  e.cool -= dt; e.hitT -= dt; e.punchT -= dt;
  if (e.reloadT > 0) {
    e.reloadT -= dt;
    if (e.reloadT <= 0) {
      const w = curWeapon(e);
      if (w) { const D = WEAPONS[w.id]; const take = Math.min(Math.max(0, magOf(e, D) - w.mag), e.ammo[D.ammo]); w.mag += take; e.ammo[D.ammo] -= take; }
      e.reloadT = 0;
    }
  }
  if (e.healT > 0) {
    e.healT -= dt;
    if (e.healT <= 0) {
      const H = HEALS[e.healId];
      e.healT = 0;
      if (e.heals[e.healId] > 0) {
        e.heals[e.healId]--;
        if (H.boost) e.boost = Math.min(100, e.boost + H.boost);
        else e.hp = Math.max(e.hp, Math.min(H.cap, e.hp + H.add));
        if (e.isPlayer) { sfx('pick'); e.healsUsed++; }
      }
    }
  }
  if (e.boost > 0) {
    e.boost = Math.max(0, e.boost - dt * 1.2);
    if (e.hp < 100) e.hp = Math.min(100, e.hp + dt * (e.boost > 60 ? 1.2 : e.boost > 20 ? 0.6 : 0.25));
  }
  if (outsideZone(e)) damage(e, zone.dmg * dt, null);
  e.inBush = false;
  if (!e.vehicle) {
    for (const b of bushes) if (d2(e.x, e.y, b.x, b.y) < b.r * b.r) { e.inBush = true; break; }
    // bots look at the ground around them eight times a second, the player every frame
    if (e.alive && (e.isPlayer || (e.pickT = (e.pickT || Math.random() * 0.12) - dt) <= 0)) { e.pickT = 0.12; pickupAuto(e); }
  }
}

// ---------- bot AI ----------
// a shot nearby: bots that aren't busy turn to it, and look a bit further than usual in that direction for a few seconds
function botsHear(src, reach) {
  for (const b of entities) {
    if (b === src || b.isPlayer || b.dummy || !b.alive || b.drop || b.target || b.noiseT > 2) continue;
    const d = d2(b.x, b.y, src.x, src.y), r = reach || diff.detect * 1.6;
    if (d > r * r || Math.random() > 0.5) continue;
    b.noise = { x: src.x + rand(-6, 6), y: src.y + rand(-6, 6), src, go: Math.random() < 0.35 && botArmed(b) };
    b.noiseT = rand(3, 5);
  }
}
const botArmed = (b) => b.weapons.some((w) => w && (w.mag > 0 || b.ammo[WEAPONS[w.id].ammo] > 0));
function botBestSlot(b) {
  let best = -1, bt = -1;
  for (let s = 0; s < 3; s++) {
    const w = b.weapons[s];
    if (!w) continue;
    const D = WEAPONS[w.id];
    if (w.mag <= 0 && b.ammo[D.ammo] <= 0) continue;
    if (D.tier > bt) { bt = D.tier; best = s; }
  }
  return best;
}
function botThink(b) {
  let best = null, bd = Infinity;
  for (const e of entities) {
    if (!e.alive || e === b || e.drop) continue;
    let range = diff.detect * (1 + Math.max(0, b.scope - 1) * 0.12) * (e.inBush ? 0.4 : 1) * (e.posture === 'prone' ? 0.6 : e.posture === 'crouch' ? 0.85 : 1);
    range *= WX.see;
    if (e.vehicle) range = Math.max(range, 90);
    if (gameTime - (b.landT || 0) < 12) range = Math.min(range, 15);
    if (e === b.alert && b.alertT > 0) range = Math.max(range, 140);
    if (b.noiseT > 0 && b.noise.src === e) range *= 1.35;
    const d = d2(b.x, b.y, e.x, e.y);
    if (d < range * range && d < bd && !smokeBlocks(b.x, b.y, e.x, e.y) && los(b.x, b.y, gH(b) + 1.4, e.x, e.y, gH(e) + 1.4)) { bd = d; best = e; }
  }
  if (!best && b.target && b.target.alive && b.lostX !== undefined) botNade(b, b.lostX, b.lostY, b.lostH);   // the enemy just ducked away
  if (best) { b.lostX = best.x; b.lostY = best.y; b.lostH = gH(best); if (!best.moving) botNade(b, best.x, best.y, b.lostH); }
  if (best !== b.target) { b.target = best; b.react = diff.react * rand(0.7, 1.3); }
  const s = botBestSlot(b);
  if (s >= 0 && s !== b.slot && b.reloadT <= 0) switchSlot(b, s);
  b.lootGoal = null;
  if (!b.target) {
    let lbd = 28 * 28;
    for (const l of loot) {
      const d = d2(b.x, b.y, l.x, l.y);
      if (d > lbd || l.cool > 0) continue;
      let want;
      if (l.type === 'weapon') {
        const D = WEAPONS[l.id];
        if (D.slot === 2) want = !b.weapons[2];
        else want = !b.weapons[0] || !b.weapons[1] || D.tier > Math.min(WEAPONS[b.weapons[0].id].tier, WEAPONS[b.weapons[1].id].tier);
      } else want = lootWanted(b, l) && (l.type !== 'ammo' || b.weapons.some((w) => w && WEAPONS[w.id].ammo === l.ammo));
      if (want && !outsideZoneAt(l.x, l.y, -3)) { lbd = d; b.lootGoal = l; }
    }
  }
}
function safeTarget() {
  if (zone.stage === 'done') return { x: zone.x, y: zone.y, r: Math.max(zone.r, 0.1) };
  return { x: zone.toX, y: zone.toY, r: zone.toR };
}
function updateBot(b, dt) {
  if (b.vehicle) { if (b.vehicle.driver !== b) b.vehicle = null; return; }   // driving is done with the cars (botDrive)
  b.noiseT = (b.noiseT || 0) - dt; b.coverT = (b.coverT || 0) - dt;
  b.thinkT -= dt; b.alertT -= dt; b.strafeT -= dt; b.wanderT -= dt; b.postureT -= dt;
  if (b.thinkT <= 0) { b.thinkT = rand(0.15, 0.3); botThink(b); }
  if (b.target && !b.target.alive) b.target = null;
  let mx = 0, my = 0;
  let wantAngle = b.angle, wantPitch = 0;
  b.ads = false; b.wantSprint = false;
  const safe = safeTarget();
  const distSafe = Math.hypot(b.x - safe.x, b.y - safe.y), outNow = outsideZoneAt(b.x, b.y, -4), outNext = distSafe > safe.r * 0.85;
  // leave in time: the walk (real route, with doors and walls) against the time until the circle closes
  if (outNext && !(b.walkT > gameTime)) { b.walkT = gameTime + 1; const w = navDist(b.x, b.y); b.walk = (w === null ? distSafe - safe.r * 0.6 : w) / 4.4; }
  const left = (zone.stage === 'wait' ? zone.t : 0) / MODE.zoneSpeed;
  const needZone = outNow || (outNext && (zone.stage === 'shrink' || left < Math.max(15, b.walk * 1.15)));
  let zd = null;   // direction along the route to the safe circle
  if (needZone) {
    let p = outNext && zone.stage !== 'done' && navField.goal && navField.goal.x === zone.toX ? navAhead(b.x, b.y, 6) : null;
    if (p) { const l = Math.hypot(p.x - b.x, p.y - b.y) || 1; zd = { x: (p.x - b.x) / l, y: (p.y - b.y) / l }; } else zd = navSteer(b, safe.x, safe.y);
    const c = botWantsCar(b, (b.walk || 0) * 4.4);
    if (c) {
      c.byBot = b;
      if (carDist(b, c) < 1.6) { enterVehicle(b, c); b.driveT = b.slowT = 0; return; }
      zd = navSteer(b, c.x, c.y);
      if (!(b.carTry > gameTime)) { if (b.carTry) { b.carT = gameTime + 20; b.carTry = 0; c.byBot = null; } else b.carTry = gameTime + 14; }   // can't get to it: walk on
    }
  }
  const w = curWeapon(b);
  let shootAt = null;
  if (b.target) {
    const t = b.target;
    const dx = t.x - b.x, dy = t.y - b.y, dist = Math.hypot(dx, dy);
    const D = w ? WEAPONS[w.id] : null;
    const err = diff.aimErr * (t.moving ? 1.3 : 1) * (t.inBush ? 1.5 : 1) * (t.vehicle ? 1.6 : 1);
    b.aimNoiseT -= dt;
    if (b.aimNoiseT <= 0) { b.aimNoise = rand(-err, err); b.aimNoiseP = rand(-err, err) * 0.6; b.aimNoiseT = rand(0.2, 0.5); }
    const flight = D ? dist / D.speed : 0;
    const px = t.x + t.vx * flight * 0.8, py = t.y + t.vy * flight * 0.8;
    wantAngle = Math.atan2(py - b.y, px - b.x);
    if (b.strafeT <= 0) { b.strafe = Math.random() < 0.5 ? -1 : 1; b.strafeT = rand(0.8, 2.2); }
    const nx = dx / (dist || 1), ny = dy / (dist || 1);
    const hasAmmo = w && (w.mag > 0 || b.ammo[D.ammo] > 0);
    if (!w || !hasAmmo) {
      if (dist < 6 && !w) { mx = nx; my = ny; if (dist < 1.2 && Math.abs(angDiff(b.angle, wantAngle)) < 0.4) punch(b); }
      else { mx = -nx; my = -ny; wantAngle = Math.atan2(-ny, -nx); b.wantSprint = true; }
      if (b.posture !== 'stand') setPosture(b, 'stand');
    } else {
      const pref = Math.min(D.range * 0.4, D.kind === 'shotgun' ? 8 : D.kind === 'smg' || D.kind === 'pistol' ? 20 : 45);
      const radial = dist > pref + 4 ? 0.8 : dist < pref - 4 ? -0.7 : 0;
      mx = -ny * b.strafe * 0.8 + nx * radial;
      my = nx * b.strafe * 0.8 + ny * radial;
      if (b.hp < 35 && dist > 25 && (b.heals.medkit || b.heals.fak || b.heals.bandage)) { mx = -nx; my = -ny; b.wantSprint = true; if (b.posture !== 'stand') setPosture(b, 'stand'); }
      else {
        if (b.postureT <= 0) {
          b.postureT = rand(1.5, 4);
          const r = Math.random();
          if ((D.kind === 'sniper' || D.kind === 'dmr') && dist > 60 && r < 0.35) setPosture(b, 'prone');
          else if (r < 0.35) setPosture(b, 'crouch');
          else setPosture(b, 'stand');
        }
        if (dist > 30 && (b.scope > 1 || D.kind === 'sniper')) { b.ads = true; }
        if (b.posture === 'prone') { mx *= 0.1; my *= 0.1; }
        // take cover to reload, or when hurt or under fire; come out again after a moment
        const hidden = b.reloadT > 0 || (w.mag <= 0) || b.hp < 45 || b.hitT > 0;
        if (hidden && !b.cover && b.coverT <= 0 && dist > 7) {
          b.coverT = rand(4, 8);
          if (Math.random() < diff.cover) { b.cover = findCover(b, t.x, t.y); if (b.cover) b.cover.until = gameTime + rand(2.5, 4.5); }
        }
        if (b.cover) {
          const cd = Math.hypot(b.cover.x - b.x, b.cover.y - b.y);
          if (gameTime > b.cover.until) b.cover = null;
          else if (cd > 0.5) { const s = navSteer(b, b.cover.x, b.cover.y); mx = s.x; my = s.y; if (b.posture !== 'stand') setPosture(b, 'stand'); }
          else { mx = my = 0; if (b.posture !== 'crouch') setPosture(b, 'crouch'); }
        }
      }
      b.react -= dt;
      if (w.mag <= 0 && b.reloadT <= 0) startReload(b);
      if (b.react <= 0 && dist < D.range * 1.05 && Math.abs(angDiff(b.angle, wantAngle)) < 0.15) {
        const aim = b.angle + b.aimNoise;
        const drop = 0.5 * GRAV * flight * flight;
        const th = gH(t) + (t.posture === 'prone' ? 0.25 : t.posture === 'crouch' ? 0.85 : t.vehicle ? 1.3 : 1.2) + drop + b.aimNoiseP * dist;
        shootAt = { x: b.x + Math.cos(aim) * dist, y: b.y + Math.sin(aim) * dist, h: th };
      }
    }
    wantPitch = Math.atan2((gH(t) + 1.2) - (gH(b) + 1.38), dist);
    // the zone wins over the fight: keep moving to safety, and only shoot on the way when the enemy is close
    if (zd && dist > 5) {
      mx = zd.x; my = zd.y; b.cover = null;
      if (b.posture !== 'stand') setPosture(b, 'stand');
      if (outNow && dist > 30) { shootAt = null; b.ads = false; b.wantSprint = true; wantAngle = Math.atan2(my, mx); wantPitch = 0; }
    }
  } else {
    if (b.cover && gameTime > b.cover.until) b.cover = null;
    if (b.posture !== 'stand' && b.postureT <= 0) setPosture(b, 'stand');
    const h = bestHeal(b);
    if (h && b.healT <= 0 && !needZone && (b.hp < 75 || h === 'drink')) startHeal(b, h);
    if (w && w.mag < WEAPONS[w.id].mag * 0.5 && b.healT <= 0) startReload(b);
    let gx, gy;
    if (needZone) { gx = safe.x; gy = safe.y; b.wantSprint = true; }
    else if (b.cover) { gx = b.cover.x; gy = b.cover.y; }
    else if (b.noiseT > 0 && b.noise.go) { gx = b.noise.x; gy = b.noise.y; if (d2(b.x, b.y, gx, gy) < 100) b.noiseT = 0; }
    else if (b.lootGoal && loot.includes(b.lootGoal)) { gx = b.lootGoal.x; gy = b.lootGoal.y; }
    else {
      if (!b.wander || b.wanderT <= 0 || d2(b.x, b.y, b.wander.x, b.wander.y) < 9) {
        const zr = zone.stage === 'done' ? zone.r : Math.min(zone.r, safe.r + 10);
        const cx = zone.stage === 'done' ? zone.x : safe.x, cy = zone.stage === 'done' ? zone.y : safe.y;
        const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * zr * 0.8;
        b.wander = { x: clamp(cx + Math.cos(a) * r, 5, WORLD - 5), y: clamp(cy + Math.sin(a) * r, 5, WORLD - 5) };
        b.wanderT = rand(8, 16);
      }
      gx = b.wander.x; gy = b.wander.y;
      b.wantSprint = d2(b.x, b.y, gx, gy) > 40 * 40 && b.stamina > 60;
    }
    const dx = gx - b.x, dy = gy - b.y, l = Math.hypot(dx, dy);
    if (zd) { mx = zd.x; my = zd.y; }
    else if (l > 0.5) { const s = navSteer(b, gx, gy); mx = s.x; my = s.y; }
    if (b.healT > 0) { mx *= 0.3; my *= 0.3; }
    if (mx || my) wantAngle = Math.atan2(my, mx);
    if (b.alert && b.alertT > 0 && b.alert.alive) { wantAngle = Math.atan2(b.alert.y - b.y, b.alert.x - b.x); if (!needZone) { setPosture(b, 'crouch'); b.postureT = 2; } }
    else if (b.noiseT > 0 && !needZone && !b.noise.go && b.healT <= 0) {   // heard a shot: stop, crouch and look that way
      wantAngle = Math.atan2(b.noise.y - b.y, b.noise.x - b.x); setPosture(b, 'crouch'); b.postureT = 1.5; mx *= 0.4; my *= 0.4;
    }
  }
  b.stuckT += dt;
  if (b.stuckT > 0.5) {
    const moved = Math.hypot(b.x - b.lastX, b.y - b.lastY);
    if ((mx || my) && moved < 0.4 && b.unstickT <= 0 && b.posture !== 'prone') {
      b.route = null; b.cover = null;
      b.unstickT = rand(0.4, 0.9);
      b.unstickAng = Math.atan2(my, mx) + (Math.random() < 0.5 ? 1 : -1) * rand(Math.PI / 2, Math.PI * 0.9);
      if (Math.random() < 0.3) jump(b);
    }
    b.lastX = b.x; b.lastY = b.y; b.stuckT = 0;
  }
  { const f = nades.length ? nadeFlee(b) : null; if (f) { mx = f.x; my = f.y; b.wantSprint = true; b.cover = null; if (b.posture !== 'stand') setPosture(b, 'stand'); } }
  if (b.unstickT > 0) { b.unstickT -= dt; mx = Math.cos(b.unstickAng); my = Math.sin(b.unstickAng); }
  const da = angDiff(b.angle, wantAngle);
  b.angle += clamp(da, -diff.turn * dt, diff.turn * dt);
  b.pitch += (wantPitch - b.pitch) * Math.min(1, dt * 6);
  move(b, mx, my, dt);
  if (shootAt) tryShoot(b, shootAt.x, shootAt.y, shootAt.h);
}
