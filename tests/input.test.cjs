const test = require('node:test');
const assert = require('node:assert/strict');
require('../input.js');
const { PadSeats } = BasketInput;
function pad(index, x = 0, keys = [], id = 'same-model') {
  return {index, id, connected:true, mapping:'standard', axes:[x,0],
    buttons: Array.from({length: 17}, (_, i) => ({pressed:keys.includes(i)}))};
}
const unexpected = () => assert.fail('unexpected disconnect');

test('two identical pads at sparse indices keep independent holds and one-shot edges', () => {
  const r = new PadSeats();
  const devices = [null, pad(1,-1,[0,2]), null, pad(3,1,[1])];
  r.poll(devices, unexpected);
  assert.ok(r.bind(0, r.devices.get(3)));
  assert.ok(r.bind(1, r.devices.get(1)));
  assert.ok(!r.bind(2, r.devices.get(1)));
  const one = r.read(0), two = r.read(1);
  assert.ok(one.held.r && one.edge.fire && !one.held.l && !one.edge.jump);
  assert.ok(two.held.l && two.held.use && two.edge.jump && !two.edge.fire);
  assert.deepEqual(r.read(1).edge, {});
  r.poll(devices, unexpected);
  assert.deepEqual(r.read(0).edge, {});
  assert.ok(r.read(1).held.use);
});

test('disconnect releases holds without renumbering; index reuse needs explicit assignment', () => {
  const r = new PadSeats(), lost = [];
  r.poll([pad(0,1,[2]), pad(1,-1)], unexpected);
  r.bind(0,r.devices.get(0)); r.bind(1,r.devices.get(1));
  r.poll([pad(0,1,[0],'replacement'), pad(1,-1)], s => lost.push(s));
  assert.deepEqual(lost, [0]);
  assert.deepEqual(r.read(0), {held:{},edge:{}});
  assert.ok(r.read(1).held.l);
  assert.equal(r.vacant(r.devices.get(0)), 0);
  r.reset();
  assert.deepEqual(r.read(1).held, {});
});

test('focus regain requires release, ignores drift and unsupported mappings', () => {
  const r = new PadSeats();
  r.poll([pad(0,.2), {...pad(1),mapping:''}], unexpected);
  assert.equal(r.devices.size, 1);
  r.bind(0,r.devices.get(0));
  assert.ok(!r.read(0).held.r);
  r.suspend();
  r.poll([pad(0,1,[2])], unexpected);
  assert.deepEqual(r.read(0).held, {});
  r.poll([pad(0)], unexpected);
  r.poll([pad(0,0,[2])], unexpected);
  assert.ok(r.read(0).edge.use);
});

test('manual swap is exclusive, clears holds and protects a player without keyboard fallback', () => {
  const r = new PadSeats();
  r.poll([pad(0,1,[2]), pad(1,-1,[0]), pad(2)],unexpected);
  const [a,b,c] = r.devices.values();
  r.bind(0,a);
  r.bind(1,b);
  assert.ok(r.reassign(0,b));
  assert.equal(r.seats[1].device,a);
  assert.equal(r.seats[0].device,b);
  assert.deepEqual(r.read(1), {held:{},edge:{}});
  r.disconnect(b.index);
  assert.equal(r.reassign(0,a),false);
  assert.ok(r.reassign(0,c));
  assert.equal(r.seats[0].device,c);
  assert.equal(r.seats[1].device,a);
  assert.ok(!r.reassign(1,b));
});

test('leaving a session with missing primary clears old reservations', () => {
  const r = new PadSeats();
  r.poll([pad(0),pad(1)],unexpected);
  r.bind(0,r.devices.get(0));
  r.bind(1,r.devices.get(1));
  r.disconnect(0);
  r.reset();
  assert.equal(r.vacant(r.devices.get(1)), -1);
});
