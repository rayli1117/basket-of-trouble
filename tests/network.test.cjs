const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const netSource = require('node:fs').readFileSync(require.resolve('../net.js'), 'utf8');
require('../sim.js');

// No real delays, signalling requests or ICE in the fault-injection suite.
function rig() {
  let now = 0, nextId = 0;
  const peers = [], timers = new Map();
  function schedule(fn, delay, repeat = false) {
    timers.set(++nextId, { fn, at: now + delay, repeat, delay });
    return nextId;
  }
  async function advance(ms) {
    const end = now + ms;
    for (;;) {
      await new Promise(resolve => setImmediate(resolve));
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      const [id, t] = next;
      now = t.at;
      if (t.repeat) t.at += t.delay;
      else timers.delete(id);
      t.fn();
    }
    now = end;
  }
  class Peer extends EventEmitter {
    constructor(id) { super(); this.id = id; peers.push(this); }
    destroy() { this.destroyed = true; this.emit('close'); }
    reconnect() { this.disconnected = false; }
    connect() { return this.channel = channel(); }
  }
  function channel() {
    return Object.assign(new EventEmitter(), {
      open: true, dataChannel: { bufferedAmount: 0 }, sent: [],
      send(m) { this.sent.push(m); }, close() { this.open = false; this.emit('close'); }
    });
  }
  const window = {Peer};
  vm.runInNewContext(netSource, {
    window, location: {search:''}, URLSearchParams,
    Math: {random: () => .5, floor: Math.floor}, Date: {now: () => now},
    setTimeout: schedule, setInterval: (f, d) => schedule(f, d, true),
    clearInterval: id => timers.delete(id), clearTimeout: id => timers.delete(id)
  });
  return { open: create => window.Net.open('TEST', create), peers, timers, advance, channel };
}

test('unresponsive signalling is bounded and late callbacks cannot open a room', async () => {
  const r = rig(), rejected = assert.rejects(r.open(true), /offline/);
  await r.advance(6001);
  await rejected;
  r.peers[0].emit('open');
  assert.ok(r.peers[0].destroyed);
  assert.equal(r.timers.size, 0);
});

test('unknown room is distinct from an unavailable connection', async () => {
  const r = rig(), rejected = assert.rejects(r.open(false), /noroom/);
  await r.advance(0);
  r.peers[0].emit('error', {type:'peer-unavailable'});
  await rejected;
  assert.ok(r.peers[0].destroyed);
});

test('signalling outage preserves data, superseded channel cannot remove a rejoined seat', async () => {
  const r = rig(), opening = r.open(true);
  await r.advance(0);
  const p = r.peers[0];
  p.emit('open');
  const net = await opening;
  const old = r.channel(), fresh = r.channel();
  for (const [i, c] of [old, fresh].entries()) {
    p.emit('connection', c);
    c.emit('data', {i:'guest', d:{c:i}});
  }
  old.emit('close');
  old.emit('data', {i:'guest', d:{c:0}});
  p.disconnected = true;
  p.emit('disconnected');
  await r.advance(1600);
  assert.equal(net.peers().get('guest').c, 1);
  assert.equal(p.disconnected, false);
  assert.ok(fresh.sent.length);
  net.close();
});

async function guest(r) {
  const opening = r.open(false);
  await r.advance(0);
  const p = r.peers[0];
  p.emit('open');
  p.channel.emit('open');
  return opening;
}

test('no first packet triggers recovery, leaving during backoff cancels the race', async () => {
  const r = rig(), net = await guest(r);
  await r.advance(7100);
  assert.ok(!net.alive());
  net.close();
  await r.advance(2000);
  assert.equal(r.peers.length, 1);
  assert.equal(r.timers.size, 0);
});

test('recovery has a terminal failure state and clears stale peers', async () => {
  const r = rig(), net = await guest(r);
  const c = r.peers[0].channel;
  c.emit('data', {all:{old:{h:1}}});
  c.emit('error', new Error('link lost'));
  assert.equal(net.peers().size, 0);
  await r.advance(110000);
  assert.ok(net.failed());
  assert.ok(r.peers.every(p => p.destroyed));
  net.close();
  assert.equal(r.timers.size, 0);
});

test('migration preserves timers, cargo credit, active calls and old snapshot compatibility', () => {
  const w = G.newWorld(17, 4);
  G.addPlayer(w, 'old', {});
  G.addPlayer(w, 'guest', {});
  G.startRun(w, 17, 4);
  G.act(w, 'guest', [1, 'emo', 0, 0, 1]);
  w.P.old.carry = 'box';
  w.P.guest.carry = 'goat';
  G.act(w, 'guest', [2, 'fire', 190, 0, 1, 0]);
  Object.assign(w, {tb:3.1, tr:4.2, hit:.6, scr:.4, ts:.7});
  const pack = JSON.parse(JSON.stringify(G.pack(w)));
  const n = G.unpack(pack);
  G.removePlayer(n, 'old');
  G.removePlayer(n, 'old');
  assert.equal(n.items.filter(i => i.k === 'box').length, 2);
  assert.equal(n.items.find(i => i.k === 'goat').by, 'guest');
  assert.equal(n.call.k, 1);
  for (const k of ['tb','tr','hit','scr','ts']) assert.equal(n[k], w[k]);
  pack.f.length = 17;
  delete pack.call;
  assert.equal(G.unpack(pack).tb, 10);
});

test('close during a pending takeover releases the room and prevents a late open', async () => {
  const r = rig(), net = await guest(r);
  r.peers[0].channel.close();
  await r.advance(810);
  assert.equal(r.peers.length, 2);
  net.close();
  r.peers[1].emit('open');
  await r.advance(20000);
  assert.ok(!net.canHost());
  assert.ok(r.peers[1].destroyed);
  assert.equal(r.peers.length, 2);
  assert.equal(r.timers.size, 0);
});

test('a guest reconnects to the existing host and sheds stale data', async () => {
  const r = rig(), net = await guest(r);
  const stale = r.peers[0].channel;
  stale.emit('data', {all:{host:{h:1,c:1}}});
  stale.close();
  await r.advance(810);
  r.peers[1].emit('error', {type:'unavailable-id'});
  await r.advance(0);
  const fresh = r.peers[2];
  fresh.emit('open');
  fresh.channel.emit('open');
  fresh.channel.emit('data', {all:{host:{h:1,c:2}}});
  stale.emit('data', {all:{host:{h:1,c:1}}});
  stale.close();
  await r.advance(100);
  assert.equal(net.peers().get('host').c, 2);
  assert.ok(net.alive() && !net.canHost());
  assert.equal(fresh.channel.sent[0].i, net.id);
  net.close();
});

test('a rescue timeout survives migration in its last 50 ms', () => {
  const w = G.newWorld(7);
  G.addPlayer(w, 'guest', {});
  G.startRun(w, 7, 0);
  w.P.guest.hang = .02;
  const n = G.unpack(G.pack(w));
  assert.ok(n.P.guest.hang > 0);
  for (let i = 0; i < 8; i++) G.stepWorld(n, {}, 1/60);
  assert.equal(n.P.guest.rs, 1);
});

test('priority sends skip the PeerJS heartbeat, coalesce and respect backpressure', async () => {
  const r = rig(), net = await guest(r);
  const c = r.peers[0].channel;
  net.set({c:1});
  await r.advance(45);
  assert.equal(c.sent.length,0);
  net.set({c:2}, true);
  assert.equal(c.sent[0].d.c,2);
  net.set({c:3}, true);
  await r.advance(21);
  assert.equal(c.sent.length,1);
  c.dataChannel.bufferedAmount = 60000;
  net.set({c:4}, true);
  assert.equal(c.sent.length,1);
  c.dataChannel.bufferedAmount = 0;
  await r.advance(66);
  assert.equal(c.sent[1].d.c,4);
  net.close();
  assert.equal(r.timers.size,0);
});

test('host can acknowledge an action without waiting for a second heartbeat', async () => {
  const r = rig(), opening = r.open(true);
  await r.advance(0);
  const hub = r.peers[0], c = r.channel();
  hub.emit('open');
  const net = await opening;
  hub.emit('connection', c);
  c.emit('data',{i:'guest',d:{c:2}});
  net.set({h:1,c:5},true);
  assert.equal(c.sent[0].all[net.id].c,5);
  await r.advance(65);
  assert.equal(c.sent.length,1);
  await r.advance(1);
  assert.equal(c.sent.length,2);
  net.close();
});
