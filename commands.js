/* Versioned guest inputs. Coordinates belong to body samples, never commands.
   Local players and bots still call G.act directly. */
(function (root) {
'use strict';
// The room prefix and packet gate must advance together when peers would
// derive different terrain or wind from the same snapshot. v3 has the
// encounter fields but still generates the previous late-route wind table.
const version = 4;
const integer = n => Number.isSafeInteger(n) && n >= 0;
const range = (x, max) => Number.isFinite(x) && Math.abs(x) <= max;
const playerId = id => typeof id === 'string' && id.length > 0 && id.length <= 128 &&
  !(id in Object.prototype);
function body(p) {
  return Array.isArray(p) && p.length === 10 && range(p[0], 900) && range(p[1], 400) &&
    range(p[2], 700) && range(p[3], 1050) && (p[4] === 1 || p[4] === -1) &&
    p.slice(5).every(x => x === 0 || x === 1);
}
// Check live snapshots before they can replace a migration checkpoint.
// Compare only against the same authority, never a client's predicted clock.
function snapshot(id, d, previous) {
  const w = d.w, slot = w?.P?.[id]?.[0], time = w?.f?.[16];
  if (w?.rules !== version || w.r !== d.r || !integer(w.generation) ||
      !integer(slot) || slot >= 4 || !d.g || d.g > w.generation || w.seats?.[slot]?.[0] !== d.g ||
      !Number.isFinite(time) || time < 0) return false;
  return !previous || (w.r >= previous.r && w.generation >= previous.generation &&
    time >= previous.f[16] && (w.r !== previous.r || w.d === previous.d));
}
function packet(id, d, previous) {
  return playerId(id) && !id.startsWith('bot-') && d?.v === version && integer(d.c) && d.c > 0 && d.c < 2 ** 32 &&
    (d.h === 0 || d.h === 1) && integer(d.r) && integer(d.g) && integer(d.s) && body(d.p) &&
    typeof d.n === 'string' && d.n.length <= 10 && integer(d.k) && d.k < 4 &&
    Array.isArray(d.q) && d.q.length <= 12 && (!d.h || snapshot(id, d, previous));
}
function command(W, id, seq, kind, a, b, stamp) {
  const m = W.P[id];
  const token = kind === 'use' && a === 'pull' ? W.P[b]?.fallId : m.carry;
  return [seq, kind, a ?? null, b ?? null, W.run, m.gen, m.rs, token, stamp];
}
function valid(q) {
  if (!Array.isArray(q) || q.length !== 9 || !integer(q[0]) || !q[0] ||
      !integer(q[4]) || !integer(q[5]) || !integer(q[6]) || !Number.isFinite(q[8])) return false;
  const [, kind, a, b] = q;
  if (kind === 'use' && a === 'pull') return playerId(b) && integer(q[7]) && q[7] > 0;
  if (!['', 'coal', 'goat', 'box'].includes(q[7])) return false;
  switch (kind) {
    case 'emo': return integer(a) && a < 4 && b === null;
    case 'fall': return a === null && b === null;
    case 'fire': return range(a, 1) && range(b, 1) && Math.abs(Math.hypot(a,b) - 1) < .02;
    case 'use': return a === 'pick' ? integer(b) && b > 0 && b <= 9999
      : (a === 'load' || a === 'put') && b === null;
    default: return false;
  }
}
function consume(W, id, p, queue) {
  const m = W.P[id];
  for (const q of queue.filter(valid).sort((a,b) => a[0] - b[0])) {
    const [seq, kind, a, b, run, gen, rs, token, stamp] = q;
    if (run !== W.run || gen !== m.gen || seq <= m.ack || seq - m.ack > 256) continue;
    // Retire a stale intent even if the target becomes eligible again later.
    m.ack = seq;
    if (rs !== m.rs || stamp > W.T + .01 || stamp < W.T - 2) continue;
    if (kind === 'fall') {
      if (!p.hang || p.y < 64 || Math.abs(p.x) !== G.C.HB) continue;
    } else if (kind !== 'emo') {
      if (p.hang || m.hang) continue;
      if (kind === 'use' && a === 'pull') {
        if (W.P[b]?.fallId !== token) continue;
      } else if (m.carry !== token) continue;
      if (kind === 'fire' && p.stun) continue;
    }
    G.act(W, id, [seq, kind, p.x, p.y, a ?? undefined, b ?? undefined]);
  }
}

// Bound travel between accepted samples, allowing a small burst for packet
// jitter. Rendering still interpolates separately. This is not full lockstep.
function receive(W, id, d) {
  const m = W.P[id];
  if (!m || m.bot || !packet(id, d) || d.h || d.r !== W.run || d.g !== m.gen || d.s !== m.rs ||
      d.c <= (m.tick || 0)) return false;
  m.tick = d.c;
  const [x,y,vx,vy,f,on,use,hang,stun] = d.p;
  const prev = m.motion;
  const reset = !prev || prev.rs !== m.rs;
  const dt = Math.max(0, W.T - (prev?.t ?? m.joined ?? W.t0));
  const ox = reset ? prev ? Math.sign(prev.x || 1) * 150 : [60,-60,130,-120][m.slot] : prev.x;
  const oy = reset ? prev ? -70 : 0 : prev.y;
  const horizontal = Math.min(900, 520 * dt + (reset ? 60 : prev.dx));
  const vertical = Math.min(500, 1050 * dt + (reset ? 110 : prev.dy));
  // Hanging snaps the body back to its rail after jumping beyond the basket.
  const dx = hang && Math.sign(x) === Math.sign(ox) && Math.abs(ox) >= G.C.HB ? 0 : Math.abs(x - ox);
  const dy = Math.abs(y - oy);
  if (hang && (on || use)) return false;
  if (dx > horizontal || dy > vertical || (hang && (Math.abs(x) !== G.C.HB || y < 64)) ||
      (!hang && y > 64) || (on && y !== 0 && y !== -128)) return false;
  const p = m.motion = {x,y,vx,vy,f,on:!!on,use:!!use,hang:!!hang,stun:!!stun,
    t:W.T, rs:m.rs, dx:Math.min(60,horizontal-dx), dy:Math.min(110,vertical-dy)};
  consume(W, id, p, d.q);
  return true;
}
function position(W, m) {
  const p = m.motion;
  if (!p || p.hang || p.rs !== m.rs || W.T - p.t > 1) return null;
  if (W.T - p.t > .35) p.use = false;
  return p;
}
root.CrewInput = {version, packet, command, consume, receive, position};
})(globalThis);
