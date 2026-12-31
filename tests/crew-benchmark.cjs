// node tests/crew-benchmark.cjs [seeds] [bots] [route index] [optional policy: pilot|paced|idle|single|direct] [first seed]
// Replay on the actual simulation clock, with separate map and event seeds.
const assert = require('node:assert/strict');
require('../sim.js');
const { G } = globalThis;

function fly(seed, bots, policy, level = 0) {
  const random = Math.random;
  let state = seed;
  Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  try {
    const w = G.newWorld(seed, level), bodies = {}, memory = {}, dt = 1 / 60;
    for (let i = 0; i <= bots; i++) {
      const id = 'p' + i;
      G.addPlayer(w, id, { bot: i !== 0 });
      bodies[id] = { ...G.newBody(), x: [60, -60, 130, -120][i], rs: 0, kn: 0 };
      memory[id] = {};
    }
    G.startRun(w, seed, level);
    for (let frame = 0; frame < 240 * 60 && w.ph === 'play'; frame++) {
      const pos = {};
      for (const id in bodies) if (!bodies[id].hang) pos[id] = bodies[id];
      G.stepWorld(w, pos, dt);
      for (const id in bodies) {
        const p = bodies[id], m = w.P[id];
        if (p.kn !== m.kn && p.inv <= 0 && !p.hang) {
          Object.assign(p, { vx: m.kx, vy: m.ky, on: '', stun: .36, inv: .8 });
          p.y -= 2;
        }
        if (p.hang && m.rs !== p.rs) Object.assign(p, { hang: false, x: Math.sign(p.x) * 150, y: -70, vy: -120, inv: 1.2 });
        p.rs = m.rs;
        p.kn = m.kn;
        let inp = {};
        // Same control path as the browser's AUTOPILOT harness.
        if (m.bot || policy === 'pilot' || policy === 'paced') {
          // Sample the first seat at 10 Hz. Held controls persist, taps fire once.
          const stride = !m.bot && policy === 'paced' ? 6 : 1;
          const action = frame % stride === 0
            ? G.think(w, id, p, memory[id], dt * stride)
            : { inp: { ...memory[id].held, j: 0 }, use: p.use, out: [] };
          if (stride > 1) memory[id].held = action.inp;
          inp = action.inp;
          p.use = action.use;
          for (const a of action.out) G.act(w, id, [0, ...a]);
        } else if (policy === 'single' && frame === 48) {
          G.act(w, id, [0, 'emo', p.x, p.y, 0]);
        } else if (policy === 'direct' && frame % 300 === 48) {
          // A caller reads the wind every five seconds, never takes a station.
          const diff = G.plan(w) + w.b.y;
          if (Math.abs(diff) > 150) G.act(w, id, [0, 'emo', p.x, p.y, diff > 0 ? 0 : 1]);
        }
        G.stepBody(p, inp, { tilt: w.tilt, carry: m.carry }, dt);
        if (!p.hang && p.y > 64) {
          p.hang = true;
          G.act(w, id, [0, 'fall', p.x, p.y]);
          p.x = Math.sign(p.x) * G.C.HB;
        }
      }
    }
    assert.ok(Number.isFinite(w.b.x) && Number.isFinite(w.hp));
    return { phase: w.ph, stars: w.stars, score: w.score, time: w.go, metres: G.dist(w) };
  } finally { Math.random = random; }
}
module.exports = { fly };
if (require.main === module) {
  const [count = 100, bots = 1, level = 0] = process.argv.slice(2).map(Number);
  const first = Number(process.argv[6] ?? 1);
  assert.ok(Number.isSafeInteger(first) && first >= 0);
  const policies = process.argv[5] ? [process.argv[5]] : ['idle', 'single', 'direct'];
  for (const policy of policies) {
    assert.ok(['pilot', 'paced', 'idle', 'single', 'direct'].includes(policy));
    const runs = Array.from({length: count}, (_, i) => fly(first + i, bots, policy, level));
    const scores = runs.map(r => r.score);
    console.log({ policy, first, count, bots, level, meanMetres: runs.reduce((sum,r) => sum+r.metres, 0) / count,
      wins: runs.filter(r => r.phase === 'win').length,
      timeouts: runs.filter(r => r.phase === 'play').length, three: runs.filter(r => r.stars === 3).length,
      mean: scores.reduce((a,b) => a+b) / count, range: [Math.min(...scores), Math.max(...scores)] });
  }
}
