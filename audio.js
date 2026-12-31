/* All sound is synthesised; there are no audio files. */
(function () {
'use strict';
let ac = null, out = null, mus = null, on = true, step = 0, next = 0, tense = 0;
try { on = localStorage.getItem('basket.snd') !== '0'; } catch {}
let effects, routine, target;
const levels = { music: 100, effects: 100 };
for (const key of Object.keys(levels)) {
  try {
    const v = localStorage.getItem('basket.' + key);
    if (v !== null && /^([0-9]{1,2}|100)$/.test(v)) levels[key] = +v;
  } catch {}
}
function mix(initial = false) {
  if (!ac) return;
  const set = (node, value) => {
    if (initial) node.gain.value = value;
    else node.gain.setTargetAtTime(value, ac.currentTime, .008);
  };
  set(out, on ? .5 : 0);
  set(mus, .28 * levels.music / 100);
  set(effects, levels.effects / 100);
}
function start() {
  if (!on) return;
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    try { ac = new A(); } catch { return; }
    out = ac.createGain();
    const compressor = ac.createDynamicsCompressor();
    out.connect(compressor).connect(ac.destination);
    mus = ac.createGain(); mus.connect(out);
    effects = ac.createGain(); effects.connect(out);
    routine = ac.createGain(); routine.connect(effects);
    mix(true);
    next = ac.currentTime + .1;
    setInterval(song, 90);
  }
  if (ac.state === 'suspended' || ac.state === 'interrupted') ac.resume().catch(() => {});
}
function tone(f, t, d, type, v, to, dst) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(dst || target); o.start(t); o.stop(t + d + .02);
}
let nb = null;
function air(f) {
  if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = .8;
  s.connect(b); b.connect(g);
  return { s, g };
}
function noise(t, d, f, v, dst) {
  const { s, g } = air(f);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); g.connect(dst || target); s.start(t, Math.random() * .5); s.stop(t + d);
}
const hz = n => 440 * Math.pow(2, (n - 69) / 12);
const CH = [[50, 62, 66, 69], [45, 61, 64, 69], [47, 62, 66, 71], [43, 59, 62, 67]], MEL = [78, 0, 81, 0, 83, 81, 78, 0, 76, 0, 78, 81, 0, 76, 0, 0, 74, 0, 78, 0, 83, 0, 86, 83, 81, 0, 78, 0, 76, 74, 0, 0];
function song() {
  if (!on || !levels.music || ac.state !== 'running') { next = ac.currentTime + .1; return; }
  if (next < ac.currentTime) next = ac.currentTime + .02;
  const dt = tense ? .125 : .155;
  while (next < ac.currentTime + .25) {
    const c = CH[(step >> 3) % 4], s = step % 8;
    if (s % 4 === 0) tone(hz(c[0]), next, .3, 'triangle', .5, 0, mus);
    if (s % 2) tone(hz(c[1 + (step >> 1) % 3]), next, .11, 'square', .07, 0, mus);
    const m = MEL[step % 32]; if (m && (step >> 5) % 3) tone(hz(m), next, .2, 'triangle', .3, 0, mus);
    if (s % 4 === 2) noise(next, .05, 5000, .16, mus); if (tense && s % 2 === 0) noise(next, .04, 200, .7, mus);
    step++; next += dt;
  }
}
const S = {
  load: t => { noise(t, .5, 500, .7); tone(110, t, .4, 'sawtooth', .16, 260); },
  burn: t => { noise(t, .22, 680, .44); tone(165, t, .14, 'sine', .19, 65); },
  vent: t => noise(t, .24, 3200, .32),
  shoot: t => { noise(t, .06, 1900, .26); tone(235, t, .13, 'triangle', .19, 810); }, throw: t => tone(260, t, .16, 'triangle', .3, 520),
  grab: t => { tone(660, t, .07, 'square', .13); tone(990, t + .07, .12, 'square', .13); }, kit: t => [523, 784, 1047].forEach((f, i) => tone(f, t + i * .07, .14, 'triangle', .3)), gull: t => { tone(1300, t, .16, 'sawtooth', .08, 900); tone(1250, t + .22, .2, 'sawtooth', .08, 800); }, bird: t => { noise(t, .12, 1400, .6); tone(1100, t, .25, 'sawtooth', .1, 300); },
  hole: t => { tone(900, t, .3, 'square', .14, 120); noise(t, .5, 3500, .5); }, patched: t => { tone(440, t, .08, 'square', .14); tone(880, t + .08, .12, 'square', .14); }, crash: t => { noise(t, .5, 180, 2); tone(100, t, .4, 'square', .28, 40); },
  // Parcel thud and the short, inharmonic ring of a service bell.
  deliver: t => {
    noise(t, .13, 360, .52);
    tone(1360, t + .045, .5, 'sine', .22, 1348);
    tone(2920, t + .045, .17, 'sine', .06, 2880);
  }, smash: t => noise(t, .2, 700, .5),
  baa: t => { for (let i = 0; i < 5; i++) tone(330 + (i % 2) * 40, t + i * .06, .07, 'sawtooth', .13); }, butt: t => { noise(t, .1, 300, 1.2); tone(200, t, .15, 'square', .22, 80); }, gust: t => noise(t, .8, 500, .6), win: t => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * .12, .28, 'square', .14)),
  jump: t => tone(300, t, .13, 'square', .1, 560), land: t => noise(t, .06, 300, .3), swing: t => noise(t, .1, 1800, .25),
  hit: t => { noise(t, .09, 700, .8); tone(170, t, .08, 'square', .2, 90); }, tree: t => { noise(t, .35, 420, .9); tone(120, t, .3, 'sawtooth', .16, 50); },
  crate: t => noise(t, .2, 900, .8), pick: t => { tone(520, t, .07, 'square', .12); tone(780, t + .06, .08, 'square', .12); }, catch: t => { tone(620, t, .07, 'square', .14); tone(1040, t + .06, .14, 'square', .14); },
  feed: t => { noise(t, .5, 500, .7); tone(110, t, .4, 'sawtooth', .16, 260); }, dunk: t => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .06, .13, 'square', .14)),
  gear: t => [988, 1319, 1568].forEach((f, i) => tone(f, t + i * .06, .12, 'square', .11)), thr: t => tone(260, t, .16, 'triangle', .3, 520),
  caw: t => { tone(720, t, .14, 'sawtooth', .13, 430); tone(700, t + .2, .16, 'sawtooth', .13, 400); }, crow: t => { noise(t, .1, 1200, .7); tone(800, t, .25, 'sawtooth', .13, 180); }, steal: t => tone(500, t, .2, 'sawtooth', .14, 900),
  peck: t => { noise(t, .1, 900, .8); tone(240, t, .16, 'square', .22, 90); }, bonk: t => { tone(420, t, .1, 'square', .2, 140); noise(t, .05, 1500, .5); }, wind: t => { noise(t, 1.4, 700, .55); noise(t + .4, 1.4, 1100, .4); },
  warn: t => [0, .18, .36].forEach(d => tone(1200, t + d, .08, 'square', .07)), bolt: t => { noise(t, .9, 160, 2.2); noise(t, .15, 4000, .9); }, fire: t => noise(t, .7, 1200, .6), out: t => noise(t, .4, 5000, .5), rock: t => { noise(t, .3, 250, 1.4); tone(90, t, .3, 'square', .25, 40); },
  fall: t => { noise(t, .12, 950, .36); tone(930, t, .58, 'triangle', .26, 160); },
  pull: t => { tone(235, t, .23, 'triangle', .28, 1240); noise(t + .13, .14, 420, .55); },
  storm: t => { noise(t, .64, 320, .66); tone(405, t, .36, 'triangle', .2, 185); },
  vote: t => tone(660, t, .12, 'square', .13, 880), buy: t => [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * .07, .16, 'square', .12)),
  go: t => [523, 659, 784].forEach((f, i) => tone(f, t + i * .1, .2, 'square', .13)), stage: t => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * .11, .3, 'square', .14)), over: t => [392, 349, 311, 262].forEach((f, i) => tone(f, t + i * .22, .35, 'square', .15)),
  scrape: t => noise(t, .35, 260, 1.1),
  low: t => { tone(880, t, .09, 'square', .1); tone(660, t + .12, .09, 'square', .1); }, emo: t => { tone(700, t, .06, 'triangle', .3); tone(940, t + .06, .1, 'triangle', .3); },
};
// All seats share one mix. Collapse near-simultaneous calls (including bot replies).
const spacing = { emo: .28, burn: .32, vent: .32, gust: .9, scrape: 1, storm: 8,
  jump: .09, land: .1, shoot: .1, baa: .6, fall: .1, pull: .1, deliver: .14 };
const priority = new Set(['fall', 'pull', 'deliver', 'hole', 'bolt', 'storm', 'crash', 'rock', 'over', 'win']);
const last = new Map();
function play(k) {
  if (k === 'go') { last.clear(); closeStorm = false; }
  if (!ac || !on || !levels.effects || document.hidden || ac.state !== 'running' || !Object.hasOwn(S, k)) return;
  const t = ac.currentTime;
  if (last.has(k) && t - last.get(k) < (spacing[k] || .08)) return;
  last.set(k, t);
  target = routine;
  if (priority.has(k)) {
    target = effects;
    routine.gain.cancelScheduledValues(t);
    routine.gain.setTargetAtTime(.28, t, .01);
    routine.gain.setTargetAtTime(1, t + .28, .08);
  }
  S[k](t);
}

// One filtered loop per active valve, released even when pause stops simulation ticks.
let flame, steam, closeStorm = false;
function valve(loop, active, frequency, amount) {
  if (active && !loop) {
    loop = air(frequency);
    loop.g.gain.value = 0;
    loop.g.gain.setTargetAtTime(amount, ac.currentTime, .055);
    loop.g.connect(routine);
    loop.s.start();
  } else if (!active && loop) {
    loop.g.gain.setTargetAtTime(0, ac.currentTime, .025);
    loop.s.stop(ac.currentTime + .15);
    return null;
  }
  return loop;
}
function flight(world, paused) {
  const live = world.ph === 'play';
  const audible = live && !paused && !document.hidden && ac?.state === 'running' && on && levels.effects;
  flame = valve(flame, audible && world.blast, 390, .17);
  steam = valve(steam, audible && world.vent, 2850, .075);
  const near = live && world.b.x - world.storm < 930;
  if (near && !closeStorm) play('storm');
  closeStorm = near;
  tense = live && world.b.x - world.storm < 750;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    flame = valve(flame, false);
    steam = valve(steam, false);
  }
});
window.Sfx = {
  start, play, flight,
  get on() { return on; },
  toggle() {
    on = !on;
    start(); mix();
    try { localStorage.setItem('basket.snd', on ? '1' : '0'); } catch {}
  },
  level(key, value) {
    if (!Object.hasOwn(levels, key)) return;
    if (Number.isFinite(value)) {
      levels[key] = Math.max(0, Math.min(100, Math.round(value)));
      start(); mix();
      try { localStorage.setItem('basket.' + key, levels[key]); } catch {}
    }
    return levels[key];
  }
};
})();
