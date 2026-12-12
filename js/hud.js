'use strict';
// ---------- HUD ----------
const projV = new T.Vector3();
function toScreen(x, h, y) {
  projV.set(x, h, y).project(camera);
  if (projV.z > 1) return null;
  return { x: (projV.x * 0.5 + 0.5) * W, y: (-projV.y * 0.5 + 0.5) * H };
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
const font = (px, bold) => `${bold ? '700 ' : ''}${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

function drawMapView(x0, y0, size, s, full) {
  if (contourCanvas) ctx.drawImage(contourCanvas, x0, y0, size, size);
  else { ctx.fillStyle = '#4f6e3a'; ctx.fillRect(x0, y0, size, size); }
  if (full) {
    ctx.fillStyle = 'rgba(40,70,35,0.8)';
    for (const o of obstacles) if (o.type === 'tree') ctx.fillRect(x0 + o.x * s - 1, y0 + o.y * s - 1, 2, 2);
  }
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, size, size); ctx.clip();
  ctx.beginPath(); ctx.rect(x0, y0, size, size); ctx.arc(x0 + zone.x * s, y0 + zone.y * s, Math.max(zone.r * s, 0.1), 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(45,85,190,0.32)'; ctx.fill('evenodd');
  ctx.strokeStyle = '#8fb0ff'; ctx.lineWidth = 1.5; circle(x0 + zone.x * s, y0 + zone.y * s, Math.max(zone.r * s, 0.1)); ctx.stroke();
  if (zone.stage !== 'done') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; circle(x0 + zone.toX * s, y0 + zone.toY * s, Math.max(zone.toR * s, 0.1)); ctx.stroke(); }
  drawDropPath(x0, y0, s);
  ctx.restore();
}
function drawArrow(x, y, a, r, color) {
  ctx.fillStyle = color; ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  ctx.lineTo(x + Math.cos(a + 2.5) * r * 0.75, y + Math.sin(a + 2.5) * r * 0.75);
  ctx.lineTo(x + Math.cos(a - 2.5) * r * 0.75, y + Math.sin(a - 2.5) * r * 0.75);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function drawHUD() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (state === 'menu' || state === 'lobby' || !entities) return;
  const f = focusEntity();
  const small = Math.min(W, H) < 500;
  ctx.textBaseline = 'middle';

  // scope overlay
  if (fpMode && player.alive && player.ads && player.scope >= 2) {
    const R = Math.min(W, H) * 0.46;
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(W / 2, H / 2, R, 0, Math.PI * 2, true); ctx.fill('evenodd');
    const g = ctx.createRadialGradient(W / 2, H / 2, R * 0.85, W / 2, H / 2, R);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.8)');
    ctx.fillStyle = g; circle(W / 2, H / 2, R); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.9)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(W / 2 - R, H / 2); ctx.lineTo(W / 2 + R, H / 2); ctx.moveTo(W / 2, H / 2 - R); ctx.lineTo(W / 2, H / 2 + R); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(W / 2 - R, H / 2); ctx.lineTo(W / 2 - R * 0.3, H / 2); ctx.moveTo(W / 2 + R * 0.3, H / 2); ctx.lineTo(W / 2 + R, H / 2); ctx.moveTo(W / 2, H / 2 + R * 0.3); ctx.lineTo(W / 2, H / 2 + R); ctx.stroke();
    // range marks
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 4; i++) { const yy = H / 2 + R * 0.06 * i; ctx.beginPath(); ctx.moveTo(W / 2 - 6 + i, yy); ctx.lineTo(W / 2 + 6 - i, yy); ctx.stroke(); }
    ctx.fillStyle = '#e33'; circle(W / 2, H / 2, 1.8); ctx.fill();
    ctx.fillStyle = '#ccc'; ctx.font = font(13, true); ctx.textAlign = 'center';
    ctx.fillText(`${player.scope}x`, W / 2 + R * 0.72, H / 2 + R * 0.72);
  } else if (fpMode && player.ads && player.scope === 1) {
    ctx.fillStyle = '#ff3030'; circle(W / 2, H / 2, 2.4); ctx.fill();
    ctx.strokeStyle = 'rgba(30,30,30,0.85)'; ctx.lineWidth = 10; circle(W / 2, H / 2, Math.min(W, H) * 0.2); ctx.stroke();
  }
  if (f.alive && outsideZone(f)) { ctx.fillStyle = 'rgba(90,50,220,0.16)'; ctx.fillRect(0, 0, W, H); }
  if (dmgFlash > 0 && player.alive) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(160,0,0,0)'); g.addColorStop(1, `rgba(160,0,0,${dmgFlash * 0.9})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // damage direction
    const rel = angDiff(player.angle, dmgDir) - Math.PI / 2;
    ctx.strokeStyle = `rgba(255,40,40,${dmgFlash * 2})`; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 70, rel - 0.35, rel + 0.35); ctx.stroke();
  }
  if (player.alive && player.hp < 30) { ctx.fillStyle = `rgba(0,0,0,${(30 - player.hp) / 30 * 0.35})`; ctx.fillRect(0, 0, W, H); }

  // top-left info
  const alive = entities.filter((e) => e.alive).length;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  roundRect(10, 10, 132, 46, 6); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = font(15, true);
  ctx.fillText(`${alive} hidup`, 20, 24);
  ctx.font = font(12);
  ctx.fillStyle = '#f2c14e';
  ctx.fillText(`${player.kills} eliminasi`, 20, 43);
  let zt;
  if (zone.stage === 'wait') zt = `Zona menyusut ${Math.floor(zone.t / 60)}:${String(Math.ceil(zone.t) % 60).padStart(2, '0')}`;
  else if (zone.stage === 'shrink') zt = `Zona menyusut... ${Math.ceil(zone.t)} d`;
  else zt = 'Zona terakhir';
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; roundRect(10, 60, 170, 22, 6); ctx.fill();
  ctx.fillStyle = zone.stage === 'shrink' ? '#c9b8ff' : '#fff'; ctx.font = font(12);
  ctx.fillText(zt, 20, 71);
  if (player.alive && outsideZone(player)) {
    ctx.textAlign = 'center'; ctx.font = font(17, true); ctx.fillStyle = '#ff7070';
    ctx.fillText('Di luar zona aman! Lihat peta (M)', W / 2, 70);
  }

  // compass strip
  {
    const cw = Math.min(420, W * 0.4), cx = W / 2, cy = 22;
    const deg = ((f.angle * 180) / Math.PI + 90 + 360) % 360;
    ctx.save(); ctx.beginPath(); ctx.rect(cx - cw / 2, 6, cw, 34); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(cx - cw / 2, 6, cw, 30);
    const pxPerDeg = cw / 120;
    ctx.textAlign = 'center';
    for (let d = Math.floor((deg - 60) / 15) * 15; d <= deg + 60; d += 15) {
      const x = cx + (d - deg) * pxPerDeg, dd = ((d % 360) + 360) % 360;
      const lbl = { 0: 'U', 90: 'T', 180: 'S', 270: 'B' }[dd];
      ctx.fillStyle = lbl ? '#f2c14e' : '#ddd';
      ctx.font = font(lbl ? 13 : 10, !!lbl);
      ctx.fillText(lbl || String(dd), x, cy - 3);
      ctx.fillRect(x - 0.5, cy + 7, 1, 5);
    }
    // gunfire directions on the compass
    for (const p of shotPings) {
      let bd = ((Math.atan2(p.y - f.y, p.x - f.x) * 180) / Math.PI + 90 + 360) % 360;
      let rel = ((bd - deg + 540) % 360) - 180;
      if (Math.abs(rel) > 60) continue;
      const x = cx + rel * pxPerDeg;
      ctx.globalAlpha = clamp(p.t, 0, 1);
      ctx.fillStyle = '#ff4a2e';
      ctx.beginPath(); ctx.moveTo(x, 30); ctx.lineTo(x - 5, 36); ctx.lineTo(x + 5, 36); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(cx, 38); ctx.lineTo(cx - 5, 44); ctx.lineTo(cx + 5, 44); ctx.fill();
    ctx.font = font(11, true); ctx.fillText(String(Math.round(deg) % 360), cx, 52);
  }

  // minimap (rotating with the player is disorienting; keep north-up, centred on player)
  const m = small ? 120 : 175;
  const mx = W - m - 10, my = 10;
  {
    const view = 160; // metres shown
    const s = m / view;
    const ox = mx + m / 2 - f.x * s, oy = my + m / 2 - f.y * s;
    ctx.save(); ctx.beginPath(); ctx.rect(mx, my, m, m); ctx.clip();
    ctx.fillStyle = '#2f6a96'; ctx.fillRect(mx, my, m, m);
    drawMapView(ox, oy, WORLD * s, s, false);
    for (const c of cars) if (!c.wreck && d2(c.x, c.y, f.x, f.y) < 90 * 90) { ctx.fillStyle = '#ddd'; ctx.fillRect(ox + c.x * s - 2, oy + c.y * s - 2, 4, 4); }
    drawPings(ox, oy, s, mx, my, m, m, mx + m / 2, my + m / 2);
    ctx.restore();
    drawArrow(mx + m / 2, my + m / 2, f.angle, 7, f.isPlayer ? '#f2c14e' : '#fff');
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 2; ctx.strokeRect(mx, my, m, m);
    // direction to the safe zone
    if (f.alive && zone.stage !== 'done') {
      const dz = Math.hypot(zone.toX - f.x, zone.toY - f.y) - zone.toR;
      if (dz > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(mx, my + m + 4, m, 18, 4); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = font(11); ctx.textAlign = 'center';
        ctx.fillText(`Ke zona aman: ${Math.round(dz)} m`, mx + m / 2, my + m + 13);
      }
    }
  }

  // kill feed
  ctx.textAlign = 'right'; ctx.font = font(12);
  let fy = my + m + 36;
  for (const k of feed) {
    if (k.t <= 0) continue;
    ctx.globalAlpha = clamp(k.t, 0, 1);
    const tw = ctx.measureText(k.text).width;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(W - 14 - tw - 6, fy - 9, tw + 12, 18);
    ctx.fillStyle = k.mine ? '#f2c14e' : '#fff';
    ctx.fillText(k.text, W - 14, fy);
    fy += 21;
  }
  ctx.globalAlpha = 1;

  // announcements
  ctx.textAlign = 'center';
  announces.forEach((a, i) => {
    ctx.globalAlpha = clamp(a.t, 0, 1);
    ctx.font = font(small ? 16 : 22, true);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(a.text, W / 2 + 1, H * 0.25 + i * 30 + 2);
    ctx.fillStyle = '#f2c14e'; ctx.fillText(a.text, W / 2, H * 0.25 + i * 30);
  });
  ctx.globalAlpha = 1;

  if (!player.alive) {
    if (f && f !== player) { ctx.font = font(16); ctx.fillStyle = '#fff'; ctx.fillText(`Menonton: ${f.name}`, W / 2, H - 90); }
    if (mapOpen) drawFullMap(f);
    return;
  }

  // crosshair
  const w = curWeapon(player);
  if (!fpMode && !player.vehicle) {
    const D = w ? WEAPONS[w.id] : null;
    const spread = D ? D.spread * (player.ads ? 0.3 : 1) * (player.moving ? 1.7 : 1) * (player.posture === 'prone' ? 0.45 : player.posture === 'crouch' ? 0.75 : 1) : 0.02;
    const gap = 3 + spread * (H / 2) / Math.tan((camera.fov * Math.PI) / 360) * 1.2;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(W / 2 - gap - 8, H / 2); ctx.lineTo(W / 2 - gap, H / 2);
    ctx.moveTo(W / 2 + gap, H / 2); ctx.lineTo(W / 2 + gap + 8, H / 2);
    ctx.moveTo(W / 2, H / 2 + gap); ctx.lineTo(W / 2, H / 2 + gap + 8);
    if (D && D.kind !== 'shotgun') { ctx.moveTo(W / 2, H / 2 - gap - 8); ctx.lineTo(W / 2, H / 2 - gap); }
    ctx.stroke();
    ctx.fillStyle = '#fff'; circle(W / 2, H / 2, 1.2); ctx.fill();
  }
  if (hitMarker > 0) {
    const hx = W / 2, hy = H / 2;
    ctx.strokeStyle = hitMarker > 0.16 ? '#ff3b3b' : '#fff'; ctx.lineWidth = 2.5; ctx.beginPath();
    ctx.moveTo(hx - 13, hy - 13); ctx.lineTo(hx - 6, hy - 6); ctx.moveTo(hx + 13, hy - 13); ctx.lineTo(hx + 6, hy - 6);
    ctx.moveTo(hx - 13, hy + 13); ctx.lineTo(hx - 6, hy + 6); ctx.moveTo(hx + 13, hy + 13); ctx.lineTo(hx + 6, hy + 6);
    ctx.stroke();
  }

  // health bar + boost + armour (above the weapon slots)
  const bw = Math.min(360, W * 0.4), bx = W / 2 - bw / 2, by = H - (isTouch ? 64 : 88);
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx, by, bw, 10);
  ctx.fillStyle = player.hp > 75 ? '#f2f2f2' : player.hp > 40 ? '#f2c14e' : '#e64a3a';
  ctx.fillRect(bx, by, bw * (player.hp / 100), 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(bx, by, bw, 10);
  // boost segments
  for (let i = 0; i < 4; i++) {
    const sx = bx + i * (bw / 4) + 1, sw = bw / 4 - 2;
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(sx, by - 6, sw, 3);
    const k = clamp((player.boost - i * 25) / 25, 0, 1);
    ctx.fillStyle = '#f2a33a'; ctx.fillRect(sx, by - 6, sw * k, 3);
  }
  // stamina
  if (player.stamina < 100) { ctx.fillStyle = 'rgba(120,200,255,0.8)'; ctx.fillRect(bx, by + 12, bw * player.stamina / 100, 2); }
  // armour icons
  ctx.font = font(11, true); ctx.textAlign = 'center';
  const ic = (x, label, lvl, dur, max) => {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(x, by - 6, 34, 22, 4); ctx.fill();
    ctx.fillStyle = lvl ? '#fff' : '#666'; ctx.fillText(`${label}${lvl || '-'}`, x + 17, by + 4);
    if (lvl) { ctx.fillStyle = '#5db4ff'; ctx.fillRect(x + 3, by + 12, 28 * clamp(dur / max, 0, 1), 2); }
  };
  ic(bx - 78, 'H', player.helmet, player.helmetDur, ARMOR_DUR[player.helmet] || 1);
  ic(bx - 40, 'R', player.vest, player.vestDur, ARMOR_DUR[player.vest] || 1);
  // heal counts to the right
  ctx.textAlign = 'left'; ctx.font = font(11);
  const healsTxt = Object.keys(HEALS).filter((k) => player.heals[k]).map((k) => `${HEALS[k].name} ${player.heals[k]}`).join(' · ');
  if (healsTxt) { ctx.fillStyle = '#ddd'; ctx.fillText(healsTxt, bx + bw + 8, by + 4); }
  // current weapon ammo big readout
  if (w) {
    const D = WEAPONS[w.id];
    ctx.textAlign = 'center'; ctx.font = font(20, true); ctx.fillStyle = w.mag === 0 ? '#ff6b6b' : '#fff';
    ctx.fillText(`${w.mag}`, W / 2 - 16, by - 22);
    ctx.font = font(13); ctx.fillStyle = '#bbb';
    ctx.fillText(`/ ${player.ammo[D.ammo]}`, W / 2 + 18, by - 21);
    ctx.font = font(10); ctx.fillStyle = '#aaa';
    ctx.fillText(D.auto ? (w.auto ? 'OTOMATIS' : 'TUNGGAL') : 'TUNGGAL', W / 2 + 70, by - 21);
  }
  // vehicle info
  if (player.vehicle) {
    const c = player.vehicle;
    const vy = isTouch ? 90 : H - 130;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(10, vy, 150, 54, 6); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = font(22, true);
    ctx.fillText(`${Math.round(Math.abs(c.speed) * 3.6)} km/j`, 22, vy + 20);
    ctx.fillStyle = '#333'; ctx.fillRect(22, vy + 38, 126, 6);
    ctx.fillStyle = c.hp > 250 ? '#7fd36a' : c.hp > 120 ? '#f2c14e' : '#e64a3a'; ctx.fillRect(22, vy + 38, 126 * c.hp / c.maxHp, 6);
  }
  // reload / heal progress
  if (player.reloadT > 0 || player.healT > 0) {
    const total = player.healT > 0 ? HEALS[player.healId].time : WEAPONS[w.id].reload;
    const left = player.healT > 0 ? player.healT : player.reloadT;
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 5; circle(W / 2, H / 2, 24); ctx.stroke();
    ctx.strokeStyle = player.healT > 0 ? '#7fe37f' : '#fff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - left / total)); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = font(12); ctx.textAlign = 'center';
    ctx.fillText(player.healT > 0 ? `Memakai ${HEALS[player.healId].name}... ${left.toFixed(1)}` : `Mengisi peluru... ${left.toFixed(1)}`, W / 2, H / 2 + 42);
  }
  if (w && w.mag === 0 && player.ammo[WEAPONS[w.id].ammo] === 0 && player.reloadT <= 0) {
    ctx.fillStyle = '#ff9b6b'; ctx.font = font(13, true); ctx.textAlign = 'center';
    ctx.fillText(`Peluru ${AMMO[WEAPONS[w.id].ammo].name} habis`, W / 2, H / 2 + 62);
  }
  // car prompt / driving help (desktop)
  if (!isTouch && !player.vehicle && nearestCar(player, 5)) {
    ctx.fillStyle = '#fff'; ctx.font = font(14, true); ctx.textAlign = 'center'; ctx.fillText('[F] Naik mobil', W / 2, H / 2 + 84);
  }
  if (!isTouch && player.vehicle) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = font(12); ctx.textAlign = 'center';
    ctx.fillText('W gas · S rem/mundur · A/D belok · Spasi rem tangan · F turun', W / 2, H - 120);
  }
  // touch stick
  if (isTouch && touch.move) {
    const st = touch.move;
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; circle(st.ox, st.oy, 60); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2; ctx.stroke();
    const dx = st.x - st.ox, dy = st.y - st.oy, l = Math.hypot(dx, dy), c = Math.min(l, 60) / (l || 1);
    ctx.fillStyle = l > 70 && dy < 0 ? 'rgba(242,193,78,0.6)' : 'rgba(255,255,255,0.4)';
    circle(st.ox + dx * c, st.oy + dy * c, 24); ctx.fill();
  } else if (isTouch) {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; circle(W * 0.14, H * 0.72, 56); ctx.stroke();
  }
  drawDropHUD();
  if (mapOpen) drawFullMap(f);
}
function drawFullMap(f) {
  const size = Math.min(W, H) - 40, x0 = (W - size) / 2, y0 = (H - size) / 2, s = size / WORLD;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2f6a96'; ctx.fillRect(x0 - 10, y0 - 10, size + 20, size + 20);
  drawMapView(x0, y0, size, s, true);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x0 + i * size / 5, y0); ctx.lineTo(x0 + i * size / 5, y0 + size); ctx.moveTo(x0, y0 + i * size / 5); ctx.lineTo(x0 + size, y0 + i * size / 5); ctx.stroke(); }
  for (const c of cars) if (!c.wreck) { ctx.fillStyle = '#eee'; ctx.fillRect(x0 + c.x * s - 2, y0 + c.y * s - 2, 4, 4); }
  drawPings(x0, y0, s, x0 - 10, y0 - 10, size + 20, size + 20, x0 + f.x * s, y0 + f.y * s);
  drawArrow(x0 + f.x * s, y0 + f.y * s, f.angle, 9, f.isPlayer ? '#f2c14e' : '#fff');
  ctx.fillStyle = '#fff'; ctx.font = font(12); ctx.textAlign = 'left';
  ctx.fillText('Peta pulau. Lingkaran putih = zona aman berikutnya. Kotak putih = mobil. Titik merah = suara tembakan.', x0, y0 - 18 < 10 ? y0 + size + 16 : y0 - 18);
}

// ---------- enemy gunfire markers ----------
const PING_T = 3.5;
function addShotPing(e, wid) {
  if (!player || e === player || state !== 'play') return;
  const lis = player.alive ? player : focusEntity();
  const range = wid === 'sr' || wid === 'dmr' ? 420 : wid === 'p9' || wid === 'smg' ? 180 : 260;
  if (d2(e.x, e.y, lis.x, lis.y) > range * range) return;
  let p = shotPings.find((q) => q.e === e);
  if (!p) { p = { e }; shotPings.push(p); }
  p.x = e.x; p.y = e.y; p.t = PING_T; p.big = wid === 'sr' || wid === 'dmr';
}
// small "gunshot" glyph: dot with radiating spikes
function drawShotGlyph(x, y, a, pulse, r) {
  ctx.globalAlpha = a;
  ctx.strokeStyle = 'rgba(255,90,60,' + (0.8 * (1 - pulse)) + ')'; ctx.lineWidth = 1.5;
  circle(x, y, r + pulse * 9); ctx.stroke();
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3 + 0.3; ctx.moveTo(x + Math.cos(an) * (r + 1), y + Math.sin(an) * (r + 1)); ctx.lineTo(x + Math.cos(an) * (r + 4), y + Math.sin(an) * (r + 4)); }
  ctx.stroke();
  ctx.fillStyle = '#ff4a2e'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
  circle(x, y, r); ctx.fill(); ctx.stroke();
  ctx.globalAlpha = 1;
}
function drawPings(ox, oy, s, rx, ry, rw, rh, cxm, cym) {
  const now = performance.now() / 1000;
  for (const p of shotPings) {
    const a = clamp(p.t / 1.0, 0, 1);
    const pulse = (now * 1.6 + p.x * 0.01) % 1;
    let x = ox + p.x * s, y = oy + p.y * s;
    const pad = 9;
    if (x > rx + pad && x < rx + rw - pad && y > ry + pad && y < ry + rh - pad) { drawShotGlyph(x, y, a, pulse, p.big ? 4.5 : 3.5); continue; }
    // off the minimap: arrow on the edge pointing at the shooter
    const dx = x - cxm, dy = y - cym, k = Math.min((rw / 2 - pad) / Math.max(1e-6, Math.abs(dx)), (rh / 2 - pad) / Math.max(1e-6, Math.abs(dy)));
    x = cxm + dx * k; y = cym + dy * k;
    const an = Math.atan2(dy, dx);
    ctx.globalAlpha = a;
    ctx.fillStyle = '#ff4a2e'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(an) * 7, y + Math.sin(an) * 7);
    ctx.lineTo(x + Math.cos(an + 2.4) * 6, y + Math.sin(an + 2.4) * 6);
    ctx.lineTo(x + Math.cos(an - 2.4) * 6, y + Math.sin(an - 2.4) * 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

// ---------- HTML parts of the HUD ----------
let htmlT = 0;
const slotEls = [...document.querySelectorAll('#slots .slot')];
function updateHtmlHud(dt) {
  htmlT -= dt;
  if (htmlT > 0) return;
  htmlT = 0.12;
  const show = state === 'play' && player && player.alive;
  $('#slots').classList.toggle('hidden', !show);
  if (!show) { $('#pick').classList.add('hidden'); return; }
  slotEls.forEach((el, i) => {
    const w = player.weapons[i];
    el.classList.toggle('on', i === player.slot);
    el.classList.toggle('empty', !w);
    const key = w ? `${w.id}|${w.mag}|${player.ammo[WEAPONS[w.id].ammo]}|${w.auto}|${i === player.slot}` : 'x' + i;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    if (!w) { el.innerHTML = `<div class="n">${i + 1}. ${i === 2 ? 'Pistol' : 'Kosong'}</div><div class="a">&nbsp;</div>`; return; }
    const D = WEAPONS[w.id];
    el.innerHTML = `<div class="n">${i + 1}. ${D.name}</div><div class="a"><b>${w.mag}</b> / ${player.ammo[D.ammo]} · ${AMMO[D.ammo].name}${D.auto ? (w.auto ? ' · auto' : ' · single') : ''}</div>`;
  });
  // pickup list: weapons and items not taken automatically
  const pk = $('#pick');
  const items = player.vehicle ? [] : nearbyLoot(player, 2.4).filter((l) => l.type === 'weapon' || !lootWanted(player, l)).slice(0, 6);
  const key = items.map((l) => loot.indexOf(l) + ':' + l.type + (l.id || l.level || l.ammo)).join(',');
  if (pk.dataset.key !== key) {
    pk.dataset.key = key;
    pk.innerHTML = '';
    items.forEach((l, i) => {
      const b = document.createElement('button');
      b.innerHTML = (i === 0 && !isTouch ? '<span class="k">F</span>' : '') + lootLabel(l);
      const act = (ev) => { ev.preventDefault(); ev.stopPropagation(); playerTake(l); pk.dataset.key = ''; htmlT = 0; };
      b.addEventListener('mousedown', act);
      b.addEventListener('touchstart', act, { passive: false });
      pk.appendChild(b);
    });
    pickItems = items;
  }
  pk.classList.toggle('hidden', !items.length);
  // car button (touch)
  document.body.classList.toggle('driving', !!player.vehicle);
  const dr = !!(player.drop && player.alive);
  document.body.classList.toggle('dropping', dr);
  if (dr) { const lbl = player.drop === 'plane' ? 'TERJUN' : player.drop === 'fall' ? 'PARASUT' : ''; const b = $('#tDrop'); if (b.textContent !== lbl) b.textContent = lbl; b.classList.toggle('hidden', !lbl); }
  if (isTouch) {
    const cb = $('#tCar');
    const near = player.vehicle ? null : nearestCar(player, 5);
    cb.classList.toggle('hidden', !player.vehicle && !near);
    cb.textContent = player.vehicle ? 'Turun' : 'Naik mobil';
  }
  if (bagOpen) renderBag();
}
let pickItems = [];
function renderBag() {
  const p = player;
  const parts = [];
  parts.push('<div class="sec">Peluru</div>');
  for (const a in AMMO) if (p.ammo[a]) parts.push(`<div class="it">${AMMO[a].name}: <b>${p.ammo[a]}</b></div>`);
  if (!Object.keys(AMMO).some((a) => p.ammo[a])) parts.push('<div class="it">Belum ada peluru</div>');
  parts.push('<div class="sec">Obat (klik untuk memakai)</div>');
  for (const h in HEALS) if (p.heals[h]) parts.push(`<button class="it" data-heal="${h}">${HEALS[h].name} ×${p.heals[h]} <small>[${HEALS[h].key}]</small></button>`);
  if (!Object.keys(HEALS).some((h) => p.heals[h])) parts.push('<div class="it">Belum ada obat</div>');
  parts.push('<div class="sec">Perlengkapan</div>');
  parts.push(`<div class="it">Helm: ${p.helmet ? 'Lv.' + p.helmet + ' (' + Math.round(p.helmetDur) + ')' : '-'}</div>`);
  parts.push(`<div class="it">Rompi: ${p.vest ? 'Lv.' + p.vest + ' (' + Math.round(p.vestDur) + ')' : '-'}</div>`);
  parts.push(`<div class="it">Scope: ${p.scope ? SCOPES[p.scope] : '-'}</div>`);
  const html = parts.join('');
  const body = $('#bagBody');
  if (body.dataset.html !== html) {
    body.dataset.html = html;
    body.innerHTML = html;
    body.querySelectorAll('[data-heal]').forEach((b) => b.addEventListener('click', () => { startHeal(player, b.dataset.heal); toggleBag(false); }));
  }
}
function toggleBag(v) {
  bagOpen = v === undefined ? !bagOpen : v;
  $('#bag').classList.toggle('hidden', !bagOpen);
  if (bagOpen) { renderBag(); if (pointerLocked) document.exitPointerLock(); }
}
