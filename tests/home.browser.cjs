// As with input.browser.cjs, serve the repository root and set GAME_URL.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {join} = require('node:path');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({reducedMotion: 'reduce'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    // Exercise the same fallback fonts as the offline game.
    await page.route(/fonts\.google/, route => route.abort());
    await page.goto(process.env.GAME_URL || 'http://localhost:3210/');
    const settle = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const pixels = () => page.evaluate(() => document.querySelector('#c').toDataURL());
    for (const [width, height] of [[1280,720],[1280,800],[800,450]]) {
      await page.setViewportSize({width, height});
      await page.click('#lvA0');
      await page.click('#skin0');
      await settle();
      const panel = await page.locator('#title').boundingBox();
      assert(width - panel.x - panel.width >= width / 3);
      assert(await page.evaluate(() => document.querySelector('#title').scrollWidth <=
        document.querySelector('#title').clientWidth));
      const resting = await pixels();
      await page.waitForTimeout(260);
      assert((await pixels()) === resting, 'reduced motion must stay still');
      if (process.env.SHOTS) await page.screenshot({path: join(process.env.SHOTS, 'home-' + height + '.png')});
      const frames = new Set([resting]);
      for (const i of [1,2,3]) {
        await page.press('#skin' + i, 'Enter');
        await settle();
        frames.add(await pixels());
      }
      assert.equal(frames.size, 4);
      await page.click('#lvA1');
      await settle();
      assert(!frames.has(await pixels()), 'route selection must repaint the sky');
      console.log(width, height, 'four distinct crews, route change, static reduced motion');
    }
    await page.reload();
    await page.waitForSelector('#skin3[aria-pressed=true]');
    await page.waitForSelector('#lvA1[aria-pressed=true]');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await settle();
    const frame = await pixels();
    await page.waitForTimeout(400);
    assert((await pixels()) !== frame, 'motion should resume');
    await page.click('#solo');
    await page.waitForFunction(() => DEBUG.W.ph === 'play' && DEBUG.W.P.me.sk === 3 && DEBUG.W.lv === 1);
    await page.keyboard.press('Escape');
    await page.click('#quit');
    await page.waitForSelector('#title');
    assert.deepEqual(errors, []);
    console.log('Saved choices, animation, launch and return passed');
  } finally { await browser.close(); }
})();
