const test = require('node:test');
const assert = require('node:assert/strict');
require('../sim.js');
const hint = require('../hints.js');

function game() {
  const W = G.newWorld(7);
  const m = G.addPlayer(W, 'me', {});
  G.addPlayer(W, 'other', {});
  G.startRun(W, 7, 0);
  const p = G.newBody();
  const state = { me: p, players: [{ p, m }] };
  function read(x, scraping = false) {
    p.x = x;
    state.ctx = G.context(W, 'me', x, p.y);
    return hint(W, state, scraping);
  }
  return { W, m, state, read };
}

test('stove directions reflect the actual spawn and hold action', () => {
  const { read, state, m } = game();
  for (const x of [60, 130]) assert.match(read(x), /A 向左/);
  for (const x of [-60, -120]) assert.match(read(x), /D 向右/);
  assert.match(read(0), /㩒住 F/);
  state.touch = true;
  assert.match(read(-120), /「右」/);
  assert.match(read(0), /㩒住「用」/);
  m.carry = 'coal';
  assert.match(read(0), /撳「用」 入煤/);
});

test('a teammate’s parcel never produces a local throw prompt, and danger overrides cargo', () => {
  const { read, W, m } = game();
  W.b.x = G.seg(W, 1).village.x;
  W.P.other.carry = 'box';
  assert.doesNotMatch(read(60), /綠圈/);
  assert.match(read(170), /執包裹/);
  m.carry = 'box';
  assert.match(read(60), /綠圈/);
  assert.match(read(60, true), /拖地/);
  W.storm = W.b.x - 350;
  assert.match(read(60), /風暴/);
  W.fuel = 0;
  assert.match(read(0), /冇燃料/);
  m.carry = 'coal';
  assert.match(read(0), /入煤/);
});

test('scraping overrides the timed hook lesson and hangs show a usable call', () => {
  const { read, W, m, state } = game();
  W.T = 27;
  assert.match(read(60), /射鉤/);
  assert.match(read(0, true), /拖地.*噴火/);
  m.hang = 3;
  assert.match(read(260, true), /按 4/);
  state.touch = true;
  assert.match(read(260, true), /救命/);
});

test('pad prompts distinguish directions from the jump button and show shared controls', () => {
  const { read, state } = game();
  state.pad = true;
  assert.match(read(60), /← 向左/);
  assert.match(read(-60), /→ 向右/);
  assert.match(read(0), /F \/ X/);
  state.me.hang = 3;
  assert.match(read(0), /4 \/ RT/);
});
