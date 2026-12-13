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
  const finished = [];
  for (const q of missions.list) {
    if (q.done) continue;
    const def = MISSION_POOL.find((d) => d.id === q.id);
    const v = vals[def.key] || 0;
    q.prog = def.sum ? q.prog + v : Math.max(q.prog, v);
    if (q.prog >= q.goal) { q.prog = q.goal; q.done = true; finished.push({ text: def.txt(q.goal), xp: q.xp }); stats.xp += q.xp; }
  }
  store.set('zt_missions', missions); store.set('zt_stats', stats);
  return finished;
}
function renderMissions() {
  missions = loadMissions();
  const box = $('#lbMissions');
  if (!box) return;
  box.innerHTML = missions.list.map((q) => {
    const def = MISSION_POOL.find((d) => d.id === q.id);
    const pct = Math.min(100, q.prog / q.goal * 100);
    const shown = def.key === 'time' ? `${Math.floor(q.prog / 60)}/${q.goal / 60} mnt` : `${q.prog}/${q.goal}`;
    return `<div class="ms${q.done ? ' done' : ''}"><div class="msT"><span>${def.txt(q.goal)}</span><em>${q.done ? 'Selesai' : '+' + q.xp + ' XP'}</em></div><div class="msBar"><i style="width:${pct}%"></i></div><small>${shown}</small></div>`;
  }).join('');
  const b = $('#lbBonus');
  b.disabled = missions.bonus;
  b.querySelector('span').textContent = missions.bonus ? 'Hadiah harian sudah diambil' : 'Ambil hadiah harian (+50 XP)';
}
function claimDailyBonus() {
  missions = loadMissions();
  if (missions.bonus) return;
  missions.bonus = true; stats.xp += 50;
  store.set('zt_missions', missions); store.set('zt_stats', stats);
  if (typeof sfx === 'function' && actx) sfx('pick');
  renderMissions(); refreshLobbyUI();
}
