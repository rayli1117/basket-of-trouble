// Run like rescue.browser.cjs. Tap the final compressor without replacing the speakers.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.GAME_URL || 'http://localhost:3210/';
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const p = await browser.newPage({viewport:{width:1280, height:720}});
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => {
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (dst, ...args) {
        if (dst === this.context.destination) {
          const ac = this.context, meter = ac.createAnalyser();
          meter.fftSize = 4096;
          connect.call(this, meter);
          const samples = new Float32Array(meter.fftSize);
          window.probe = { ac, peak() {
            meter.getFloatTimeDomainData(samples);
            return samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
          }};
        }
        return connect.call(this, dst, ...args);
      };
    });
    await p.goto(url, {waitUntil:'domcontentloaded'});
    await p.click('#title summary');
    await p.press('#title [name=music]', 'Home');
    await p.press('#title [name=effects]', 'ArrowLeft');
    await p.click('#sndTitle');
    await p.reload({waitUntil:'domcontentloaded'});
    assert.deepEqual(await p.evaluate(() => [Sfx.on, Sfx.level('effects'), Sfx.level('music')]), [false, 99, 0]);
    for (let i = 0; i < 3; i++) await p.click('#botN');
    await p.click('#solo');
    await p.waitForFunction(() => DEBUG.W.ph === 'play');
    assert.equal(await p.evaluate(() => !!window.probe), false);
    await p.click('#snd2');
    await p.waitForFunction(() => probe.ac.state === 'running');
    await p.evaluate(() => probe.ac.suspend());
    await p.keyboard.press('1');
    await p.waitForFunction(() => probe.ac.state === 'running');
    await p.keyboard.down('a');
    await p.waitForFunction(() => DEBUG.body.x < 40);
    await p.keyboard.up('a');
    await p.keyboard.down('f');
    await p.waitForFunction(() => DEBUG.W.P.me.s[0] > 1.2);
    const fire = await p.evaluate(() => probe.peak());
    if (process.env.SHOTS) await p.screenshot({path: process.env.SHOTS + '/burn.jpg'});
    await p.keyboard.press('Escape');
    await p.keyboard.up('f');
    await p.waitForSelector('#menu');
    await p.waitForTimeout(500);
    const result = await p.evaluate(async fire => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const stopped = probe.peak();
      for (let i = 0; i < 20; i++) {
        for (const k of ['shoot', 'burn', 'emo', 'fall', 'pull', 'deliver', 'bolt', 'rock', 'hole']) Sfx.play(k);
      }
      await wait(80);
      return {fire, stopped, burst:probe.peak()};
    }, fire);
    console.log(result);
    assert(result.fire > .001 && result.stopped < .0001 && result.burst > .01 && result.burst < 1);
    await p.press('#menu [name=effects]', 'Home');
    await p.waitForTimeout(350);
    await p.evaluate(() => Sfx.play('pull'));
    await p.waitForTimeout(70);
    assert(await p.evaluate(() => probe.peak() < .0001));
    await p.press('#menu [name=music]', 'End');
    await p.waitForFunction(() => probe.peak() > .001);
    await p.press('#menu [name=music]', 'Escape');
    await p.waitForSelector('#menu', {state:'hidden'});
    // Audio may be unavailable on a remote desktop or in a restricted webview.
    await p.addInitScript(() => { window.AudioContext = window.webkitAudioContext = undefined; });
    await p.reload({waitUntil:'domcontentloaded'});
    await p.click('#solo');
    await p.waitForFunction(() => DEBUG.W.ph === 'play' && DEBUG.W.T > .3);
    assert.deepEqual(errors, []);
    console.log('Persistent mix, suspended context, valve release, burst and separate buses passed');
  } finally { await browser.close(); }
})();
