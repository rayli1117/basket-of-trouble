// Run with the same server and Chromium settings as rescue.browser.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.GAME_URL || 'http://localhost:3210/';
const snap = async (page, name) => {
  if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/' + name + '.jpg', quality: 90});
};
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const context = await browser.newContext({viewport: {width:1280, height:720}});
    const errors = [];
    context.on('page', p => p.on('pageerror', e => errors.push(e.message)));
    context.setDefaultTimeout(12000);
    const host = await context.newPage();
    const guest = await context.newPage();
    await guest.setViewportSize({width:1280, height:800});
    for (const page of [host, guest]) {
      await page.goto(url + '?net=local', {waitUntil:'domcontentloaded'});
      await page.fill('#name', '雲島');
      await page.click('#skin3');
    }
    await host.click('#make');
    await host.click('#addbot');
    await host.click('#addbot');
    await guest.fill('#codeIn', await host.innerText('#code'));
    await guest.click('#joinF button');
    await guest.waitForSelector('#room');
    assert.equal(await guest.evaluate(() => DEBUG.W.P[DEBUG.id].slot), 3);
    await guest.keyboard.press('Escape');
    await guest.waitForSelector('#liveNotice');
    await host.click('#start');
    await guest.waitForFunction(() => DEBUG.W.ph === 'play');
    await guest.waitForSelector('#menu', {state:'hidden'});
    await guest.keyboard.press('2');
    await guest.waitForFunction(() => DEBUG.W.T - DEBUG.W.t0 > 1);
    await snap(guest, 'fourth');
    await guest.keyboard.press('Escape');
    await guest.waitForSelector('#liveNotice');
    await snap(guest, 'live');
    // Only the terminal trigger is accelerated. Both tabs follow the actual result and replay paths.
    await host.evaluate(() => { DEBUG.W.hp = 0; });
    for (const page of [host, guest]) {
      await page.waitForSelector('#end');
      await page.keyboard.press('Escape');
      assert.equal(await page.isVisible('#menu'), false);
    }
    assert.match(await guest.innerText('#stats'), /P4 你/);
    await snap(guest, 'guest-result');
    await host.click('#again');
    await guest.waitForFunction(() => DEBUG.W.ph === 'play');
    await guest.keyboard.down('d');
    await guest.waitForFunction(() => DEBUG.body.x > -70);
    await guest.keyboard.up('d');
    assert.equal(await guest.isVisible('#menu'), false);
    await snap(guest, 'guest-replay');
    await guest.close();
    await host.close();

    const solo = await context.newPage();
    await solo.goto(url, {waitUntil:'domcontentloaded'});
    await solo.fill('#name','雲島');
    for (let i = 0; i < 3; i++) await solo.click('#botN');
    await solo.click('#solo');
    await solo.keyboard.down('a');
    await solo.waitForFunction(() => DEBUG.body.x < 40);
    await solo.keyboard.up('a');
    await solo.keyboard.down('f');
    await solo.waitForFunction(() => DEBUG.W.P.me.s[0] > 1);
    await solo.keyboard.up('f');
    await snap(solo, 'burner');
    await solo.keyboard.press('Escape');
    await solo.waitForSelector('#menu');
    assert.equal(await solo.isVisible('#liveNotice'), false);
    await solo.keyboard.press('Enter');
    await solo.waitForSelector('#menu', {state:'hidden'});
    await solo.close();

    const touch = await browser.newPage({viewport:{width:1280, height:800}, hasTouch:true});
    touch.on('pageerror', e => errors.push(e.message));
    await touch.goto(url, {waitUntil:'domcontentloaded'});
    await touch.tap('#botN');
    await touch.tap('#solo');
    await touch.waitForSelector('#pad .U');
    await touch.tap('#pad .J');
    await touch.waitForFunction(() => DEBUG.body.y < -20);
    await touch.tap('#menuB');
    assert.equal(await touch.innerText('#keys b:nth-of-type(5)'), '用');
    await touch.tap('#resume');
    await touch.waitForSelector('#pad .U');
    assert.deepEqual(errors, []);
    console.log('Guest help cleared on launch and result, replay movement and solo keyboard controls passed');
  } finally { await browser.close(); }
})();
