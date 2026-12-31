// Trigger a real fall, then switch languages before its alert expires.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      window.alertsDrawn = [];
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        if (/跌咗出去|Overboard/.test(text)) alertsDrawn.push([document.documentElement.lang, text]);
        return draw.call(this, text, ...args);
      };
    });
    await page.goto(process.env.GAME_URL || 'http://localhost:3210/', {waitUntil:'domcontentloaded'});
    const original = await page.inputValue('#name');
    assert.match(original, /^飛行員\d+$/);
    await page.click('#solo');
    await page.waitForFunction(() => DEBUG.W.ph === 'play');
    await page.keyboard.down('d');
    await page.waitForFunction(() => DEBUG.body.x > 65);
    await page.keyboard.down('Space');
    await page.waitForFunction(() => DEBUG.body.hang && alertsDrawn.length > 0);
    await page.keyboard.up('Space');
    await page.keyboard.up('d');
    await page.keyboard.press('Escape');
    await page.click('#menuLanguage');
    await page.waitForFunction(() => alertsDrawn.some(([lang]) => lang === 'en'));
    const alerts = await page.evaluate(() => alertsDrawn);
    assert(alerts.some(([lang, text]) => lang === 'zh-HK' && text.includes('右邊跌咗出去')));
    assert(alerts.filter(([lang]) => lang === 'en').every(([, text]) => text.includes('Overboard on the right!')));
    await page.click('#resume');
    if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/switch.png'});
    await page.keyboard.press('Escape');
    await page.click('#quit');
    assert.equal(await page.inputValue('#name'), original.replace('飛行員','Pilot'));
    // An explicitly chosen name that looks generated must survive switching and reload.
    await page.fill('#name', '飛行員44');
    await page.click('#titleLanguage');
    await page.click('#solo');
    await page.keyboard.press('Escape');
    await page.click('#menuLanguage');
    await page.click('#quit');
    assert.equal(await page.inputValue('#name'), '飛行員44');
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await page.inputValue('#name'), '飛行員44');
    assert.deepEqual(errors, []);
    console.log('Right-rail alert retranslated during play. Generated and custom names preserved.');
  } finally { await browser.close(); }
})();
