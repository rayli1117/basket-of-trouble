// One page, simulated standard Gamepad API samples. No physical device required.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const p = await browser.newPage({viewport:{width:1100,height:700}});
    const errors = [];
    p.setDefaultTimeout(6000);
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => {
      window.hardware = [];
      Object.defineProperty(navigator, 'getGamepads', {configurable:true, value: () => hardware.map((v,index) => v && ({
        index, id:'Test controller', connected:true, mapping:'standard', axes:[v.x,0],
        buttons:Array.from({length:17}, (_,i) => ({pressed:v.buttons.includes(i)}))
      }))});
    });
    await p.goto(process.env.GAME_URL || 'http://localhost:3210/', {waitUntil:'domcontentloaded'});
    await p.waitForFunction(() => window.DEBUG && document.hasFocus());
    const send = (...changes) => p.evaluate(async changes => {
      for (const [slot, x, ...buttons] of changes) hardware[slot] = x === null ? null : {x,buttons};
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    }, changes);
    const tap = async (index, b) => { await send([index,0,b]); await send([index,0]); };
    await send([3,0]);
    await tap(3,15);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'botN');
    for (let i=0;i<3;i++) await tap(3,0);
    await tap(3,14);
    await tap(3,0);
    await p.waitForFunction(() => DEBUG.W.ph === 'play' && Object.keys(DEBUG.W.P).length === 1);
    await tap(0,9);
    await p.waitForFunction(() => DEBUG.W.pos['local-1']);
    await send([0,0,2],[3,0,2]);
    await p.waitForFunction(() => Object.values(DEBUG.W.P).every(m => m.carry === 'coal'));
    await send([0,0],[3,0]);
    await send([0,-1],[3,1]);
    await p.waitForFunction(() => DEBUG.body.x > 85 && DEBUG.W.pos['local-1'].x < -85);
    await send([0,0],[3,0]);
    await tap(0,1);
    assert.deepEqual(await p.evaluate(() => Object.values(DEBUG.W.P).map(m => m.carry)), ['coal','']);
    await tap(0,0);
    assert.ok(await p.evaluate(() => DEBUG.W.pos['local-1'].y < 0 && DEBUG.body.y === 0));
    console.log('Two independent seats: movement, pickup, throw and jump passed');
    await send([0,null]);
    await p.waitForSelector('#menu');
    await tap(2,9);
    await tap(3,9);
    await p.waitForSelector('#menu', {state:'hidden'});
    await send([2,1]);
    await p.waitForFunction(() => DEBUG.W.pos['local-1'].vx > 0);
    await send([2,0]);
    await p.keyboard.down('a');
    await p.waitForFunction(() => DEBUG.body.vx < 0);
    await p.keyboard.up('a');
    await tap(0,9);
    await tap(1,9);
    await tap(4,9);
    await p.waitForFunction(() => Object.keys(DEBUG.W.pos).length === 4);
    assert.deepEqual(await p.evaluate(() => Object.values(DEBUG.W.P).map(m=>[m.bot,m.slot])), [[0,0],[0,1],[0,2],[0,3]]);
    await send([0,-1],[1,1]);
    await p.waitForFunction(() => DEBUG.W.pos['local-2'].vx < 0 && DEBUG.W.pos['local-3'].vx > 0);
    await send([0,0],[1,0]);
    await tap(3,9);
    await p.waitForSelector('#menu');
    await tap(3,0);
    await p.waitForSelector('#menu', {state:'hidden'});
    console.log('Disconnect, changed-index rejoin, keyboard fallback, 4 seats, seat cap and pause passed');
    await p.keyboard.press('Escape');
    await p.click('#quit');
    await p.click('#solo');
    await p.waitForFunction(() => DEBUG.W.ph === 'play' && Object.keys(DEBUG.W.P).length === 1);
    await send([1,1]);
    assert.ok(await p.evaluate(() => DEBUG.body.vx === 0));
    console.log('Quit clears extra seats');
    await send([1,0]);
    await tap(1,9);
    await p.waitForFunction(() => DEBUG.W.pos['local-1']);
    await p.keyboard.down('d');
    await p.keyboard.down('Space');
    await p.waitForFunction(() => DEBUG.body.hang);
    await p.keyboard.up('d');
    await p.keyboard.up('Space');
    await send([1,1]);
    await p.waitForFunction(() => DEBUG.W.pos['local-1'].x > 145);
    await send([1,0]);
    await tap(1,2);
    await p.waitForFunction(() => !DEBUG.body.hang && DEBUG.W.P['local-1'].s[3] === 1);
    console.log('P2 rescued keyboard P1 with X in one canvas');
    await p.evaluate(() => Object.defineProperty(navigator, 'getGamepads', {
      value: () => { throw new DOMException('Blocked', 'SecurityError'); }
    }));
    await p.waitForSelector('#menu');
    await p.click('#resume');
    await p.keyboard.down('a');
    await p.waitForFunction(() => DEBUG.body.vx < 0);
    await p.keyboard.up('a');
    assert.deepEqual(errors, []);
    console.log('Blocked Gamepad API leaves keyboard usable');
  } finally { await browser.close(); }
})();
