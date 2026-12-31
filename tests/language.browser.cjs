// Use the same server and browser as flight-ui.browser.cjs.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.GAME_URL || 'http://localhost:3210/';
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    for (const height of [720, 800]) {
      const context = await browser.newContext({viewport:{width:1280, height}});
      context.setDefaultTimeout(10000);
      const errors = [];
      context.on('page', page => page.on('pageerror', e => errors.push(e.message)));
      await context.addInitScript(() => {
        const draw = CanvasRenderingContext2D.prototype.fillText;
        window.untranslated = new Set();
        CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
          if (document.documentElement.lang === 'en' && /\p{Script=Han}/u.test(text)) untranslated.add(text);
          return draw.call(this, text, ...args);
        };
      });
      const p = await context.newPage();
      async function check(label, page = p) {
        await page.waitForTimeout(100);
        const issues = await page.evaluate(() => {
          const found = [...untranslated];
          for (const el of document.querySelectorAll('body *')) {
            if (!el.getClientRects().length || el.closest('.language')) continue;
            if (el.matches('.panel,button,table') && el.scrollWidth > el.clientWidth + 2) found.push('Overflow: ' + (el.id || el.className));
            const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join('') +
              (el.title || '') + (el.placeholder || '') + (el.getAttribute('aria-label') || '');
            if (/\p{Script=Han}/u.test(text)) found.push(text);
          }
          return found;
        });
        assert.deepEqual(issues, [], label + ' ' + issues.join(', '));
        if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/' + height + '-' + label + '.jpg', quality:91});
      }
      await p.goto(url + '?net=local', {waitUntil:'domcontentloaded'});
      await p.press('#title .language', 'Enter');
      await p.reload({waitUntil:'domcontentloaded'});
      assert.equal(await p.title(), 'Basket of Trouble');
      await p.fill('#name', '貓');
      await p.click('#title .language');
      await p.click('#title .language');
      assert.equal(await p.inputValue('#name'), '貓');
      await p.fill('#name', 'North');
      await check('home');
      await p.click('#joinF button');
      await check('invalid');
      for (let i = 0; i < 6; i++) {
        await p.click('#lvA' + i);
        await check('route-' + i);
        await p.click('#solo');
        await p.waitForFunction(i => DEBUG.W.lv === i && DEBUG.W.ph === 'play', i);
        await p.keyboard.press('4');
        await check('air-' + i);
        if (!i) {
          await p.keyboard.press('Escape');
          await check('help');
          await p.click('#menu .language');
          assert.match(await p.innerText('#menu'), /點玩/);
          await p.click('#menu .language');
          await p.click('#resume');
        }
        // Accelerate the terminal condition only. Use the actual result and replay UI.
        await p.evaluate(() => { DEBUG.W.hp = 0; });
        await p.waitForSelector('#end');
        await check('loss-' + i);
        if (i < 5) {
          await p.click('#again');
          await p.waitForFunction(() => DEBUG.W.ph === 'play' && DEBUG.W.T - DEBUG.W.t0 > .2);
          await p.evaluate(() => { DEBUG.W.b.x = G.total(DEBUG.W) * 20 + 5; });
          await p.waitForSelector('#end');
          assert.equal(await p.innerText('#endT'), 'Made it!');
          await check('win-' + i);
        }
        await p.click('#endquit');
      }
      await p.click('#make');
      await p.click('#addbot');
      await p.click('#addbot');
      const guest = await context.newPage();
      await guest.goto(url + '?net=local', {waitUntil:'domcontentloaded'});
      await guest.fill('#name', 'WWWWWWWWWW');
      await guest.fill('#codeIn', await p.innerText('#code'));
      await guest.click('#joinF button');
      await guest.waitForSelector('#room');
      await check('host');
      await check('guest', guest);
      await p.click('#start');
      await guest.waitForFunction(() => DEBUG.W.ph === 'play');
      await guest.click('#menuB');
      await guest.waitForSelector('#liveNotice');
      await check('online', guest);
      await p.evaluate(() => { DEBUG.W.hp = 0; });
      await guest.waitForSelector('#end');
      await check('group', guest);
      await check('group-host');
      await p.click('#toroom');
      await check('return');
      await p.click('#leave');
      await p.setViewportSize({width:375, height:750});
      await check('phone');
      await p.setViewportSize({width:844, height:390});
      await check('wide');
      await p.click('#title .language');
      await p.reload({waitUntil:'domcontentloaded'});
      assert.equal(await p.title(), '一籃子麻煩');
      assert.deepEqual(errors, []);
      await context.close();
      console.log(height, 'language persistence, six flights, help, results and four-seat room passed');
    }
  } finally { await browser.close(); }
})();
