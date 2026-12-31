const test = require('node:test');
const assert = require('node:assert/strict');
require('../sim.js');
require('../commands.js');
const {G, CrewInput: wire} = globalThis;
function game() {
  const w = G.newWorld(7);
  for (const id of ['host','guest','other','late']) G.addPlayer(w,id,{});
  G.startRun(w,7,0);
  return w;
}
const cmd = (w, seq, ...args) => wire.command(w, 'guest', seq, args[0], args[1], args[2], w.T);
const packet = (w, c, q=[], x=-60) => ({
  v:wire.version, c, h:0, n:'guest', k:0, r:w.run, g:w.P.guest.gen, s:w.P.guest.rs,
  p:[x,0,0,0,1,1,0,0,0,0], q
});
const apply = (w, d) => wire.receive(w,'guest',d);
const copy = w => G.unpack(JSON.parse(JSON.stringify(G.pack(w))));

test('pre-encounter and pre-wind clients cannot send inputs or host snapshots', () => {
  // v3 shows [210,150,270,50,-90] on this same volcano segment.
  assert.deepEqual(G.seg(G.newWorld(995869737,4),2).wind,[50,150,270,210,-90]);
  const w = game(), d = packet(w,1,[cmd(w,1,'emo',1)]);
  for (const v of [2,3]) {
    assert.equal(wire.packet('guest',{...d,v,h:1,w:G.pack(w)}),false);
    assert.equal(apply(w,{...d,v}),false);
  }
  assert.equal(w.P.guest.ack,0);
  assert.ok(apply(w,d));
  assert.equal(w.P.guest.ack,1);
});

test('a delayed pull cannot rescue the same teammate on their next fall', () => {
  const w = game();
  w.T = 1;
  const fall = () => G.act(w,'other',[0,'fall',-235,70]);
  fall();
  const pending = cmd(w,1,'use','pull','other');
  G.act(w,'host',[0,'use',-150,0]);
  fall();
  assert.ok(apply(w, packet(w,1,[pending],-150)));
  assert.equal(w.P.other.rs,1);
  assert.ok(w.P.other.hang);
  assert.equal(w.P.guest.s[3],0);
  apply(w, packet(w,2,[pending,cmd(w,2,'use','pull','other')],-150));
  assert.equal(w.P.other.rs,2);
  assert.equal(w.P.guest.s[3],1);
});

test('identical item id after a restart still belongs to a different run', () => {
  const w = game(), id = w.items[1].id;
  const pick = cmd(w,1,'use','pick',id);
  const stale = packet(w,1,[pick]);
  G.startRun(w,8,0);
  assert.equal(w.items[1].id,id);
  assert.equal(apply(w,stale),false);
  apply(w,packet(w,2,[pick]));
  assert.equal(w.P.guest.carry,'');
  apply(w,packet(w,3,[cmd(w,1,'use','pick',id)]));
  assert.equal(w.P.guest.carry,'coal');
});

test('a recycled seat rejects a previous occupant even when the peer id is reused', () => {
  const w = game(), stale = packet(w,1,[cmd(w,1,'emo',2)]);
  G.removePlayer(w,'guest');
  const n = copy(w);
  G.addPlayer(n,'guest',{});
  assert.notEqual(stale.g,n.P.guest.gen);
  assert.equal(apply(n,stale),false);
  apply(n,packet(n,2,stale.q));
  assert.ok(!n.call);
  apply(n,packet(n,3,[cmd(n,1,'emo',1)]));
  assert.equal(n.call.k,1);
});

test('command geometry comes from accepted motion, not fabricated action coordinates', () => {
  const w = game(), box = w.items[2].id;
  assert.ok(apply(w,packet(w,1)));
  const pick = cmd(w,1,'use','pick',box);
  assert.equal(apply(w,packet(w,2,[pick],170)),false);
  apply(w,packet(w,3,[[1,'use',170,0,'pick',box],pick,cmd(w,2,'fire',0,-1)]));
  assert.equal(w.P.guest.carry,'');
  assert.equal(w.hooks[0].x,-60);
  assert.equal(w.hooks[0].y,-34);
});

test('malformed records cannot poison acknowledgements or dispatch arbitrary actions', () => {
  const w = game(), good = cmd(w,1,'emo',0);
  for (const q of [null,{},[],good.concat(42),cmd(w,1,'fire',0,0),cmd(w,1,'fire',Infinity,1),
    cmd(w,1,'use','pick',{}),cmd(w,1,'use','put',17),cmd(w,1,'use','pull','__proto__'),
    cmd(w,1,'emo',true),cmd(w,1,'emo',4),cmd(w,1,'other'),cmd(w,1.1,'emo',0),
    cmd(w,Number.MAX_SAFE_INTEGER,'emo',0)]) {
    apply(w,packet(w,(w.P.guest.tick||0)+1,[q]));
    assert.equal(w.P.guest.ack,0);
  }
  const normal = packet(w,100,[good]);
  for (const bad of [{v:1},{h:1},{p:null},{p:[0]},{p:[...normal.p,0]},
    {p:[NaN,...normal.p.slice(1)]},{c:-1},{q:Array(13).fill(good)},{k:'1'}]) {
    assert.equal(apply(w,{...normal,...bad}),false);
  }
  assert.equal(wire.packet('__proto__',normal),false);
  assert.equal(wire.packet('bot-阿笠',normal),false);
  assert.ok(apply(w,normal));
  assert.equal(w.P.guest.ack,1);
});

test('lost packets, reordering, duplicates and handoff produce a single delivery per command', () => {
  const w = game();
  const first = cmd(w,1,'emo',1), second = cmd(w,2,'emo',2);
  const delayed = packet(w,1,[first],-55);
  // Packet 2 lost. Packet 3 retransmits both intents in reverse order.
  w.T = .28;
  apply(w,packet(w,3,[second,first,first],-20));
  const n = copy(w);
  assert.equal(n.call.k,2);
  assert.equal(n.P.guest.ack,2);
  assert.equal(apply(n,delayed),false);
  assert.equal(n.P.guest.motion.x,-20);
  apply(n,packet(n,4,[first,second],-20));
  assert.equal(n.ev.filter(e => e[1] === 'emo').length,2);
  const expired = cmd(n,3,'emo',0);
  n.T += 2.1;
  apply(n,packet(n,5,[expired],-20));
  assert.equal(n.call.k,2);
  assert.equal(n.P.guest.ack,3);
});

test('held station input times out, and a missing first fall packet can be retried', () => {
  const w = game(), d = packet(w,1,[],0);
  d.p[6] = 1;
  apply(w,d);
  assert.ok(wire.position(w,w.P.guest).use);
  w.T = .4;
  assert.equal(wire.position(w,w.P.guest).use,false);
  w.T = 1.2;
  assert.equal(wire.position(w,w.P.guest),null);
  const fall = cmd(w,1,'fall');
  const later = packet(w,3,[fall],G.C.HB);
  later.p[1] = 71; later.p[5] = 0; later.p[7] = 1;
  apply(w,later);
  assert.equal(w.P.guest.s[4],1);
  apply(w,packet(w,4,[fall]));
  assert.equal(w.P.guest.s[4],1);
});

test('bot rescue is a valid target, while stale body samples cannot control a rescued player', () => {
  const w = game();
  G.removePlayer(w,'late');
  G.addPlayer(w,'bot-阿笠',{bot:1});
  w.T = .6;
  G.act(w,'bot-阿笠',[0,'fall',-240,70]);
  apply(w,packet(w,1,[cmd(w,1,'use','pull','bot-阿笠')],-160));
  assert.equal(w.P['bot-阿笠'].rs,1);
  const stale = packet(w,2,[],-160);
  G.act(w,'guest',[0,'fall',-240,70]);
  G.act(w,'host',[0,'use',-150,0]);
  assert.equal(apply(w,stale),false);
  assert.equal(wire.position(w,w.P.guest),null);
  assert.ok(apply(w,packet(w,3,[],-150)));
});

test('a newer packet counter cannot roll a host checkpoint back to stale rules, run, seat or time', () => {
  const w = game();
  w.T = 10;
  const saved = G.pack(w);
  const d = {...packet(w,12), h:1, w:saved};
  assert.ok(wire.packet('guest',d));
  for (const change of [{rules:3},{rules:undefined},{r:0},{generation:0},{d:999},
    {seats:[]},{f:[]},{f:saved.f.map((x,i) => i === 16 ? 9 : x)}]) {
    const next = {...saved,...change};
    assert.equal(wire.packet('guest',{...d,c:13,r:next.r,w:next},saved),false);
  }
  G.startRun(w,995869737,4);
  assert.ok(wire.packet('guest',{...d,c:14,r:w.run,w:G.pack(w)},saved));
});

test('running jumps and coal loading survive all nine RTT/loss profiles', () => {
  for (const rtt of [80,140,200]) for (const loss of [1,3,5]) {
    const w = game(), p = {...G.newBody(),x:-60};
    const coal = cmd(w,1,'use','pick',w.items[1].id);
    let queue = [coal], dropped = 0, right = true, jumps = 0;
    // At 15 Hz, feed 100 guest updates through the same validation as play.
    // Reverse direction every crossing and jump at speed from the floor.
    for (let i = 0; i < 100; i++) {
      const t = i/15;
      for (let j = 0; j < 4; j++) {
        const n = i*4+j;
        const run = i >= 15;
        if (p.x > 90) right = false;
        if (p.x < -90) right = true;
        G.stepBody(p,{l:run&&!right,r:(n>=16&&n<32)||(run&&right),j:n===68||n===188||n===308,jh:true},
          {tilt:0,carry:w.P.guest.carry},1/60);
        if (p.jumped) jumps++;
      }
      if (i === 9) {
        assert.equal(G.context(w,'guest',p.x,p.y).k,'load');
        queue = [cmd(w,2,'use','load')];
      }
      if ((37*i+99)%100 < loss) { dropped++; continue; }
      w.T = t + rtt/2000;
      const d = packet(w,i+1,queue,Math.round(p.x));
      d.p.splice(1,5,Math.round(p.y),Math.round(p.vx),Math.round(p.vy),p.f,+!!p.on);
      assert.ok(apply(w,d),JSON.stringify({rtt,loss,i,p}));
    }
    assert.equal(jumps,3);
    assert.equal(dropped,loss);
    assert.equal(w.P.guest.ack,2);
    assert.equal(w.fuel,100);
  }
});
