const test = require('node:test');
const assert = require('node:assert/strict');
const { fly } = require('./crew-benchmark.cjs');
const { G } = globalThis;

function crew(humans = 1) {
  const w = G.newWorld(1);
  for (let i = 0; i < humans; i++) G.addPlayer(w, 'p' + i, {});
  G.addPlayer(w, 'bot', { bot: true });
  G.startRun(w, 1, 0);
  w.pos = Object.fromEntries(Object.keys(w.P).map(id => [id, G.newBody()]));
  // Isolate one reachable target, away from the burner and village.
  const picks = G.seg(w, 0).picks;
  w.b.x = picks[2].x - 60;
  w.b.y = picks[2].y;
  w.fuel = 95; // Keep a coal order from taking priority over hook work.
  for (const o of G.picksNear(w, w.b.x)) if (o !== picks[2]) w.gone[o.id] = 1;
  return w;
}
function shoots(w) {
  const r = G.think(w, 'bot', w.pos.bot, {}, 1 / 60);
  return r.out.some(a => a[0] === 'fire');
}
function call(w) { G.act(w, 'p0', [0, 'emo', 60, 0, 2]); }

test('crew reserves freight for a human, including after an automatic catch', () => {
  const w = crew();
  assert.ok(G.autoAim(w, 'p0', w.pos.p0));
  assert.equal(shoots(w), false);
  w.P.p0.carry = 'box';
  assert.equal(shoots(w), false);
  w.birds.push({lx: 220, ly: -100, p: 1});
  assert.equal(shoots(w), true);
});

test('station use and flight orders delegate collection, then release it', () => {
  const w = crew();
  Object.assign(w.pos.p0, {x: 0, use: true});
  assert.equal(shoots(w), true);
  w.pos.p0.use = false;
  assert.equal(shoots(w), false);
  call(w);
  assert.equal(shoots(w), true);
  w.T += 9;
  assert.equal(shoots(w), true);
  w.b.x = w.P.p0.coverUntil;
  G.stepWorld(w, w.pos, 1 / 60);
  assert.equal(w.P.p0.coverUntil, 0);
  w.b.x = G.seg(w, 0).picks[2].x - 60;
  assert.equal(shoots(w), false);
  call(w);
  G.startRun(w, 2, 0);
  assert.equal(w.call, null);
  assert.equal(w.P.p0.coverUntil, 0);
});

for (const n of [2, 3]) test('a caller leaves another human the hook in a ' + (n+1) + '-seat crew', () => {
  const w = crew(n);
  call(w);
  assert.equal(shoots(w), false);
  for (let i = 1; i < n; i++) w.pos['p' + i].use = true;
  assert.equal(shoots(w), true);
});

test('one launch call is not an entire delivery shift', () => {
  const random = Math.random;
  for (const bots of [1, 2, 3]) {
    const run = fly(7, bots, 'single');
    assert.notEqual(run.phase, 'play');
    assert.ok(run.stars < 3);
  }
  assert.equal(Math.random, random);
  assert.deepEqual(fly(7, 1, 'direct'), fly(7, 1, 'direct'));
});

test('burner work delegates cargo and distress calls do not', () => {
  const w = crew();
  G.act(w, 'p0', [0, 'emo', 60, 0, 3]);
  assert.equal(shoots(w), false);
  Object.assign(w.pos.p0, { x: 0, use: true });
  G.stepWorld(w, w.pos, 1 / 60);
  w.pos.p0.use = false;
  assert.equal(w.P.p0.coverUntil, 2 * G.C.SEG);
  assert.equal(shoots(w), true);
});

function restore(w) {
  const snapshot = JSON.parse(JSON.stringify(G.pack(w)));
  const restored = G.unpack(snapshot);
  restored.pos = w.pos;
  return restored;
}

test('restored crew covers a workstation even after its operator steps away', () => {
  const w = crew();
  Object.assign(w.pos.p0, {x: 0, use: true});
  G.stepWorld(w, w.pos, 1 / 60);
  w.pos.p0.use = false;
  const next = restore(w);
  assert.equal(next.P.p0.coverUntil, 2 * G.C.SEG);
  assert.equal(next.P.p0.fallId, 0);
  assert.equal(shoots(next), true);
  next.b.x = next.P.p0.coverUntil;
  G.stepWorld(next, next.pos, 1 / 60);
  assert.equal(restore(next).P.p0.coverUntil, 0);
});

test('flight order and freight assignment survive a fall without shifting rescue priority', () => {
  const w = crew(2);
  call(w);
  G.act(w, 'p0', [0, 'fall', 240, 80]);
  const next = restore(w);
  assert.equal(next.call.k, w.call.k);
  assert.equal(next.call.t, w.call.t);
  assert.ok(Math.abs(next.call.h - w.call.h) <= .05);
  assert.equal(next.P.p0.fallId, w.P.p0.fallId);
  assert.equal(next.P.p0.coverUntil, 2 * G.C.SEG);
  assert.equal(next.P.p1.coverUntil, 0);
  G.startRun(next, 3, 0);
  assert.equal(restore(next).P.p0.coverUntil, 0);
  assert.ok(!restore(next).call);
});

test('old snapshots and invalid cover fields never assign a permanent helper', () => {
  const snapshot = G.pack(crew());
  assert.equal(snapshot.P.p0.length, 13);
  assert.equal(G.unpack(snapshot).P.p0.coverUntil, 0);
  for (const value of [Infinity, -1, 1.5, '2', 9999]) {
    snapshot.P.p0[14] = value;
    assert.equal(G.unpack(snapshot).P.p0.coverUntil, 0);
  }
});
