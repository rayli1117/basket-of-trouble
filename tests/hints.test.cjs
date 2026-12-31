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
  const state = { me: p, players: [{ id: 'me', p, m }] };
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

test('controller prompts follow P1, then return to keyboard', () => {
  const {state, read, m} = game();
  state.pad = true;
  assert.match(read(0), /㩒住 X/);
  assert.match(read(60), /左搖桿/);
  m.hang = 2;
  assert.match(read(0), /RT/);
  m.hang = 0;
  state.pad = false;
  assert.match(read(0), /㩒住 F/);
});

test('out of fuel above the wind table teaches venting, stopping and hooking in order', () => {
  const {W, state, read} = game();
  W.items = [];
  W.fuel = 0;
  W.heat = 85;
  W.b.y = -2000;
  assert.match(read(0),/A 向左.*放氣/);
  assert.match(read(-140),/㩒住 F 放氣/);
  state.touch = true;
  assert.match(read(-140),/㩒住「用」/);
  W.heat = 44;
  assert.match(read(-140),/停放氣/);
  W.heat = 60;
  W.b.vy = 80;
  assert.match(read(-140),/停放氣/);
  const target = G.seg(W,0).picks.find(o => o.k === 'coal');
  Object.assign(W.b,{x:target.x,y:target.y+34,vx:0,vy:0});
  assert.match(read(0),/「鉤／掟」/);
  state.touch = false;
  state.mouse = true;
  assert.match(read(0),/左鍵/);
  for (const o of G.picksNear(W,W.b.x)) if (o.k === 'coal') W.gone[o.id] = 1;
  assert.doesNotMatch(read(0),/左鍵|放氣/);
});

test('existing coal on deck, in transit or with a teammate takes priority over venting', () => {
  const {W, m, read} = game();
  W.fuel = 0;
  W.b.y = -2000;
  W.heat = 80;
  assert.match(read(0),/執煤/);
  W.items = [];
  m.carry = 'box';
  W.P.other.carry = 'coal';
  assert.match(read(0),/隊友有煤/);
  W.P.other.carry = '';
  W.hooks.push({by:'other',c:'coal'});
  assert.match(read(0),/隊友鉤到煤/);
  W.hooks[0].by = 'me';
  assert.match(read(0),/準備去中間/);
  W.hooks = [];
  m.carry = 'coal';
  assert.match(read(0),/入煤/);
});

test('deck coal beside the stove stays actionable until the real pickup boundary', () => {
  for (const sign of [-1,1]) {
    const {W, state, read, m} = game();
    W.fuel = 0;
    W.b.y = -2000;
    W.items = W.items.filter(o => o.x === -70);
    W.items[0].x = sign*70;
    for (const x of [38,43.99]) {
      assert.match(read(sign*x), sign < 0 ? /A 向左.*爐邊執煤/ : /D 向右.*爐邊執煤/);
      assert.equal(state.ctx.k,'no');
      G.act(W,'me',[1,'use',sign*x,0]);
      assert.equal(m.carry,'');
    }
    state.touch = true;
    assert.match(read(sign*38), sign < 0 ? /「左」.*爐邊/ : /「右」.*爐邊/);
    assert.match(read(sign*44), /撳「用」 執煤/);
    state.touch = false;
    for (const x of [44,52]) {
      assert.match(read(sign*x),/撳 F 執煤/);
      assert.equal(state.ctx.k,'pick');
    }
    G.act(W,'me',[2,'use',sign*52,0]);
    assert.equal(m.carry,'coal');
    assert.match(read(sign*38),/撳 F 入煤/);
    G.act(W,'me',[3,'use',sign*38,0]);
    assert.equal(W.fuel,G.C.COAL);
    assert.equal(W.items.length,0);
  }
});

test('prefer the nearer coal, leave a blocked stove and step down from a perch', () => {
  const {W,state,read} = game();
  W.fuel = 0;
  assert.match(read(-38),/A 向左/);
  W.items.find(o=>o.x===-70).x = -20;
  assert.match(read(-38),/A 向左/);
  assert.match(read(-44),/撳 F 執煤/);
  Object.assign(state.me,{on:'p',y:-128});
  assert.match(read(-140),/按 S 落籃底執煤/);
});

test('out-of-fuel perch directions follow the active drop control for coal and venting', () => {
  const {W,state,read} = game();
  Object.assign(state.me,{on:'p',y:-128});
  W.fuel = 0;
  W.heat = 85;
  W.b.y = -2000;
  const items = W.items;
  for (const [pad,touch,key] of [[true,false,'按 Y'],[false,false,'按 S'],[false,true,'撳「落」']]) {
    Object.assign(state,{pad,touch});
    W.items = items;
    assert.equal(read(-140),'冇燃料！' + key + ' 落籃底執煤');
    W.items = [];
    assert.equal(read(-140),key + ' 落籃底，去左邊放氣');
  }
});
