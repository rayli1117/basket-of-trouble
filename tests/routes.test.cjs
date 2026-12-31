const test = require('node:test');
const assert = require('node:assert/strict');
require('../sim.js');
const {G} = globalThis;

function flight(level, n = 1) {
  const w = G.newWorld(13, level), pos = {};
  for (let i = 0; i < n; i++) {
    G.addPlayer(w, 'p'+i, {});
    pos['p'+i] = G.newBody();
  }
  G.startRun(w, 13, level);
  Object.assign(w.b, {x: .75 * G.C.SEG, y: -650, vx: 100});
  w.fuel = 50;
  w.storm = -200;
  advance(w, pos, .02);
  return {w, pos};
}
function advance(w, pos, seconds, hz = 60) {
  for (let i = 0; i < Math.ceil(seconds * hz); i++) G.stepWorld(w, pos, 1 / hz);
}
const restore = w => G.unpack(JSON.parse(JSON.stringify(G.pack(w))));

test('the tutorial stays unchanged, mixed and endless schedules alternate', () => {
  assert.equal(flight(0).w.job, null);
  for (const [level, sequence] of [[1,['pump','pump']], [2,['pump','pump']], [3,['relay','relay']],
    [4,['relay','pump']], [5,['pump','relay','pump','relay']]]) {
    const {w, pos} = flight(level);
    for (const [i, kind] of sequence.entries()) {
      w.b.x = (.75 + 6 * i) * G.C.SEG + 10;
      advance(w,pos,.02);
      assert.equal(w.job.kind,kind);
      w.job.left = .001;
      advance(w,pos,.02);
      assert.equal(w.job,null);
    }
    G.startRun(w, 5, level);
    assert.equal(w.routeIndex, 0);
    assert.equal(w.shield, 0);
    assert.equal(w.job, null);
  }
});

for (const n of [1,2,3,4]) test('pump works with '+n+' seats and pays only once', () => {
  const {w,pos} = flight(1,n);
  pos.p0.x = -160;
  if (n > 1) pos.p1.x = 160;
  advance(w,pos,1.3);
  if (n === 1) {
    assert.equal(w.job.a,1);
    assert.equal(w.job.b,0);
    pos.p0.x = 160;
    advance(w,pos,1.3);
  }
  assert.equal(w.job,null);
  assert.equal(w.fuel,84);
  assert.equal(w.score,0);
  const next = restore(w);
  next.b.x = 800;
  advance(next,pos,.2);
  next.b.x = 1300;
  advance(next,pos,1.5);
  assert.equal(next.job,null);
  assert.equal(next.fuel,84);
});

test('airborne, stunned and hanging crew cannot occupy pumps, timeouts do not block arrival', () => {
  const {w,pos} = flight(2,3);
  Object.assign(pos.p0,{x:-170, y:-128});
  Object.assign(pos.p1,{x:170, stun:.3});
  Object.assign(pos.p2,{x:170, hang:true});
  advance(w,pos,.2);
  assert.equal(w.job.a + w.job.b,0);
  w.job.left = .01;
  advance(w,pos,.02);
  assert.equal(w.job,null);
  assert.equal(w.fuel,50);
  w.b.x = G.LEVELS[2].len * G.C.SEG + 20;
  advance(w,pos,.1);
  assert.equal(w.ph,'win');
});

for (const hz of [60,144]) test('relay requires a handoff and survives host change at '+hz+' Hz', () => {
  const {w,pos} = flight(3,2);
  Object.assign(pos.p0,{x:0,use:true});
  Object.assign(pos.p1,{x:-150,use:true});
  advance(w,pos,.2,hz);
  assert.equal(w.job.a + w.job.b,0);
  pos.p1.use = false;
  advance(w,pos,.75,hz);
  assert.equal(w.job.a,1);
  const next = restore(w);
  assert.equal(next.job.kind,'relay');
  assert.equal(next.job.a,1);
  pos.p0.use = false;
  pos.p1.use = true;
  const storm = next.storm;
  advance(next,pos,.5,hz);
  assert.ok(next.storm < storm - 450);
  assert.ok(next.shield > 17);
  assert.equal(next.job,null);
  assert.equal(next.ev.filter(e => e[1] === 'relay').length,1);
  assert.ok(restore(next).shield > 17);
});

test('lightning protection expires and never restores a completed job', () => {
  const {w,pos} = flight(3);
  let cloud;
  for (let i=2; i<13 && !cloud; i++) cloud = G.seg(w,i).cloud;
  assert.ok(cloud);
  Object.assign(w.b,{x:cloud.x, y:-(cloud.b * G.C.BAND + 60), vx:0});
  w.job = null;
  w.shield = .1;
  w.bolt = 2.09;
  advance(w,pos,.05);
  assert.ok(w.bolt < 2.09);
  advance(w,pos,.2);
  assert.equal(w.shield,0);
  assert.ok(w.ev.some(e => e[1] === 'bolt'));
});

test('a spare hand covers the other pump and breaks away for rescue', () => {
  const {w,pos} = flight(1,3);
  w.fuel = 90;
  w.P.p2.bot = 1;
  pos.p0.x = 170;
  assert.equal(G.think(w,'p2',pos.p2,{},1/60).inp.l,1);
  G.act(w,'p1',[0,'fall',240,80]);
  assert.equal(G.think(w,'p2',pos.p2,{},1/60).inp.r,1);
});

test('legacy and malformed snapshots keep normal flight rules', () => {
  const {w} = flight(4);
  const packet = G.pack(w);
  for (const route of [undefined, null, [], [-1,18,16], [999,18,16], ['1',18,16]]) {
    const next = G.unpack({...packet,route});
    assert.equal(next.job,null);
    assert.equal(next.routeIndex,0);
    assert.equal(next.shield,0);
  }
});

test('host handoff keeps a live relay, crew call, thrown cargo and hazard clocks together', () => {
  const hint = require('../hints.js');
  const {w,pos} = flight(3,3);
  Object.assign(pos.p0,{x:0,use:true});
  advance(w,pos,.75);
  pos.p0.use = false;
  G.act(w,'p1',[1,'emo',0,0,2]);
  const box = w.items.find(o => o.k === 'box');
  G.act(w,'p1',[2,'use',box.x,box.y]);
  G.act(w,'p1',[3,'fire',box.x,box.y,1,-1]);
  advance(w,pos,.05);
  const next = restore(w);
  G.removePlayer(next,'p0');
  delete pos.p0;
  assert.equal(next.P.p1.coverUntil,w.P.p1.coverUntil);
  assert.ok(next.P.p1.coverUntil > next.b.x);
  assert.equal(next.call.k,2);
  assert.equal(next.items.find(o => o.by === 'p1').a,.05);
  for (const key of ['tb','tr','hit','scr','ts']) assert.ok(Math.abs(next[key] - (w[key] || 0)) < .001);
  assert.equal(next.job.a,1);
  Object.assign(pos.p2,{x:-150,use:true});
  advance(next,pos,.5);
  assert.equal(next.ev.filter(e => e[1] === 'relay').length,1);
  let cloud;
  for (let i=2; i<13 && !cloud; i++) cloud = G.seg(next,i).cloud;
  Object.assign(next.b,{x:cloud.x, y:-(cloud.b * G.C.BAND + 60)});
  const state = {me:pos.p1, players:[{p:pos.p1,m:next.P.p1}]};
  assert.doesNotMatch(hint(next,state), /雷雲/);
  next.shield = 0;
  assert.match(hint(next,state), /雷雲/);
});
