'use strict';
// Misi harian + hadiah login harian. Disimpan di perangkat (localStorage).
const MISSION_POOL = [
  { id: 'kill', txt: (n) => `Eliminasi ${n} musuh`, goals: [3, 5, 8], xp: [70, 110, 160], key: 'kills', sum: true },
  { id: 'head', txt: (n) => `Headshot ${n} kali`, goals: [1, 2], xp: [80, 130], key: 'heads', sum: true },
  { id: 'top10', txt: () => 'Masuk 10 besar', goals: [1], xp: [90], key: 'top10', sum: true },
  { id: 'win', txt: () => 'Jadi juara #1', goals: [1], xp: [200], key: 'win', sum: true },
  { id: 'survive', txt: (n) => `Bertahan ${n / 60} menit dalam satu pertandingan`, goals: [240, 420], xp: [70, 120], key: 'time', sum: false },
  { id: 'drive', txt: (n) => `Kendarai mobil sejauh ${n} m`, goals: [400, 900], xp: [60, 100], key: 'drive', sum: true },
  { id: 'heal', txt: (n) => `Pakai obat ${n} kali`, goals: [3, 6], xp: [60, 100], key: 'heals', sum: true },
  { id: 'loot', txt: (n) => `Ambil ${n} barang`, goals: [20, 40], xp: [50, 90], key: 'loot', sum: true },
  { id: 'play', txt: (n) => `Main ${n} pertandingan`, goals: [2, 3], xp: [60, 90], key: 'play', sum: true },
];
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function loadMissions() {
  let m = store.get('zt_missions', null);
  const day = todayKey();
  if (!m || m.day !== day) {
    let h = 0; for (const c of day) h = (h * 31 + c.charCodeAt(0)) | 0;
    const r = seeded(h), pool = MISSION_POOL.slice();
    const list = [];
    while (list.length < 3) {
      const def = pool.splice(Math.floor(r() * pool.length), 1)[0];
      const k = Math.floor(r() * def.goals.length);
      list.push({ id: def.id, goal: def.goals[k], xp: def.xp[k], prog: 0, done: false });
    }
    m = { day, list, bonus: false };
    store.set('zt_missions', m);
  }
  return m;
}
let missions = loadMissions();
// called at the end of a match with the player's numbers; returns finished missions
function missionsAfterMatch(r) {
  missions = loadMissions();
  const vals = { kills: r.kills, heads: r.heads, top10: r.rank <= 10 ? 1 : 0, win: r.win ? 1 : 0, time: Math.floor(r.time), drive: Math.floor(r.drive), heals: r.heals, loot: r.loot, play: 1 };
  const weekly = loadWeekly();
  const finished = [...scoreMissions(missions.list, MISSION_POOL, vals), ...scoreMissions(weekly.list, WEEKLY_POOL, vals)];
  store.set('zt_weekly', weekly);
  store.set('zt_missions', missions); store.set('zt_stats', stats);
  return finished;
}
// ---------- weekly missions: three bigger goals, new every Monday ----------
const WEEKLY_POOL = [
  { id: 'wkill', txt: (n) => `Eliminasi ${n} musuh`, goals: [25, 40], xp: [350, 500], key: 'kills', sum: true },
  { id: 'whead', txt: (n) => `Headshot ${n} kali`, goals: [8, 15], xp: [350, 500], key: 'heads', sum: true },
  { id: 'wtop', txt: (n) => `Masuk 10 besar ${n} kali`, goals: [4, 7], xp: [300, 450], key: 'top10', sum: true },
  { id: 'wwin', txt: (n) => `Juara ${n} kali`, goals: [2, 3], xp: [450, 600], key: 'win', sum: true },
  { id: 'wdrive', txt: (n) => `Berkendara ${n / 1000} km`, goals: [4000, 7000], xp: [300, 400], key: 'drive', sum: true },
  { id: 'wplay', txt: (n) => `Main ${n} pertandingan`, goals: [10, 15], xp: [300, 420], key: 'play', sum: true },
  { id: 'wloot', txt: (n) => `Ambil ${n} barang`, goals: [150, 250], xp: [300, 400], key: 'loot', sum: true },
];
function weekKey() { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function loadWeekly() {
  let m = store.get('zt_weekly', null);
  const day = weekKey();
  if (!m || m.day !== day) {
    let h = 7; for (const c of day) h = (h * 31 + c.charCodeAt(0)) | 0;
    const r = seeded(h), pool = WEEKLY_POOL.slice(), list = [];
    while (list.length < 3) {
      const def = pool.splice(Math.floor(r() * pool.length), 1)[0], k = Math.floor(r() * def.goals.length);
      list.push({ id: def.id, goal: def.goals[k], xp: def.xp[k], prog: 0, done: false });
    }
    store.set('zt_weekly', m = { day, list });
  }
  return m;
}
// add a match's numbers to a list of missions; returns the ones that were just finished
function scoreMissions(list, pool, vals) {
  const finished = [];
  for (const q of list) {
    if (q.done) continue;
    const def = pool.find((d) => d.id === q.id), v = vals[def.key] || 0;
    q.prog = def.sum ? q.prog + v : Math.max(q.prog, v);
    if (q.prog < q.goal) continue;
    q.prog = q.goal; q.done = true;
    const coins = Math.round(q.xp / 2);
    finished.push({ text: def.txt(q.goal), xp: q.xp, coins }); stats.xp += q.xp; addCoins(coins);
  }
  return finished;
}
// ---------- level rewards: coins for every new level, and a note about what it unlocks ----------
const levelCoins = (l) => 40 + Math.min(20, l) * 10;
function claimLevels() {
  const lvl = playerLevel();
  if (profile.lvlPaid === undefined) { profile.lvlPaid = lvl; saveProfile(); return; }   // progress from before this existed
  if (lvl <= profile.lvlPaid) return;
  let c = 0; for (let l = profile.lvlPaid + 1; l <= lvl; l++) c += levelCoins(l);
  const from = profile.lvlPaid; profile.lvlPaid = lvl; addCoins(c);
  const got = [...UNIFORMS, ...GUN_SKINS].filter((u) => u.lvl > from && u.lvl <= lvl).map((u) => u.name);
  const t = $('#lbToast'); t.innerHTML = `<b>Naik ke level ${lvl}!</b> +${c} koin${got.length ? ' · Terbuka: ' + got.join(', ') : ''}`;
  t.classList.remove('hidden'); clearTimeout(claimLevels.t); claimLevels.t = setTimeout(() => t.classList.add('hidden'), 6000);
}
let msTab = 'day';
$('#msTabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { msTab = b.dataset.tab; renderMissions(); }));
function renderMissions() {
  missions = loadMissions();
  const box = $('#lbMissions');
  if (!box) return;
  setTabs($('#msTabs'), msTab);
  const list = msTab === 'week' ? loadWeekly().list : missions.list, pool = msTab === 'week' ? WEEKLY_POOL : MISSION_POOL;
  box.innerHTML = list.map((q) => {
    const def = pool.find((d) => d.id === q.id);
    const pct = Math.min(100, q.prog / q.goal * 100);
    const shown = def.key === 'time' ? `${Math.floor(q.prog / 60)}/${q.goal / 60} mnt` : `${q.prog}/${q.goal}`;
    return `<div class="ms${q.done ? ' done' : ''}"><div class="msT"><span>${def.txt(q.goal)}</span><em>${q.done ? 'Selesai' : '+' + q.xp + ' XP · ' + Math.round(q.xp / 2) + ' koin'}</em></div><div class="msBar"><i style="width:${pct}%"></i></div><small>${shown}</small></div>`;
  }).join('');
  const b = $('#lbBonus'), st = streakState();
  b.disabled = st.claimed;
  b.querySelector('span').innerHTML = (st.claimed ? `Hadiah hari ke-${st.n} sudah diambil` : `Ambil hadiah hari ke-${st.n}: +${STREAK_COINS[st.n - 1]} koin`) +
    `<div class="streak">${STREAK_COINS.map((c, i) => `<i class="${i < st.n - (st.claimed ? 0 : 1) ? 'on' : i === st.n - 1 ? 'next' : ''}"></i>`).join('')}</div>`;
}
// 7-day login streak: coins grow each day in a row (missing a day starts again at day 1), plus 50 XP
const STREAK_COINS = [50, 75, 100, 125, 150, 200, 400];
function dayBefore(key) { const [y, m, d] = key.split('-').map(Number); const t = new Date(y, m - 1, d - 1); return `${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()}`; }
function streakState() {
  const today = todayKey(), sk = profile.streak || { day: '', n: 0 };
  if (sk.day === today) return { n: sk.n, claimed: true };
  return { n: sk.day === dayBefore(today) ? sk.n % 7 + 1 : 1, claimed: false };
}
function claimDailyBonus() {
  missions = loadMissions();
  const st = streakState();
  if (st.claimed) return;
  profile.streak = { day: todayKey(), n: st.n };
  missions.bonus = true; stats.xp += 50;
  addCoins(STREAK_COINS[st.n - 1]);
  store.set('zt_missions', missions); store.set('zt_stats', stats);
  if (typeof sfx === 'function' && actx) sfx('pick');
  renderMissions(); refreshLobbyUI();
}
