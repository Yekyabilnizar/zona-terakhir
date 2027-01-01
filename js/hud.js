'use strict';
// ---------- HUD ----------

// ---------- touch button icons (inline SVG, stroke = currentColor) ----------
const ICO = {
  fire: '<path d="M12 2.5c1.6 1.4 2.4 3 2.4 5v11.2H9.6V7.5c0-2 .8-3.6 2.4-5z"/><path d="M8.6 21.5h6.8M9.6 11h4.8"/>',
  fist: '<path d="M5 11V8.2a1.8 1.8 0 0 1 3.5 0V7a1.8 1.8 0 0 1 3.6 0v.6a1.8 1.8 0 0 1 3.5.4v1a1.7 1.7 0 0 1 3.4 0v5.4a6.6 6.6 0 0 1-6.6 6.6h-1.6A5.8 5.8 0 0 1 5 15.2z"/><path d="M8.5 8.2V11M12.1 7.6V11M15.6 9v2.4M5 12.4h6.4a1.7 1.7 0 0 1 0 3.4H9"/>',
  aim: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.2" class="f"/><path d="M12 1.8v5M12 17.2v5M1.8 12h5M17.2 12h5"/>',
  jump: '<path d="M6 12.5l6-6 6 6M6 19l6-6 6 6"/>',
  crouch: '<circle cx="13" cy="4.6" r="2.1"/><path d="M12.4 7.6l-1.8 6.2 4.8 1.6 -1 5.6M10.6 13.8l-4 2.4 1.4 4.3M12 9.6l4.6 1.6"/>',
  prone: '<circle cx="5" cy="12.6" r="2.1"/><path d="M7.4 13.6h7.6l4.4 1.6M10.5 13.6l2.6-3.2h4.6M2 18.6h20"/>',
  reload: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20.4 3.6v5h-5"/>',
  heal: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 7.8v8.4M7.8 12h8.4"/>',
  sprint: '<path d="M4.5 6l6 6-6 6M12.5 6l6 6-6 6"/>',
  bag: '<path d="M7 7.5h10a2.5 2.5 0 0 1 2.5 2.5v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-9A2.5 2.5 0 0 1 7 7.5z"/><path d="M9 7.5V5.5a3 3 0 0 1 6 0v2M8 13.5h8v4H8z"/>',
  view: '<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  car: '<path d="M3 16.5v-4l2.2-5h13.6l2.2 5v4z"/><path d="M3.5 12.5h17M4 16.5v2.5h3v-2.5M17 16.5v2.5h3v-2.5"/><circle cx="7.2" cy="14.5" r=".6" class="f"/><circle cx="16.8" cy="14.5" r=".6" class="f"/>',
  exit: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M4 12h11M10 7l-5 5 5 5"/>',
  zip: '<path d="M2 5l20 6"/><path d="M11 7.7l-1.5 4.5h3.5l-1.6 4.4"/><circle cx="10.8" cy="18.6" r="1.8"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.4"/><path d="M10.5 18.6h3"/>',
  horn: '<path d="M4 10v4h3l7 4V6l-7 4z"/><path d="M17 9.2a4 4 0 0 1 0 5.6M19.4 7a7.4 7.4 0 0 1 0 10"/>',
  nade: '<circle cx="11.5" cy="14.5" r="6.5"/><path d="M10 8V5h4v3M14 5.5h3.2l1.6 4"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  gas: '<path d="M12 20V5M6 11l6-6 6 6"/>',
  brake: '<path d="M12 4v15M6 13l6 6 6-6"/>',
};
function setIco(b, name, title) {
  if (b.dataset.ico !== name || !b.firstElementChild) {
    b.dataset.ico = name;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[name] || ''}</svg>`;
  }
  if (title && b.title !== title) { b.title = title; b.setAttribute('aria-label', title); }
}
for (const b of document.querySelectorAll('#touchUI .t[data-ico]')) setIco(b, b.dataset.ico);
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
  ctx.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (state === 'menu' || state === 'lobby' || !entities) return;
  const f = focusEntity();
  const small = Math.min(W, H) < 500;
  ctx.textBaseline = 'middle';

  // scope overlay
  if (fpMode && player.alive && player.ads && player.scope >= 2) {
    const tf = SCOPE_FOV[player.scope], sk = clamp(1 - (curFov - tf) / (72 - tf) * 1.6, 0, 1);   // the lens fades in as the view zooms
    ctx.save(); ctx.globalAlpha = sk * sk;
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
    ctx.restore();
  } else if (fpMode && player.ads && player.scope === 1) {
    ctx.fillStyle = '#ff3030'; circle(W / 2, H / 2, 2.4); ctx.fill();
    if (!VM.group.visible) { ctx.strokeStyle = 'rgba(30,30,30,0.85)'; ctx.lineWidth = 10; circle(W / 2, H / 2, Math.min(W, H) * 0.2); ctx.stroke(); }
  }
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
  const m = small ? 120 : 175;
  if (RP) drawRpHud(small, m);
  else if (training) {
    ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(0,0,0,0.4)'; roundRect(10, 10, 150, 64, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = font(15, true); ctx.fillText('Latihan', 20, 24);
    ctx.font = font(12); ctx.fillStyle = '#f2c14e'; ctx.fillText(`${training.kills} sasaran jatuh`, 20, 43); ctx.fillStyle = '#ddd'; ctx.fillText(`Rekor: ${profile.trainBest}`, 20, 61);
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
  const mx = W - m - 10, my = 10;
  {
    const view = player.vehicle ? 240 : 160; // metres shown
    const s = m / view;
    const ox = mx + m / 2 - f.x * s, oy = my + m / 2 - f.y * s;
    ctx.save(); ctx.beginPath(); ctx.rect(mx, my, m, m); ctx.clip();
    ctx.fillStyle = '#2f6a96'; ctx.fillRect(mx, my, m, m);
    drawMapView(ox, oy, WORLD * s, s, false);
    if (RP) drawRpMap(ox, oy, s, false, mx, my, m);
    drawPings(ox, oy, s, mx, my, m, m, mx + m / 2, my + m / 2);
    ctx.restore();
    drawArrow(mx + m / 2, my + m / 2, f.angle, 7, f.isPlayer ? '#f2c14e' : '#fff');
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 2; ctx.strokeRect(mx, my, m, m);
  }

  drawNadeWarning();
  // announcements
  ctx.textAlign = 'center';
  announces.forEach((a, i) => {
    ctx.globalAlpha = clamp(a.t, 0, 1);
    ctx.font = font(small ? 16 : 22, true);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(a.text, W / 2 + 1, H * 0.3 + i * 30 + 2);
    ctx.fillStyle = '#f2c14e'; ctx.fillText(a.text, W / 2, H * 0.3 + i * 30);
  });
  ctx.globalAlpha = 1;

  if (!player.alive) {
    if (mapOpen) drawFullMap(f);
    return;
  }

  drawAimHud();
  drawAreaBanner(1 / 60);
  const w = curWeapon(player);

  // health bar + boost + armour (above the weapon slots)
  const bw = Math.min(360, W * 0.4), bx = W / 2 - bw / 2, by = H - (isTouch ? 64 : 88);
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx, by, bw, 10);
  ctx.fillStyle = player.hp > 75 ? '#f2f2f2' : player.hp > 40 ? '#f2c14e' : '#e64a3a';
  ctx.fillRect(bx, by, bw * clamp(player.hp / 100, 0, 1), 10);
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
  if (player.helmet) ic(bx - 78, 'H', player.helmet, player.helmetDur, ARMOR_DUR[player.helmet] || 1);
  if (player.vest) ic(bx - 40, 'R', player.vest, player.vestDur, ARMOR_DUR[player.vest] || 1);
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
    const vy = isTouch ? 134 : H - 146, tank = CAR_KINDS[c.kind].tank;
    ctx.fillStyle = 'rgba(8,12,18,0.5)'; roundRect(10, vy, 150, 70, 8); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = font(22, true);
    ctx.fillText(`${Math.round(Math.abs(c.speed) * 3.6)} km/j`, 22, vy + 20);
    ctx.font = font(10); ctx.fillStyle = '#c9d3de'; ctx.fillText(CAR_KINDS[c.kind].name, 22, vy + 61); ctx.textAlign = 'right'; ctx.fillText(`${Math.round(c.fuel)} L`, 148, vy + 61); ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(22, vy + 38, 126, 4); ctx.fillRect(22, vy + 46, 126, 4);
    ctx.fillStyle = c.fuel < tank * 0.15 ? '#e64a3a' : '#e8c23a'; ctx.fillRect(22, vy + 46, 126 * clamp(c.fuel / tank, 0, 1), 4);
    const ck = c.hp / c.maxHp; ctx.fillStyle = ck > 0.5 ? '#7fd36a' : ck > 0.25 ? '#f2c14e' : '#e64a3a'; ctx.fillRect(22, vy + 38, 126 * clamp(ck, 0, 1), 4);
  }
  if (player.vehicle) {   // what is wrong with the car, and how to get out
    const c = player.vehicle, y = H * 0.3, warn = c.fuse > 0 ? 'Mobil terbakar! Cepat turun!' : c.hp < c.maxHp * LIMP ? 'Mesin rusak, mobil cuma bisa pelan. Bawa ke bengkel.' : null;
    if (warn) { ctx.font = font(15, true); ctx.textAlign = 'center'; const tw = ctx.measureText(warn).width + 26; ctx.fillStyle = 'rgba(8,12,18,0.6)'; roundRect(W / 2 - tw / 2, y - 14, tw, 28, 8); ctx.fill(); ctx.fillStyle = c.fuse > 0 ? '#ff7a5c' : '#f2c14e'; ctx.fillText(warn, W / 2, y); }
    if (!isTouch && Math.abs(c.speed) < 2) { ctx.font = font(13, true); ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillText('[F] Turun', W / 2, H / 2 + 116); }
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
  if (!isTouch && player.zip) {
    ctx.fillStyle = '#fff'; ctx.font = font(14, true); ctx.textAlign = 'center'; ctx.fillText('[F] / [Spasi] Lepas zipline', W / 2, H / 2 + 84);
  } else if (!isTouch && !player.vehicle && zipNear(player)) {
    ctx.fillStyle = '#ffd48a'; ctx.font = font(14, true); ctx.textAlign = 'center'; ctx.fillText('[F] Naik zipline', W / 2, H / 2 + 84);
  } else if (!isTouch && hudAct) {
    const t = (player.vehicle ? '[E] ' : '[F] ') + hudAct.label; ctx.font = font(15, true); ctx.textAlign = 'center'; const tw = ctx.measureText(t).width + 26;
    ctx.fillStyle = 'rgba(8,12,18,0.6)'; roundRect(W / 2 - tw / 2, H / 2 + 70, tw, 28, 8); ctx.fill(); ctx.fillStyle = hudAct.hot ? '#ff7a5c' : '#fff'; ctx.fillText(t, W / 2, H / 2 + 84);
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
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; circle(W * 0.15, H * 0.76, 52); ctx.stroke();
  }
  if (mapOpen) drawFullMap(f);
}
// a tap on the big map sets the GPS (on a place when one is near); a tap beside it closes the map
function mapTap(px, py) {
  const size = Math.min(W, H) - 40, s = size / WORLD, x = (px - (W - size) / 2) / s, y = (py - (H - size) / 2) / s;
  if (!RP || x < 0 || y < 0 || x > WORLD || y > WORLD) { mapOpen = false; return; }
  if (job) { toast('Selesaikan pekerjaanmu dulu'); return; }
  let b = null, bd = (13 / s) ** 2; for (const p of places) { const d = d2(p.x, p.y, x, y); if (d < bd) { bd = d; b = p; } }
  if (gps.goal && gps.goal.own && d2(gps.goal.x, gps.goal.y, x, y) < (12 / s) ** 2) { clearGps(); toast('Rute dihapus'); return; }
  setGps(b ? b.x : x, b ? b.y : y, b ? b.label || b.name : 'Tujuanmu', true); toast(b ? `GPS menuju ${b.label || b.name}` : 'Tujuan GPS dipasang');
}
function drawFullMap(f) {
  const size = Math.min(W, H) - 40, x0 = (W - size) / 2, y0 = (H - size) / 2, s = size / WORLD;
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2f6a96'; ctx.fillRect(x0 - 10, y0 - 10, size + 20, size + 20);
  drawMapView(x0, y0, size, s, true);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x0 + i * size / 5, y0); ctx.lineTo(x0 + i * size / 5, y0 + size); ctx.moveTo(x0, y0 + i * size / 5); ctx.lineTo(x0 + size, y0 + i * size / 5); ctx.stroke(); }
  if (RP) drawRpMap(x0, y0, s, true, x0, y0, size);
  drawPings(x0, y0, s, x0 - 10, y0 - 10, size + 20, size + 20, x0 + f.x * s, y0 + f.y * s);
  drawArrow(x0 + f.x * s, y0 + f.y * s, f.angle, 9, f.isPlayer ? '#f2c14e' : '#fff');
  ctx.fillStyle = '#fff'; ctx.font = font(12); ctx.textAlign = 'left';
  ctx.fillText(isTouch ? 'Ketuk peta untuk memasang tujuan GPS. Ketuk di luar peta untuk menutup.' : 'Klik peta untuk memasang tujuan GPS. M untuk menutup.', x0, y0 - 18 < 10 ? y0 + size + 16 : y0 - 18);
}

// ---------- enemy gunfire markers ----------
const PING_T = 3.5;
function addShotPing(e, wid) {
  if (!player || e === player || state !== 'play' || RP) return;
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
let htmlT = 0, hudAct = null;   // hudAct = what the action key does right now
const slotEls = [...document.querySelectorAll('#slots .slot')];
function updateHtmlHud(dt) {
  htmlT -= dt;
  if (htmlT > 0) return;
  htmlT = 0.12;
  const show = state === 'play' && player && player.alive && !(RP && rpBusy());
  hudAct = show && RP ? rpPrompt() : null; if (show && !hudAct && !player.vehicle && !player.seat && !player.zip) { const c = nearestCar(player, 4, !!RP); if (c) hudAct = { label: c.own ? 'Naik mobilmu' : c.job ? 'Naik mobil kerja' : c.driver ? 'Rebut mobil' : 'Naik ' + CAR_KINDS[c.kind].name, car: true }; }
  $('#slots').classList.toggle('hidden', !show || !!player.vehicle || !player.weapons.some(Boolean));
  document.body.classList.toggle('armed', !!(show && player.weapons.some(Boolean))); document.body.classList.toggle('incity', !!RP);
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
  if (isTouch && show) setIco($('#tFire'), curWeapon(player) ? 'fire' : 'fist', curWeapon(player) ? 'Tembak' : 'Pukul');
  if (isTouch) {
    { const nb = $('#tNade'), id = nadePick(); nb.classList.toggle('hidden', !id); if (id) { nb.dataset.n = player.nades[id]; nb.classList.toggle('smoke', id === 'smoke'); } }
    const cb = $('#tCar');
    const zn = player.vehicle || player.zip ? null : zipNear(player);
    const near = player.vehicle || player.zip || zn ? null : nearestCar(player, 4, !!RP);
    { const ub = $('#tUse'), a = hudAct && !hudAct.car ? hudAct : null; ub.classList.toggle('hidden', !a); if (a) { if (ub.textContent !== a.label) ub.textContent = a.label; ub.classList.toggle('hot', !!a.hot); } }
    cb.classList.toggle('hidden', !player.vehicle && !player.zip && !zn && !near);
    if (player.vehicle) setIco(cb, 'exit', 'Turun'); else if (player.zip) setIco(cb, 'exit', 'Lepas zipline');
    else if (zn) setIco(cb, 'zip', 'Naik zipline'); else setIco(cb, 'car', 'Naik mobil');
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
  parts.push('<div class="sec">Granat (klik untuk memilih)</div>');
  for (const n in NADES) if (p.nades[n]) parts.push(`<button class="it" data-nade="${n}">${NADES[n].name} ×${p.nades[n]}${nadeAim.id === n ? ' <small>dipilih</small>' : ''}</button>`);
  if (!Object.keys(NADES).some((n) => p.nades[n])) parts.push('<div class="it">Belum ada granat</div>');
  parts.push('<div class="sec">Perlengkapan</div>');
  parts.push(`<div class="it">Helm: ${p.helmet ? 'Lv.' + p.helmet + ' (' + Math.round(p.helmetDur) + ')' : '-'}</div>`);
  parts.push(`<div class="it">Rompi: ${p.vest ? 'Lv.' + p.vest + ' (' + Math.round(p.vestDur) + ')' : '-'}</div>`);
  parts.push(`<div class="it">Scope: ${p.scope ? SCOPES[p.scope] : '-'}</div>`);
  for (const a in ATTS) if (p.atts[a]) parts.push(`<div class="it">${ATTS[a].name}: ${ATTS[a].txt}</div>`);
  const html = parts.join('');
  const body = $('#bagBody');
  if (body.dataset.html !== html) {
    body.dataset.html = html;
    body.innerHTML = html;
    body.querySelectorAll('[data-nade]').forEach((b) => b.addEventListener('click', () => { nadeAim.id = b.dataset.nade; toggleBag(false); }));
    body.querySelectorAll('[data-heal]').forEach((b) => b.addEventListener('click', () => { startHeal(player, b.dataset.heal); toggleBag(false); }));
  }
}
function toggleBag(v) {
  const was = bagOpen;
  bagOpen = v === undefined ? !bagOpen : v;
  $('#bag').classList.toggle('hidden', !bagOpen);
  if (bagOpen) { renderBag(); if (pointerLocked) document.exitPointerLock(); }
  else if (was && typeof requestLock === 'function') requestLock();   // back to the game: hide the cursor again
}
