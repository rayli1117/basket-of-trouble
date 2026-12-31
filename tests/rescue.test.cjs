const test = require('node:test');
const assert = require('node:assert/strict');
require('../sim.js');
const { G } = globalThis;

function game(...bots) {
  const w = G.newWorld(7);
  G.addPlayer(w, 'human', {});
  for (const id of bots) G.addPlayer(w, id, { bot: true });
  G.startRun(w, 7, 0);
  w.pos = Object.fromEntries(bots.map(id => [id, G.newBody()]));
  return w;
}
function fall(w, id, side = 1) {
  G.act(w, id, [0, 'fall', side * 240, 80]);
  delete w.pos[id];
}
function fly(w, id, hz) {
  const p = w.pos[id], mem = {};
  for (let i = 0; i < 2 * hz; i++) {
    G.stepWorld(w, w.pos, 1 / hz);
    const {inp, out, use} = G.think(w, id, p, mem, 1 / hz);
    p.use = use;
    for (const a of out) G.act(w, id, [0, ...a]);
    G.stepBody(p, inp, { tilt: w.tilt, carry: w.P[id].carry }, 1 / hz);
    if (w.P[id].s[3]) break;
  }
  assert.equal(w.P[id].s[3], 1);
  assert.equal(w.ev.at(-1)[1], 'pull');
}

for (const hz of [60, 144]) for (const side of [-1, 1]) {
  test(`bot descends from perch to rescue on side ${side} at ${hz} Hz`, () => {
    const w = game('pilot');
    Object.assign(w.pos.pilot, {x: side * 140, y: -128, on: 'p'});
    w.P.pilot.carry = 'box';
    fall(w, 'human', side);
    fly(w, 'pilot', hz);
    assert.equal(w.P.human.rs, 1);
    assert.equal(w.P.pilot.carry, 'box');
  });
}

test('second bot takes over when pilot falls', () => {
  const w = game('pilot', 'mate');
  fall(w, 'pilot', -1);
  fly(w, 'mate', 60);
  assert.equal(w.P.pilot.hang, 0);
});

test('one bot per side, nearest available bot heads to each rail', () => {
  const w = game('pilot', 'mate');
  G.addPlayer(w, 'friend', {});
  w.pos.pilot.x = -50;
  fall(w, 'human');
  fall(w, 'friend', -1);
  assert.equal(G.think(w, 'pilot', w.pos.pilot, {}, 1/60).inp.l, 1);
  assert.equal(G.think(w, 'mate', w.pos.mate, {}, 1/60).inp.r, 1);
});

test('prioritize human over bot on same rail, even after snapshot', () => {
  const w = game('pilot', 'mate');
  G.addPlayer(w, 'friend', {});
  fall(w, 'pilot');
  fall(w, 'friend');
  const n = G.unpack(G.pack(w));
  assert.equal(G.context(n, 'human', 160, 0).q, 'friend');
  G.act(n, 'human', [1, 'use', 160, 0, 'pull', 'friend']);
  assert.equal(n.P.friend.rs, 1);
  assert.equal(n.P.pilot.rs, 0);
});

test('a late rescue cannot drop cargo or pull a different teammate', () => {
  const w = game('pilot', 'mate');
  w.P.human.carry = 'coal';
  fall(w, 'pilot');
  const request = [1, 'use', 160, 0, 'pull', 'pilot'];
  G.act(w, 'mate', request);
  G.act(w, 'human', request);
  assert.equal(w.P.human.carry, 'coal');
  fall(w, 'mate');
  G.act(w, 'human', request);
  assert.equal(w.P.mate.rs, 0);
  assert.equal(w.P.human.s[3], 0);
});

test('a stunned pilot leaves rescue to the other bot', () => {
  const w = game('pilot', 'mate');
  Object.assign(w.pos.pilot, {x: 155, stun: .3});
  fall(w, 'human');
  assert.equal(G.think(w, 'mate', w.pos.mate, {}, 1/60).inp.r, 1);
});

test('delayed pickup cannot select the next item or change to a rescue', () => {
  const w = game('pilot');
  w.items = w.items.filter(o => o.x > 0);
  const c = G.context(w, 'human', 160, 0);
  assert.equal(c.k, 'pick');
  const request = [1, 'use', 160, 0, c.k, c.i];
  G.act(w, 'pilot', request);
  w.items[0].x = 160;
  G.act(w, 'human', request);
  assert.equal(w.P.human.carry, '');
  fall(w, 'pilot');
  G.act(w, 'human', request);
  assert.equal(w.P.human.s[3], 0);
});

test('solo auto-climb still works without a rescuer', () => {
  const w = game();
  fall(w, 'human');
  for (let i = 0; i < 181; i++) G.stepWorld(w, {}, 1/60);
  assert.equal(w.P.human.hang, 0);
  assert.equal(w.P.human.rs, 1);
  assert.deepEqual(w.P.human.s, [0, 0, 0, 0, 1]);
});

test('same rail, 16 ms apart: a client rescues the earlier fall despite equal snapshot timers', () => {
  const w = game();
  G.addPlayer(w, 'first', {});
  G.addPlayer(w, 'rescuer', {});
  fall(w, 'first'); // slot 1 before slot 0
  G.stepWorld(w, {}, .016);
  fall(w, 'human');
  const client = G.unpack(JSON.parse(JSON.stringify(G.pack(w))));
  assert.equal(client.P.first.hang, client.P.human.hang);
  assert.equal(G.context(w, 'rescuer', 160, 0).q, 'first');
  const c = G.context(client, 'rescuer', 160, 0);
  assert.equal(c.q, 'first');
  G.act(w, 'rescuer', [1, 'use', 160, 0, c.k, c.q]);
  assert.equal(w.P.first.rs, 1);
  assert.ok(w.P.human.hang);
  assert.equal(w.P.rescuer.s[3], 1);
  assert.equal(G.context(w, 'rescuer', 160, 0).q, 'human');
});

test('an active fall stays visible in the last 40 ms before auto-climb', () => {
  const w = game('pilot');
  fall(w, 'human');
  w.P.human.hang = .04;
  assert.equal(G.context(G.unpack(G.pack(w)), 'pilot', 160, 0).q, 'human');
});
