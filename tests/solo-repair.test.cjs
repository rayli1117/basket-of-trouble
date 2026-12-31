const test = require('node:test');
const assert = require('node:assert/strict');
require('../sim.js');
const {G} = globalThis;

function damaged(level = 4, bot = false) {
  const w = G.newWorld(11, level);
  G.addPlayer(w, 'pilot', {bot});
  G.startRun(w, 11, level);
  w.T = w.t0 + 6;
  w.heat = 20;
  w.b.y = -900;
  w.holes.push({id:99, x:140, p:1});
  const pos = {pilot:{...G.newBody(), x:140, y:-128, on:'p', use:true}};
  return {w,pos};
}

for (const hz of [30,60,144]) test('solo lift follows actual stitching at '+hz+' Hz', () => {
  const {w,pos} = damaged();
  w.fuel = 0;
  assert.match(G.routeBrief(w)[0],/右.*下墜/);
  assert.match(G.context(w,'pilot',140,-128).t,/下墜/);
  for (let i=0; i<1.2*hz; i++) G.stepWorld(w,pos,1/hz);
  assert.equal(w.holes.length,0);
  assert.ok(Math.abs(w.heat - (20 + 14*1.1 - 1.7*1.2 - 1.9*1.1)) < .08);
  assert.equal(w.fuel,0);
  assert.equal(w.score,0);
  assert.equal(w.blast,0);
  assert.equal(w.ev.filter(e => e[1] === 'patched').length,1);
  const heat = w.heat;
  G.stepWorld(w,pos,1/hz);
  assert.ok(w.heat < heat);
});

test('no passive lift, overheating, or new credit for partial repairs after restore', () => {
  const {w,pos} = damaged();
  pos.pilot.use = false;
  G.stepWorld(w,pos,.02);
  assert.ok(w.heat < 20);
  pos.pilot.use = true;
  w.heat = 45.99;
  G.stepWorld(w,pos,.02);
  assert.ok(w.heat <= 46);
  w.heat = 55;
  G.stepWorld(w,pos,.02);
  assert.ok(w.heat > 54 && w.heat < 55);
  w.heat = 20;
  w.holes[0].p = .001;
  const next = G.unpack(JSON.parse(JSON.stringify(G.pack(w))));
  G.stepWorld(next,pos,.02);
  assert.ok(next.heat < 20);
  assert.equal(next.holes.length,0);
});

test('tutorial, bot-only and joined crews keep ordinary repairs', () => {
  for (const [level, bot, seats] of [[0,false,1],[4,true,1],[4,false,2],[4,false,3],[4,false,4]]) {
    const {w,pos} = damaged(level, bot);
    for (let i=1;i<seats;i++) G.addPlayer(w,'p'+i,{bot:i===1});
    assert.doesNotMatch(G.context(w,'pilot',140,-128).t,/下墜/);
    G.stepWorld(w,pos,.02);
    assert.ok(w.heat < 20 && w.holes[0].p < 1);
  }
});

test('the jump lesson reflects actual perch access with and without a goat', () => {
  const {w} = damaged();
  for (const [carry, held, reaches] of [['goat',true,false],['',false,false],['',true,true]]) {
    w.P.pilot.carry = carry;
    assert.match(G.routeBrief(w)[1],carry ? /放低山羊/ : /㩒住跳/);
    const p = {...G.newBody(), x:140};
    for (let i=0; i<60; i++) G.stepBody(p,{j:i===0,jh:held},{tilt:0,carry},1/60);
    assert.equal(p.on === 'p',reaches);
  }
});
