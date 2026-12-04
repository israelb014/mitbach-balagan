// Browser regression tests against the production build (npm run build first). Run in CI.
// Every test uses a fixed seed (?seed=) so failures reproduce.
import { serveDist, launch, watchErrors } from './lib/pw.mjs';

const results = [];
let failed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); results.push(`  ok   ${name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`); }
  catch (err) { failed++; results.push(`  FAIL ${name}\n        ${String(err.message || err).split('\n')[0]}`); }
  console.log(results[results.length - 1]);
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const srv = await serveDist();
const browser = await launch();
// errors that come from the outside world (the PeerJS signalling server may be unreachable in CI)
const IGNORE = /peerjs|PeerJS|0\.peerjs\.com|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|WebSocket|net::|Failed to load resource|Lost connection to server|Could not connect to peer|socket/i;

async function open(viewport = { width: 1920, height: 1080 }, extra = {}, query = '?seed=1') {
  const ctx = await browser.newContext({ viewport, ...extra });
  const page = await ctx.newPage();
  const errors = [];
  watchErrors(page, errors);
  await page.goto(srv.url + query);
  await page.waitForFunction(() => window.__mb && window.__mb.screen === 'lobby', null, { timeout: 20000 });
  const realErrors = () => errors.filter((e) => !IGNORE.test(e));
  return { ctx, page, realErrors };
}
const waitFor = (page, fn, arg, timeout = 20000) => page.waitForFunction(fn, arg, { timeout });
const target = (page) => page.evaluate(() => { const e = window.__mb.engine; const t = e && e.targetFor(0); return t ? { i: t.station.i, prio: t.prio, x: e.stations[t.station.i].x } : null; });

console.log('e2e');

await test('level 1 single player is playable with the on-screen button only (no phone, no keyboard)', async () => {
  const { ctx, page, realErrors } = await open();
  // the real buttons, clicked with the mouse; nobody joined before "start"
  await page.click('#btn-start');
  await waitFor(page, () => window.__mb.screen === 'select');
  assert(await page.evaluate(() => window.__mb.players.length === 1 && window.__mb.players[0].src === 'touch'), 'player 1 (touch) was not created automatically');
  assert(await page.isDisabled('#scr-select [data-act="toMap"]'), '"start" is enabled before anyone is ready');
  // ready with the on-screen button; everybody ready -> the map opens by itself
  await page.click('#act-btn');
  await waitFor(page, () => window.__mb.screen === 'map', null, 4000);
  await page.click('#scr-map [data-act="play"]');
  await waitFor(page, () => window.__mb.screen === 'game');
  assert(await page.isVisible('#act-btn'), 'no on-screen action button');
  // tutorial: waits for the first item, then freezes until the first correct press
  await waitFor(page, () => window.__mb.tut && window.__mb.tut.step === 1);
  assert(await page.isVisible('#tut'), 'tutorial card not shown');
  const t1 = await page.evaluate(() => window.__mb.engine.t);
  await sleep(700);
  assert(await page.evaluate((t) => window.__mb.engine.t === t, t1), 'the game did not wait for the first press');
  const btn = await page.locator('#act-btn').boundingBox();
  const tap = () => page.mouse.click(btn.x + btn.width / 2, btn.y + btn.height / 2);
  await tap();
  await waitFor(page, () => window.__mb.tut && window.__mb.tut.step === 2, null, 3000);
  // the chef stands at the station whose item is waiting
  let served = 0;
  for (let k = 0; k < 120 && served < 1; k++) {
    const tg = await target(page);
    if (tg && tg.prio >= 1) {
      await sleep(450); // let the chef hop over
      const cx = await page.evaluate(() => window.__mb.renderer.chefSpot(0).x);
      assert(Math.abs(cx - tg.x) < 6, `chef is at x=${cx.toFixed(0)} but the waiting station is at x=${tg.x.toFixed(0)}`);
      await tap();
    } else await sleep(250);
    served = await page.evaluate(() => window.__mb.engine.served);
  }
  assert(served >= 1, 'no dish served with the on-screen button');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('tutorial follows whichever player gets the first item (regression: stuck on step 1 with several players)', async () => {
  const { ctx, page, realErrors } = await open({ width: 1920, height: 1080 }, {}, '?seed=8');
  // Enter joins first, so the cutting board (first item) belongs to that player, not to the host's key0
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await waitFor(page, () => window.__mb.players.length === 2);
  await page.evaluate(() => window.__mb.startLevel(0));
  await waitFor(page, () => window.__mb.tut && window.__mb.tut.step === 1);
  assert(await page.evaluate(() => window.__mb.tut.who === 0), 'tutorial is not talking to the player with the waiting item');
  assert((await page.textContent('#tut')).includes('Enter'), 'tutorial does not show that player\'s key');
  await page.keyboard.press('Enter');
  await waitFor(page, () => window.__mb.tut && window.__mb.tut.step === 2, null, 3000);
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('space with a focused menu button presses for the player and does not pause', async () => {
  const { ctx, page } = await open({ width: 1920, height: 1080 }, {}, '?seed=2&notut');
  await page.keyboard.press('Space'); // the Space player joins
  await page.evaluate(() => window.__mb.startLevel(0));
  await waitFor(page, () => window.__mb.countdown <= 0 && window.__mb.engine.targetFor(0) && window.__mb.engine.targetFor(0).prio >= 1);
  await page.focus('#btn-pause');
  const w0 = await page.evaluate(() => window.__mb.engine.stations.reduce((a, s) => a + s.work, 0) + window.__mb.engine.events.length);
  await page.keyboard.press('Space');
  await sleep(100);
  assert(!(await page.evaluate(() => window.__mb.paused)), 'Space activated the focused pause button');
  const pressed = await page.evaluate(() => window.__mb.engine.stations.some((s) => s.lastAct > 0));
  assert(pressed, `the press did not reach the station (${w0})`);
  await ctx.close();
});

await test('a key-up lost on tab switch does not block the next presses', async () => {
  const { ctx, page } = await open({ width: 1920, height: 1080 }, {}, '?seed=3&notut');
  await page.keyboard.press('Space'); // the Space player joins
  await page.evaluate(() => window.__mb.startLevel(0));
  await waitFor(page, () => window.__mb.countdown <= 0 && window.__mb.engine.targetFor(0) && window.__mb.engine.targetFor(0).prio >= 1);
  await page.keyboard.down('Space'); // ...and the key-up never arrives
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const before = await page.evaluate(() => window.__mb.engine.stations.reduce((a, s) => a + (s.lastAct > 0 ? s.lastAct : 0), 0));
  await sleep(120);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true })));
  await sleep(60);
  const after = await page.evaluate(() => window.__mb.engine.stations.reduce((a, s) => a + (s.lastAct > 0 ? s.lastAct : 0), 0));
  assert(after > before, 'the press after a lost key-up did nothing');
  await ctx.close();
});

await test('clicking anywhere on the kitchen presses', async () => {
  const { ctx, page } = await open({ width: 1920, height: 1080 }, {}, '?seed=4&notut');
  await page.evaluate(() => window.__mb.startLevel(0));
  await waitFor(page, () => window.__mb.countdown <= 0 && window.__mb.engine.targetFor(0) && window.__mb.engine.targetFor(0).prio >= 1);
  await page.mouse.click(960, 300);
  await sleep(80);
  assert(await page.evaluate(() => window.__mb.engine.stations.some((s) => s.lastAct > 0)), 'a click on the kitchen did nothing');
  await ctx.close();
});

await test('hiding the tab pauses, and any press resumes', async () => {
  const { ctx, page } = await open({ width: 1920, height: 1080 }, {}, '?seed=5&notut');
  await page.keyboard.press('Space'); // the Space player joins
  await page.evaluate(() => window.__mb.startLevel(0));
  await waitFor(page, () => window.__mb.countdown <= 0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  });
  assert(await page.evaluate(() => window.__mb.paused), 'did not pause when hidden');
  await page.keyboard.press('Space');
  assert(!(await page.evaluate(() => window.__mb.paused)), 'a press did not resume');
  await ctx.close();
});

await test('carousel level: chef hops to the station that is waiting', async () => {
  const { ctx, page, realErrors } = await open({ width: 1920, height: 1080 }, {}, '?seed=6&notut');
  await page.evaluate(() => window.__mb.startLevel(5));
  await waitFor(page, () => { const e = window.__mb.engine; const t = e && !e.rotating && e.targetFor(0); return t && t.prio >= 1; }, null, 30000);
  await sleep(500);
  const ok = await page.evaluate(() => {
    const e = window.__mb.engine, r = window.__mb.renderer;
    const t = e.targetFor(0); if (!t) return true;
    const want = r.stationSpot(0, t.station), cur = r.chefSpot(0);
    return Math.hypot(want.x - cur.x, want.y - cur.y) < 8;
  });
  assert(ok, 'chef is not standing at the waiting station');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('phone-size screen (390x844, touch): the action button is on screen and a tap works', async () => {
  const { ctx, page, realErrors } = await open({ width: 844, height: 390 }, { hasTouch: true, isMobile: true }, '?seed=7&notut');
  await page.evaluate(() => { document.querySelector('#ovl-phone').classList.add('hidden'); window.__mb.startLevel(0); });
  await waitFor(page, () => window.__mb.countdown <= 0 && window.__mb.engine.targetFor(0) && window.__mb.engine.targetFor(0).prio >= 1);
  const b = await page.locator('#act-btn').boundingBox();
  assert(b && b.x >= 0 && b.y >= 0 && b.x + b.width <= 844 && b.y + b.height <= 390, `button off screen ${JSON.stringify(b)}`);
  assert(b.width >= 44, `button too small for a finger (${b.width.toFixed(0)}px)`);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await sleep(100);
  assert(await page.evaluate(() => window.__mb.engine.stations.some((s) => s.lastAct > 0)), 'tap on the button did nothing');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('the on-screen button is visible in the same tick the level opens (regression: CI race)', async () => {
  const { ctx, page } = await open({ width: 1920, height: 1080 }, {}, '?seed=9&notut');
  const shown = await page.evaluate(() => { window.__mb.startLevel(0); const b = document.querySelector('#act-btn'); return !b.classList.contains('hidden') && getComputedStyle(b).display !== 'none'; });
  assert(shown, 'the button appears only a frame after the level opens');
  await ctx.close();
});

await browser.close();
await srv.close();
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
