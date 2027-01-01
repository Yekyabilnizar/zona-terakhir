'use strict';
// ---------- orang: pemain dan warga (data, senjata, gerak, tabrakan) ----------

function entityState(x, y, name, isPlayer) {
  return {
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
    target: null, thinkT: rand(0, 0.3), strafe: 1, strafeT: 0, postureT: 0, alert: null, alertT: 0, aimNoise: 0, aimNoiseP: 0, aimNoiseT: 0, talkT: 0,
  };
}
function makeEntity(x, y, name, look, isPlayer) {
  const e = entityState(x, y, name, isPlayer);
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
// only the player: everyone else is added around them by city.js, police.js and training.js
function spawnPlayer(name, x, y, look) {
  if (entities) for (const e of entities.slice()) { if (e.npc) freeNpc(e); else dropBody(e.mesh, scene); }
  entities = [player = makeEntity(x, y, name, look || playerLook(), true)];
}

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
  crowdHears(e, e.atts.supp ? 14 : 70);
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
  if (RP && t.isPlayer && (t.safeT > gameTime || !src)) amount *= t.safeT > gameTime ? 0 : 0.7;
  if (t.isPlayer && src && !src.isPlayer) amount *= 0.6;
  if (head) {
    amount *= 2.0;
    if (t.helmet > 0) { const ab = amount * ARMOR_RED[t.helmet]; t.helmetDur -= ab; amount -= ab; if (t.helmetDur <= 0) t.helmet = 0; }
  } else if (src && t.vest > 0) {
    const ab = amount * ARMOR_RED[t.vest]; t.vestDur -= ab; amount -= ab; if (t.vestDur <= 0) t.vest = 0;
  }
  t.hp -= amount;
  t.hitT = 0.12;
  if (src && src !== t) { t.alert = src; t.alertT = 5; t.lastAttacker = src; if (RP) npcHurt(t, src, amount); }
  if (t.isPlayer && src) { sfx('hurt'); camShake = Math.min(0.08, camShake + 0.03); dmgFlash = 0.4; dmgDir = Math.atan2(src.y - t.y, src.x - t.x); buzz(35, 120); }
  if (t.healT > 0 && src) { t.healT = 0; }
  if (t.hp <= 0) kill(t, src, head);
}
let dmgFlash = 0, dmgDir = 0;
function kill(t, src, head) {
  if (!t.alive) return;
  t.alive = false; t.hp = 0;   // first, so leaving the car below cannot hurt (and count) a second time
  if (t.vehicle) exitVehicle(t, true);
  t.zip = null; t.deadT = 0; t.posture = 'dead';
  if (RP) { rpKilled(t, src); if (t.isPlayer) { t.lastAttacker = null; sfx('death', t.x, t.y); return; } }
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
  const killer = src && src !== t ? src : null;
  if (killer) killer.kills++;
  sfx('death', t.x, t.y);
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
      if (empty) takeLoot(e, i);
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
  e.inBush = false;
  if (!e.vehicle && e.isPlayer) {
    for (const b of bushes) if (d2(e.x, e.y, b.x, b.y) < b.r * b.r) { e.inBush = true; break; }
    if (e.alive) pickupAuto(e);
  }
}

