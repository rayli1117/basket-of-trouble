/* All sound is synthesised; there are no audio files. */
(function () {
'use strict';
let ac = null, out = null, mus = null, on = true, timer = 0, step = 0, next = 0, tense = 0;
try { on = localStorage.getItem('basket.snd') !== '0'; } catch {}
function start() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  ac = new A(); out = ac.createGain(); out.gain.value = on ? .5 : 0; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination);
  mus = ac.createGain(); mus.gain.value = .28; mus.connect(out); next = ac.currentTime + .1; timer = setInterval(song, 90);
}
function tone(f, t, d, type, v, to, dst) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(dst || out); o.start(t); o.stop(t + d + .02);
}
let nb = null;
function noise(t, d, f, v, dst) {
  if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = .8;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b); b.connect(g); g.connect(dst || out); s.start(t, Math.random() * .5); s.stop(t + d);
}
const hz = n => 440 * Math.pow(2, (n - 69) / 12);
const CH = [[50, 62, 66, 69], [45, 61, 64, 69], [47, 62, 66, 71], [43, 59, 62, 67]], MEL = [78, 0, 81, 0, 83, 81, 78, 0, 76, 0, 78, 81, 0, 76, 0, 0, 74, 0, 78, 0, 83, 0, 86, 83, 81, 0, 78, 0, 76, 74, 0, 0];
function song() {
  if (!on || ac.state !== 'running') { next = ac.currentTime + .1; return; }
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
  load: t => { noise(t, .5, 500, .7); tone(110, t, .4, 'sawtooth', .16, 260); }, burn: t => noise(t, .8, 420, .8), vent: t => noise(t, .6, 3200, .5), shoot: t => { tone(420, t, .12, 'square', .1, 900); noise(t, .08, 2400, .3); }, throw: t => tone(260, t, .16, 'triangle', .3, 520),
  grab: t => { tone(660, t, .07, 'square', .13); tone(990, t + .07, .12, 'square', .13); }, kit: t => [523, 784, 1047].forEach((f, i) => tone(f, t + i * .07, .14, 'triangle', .3)), gull: t => { tone(1300, t, .16, 'sawtooth', .08, 900); tone(1250, t + .22, .2, 'sawtooth', .08, 800); }, bird: t => { noise(t, .12, 1400, .6); tone(1100, t, .25, 'sawtooth', .1, 300); },
  hole: t => { tone(900, t, .3, 'square', .14, 120); noise(t, .5, 3500, .5); }, patched: t => { tone(440, t, .08, 'square', .14); tone(880, t + .08, .12, 'square', .14); }, crash: t => { noise(t, .5, 180, 2); tone(100, t, .4, 'square', .28, 40); }, deliver: t => [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * .07, .16, 'square', .13)), smash: t => noise(t, .2, 700, .5),
  baa: t => { for (let i = 0; i < 5; i++) tone(330 + (i % 2) * 40, t + i * .06, .07, 'sawtooth', .13); }, butt: t => { noise(t, .1, 300, 1.2); tone(200, t, .15, 'square', .22, 80); }, gust: t => noise(t, .8, 500, .6), win: t => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * .12, .28, 'square', .14)),
  jump: t => tone(300, t, .13, 'square', .1, 560), land: t => noise(t, .06, 300, .3), swing: t => noise(t, .1, 1800, .25),
  hit: t => { noise(t, .09, 700, .8); tone(170, t, .08, 'square', .2, 90); }, tree: t => { noise(t, .35, 420, .9); tone(120, t, .3, 'sawtooth', .16, 50); },
  crate: t => noise(t, .2, 900, .8), pick: t => { tone(520, t, .07, 'square', .12); tone(780, t + .06, .08, 'square', .12); }, catch: t => { tone(620, t, .07, 'square', .14); tone(1040, t + .06, .14, 'square', .14); },
  feed: t => { noise(t, .5, 500, .7); tone(110, t, .4, 'sawtooth', .16, 260); }, dunk: t => [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .06, .13, 'square', .14)),
  gear: t => [988, 1319, 1568].forEach((f, i) => tone(f, t + i * .06, .12, 'square', .11)), thr: t => tone(260, t, .16, 'triangle', .3, 520),
  caw: t => { tone(720, t, .14, 'sawtooth', .13, 430); tone(700, t + .2, .16, 'sawtooth', .13, 400); }, crow: t => { noise(t, .1, 1200, .7); tone(800, t, .25, 'sawtooth', .13, 180); }, steal: t => tone(500, t, .2, 'sawtooth', .14, 900),
  peck: t => { noise(t, .1, 900, .8); tone(240, t, .16, 'square', .22, 90); }, bonk: t => { tone(420, t, .1, 'square', .2, 140); noise(t, .05, 1500, .5); }, wind: t => { noise(t, 1.4, 700, .55); noise(t + .4, 1.4, 1100, .4); },
  warn: t => [0, .18, .36].forEach(d => tone(1200, t + d, .08, 'square', .07)), bolt: t => { noise(t, .9, 160, 2.2); noise(t, .15, 4000, .9); }, fire: t => noise(t, .7, 1200, .6), out: t => noise(t, .4, 5000, .5), rock: t => { noise(t, .3, 250, 1.4); tone(90, t, .3, 'square', .25, 40); },
  fall: t => tone(700, t, .6, 'triangle', .25, 130), pull: t => [440, 660, 880].forEach((f, i) => tone(f, t + i * .07, .12, 'triangle', .3)), vote: t => tone(660, t, .12, 'square', .13, 880), buy: t => [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * .07, .16, 'square', .12)),
  go: t => [523, 659, 784].forEach((f, i) => tone(f, t + i * .1, .2, 'square', .13)), stage: t => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * .11, .3, 'square', .14)), over: t => [392, 349, 311, 262].forEach((f, i) => tone(f, t + i * .22, .35, 'square', .15)),
  scrape: t => noise(t, .35, 260, 1.1),
  low: t => { tone(880, t, .09, 'square', .1); tone(660, t + .12, .09, 'square', .1); }, emo: t => { tone(700, t, .06, 'triangle', .3); tone(940, t + .06, .1, 'triangle', .3); },
};
window.Sfx = { start, play(k) { if (ac && on && S[k]) try { S[k](ac.currentTime); } catch {} }, get on() { return on; }, toggle() { on = !on; start(); if (out) out.gain.value = on ? .5 : 0; try { localStorage.setItem('basket.snd', on ? '1' : '0'); } catch {} return on; }, tense(v) { tense = v; } };
})();
