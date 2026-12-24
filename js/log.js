'use strict';
// ---------- catatan error: disimpan di HP pemain, hanya dikirim kalau pemain memilih "Kirim masukan" ----------
const errorLog = (() => {
  const KEY = 'zt_log', MAX = 25;
  let list = [];
  try { list = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
  const add = (msg) => {
    msg = String(msg || '').replace(/https?:\/\/[^/\s]+\//g, '').slice(0, 300);
    if (!msg) return;
    const last = list[list.length - 1];
    if (last && last.m === msg) last.n++;   // the same error every frame counts up instead of filling the list
    else { list.push({ t: Date.now(), m: msg, n: 1 }); if (list.length > MAX) list.shift(); }
    if (!add.wait) add.wait = setTimeout(() => { add.wait = 0; try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} }, 1000);
  };
  const text = (e) => (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e && e.message ? e.message : e);
  addEventListener('error', (e) => add(e.error ? text(e.error) : e.message ? `${e.message} @${e.filename}:${e.lineno}` : ''));
  addEventListener('unhandledrejection', (e) => add('janji: ' + text(e.reason)));
  const ce = console.error;
  console.error = function (...a) { add(a.map(text).join(' ')); ce.apply(console, a); };
  return { add, get list() { return list; }, clear() { list = []; try { localStorage.removeItem(KEY); } catch (e) {} } };
})();
