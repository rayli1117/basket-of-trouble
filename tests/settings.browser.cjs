const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(process.env.GAME_URL || 'http://localhost:3210/', {waitUntil:'domcontentloaded'});
    await p.fill('#name', '測試員');
    const skin = await p.locator('.skin[aria-pressed=false]').first().getAttribute('id');
    await p.click('#' + skin);
    await p.reload({waitUntil:'domcontentloaded'});
    assert.equal(await p.inputValue('#name'), '測試員');
    assert.equal(await p.getAttribute('#' + skin, 'aria-pressed'), 'true');
    await p.click('#solo');
    await p.waitForFunction(() => DEBUG.W.ph === 'play' && DEBUG.W.T > .2);
    await p.keyboard.press('Escape');
    await p.waitForSelector('#menu');
    const paused = await p.evaluate(() => DEBUG.W.T);
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => DEBUG.W.T), paused);
    await p.click('#resume');
    await p.waitForFunction(t => DEBUG.W.T > t + .1, paused);
    assert.deepEqual(errors, []);
    console.log('Name and skin survived reload. Solo clock stopped and resumed.');
  } finally { await browser.close(); }
})();
