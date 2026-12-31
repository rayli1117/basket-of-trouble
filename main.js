/* Loop, input, rooms and menus. */
(function () {
'use strict';
const { C, LEVELS, num, clamp } = G, $ = id => document.getElementById(id);
const store = { get(k, d) { try { return localStorage.getItem('basket.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('basket.' + k, v); } catch {} } };
const tr = Lang.t;
const pilotNumber = Math.floor(Math.random() * 90 + 10);
const pilotName = () => tr('飛行員') + pilotNumber;
let customName = store.get('name', '');
const me = { n: customName || pilotName(), sk: num(+store.get('skin', Math.floor(Math.random() * 4))) & 3 };
let level = clamp(num(+store.get('level', 0)) | 0, 0, 5), stars = []; try { stars = JSON.parse(store.get('stars', '[]')); } catch {} if (!Array.isArray(stars)) stars = []; let best = num(+store.get('far', 0));
let W = G.newWorld(7, level), body = G.newBody(), net = null, code = '', host = true, hostId = '', myId = 'me', inGame = false, menuOpen = false;
let session = 0, checkpoint = null, urgent = false, sentUse = false;
let seen = new Map(), acts = [], seq = 0, lastEv = 0, first = true, runSeen = -1, others = new Map(), bots = new Map(), pubT = 0, tick = 0, joinedAt = 0, hostSeen = 0, snapT = -1, err = { x: 0, y: 0 }, savedRun = -1, fireQ = null, newBest = false;

/* ---------- input ---------- */
const keys = {}, mouse = { x: 0, y: 0, live: false }; let padMode = false, isTouch = matchMedia('(pointer:coarse)').matches, jumpEdge = false, dropEdge = false;
const MAP = { KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', KeyS: 'd', ArrowDown: 'd', KeyW: 'j', ArrowUp: 'j', Space: 'j', KeyF: 'u', KeyE: 'u', KeyK: 'u', KeyJ: 'a' };
const playing = () => inGame && !menuOpen && ['lobby', 'play'].includes(W.ph), mine = () => W.P[myId];
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; padMode = false; Sfx.start();
  if (e.code === 'Escape' && inGame && !e.repeat) return toggleMenu();
  if (/^Digit[1-4]$/.test(e.code) && playing()) return doAct('emo', +e.code[5] - 1);
  const k = MAP[e.code]; if (!k || !playing()) return; if (e.target.tagName === 'BUTTON') e.target.blur(); e.preventDefault(); if (!e.repeat) { if (k === 'a') mouse.live = false; press(k); }
});
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) keys[k] = false; });
function releaseInput() {
  for (const k in keys) keys[k] = false;
  jumpEdge = dropEdge = body.use = false;
  for (const p of locals.values()) p.use = false;
  pads.release();
}
addEventListener('blur', releaseInput);
addEventListener('pointerdown', () => { padMode = false; }, true);
function press(k) { keys[k] = true; if (k === 'j') jumpEdge = true; if (k === 'd') dropEdge = true; if (k === 'a') shoot(); if (k === 'u') { const c = ctx(); if (c && !c.hold && c.k !== 'no') doAct('use', c.k, c.q ?? c.i); } }
const ctx = () => mine() && !body.hang ? G.context(W, myId, body.x, body.y) : null;
function aimDir(id = myId, player = body) {
  if (id === myId && mouse.live && !isTouch) { const p = R.toLocal(mouse.x, mouse.y, dispB(), W.tilt), dx = p.x - body.x, dy = p.y - (body.y - 36), l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; }
  const a = G.autoAim(W, id, player); if (a) { const l = Math.hypot(a.x, a.y) || 1; return { x: a.x / l, y: a.y / l, lock: !W.P[id]?.carry, lx: a.x, ly: a.y }; } return { x: player.f * .72, y: -.7 };
}
function shoot(id = myId, p = body, send = doAct) {
  if (!W.P[id] || p.hang || p.stun > 0 || p.cd > 0 || W.ph !== 'play') return;
  const a = aimDir(id, p);
  p.cd = .3;
  if (Math.abs(a.x) > .15) p.f = Math.sign(a.x);
  send('fire', Math.round(a.x * 1000) / 1000, Math.round(a.y * 1000) / 1000);
}
const cv = $('c'); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { padMode = false; mouse.x = e.clientX; mouse.y = e.clientY; mouse.live = true; } });
cv.addEventListener('pointerdown', e => { Sfx.start(); if (e.pointerType === 'touch') { if (!isTouch) { isTouch = true; ui(); } return; } mouse.x = e.clientX; mouse.y = e.clientY; mouse.live = true; if (playing()) shoot(); });
for (const b of document.querySelectorAll('#pad [data-k]')) {
  const k = b.dataset.k; b.addEventListener('pointerdown', e => { e.preventDefault(); Sfx.start(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); if (playing()) press(k); });
  const up = () => { b.classList.remove('on'); keys[k] = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('contextmenu', e => e.preventDefault());
}
for (const b of document.querySelectorAll('#emo button')) b.addEventListener('click', () => { doAct('emo', +b.dataset.e); b.blur(); });
function doAct(k, a, b) {
  if (!mine()) return;
  if (host) { urgent = true; return G.act(W, myId, [++seq, k, Math.round(body.x), Math.round(body.y), a, b]); }
  if (k === 'use' && a === undefined) {
    const c = ctx();
    if (!c || c.hold || c.k === 'no') return;
    a = c.k; b = c.q ?? c.i;
  }
  urgent = true;
  acts.push(CrewInput.command(W, myId, ++seq, k, a, b, snapT));
  if (acts.length > 12) acts.shift();
}

/* Local seats share the basket and camera. Only P1 participates in online rooms. */
const locals = new Map();
const pads = BasketInput.controller({
  state: () => ({active: inGame, local: inGame && !net, phase: W.ph, menu: menuOpen, count: locals.size + 1}),
  primary(on) { padMode = on; if (on) mouse.live = false; },
  join: joinLocal, pause: toggleMenu, notice: toast
});
function joinLocal() {
  if (net || !inGame || W.ph !== 'play') return null;
  const seat = locals.size + 1, id = 'local-' + seat;
  const bot = Object.keys(W.P).find(q => W.P[q].bot && W.P[q].slot === seat);
  if (Object.keys(W.P).length >= C.MAXP) {
    if (!bot) { toast('已經有 4 個玩家喇'); return null; }
    removeCrew(bot);
  }
  const skin = [0, 1, 2, 3].find(k => !Object.values(W.P).some(m => m.sk === k));
  const m = G.addPlayer(W, id, {n: 'P' + (seat + 1), sk: skin ?? seat});
  // Humans occupy consecutive seats. Move the bot to the newly allocated
  // slot without discarding its body, inventory or stats when there's space.
  if (bot && W.P[bot]) {
    W.P[bot].slot = m.slot;
    m.slot = seat;
  }
  m.localSeat = seat;
  const p = G.newBody();
  spawn(p, m.slot);
  p.localSeat = seat;
  locals.set(id, p);
  Sfx.play('vote');
  return seat;
}
function controllerInput(id, p, seat) {
  if (!playing()) { p.use = false; return {}; }
  const send = id === myId ? doAct : (k, a, b) => G.act(W, id, [0, k, p.x, p.y, a, b]);
  return pads.gameplay(seat, W, id, p, send, () => {
    if (id === myId) mouse.live = false;
    shoot(id, p, send);
  });
}

/* ---------- rooms ---------- */
const dispB = () => ({ x: W.b.x + err.x, y: W.b.y + err.y, vx: W.b.vx, vy: W.b.vy });
function reset() { $('toast').hidden = true; releaseInput(); pads.reset(); locals.clear(); checkpoint = null; hostId = ''; body = G.newBody(); others.clear(); bots.clear(); seen.clear(); acts = []; seq = 0; lastEv = 0; first = true; runSeen = -1; snapT = -1; err = { x: 0, y: 0 }; urgent = sentUse = false; pubT = 0; R.clear(); }
const go = () => G.startRun(W, Math.random() * 1e9, level);
function solo(n) { leave(); W = G.newWorld(Math.random() * 1e9, level); inGame = true; G.addPlayer(W, myId, me); for (let i = 0; i < n; i++) addBot(); go(); ui(); }
async function open(c, create) {
  leave();
  const attempt = session;
  busy(create ? '開緊房…' : '搵緊間房…');
  try {
    const n = await Net.open('v' + CrewInput.version + '-' + c, create);
    if (attempt !== session) { n.close(); return; }
    net = n; code = c; myId = n.id; joinedAt = performance.now(); hostSeen = joinedAt;
    async function wait(t, ready) {
      const start = performance.now();
      while (net === n && !ready() && performance.now() - start < t) {
        publish(); listen(); await new Promise(q => setTimeout(q, 110));
      }
    }
    if (create) { W = G.newWorld(Math.random() * 1e9, level); G.addPlayer(W, myId, me); }
    else { host = false; await wait(9000, () => snapT >= 0); if (net !== n) return; if (snapT < 0) throw new Error('offline'); await wait(4000, mine); if (net !== n) return; if (!mine()) throw new Error('full'); }
    inGame = true; busy(''); ui(); announce();
  } catch (e) { if (attempt !== session) return; leave(); busy({ offline: Net.kind === 'claude' ? '連唔到線。要用 Claude 帳戶登入，同埋俾人邀請咗入呢個頁面，先可以開房或者入房。' : '連唔到線，試下轉網絡再入房，或者撳「自己開波」。', noroom: Lang.en ? 'Room ' + c + ' not found. Check the code or ask the host to reopen.' : '搵唔到「' + c + '」呢間房。檢查下房號，或者叫朋友再開過。', full: '間房滿咗喇（最多 4 個人）。' }[e.message] || '連線出錯，再試一次。'); }
}
function leave() { session++; busy(''); if (net) net.close(); net = null; code = ''; host = true; myId = 'me'; inGame = false; menuOpen = false; W = G.newWorld(7, level); reset(); announce(); ui(); }
function addBot() { const n = ['阿笠', '饅頭', '豆豉'].find(n => !Object.values(W.P).some(p => p.n === n)); if (!n) return; const used = Object.values(W.P).map(p => p.sk); G.addPlayer(W, 'bot-' + n, { n, sk: [0, 1, 2, 3].find(k => !used.includes(k)) ?? 0, bot: 1 }); }
const isP = d => d && typeof d === 'object', r0 = Math.round;
const packB = q => [r0(q.x), r0(q.y), r0(q.vx), r0(q.vy), q.f, q.on ? 1 : 0, q.use ? 1 : 0, q.hang ? 1 : 0, q.stun > 0 ? 1 : 0, q.inv > 0 ? 1 : 0];
function publish() {
  if (!net) return; const d = { v: CrewInput.version, r: W.run, g: mine()?.gen || 0, s: mine()?.rs || 0, c: ++tick, h: host && inGame ? 1 : 0, n: me.n, k: me.sk, p: packB(body), q: acts };
  if (d.h) { d.w = G.pack(W); d.B = {}; for (const [id, o] of bots) d.B[id] = packB(o.p); if (JSON.stringify(d).length > 3400) d.w.e = d.w.e.slice(-4); }
  net.set(d, urgent);
  urgent = false; sentUse = body.use;
}
function other(id, a) {   // a remote body, eased towards what they last sent
  let o = others.get(id); if (!o) others.set(id, o = { p: G.newBody(), ex: 0, ey: 0, raw: null }); if (o.raw === a || !Array.isArray(a)) return; o.raw = a; o.coast = .12; const p = o.p, x = clamp(num(a[0]), -900, 900), y = clamp(num(a[1]), -900, 900);
  if (o.init && Math.hypot(p.x - x, p.y - y) < 220) { o.ex = p.x - x; o.ey = p.y - y; } else o.ex = o.ey = 0; o.init = 1;
  Object.assign(p, { tx: x, ty: y, vx: num(a[2]), vy: num(a[3]), f: a[4] < 0 ? -1 : 1, on: a[5] ? (y < -60 ? 'p' : 'f') : '', use: !!a[6], hang: !!a[7], stun: a[8] ? .2 : 0, inv: a[9] ? .2 : 0 });
}
function listen() {   // read what everybody last published
  if (!net) return; const now = performance.now(), peers = net.peers(); let bh = null;
  for (const [id, incoming] of peers) {
    if (id === myId || !CrewInput.packet(id, incoming, id === hostId ? checkpoint : null)) continue;
    let s = seen.get(id);
    if (!s || incoming.c > s.c) {
      s = {c: incoming.c, at: now, d: incoming};
      seen.set(id, s);
      if (!host || incoming.h) other(id, incoming.p);
    }
    const d = s.d;
    if (d.h && isP(d.w) && now - s.at < 1500 && (!bh || clockOf(d) > clockOf(bh.d))) bh = { id, d, at: s.at };
  }
  for (const [id, s] of [...seen]) if (!peers.has(id) && now - s.at > 2500 || now - s.at > 9000) { seen.delete(id); others.delete(id); }
  if (host && inGame) {
    // With PeerJS the owner of the room id is the sole authority. A former
    // host that rejoins as a spoke must yield even if its local clock is ahead.
    const demoted = net.canHost && net.alive() && !net.canHost();
    if (!demoted && (net.canHost || !bh || clockOf(bh.d) <= W.T + .01)) return;
    host = false; bots.clear(); seq = mine()?.ack || 0; snapT = -1; checkpoint = null; ui();
  }
  if (bh) {
    hostSeen = bh.at;
    const T = clockOf(bh.d);
    if (T !== snapT || hostId !== bh.id || checkpoint?.r !== bh.d.r) {
      const n = G.unpack(bh.d.w);
      if (n) { snapT = T; checkpoint = bh.d.w; adopt(n); }
    }
    hostId = bh.id;
    if (isP(bh.d.B)) for (const q of Object.keys(bh.d.B).slice(0, 3)) other(q, bh.d.B[q]);
  }
  else if (inGame && !host && now - hostSeen > 2600) {   // the host is gone: the next seat takes over from the last snapshot
    const live = [...seen].filter(([, s]) => now - s.at < 2500).map(([id]) => id).concat(myId).filter(id => W.P[id]).sort((a, b) => W.P[a].slot - W.P[b].slot);
    if (net.canHost ? net.canHost() : live[0] === myId || now - hostSeen > 8000) {
      // Prediction continues while disconnected. Never promote those extrapolated
      // positions (or a half-animated hook) into the authoritative simulation.
      const saved = G.unpack(checkpoint);
      if (!saved?.P[myId]) return;
      W = saved;
      removeCrew(hostId);
      seen.delete(hostId);
      CrewInput.consume(W, myId, body, acts);
      host = true; hostId = myId; err = { x: 0, y: 0 }; acts = []; level = W.lv;
      toast('房主走咗，由你接手，繼續飛！'); ui(); announce();
    }
  }
}
const clockOf = d => num(Array.isArray(d.w.f) ? d.w.f[16] : 0);
function adopt(n) {
  const o = W, b0 = dispB(); if (o.run === n.run) { const ex = b0.x - n.b.x, ey = b0.y - n.b.y; err = Math.hypot(ex, ey) < 200 ? { x: ex, y: ey } : { x: 0, y: 0 };
    for (const [k, X, Y] of [['items', 'x', 'y'], ['fall', 'x', 'y'], ['birds', 'lx', 'ly'], ['rocks', 'x', 'y']]) for (const v of n[k]) { const y = o[k].find(z => z.id === v.id); if (y) { const dx = y[X] + (y.ex || 0) - v[X], dy = y[Y] + (y.ey || 0) - v[Y]; if (Math.hypot(dx, dy) < 160) { v.ex = dx; v.ey = dy; } } }
    for (const h of n.hooks) { const y = o.hooks.find(z => z.by === h.by && z.back === h.back); if (y && Math.hypot(y.x - h.x, y.y - h.y) < 120) { h.x = (h.x + y.x) / 2; h.y = (h.y + y.y) / 2; } }
    const dt = o.tilt - n.tilt; if (Math.abs(dt) < .2) n.tilt += dt * .7;
  } else err = { x: 0, y: 0 };
  if (first) { first = false; lastEv = n.evn; } W = n; if (!host) level = n.lv; const m = mine(); if (m) {
    acts = acts.filter(a => a[4] === W.run && a[5] === m.gen && a[0] > m.ack);
    if (o.P[myId]?.gen !== m.gen || o.run !== W.run) seq = m.ack;
  }
}
function removeCrew(id) {
  G.removePlayer(W, id);
  bots.delete(id);
  others.delete(id);
}
function hostNet() {   // host only: seats, requests, leavers
  const now = performance.now();
  for (const [id, s] of seen) { const d = s.d; if (now - s.at > 5000 || d.h) continue; let m = W.P[id];
    if (!m) { if (Object.keys(W.P).length >= 4) { const b = Object.keys(W.P).find(q => W.P[q].bot); if (b) removeCrew(b); } m = G.addPlayer(W, id, { n: d.n, sk: d.k }); if (!m) continue; toast(m.n + tr(' 上咗嚟！')); ui(); }
    if (W.ph === 'lobby') { m.n = String(d.n || '玩家').slice(0, 10); m.sk = num(d.k) & 3; }
    const ack = m.ack;
    if (d.c > (m.tick || 0) && CrewInput.receive(W, id, d)) {
      other(id, d.p);
      if (m.ack !== ack) urgent = true;
    }
  }
  for (const id in W.P) if (id !== myId && !W.P[id].bot) {
    const m = W.P[id];
    if (seen.has(id)) delete m.absentSince;
    else if (now - (m.absentSince ??= now) > 4000) {
      toast(m.n + tr(' 走咗')); removeCrew(id); ui();
    }
  }
}

/* ---------- main loop ---------- */
function applyBody(p, m) {   // things the host decided about this body
  if (p.rs === undefined) { p.rs = m.rs; p.kn = m.kn; }
  if (p.kn !== m.kn) { p.kn = m.kn; if (p.inv <= 0 && !p.hang) { p.vx = m.kx; p.vy = m.ky; p.on = ''; p.y -= 2; p.stun = .36; p.inv = .8; } }
  if (p.hang && m.rs !== p.rs) { p.hang = false; p.x = Math.sign(p.x || 1) * 150; p.y = -70; p.vy = -120; p.inv = 1.2; } p.rs = m.rs;
}
function spawn(p, slot) { const { rs, kn } = p; Object.assign(p, G.newBody(), { x: [60, -60, 130, -120][slot], rs, kn }); }
function bounds(p, id) { if (p.hang || p.y <= 64) return; if (W.ph === 'play') { p.hang = true; p.hangT = 0; if (id === myId) doAct('fall'); else G.act(W, id, [0, 'fall', p.x, p.y]); p.x = Math.sign(p.x) * C.HB; } else { p.x = 0; p.y = -60; p.vy = 0; } }
function update(dt) {
  if (net) listen();
  if (net?.failed?.()) { leave(); busy('重新連線失敗，請再入房或者撳「自己開波」。'); return; }
  if (!net && menuOpen) return;
  if (host) {
    if (net) hostNet();
    const pos = {};
    for (const id in W.P) {
      const p = net && id !== myId && !W.P[id].bot ? CrewInput.position(W, W.P[id]) : bodyOf(id);
      if (p && !p.hang) pos[id] = p;
    }
    if (inGame) G.stepWorld(W, pos, dt); else W.T += dt;
  }
  else { W.T += dt; const k = Math.exp(-8 * dt), ease = o => { if (o.ex || o.ey) { o.ex *= k; o.ey *= k; } }; err.x *= k; err.y *= k;
    if (W.ph === 'play' && performance.now() - hostSeen < 1500) { W.b.x += W.b.vx * dt; W.b.y += W.b.vy * dt; W.tilt = clamp(W.tilt + W.vt * dt, -.42, .42); W.storm += dt * LEVELS[W.lv].storm; for (const o of W.items) { if (o.y < -2) { o.vy += 1300 * dt; o.y = Math.min(0, o.y + o.vy * dt); } o.x += o.vx * dt; ease(o); } for (const o of W.fall) { o.x += o.vx * dt; o.y += o.vy * dt; ease(o); } for (const o of W.rocks) { o.y += o.vy * dt; ease(o); } for (const o of W.birds) ease(o); for (const h of W.hooks) if (!h.back) { h.x += h.ux * C.HOOKV * dt; h.y += h.uy * C.HOOKV * dt; } } }
  if (runSeen !== W.run) { runSeen = W.run; spawn(body, mine() ? mine().slot : 0); for (const [id, p] of locals) spawn(p, W.P[id].slot); for (const [id, o] of bots) if (W.P[id]) spawn(o.p, W.P[id].slot); for (const o of others.values()) o.init = 0; ui(); }
  const m = mine();
  if (m && inGame) {
    applyBody(body, m);
    const inp = controllerInput(myId, body, 0);
    if (playing()) {
      if (keys.l || keys.r) { inp.l = keys.l; inp.r = keys.r; }
      inp.j ||= jumpEdge; inp.jh ||= keys.j; inp.d ||= dropEdge;
      body.use ||= !!(keys.u && ctx()?.hold);
    }
    jumpEdge = dropEdge = false;
    if (window.AUTOPILOT) { const r = G.think(W, myId, body, window.AUTOPILOT, dt); Object.assign(inp, r.inp); body.use = r.use; for (const a of r.out) doAct(a[0], a[3], a[4]); }
    G.stepBody(body, inp, { tilt: W.tilt, carry: m.carry }, dt); if (body.jumped) Sfx.play('jump'); if (body.landed) Sfx.play('land'); bounds(body, myId);
    if (body.hang) { body.hangT = (body.hangT || 0) + dt; if (!m.hang && body.hangT > 3) { body.hang = false; body.x = 0; body.y = -60; } }
  }
  for (const [id, p] of locals) {
    const q = W.P[id];
    applyBody(p, q);
    const inp = controllerInput(id, p, p.localSeat);
    G.stepBody(p, inp, { tilt: W.tilt, carry: q.carry }, dt);
    if (p.jumped) Sfx.play('jump');
    if (p.landed) Sfx.play('land');
    bounds(p, id);
  }
  if (host) for (const id in W.P) { const q = W.P[id]; if (!q.bot) continue; let o = bots.get(id); if (!o) { bots.set(id, o = { p: G.newBody(), mem: {} }); const r = others.get(id); r ? Object.assign(o.p, r.p) : spawn(o.p, q.slot); others.delete(id); }
    applyBody(o.p, q); const r = G.think(W, id, o.p, o.mem, dt); o.p.use = r.use; for (const a of r.out) G.act(W, id, [0, ...a]); G.stepBody(o.p, r.inp, { tilt: W.tilt, carry: q.carry }, dt); bounds(o.p, id); }
  for (const [id, o] of others) {
    if (bots.has(id)) continue;
    // Coast through a missed sample, then hold until fresh data. Keep easing
    // residual error even after extrapolation stops. Never move the host hitbox.
    const p = o.p, k = Math.exp(-11 * dt), step = Math.min(o.coast, dt);
    o.coast -= step;
    o.ex *= k; o.ey *= k;
    p.step += Math.abs(p.vx) * step;
    if (!p.hang && step) {
      p.tx = clamp(p.tx + p.vx * step, -420, 420);
      if (!p.on) {
        p.vy += C.GRAV * step * .8; p.ty += p.vy * step;
        if (Math.abs(p.tx) < C.HB && p.ty > 0) p.ty = 0;
      }
    }
    p.x = p.tx + o.ex; p.y = p.ty + o.ey;
  }
  for (const e of W.ev) if (e[0] > lastEv) { lastEv = e[0]; if (inGame) R.event(e); }
  if (inGame && ['over', 'win'].includes(W.ph) && savedRun !== W.run) { savedRun = W.run; newBest = false; if (W.lv < 5) { if (W.stars > num(stars[W.lv])) { stars[W.lv] = W.stars; newBest = true; store.set('stars', JSON.stringify(Array.from({ length: 5 }, (_, i) => num(stars[i])))); } } else if (G.dist(W) > best) { best = G.dist(W); newBest = true; store.set('far', best); } ui(); }
  if (uiKey() !== lastKey) ui();
  if (net) {
    // Coalesce edges within a frame. Continuous movement keeps its usual rate.
    if (body.jumped || body.use !== sentUse) urgent = true;
    pubT -= dt;
    if (pubT <= 0 || (urgent && pubT <= .042)) { pubT = .062; publish(); }
  }
  updateConnectionStatus();
}
function updateConnectionStatus() {
  const stale = net && inGame && !host && performance.now() - hostSeen > 850;
  const offline = net && inGame && !net.alive();
  const status = $('lost');
  status.hidden = !offline && !stale;
  if (!status.hidden) {
    const message = offline ? tr('斷咗線，重新連緊…') : tr('等緊房主同步…');
    if (status.textContent !== message) status.textContent = message;
  }
}
const bodyOf = id => id === myId ? body : locals.has(id) ? locals.get(id) : bots.has(id) ? bots.get(id).p : (others.get(id) || {}).p;
let last = performance.now(), clock = 0, painted = 0;
function advance(now) { let d = Math.min((now - last) / 1000, document.hidden ? 1.2 : .25); last = now; while (d > 0) { const s = Math.min(d, 1 / 60 + .001); update(s); d -= s; clock += s; } }
function draw(now) {
  requestAnimationFrame(draw); pads.frame(); const dt = clamp((now - painted) / 1000, 0, .05); painted = now; if (now > last) advance(now);
  const b = dispB(), players = [], m = mine(); if (inGame) { for (const id in W.P) { const p = bodyOf(id); if (p) players.push({ id, p, m: W.P[id] }); } } else { b.y += Math.sin(clock) * 6 - 60; for (let i = 0; i < 4; i++) players.push({ id: i, p: { ...G.newBody(), x: [-165, -70, 75, 160][i], f: i < 2 ? 1 : -1 }, m: { slot: i, n: '', sk: i, carry: i === 1 ? 'box' : '' } }); }
  const live = playing() && m && W.ph === 'play', local = locals.size > 0;
  const cues = local && live ? [] : null;
  let aim = null;
  if (live) for (const {id, p, m} of players) {
    if (p !== body && !locals.has(id)) continue;
    const seat = p === body ? 0 : p.localSeat, pad = seat > 0 || padMode;
    const a = aimDir(id, p), x = p.x, y = p.y - (m.carry ? 44 : 34);
    const path = p.hang ? null : m.carry ? {throw:1, x, y, vx:a.x * 640, vy:a.y * 640}
      : {x, y, vx:a.x, vy:a.y, lock:a.lock, lx:a.lx, ly:a.ly};
    if (!seat && (m.carry || mouse.live && !isTouch || a.lock || pad)) aim = path;
    if (cues) {
      const ready = path?.throw && ['box','goat'].includes(m.carry) && G.landing(W, x, y, path.vx, path.vy)?.ok;
      cues.push({seat, m, pad, ready, touch: isTouch && !pad, held:p.use, color:R.COL[m.slot],
        missing:seat > 0 && !pads.connected(seat), aim:path, ctx:G.context(W, id, p.x, p.y)});
    }
  }
  SeatUI.update(cues, padMode, W);
  Sfx.flight(W, menuOpen && !net);
  R.frame({ W, b, me: body, players, cues, pad:padMode, ctx: live ? ctx() : null, aim, mouse: mouse.live, help: menuOpen, t: clock, dt, touch: isTouch && !padMode, menu: !inGame || W.ph === 'lobby' });
}
/* A hidden tab stops painting, but the host must keep flying for everyone else. */
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); w.onmessage = () => { if (document.hidden) advance(performance.now()); }; } catch { setInterval(() => { if (document.hidden) advance(performance.now()); }, 250); }

/* ---------- menus ---------- */
let lastKey = ''; const uiKey = () => Object.entries(W.P).map(([i, p]) => i + p.n + p.sk).join() + [host, W.run, W.ph, W.lv, inGame, menuOpen, hostId, savedRun === W.run];
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
let toastT = 0; function toast(s) { const t = $('toast'); t.textContent = Lang.notice(s); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2600); }
const busy = s => { $('msg').textContent = tr(s); };
function face(k, size = 52) { const c = el('canvas', 'face'); c.width = c.height = 120; c.style.width = c.style.height = size + 'px'; R.portrait(c, k); return c; }
const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n);
function levels(box, can) { box.replaceChildren(); LEVELS.forEach((L, i) => { const b = el('button', 'lv'); b.id = box.id + i; b.append(el('b', '', tr(L.n)), el('small', '', i < 5 ? starText(num(stars[i])) : best ? tr('最遠 ') + best + tr(' 米') : tr('無盡'))); b.title = tr(L.d); b.setAttribute('aria-pressed', String(i === level)); b.disabled = !can; b.onclick = () => { level = i; store.set('level', i); if (inGame) W.lv = i; else W = G.newWorld(7, i); ui(); }; box.append(b); }); }
let helpRun;
function ui() {
  // A remote finish or restart must also release the guest's controls.
  if (!inGame || W.run !== helpRun || !['play', 'lobby'].includes(W.ph)) menuOpen = false;
  document.body.classList.toggle('help', menuOpen);
  // Keep disconnect notices readable without covering the controls.
  if (menuOpen && $('toast').parentNode !== $('menu')) $('liveNotice').after($('toast'));
  if (!menuOpen && $('toast').parentNode === $('menu')) $('lost').before($('toast'));
  $('liveNotice').hidden = !net;
  pads.refresh();
  lastKey = uiKey(); const ph = W.ph; if (inGame && !host) level = W.lv;
  $('title').hidden = inGame; $('room').hidden = !(inGame && ph === 'lobby'); $('end').hidden = !(inGame && ['over', 'win'].includes(ph)); $('menu').hidden = !menuOpen;
  document.body.classList.toggle('playing', inGame && ['lobby', 'play'].includes(ph)); document.body.classList.toggle('touch', isTouch);
  levels($('lvA'), true); levels($('lvB'), host); $('lvD').textContent = tr(LEVELS[level].d);
  if (!$('room').hidden) {
    $('code').textContent = code; const box = $('crew'); box.replaceChildren(); const n = Object.keys(W.P).length;
    for (const [id, p] of Object.entries(W.P).sort((a, b) => a[1].slot - b[1].slot)) { const r = el('div', 'mate'); r.style.setProperty('--c', R.COL[p.slot]); r.append(face(p.sk, 44), el('b', '', id === myId ? me.n : Lang.name(p)), el('span', 'tag', p.bot ? tr('電腦') : id === myId ? tr('你') : id === hostId ? tr('房主') : '')); if (p.bot && host) { const x = el('button', 'x', tr('踢走')); x.onclick = () => { removeCrew(id); ui(); }; r.append(x); } box.append(r); }
    if (n < 4) box.append(el('div', 'mate empty', Lang.en ? `Open seats: ${4 - n}` : `仲有 ${4 - n} 個位，等緊朋友…`)); $('addbot').hidden = !host || n >= 4; $('start').hidden = !host; $('wait').hidden = host;
  }
  if (!$('end').hidden) {
    $('toast').hidden = true;
    const win = ph === 'win', e5 = W.lv === 5, gl = G.goals(W); $('endT').textContent = win ? tr('到埗喇！') : e5 ? tr('旅程完結') : tr('冧籃喇…'); $('endS').textContent = win ? starText(W.stars) : e5 ? G.dist(W) + tr(' 米') : starText(0);
    $('endN').textContent = Lang.en ? Lang.result(W, gl, G.dist(W)) : win ? `送到 ${W.score} 件貨，用咗 ${Math.round(W.go)} 秒。` + (W.stars < 2 ? `送夠 ${gl[1]} 件有兩粒星。` : W.stars < 3 ? `送夠 ${gl[2]} 件有三粒星。` : '全滿分！') : `${W.why || '撞壞咗個籃'}。送到 ${W.score} 件貨，飛咗 ${G.dist(W)} 米。`; if (newBest) $('endN').textContent += tr(' 新紀錄！');
    const t = $('stats'); t.replaceChildren(); const h = el('tr'); for (const s of ['', '噴火秒', '鉤中', '送貨', '救人', '跌落']) h.append(el('th', '', tr(s))); t.append(h);
    for (const p of Object.values(W.P).sort((a, b) => a.slot - b.slot)) { const r = el('tr'), n = el('td', '', p.localSeat ? p.n : 'P' + (p.slot + 1) + ' ' + (p === mine() ? tr('你') : Lang.name(p))); n.style.color = R.COL[p.slot]; r.append(n); for (const v of p.s) r.append(el('td', '', String(Math.round(v)))); t.append(r); }
    $('next').hidden = !(host && win && W.lv < 4); $('again').hidden = !host; $('toroom').hidden = !(host && net); $('waitend').hidden = host;
  }
}
function toggleMenu() {
  if (!['play', 'lobby'].includes(W.ph)) return;
  helpRun = W.run;
  menuOpen = !menuOpen;
  releaseInput();
  ui();
  if (menuOpen) $('resume').focus({ preventScroll: true });
}
$('name').value = me.n; $('name').addEventListener('input', e => { customName = e.target.value.trim().slice(0, 10); me.n = customName || pilotName(); store.set('name', customName); });
R.init(cv);
const skinNames = ['柴犬', '貓', '青蛙', '企鵝'];
skinNames.forEach((n, i) => { const b = el('button', 'skin'); b.id = 'skin' + i; b.append(face(i), el('span', '', tr(n))); b.setAttribute('aria-pressed', String(me.sk === i)); b.onclick = () => { me.sk = i; store.set('skin', i); document.querySelectorAll('.skin').forEach((x, j) => x.setAttribute('aria-pressed', String(i === j))); }; $('skins').append(b); });
const on = (id, f) => $(id).addEventListener('click', e => { Sfx.start(); Sfx.play('vote'); e.currentTarget.blur(); f(); });
let nb = 1; on('solo', () => solo(nb)); on('botN', () => { nb = (nb + 1) % 4; $('botN').textContent = tr('電腦隊友：') + nb; });
on('make', () => open(Net.newCode(), true)); $('joinF').addEventListener('submit', e => { e.preventDefault(); Sfx.start(); const c = $('codeIn').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 4) return busy(tr('房號係 4 個字。')); $('codeIn').blur(); open(c, false); });
on('addbot', () => { addBot(); ui(); }); on('start', go); on('again', go); on('next', () => { level = Math.min(4, W.lv + 1); store.set('level', level); go(); }); for (const i of ['leave', 'quit', 'endquit']) on(i, leave); on('resume', toggleMenu); on('menuB', toggleMenu);
on('toroom', () => { const { P, generation, run, evn, T } = W; W = Object.assign(G.newWorld(Math.random() * 1e9, level), { P, generation, run: run + 1, evn, T }); for (const p of Object.values(P)) { p.motion = null; p.joined = T; p.carry = ''; if (p.hang) { p.hang = 0; p.rs++; } } ui(); });
const soundButtons = ['snd', 'snd2', 'sndTitle'].map($);
function showMix() {
  for (const button of soundButtons) {
    button.textContent = tr('聲音：') + (Sfx.on ? tr('開') : tr('熄'));
    button.setAttribute('aria-pressed', String(Sfx.on));
  }
  for (const input of document.querySelectorAll('.mixer input')) {
    input.value = Sfx.level(input.name);
    input.nextElementSibling.textContent = input.value + '%';
    input.setAttribute('aria-valuetext', input.value + '%');
  }
}
for (const button of soundButtons) button.addEventListener('click', () => {
  Sfx.toggle(); showMix(); button.blur();
});
for (const panel of document.querySelectorAll('.mixer')) {
  if (panel.tagName === 'DETAILS') panel.ontoggle = () => {
    if (panel.open) panel.scrollIntoView({block:'nearest'});
  };
  for (const [key, title] of [['effects', '音效'], ['music', '音樂']]) {
    const label = el('label', '', tr(title)), input = el('input');
    input.type = 'range'; input.name = key;
    input.setAttribute('aria-label', tr(title));
    input.oninput = () => { Sfx.level(key, +input.value); showMix(); };
    input.onchange = () => { if (key === 'effects') Sfx.play('vote'); };
    if (panel.closest('#menu')) input.onkeydown = e => {
      if (e.code === 'Escape' && !e.repeat) { e.stopPropagation(); toggleMenu(); }
    };
    label.append(input, el('span')); panel.append(label);
  }
}
showMix();
on('copy', async () => { const s = Net.kind === 'claude' ? Lang.en ? `Join Basket of Trouble! Room code: ${code}` : `一齊玩《一籃子麻煩》，入房號：${code}` : location.origin + location.pathname + '#' + code; try { await navigator.clipboard.writeText(s); toast(tr('抄咗，貼俾朋友就得')); } catch { toast(tr('抄唔到，房號係 ') + code); } });
const showInvite = () => $('how').textContent = Net.kind === 'claude' ? tr('朋友開同一個頁面，喺首頁撳你間房，或者輸入房號。') : tr('將連結傳俾朋友，撳入去就會直接入房。');

/* On claude.ai, everyone with the page open can see which rooms are waiting. */
let lobbyRoom = null; function announce() { if (lobbyRoom) lobbyRoom.presence({ rc: code && host ? code : null, rn: code && host ? me.n : null }).catch(() => {}); }
if (Net.kind === 'claude') Net.claudeRoom().then(r => { if (!r) return; lobbyRoom = r; announce(); r.onPeers(() => { const box = $('rooms'); box.replaceChildren(); for (const p of r.peers().filter(p => !p.sameTab && /^[A-Z0-9]{4}$/.test(p.presence.rc || '')).slice(0, 5)) { const c = p.presence.rc, b = el('button', 'wide');
  b.dataset.host = String(p.presence.rn || (Lang.en ? 'Friend' : '朋友')).slice(0, 10); b.dataset.code = c;
  showRoom(b); b.onclick = () => { Sfx.start(); open(c, false); }; box.append(b); } }, () => { lobbyRoom = null; }); });
function showRoom(b) {
  const {host, code} = b.dataset;
  b.textContent = Lang.en ? `Join ${host} (${code})` : `入 ${host} 間房（${code}）`;
}
showInvite();
for (const b of document.querySelectorAll('.language')) b.onclick = () => {
  Lang.switchLanguage();
  updateConnectionStatus();
  if (!customName) {
    me.n = pilotName();
    $('name').value = me.n;
  }
  document.querySelectorAll('.skin span').forEach((label, i) => {
    label.textContent = tr(skinNames[i]);
  });
  for (const input of document.querySelectorAll('.mixer input')) {
    const title = tr(input.name === 'effects' ? '音效' : '音樂');
    input.parentNode.firstChild.data = title;
    input.setAttribute('aria-label', title);
  }
  document.querySelectorAll('#rooms button').forEach(showRoom);
  $('botN').textContent = tr('電腦隊友：') + nb;
  $('toast').hidden = true;
  busy('');
  showMix(); showInvite(); ui();
};
$('botN').textContent = tr('電腦隊友：') + nb;
ui(); last = painted = performance.now(); requestAnimationFrame(draw); if (document.fonts) document.fonts.load('20px "LXGW Marker Gothic"', '一籃子麻煩').catch(() => {});
const hs = location.hash.slice(1).toUpperCase(); if (/^[A-Z0-9]{4}$/.test(hs)) open(hs, false);
window.DEBUG = { get W() { return W; }, get body() { return body; }, get host() { return host; }, get net() { return net; }, get id() { return myId; } };
})();
