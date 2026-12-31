// Play through a whole round using the production page and selected transport.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const home = process.env.GAME_URL || 'http://localhost:3210/';

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const context = await browser.newContext({viewport: {width: 1100, height: 700}});
    const url = await require('./room-url.cjs')(context, home);
    const errors = [];
    context.on('page', p => {
      p.setDefaultTimeout(12000);
      p.on('pageerror', e => errors.push(e.message));
    });
    const host = await context.newPage();
    await host.goto(url, {waitUntil: 'domcontentloaded'});
    await host.click('#make');
    await host.waitForSelector('#code');
    const code = await host.innerText('#code');
    async function join() {
      const p = await context.newPage();
      await p.goto(url + '#' + code, {waitUntil: 'domcontentloaded'});
      await p.waitForFunction(() => DEBUG.net && !DEBUG.host && DEBUG.W.P[DEBUG.id]);
      return p;
    }
    const guest = await join();
    await guest.waitForSelector('#room');
    await host.click('#start');
    await host.waitForFunction(() => DEBUG.W.ph === 'play' && DEBUG.W.b.x > 10);
    await host.keyboard.press('f');
    const previous = await host.evaluate(() => ({ id: DEBUG.id, seed: DEBUG.W.sd, run: DEBUG.W.run }));
    await guest.waitForFunction(id => DEBUG.W.P[id]?.carry === 'coal', previous.id);
    const last = await guest.evaluate(() => DEBUG.net.peers().values().next().value.w.b[0]);
    await host.close();
    await guest.waitForFunction(() => DEBUG.host);
    const state = await guest.evaluate(() => DEBUG.W);
    assert.equal(state.sd, previous.seed);
    assert.equal(state.run, previous.run);
    assert.equal(state.ph, 'play');
    assert.ok(!state.P[previous.id]);
    assert.equal(state.items.filter(o => o.k === 'coal').length, 2);
    assert.ok(state.b.x >= last - 1 && state.b.x < last + 100, 'no unearned flight while reconnecting');
    console.log('Handoff preserved route, progress and recovered coal', last, state.b.x);
    const late = await join();
    await late.waitForFunction(seed => DEBUG.W.sd === seed && DEBUG.W.ph === 'play', previous.seed);
    // Let the basket scrape the ground until the normal end-of-round screen.
    for (const p of [guest, late]) await p.waitForSelector('#end', {timeout: 100000});
    assert.equal(await guest.innerText('#endN'), await late.innerText('#endN'));
    console.log('Both tabs reached the same result', await late.innerText('#endN'));
    await guest.click('#again');
    for (const p of [guest, late]) {
      await p.waitForFunction(run => DEBUG.W.run === run + 1 && DEBUG.W.ph === 'play', previous.run);
    }
    assert.deepEqual(errors, []);
    console.log('Rematch passed');
  } finally { await browser.close(); }
})();
