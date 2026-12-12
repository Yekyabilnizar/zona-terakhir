'use strict';
// Musik lobby buatan kode (Web Audio): pad akor, bass berdenyut, kick, hi-hat. Tidak memakai file audio.
const MUSIC = (() => {
  let gain = null, timer = null, step = 0, nextT = 0, on = false;
  const BPM = 98, STEP = 60 / BPM / 4; // 16th notes
  // A minor -> F -> C -> G (4 bar loop)
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const BASS = [45, 41, 36, 43];
  const LEAD = [76, null, 74, null, 72, null, 74, 76, null, null, 79, null, 76, null, 74, null];
  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  function vol() { return (typeof opts !== 'undefined' && opts.music !== undefined ? opts.music : 60) / 100 * 0.32; }
  function ensure() {
    if (!actx) return false;
    if (!gain) {
      gain = actx.createGain(); gain.gain.value = 0;
      const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
      gain.connect(lp); lp.connect(AOUT || actx.destination);
    }
    return true;
  }
  function env(node, t, a, peak, d, end) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    if (end) end.stop(t + a + d + 0.05);
  }
  function pad(t, notes, dur) {
    for (const n of notes) for (const det of [-6, 6]) {
      const o = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det;
      f.type = 'lowpass'; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1500, t + dur * 0.5); f.frequency.linearRampToValueAtTime(800, t + dur);
      o.connect(f); f.connect(g); g.connect(gain);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + 0.4); g.gain.linearRampToValueAtTime(0.03, t + dur - 0.2); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.3);
      o.start(t); o.stop(t + dur + 0.4);
    }
  }
  function bass(t, n) {
    const o = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
    o.type = 'square'; o.frequency.value = hz(n);
    f.type = 'lowpass'; f.frequency.value = 420;
    o.connect(f); f.connect(g); g.connect(gain);
    o.start(t); env(g, t, 0.01, 0.16, STEP * 1.6, o);
  }
  function kick(t) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    o.connect(g); g.connect(gain); o.start(t); env(g, t, 0.004, 0.5, 0.22, o);
  }
  function hat(t, open) {
    if (!noiseBuf) return;
    const s = actx.createBufferSource(), g = actx.createGain(), f = actx.createBiquadFilter();
    s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000;
    s.connect(f); f.connect(g); g.connect(gain);
    s.start(t, Math.random()); env(g, t, 0.002, open ? 0.05 : 0.03, open ? 0.12 : 0.04, s);
  }
  function lead(t, n) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'triangle'; o.frequency.value = hz(n);
    o.connect(g); g.connect(gain); o.start(t); env(g, t, 0.01, 0.07, STEP * 2.5, o);
  }
  function schedule() {
    while (nextT < actx.currentTime + 0.15) {
      const bar = Math.floor(step / 16) % 4, s = step % 16, t = nextT;
      if (s === 0) pad(t, CHORDS[bar], STEP * 16);
      if (s % 2 === 0) bass(t, BASS[bar] + (s % 8 === 6 ? 12 : 0));
      if (s % 4 === 0) kick(t);
      if (s % 2 === 1) hat(t, s % 4 === 3);
      if (Math.floor(step / 64) % 2 === 1 && LEAD[s] && bar !== 3) lead(t, LEAD[s] - (bar === 1 ? 2 : 0));
      step++; nextT += STEP;
    }
  }
  return {
    start() {
      if (on || !ensure()) return;
      on = true; step = 0; nextT = actx.currentTime + 0.1;
      gain.gain.cancelScheduledValues(actx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, actx.currentTime);
      gain.gain.linearRampToValueAtTime(vol(), actx.currentTime + 1.5);
      timer = setInterval(schedule, 40);
    },
    stop() {
      if (!on) return;
      on = false;
      const t = actx.currentTime;
      gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + 0.8);
      setTimeout(() => { if (!on) { clearInterval(timer); timer = null; } }, 900);
    },
    setVolume() { if (gain && on) gain.gain.setTargetAtTime(vol(), actx.currentTime, 0.1); },
    get playing() { return on; },
  };
})();
