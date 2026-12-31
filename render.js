/* Everything drawn on the canvas, all of it by code. Reads the world, never changes it. */
(function () {
'use strict';
const { C, LEVELS, clamp, rnd } = G, INK = '#2b1b33';
const tr = Lang.t;
const COL = ['#ffcf33', '#43c6ff', '#ff6fae', '#7ddc5a'], EMO = ['升高啲！', '落低啲！', '入煤呀！', '救命呀！', '收到！'];
const FONT = '"LXGW Marker Gothic","PingFang HK","Microsoft JhengHei",sans-serif';
// sky top, sky bottom, far hills, near hills, ground, grass, sun
const PAL = [
  ['#5cc3e6', '#fff0c2', '#a5dcc4', '#6fc29a', '#7a5a3c', '#58b04c', '#fff6cf'], ['#f0846a', '#ffe0a0', '#e8a07c', '#b8695e', '#6b3f3c', '#e0a83c', '#fff0b8'],
  ['#6fa8e8', '#fbe3ee', '#c4cdee', '#8c9bd0', '#4f5a86', '#f4f7ff', '#ffffff'], ['#3d3a63', '#a68fb8', '#6e6796', '#4c4675', '#2f2a4c', '#7f8f5a', '#d8d0ee'], ['#1b1440', '#b8425a', '#5a2552', '#3c1a42', '#22122e', '#ff7a3c', '#ffb46a'],
];
let cv, g, view = { s: 1, css: 1, ox: 0, oy: 0, w: 1600, h: 900 }, parts = [], pops = [], emotes = {}, shake = 0, flash = 0, hatch = 0, stormP = [];
// All timers and paths belong to the renderer. Keep world coordinates for receipts:
// the basket can travel hundreds of units while the mark is still visible.
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let quiet = motionPreference.matches;
let receipt = null, rescued = null;
function resetEffects() {
  receipt = rescued = null;
  shake = flash = hatch = scrapeUntil = 0;
  parts.length = pops.length = 0;
  emotes = {};
}
function mark(x, y, success, age) {
  g.save();
  g.translate(x, y);
  if (!quiet) {
    const z = 1 + Math.sin(Math.min(1, age * 4) * Math.PI) * .18;
    g.scale(z, z);
  }
  ell(0, 0, 23, 23, success ? '#20684a' : '#b02c3c', 5);
  ell(0, 0, 20, 20, null, 3, '#fff4dc');
  g.beginPath();
  if (success) { g.moveTo(-10, 0); g.lineTo(-3, 8); g.lineTo(11, -8); }
  else { g.moveTo(0, -10); g.lineTo(0, 2); g.moveTo(0, 10); g.lineTo(0, 10.5); }
  shape(null, 6, '#fff4dc');
  g.restore();
}

function deliveryMark(b, B, place) {
  if (!receipt) return;
  const r = receipt;
  if (r.x == null) r.x = b.x + r.offset;
  // Keep the receipt below the rails and above the village strip, even near the ground.
  const y = clamp(-72, b.y + 204, B - 100);
  g.save();
  g.globalAlpha = clamp((1.45 - r.age) * 4, 0, 1);
  const x = place(r.x, 55);
  const lift = quiet ? 0 : 12 * Math.min(1, r.age * 3);
  box(x - 43, y - 62 - lift, 88, 40, 15, '#fff4dc', 4);
  mark(x - 24, y - 42 - lift, true, r.age);
  txt('+' + r.points, x + 16, y - 41 - lift, 26, INK, 'center', null);
  g.restore();
}

// One marker per rail even if multiple teammates are waiting on the same side.
function railSignals(crew, tilt, reserved) {
  for (const side of [-1, 1]) {
    const danger = crew.some(q => q.m.hang && Math.sign(q.m.hx) === side);
    if (!danger && rescued?.side !== side) continue;
    const x = side * (C.HB + 77);
    // Reserve the rotated centre in upright basket coordinates, including
    // the pulse of a successful rescue.
    const y = x * Math.sin(tilt) - 30 * Math.cos(tilt);
    reserved.push({x:x * Math.cos(tilt) + 30 * Math.sin(tilt), half:31, top:y-31, bottom:y+31});
    g.save();
    g.translate(x, -30);
    g.rotate(-tilt);
    if (danger) mark(0, 0, false, 0);
    else {
      g.globalAlpha = clamp((1.15 - rescued.age) * 4, 0, 1);
      mark(0, 0, true, rescued.age);
    }
    g.restore();
  }
}

function init(c) { cv = c; g = cv.getContext('2d'); addEventListener('resize', fit); fit(); }
function fit() {
  const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
  const s = h > w ? Math.min(w / 1050, h / C.H) : Math.min(w / C.W, h / C.H); view = { s: s * d, css: s, w: w / s, h: h / s, ox: (w / s - C.W) / 2, oy: (h / s - C.H) / 2 };
}
let shift = 0;
const camOf = b => { const wide = view.w > 1300; return { x: b.x - (wide ? 660 + shift : C.W / 2 - 40), y: b.y - 590 + (wide ? 0 : shift * .45) }; };
const toLocal = (cx, cy, b, tilt) => { const k = camOf(b), x = cx / view.css - view.ox + k.x - b.x, y = cy / view.css - view.oy + k.y - b.y, c = Math.cos(tilt), s = Math.sin(tilt); return { x: x * c + y * s, y: -x * s + y * c }; };
function txt(s, x, y, size, fill = '#fff', al = 'center', edge = INK, lw) { g.font = `${size}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; if (edge) { g.lineJoin = 'round'; g.lineWidth = lw || size * .28; g.strokeStyle = edge; g.strokeText(s, x, y); } g.fillStyle = fill; g.fillText(s, x, y); }
const shape = (fill, lw = 4, edge = INK) => { if (fill) { g.fillStyle = fill; g.fill(); } if (lw) { g.lineWidth = lw; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = edge; g.stroke(); } };
const P = f => { g.beginPath(); f(); }, ell = (x, y, a, b, f, lw, e) => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 6.284); shape(f, lw, e); }, box = (x, y, w, h, r, f, lw, e) => { g.beginPath(); g.roundRect(x, y, w, h, r); shape(f, lw, e); };
function burst(x, y, n, col, sp = 200, up = 80, r = 7, life = .7) { if (quiet) return; for (let i = 0; i < n && parts.length < 360; i++) { const a = Math.random() * 6.28, v = sp * (.3 + Math.random() * .7); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g: 600, r: r * (.5 + Math.random() * .6), c: Array.isArray(col) ? col[i % col.length] : col, t: life * (.6 + Math.random() * .6), l: life }); } }
// Keep short notices in the score column, clear of names, prompts and cargo.
let scrapeUntil = 0;
function pop(key, color = '#fff', amount = '') {
  const previous = pops.find(p => p.key === key && p.amount === amount);
  if (previous) { previous.life = 1.4; previous.count++; return; }
  pops.unshift({ key, amount, color, life: 1.4, count: 1 });
  pops.length = Math.min(3, pops.length);
}

/* World events -> sparkles, words and sound. Particles live in basket space. */
function event(e) {
  const [, k, x, y, a] = e; Sfx.play(k);
  if (k === 'go') resetEffects();
  else if (k === 'deflect') {
    Sfx.play('patched');
    burst(x, y, 16, ['#ffae45', '#fff'], 200, 70);
    pop('打碎咗！', '#ffdc71');
  }
  else if (k === 'pump' || k === 'relay') {
    const pump = k === 'pump', color = pump ? '#ffcf33' : '#a6f6ff';
    Sfx.play('patched');
    burst(x, y, 22, [color, '#fff'], 210, 150);
    if (pump && a) pop('風車泵 +{n} 燃料', color, a);
    else pop(pump ? '燃料已滿！' : '防雷罩開咗！', color);
  }
  else if (k === 'load') { burst(x, y, 14, ['#ff9d2e', '#ffd84a', '#3a2c40'], 170, 180); pop('+{n} 燃料', '#ffd84a', C.COAL); }
  else if (k === 'dunk') { burst(x, y, 26, ['#ff9d2e', '#ffd84a', '#fff'], 260, 200); pop('遠射入爐！', '#9dffcf'); }
  else if (k === 'catch') pop('接到！', '#a8ecff');
  else if (k === 'grab') { burst(x, y, 12, ['#fff', '#ffd84a'], 190, 40); }
  else if (k === 'kit') { burst(x, y, 16, ['#7ddc5a', '#fff'], 180, 60); pop('個籃補返好 +22', '#b4ff9c'); }
  else if (k === 'bird') { burst(x, y, 16, ['#fff', '#dfe6ee'], 220, 30, 8, 1); pop('走啦！'); }
  else if (k === 'hole') { burst(x, y, 14, ['#ff6b5a', '#fff'], 200); pop('穿窿喇！跳上去補', '#ffb0a0'); }
  else if (k === 'patched') { burst(x, y, 14, ['#7ddc5a', '#fff'], 150); pop('補好！', '#b4ff9c'); }
  else if (k === 'crash') { shake = 18; burst(x, y, 24, ['#a98a66', '#e8d6b8'], 300, 120, 10); pop(a ? '砰！撞山喇' : '砰！落得太快', '#ffb0a0'); }
  else if (k === 'bolt') { shake = 14; flash = .3; hatch = .28; pop('劈中喇！快啲離開黑雲', '#fff3a0'); }
  else if (k === 'rock') { shake = 12; burst(x, y, 24, ['#ff7a3c', '#5a3050'], 280, 80, 10); }
  else if (k === 'deliver') { receipt = { offset: x, points: a, age: 0 }; pop(a > 1 ? '山羊送到農場！+3' : '送到！+1', '#fff3a0'); }
  else if (k === 'scrape') { shake = Math.max(shake, 6); burst(-60, y, 10, ['#a98a66', '#e8d6b8'], 260, 60, 9); scrapeUntil = tm + 1.45; }
  else if (k === 'smash') { burst(x, y, 12, ['#b88a5a', '#e8c89a'], 200); }
  else if (k === 'baa') pop('咩～', '#fff');
  else if (k === 'butt') { burst(x, y, 10, ['#fff', '#ffd84a'], 220); pop('頂你！', '#ffd84a'); }
  else if (k === 'pull') { rescued = { side: Math.sign(x), age: 0 }; pop('拉返上嚟！', '#b4ff9c'); }
  else if (k === 'fall') pop(x < 0 ? '左邊跌咗出去！' : '右邊跌咗出去！', '#ffb0a0');
  else if (k === 'gust') shake = 8;
  else if (k === 'emo') emotes[x] = { t: 2.6, k: a };
}

/* ---------- characters ---------- */
function scarf(col) { P(() => { g.moveTo(-17, -29); g.quadraticCurveTo(0, -20, 18, -29); g.lineTo(18, -22); g.quadraticCurveTo(0, -13, -17, -22); g.closePath(); }); shape(col, 3); P(() => { g.moveTo(-15, -26); g.lineTo(-32, -22 + Math.sin(tm * 9) * 3); g.lineTo(-29, -14 + Math.sin(tm * 9) * 3); g.lineTo(-13, -20); g.closePath(); }); shape(col, 3); }
let tm = 0;
function eyes(x, y, d, r = 4, dead) { const bl = !dead && Math.sin(tm * 1.7 + x) > .985; for (const s of [x, x + d]) { if (dead) { g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.moveTo(s - 4, y - 4); g.lineTo(s + 4, y + 4); g.moveTo(s + 4, y - 4); g.lineTo(s - 4, y + 4); g.stroke(); } else if (bl) { g.fillStyle = INK; g.fillRect(s - 4, y - 1, 8, 3); } else { ell(s, y, r, r * 1.2, INK, 0); ell(s + 1.4, y - 1.6, 1.5, 1.5, '#fff', 0); } } }
/* kind 0 shiba, 1 cat, 2 frog, 3 penguin; origin at the feet, facing right */
function animal(kind, col, o) {
  const sw = o.hanging && !quiet ? Math.sin(tm * 8) * .8 : o.run ? Math.sin(o.step * .085) : 0, up = o.air ? 5 : 0, foot = [['#f0a04a'], ['#8d93a8'], ['#5fbf4a'], ['#ffae2e']][kind][0], arm = [['#f0a04a'], ['#8d93a8'], ['#5fbf4a'], ['#34385a']][kind][0], bob = o.run ? Math.abs(sw) * 3 : Math.sin(tm * 3 + kind) * .8;
  ell(-9 + sw * 9, -4 - up - Math.max(0, sw) * 5, 8, 5, foot, 3); ell(9 - sw * 9, -4 - up - Math.max(0, -sw) * 5, 8, 5, foot, 3);
  g.save(); g.translate(0, -bob);
  if (kind === 0) { P(() => { g.moveTo(-16, -18); g.quadraticCurveTo(-36, -22, -30, -38); g.quadraticCurveTo(-20, -40, -18, -28); }); shape('#f0a04a', 3.5); }
  if (kind === 1) { g.lineWidth = 11; g.strokeStyle = INK; g.beginPath(); g.moveTo(-14, -12); g.quadraticCurveTo(-34, -8, -31, -34 + Math.sin(tm * 4) * 4); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#8d93a8'; g.stroke(); }
  const body = ['#f0a04a', '#8d93a8', '#5fbf4a', '#34385a'][kind], belly = ['#fff0d6', '#eef0f6', '#d8f2a8', '#ffffff'][kind];
  box(-19, -36, 38, 34, 15, body, 4); ell(4, -15, 11, 11, belly, 0);
  /* head */
  g.translate(2, -42);
  if (kind === 0) { for (const s of [-1, 1]) P(() => { g.moveTo(s * 19, -8); g.lineTo(s * 17, -30); g.lineTo(s * 4, -20); g.closePath(); }), shape('#f0a04a', 4); }
  if (kind === 1) { for (const s of [-1, 1]) P(() => { g.moveTo(s * 20, -6); g.lineTo(s * 20, -32); g.lineTo(s * 3, -19); g.closePath(); }), shape('#8d93a8', 4); }
  if (kind === 2) { ell(-9, -20, 10, 10, body, 4); ell(12, -20, 10, 10, body, 4); }
  ell(0, -4, 23, 19, body, 4);
  if (kind === 0) { ell(7, 3, 14, 10, '#fff0d6', 0); eyes(-3, -6, 17, 4, o.dead); ell(9, 0, 4.5, 3.4, INK, 0); g.lineWidth = 2.5; g.strokeStyle = INK; g.beginPath(); g.arc(5, 4, 4, 0, 2.6); g.arc(13, 4, 4, .5, 3.1); g.stroke(); }
  if (kind === 1) { eyes(-3, -5, 17, 4.4, o.dead); P(() => { g.moveTo(5, 1); g.lineTo(13, 1); g.lineTo(9, 5); g.closePath(); }); shape('#ff8fb0', 0); g.lineWidth = 2; g.strokeStyle = INK; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(9 + s * 11, 4); g.lineTo(9 + s * 20, 2); g.moveTo(9 + s * 11, 7); g.lineTo(9 + s * 19, 9); } g.stroke(); g.fillStyle = '#5f657c'; for (const d of [-6, 0, 6]) g.fillRect(d - 1, -22, 4, 8); }
  if (kind === 2) { ell(-9, -20, 6, 6, '#fff', 0); ell(12, -20, 6, 6, '#fff', 0); eyes(-7, -20, 21, 3, o.dead); g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.arc(5, -4, 12, .2, 2.9); g.stroke(); ell(-10, 1, 4, 3, '#ff9db0', 0); ell(18, 1, 3, 3, '#ff9db0', 0); }
  if (kind === 3) { ell(6, -1, 15, 13, '#fff', 0); eyes(0, -5, 13, 3.6, o.dead); P(() => { g.moveTo(1, 0); g.lineTo(17, 2); g.lineTo(3, 8); g.closePath(); }); shape('#ffae2e', 2.5); }
  g.translate(-2, 42); scarf(col);
  if (o.carry) for (const s of [-1, 1]) { g.lineWidth = 13; g.strokeStyle = INK; g.beginPath(); g.moveTo(s * 14, -26); g.lineTo(s * 21, -64); g.stroke(); g.lineWidth = 7; g.strokeStyle = arm; g.stroke(); }
  else if (o.air) {
    for (const side of [-1, 1]) {
      P(() => { g.moveTo(14 * side, -22); g.lineTo(side * 30, -37); });
      shape(null, 13); shape(null, 7, arm);
    }
  }
  else if (o.use) { g.lineWidth = 12; g.strokeStyle = INK; g.beginPath(); g.moveTo(10, -24); g.lineTo(26, -36 + Math.sin(tm * 20) * 4); g.stroke(); g.lineWidth = 6; g.strokeStyle = arm; g.stroke(); }
  else ell(-12, -18, 6, 9, arm, 3);
  g.restore();
}
function thing(k, x, y, r = 0, s = 1) {   // origin at the bottom centre
  g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s);
  if (k === 'coal') { P(() => { g.moveTo(-17, -2); g.quadraticCurveTo(-24, -18, -11, -25); g.lineTo(11, -25); g.quadraticCurveTo(24, -18, 17, -2); g.closePath(); }); shape('#c9a36a', 4); for (const [a, b, c] of [[-8, -29, 7], [7, -30, 8], [0, -34, 7]]) ell(a, b, c, c * .85, '#4a4058', 3); g.fillStyle = '#4a4058'; g.fillRect(-7, -17, 14, 10); }
  else if (k === 'box') { box(-19, -30, 38, 30, 4, '#e2a765', 4); g.fillStyle = '#ff5f7e'; g.fillRect(-4, -28, 7, 26); g.fillRect(-17, -19, 34, 6); ell(-5, -33, 6, 4, '#ff5f7e', 3); ell(6, -33, 6, 4, '#ff5f7e', 3); }
  else if (k === 'kit') { box(-18, -25, 36, 25, 5, '#f4f4f4', 4); g.fillStyle = '#e8443a'; g.fillRect(-3.5, -21, 7, 17); g.fillRect(-9, -16, 18, 7); box(-8, -32, 16, 8, 3, null, 4); }
  else if (k === 'goat') { const w = Math.sin(tm * 14) * 4; g.lineWidth = 6; g.strokeStyle = INK; g.beginPath(); for (const [a, b] of [[-15, w], [-6, -w], [9, w], [17, -w]]) { g.moveTo(a, -14); g.lineTo(a + b, 0); } g.stroke(); for (const [a, b, c] of [[-14, -25, 13], [2, -27, 15], [14, -23, 12]]) ell(a, b, c, c, '#fffaf0', 4); for (const [a, b, c] of [[-14, -25, 11], [2, -27, 13], [14, -23, 10]]) ell(a, b, c, c, '#fffaf0', 0); ell(29, -34, 11, 9, '#fffaf0', 4); g.lineWidth = 5; g.strokeStyle = INK; g.beginPath(); g.arc(18, -46, 9, -.4, 1.9); g.stroke(); ell(31, -36, 2.5, 3, INK, 0); P(() => { g.moveTo(31, -26); g.lineTo(34, -16); g.lineTo(37, -27); }); shape('#e8dcc8', 2.5); }
  g.restore();
}
function gull(d) { const w = Math.sin(tm * (d.p < 3.4 && !d.dead ? 7 : 15) + d.id) * 20, f = d.p <= 0 ? Math.sign(d.tx) : -Math.sign(d.tx || 1), peck = d.p < 3.4 && d.p > 0 ? Math.sin(tm * 18) * .25 : 0; g.save(); g.translate(d.lx, d.ly); g.scale(f || 1, 1); if (d.dead) g.rotate(tm * 9); else g.rotate(peck); P(() => { g.moveTo(-6, -4); g.lineTo(-20, -6 - w); g.lineTo(10, -5); g.closePath(); }); shape('#b8c4d6', 4); ell(0, 0, 24, 13, '#fff', 4); ell(20, -9, 11, 10, '#fff', 4); ell(18, -6, 10, 8, '#fff', 0); P(() => { g.moveTo(29, -11); g.lineTo(46, -6); g.lineTo(29, -3); g.closePath(); }); shape('#ffae2e', 3); ell(23, -11, 2.6, 3, INK, 0); g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.moveTo(17, -18); g.lineTo(27, -14); g.stroke(); P(() => { g.moveTo(-6, 0); g.lineTo(-26, -4 - w * .9); g.lineTo(10, 1); g.closePath(); }); shape('#dbe3ee', 4); g.restore(); }

/* ---------- the balloon ---------- */
// Reuse the same weave and stitched seams under the basket and balloon transforms.
const weave = new Path2D(), seams = new Path2D();
for (let r = 0; r < 4; r++) {
  for (let x = -C.HB - 10 + (r % 2) * 15; x < C.HB + 10; x += 30) {
    const cx = x + 15, cy = 4 + r * 11;
    weave.moveTo(cx + 13 * Math.cos(.3), cy + 9 * Math.sin(.3));
    weave.ellipse(cx, cy, 13, 9, 0, .3, 2.84);
  }
}
for (let i = 1; i < 7; i++) {
  const q = Math.sin((i - 3.5) / 3.5 * 1.35) / Math.sin(1.35);
  seams.moveTo(q * 40, -216);
  seams.bezierCurveTo(q * 215, -150, q * 222, 40, q * 54, 178);
}

function rigging(W) {
  // The loaded side pulls straight. The unloaded line bows slightly.
  for (const side of [-1, 1]) {
    const load = clamp(.5 + side * W.tilt * 2.5, 0, 1);
    const slack = (1 - load) * 23;
    const x = side * (C.HB - 4);
    g.beginPath();
    g.moveTo(x, -30);
    g.quadraticCurveTo(side * 141, -88 + slack, side * 54, -146);
    g.moveTo(side * 196, -128); g.lineTo(side * 150, -190);
    g.moveTo(side * 84, -128); g.lineTo(side * 78, -160);
    shape(null, 7);
    shape(null, 3, load > .82 ? '#ffcf33' : '#e8c890');
    ell(side * 54, -146, 8, 8, '#e6a13c', 4);
    ell(side * 54, -146, 3, 3, INK, 0);
  }
}

function envelope(W) {
  const hot = clamp((W.heat - 20) / 50, 0, 1), sag = 1 - hot, puff = 1 + (quiet ? 0 : Math.sin(tm * 2) * .006) - sag * .05;
  g.save(); g.translate(0, -318); g.scale(1 + sag * .03, puff);
  const out = () => { g.moveTo(-54, 176); g.bezierCurveTo(-100, 110, -205, 70, -205, -40); g.bezierCurveTo(-205, -150, -110, -215, 0, -215); g.bezierCurveTo(110, -215, 205, -150, 205, -40); g.bezierCurveTo(205, 70, 100, 110, 54, 176); g.closePath(); };
  P(out); shape('#ff6b4a', 10); g.save(); P(out); g.clip();
  const st = ['#ff6b4a', '#fff1d2']; for (let i = 0; i < 7; i++) { g.fillStyle = st[i % 2]; const a = (i - 3.5) / 3.5, b = (i - 2.5) / 3.5, q = v => Math.sin(v * 1.35) / Math.sin(1.35); g.beginPath(); g.moveTo(q(a) * 40, -216); g.bezierCurveTo(q(a) * 215, -150, q(a) * 222, 40, q(a) * 54, 178); g.lineTo(q(b) * 54, 178); g.bezierCurveTo(q(b) * 222, 40, q(b) * 215, -150, q(b) * 40, -216); g.fill(); }
  g.lineWidth = 3; g.strokeStyle = 'rgba(112,42,38,.25)'; g.stroke(seams);
  g.fillStyle = '#ffcf33'; g.fillRect(-220, -62, 440, 44); g.fillStyle = INK; g.fillRect(-220, -66, 440, 5); g.fillRect(-220, -20, 440, 5); for (let i = -4; i <= 4; i++) { const x = i * 48; P(() => { g.moveTo(x, -56); g.lineTo(x + 14, -40); g.lineTo(x, -25); g.lineTo(x - 14, -40); g.closePath(); }); shape('#ff6b4a', 0); }
  g.setLineDash([7, 7]); g.lineWidth = 2; g.strokeStyle = '#9b542a';
  g.beginPath();
  for (const y of [-56, -25]) { g.moveTo(-205, y); g.lineTo(205, y); }
  g.stroke(); g.setLineDash([]);
  const gl = g.createRadialGradient(0, 170, 10, 0, 120, 260); gl.addColorStop(0, `rgba(255,225,110,${W.blast ? .75 : .18})`); gl.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = gl; g.fillRect(-230, -220, 460, 420);
  g.fillStyle = 'rgba(43,27,51,.13)'; g.beginPath(); g.ellipse(120, 10, 130, 250, .25, 0, 7); g.rect(230, -230, -460, 460); g.fill('evenodd'); g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(-104, -118, 26, 60, .62, 0, 7); g.fill(); g.restore();
  P(out); shape(null, 10); g.restore();
  for (const h of W.holes) { g.save(); g.translate(h.x, -262); P(() => { for (let i = 0; i < 9; i++) { const r = i % 2 ? 11 : 24; g.lineTo(Math.cos(i * .7) * r * 1.2, Math.sin(i * .7) * r); } g.closePath(); }); shape(INK, 5, '#ffe0a0'); if (h.p < 1) { g.lineWidth = 8; g.strokeStyle = '#7ddc5a'; g.beginPath(); g.arc(0, 0, 34, -1.57, -1.57 + 6.28 * (1 - h.p)); g.stroke(); } if (!quiet && parts.length < 360 && Math.random() < .35) parts.push({ x: h.x, y: -262, vx: Math.sign(h.x) * 160, vy: -30 + Math.random() * 60, g: -60, r: 9, c: 'rgba(255,255,255,.75)', t: .5, l: .5 }); g.restore(); }
}
function basketBack(W) {
  const H = C.HB; g.lineCap = 'round';
  rigging(W);
  box(-H, -C.RAIL - 2, H * 2, C.RAIL + 6, 6, '#a86a3c', 5); g.fillStyle = 'rgba(43,27,51,.28)'; g.fillRect(-H + 3, -C.RAIL, H * 2 - 6, C.RAIL);
  for (const q of G.PERCH) { box(q.x0 - 6, q.y, q.x1 - q.x0 + 12, 13, 5, '#d99a55', 4); }
  /* vent rope */
  const pull = W.vent ? 16 + Math.sin(tm * 20) * 2 : Math.sin(tm * 2) * 2; g.lineWidth = 7; g.strokeStyle = INK; g.beginPath(); g.moveTo(-104, -196); g.quadraticCurveTo(-136, -160, -140, -76 + pull); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#ff6fae'; g.stroke(); ell(-140, -62 + pull, 13, 13, null, 9); ell(-140, -62 + pull, 13, 13, null, 4, '#ff6fae');
  /* burner */
  const f = W.blast ? 1 : W.fuel > 0 ? .28 : 0; if (f) { const n = Math.sin(tm * 40) * 5 * f; for (const [c, k] of [['#ff6a2e', 1], ['#ffb52e', .7], ['#fff6c0', .4]]) { P(() => { const w = 24 * k * (.5 + f * .5), h = (150 * f + 14) * k + n; g.moveTo(-w, -74); g.quadraticCurveTo(-w * 1.5, -74 - h * .45, Math.sin(tm * 31) * 4, -74 - h); g.quadraticCurveTo(w * 1.5, -74 - h * .45, w, -74); }); shape(c, 0); } }
  box(-17, -78, 34, 14, 4, '#ffcf33', 4); box(-28, -66, 56, 64, 12, '#5b6b8c', 5); ell(0, -34, 17, 16, '#2b1b33', 4, '#c8d3e6'); if (W.fuel > 0) ell(0, -30, 11, 9 + Math.sin(tm * 15) * 1.5, W.blast ? '#ffe27a' : '#ff8a2e', 0);
  const fl = clamp(W.fuel / 100, 0, 1), low = W.fuel < 25; box(34, -66, 12, 62, 5, '#2b1b33', 3); g.fillStyle = low && (quiet || Math.sin(tm * 6) > 0) ? '#ff4b3a' : '#ffb52e'; g.fillRect(37, -8 - 54 * fl, 6, 54 * fl);
}
function basketFront(W) {
  const H = C.HB; box(-H - 8, -5, H * 2 + 16, 46, [4, 4, 22, 22], '#c98849', 6); g.save(); g.beginPath(); g.roundRect(-H - 5, -2, H * 2 + 10, 40, [4, 4, 20, 20]); g.clip(); g.lineWidth = 3; g.strokeStyle = 'rgba(90,48,28,.55)'; g.stroke(weave); g.restore();
  for (const s of [-1, 1]) box(s * (H + 1) - 9, -C.RAIL - 10, 18, C.RAIL + 18, 7, '#e0a35e', 5); box(-H - 10, -9, H * 2 + 20, 9, 4, '#e9b878', 4);
  for (const side of [-1, 1]) {
    const x = side * (H - 32);
    box(x - 9, -7, 18, 46, 5, '#955032', 3);
    ell(x, 4, 4, 4, '#ffcf79', 2);
    ell(x, 28, 4, 4, '#ffcf79', 2);
  }
  const cr = clamp((70 - W.hp) / 70, 0, 1); if (cr > 0) { g.lineWidth = 4; g.strokeStyle = INK; for (let i = 0; i < Math.ceil(cr * 6); i++) { const x = -190 + i * 74; g.beginPath(); g.moveTo(x, 2); g.lineTo(x + 9, 14); g.lineTo(x - 3, 22); g.lineTo(x + 8, 37); g.stroke(); } }
}
/* Draw the local badge first so a passing crewmate never displaces it. */
function labels(s, timerLimit, reserved) {
  const taken = [];
  const hanging = [0, 0];
  const crew = s.players.filter(q => q.m.n).sort((a, b) => Number(b.p === s.me) - Number(a.p === s.me));
  for (const {p, m} of crew) {
    const mine = p === s.me, col = COL[m.slot], call = emotes[m.slot];
    // Timers use upright side columns. A tilted basket must not carry them
    // down into the village guide, or across a rail signal or pull prompt.
    const side = Math.sign(m.hx || p.x);
    const x = p.hang ? side * (C.HB + 208) : p.x;
    const railY = Math.min(timerLimit, side * C.HB * Math.sin(s.W.tilt) + 48);
    const head = p.hang ? railY - 40 * hanging[side > 0 ? 1 : 0]++ : p.y - (m.carry ? 130 : 90);
    const timer = p.hang && m.hang > 0 ? ' · ' + Math.ceil(m.hang) + tr('秒爬返') : '';
    const identity = m.localSeat ? m.n : 'P' + (m.slot + 1) + (mine ? tr(' 你') : timer ? '' : ' ' + Array.from(Lang.name(m)).slice(0, 6).join(''));
    const caption = identity + timer;
    if (p.hang) { g.save(); g.rotate(-s.W.tilt); }
    g.font = '20px ' + FONT;
    const width = Math.min(164, g.measureText(caption).width + 20);
    const w = call ? Math.max(width, 112) : width;
    let y = head;
    const overlaps = r => Math.abs(x - r.x) < (w + r.w) / 2 + 6 && y + 20 > r.top && y - (call ? 58 : 20) < r.bottom;
    while (taken.some(overlaps)) y -= 40;
    const rect = {x, w, top: y - (call ? 58 : 20), bottom: y + 20};
    taken.push(rect);
    if (p.hang) reserved.push({...rect, half:w / 2});
    if (mine && !p.hang) {
      P(() => { g.moveTo(x - 10, y + 15); g.lineTo(x + 10, y + 15); g.lineTo(x, y + 26); g.closePath(); });
      shape(col, 4);
    }
    box(x - width / 2, y - 15, width, 30, 10, mine ? col : INK, 3, mine ? INK : col);
    g.font = '20px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = mine ? INK : '#fff'; g.fillText(caption, x, y + 1, width - 14);
    if (call) {
      box(x - 56, y - 55, 112, 34, 12, '#fff', 3);
      txt(tr(EMO[call.k]), x, y - 37, 21, INK, 'center', null);
    }
    if (p.hang) g.restore();
  }
}
function player(p, m, tilt) {
  const col = COL[m.slot]; g.save();
  if (p.hang) { g.translate(p.x + Math.sign(p.x) * 26, 96); g.lineWidth = 8; g.strokeStyle = INK; g.beginPath(); g.moveTo(-Math.sign(p.x) * 26, -96); g.lineTo(0, -60); g.stroke(); g.lineWidth = 4; g.strokeStyle = '#e8c890'; g.stroke(); g.rotate(-tilt + (quiet ? 0 : Math.sin(tm * 3) * .13)); } else g.translate(p.x, p.y);
  if (p.inv > 0) g.globalAlpha = quiet ? .85 : .87 + .13 * Math.sin(tm * 11);
  if (p.on && !p.hang) {
    ell(0, -1, 25, 5, 'rgba(43,27,51,.27)', 0);
    const lean = clamp(p.vx / 1800 - tilt * .65, -.21, .21);
    g.rotate(quiet || m.carry ? 0 : lean);
  }
  g.save(); g.scale(p.f < 0 ? -1.12 : 1.12, 1.12); if (!quiet && p.stun > 0) g.rotate(Math.sin(tm * 26) * .22); animal(m.sk, col, { run: Math.abs(p.vx) > 40 && p.on, step: p.step, air: !p.on && !p.hang, carry: m.carry || p.hang, hanging: p.hang, use: p.use, dead: p.stun > 0 }); g.restore();
  if (m.carry) thing(m.carry, 0, m.carry === 'goat' ? -76 : -74, Math.sin(tm * 6) * .04);
  g.globalAlpha = 1;
  g.restore();
}

/* ---------- landscape ---------- */
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t))})`; };
function palette(W) { if (W.lv < 5) return PAL[W.lv]; const d = Math.max(0, W.b.x) / (C.SEG * 7), i = Math.floor(d), t = clamp((d - i - .75) * 4, 0, 1), a = PAL[i % 5], b = PAL[(i + 1) % 5]; return a.map((c, k) => mix(c, b[k], t)); }
function backdrop(W, k, c) {
  const w = view.w, h = view.h, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h); const look = W.lv < 5 ? W.lv : Math.floor(Math.max(0, W.b.x) / (C.SEG * 7)) % 5;
  if (look === 4) { g.fillStyle = '#fff'; for (let i = 0; i < 80; i++) { g.globalAlpha = .3 + .6 * Math.abs(Math.sin(tm + i)); const z = i % 6 ? 3 : 5; g.fillRect(rnd(i, 1, 1, 1) * w, rnd(i, 2, 2, 2) * h * .7, z, z); } g.globalAlpha = 1; }
  g.globalAlpha = .35; ell(w * .78, h * .3, 120, 120, c[6], 0); g.globalAlpha = 1; ell(w * .78, h * .3, 76, 76, c[6], 0);
  for (const [f, a, col, sz] of [[.08, 230, c[2], 1], [.2, 130, c[3], 2]]) { const y0 = h - 40 - (k.y + 690) * f * .7; g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 30; x += 30) { const X = (x + k.x * f) * .004 * sz; let v = Math.sin(X) * .5 + Math.sin(X * 2.3 + sz) * .3; if (look === 2 || look === 4) v = Math.abs(((X * .7) % 2 + 2) % 2 - 1) * 1.6 - .5; g.lineTo(x, y0 - a * (.8 + v)); } g.lineTo(w, h); g.fill(); }
  g.fillStyle = '#fff'; g.globalAlpha = look === 3 || look === 4 ? .16 : .6; for (let i = 0; i < 9; i++) { const f = .12 + (i % 3) * .08, x = ((rnd(i, 3, 3, 3) * 2400 - k.x * f) % 2400 + 2400) % 2400 - 300, y = ((rnd(i, 4, 4, 4) * 1300 - k.y * f) % 1300 + 1300) % 1300 - 200, s = 1 + (i % 3) * .45; g.beginPath(); for (const [a, b, r] of [[0, 0, 34], [38, -14, 42], [82, -2, 34], [40, 8, 40]]) { g.moveTo(x + a * s + r * s, y + b * s); g.arc(x + a * s, y + b * s, r * s, 0, 7); } g.fill(); } g.globalAlpha = 1;
}
function winds(W, L, T, R, B) {
  for (let i = 0; i < C.BANDS; i++) { const y1 = -i * C.BAND, y0 = y1 - C.BAND; if (y1 < T || y0 > B) continue;
    for (let s = Math.floor(L / C.SEG); s <= Math.floor(R / C.SEG); s++) { const v = G.seg(W, s).wind[i], x0 = s * C.SEG, bad = v < 0, fast = v >= 175; g.strokeStyle = bad ? '#ff4d6a' : fast ? '#fffbe0' : '#ffffff'; g.fillStyle = g.strokeStyle; g.lineCap = 'round';
      const n = fast ? 12 : 8; for (let j = 0; j < n; j++) { const sp = v * 1.6, len = 34 + Math.abs(v) * .5, x = x0 + ((rnd(s, i, j, 1) * C.SEG + W.T * sp) % C.SEG + C.SEG) % C.SEG, y = y0 + 34 + (j + rnd(s, i, j, 2)) / n * 240; if (x < L - 200 || x > R + 200) continue; const e = Math.min(1, (x - x0) / 140, (x0 + C.SEG - x) / 140); g.globalAlpha = e * (bad ? .75 : fast ? .8 : .4); g.lineWidth = fast ? 6 : 4; const d = Math.sign(v), wv = Math.sin(tm * 2 + j) * 5; g.beginPath(); g.moveTo(x - d * len, y); g.quadraticCurveTo(x - d * len * .5, y + wv, x, y); g.stroke(); if (fast || bad) { g.beginPath(); g.moveTo(x + d * 13, y); g.lineTo(x - d * 5, y - 9); g.lineTo(x - d * 5, y + 9); g.fill(); } } } }
  g.globalAlpha = 1;
}
function cloudBlob(x, y, w, h, col, seed) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 11; i++) { const a = i / 10, r = h * (.42 + rnd(seed, i, 1, 1) * .22), px = x - w + a * w * 2, py = y + (rnd(seed, i, 2, 2) - .5) * h * .3 + Math.sin(tm * .8 + i) * 5; g.moveTo(px + r, py); g.arc(px, py, r, 0, 7); } g.fill(); }
function land(W, L, T, R, B, c) {
  const s0 = Math.floor(L / C.SEG) - 1, s1 = Math.floor(R / C.SEG) + 1, look = W.lv < 5 ? W.lv : Math.floor(Math.max(0, W.b.x) / (C.SEG * 7)) % 5;
  if (B > -1300) { const pts = []; for (let x = Math.floor(L / 24) * 24 - 24; x < R + 48; x += 24) pts.push([x, -G.ground(W, x)]);
    for (let x = Math.ceil(L / 190) * 190 - 190; x < R + 190; x += 190) { const r = rnd(x / 190 | 0, W.lv, 3, 3), gy = -G.ground(W, x), sl = Math.abs(G.ground(W, x + 40) - G.ground(W, x - 40)); if (r < .6 && sl < 50 && !nearVillage(W, x)) tree(x, gy + 6, .8 + r, look, r); }
    g.beginPath(); g.moveTo(pts[0][0], B + 20); for (const p of pts) g.lineTo(p[0], p[1]); g.lineTo(pts[pts.length - 1][0], B + 20); g.closePath(); g.fillStyle = c[4]; g.fill(); g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1] + 8) : g.moveTo(p[0], p[1] + 8)); g.lineWidth = 26; g.strokeStyle = INK; g.stroke(); g.lineWidth = 16; g.strokeStyle = c[5]; g.stroke();
    g.fillStyle = 'rgba(0,0,0,.13)'; for (let i = Math.floor(L / 90); i < R / 90; i++) { const x = i * 90 + 30, y = -G.ground(W, x) + 60 + rnd(i, 7, 7, 7) * 200; g.beginPath(); g.ellipse(x, y, 16 + rnd(i, 8, 1, 1) * 18, 9, 0, 0, 7); g.fill(); } }
  for (let s = s0; s <= s1; s++) { const o = G.seg(W, s); if (o.village) village(W, o.village, look); if (o.cloud) { const y = -(o.cloud.b + .5) * C.BAND; cloudBlob(o.cloud.x, y - 8, o.cloud.w, 330, INK, s); cloudBlob(o.cloud.x, y, o.cloud.w - 8, 300, '#4e4a72', s); cloudBlob(o.cloud.x, y - 34, o.cloud.w - 60, 190, '#6d6894', s + 50); for (let i = -1; i <= 1; i++) if (quiet ? i === 0 : Math.sin(tm * 5 + i * 2 + s) > .2) { const x = o.cloud.x + i * o.cloud.w * .55; P(() => { g.moveTo(x + 8, y - 60); g.lineTo(x - 22, y + 8); g.lineTo(x - 2, y + 8); g.lineTo(x - 14, y + 66); g.lineTo(x + 26, y - 14); g.lineTo(x + 4, y - 14); g.closePath(); }); shape('#ffe14a', 5); } } }
  if (LEVELS[W.lv].len < 1e5) { const x = LEVELS[W.lv].len * C.SEG; if (x > L - 200 && x < R + 200) { for (let y = Math.floor(T / 60) * 60; y < B; y += 60) for (let i = 0; i < 2; i++) { g.fillStyle = ((y / 60 & 1) ^ i) ? '#fff' : INK; g.fillRect(x + i * 30 - 30, y, 30, 60); } box(x - 90, clamp(W.b.y - 260, T, B), 180, 84, 14, '#ff5f7e', 6); txt(tr('終點'), x, clamp(W.b.y - 260, T, B) + 43, 50); } }
}
function nearVillage(W, x) { const v = G.seg(W, Math.floor(x / C.SEG)).village; return v && Math.abs(x - v.x) < v.w + 60; }
function tree(x, y, s, look, r) { g.save(); g.translate(x, y); g.scale(s, s); if (look === 1 && r < .16) { P(() => { g.moveTo(-26, 0); g.lineTo(-16, -120); g.lineTo(16, -120); g.lineTo(26, 0); g.closePath(); }); shape('#fff1d2', 5); P(() => { g.moveTo(-20, -118); g.lineTo(0, -146); g.lineTo(20, -118); g.closePath(); }); shape('#d8574a', 5); g.translate(0, -118); g.rotate(tm * 1.4); for (let i = 0; i < 4; i++) { g.rotate(1.571); box(-6, -78, 17, 70, 3, '#ffe0a0', 4); } ell(0, 0, 7, 7, INK, 0); }
  else if (look === 2) { box(-6, -24, 12, 26, 2, '#6b4a4a', 4); for (const [a, b] of [[34, -18], [27, -46], [19, -72]]) { P(() => { g.moveTo(-a, b); g.lineTo(0, b - 44); g.lineTo(a, b); g.closePath(); }); shape('#5a86a8', 4); } P(() => { g.moveTo(-9, -96); g.lineTo(0, -116); g.lineTo(9, -96); g.closePath(); }); shape('#fff', 4); }
  else if (look === 4) { P(() => { g.moveTo(-22, 0); g.lineTo(-10, -44); g.lineTo(2, -26); g.lineTo(14, -60); g.lineTo(26, 0); g.closePath(); }); shape('#4a2a4e', 4); }
  else { box(-7, -44, 14, 46, 3, look === 3 ? '#4a3a52' : '#8a5a3c', 4); const c = ['#4aa84e', '#e08a3c', '', '#5a6a5e'][look]; for (const [a, b, q] of [[-20, -54, 24], [20, -56, 24], [0, -82, 29]]) ell(a, b, q, q, c, 4); for (const [a, b, q] of [[-20, -54, 21], [20, -56, 21], [0, -80, 26]]) ell(a, b, q, q, c, 0); } g.restore(); }
function village(W, v, look) {
  const y = -74; for (const [d, s, col] of [[-210, 1, '#ff8f6b'], [205, 1.15, '#5fb8d8'], [-150, .75, '#ffcf5a']]) { g.save(); g.translate(v.x + d, y + 6); g.scale(s, s); box(-38, -62, 76, 64, 3, '#fff4dc', 5); P(() => { g.moveTo(-50, -58); g.lineTo(0, -108); g.lineTo(50, -58); g.closePath(); }); shape(col, 5); box(-9, -34, 20, 36, 3, '#8a5a3c', 4); box(-30, -48, 14, 14, 2, look > 2 ? '#ffe27a' : '#9ad8ee', 3); g.restore(); }
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#fff' : '#ff5f7e'; g.fillRect(v.x - v.w + i * v.w * 2 / 9, y - 6, v.w * 2 / 9 + 1, 16); } box(v.x - v.w, y - 6, v.w * 2, 16, 4, null, 5);
  g.globalAlpha = .16 + .1 * Math.sin(tm * 4); const gr = g.createLinearGradient(0, y - 900, 0, y); gr.addColorStop(0, 'rgba(255,240,150,0)'); gr.addColorStop(1, '#fff3a0'); g.fillStyle = gr; g.fillRect(v.x - v.w, y - 900, v.w * 2, 900); g.globalAlpha = 1; g.lineWidth = 7; g.strokeStyle = INK; g.beginPath(); g.moveTo(v.x, y - 6); g.lineTo(v.x, y - 128); g.stroke(); box(v.x, y - 128, 78, 46, 5, '#ff5f7e', 5); thing('box', v.x + 39, y - 88, 0, .8);
}
function pickup(o, W) {
  const y = G.bob(o, W.T); if (o.st) return thing('goat', o.x, y); const c = { coal: '#ffb52e', box: '#ff6fae', kit: '#7ddc5a' }[o.k]; g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.moveTo(o.x, y - 14); g.lineTo(o.x, y - 40); g.stroke(); ell(o.x, y - 62, 21, 24, c, 4); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(o.x - 8, y - 70, 5, 8, .4, 0, 7); g.fill(); thing(o.k, o.x, y + 18);
}
function storm(W, k) {
  const x = W.storm - k.x + view.ox; if (x < -160) return; const gr = g.createLinearGradient(x - 500, 0, x + 60, 0); gr.addColorStop(0, '#1d1230'); gr.addColorStop(.8, 'rgba(48,30,74,.95)'); gr.addColorStop(1, 'rgba(60,40,90,0)'); g.fillStyle = gr; g.fillRect(-10, 0, Math.max(0, x + 70), view.h);
  for (let i = 0; i < 16; i++) { const y = (i + .5) / 16 * view.h, r = 74 + 26 * Math.sin(i * 2.3 + tm * 1.6), dx = Math.sin(tm * 1.1 + i * 1.7) * 26; ell(x - 30 + dx, y, r + 6, r + 6, INK, 0); } for (let i = 0; i < 16; i++) { const y = (i + .5) / 16 * view.h, r = 74 + 26 * Math.sin(i * 2.3 + tm * 1.6), dx = Math.sin(tm * 1.1 + i * 1.7) * 26; ell(x - 36 + dx, y, r, r, i % 2 ? '#4a3270' : '#5c3f88', 0); }
  if (!quiet && Math.sin(tm * 7) > .7) { g.lineWidth = 7; g.strokeStyle = '#ffe98a'; g.beginPath(); let y = view.h * .2, xx = x - 40; g.moveTo(xx, y); for (let i = 0; i < 7; i++) g.lineTo(xx += (rnd(i, Math.floor(tm * 7), 1, 1) - .4) * 70, y += 54); g.stroke(); }
}

/* s: {W, b, me, players:[{p,m}], ctx, aim, t, dt, touch, menu} */
function frame(s) {
  quiet = motionPreference.matches;
  if (quiet) { shake = flash = hatch = 0; parts.length = 0; }
  if (receipt && (receipt.age += s.dt) >= 1.45) receipt = null;
  if (rescued && (rescued.age += s.dt) >= 1.15) rescued = null;
  const { W, b, dt } = s; tm = s.t; shift += ((s.menu ? 390 : 0) - shift) * (quiet ? 1 : Math.min(1, dt * 3)); const k = camOf(b), c = palette(W); for (const q in emotes) if ((emotes[q].t -= dt) <= 0) delete emotes[q]; shake = Math.max(0, shake - dt * 34); flash = Math.max(0, flash - dt); hatch = Math.max(0, hatch - dt);
  g.setTransform(view.s, 0, 0, view.s, 0, 0); g.globalAlpha = 1; backdrop(W, k, c);
  const L = k.x - view.ox, T = k.y - view.oy, R = L + view.w, B = T + view.h; g.save(); g.translate(-L + (Math.random() - .5) * shake, -T + (Math.random() - .5) * shake);
  winds(W, L, T, R, B); land(W, L, T, R, B, c); if (W.ph !== 'lobby') for (let q = Math.floor(L / C.SEG); q <= Math.floor(R / C.SEG); q++) for (const o of G.seg(W, q).picks) if (!W.gone[o.id] && o.x > L - 60 && o.x < R + 60) pickup(o, W);
  for (const o of W.fall) thing(o.k, o.x + (o.ex || 0), o.y + (o.ey || 0), tm * 5);
  for (const o of W.rocks) { const y = o.y + (o.ey || 0); if (y < T) txt('▼', o.x, T + 60, 44, '#ff8a5a'); else { for (let i = 1; i < 5; i++) ell(o.x + Math.sin(tm * 20 + i) * 4, y - i * 26, 22 - i * 4, 22 - i * 4, i % 2 ? '#ffb52e' : '#ff6a2e', 0); ell(o.x, y, 25, 23, '#5a3050', 5); ell(o.x - 6, y - 5, 7, 5, '#ff7a3c', 0); } }
  // Keep the crew readable even after the storm catches up.
  g.save(); g.translate(L, T); storm(W, k); g.restore();
  // Only lift the HUD. Leave the camera, world bounds and input transform alone.
  // The guide bar ends 61 units above its baseline. Keep another 8 CSS px
  // clear of the actual cards, including when they wrap or the camera shakes.
  const guideBottom = s.cues
    ? Math.min(B, T + (SeatUI.top() - 8) / view.css - shake / 2 + 61) : B;
  // A raised village bar goes behind hanging crew, never over their faces.
  const villages = [];
  if (W.ph === 'play' && guideBottom <= -40) {
    for (let q = Math.floor(L / C.SEG); q <= Math.floor(R / C.SEG); q++) {
      const v = G.seg(W, q).village;
      if (v && v.x + v.w >= L && v.x - v.w <= R) villages.push(v);
    }
    if (s.cues) villageBars(villages, guideBottom - 82);
  }
  g.save(); g.translate(b.x, b.y); g.rotate(W.tilt); envelope(W); basketBack(W);
  const hint = W.ph === 'play' ? flightHint(W, s, tm < scrapeUntil && W.b.vy >= -1) : '';
  if (hint.includes(Lang.en ? 'burner' : '中間個爐')) {
    box(-34, -84, 68, 89, 14, null, 8, INK);
    box(-34, -84, 68, 89, 14, null, 5, '#ffcf33');
  }
  for (const o of W.items) thing(o.k, o.x + (o.ex || 0), o.y + (o.ey || 0), o.y < -8 ? tm * 5 : 0, (o.k === 'goat' && o.vx < 0) ? 1 : 1);
  for (const q of s.players) if (q.p !== s.me) player(q.p, q.m, W.tilt); const mq = s.players.find(q => q.p === s.me); if (mq) player(mq.p, mq.m, W.tilt);
  basketFront(W);
  if (W.ph === 'play' && W.job?.kind === 'pump') {
    for (const side of [-1, 1]) {
      const value = side < 0 ? W.job.a : W.job.b, x = side < 0 ? -218 : 130;
      box(x, 2, 88, 14, 6, '#ffcf33', 3);
      if (value > 0) box(x, 2, 88 * value, 14, 6, '#19d596', 0);
      txt(value >= 1 ? '✓' : '▼', x + 44, 32, 20, value >= 1 ? '#91ffcf' : '#ffcf33');
    }
  }
  for (const h of W.hooks) { const o = s.players.find(q => q.id === h.by); if (!o) continue; const m = o.p, ax = m.x + m.f * 14, ay = m.y - 36; g.lineWidth = 6; g.strokeStyle = INK; g.beginPath(); g.moveTo(ax, ay); g.lineTo(h.x, h.y); g.stroke(); g.lineWidth = 2.5; g.strokeStyle = '#fff1d2'; g.stroke(); if (h.c) thing(h.c, h.x, h.y + 16); g.save(); g.translate(h.x, h.y); g.rotate(Math.atan2(h.uy, h.ux)); g.lineWidth = 10; g.strokeStyle = INK; g.beginPath(); g.arc(0, 0, 11, -1.9, 1.9); g.stroke(); g.lineWidth = 4.5; g.strokeStyle = '#dfe6f2'; g.stroke(); g.restore(); }
  for (const d of W.birds) gull({ ...d, lx: d.lx + (d.ex || 0), ly: d.ly + (d.ey || 0) });
  if (s.cues) SeatUI.trajectories(g, s.cues, W.tilt, guideBottom - b.y - 61);
  else if (s.aim) { const a = s.aim; g.lineWidth = 3; if (a.throw) { let { x, y, vx, vy } = a; for (let i = 0; i < 16; i++) { for (let q = 0; q < 3; q++) { vy += 1300 / 60; x += vx / 60; y += vy / 60; } g.globalAlpha = 1 - i / 18; ell(x, y, 6 - i * .2, 6 - i * .2, '#fff', 2.5); } } else { for (let i = 1; i < 12; i++) { g.globalAlpha = .75 - i * .045; ell(a.x + a.vx * i * 46, a.y + a.vy * i * 46, 4, 4, '#fff', 2); } if (a.lock) { g.globalAlpha = 1; g.lineWidth = 4; g.strokeStyle = '#ffcf33'; g.beginPath(); g.arc(a.x + a.lx, a.y + a.ly, 40 + Math.sin(tm * 8) * 4, 0, 7); g.stroke(); } } g.globalAlpha = 1; }
  if (!quiet && parts.length < 360 && Math.random() < dt * (W.blast ? 0 : 5) && W.fuel > 0) parts.push({ x: 0, y: -84, vx: 0, vy: -90, g: -10, r: 6, c: 'rgba(255,255,255,.5)', t: .7, l: .7 }); if (W.vent && !quiet && parts.length < 360) parts.push({ x: (Math.random() - .5) * 80, y: -534, vx: (Math.random() - .5) * 200, vy: -240, g: 0, r: 13, c: 'rgba(255,255,255,.7)', t: .5, l: .5 });
  parts = parts.filter(p => { p.t -= dt; if (p.t <= 0) return false; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = clamp(p.t / p.l * 1.6, 0, 1); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); return true; }); g.globalAlpha = 1;
  const reserved = [];
  if (W.ph === 'play') railSignals(s.players, W.tilt, reserved);
  // Highest point of a rising receipt is baseline - 174. Allow for the badge.
  labels(s, s.cues ? Math.min(55, guideBottom - b.y - 202) : 55, reserved);
  g.rotate(-W.tilt);
  pops = pops.filter(p => (p.life -= dt) > 0);
  if (s.ctx && !s.cues) { const p = s.me, no = s.ctx.k === 'no', t = (no || s.touch ? '' : s.pad ? 'X  ' : 'F  ') + Lang.action(W, s.ctx); g.font = `22px ${FONT}`; const w = g.measureText(t).width + 30, x = p.x * Math.cos(W.tilt) - p.y * Math.sin(W.tilt), y = 72; box(x - w / 2, y, w, 40, 11, no ? '#6b6078' : INK, 4, no ? '#b0a6bc' : '#ffcf33'); txt(t, x, y + 21, 22, no ? '#eee' : '#ffe9a0', 'center', null); }
  if (hatch > 0) { for (const [w, q] of [[18, 'rgba(170,190,255,.7)'], [7, '#fff']]) { g.lineWidth = w; g.strokeStyle = q; g.beginPath(); let x = 60, y = -640; g.moveTo(x, y); for (let i = 0; i < 8; i++) g.lineTo(x = (rnd(i, Math.floor(tm * 30), 1, 2) - .5) * 160 * (1 - i / 9), y += 76); g.stroke(); } }
  g.restore(); if (W.ph === 'play') guide(W, s, L, R, guideBottom, villages, reserved); g.restore();
  if (flash > 0) { g.fillStyle = `rgba(240,240,255,${flash * 2})`; g.fillRect(0, 0, view.w, view.h); }
  if (W.ph === 'play') hud(W, hint);
}
/* Villages below the screen still show along its bottom edge, and a carried parcel shows where it would land. */
function villageBars(villages, y) {
  for (const v of villages) {
    box(v.x - v.w, y, v.w * 2, 18, 6, '#ff5f7e', 5);
    thing('box', v.x, y, 0, .9);
  }
}
function guide(W, s, L, R, B, villages, reserved) {
  const y = B - 96;
  const a = s.aim;
  const landing = a?.throw && s.players.some(q => q.p === s.me && (q.m.carry === 'box' || q.m.carry === 'goat'))
    ? G.landing(W, a.x, a.y, a.vx, a.vy) : null;
  // Reserve horizontal space in priority order: aim, score, village text.
  // The actual landing ring and village boundaries stay at world coordinates.
  const occupied = [];
  // In short windows the text row can reach the tilted basket and rail signals.
  if (s.cues && y - 36 < s.b.y + 125) occupied.push({ x: s.b.x, half: C.HB + 110 });
  function place(preferred, half, obstacles = occupied) {
    const left = L + half + 5, right = R - half - 5;
    const x = clamp(preferred, left, right);
    const fits = at => at >= left && at <= right &&
      obstacles.every(r => Math.abs(at - r.x) >= half + r.half + 6);
    let best = x;
    if (!fits(x)) {
      let distance = Infinity;
      for (const r of obstacles) for (const side of [-1, 1]) {
        const at = r.x + side * (half + r.half + 8);
        if (fits(at) && Math.abs(at - x) < distance) { best = at; distance = Math.abs(at - x); }
      }
    }
    occupied.push({ x: best, half });
    return best;
  }
  // Keep the simulation's ring and trajectory fixed. Only slide the caption
  // if a rail or badge crosses its row, then reserve it for the lower priorities.
  let ringY, captionX, captionY;
  if (landing) {
    ringY = Math.min(-G.ground(W, landing.x), y + 14);
    captionY = ringY - (landing.ok ? 72 : 34);
    const row = captionY - s.b.y;
    const blockers = reserved.filter(r => row + 26 > r.top && row - 26 < r.bottom)
      .map(r => ({x:s.b.x + r.x, half:r.half}));
    captionX = place(landing.x, 60, blockers);
    if (captionX !== landing.x) occupied.push({x:landing.x, half:40});
  }
  deliveryMark(s.b, B, place);
  if (!s.cues) villageBars(villages, y + 14);
  for (const v of villages) {
    txt(tr('▼ 村莊喺下面 ▼'), place(v.x, 105), y - 36, 24, '#ffe9f0');
  }
  if (landing) {
    const c = landing.ok ? '#7ddc5a' : '#ffffff';
    ell(landing.x, ringY, 34, 11, null, 9);
    ell(landing.x, ringY, 34, 11, null, 5, c);
    txt(landing.ok ? tr('掟得！') : '▼', captionX, captionY, landing.ok ? 30 : 24, c);
  }
}
let lowT = 0;
function bar(x, y, w, v, col, label) { box(x, y, w, 28, 9, INK, 0); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x + 5, y + 5, w - 10, 18); g.fillStyle = col; g.fillRect(x + 5, y + 5, (w - 10) * clamp(v, 0, 1), 18); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 5, y + 5, (w - 10) * clamp(v, 0, 1), 5); txt(label, x + 12, y + 15, 18, '#fff', 'left', INK, 5); }
function hud(W, hint) {
  const w = view.w, k = 1, L = LEVELS[W.lv], gl = G.goals(W), endless = L.len > 1e5, t = W.T - W.t0; g.save(); if (view.css < .55) { const z = .55 / view.css; g.scale(z, z); hudIn(W, hint, view.w / z, view.h / z, L, gl, endless, t); } else hudIn(W, hint, view.w, view.h, L, gl, endless, t); g.restore();
}
// The two lanes show either parallel deck switches or a sequential relay.
function routeHud(W, slim, w) {
  const job = W.job;
  const brief = G.routeBrief(W);
  if (!job && !W.shield && !brief) return 0;
  g.save();
  g.translate(20, slim ? 350 : 154);
  const size = clamp((w - 216) / 336, .55, 1);
  g.scale(size, size);
  function fit(key, max, size = 23) {
    const text = tr(key);
    g.font = size + 'px ' + FONT;
    return Math.min(size, size * max / g.measureText(text).width);
  }
  if (brief) {
    const y = job ? 106 : W.shield ? 48 : 0;
    box(0, y, 336, 76, 14, 'rgba(43,27,51,.92)', 0);
    txt(tr(brief[0]), 14, y + 21, fit(brief[0], 308), '#ffcf33', 'left', null);
    txt(tr(brief[1]), 14, y + 53, fit(brief[1], 308), '#fff', 'left', null);
  }
  if (!job && W.shield) {
    box(0, 0, 206, 40, 12, INK, 0);
    txt(tr('防雷罩  ') + Math.ceil(W.shield) + tr(' 秒'), 103, 21, 24, '#a6f6ff', 'center', null);
  } else if (job) {
    const pump = job.kind === 'pump', color = pump ? '#ffcf33' : '#a6f6ff';
    let label = pump ? '踩兩邊地板補煤' : '接力開防雷罩';
    if (!pump && job.a === 1 && W.blast) label = '鬆開爐火再放氣';
    if (!pump && job.a < 1 && W.vent) label = '停放氣，先噴火';
    box(0, 0, 336, 98, 14, 'rgba(43,27,51,.94)', 0);
    txt(tr(label), 12, 23, fit(label, 230, 25), color, 'left', null);
    txt(Math.ceil(job.left) + tr(' 秒'), 322, 23, 23, job.left < 4 ? '#ff9581' : '#fff', 'right', null);
    const lane = (x, value, title, locked) => {
      box(x, 45, 150, 41, 8, locked ? '#574b66' : '#60466d', 0);
      if (value > 0) box(x, 45, 150 * value, 41, 8, '#158366', 0);
      txt(tr(value >= 1 ? '完成 ✓' : title), x + 75, 66, fit(title, 132), locked ? '#ded5e4' : '#fff');
    };
    lane(12, job.a, pump ? '◀ 左邊' : '① 中間噴火', false);
    lane(174, job.b, pump ? '右邊 ▶' : '② 左邊放氣', !pump && job.a < 1);
  }
  g.restore();
  return size * ((job ? 108 : W.shield ? 50 : 0) + (brief ? 86 : 0));
}
function hudIn(W, hint, w, h, L, gl, endless, t) {
  const low = W.fuel < 25; bar(20, 18, 250, W.hp / 100, W.hp < 35 ? '#ff4b3a' : '#7ddc5a', tr('個籃 ') + Math.ceil(W.hp)); bar(20, 54, 250, W.fuel / 100, low && (quiet || Math.sin(tm * 6) > 0) ? '#ff4b3a' : '#ffb52e', tr('燃料 ') + Math.ceil(W.fuel));
  // Both valves may be open together. Show this even without particles or audio.
  if (W.blast) txt(tr('▲噴火'), 198, 69, 18, '#ffe589', 'right', INK, 5);
  if (W.vent) txt(tr('▼放氣'), 260, 69, 18, '#a8ecff', 'right', INK, 5);
  thing('box', 42, 130, 0, .95); txt(String(W.score), 74, 114, 38, '#fff', 'left'); if (!endless) { g.font = `38px ${FONT}`; const x = 90 + g.measureText(String(W.score)).width; [1, 2].forEach((i) => { const ok = W.score >= gl[i]; txt('★', x + i * 74 - 52, 113, 26, ok ? '#ffcf33' : '#8d829c', 'center'); txt(String(gl[i]), x + i * 74 - 36, 115, 20, ok ? '#ffcf33' : '#fff', 'left'); }); }
  /* route */
  const slim = w < 900; if (slim) { g.save(); g.translate(-40, 150); } const rw = slim ? 330 : Math.min(520, w * .36), rx = slim ? 60 : (w - rw) / 2, tot = endless ? 0 : L.len * C.SEG; box(rx, 22, rw, 16, 8, INK, 0);
  if (!endless) { const f = clamp(W.b.x / tot, 0, 1), q = clamp(W.storm / tot, 0, 1); box(rx + 3, 25, Math.max(8, (rw - 6) * f), 10, 5, '#ffcf33', 0); box(rx + 3, 25, Math.max(6, (rw - 6) * q), 10, 5, '#8a5fc0', 0); for (let i = 1; i < L.len; i++) if (G.seg(W, i).village) { const x = rx + 3 + (rw - 6) * G.seg(W, i).village.x / tot; g.fillStyle = '#ff6fae'; g.fillRect(x - 2, 20, 4, 20); } mini(rx + 3 + (rw - 6) * f, 36); txt(tr('終點'), rx + rw + 34, 30, 20); }
  const lead = W.b.x - W.storm - 230; txt(endless ? G.dist(W) + tr(' 米') : lead < 700 ? tr('風暴就喺後面！') : tr(L.n), w / 2, 72, endless ? 38 : 24, lead < 700 ? '#ffb0ff' : '#fff'); if (endless && lead < 700) txt(tr('風暴就喺後面！'), w / 2, 112, 24, '#ffb0ff'); if (slim) g.restore();
  const routeHeight = routeHud(W, slim, w);
  /* wind table: every altitude, now and next */
  const gx = w - 164, gy = Math.max(112, 62 / Math.max(view.css, .55) + 38), bh = 52, sg = Math.floor(W.b.x / C.SEG), A = G.seg(W, sg).wind, N = G.seg(W, sg + 1), a = clamp(-W.b.y / C.BAND, 0, 5); box(gx - 12, gy - 34, 160, bh * 5 + 46, 12, 'rgba(43,27,51,.86)', 0); txt(tr('而家'), gx + 38, gy - 16, 17, '#fff', 'center', null); txt(tr('前面'), gx + 104, gy - 16, 17, '#fff', 'center', null);
  for (let i = 0; i < 5; i++) { const y = gy + (4 - i) * bh; for (const [v, x, seg] of [[A[i], gx + 6, G.seg(W, sg)], [N.wind[i], gx + 74, N]]) { const cl = seg.cloud && seg.cloud.b === i, pk = seg.peak && seg.peak.h > i * C.BAND + 90; box(x, y + 3, 62, bh - 6, 7, v < 0 ? '#c23a56' : v >= 175 ? '#2f9e6e' : v >= 100 ? '#47739e' : '#5d5673', 0); const n = v < 0 ? 1 : v >= 175 ? 3 : v >= 100 ? 2 : 1, d = v < 0 ? -1 : 1; g.fillStyle = '#fff'; for (let j = 0; j < n; j++) { const cx = x + 31 + (j - (n - 1) / 2) * 16, cy = y + (cl || pk ? 17 : bh / 2); g.beginPath(); g.moveTo(cx + d * 8, cy); g.lineTo(cx - d * 6, cy - 8); g.lineTo(cx - d * 6, cy + 8); g.fill(); } if (cl) txt(tr('雷雲'), x + 31, y + 37, 15, '#ffe14a', 'center', null); else if (pk) txt(tr('有山'), x + 31, y + 37, 15, '#ffd9b0', 'center', null); } }
  const my = gy + (5 - a) * bh; P(() => { g.moveTo(gx + 2, my); g.lineTo(gx - 20, my - 12); g.lineTo(gx - 20, my + 12); g.closePath(); }); shape('#ffcf33', 4); if (Math.abs(W.b.vy) > 25) txt(W.b.vy < 0 ? '▲' : '▼', gx - 38, my, 24, W.b.vy < 0 ? '#ffb52e' : '#8fd8ff');
  /* what matters right now */
  const m = hint;
  if (m) {
    const mx = w / 2, my = slim ? 310 : endless ? 168 : 124;
    g.font = '30px ' + FONT;
    const size = Math.min(30, 30 * (slim ? w - 60 : w - 600) / g.measureText(m).width);
    g.font = size + 'px ' + FONT;
    const mw = g.measureText(m).width + 44;
    box(mx - mw / 2, my - 25, mw, 50, 16, 'rgba(43,27,51,.92)', 0);
    txt(m, mx, my, size, /[!！]/.test(m) ? '#fff3a0' : '#fff', 'center', null);
  }
  pops.forEach((p, i) => {
    g.globalAlpha = Math.min(1, p.life * 3);
    const message = tr(p.key).replace('{n}', p.amount);
    const text = message + (p.count > 1 ? ' ×' + p.count : '');
    const y = (slim ? 370 : 170) + i * 37 + routeHeight;
    txt(text, 24, y, 25, p.color, 'left');
  });
  g.globalAlpha = 1;
}
function mini(x, y) { ell(x, y - 18, 13, 14, '#ff6b4a', 3.5); box(x - 6, y, 12, 9, 2, '#c98849', 3); }
function portrait(el, kind) { const o = g, c = el.getContext('2d'); g = c; const t = tm; tm = .5; c.clearRect(0, 0, 120, 120); c.save(); c.translate(60, 108); c.scale(1.45, 1.45); animal(kind, '#ff5f7e', { run: false, step: 0, air: false }); c.restore(); g = o; tm = t; }
window.R = { init, frame, event, toLocal, portrait, COL, EMO, clear: resetEffects };
})();
