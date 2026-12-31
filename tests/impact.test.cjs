const test = require('node:test');
const assert = require('node:assert/strict');
const hint = require('../hints.js');
require('../sim.js');
const {G} = globalThis;

// The trailing hull sample still climbs the Goat Ridge summit after the
// centre has passed it. This used to kick the crew once per physics tick.
function approach(seats = 1) {
  const seed = 719390981, w = G.newWorld(seed, 2), pos = {};
  for (let i=0; i<seats; i++) {
    G.addPlayer(w,'p'+i,{});
    pos['p'+i] = G.newBody();
  }
  G.startRun(w,seed,2);
  Object.assign(w.b,{x:3646,y:-965,vx:230,vy:140});
  Object.assign(w,{T:45,storm:2896,heat:32,tb:100});
  return {w,pos};
}
const crashes = w => w.ev.filter(e => e[1] === 'crash');
for (const hz of [30,60,120,144]) test('one summit impact at '+hz+' Hz across 1–4 seats', () => {
  for (let seats=1; seats<=4; seats++) {
    const {w,pos} = approach(seats);
    for (let i=0; i<hz*.46; i++) {
      G.stepWorld(w,pos,1/hz);
      for (const dx of [-232,-116,0,116,232]) assert.ok(-w.b.y >= G.ground(w,w.b.x+dx)+34-.001);
    }
    assert.equal(w.hp,87);
    assert.equal(crashes(w).length,1);
    assert.equal(crashes(w)[0][4],1);
    for (const m of Object.values(w.P)) assert.equal(m.kn,1);
    assert.ok(w.storm > 2896);
    assert.ok(Math.abs(w.vt) < 1);
  }
});

test('restoring mid-bounce preserves cargo motion and allows the next damaging hit', () => {
  const {w,pos} = approach();
  G.stepWorld(w,pos,1/60);
  const next = G.unpack(JSON.parse(JSON.stringify(G.pack(w))));
  const vy = next.items[0].vy;
  G.stepWorld(next,pos,1/60);
  assert.equal(crashes(next).length,1);
  assert.equal(next.P.p0.kn,1);
  assert.ok(next.items[0].vy > vy);
  for (let i=0; i<55; i++) G.stepWorld(next,pos,1/60);
  assert.equal(next.hit,0);
  Object.assign(next.b,{x:3646,y:-965,vx:230,vy:140});
  G.stepWorld(next,pos,1/60);
  assert.equal(crashes(next).length,2);
  assert.equal(next.hp,74);
  assert.equal(next.P.p0.kn,2);
});

test('storm damage continues through a hard landing', () => {
  const {w,pos} = approach();
  Object.assign(w.b,{x:500,y:-80,vx:0,vy:170});
  w.storm = 400;
  for (let i=0;i<15;i++) G.stepWorld(w,pos,1/60);
  assert.equal(crashes(w).length,1);
  assert.equal(crashes(w)[0][4],0);
  assert.ok(Math.abs(w.hp-(100-13-7*.25)) < .001);
});

test('near-storm guidance distinguishes headwinds, fast layers and mountain recovery', () => {
  const {w,pos} = approach();
  const state = {me:pos.p0, players:[{p:pos.p0,m:w.P.p0}]};
  G.stepWorld(w,pos,1/60);
  assert.match(hint(w,state),/撞山/);
  w.hit = 0;
  // Current segment has -70 at band 1 and 250 at band 4.
  w.b.y = -400;
  assert.match(hint(w,state),/逆風/);
  w.b.y = -1250;
  assert.match(hint(w,state),/順風逃離/);
  w.fuel = 0;
  assert.match(hint(w,state),/冇燃料/);
});
