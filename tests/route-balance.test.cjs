const test = require('node:test');
const assert = require('node:assert/strict');
require('../sim.js');
const { G } = globalThis;

function setup(level = 4) {
  const w = G.newWorld(13, level);
  G.addPlayer(w, 'human', {});
  G.startRun(w, 13, level);
  w.pos = {human: G.newBody()};
  return w;
}

test('late weather never hides both fast winds and never adds speed', () => {
  for (const level of [3, 4, 5]) {
    const sorted = [...G.LEVELS[level].wind].sort((a,b) => b-a);
    for (let seed = 1; seed <= 100; seed++) {
      const w = G.newWorld(seed,level);
      for (let i = 1; i < Math.min(G.LEVELS[level].len, 50); i++) {
        const s = G.seg(w,i);
        assert.deepEqual([...s.wind].sort((a,b) => b-a), sorted);
        assert.ok(s.wind.some((v, lane) => {
          const height = (lane + .5) * G.C.BAND - 60;
          return v >= sorted[1] && (!s.peak || height > s.peak.h + 160) && s.cloud?.b !== lane;
        }), 'no clear tailwind at ' + [level,seed,i]);
      }
    }
  }
});

test('timely route reminders leave the tutorial alone and respect repairs', () => {
  const w = setup();
  w.b.x = 400;
  assert.match(G.routeBrief(w)[0], /防雷/);
  w.holes.push({x:-140, p:1});
  assert.match(G.routeBrief(w)[0], /左/);
  w.T = 20;
  assert.match(G.routeBrief(w)[0], /火山石/);
  w.ph = 'over';
  assert.equal(G.routeBrief(w), null);
  const intro = setup(0);
  intro.b.x = 400;
  assert.equal(G.routeBrief(intro), null);
  const pump = setup(1);
  pump.b.x = 400;
  assert.match(G.routeBrief(pump)[0], /風車泵/);
});

for (const hz of [60,144]) test('a hook intercepts a falling rock at '+hz+' Hz without awarding cargo', () => {
  const w = setup(), p = w.pos.human;
  w.b.y = -700;
  w.b.vx = 70;
  w.rocks.push({id: 13, x: 85, y: -1400, vy: 380});
  const aim = G.autoAim(w,'human',p);
  assert.equal(aim.rock,true);
  G.act(w,'human',[0,'fire',p.x,p.y,aim.x,aim.y]);
  for (let i=0; i<hz; i++) G.stepWorld(w,w.pos,1/hz);
  assert.equal(w.rocks.length,0);
  assert.equal(w.ev.filter(e => e[1] === 'deflect').length,1);
  assert.equal(w.hp,100);
  assert.equal(w.holes.length,0);
  assert.equal(w.score,0);
  assert.equal(w.P.human.carry,'');
});

test('missed rocks still damage the balloon and carrying keeps throw controls', () => {
  const w = setup();
  w.b.y = -700;
  w.rocks.push({id: 13, x: 85, y: -1400, vy: 380});
  w.P.human.carry = 'box';
  assert.equal(G.autoAim(w,'human',w.pos.human).rock, undefined);
  for (let i=0; i<60; i++) G.stepWorld(w,w.pos,1/60);
  assert.equal(w.hp,93);
  assert.equal(w.holes.length,1);
});

test('an occupied sole helper answers a climb call and repairs on a safe stretch', () => {
  const w = setup(3);
  G.addPlayer(w,'helper',{bot:true});
  w.b.y = -650;
  const p = w.pos.helper = {...G.newBody(),x:0};
  w.P.helper.carry = 'box';
  w.holes.push({x:-140,p:1});
  G.act(w,'human',[0,'emo',0,0,0]);
  assert.equal(G.think(w,'helper',p,{},1/60).use,true);
  w.T += 10;
  Object.assign(p,{x:-140,y:-128,on:'p'});
  assert.equal(G.think(w,'helper',p,{},1/60).use,true);
  assert.equal(w.P.helper.carry,'box');
});
