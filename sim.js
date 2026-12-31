/* 一籃子麻煩 — game rules. No DOM here, so the same file runs in the browser and in Node tests.
   One player's machine is the "host" and owns the World; every player simulates only their own body.
   Bodies and cargo live in basket coordinates (x: -HB..HB, floor at y=0, up is negative), so the
   whole crew stays in step however the balloon moves. */
(function (G) {
'use strict';
const C = { W: 1600, H: 900, HB: 232, RAIL: 36, SEG: 1500, BAND: 300, BANDS: 5, MAXP: 4, RUN: 250, JUMP: 660, GRAV: 1500, HOOK: 560, HOOKV: 980, COAL: 34 };
const PERCH = [{ x0: -196, x1: -84, y: -128 }, { x0: 84, x1: 196, y: -128 }];
const ST = { burner: 0, vent: -140, patchL: -140, patchR: 140 };
const LEVELS = [
  { n: '草原郵路', d: '學識睇風同送貨', len: 12, storm: 86,  peak: 0,   cloud: 0,   bird: 0,   goat: 0,   rock: 0, wind: [60, 95, 150, 215, 120] },
  { n: '風車谷',   d: '踩兩邊風車泵補充燃料', len: 14, storm: 94,  peak: .35, cloud: 0,   bird: 13,  goat: 0,   rock: 0, wind: [-60, 60, 120, 180, 240] },
  { n: '山羊嶺',   d: '高山、山羊同風車泵', len: 15, storm: 92, peak: .8,  cloud: 0,   bird: 17,  goat: .75, rock: 0, wind: [-70, 60, 130, 190, 250] },
  { n: '雷雲海',   d: '先噴火再放氣，開防雷罩',   len: 15, storm: 90, peak: .4,  cloud: .65, bird: 17,  goat: .3,  rock: 0, wind: [-80, 50, 140, 200, 260] },
  { n: '火山夜航', d: '防雷接力、風車泵同火山石',       len: 15, storm: 90, peak: .6,  cloud: .4,  bird: 16,  goat: .45, rock: 11, wind: [-90, 50, 150, 210, 270] },
  { n: '無盡旅程', d: '交替挑戰，睇下飛到幾遠',   len: 1e6, storm: 92, peak: .5,  cloud: .4,  bird: 15,  goat: .4,  rock: 0, wind: [-80, 50, 140, 200, 260] },
];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, num = (v, d = 0) => Number.isFinite(v) ? v : d;
function rnd(a, b, c, d) {   // deterministic hash -> 0..1, so every client builds the same map
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2146249081) ^ Math.imul(d | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296;
}

/* ---------- map: one segment at a time ---------- */
const cache = new Map();
// The top two tailwinds must not both be hidden in rock or thunder.
// Move the second-best wind, leaving the fastest line as a risk/reward choice.
function safeLane(peak, cloud, i) {
  const height = (i + .5) * C.BAND - 60;
  return (!peak || height > peak.h + 160) && cloud?.b !== i;
}
function routeWinds(wind, peak, cloud) {
  if (!peak && !cloud) return;
  const lanes = wind.map((_, i) => i).filter(i => safeLane(peak, cloud, i));
  if (!lanes.length) {
    cloud.b = C.BANDS - 2;
    lanes.push(C.BANDS - 1);
  }
  const fast = [...wind].sort((a,b) => b-a)[1];
  if (lanes.some(i => wind[i] >= fast)) return;
  const from = wind.indexOf(fast);
  const to = lanes.reduce((a,b) => wind[a] > wind[b] ? a : b);
  [wind[from], wind[to]] = [wind[to], wind[from]];
}

function seg(W, s) {
  const key = W.sd + ':' + W.lv + ':' + s; let o = cache.get(key); if (o) return o;
  const L = LEVELS[W.lv], r = n => rnd(W.sd + W.lv * 131, s, n, 5), x0 = s * C.SEG;
  const wind = L.wind.slice(); if (s > 0 || W.lv > 0) for (let i = 4; i > 0; i--) { const j = Math.floor(r(i) * (i + 1)); [wind[i], wind[j]] = [wind[j], wind[i]]; }
  if (s <= 0) { wind[0] = 70; wind[1] = 120; }
  const calm = s < 2 || s >= L.len - 1;
  const peak = !calm && r(10) < L.peak ? { x: x0 + 500 + r(11) * 500, h: 430 + r(12) * (W.lv >= 2 ? 560 : 330), w: 430 + r(13) * 160 } : null;
  const cloud = !calm && r(20) < L.cloud ? { x: x0 + 250 + r(21) * 1000, b: peak && peak.h > 700 ? 4 : 2 + Math.floor(r(22) * 3), w: 330 + r(23) * 150 } : null;
  if (L.cloud) routeWinds(wind, peak, cloud);
  // The village sits away from any peak.
  const vx = peak ? (peak.x - x0 > 750 ? x0 + 170 : x0 + 1330) : x0 + 350 + r(30) * 800;
  const village = s >= 1 && s < L.len ? { x: vx, w: 270, id: s } : null;
  const picks = []; const n = 6;
  for (let i = 0; i < n; i++) {
    const kind = i < 2 ? 'coal' : i < 5 ? 'box' : r(40) < .5 ? 'kit' : 'coal', x = x0 + (i + .15 + r(50 + i) * .7) * C.SEG / n;
    let h = 230 + r(60 + i) * 1050; if (peak) { const g = peakH(peak, x); if (h < g + 130) h = g + 130 + r(70 + i) * 150; }
    if (s <= 0) h = 200 + r(60 + i) * 420;
    picks.push({ id: s * 10 + i, k: kind, x, y: -h });
  }
  if (peak && r(80) < L.goat) picks.push({ id: s * 10 + 8, k: 'goat', x: peak.x, y: -peak.h - 6, st: 1 });
  o = { s, x0, wind, peak, cloud, village, picks }; if (cache.size > 600) cache.clear(); cache.set(key, o); return o;
}
const peakH = (p, x) => { const d = Math.abs(x - p.x) / p.w; return d >= 1 ? 0 : p.h * (1 - d) * (1 - d * .25); };
function ground(W, x) {
  const s = Math.floor(x / C.SEG); let h = 70 + 26 * Math.sin(x * .0021 + W.sd % 7) + 16 * Math.sin(x * .0057);
  for (let i = s - 1; i <= s + 1; i++) { const o = seg(W, i); if (o.peak) h = Math.max(h, 40 + peakH(o.peak, x)); if (o.village) { const d = Math.abs(x - o.village.x) - o.village.w; if (d < 120) h = h + (74 - h) * (d < 0 ? 1 : 1 - d / 120); } }
  return h;
}
function windAt(W, x, y) {
  const s = Math.floor(x / C.SEG), f = (x - s * C.SEG) / C.SEG, a = clamp(-y / C.BAND, 0, C.BANDS - .001), i = Math.floor(a), t = a - i, A = seg(W, s).wind, B = seg(W, s + 1).wind;
  const v = k => { k = clamp(k, 0, 4); const u = clamp((f - .88) / .12, 0, 1); return A[k] + (B[k] - A[k]) * u; };
  return t < .12 ? v(i) * (.5 + t / .24) + v(i - 1) * (.5 - t / .24) : t > .88 ? v(i) * (.5 + (1 - t) / .24) + v(i + 1) * (.5 - (1 - t) / .24) : v(i);
}
const inCloud = (W, x, y) => { const s = Math.floor(x / C.SEG); for (let i = s - 1; i <= s + 1; i++) { const c = seg(W, i).cloud; if (c && Math.abs(x - c.x) < c.w && -y > c.b * C.BAND - 20 && -y < (c.b + 1) * C.BAND + 20) return c; } return null; };

/* ---------- player body (runs on that player's own machine) ---------- */
const newBody = () => ({ x: 60, y: 0, vx: 0, vy: 0, f: 1, on: 'f', drop: 0, coy: 0, buf: 0, stun: 0, inv: 0, hang: false, held: false, step: 0, use: false, cd: 0 });
function stepBody(p, inp, env, dt) {   // env: {tilt, carry}
  p.cd = Math.max(0, p.cd - dt); p.drop = Math.max(0, p.drop - dt); p.inv = Math.max(0, p.inv - dt); p.jumped = p.landed = false;
  if (p.hang) { p.vx = p.vy = 0; p.on = ''; p.use = false; return; }
  if (p.stun > 0) p.stun -= dt; const ok = p.stun <= 0, dir = ok ? (inp.r ? 1 : 0) - (inp.l ? 1 : 0) : 0; if (dir) p.f = dir;
  const steep = Math.max(0, Math.abs(env.tilt) - .17) * Math.sign(env.tilt), heavy = env.carry === 'goat' ? .62 : env.carry ? .86 : 1;
  const want = dir * C.RUN * heavy + (p.on ? steep * 850 : 0), acc = p.on ? (dir ? 2600 : 1700) : 1500;
  p.vx += clamp(want - p.vx, -acc * dt, acc * dt);
  p.buf = inp.j && ok ? .13 : Math.max(0, p.buf - dt); p.coy = p.on ? .1 : Math.max(0, p.coy - dt);
  if (inp.d && p.on === 'p' && ok) { p.drop = .2; p.on = ''; p.y += 3; p.coy = 0; }
  if (p.buf > 0 && p.coy > 0) { p.vy = -C.JUMP * (env.carry === 'goat' ? .82 : 1); p.on = ''; p.buf = p.coy = 0; p.held = true; p.jumped = true; }
  if (p.held && !inp.jh && p.vy < -270) { p.vy = -270; p.held = false; } if (p.vy >= 0) p.held = false;
  const px = p.x, py = p.y, was = p.on; p.x += p.vx * dt; if (!p.on) { p.vy = Math.min(p.vy + C.GRAV * dt, 1000); }
  p.y += p.vy * dt; p.on = '';
  const lim = C.HB - 14;   // rails: solid at foot height, open above
  if (Math.abs(px) <= lim + .01 && Math.abs(p.x) > lim && p.y > -C.RAIL) { p.x = clamp(p.x, -lim, lim); p.vx = 0; }
  if (Math.abs(p.x) <= C.HB && p.y >= 0 && py <= 14) { p.y = 0; p.vy = 0; p.on = 'f'; }
  else if (p.vy >= 0 && p.drop <= 0) for (const q of PERCH) if (p.x > q.x0 - 6 && p.x < q.x1 + 6 && py <= q.y + 1 && p.y >= q.y) { p.y = q.y; p.vy = 0; p.on = 'p'; }
  p.step += Math.abs(p.vx) * dt; p.landed = !was && !!p.on && !p.jumped;
}

/* ---------- world ---------- */
const WT = { coal: 9, box: 7, kit: 5, goat: 24 };
function newWorld(seed, lv = 0) {
  const W = { generation: 0, routeIndex: 0, job: null, shield: 0, run: 0, ph: 'lobby', sd: seed >>> 0, lv, T: 0, t0: 0, b: { x: 0, y: -110, vx: 0, vy: 0 }, tilt: 0, vt: 0, heat: 50, fuel: 70, hp: 100, storm: -2000, score: 0, lost: 0, go: 0,
    items: [], fall: [], gone: {}, birds: [], hooks: [], holes: [], bolt: 0, rocks: [], P: {}, ev: [], evn: 0, nid: 1, blast: 0, vent: 0, tb: 10, tr: 8, tg: 0, stars: 0, hit: 0, why: '' };
  W.b.y = -34 - Math.max(ground(W, -C.HB), ground(W, 0), ground(W, C.HB)); return W;
}
const ev = (W, k, x, y, a) => { W.ev.push([++W.evn, k, Math.round(x || 0), Math.round(y || 0), a || 0]); if (W.ev.length > 14) W.ev.shift(); };   // x,y in basket space
const nid = W => W.nid = W.nid % 9999 + 1;
function addPlayer(W, id, info) {
  const used = Object.values(W.P).map(p => p.slot); let slot = 0; while (used.includes(slot)) slot++; if (slot >= C.MAXP) return null;
  return W.P[id] = { slot, gen: ++W.generation, joined: W.T, n: String(info.n || '玩家').slice(0, 10), sk: num(info.sk) & 3, bot: info.bot ? 1 : 0, carry: '', hang: 0, hx: 0, rs: 0, ack: 0, kn: 0, kx: 0, ky: 0, s: [0, 0, 0, 0, 0] };   // s: burns, hooks, deliveries, rescues, falls
}
function removePlayer(W, id) {
  const m = W.P[id];
  if (!m) return;
  if (W.ph === 'play' && m.carry) item(W, m.carry, 0, -40);
  W.hooks = W.hooks.filter(h => h.by !== id);
  delete W.P[id];
}
function startRun(W, seed, lv) {
  W.call = null; W.scr = W.ts = 0;
  const keep = { P: W.P, generation: W.generation, run: W.run + 1, evn: W.evn, ev: W.ev, T: W.T }; Object.assign(W, newWorld(seed, lv), keep); W.ph = 'play'; W.t0 = W.T;
  for (const p of Object.values(W.P)) { p.motion = null; p.joined = W.T; p.carry = ''; if (p.hang) { p.hang = 0; p.rs++; } p.s = [0, 0, 0, 0, 0]; p.coverUntil = 0; }
  item(W, 'coal', 100, 0); item(W, 'coal', -70, 0); item(W, 'box', 170, 0); ev(W, 'go');
}
function item(W, k, x, y, vx = 0, vy = 0, by = '') { if (W.items.length >= 18) W.items.shift(); const o = { id: nid(W), k, x, y, vx, vy, by, a: 0 }; W.items.push(o); return o; }
function knock(W, id, vx, vy, drop) {
  const p = W.P[id]; if (!p || p.hang) return; p.kn++; p.kx = Math.round(vx); p.ky = Math.round(vy);
  if (drop && p.carry) { const q = (W.pos || {})[id]; item(W, p.carry, q ? q.x : 0, q ? q.y - 40 : -40, vx * .6, -260); p.carry = ''; }
}
const crew = W => Math.max(1, Object.keys(W.P).length);
const goals = W => { const n = crew(W); return [0, Math.round(3 + n * 1.5), Math.round(6 + n * 2.5)]; };
const dist = W => Math.max(0, Math.floor(W.b.x / 20)), total = W => LEVELS[W.lv].len * C.SEG / 20;
// A lone pilot cannot tend the burner from the repair perch. A hand pump
// restores some lost lift per unit of stitching, never enough to climb.
function soloPump(W) {
  if (!W.lv || crew(W) !== 1) return null;
  const [pilot] = Object.values(W.P);
  return pilot?.bot ? null : pilot;
}
const perchHole = (W, x, y) => W.holes.find(h => Math.abs(y + 128) < 14 && Math.sign(h.x) === Math.sign(x) && Math.abs(x) > 60);

// One shared ordering for the interaction prompt, host and bot assignments.
function hangingCrew(W) {
  return Object.keys(W.P).filter(q => W.P[q].hang).sort((a, b) => {
    const x = W.P[a], y = W.P[b];
    // Countdown timers are rounded on the wire. Order by the host's fall event instead.
    return x.bot - y.bot || x.fallId - y.fallId || x.hang - y.hang || x.slot - y.slot;
  });
}
/* What F would do right here. The page shows it as the prompt; the host acts on it. */
function context(W, id, x, y) {
  const m = W.P[id]; if (!m || m.hang || W.ph !== 'play') return null;
  if (Math.abs(x) > 130 && y > -60) {
    const q = hangingCrew(W).find(q => Math.sign(W.P[q].hx) === Math.sign(x));
    if (q) return { k: 'pull', q, t: '拉' + W.P[q].n + '上嚟' };
  }
  if (perchHole(W, x, y)) return { k: 'patch', hold: 1, t: soloPump(W) ? '㩒住補窿減慢下墜' : '㩒住補窿' };
  if (Math.abs(x) < 44 && y > -40) {
    if (m.carry === 'coal' && W.fuel < 84) return { k: 'load', t: '入煤' };
    return W.fuel > 0 ? { k: 'burn', hold: 1, t: '㩒住噴火升高' } : { k: 'no', t: '冇煤喇！' };
  }
  if (!m.carry) { let b = null, bd = 1e9; const want = W.fuel < 45 ? 'coal' : nextV(W) < 1000 ? 'box' : ''; for (const o of W.items) { const r = Math.hypot(o.x - x, (o.y - y) * .8), d = r - (o.k === want ? 40 : 0); if (r < 58 && d < bd) { bd = d; b = o; } } if (b && !(Math.abs(x - ST.vent) < 34 && y > -40 && b.k !== 'goat' && Math.abs(b.x - x) > 22)) return { k: 'pick', i: b.id, t: { coal: '執煤', box: '執包裹', goat: '抱起隻羊' }[b.k] || '執起' }; }
  if (Math.abs(x - ST.vent) < 40 && y > -40) return { k: 'vent', hold: 1, t: '㩒住放氣下降' };
  if (m.carry) return { k: 'put', t: '放低' };
  return null;
}
// Cover the current stretch and the next village while a human pilots.
// Distance, not a button cadence: the assignment survives slow headwinds.
function coverFreight(W, m) {
  m.coverUntil = (Math.floor(W.b.x / C.SEG) + 2) * C.SEG;
}
function act(W, id, a) {   // a = [seq, kind, x, y, p1, p2]
  const m = W.P[id]; if (!m) return; const k = a[1], x = clamp(num(a[2]), -900, 900), y = clamp(num(a[3]), -900, 900);
  if (k === 'emo') {
    const e = clamp(num(a[4]) | 0, 0, 3);
    ev(W, 'emo', m.slot, 0, e);
    if (!m.bot && e < 3 && W.ph === 'play') {
      coverFreight(W, m);
      W.call = { k: e, t: W.T, h: -W.b.y + [320, -320, 0][e] };
      for (const q in W.P) if (W.P[q].bot) { ev(W, 'emo', W.P[q].slot, 0, 4); break; }
    }
    return;
  }
  if (W.ph !== 'play') return;
  if (k === 'fall') { if (!m.hang) { m.hang = crew(W) > 1 ? 9 : 3; m.hx = x < 0 ? -C.HB : C.HB; m.s[4]++; if (m.carry) { toss(W, { k: m.carry, x, y, vx: 0, vy: 0 }); m.carry = ''; } ev(W, 'fall', x, y, m.slot); m.fallId = W.evn; } return; }
  if (m.hang) return;
  if (k === 'fire') {   // throw what you carry, or shoot the hook
    const l = Math.hypot(num(a[4]), num(a[5])) || 1, ux = num(a[4]) / l, uy = num(a[5]) / l;
    if (m.carry) { item(W, m.carry, x, y - 44, ux * 640, uy * 640, id); m.carry = ''; ev(W, 'throw', x, y); }
    else if (!W.hooks.some(h => h.by === id)) { W.hooks.push({ by: id, x, y: y - 34, ox: x, oy: y - 34, ux, uy, d: 0, back: 0, c: '' }); ev(W, 'shoot', x, y); }
    return;
  }
  if (k !== 'use') return; const c = context(W, id, x, y); if (!c) return;
  // Another player may have completed the interaction before this input arrived.
  if (a[4] !== undefined && (a[4] !== c.k || a[5] !== (c.q ?? c.i))) return;
  if (c.k === 'pull') { const p = W.P[c.q]; p.hang = 0; p.rs++; m.s[3]++; ev(W, 'pull', x, y); }
  else if (c.k === 'load') { m.carry = ''; W.fuel = Math.min(100, W.fuel + C.COAL); ev(W, 'load', 0, -40); }
  else if (c.k === 'pick') { const i = W.items.findIndex(o => o.id === c.i); if (i >= 0) { m.carry = W.items[i].k; W.items.splice(i, 1); ev(W, m.carry === 'goat' ? 'baa' : 'pick', x, y); } }
  else if (c.k === 'put') { item(W, m.carry, x, y - 10, 0, 0, id); m.carry = ''; }
}
function toss(W, o) { if (W.fall.length > 12) W.fall.shift(); const c = Math.cos(W.tilt), s = Math.sin(W.tilt); W.fall.push({ id: nid(W), k: o.k, x: W.b.x + o.x * c - o.y * s, y: W.b.y + o.x * s + o.y * c, vx: W.b.vx + o.vx * .3, vy: W.b.vy + o.vy * .6, by: o.by || '' }); }
function end(W, win) {
  const g = goals(W); W.go = Math.round((W.T - W.t0) * 10) / 10; W.stars = win ? 1 + (W.score >= g[1] ? 1 : 0) + (W.score >= g[2] ? 1 : 0) : 0; W.ph = win ? 'win' : 'over'; ev(W, win ? 'win' : 'over'); }

/* Optional route encounters. The index only advances, even in a headwind.
   A pump can be worked in parallel or by crossing the deck alone. The relay
   needs two separate station signals, so the crew must agree when to switch. */
const ROUTES = [
  [], ['pump', 'pump'], ['pump', 'pump'], ['relay', 'relay'],
  ['relay', 'pump'], ['pump', 'relay']
];
function routeJob(W, index) {
  const jobs = ROUTES[W.lv];
  return jobs[W.lv === 5 ? index % jobs.length : index];
}
const jobStart = index => (.75 + 6 * index) * C.SEG;
// Brief the crew before the action. The same markers drive the job timer.
// Hazard messages use the actual terrain ahead, including after a headwind.
const LESSON = { rockDelay: 10, rockWarning: 5, firstGull: 25, job: 950, peak: 1300, cloud: 1150 };
const BRIEF = {
  pump: ['風車泵', '分踩兩邊，亦可輪流踩'],
  relay: ['防雷接力', '先噴火，停火後再放氣'],
  peak: ['前面有山', '提早升高，留人入煤'],
  cloud: ['前面有雷雲', '睇右邊風向表換風層'],
  rock: ['火山石', '留人空手，射鉤打碎落石'],
  bird: ['海鷗飛近', '射鉤趕走，穿窿就跳上去補']
};
function routeBrief(W) {
  if (!W.lv || W.ph !== 'play') return null;
  const t = W.T - W.t0, x = W.b.x;
  if (W.rocks.some(o => o.y < W.b.y - 470)) return BRIEF.rock;
  const firstRock = LESSON.rockDelay + 8 / (crew(W) === 1 ? .6 : 1);
  if (LEVELS[W.lv].rock && t >= firstRock - LESSON.rockWarning && t < firstRock) return BRIEF.rock;
  if (W.holes.length) {
    const side = W.holes[0].x < 0 ? '左' : '右';
    const pilot = soloPump(W);
    if (pilot) return [side + '邊漏氣 · 補窿減慢下墜', pilot.carry === 'goat'
      ? '先放低山羊，先至跳得高' : '㩒住跳上' + side + '板，再㩒住補窿'];
    return [side + '邊漏氣', '跳上' + side + '邊木板，㩒住補窿'];
  }
  const job = routeJob(W, W.routeIndex);
  if (!W.job && job && jobStart(W.routeIndex) - x < LESSON.job) return BRIEF[job];
  if (W.birds.some(d => !d.dead && d.p > 0) && t < LESSON.firstGull) return BRIEF.bird;
  const section = Math.floor(x / C.SEG);
  for (let i = section; i <= section + 1; i++) {
    const {peak, cloud} = seg(W, i);
    if (peak && peak.x > x && peak.x - x < LESSON.peak && -W.b.y < peak.h + 160) return BRIEF.peak;
    if (cloud && !W.shield && cloud.x > x && cloud.x - x < LESSON.cloud) return BRIEF.cloud;
  }
  return null;
}
function routeStep(W, pos, burn, vent, dt) {
  W.shield = Math.max(0, W.shield - dt);
  if (!W.job) {
    const index = W.routeIndex, kind = routeJob(W, index);
    if (!kind || W.b.x < jobStart(index)) return;
    W.routeIndex++;
    W.job = { kind, left: W.lv >= 4 ? 12 : 16, a: 0, b: 0 };
  }
  const job = W.job;
  job.left -= dt;
  if (job.left <= 0) { W.job = null; return; }
  if (job.kind === 'pump') {
    let left = false, right = false;
    for (const id in pos) {
      const p = pos[id], m = W.P[id];
      if (!m || m.hang || p.hang || p.stun > 0 || Math.abs(p.y) > 4 || Math.abs(p.x) > C.HB) continue;
      if (p.x <= -130) left = true;
      if (p.x >= 130) right = true;
    }
    if (left) job.a = Math.min(1, job.a + dt / 1.25);
    if (right) job.b = Math.min(1, job.b + dt / 1.25);
  } else if (job.a < 1) {
    if (burn && !vent) job.a = Math.min(1, job.a + dt / .7);
  } else if (vent && !burn) job.b = Math.min(1, job.b + dt / .45);
  if (job.a < 1 || job.b < 1) return;
  W.job = null;
  if (job.kind === 'pump') {
    const amount = Math.min(C.COAL, 100 - W.fuel);
    W.fuel += amount;
    ev(W, 'pump', 0, -110, Math.round(amount));
  } else {
    W.shield = 18;
    W.bolt = 0;
    W.storm = Math.max(W.b.x - 2500, W.storm - 600);
    ev(W, 'relay', 0, -110);
  }
}

/* pos: {id:{x,y,use}} as last reported by each player */
function stepWorld(W, pos, dt) {
  W.T += dt; W.pos = pos; if (W.ph !== 'play') return;
  const L = LEVELS[W.lv], b = W.b, ids = Object.keys(W.P), n = crew(W), t = W.T - W.t0; W.hit = Math.max(0, W.hit - dt);
  /* stations: holding F */
  let burn = 0, vent = 0; W.tg = 0;
  for (const q of ids) { const p = pos[q], m = W.P[q];
    if (m.coverUntil && b.x >= m.coverUntil) m.coverUntil = 0;
    if (!p || !p.use || m.hang) continue;
    const c = context(W, q, p.x, p.y);
    if (!c || !c.hold) continue;
    if (!m.bot) coverFreight(W, m);
    if (c.k === 'burn') { burn = 1; m.s[0] += dt; }
    else if (c.k === 'vent') vent = 1;
    else if (c.k === 'patch') {
      const h = perchHole(W, p.x, p.y);
      if (soloPump(W) && W.heat < 46) {
        const work = Math.min(dt, h.p * 1.1);
        W.heat = Math.min(46, W.heat + work * 14);
      }
      if ((h.p -= dt / 1.1) <= 0) {
        W.holes.splice(W.holes.indexOf(h), 1);
        ev(W, 'patched', h.x, -230);
      }
    }
  }
  if (burn && !W.blast) ev(W, 'burn'); if (vent && !W.vent) ev(W, 'vent', ST.vent, -60); W.blast = burn; W.vent = vent;
  /* lift */
  const cargo = W.items.reduce((s, o) => s + WT[o.k], 0) + ids.reduce((s, q) => s + (WT[W.P[q].carry] || 0), 0), neutral = 46 + cargo * .12;
  if (burn) W.fuel = Math.max(0, W.fuel - 9.5 * dt);
  W.heat = clamp(W.heat + (burn ? 21 * dt : 0) - (vent ? 24 * dt : 0) - ([0, 1.7, 2.3, 2.8, 3.2][n] + W.holes.length * 1.9 + Math.max(0, W.heat - neutral) * .2) * dt, 0, 100);
  if (t < 5 && W.heat < neutral) W.heat = neutral;                     // a moment to find your feet
  const wantV = clamp((neutral - W.heat) * 7.5, -190, 190); b.vy += (wantV - b.vy) * Math.min(1, dt * 1.6);
  if (b.y < -1470 && b.vy < 0) b.vy *= 1 - Math.min(1, dt * 6);
  /* tilt: everybody's weight counts */
  let tq = 0; for (const q of ids) { const p = pos[q], m = W.P[q]; tq += (m.hang ? m.hx * 1.2 : p ? p.x : 0) * (11 + (WT[m.carry] || 0) * .5); } for (const o of W.items) tq += o.x * WT[o.k] * .25;
  const lim = 4200 + 1200 * n, target = .3 * Math.tanh(tq / lim); W.vt += ((target - W.tilt) * 9 - W.vt * 3.4) * dt; W.tilt = clamp(W.tilt + W.vt * dt, -.42, .42);
  /* drift: the wind does the work, leaning helps a little */
  const wv = windAt(W, b.x, b.y - 60) + W.tilt * 120 + (W.storm > b.x - 230 ? 130 : 0); b.vx += (wv - b.vx) * Math.min(1, dt * .9); b.x += b.vx * dt; b.y += b.vy * dt; if (b.x < 0) { b.x = 0; b.vx = Math.max(0, b.vx); }
  /* ground and peaks */
  let gmax = -1e9, gx = 0; for (const dx of [-C.HB, -C.HB / 2, 0, C.HB / 2, C.HB]) { const g = ground(W, b.x + dx); if (g > gmax) { gmax = g; gx = dx; } }
  if (b.y > -gmax - 34) {
    const steep = ground(W, b.x + 170) - ground(W, b.x - 170), hard = Math.abs(steep) > 130 || b.vy > 120;
    b.y = -gmax - 34;
    if (hard) {
      // Resolve the hull against the terrain every step. Adjacent hull samples
      // can climb the same peak for many frames during a single bounce.
      const hill = Math.abs(steep) > 130;
      if (hill) b.vx = -Math.sign(steep) * 90;
      b.vy = -170;
      W.heat = Math.max(W.heat, neutral + 8);
      // Use the existing damage window for the entire impact, including
      // crew, cargo and feedback. This timer already survives host migration.
      if (W.hit <= 0) {
        W.hit = .8;
        W.hp -= 13;
        W.why = hill ? '撞山' : '落得太快，跌親';
        ev(W, 'crash', gx, 20, hill ? 1 : 0);
        W.vt += Math.sign(gx || 1) * .9;
        for (const q of ids) knock(W, q, -Math.sign(steep || 1) * 260, -330, false);
        for (const o of W.items) { o.vy = -260; o.vx += (Math.random() - .5) * 260; }
      }
    }
    else { b.vy = Math.min(b.vy, 0); if (t > (W.lv ? 8 : 14)) { b.vx *= 1 - Math.min(1, dt * 2.6); W.scr = (W.scr || 0) + dt; if (W.scr > .4) { W.hp -= 6 * dt; W.why = '拖地拖爛個籃'; W.ts = (W.ts || 0) - dt; if (W.ts <= 0) { W.ts = 1.2; ev(W, 'scrape', 0, 30); } } } }
  }
  else W.scr = Math.max(0, (W.scr || 0) - dt * .7);
  /* storm wall behind: it never drops far out of sight */
  W.storm = Math.max(W.storm, b.x - 2500);
  const lead = b.x - W.storm; W.storm += dt * (t < 6 ? 0 : L.storm * [1, .8, .92, 1, 1][n] * (1 + (W.lv === 5 ? Math.min(.9, t / 500) : t / 900)) * (lead > 1500 ? 1.7 : 1)); if (W.storm > b.x - 230) { W.hp -= 7 * dt; W.why = '俾風暴吞咗'; if (Math.random() < dt * 1.5) { ev(W, 'gust'); for (const q of ids) knock(W, q, 180, -160, false); } }
  if (W.lv) routeStep(W, pos, burn, vent, dt);
  /* clouds */
  if (!W.shield && inCloud(W, b.x, b.y - 150)) { W.bolt += dt; if (W.bolt > 2.1) { W.bolt = 0; W.hp -= 11; W.why = '俾雷劈'; ev(W, 'bolt', (Math.random() - .5) * 300, -30); for (const q of ids) knock(W, q, (Math.random() - .5) * 500, -330, true); if (Math.random() < .5) hole(W); } } else W.bolt = Math.max(0, W.bolt - dt);
  /* cargo sliding about */
  for (let i = W.items.length - 1; i >= 0; i--) {
    const o = W.items[i]; o.a += dt; const slope = Math.abs(W.tilt) > .13 ? W.tilt : 0, py = o.y;
    o.vy += 1300 * dt;
    if (o.k === 'goat') { o.w = (o.w ?? 1) - dt; if (o.w <= 0) { o.w = .8 + Math.random() * 1.6; o.dir = Math.random() < .3 ? 0 : Math.random() < .5 ? -1 : 1; o.ch = Math.random() < .4 ? 1 : 0; if (o.ch) ev(W, 'baa', o.x, o.y); }
      if (o.y > -2) { o.vx += ((o.dir || 0) * (o.ch ? 330 : 90) + slope * 500 - o.vx) * Math.min(1, dt * 5); if (o.ch) for (const q in pos) if (W.P[q] && Math.abs(pos[q].x - o.x) < 36 && pos[q].y > -46) { knock(W, q, Math.sign(o.vx || 1) * 380, -330, true); o.ch = 0; o.w = 1; ev(W, 'butt', o.x, -40); } } }
    else if (o.y > -2) { o.vx += (slope * 1500 - o.vx * (slope ? 1.9 : 6)) * dt; for (const z of W.items) if (z !== o && z.y > -2 && Math.abs(z.x - o.x) < 30) o.x += (o.x - z.x || o.id - z.id) > 0 ? 60 * dt : -60 * dt; }
    o.x += o.vx * dt; o.y += o.vy * dt;
    const edge = C.HB - 18; if (o.y > -C.RAIL && Math.abs(o.x) > edge && Math.abs(o.x) < C.HB + 14 && py > -C.RAIL - 6) { o.x = Math.sign(o.x) * edge; o.vx *= -.25; }
    if (Math.abs(o.x) <= C.HB && o.y >= 0) { o.y = 0; o.vy = 0; }
    if (o.k === 'coal' && o.by && o.a > .06 && o.a < 2 && Math.hypot(o.x, o.y + 50) < 34 && W.fuel < 92) { W.items.splice(i, 1); W.fuel = Math.min(100, W.fuel + C.COAL); ev(W, 'dunk', 0, -60); continue; }
    if (o.by && o.a > .1 && o.a < 1.4) { let got = null; for (const q in pos) { const m = W.P[q]; if (q !== o.by && m && !m.hang && !m.carry && Math.hypot(pos[q].x - o.x, pos[q].y - 32 - o.y) < 36) got = m; } if (got) { got.carry = o.k; W.items.splice(i, 1); ev(W, 'catch', o.x, o.y); continue; } if (o.y > -2) o.by = ''; }
    for (const d of W.birds) if (o.by && !d.dead && Math.hypot(d.lx - o.x, d.ly - o.y) < 46) { d.dead = 1; ev(W, 'bird', o.x, o.y); }
    if (Math.abs(o.x) > C.HB + 16 && (o.y > 10 || o.vy > 0) || Math.abs(o.x) > 700 || o.y < -700) { W.items.splice(i, 1); toss(W, o); }
  }
  /* things falling through the sky */
  for (let i = W.fall.length - 1; i >= 0; i--) {
    const o = W.fall[i]; o.vy = Math.min(o.vy + 900 * dt, 620); o.vx *= 1 - Math.min(1, dt * 2.2); o.x += o.vx * dt; o.y += o.vy * dt;
    if (o.y > -ground(W, o.x) - 6) {
      W.fall.splice(i, 1); const v = seg(W, Math.floor(o.x / C.SEG)).village, lx = o.x - b.x, ly = o.y - b.y;
      if (v && Math.abs(o.x - v.x) < v.w && (o.k === 'box' || o.k === 'goat')) { const g = o.k === 'goat' ? 3 : 1; W.score += g; if (W.P[o.by]) W.P[o.by].s[2] += g; ev(W, 'deliver', lx, ly, g); } else { if (o.k === 'box' || o.k === 'goat') W.lost++; ev(W, o.k === 'goat' ? 'baa' : 'smash', lx, ly); }
    }
  }
  /* hooks */
  for (let i = W.hooks.length - 1; i >= 0; i--) {
    const h = W.hooks[i], p = pos[h.by]; if (!p || !W.P[h.by] || W.P[h.by].hang) { W.hooks.splice(i, 1); continue; }
    if (!h.back) { h.x += h.ux * C.HOOKV * dt; h.y += h.uy * C.HOOKV * dt; h.d += C.HOOKV * dt; if (h.d > C.HOOK) h.back = 1;
      const c = Math.cos(W.tilt), s = Math.sin(W.tilt), wx = b.x + h.x * c - h.y * s, wy = b.y + h.x * s + h.y * c;
      if (!h.back && W.rocks.length) {
        const index = W.rocks.findIndex(o => Math.hypot(o.x - wx, o.y - wy) < 48);
        if (index >= 0) {
          W.rocks.splice(index, 1);
          h.back = 1;
          ev(W, 'deflect', h.x, h.y, W.P[h.by].slot);
        }
      }
      if (!h.back) for (const d of W.birds) if (!d.dead && Math.hypot(d.lx - h.x, d.ly - h.y) < 44) { d.dead = 1; h.back = 1; ev(W, 'bird', h.x, h.y); break; }
      if (!h.back) for (const o of picksNear(W, wx)) if (!W.gone[o.id] && Math.hypot(o.x - wx, bob(o, W.T) - wy) < 46) { W.gone[o.id] = 1; h.c = o.k; h.back = 1; W.P[h.by].s[1]++; ev(W, o.k === 'goat' ? 'baa' : 'grab', h.x, h.y); break; } }
    else { const dx = p.x - h.x, dy = p.y - 34 - h.y, d = Math.hypot(dx, dy), v = 760 * dt; if (d < v + 12) { W.hooks.splice(i, 1); if (h.c === 'kit') { W.hp = Math.min(100, W.hp + 22); ev(W, 'kit', p.x, p.y - 60); } else if (h.c) { if (!W.P[h.by].carry) W.P[h.by].carry = h.c; else item(W, h.c, clamp(p.x, -200, 200), Math.min(p.y, 0) - 20); ev(W, 'pick', p.x, p.y); } } else { h.x += dx / d * v; h.y += dy / d * v; } }
  }
  if (Math.random() < dt) for (const k in W.gone) if (+k < (Math.floor(b.x / C.SEG) - 2) * 10) delete W.gone[k];
  /* gulls peck holes in the envelope */
  if (L.bird) { W.tb -= dt; if (W.tb <= 0) { W.tb = L.bird * (.7 + Math.random() * .6) * (1.25 - n * .08); if (W.birds.length < 4) { const sd = Math.random() < .5 ? -1 : 1; W.birds.push({ id: nid(W), lx: sd * 900, ly: -420 - Math.random() * 160, tx: sd * (95 + Math.random() * 70), ty: -262 - Math.random() * 30, p: 3.4, dead: 0, vy: 0 }); ev(W, 'gull', sd * 500, -300); } } }
  for (let i = W.birds.length - 1; i >= 0; i--) {
    const d = W.birds[i]; if (d.dead) { d.vy += 1300 * dt; d.ly += d.vy * dt; d.lx += Math.sign(d.tx) * 130 * dt; if (d.ly > 700) W.birds.splice(i, 1); continue; }
    if (d.p <= 0) { d.lx += Math.sign(d.tx) * 260 * dt; d.ly -= 130 * dt; if (Math.abs(d.lx) > 950) W.birds.splice(i, 1); continue; }
    const dx = d.tx - d.lx, dy = d.ty - d.ly, l = Math.hypot(dx, dy); if (l > 8) { d.lx += dx / l * Math.min(l, 250 * dt); d.ly += dy / l * Math.min(l, 250 * dt); }
    else { d.p -= dt; if (d.p <= 0) hole(W, d.tx); for (const q in pos) if (!pos[q].on && Math.hypot(pos[q].x - d.lx, pos[q].y - 60 - d.ly) < 66) { d.dead = 1; ev(W, 'bird', d.lx, d.ly); } }
  }
  /* volcano rocks */
  if (L.rock && t >= LESSON.rockDelay) { W.tr -= dt * (n === 1 ? .6 : 1); if (W.tr <= 0) { W.tr = L.rock * (.7 + Math.random() * .6); W.rocks.push({ id: nid(W), x: b.x + b.vx * 1.6 + (Math.random() - .5) * 700, y: b.y - 1000, vy: 330 }); } }
  for (let i = W.rocks.length - 1; i >= 0; i--) { const o = W.rocks[i]; o.vy += 60 * dt; o.y += o.vy * dt; const lx = o.x - b.x, ly = o.y - b.y; if (Math.abs(lx) < 215 && ly > -470 && ly < -300) { W.rocks.splice(i, 1); hole(W, lx); W.hp -= 7; W.why = '俾火山石打中'; ev(W, 'rock', lx, ly); W.vt += Math.sign(lx) * .8; } else if (o.y > -ground(W, o.x)) { W.rocks.splice(i, 1); ev(W, 'smash', lx, ly); } }
  for (const q of ids) { const m = W.P[q]; if (m.hang) { m.hang = Math.max(0, m.hang - dt); if (!m.hang) m.rs++; } }
  if (W.hp <= 0) { W.hp = 0; end(W, false); } else if (b.x >= L.len * C.SEG) end(W, true);
}
function hole(W, x) { if (W.holes.length >= 4) return; x = x || (Math.random() < .5 ? -1 : 1) * (70 + Math.random() * 90); W.holes.push({ id: nid(W), x: clamp(x, -165, 165), p: 1 }); ev(W, 'hole', x, -270); }
const bob = (o, T) => o.st ? o.y : o.y + Math.sin(T * 1.4 + o.id) * 12;
function picksNear(W, x, r = 1) { const s = Math.floor(x / C.SEG), out = []; for (let i = s - r; i <= s + r; i++) out.push(...seg(W, i).picks); return out; }
// Predict a crossing in basket space. A hook cannot reach through the ground
// or through a rock that is already below the balloon.
function rockAim(W, p) {
  if (!W.rocks.length) return null;
  const c = Math.cos(W.tilt), s = Math.sin(W.tilt), b = W.b;
  for (const o of W.rocks) {
    if (o.y > b.y - 470) continue;
    let t = 0;
    for (let i = 0; i < 7; i++) {
      const x = o.x - b.x - b.vx * t;
      const y = o.y - b.y + (o.vy - b.vy) * t + 30 * t * t;
      const dx = x * c + y * s - p.x, dy = -x * s + y * c - p.y + 34;
      const d = Math.hypot(dx, dy);
      if (Math.abs(d - t * C.HOOKV) < 16) {
        if (d < C.HOOK && y < -435) return { x: dx, y: dy, rock: true };
        break;
      }
      t += (d - t * C.HOOKV) / (C.HOOKV + o.vy - b.vy);
    }
  }
  return null;
}
/* Keyboard and touch aiming: the nearest sensible target in reach. */
function autoAim(W, id, p, supportOnly = false) {
  const m = W.P[id]; if (!m) return null;
  if (m.carry) { if (m.carry === 'coal' && Math.abs(p.x) > 40) { const q = .5 * Math.asin(Math.min(1, 1300 * Math.abs(p.x) / 409600)) + .03; return { x: -Math.sign(p.x) * Math.cos(q), y: -Math.sin(q) }; } return { x: p.f * .8, y: -.6 }; }
  const rock = rockAim(W, p);
  if (rock) return rock;
  let best = null, bd = 1e9; const c = Math.cos(W.tilt), s = Math.sin(W.tilt), px = W.b.x + p.x * c - (p.y - 34) * s, py = W.b.y + p.x * s + (p.y - 34) * c;
  const add = (x, y, w) => { const dx = x - px, dy = y - py, d = Math.hypot(dx, dy); if (d < C.HOOK - 15 && d * w < bd) { bd = d * w; best = { x: dx * c + dy * s, y: -dx * s + dy * c }; } };
  for (const d of W.birds) if (!d.dead) { const x = d.lx * c - d.ly * s, y = d.lx * s + d.ly * c; add(W.b.x + x, W.b.y + y, d.p < 3.4 ? .3 : .6); }
  for (const o of picksNear(W, W.b.x)) {
    if (W.gone[o.id]) continue;
    // Let the free hook operator choose freight. Keep fuel, kits and birds.
    if (supportOnly && (o.k === 'box' || o.k === 'goat')) continue;
    const d = Math.hypot(o.x - px, o.y - py) / C.HOOKV;
    add(o.x - W.b.vx * d, bob(o, W.T) - W.b.vy * d, o.k === 'goat' ? 2 : W.fuel < 45 && o.k === 'coal' ? .5 : 1);
  }
  return best;
}
/* Where something thrown from (x,y) in the basket will land, in world x. Same numbers as the real fall. */
function landing(W, x, y, vx, vy) {
  const dt = 1 / 30; let n = 0; while (n++ < 60 && !(Math.abs(x) > C.HB + 16 && (y > 10 || vy > 0))) { vy += 1300 * dt; x += vx * dt; y += vy * dt; if (Math.abs(x) <= C.HB && y >= 0) return null; }
  const c = Math.cos(W.tilt), s = Math.sin(W.tilt), t = n * dt; let X = W.b.x + W.b.vx * t + x * c - y * s, Y = W.b.y + W.b.vy * t + x * s + y * c, u = W.b.vx + vx * .3, v = W.b.vy + vy * .6;
  for (n = 0; n < 240 && Y < -ground(W, X) - 6; n++) { v = Math.min(v + 900 * dt, 620); u *= 1 - 2.2 * dt; X += u * dt; Y += v * dt; }
  const w = seg(W, Math.floor(X / C.SEG)).village; return { x: X, ok: !!w && Math.abs(X - w.x) < w.w };
}
const overVillage = W => { const x = W.b.x + W.b.vx * .85, v = seg(W, Math.floor(x / C.SEG)).village; return v && Math.abs(x - v.x) < v.w ? v : null; };

/* ---------- snapshot: must fit one 4 KB message ---------- */
const R = Math.round, R1 = v => Math.round(v * 10) / 10, R3 = v => Math.round(v * 1000) / 1000, KI = ['', 'coal', 'box', 'kit', 'goat'];
const F = ['tilt', 'vt', 'heat', 'fuel', 'hp', 'storm', 'score', 'lost', 'go', 'bolt', 'blast', 'vent', 'stars', 'evn', 'nid', 't0', 'T', 'tb', 'tr', 'hit', 'scr', 'ts'];
function pack(W) {
  const P = {}, seats = [];
  for (const q in W.P) {
    const p = W.P[q], hang = p.hang ? Math.max(.1, R1(p.hang)) : 0;
    P[q] = [p.slot, p.n, p.sk, p.bot, KI.indexOf(p.carry), hang, p.hx, p.rs, p.ack, p.kn, p.kx, p.ky, p.s.map(R)];
    // Keep the rescue event at index 13 even when only freight cover is active.
    const cover = !p.bot && p.coverUntil > W.b.x;
    if (hang || cover) P[q].push(hang ? p.fallId || 0 : 0);
    if (cover) P[q].push(p.coverUntil / C.SEG);
    // Keep network migration metadata separate from the gameplay row.
    const a = p.motion;
    seats[p.slot] = [p.gen, p.tick || 0];
    if (a) seats[p.slot].push(a.x, a.y, R3(a.t), a.rs, a.hang ? 1 : 0);
  }
  function cargo(o) {
    const row = [o.id, KI.indexOf(o.k), R(o.x), R(o.y), R(o.vx), R(o.vy)];
    if (W.P[o.by]) row.push(W.P[o.by].slot, R3(o.a || 0));
    return row;
  }
  return { rules: 4, generation: W.generation, seats, r: W.run, h: W.ph, d: W.sd, l: W.lv, b: [R1(W.b.x), R1(W.b.y), R1(W.b.vx), R1(W.b.vy)], f: F.map(k => R3(W[k] || 0)), P,
    i: W.items.map(cargo), a: W.fall.map(cargo),
    route: W.routeIndex ? [W.routeIndex, R3(W.shield), ...(W.job ? [R3(W.job.left), R3(W.job.a), R3(W.job.b)] : [])] : undefined,
    call: W.call && [W.call.k, R3(W.call.t), R1(W.call.h)],
    g: Object.keys(W.gone).map(Number), u: W.birds.map(o => [o.id, R(o.lx), R(o.ly), R(o.tx), R(o.ty), R1(o.p), o.dead]), k: W.hooks.map(h => [h.by, R(h.x), R(h.y), R3(h.ux), R3(h.uy), R(h.d), h.back, KI.indexOf(h.c)]), o: W.holes.map(h => [h.id, R(h.x), R3(h.p)]), q: W.rocks.map(o => [o.id, R(o.x), R(o.y), R(o.vy)]), e: W.ev, w: W.why };
}
const arr = v => Array.isArray(v) ? v : [], rows = (v, n = 24) => arr(v).slice(0, n).filter(Array.isArray).map(r => r.map(x => num(x)));
function unpack(a) {   // everything from the network is coerced, never trusted
  if (!a || typeof a !== 'object') return null; const W = newWorld(num(a.d), clamp(num(a.l) | 0, 0, LEVELS.length - 1)), b = arr(a.b);
  W.generation = num(a.generation); W.run = num(a.r); W.ph = ['lobby', 'play', 'over', 'win'].includes(a.h) ? a.h : 'lobby'; W.b = { x: num(b[0]), y: num(b[1]), vx: num(b[2]), vy: num(b[3]) }; F.forEach((k, i) => W[k] = num(arr(a.f)[i], W[k]));
  for (const q of Object.keys(a.P || {}).slice(0, C.MAXP)) {
    if (q in Object.prototype) continue;
    const p = arr(a.P[q]), slot = clamp(num(p[0]) | 0, 0, 3);
    const [gen, tick, ...pos] = arr(arr(a.seats)[slot]).slice(0, 7);
    const motion = pos.length === 5 ? { x:num(pos[0]), y:num(pos[1]), t:num(pos[2]), rs:num(pos[3]), hang:!!pos[4], dx:60, dy:110, use:false } : null;
    W.P[q] = { gen:num(gen), tick:num(tick), motion, slot, n: String(p[1] ?? '').slice(0, 10), sk: num(p[2]) & 3, bot: num(p[3]), carry: KI[num(p[4])] || '', hang: num(p[5]), fallId: num(p[13]), hx: num(p[6]), rs: num(p[7]), ack: num(p[8]), kn: num(p[9]), kx: num(p[10]), ky: num(p[11]), s: [0, 1, 2, 3, 4].map(i => num(arr(p[12])[i])) };
    const end = p[14];
    W.P[q].coverUntil = !W.P[q].bot && Number.isSafeInteger(end) && end > 0 && end <= LEVELS[W.lv].len + 1 && end * C.SEG > W.b.x ? end * C.SEG : 0;
  }
  const slots = Object.keys(W.P);
  const it = r => ({ id: r[0], k: KI[r[1]] || 'box', x: num(r[2]), y: num(r[3]), vx: num(r[4]), vy: num(r[5]),
    by: slots.find(id => W.P[id].slot === r[6]) || '', a: num(r[7], 9) });
  W.items = rows(a.i).map(it); W.fall = rows(a.a).map(it);
  const [index, shield, left, first, second] = arr(a.route);
  if (Number.isInteger(index) && index > 0 && index <= LEVELS[W.lv].len && routeJob(W, index - 1)) {
    W.routeIndex = index;
    W.shield = clamp(num(shield), 0, 18);
    if (num(left) > 0) W.job = { kind: routeJob(W, index - 1), left: Math.min(left, 16),
      a: clamp(num(first), 0, 1), b: clamp(num(second), 0, 1) };
  }
  if (Array.isArray(a.call) && [0, 1, 2].includes(a.call[0]) && Number.isFinite(a.call[1]) && Number.isFinite(a.call[2])) {
    W.call = { k: a.call[0], t: a.call[1], h: a.call[2] };
  }
  for (const k of arr(a.g).slice(0, 80)) W.gone[num(k)] = 1; W.birds = rows(a.u).map(r => ({ id: r[0], lx: num(r[1]), ly: num(r[2]), tx: num(r[3]), ty: num(r[4]), p: num(r[5]), dead: num(r[6]), vy: 0 }));
  W.hooks = arr(a.k).slice(0, 4).filter(Array.isArray).map(r => ({ by: String(r[0]), x: num(r[1]), y: num(r[2]), ux: num(r[3]), uy: num(r[4]), d: num(r[5]), back: num(r[6]), c: KI[num(r[7])] || '' }));
  W.holes = rows(a.o).map(r => ({ id: r[0], x: num(r[1]), p: num(r[2], 1) })); W.rocks = rows(a.q).map(r => ({ id: r[0], x: num(r[1]), y: num(r[2]), vy: num(r[3]) }));
  W.ev = arr(a.e).slice(-14).filter(Array.isArray).map(e => [num(e[0]), String(e[1]), num(e[2]), num(e[3]), num(e[4])]); W.why = String(a.w || '').slice(0, 20); return W;
}

/* ---------- computer teammate ---------- */
function plan(W) {   // best altitude for the next stretch: fast wind, no rock, no cloud
  let best = 0, bs = -1e9; const x = W.b.x;
  for (let k = 0; k < C.BANDS; k++) { const h = (k + .5) * C.BAND + 60; let s = 0; for (let d = 100; d <= 1300; d += 150) { const xx = x + d; if (ground(W, xx) + 120 > h) s -= 420; if (inCloud(W, xx, -h - 90)) s -= 260; s += windAt(W, xx, -h - 60) * (d < 700 ? 1 : .5) * .25; } s -= Math.abs(h + W.b.y) * .11; if (s > bs) { bs = s; best = h; } }
  return best;
}
function heed(W) { let g = 0; for (let d = 0; d <= 1000; d += 100) g = Math.max(g, ground(W, W.b.x + d) + 170); const c = W.call, on = c && c.k < 2 && W.T >= c.t && W.T - c.t < 9; return Math.max(g, on ? Math.min(c.h, 1420) : Math.min(-W.b.y, 1420)); }
const nextV = W => { const s = Math.floor(W.b.x / C.SEG); for (let i = s; i <= s + 1; i++) { const v = seg(W, i).village; if (v && v.x + v.w > W.b.x) return v.x - W.b.x; } return 1e9; };
// Send one available bot per occupied rail. Seat order breaks distance ties.
function rescueSide(W, id, bots) {
  const hanging = hangingCrew(W);
  if (!hanging.length) return 0;
  const available = bots.filter(q => {
    const p = W.pos?.[q];
    return p && !p.hang && !W.P[q].hang && !(p.stun > 0);
  });
  for (const side of new Set(hanging.map(q => Math.sign(W.P[q].hx)))) {
    if (!available.length) break;
    const distance = q => Math.abs(W.pos[q].x - side * 160);
    const nearest = available.reduce((a, b) => distance(b) < distance(a) ? b : a);
    if (nearest === id) return side;
    available.splice(available.indexOf(nearest), 1);
  }
  return 0;
}
function think(W, id, p, mem, dt) {
  const m = W.P[id], inp = { l: 0, r: 0, d: 0, j: 0, jh: 1 }, out = []; let use = false; mem.cd = (mem.cd || 0) - dt; mem.re = (mem.re || 0) - dt;
  if (!m || m.hang || W.ph !== 'play' || p.stun > 0) return { inp, out, use };
  const act = (k, a, b) => { if (mem.cd <= 0) { out.push([k, p.x, p.y, a, b]); mem.cd = .38 + Math.random() * .25; } }, go = (x, tol = 12) => { if (Math.abs(x - p.x) > tol) { inp[x > p.x ? 'r' : 'l'] = 1; return false; } return true; };
  if (mem.re <= 0) { mem.re = .35; mem.h = Object.keys(W.P).some(q => q !== id && !W.P[q].bot) ? heed(W) : plan(W); }
  const ids = Object.keys(W.P).sort((a, b) => W.P[a].slot - W.P[b].slot), bots = ids.filter(q => W.P[q].bot || q === id), rank = bots.indexOf(id), pilot = rank === 0, n = ids.length, others = q => (W.pos || {})[q];
  const taken = x => ids.some(q => q !== id && others(q) && others(q).use && Math.abs(others(q).x - x) < 50);
  const c = context(W, id, p.x, p.y), side = rescueSide(W, id, bots), err = mem.h + W.b.y, slack = (err + W.b.vy * 1.9) / 60;   // slack>0: need to climb
  /* With a person aboard, choosing the altitude is their job: bots only follow calls and keep off the rocks. */
  const human = ids.some(q => q !== id && !W.P[q].bot), call = human && W.call && W.T - W.call.t < 9 && W.T >= W.call.t ? W.call : null;
  if (side) {
    if (p.on === 'p') inp.d = 1;
    if (c?.k === 'pull' && Math.sign(p.x) === side) act('use', 'pull', c.q);
    else go(side * 160);
    return { inp, out, use };
  }
  if (m.carry === 'coal' && W.fuel < 84) { if (go(0, 20)) act('use'); return { inp, out, use }; }
  if (pilot && W.fuel > 0 && !taken(0) && -W.b.y - Math.max(ground(W, W.b.x), ground(W, W.b.x + 350)) < 110 && W.b.vy > -60) { if (go(0, 24)) use = true; return { inp, out, use }; }   // about to touch down: nothing else matters
  // A sole helper cannot wait at a delivery rail while a pilot is asking
  // for lift or a damaged envelope needs repair. Keep carrying the parcel.
  const sole = human && pilot && bots.length === 1 && LEVELS[W.lv].cloud > 0;
  if (sole && call?.k === 0 && slack > .5 && W.fuel > 0 && !taken(0)) {
    if (go(0, 24)) use = true;
    return { inp, out, use };
  }
  if (sole && W.holes.length && slack < .5 && m.carry !== 'coal') {
    const x = Math.sign(W.holes[0].x) * 140;
    if (p.on === 'p' && Math.sign(p.x) !== Math.sign(x)) inp.d = 1;
    else if (p.on === 'p') use = go(x, 40);
    else if (go(x, 20) && p.on === 'f') inp.j = 1;
    return { inp, out, use };
  }
  if (m.carry === 'box' || m.carry === 'goat') { const v = overVillage(W); const sd = mem.sd || (mem.sd = Math.random() < .5 ? -1 : 1); if (nextV(W) < 1100 || v) { const l = landing(W, sd * 170, -44, sd * 524, -367); p.f = sd; if (l && l.ok) { if (go(sd * 170, 30)) act('fire', sd, -.7); return { inp, out, use }; } } if (nextV(W) < 1100) { go(sd * 170, 30); if (!pilot || n > 1) return { inp, out, use }; } else if (W.items.length < 12) { if (go((rank % 2 ? -1 : 1) * 90, 30)) act('use'); return { inp, out, use }; } }
  if (pilot) { if (slack > .5 && W.fuel > 0 && !taken(0)) { if (go(0, 24)) use = true; return { inp, out, use }; } if (slack < (call ? -.8 : -2.4) && (!human || call) && !taken(ST.vent)) { if (go(ST.vent, 16)) use = true; if (use && c && c.k !== 'vent') act('use'); return { inp, out, use }; } }
  if (m.carry === 'coal') { if (go(rank % 2 ? 70 : -70, 14)) act('use'); return { inp, out, use }; }
  if (!m.carry && W.fuel < (call && call.k === 2 ? 84 : 62)) { const o = W.items.filter(o => o.k === 'coal').sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; if (o) { if (go(o.x, 18)) act('use'); return { inp, out, use }; } }
  if (W.holes.length && (n === 1 || !pilot || bots.length === 1 && slack < .5)) { const h = W.holes[0], x = Math.sign(h.x) * 140; if (p.on === 'p' && Math.sign(p.x) === Math.sign(h.x)) use = go(x, 40); else if (go(x, 20) && p.on === 'f') inp.j = 1; return { inp, out, use }; }
  if (p.on === 'p' && !W.holes.length) inp.d = 1;
  // Only one spare hand crosses to the opposite pump. Flight and rescue win.
  if (W.job?.kind === 'pump' && !m.carry && rank === bots.length - 1) {
    const helper = ids.find(q => !W.P[q].bot && !W.P[q].hang && others(q) && Math.abs(others(q).x) >= 130 && Math.abs(others(q).y) <= 4);
    if (helper) {
      const side = -Math.sign(others(helper).x);
      if ((side < 0 ? W.job.a : W.job.b) < 1) { go(side * 170); return { inp, out, use }; }
    }
  }
  if (!m.carry && nextV(W) < 900) { const o = W.items.filter(o => o.k === 'box' || o.k === 'goat').sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; if (o) { if (go(o.x, 18)) act('use'); return { inp, out, use }; } }
  if (!m.carry && mem.cd <= 0 && !W.hooks.some(h => h.by === id) && (W.items.length < 11 || W.birds.length)) {
    // A player calling the flight, working a station or firing a hook
    // can leave collection to us. No change to the player's own auto-aim.
    const supportOnly = ids.some(q => {
      const body = others(q), mate = W.P[q];
      return q !== id && !mate.bot && !mate.hang && body && !body.use && !(body.stun > 0)
        && W.b.x >= (mate.coverUntil || 0) && !W.hooks.some(h => h.by === q);
    });
    const a = autoAim(W, id, p, supportOnly);
    if (a) {
      const e = .06 * (Math.random() - .5), l = Math.hypot(a.x, a.y);
      act('fire', a.x / l + e, a.y / l + e);
      mem.cd = .9;
    }
  }
  if (Math.abs(W.tilt) > .1) go(-Math.sign(W.tilt) * 150, 30); else go([30, -90, 110, -30][m.slot], 40);
  return { inp, out, use };
}
Object.assign(G, { C, PERCH, ST, LEVELS, clamp, num, rnd, seg, ground, windAt, inCloud, newBody, stepBody, newWorld, addPlayer, removePlayer, startRun, context, act, stepWorld, goals, dist, total, routeBrief, crew, bob, picksNear, autoAim, overVillage, landing, nextV, pack, unpack, think, plan, WT });
})(typeof window !== 'undefined' ? (window.G = window.G || {}) : (globalThis.G = globalThis.G || {}));
