// Browser regression tests for the character-select screen, one-device-per-player input and the game flow.
// Run against the production build (npm run build first). Deterministic: fixed seeds, mocked gamepads.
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
const IGNORE = /peerjs|0\.peerjs\.com|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|WebSocket|net::|Failed to load resource|Lost connection to server|Could not connect to peer|socket/i;

const srv = await serveDist(4181);
const browser = await launch();

// fake gamepads: window.__pads[i] = pad or null
const PADS = () => {
  window.__pads = [null, null, null, null];
  navigator.getGamepads = () => window.__pads;
  window.__plug = (i) => { window.__pads[i] = { index: i, id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; };
};
async function open(query = '?seed=1&notut', viewport = { width: 1920, height: 1080 }, extra = {}) {
  const ctx = await browser.newContext({ viewport, ...extra });
  await ctx.addInitScript(PADS);
  const page = await ctx.newPage();
  const errors = [];
  watchErrors(page, errors);
  await page.goto(srv.url + query);
  await page.waitForFunction(() => window.__mb && window.__mb.screen === 'lobby', null, { timeout: 20000 });
  const realErrors = () => errors.filter((e) => !IGNORE.test(e));
  return { ctx, page, realErrors };
}
const waitFor = (page, fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout });
const players = (page) => page.evaluate(() => window.__mb.players.map((p) => ({ src: p.src, chef: p.chef, ready: p.ready })));
const padBtn = async (page, i, b, ms = 80) => { await page.evaluate(([i, b]) => { window.__pads[i].buttons[b].pressed = true; }, [i, b]); await sleep(ms); await page.evaluate(([i, b]) => { window.__pads[i].buttons[b].pressed = false; }, [i, b]); await sleep(60); };
const key = async (page, code, ms = 0) => { await page.keyboard.down(code); if (ms) await sleep(ms); await page.keyboard.up(code); await sleep(40); };

console.log('e2e flow');

await test('join: every device gets the next free slot (Space, Enter, A, L, gamepads, touch) and max 4', async () => {
  const { ctx, page, realErrors } = await open();
  await key(page, 'Space'); // title -> character select, joined
  await waitFor(page, () => window.__mb.screen === 'select');
  await key(page, 'KeyL');
  await page.evaluate(() => window.__plug(1));
  await padBtn(page, 1, 0);
  await page.click('#act-btn'); // the touch player
  let ps = await players(page);
  assert(JSON.stringify(ps.map((p) => p.src)) === '["key0","key3","pad1","touch"]', 'wrong slots ' + JSON.stringify(ps));
  assert(new Set(ps.map((p) => p.chef)).size === 4, 'two players share a chef');
  assert(ps.every((p) => !p.ready), 'joining also toggled ready');
  await key(page, 'Enter'); // a fifth device: no room
  ps = await players(page);
  assert(ps.length === 4, 'a fifth player joined');
  // each slot shows its device
  const chips = await page.$$eval('#pedestals .dev', (n) => n.map((x) => x.className + '|' + x.textContent.trim().replace(/\s+/g, ' ')));
  assert(chips[0].includes('dev-key') && chips[0].includes('רווח'), 'slot 1 chip: ' + chips[0]);
  assert(chips[1].includes('dev-key') && chips[1].includes('L'), 'slot 2 chip: ' + chips[1]);
  assert(chips[2].includes('dev-pad') && chips[2].includes('2'), 'slot 3 chip: ' + chips[2]);
  assert(chips[3].includes('dev-touch'), 'slot 4 chip: ' + chips[3]);
  assert((await page.$$('#pedestals .dev svg')).length === 4, 'device icons are not SVG');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('change chef: each player cycles only their own chef and taken chefs are skipped', async () => {
  const { ctx, page } = await open();
  await key(page, 'Space'); await waitFor(page, () => window.__mb.screen === 'select');
  await key(page, 'KeyA');
  await page.evaluate(() => window.__plug(0)); await padBtn(page, 0, 0);
  let ps = await players(page);
  assert(ps.map((p) => p.chef).join() === '0,1,2', 'start chefs ' + ps.map((p) => p.chef));
  await key(page, 'ArrowRight'); // Space player: 0 -> 1 taken, 2 taken -> 3
  ps = await players(page);
  assert(ps[0].chef === 3 && ps[1].chef === 1 && ps[2].chef === 2, 'after → ' + ps.map((p) => p.chef));
  await key(page, 'KeyQ'); // A player (Q = left): 1 -> 0 (free now)
  ps = await players(page);
  assert(ps[1].chef === 0 && ps[0].chef === 3, 'after Q ' + ps.map((p) => p.chef));
  await page.evaluate(() => { window.__pads[0].buttons[15].pressed = true; }); await sleep(80); await page.evaluate(() => { window.__pads[0].buttons[15].pressed = false; }); await sleep(60);
  ps = await players(page);
  assert(ps[2].chef === 1, 'gamepad d-pad right: ' + ps.map((p) => p.chef));
  assert(ps[0].chef === 3 && ps[1].chef === 0, 'the d-pad changed someone else');
  // the slot arrows (touch / mouse)
  await page.click('#pedestals .ped:nth-child(1) .arrow.l');
  ps = await players(page);
  assert(ps[0].chef === 2, 'slot arrow: ' + ps.map((p) => p.chef));
  // swipe on the on-screen button changes the touch player's chef
  await page.click('#act-btn'); // touch joins -> gets the free chef 3
  ps = await players(page);
  const b = await page.locator('#act-btn').boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2, { steps: 4 }); await page.mouse.up();
  const after = await players(page);
  assert(after[3].src === 'touch' && after[3].chef === ps[3].chef, 'swipe changed the chef although every other chef is taken');
  assert(!after[3].ready, 'the swipe also toggled ready');
  await ctx.close();
});

await test('ready + start: start is enabled only when someone is ready; all ready -> map', async () => {
  const { ctx, page } = await open();
  await key(page, 'Space'); await waitFor(page, () => window.__mb.screen === 'select');
  await key(page, 'Enter');
  assert(await page.isDisabled('#scr-select [data-act="toMap"]'), 'start enabled with nobody ready');
  await key(page, 'Space');
  assert((await players(page))[0].ready, 'short press did not set ready');
  assert(!(await page.isDisabled('#scr-select [data-act="toMap"]')), 'start disabled with one ready player');
  await key(page, 'Space');
  assert(!(await players(page))[0].ready, 'short press did not toggle ready off');
  await key(page, 'Space'); await key(page, 'Enter');
  await waitFor(page, () => window.__mb.screen === 'map', null, 4000);
  await ctx.close();
});

await test('remove: 1.5 s hold or the X frees the slot and the chef; re-adding works', async () => {
  const { ctx, page } = await open();
  await key(page, 'Space'); await waitFor(page, () => window.__mb.screen === 'select');
  await key(page, 'Enter'); await key(page, 'KeyA');
  await key(page, 'Enter', 700); // a medium press is not a removal
  let ps = await players(page);
  assert(ps.length === 3, 'a 0.7 s press removed the player');
  await key(page, 'Enter', 1700);
  ps = await players(page);
  assert(ps.length === 2 && !ps.some((p) => p.src === 'key1'), 'hold did not remove the Enter player ' + JSON.stringify(ps));
  assert(!ps.some((p) => p.chef === 1), 'chef 1 is still taken');
  await page.click('#pedestals .ped:nth-child(1) .ped-x');
  ps = await players(page);
  assert(ps.length === 1 && ps[0].src === 'key2', 'X did not remove slot 1 ' + JSON.stringify(ps));
  await key(page, 'Space'); // re-add
  ps = await players(page);
  assert(ps.length === 2 && ps[1].src === 'key0', 're-adding failed ' + JSON.stringify(ps));
  await ctx.close();
});

await test('an unplugged gamepad frees its slot after 10 s in the menus', async () => {
  const { ctx, page } = await open();
  await page.evaluate(() => window.__plug(2)); await padBtn(page, 2, 1);
  await waitFor(page, () => window.__mb.screen === 'select' && window.__mb.players.length === 1);
  await page.evaluate(() => { window.__pads[2] = null; });
  await sleep(4000);
  assert((await players(page)).length === 1, 'removed too early');
  await waitFor(page, () => window.__mb.players.length === 0, null, 9000);
  await ctx.close();
});

await test('mixed devices in one level: every device acts only for its own chef', async () => {
  const { ctx, page, realErrors } = await open('?seed=11&notut');
  await key(page, 'Space'); await waitFor(page, () => window.__mb.screen === 'select');
  await key(page, 'KeyL');
  await page.evaluate(() => { window.__plug(0); window.__plug(1); });
  await padBtn(page, 0, 0); await padBtn(page, 1, 2);
  await page.click('#act-btn');
  const srcs = (await players(page)).map((p) => p.src);
  assert(srcs.join() === 'key0,key3,pad0,pad1', 'joined ' + srcs); // 4 max: the touch player had no room
  await page.evaluate(() => window.__mb.startLevel(3));
  await waitFor(page, () => window.__mb.countdown <= 0);
  // record which engine player each press is for
  await page.evaluate(() => { const e = window.__mb.engine; const orig = e.press.bind(e); window.__log = []; e.press = (p) => { window.__log.push(p); return orig(p); }; });
  const expect = [['Space', 0], ['KeyL', 1], ['pad0', 2], ['pad1', 3]];
  for (let round = 0; round < 3; round++) {
    for (const [dev, gi] of expect) {
      await page.evaluate(() => (window.__log = []));
      if (dev.startsWith('pad')) await padBtn(page, Number(dev[3]), round % 4); else await key(page, dev);
      const log = await page.evaluate(() => window.__log);
      assert(log.length === 1 && log[0] === gi, `${dev} pressed for players ${JSON.stringify(log)} (expected ${gi})`);
    }
  }
  // clicks on the kitchen belong to the touch player, who is not in this game
  await page.evaluate(() => (window.__log = []));
  await page.mouse.click(960, 400);
  assert((await page.evaluate(() => window.__log)).length === 0, 'a mouse click pressed for a keyboard/gamepad player');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('two keyboard players on one keyboard (Space + L) and touch alone', async () => {
  const { ctx, page } = await open('?seed=12&notut');
  await key(page, 'Space'); await waitFor(page, () => window.__mb.screen === 'select');
  await key(page, 'KeyL');
  await page.evaluate(() => window.__mb.startLevel(0));
  await waitFor(page, () => window.__mb.countdown <= 0);
  await page.evaluate(() => { const e = window.__mb.engine; const orig = e.press.bind(e); window.__log = []; e.press = (p) => { window.__log.push(p); return orig(p); }; });
  await page.keyboard.down('Space'); await page.keyboard.down('KeyL'); await sleep(50); await page.keyboard.up('Space'); await page.keyboard.up('KeyL');
  const log = (await page.evaluate(() => window.__log)).sort().join();
  assert(log === '0,1', 'simultaneous Space + L gave ' + log);
  await ctx.close();
  // touch alone
  const t = await open('?seed=13&notut', { width: 1280, height: 720 }, { hasTouch: true });
  await t.page.click('#btn-start');
  await waitFor(t.page, () => window.__mb.screen === 'select');
  const b = await t.page.locator('#act-btn').boundingBox();
  await t.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await waitFor(t.page, () => window.__mb.screen === 'map', null, 4000);
  await t.page.evaluate(() => window.__mb.act('play'));
  await waitFor(t.page, () => window.__mb.countdown <= 0 && window.__mb.engine.targetFor(0) && window.__mb.engine.targetFor(0).prio >= 1);
  await t.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await sleep(80);
  assert(await t.page.evaluate(() => window.__mb.engine.stations.some((s) => s.lastAct > 0)), 'touch alone could not play');
  await t.ctx.close();
});

await test('a player leaving mid-level hands their stations to the others', async () => {
  const { ctx, page } = await open('?seed=14&notut');
  await key(page, 'Space'); await waitFor(page, () => window.__mb.screen === 'select');
  await page.evaluate(() => window.__plug(0)); await padBtn(page, 0, 0);
  await page.evaluate(() => window.__mb.startLevel(2));
  await waitFor(page, () => window.__mb.countdown <= 0);
  const before = await page.evaluate(() => window.__mb.engine.stations.map((s) => s.owner));
  assert(before.includes(1), 'the gamepad player owns nothing');
  await page.evaluate(() => { window.__pads[0] = null; }); // unplugged
  await sleep(3000);
  assert((await page.evaluate(() => window.__mb.engine.stations.map((s) => s.owner))).includes(1), 'stations moved before 10 s');
  await waitFor(page, () => window.__mb.engine.stations.every((s) => s.owner === 0), null, 9000);
  // the Space player now works every station
  await page.evaluate(() => { window.__pads[0] = null; window.__plug(0); }); // back again
  await waitFor(page, () => window.__mb.engine.stations.some((s) => s.owner === 1), null, 3000);
  await ctx.close();
});

await test('flow: back to the title, pause/resume, "שוב", "שלב הבא", stars saved after reload, settings apply', async () => {
  const { ctx, page, realErrors } = await open('?seed=15&notut');
  await key(page, 'Space'); await waitFor(page, () => window.__mb.screen === 'select');
  await page.click('#scr-select [data-act="back"]');
  await waitFor(page, () => window.__mb.screen === 'lobby');
  assert((await players(page)).length === 1, 'going back dropped the player');
  // settings: difficulty "רגיל" reaches the engine
  await page.click('#scr-lobby [data-act="settings"]');
  await page.click('#seg-diff [data-diff="normal"]');
  await page.click('[data-act="closeSettings"]');
  await page.evaluate(() => window.__mb.startLevel(0));
  assert(await page.evaluate(() => window.__mb.engine.easy === false), 'difficulty setting not applied');
  await waitFor(page, () => window.__mb.countdown <= 0);
  await page.click('#btn-pause');
  assert(await page.evaluate(() => window.__mb.paused), 'pause button did not pause');
  const t = await page.evaluate(() => window.__mb.engine.t);
  await sleep(400);
  assert(await page.evaluate((t) => window.__mb.engine.t === t, t), 'time ran while paused');
  await page.click('#ovl-pause [data-act="resume"]');
  assert(!(await page.evaluate(() => window.__mb.paused)), 'resume failed');
  // finish the level quickly
  await page.evaluate(() => { const e = window.__mb.engine; e.served = 5; e.t = e.duration - 0.05; });
  await waitFor(page, () => window.__mb.screen === 'complete', null, 6000);
  await page.click('#btn-retry');
  await waitFor(page, () => window.__mb.screen === 'game' && window.__mb.engine.levelIndex === 0);
  await page.evaluate(() => { const e = window.__mb.engine; e.served = 7; e.t = e.duration - 0.05; });
  await waitFor(page, () => window.__mb.screen === 'complete', null, 6000);
  await page.click('#btn-next');
  await waitFor(page, () => window.__mb.screen === 'game' && window.__mb.engine.levelIndex === 1);
  await page.reload();
  await waitFor(page, () => window.__mb && window.__mb.screen === 'lobby');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('mb-save-v1')));
  assert(saved.stars[0] === 3, 'stars not saved: ' + JSON.stringify(saved.stars));
  assert(saved.easy === false, 'difficulty not saved');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('end screens + map: hint for key players, map lands on the newest level, last level offers the map (regressions)', async () => {
  const { ctx, page, realErrors } = await open('?seed=17&notut');
  await key(page, 'Space'); await waitFor(page, () => window.__mb.screen === 'select');
  await key(page, 'Space'); await waitFor(page, () => window.__mb.screen === 'map', null, 4000);
  await page.evaluate(() => window.__mb.startLevel(0));
  await waitFor(page, () => window.__mb.countdown <= 0);
  await page.evaluate(() => { const e = window.__mb.engine; e.served = 9; e.t = e.duration - 0.05; });
  await waitFor(page, () => window.__mb.screen === 'complete', null, 6000);
  assert(await page.isVisible('#complete-hint'), 'no "short press / long press" hint for a keyboard player on the end screen');
  // back on the map, the level that just opened is selected
  await page.evaluate(() => window.__mb.go('map'));
  const sel = await page.evaluate(() => window.__mb.selLevel);
  assert(sel === 1, `map selected level ${sel + 1}, not the newly opened level 2`);
  // last level: no "next level", the whole game is celebrated and the button goes to the map
  await page.evaluate(() => window.__mb.startLevel(7));
  await waitFor(page, () => window.__mb.countdown <= 0, null, 8000);
  await page.evaluate(() => { const e = window.__mb.engine; e.served = 30; e.t = e.duration - 0.05; });
  await waitFor(page, () => window.__mb.screen === 'complete', null, 6000);
  const txt = await page.textContent('#btn-next');
  assert(txt.includes('למפה'), `last level offers "${txt.trim()}" instead of the map`);
  assert((await page.textContent('#scr-complete .bravo')).includes('סיימתם'), 'finishing the last level is not celebrated');
  await key(page, 'Space', 1200); // long press = choose (the default is the map)
  await waitFor(page, () => window.__mb.screen === 'map', null, 4000);
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('fullscreen button, window resize, phone portrait + landscape keep the game usable', async () => {
  const { ctx, page, realErrors } = await open('?seed=16&notut');
  // the button really asks for full screen (some browsers grant it, some refuse it in headless mode)
  await page.evaluate(() => { window.__fsAsked = 0; const orig = Element.prototype.requestFullscreen; Element.prototype.requestFullscreen = function (...a) { window.__fsAsked++; return orig ? orig.apply(this, a) : Promise.resolve(); }; });
  await page.click('#scr-lobby [data-act="fullscreen"]');
  await sleep(300);
  assert(await page.evaluate(() => window.__fsAsked === 1), 'the fullscreen button did not request full screen');
  // leave full screen again before resizing (a full-screen window cannot be resized)
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()).catch(() => {});
  await sleep(300);
  for (const vp of [{ width: 1280, height: 720 }, { width: 844, height: 390 }, { width: 390, height: 844 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(vp);
    await sleep(250);
    const st = await page.evaluate(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; });
    assert(st.l >= -1 && st.t >= -1 && st.l + st.w <= vp.width + 1 && st.t + st.h <= vp.height + 1, `stage outside the window at ${vp.width}x${vp.height}: ${JSON.stringify(st)}`);
    const cv = await page.evaluate(() => [document.querySelector('#game').width, document.querySelector('#game').height]);
    assert(cv[0] > 0 && cv[1] > 0, 'canvas has no size');
  }
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('phone controller layout: portrait + landscape keep the button, its label and the arrows on screen without overlaps (regression)', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto(srv.url + 'controller.html?room=0000');
  await page.evaluate(() => {
    document.querySelectorAll('.view').forEach((v) => v.classList.add('hidden'));
    document.querySelector('#pad').classList.remove('hidden');
    document.querySelector('#bb-label').textContent = 'מתחילים';
    document.querySelector('#pad-hint').textContent = 'לחיצה – מוכן · ארוכה – יציאה';
    document.querySelector('#who-name').textContent = 'צפרדי';
    document.querySelector('.pad-wrap').classList.add('arrows');
    document.querySelectorAll('.cyc').forEach((c) => c.classList.remove('hidden'));
  });
  const box = (s) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, s);
  const inside = (a, b, pad = 1) => a.l >= b.l - pad && a.t >= b.t - pad && a.r <= b.r + pad && a.b <= b.b + pad;
  const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 667, height: 375 }]) {
    await page.setViewportSize(vp);
    await sleep(200);
    const scr = { l: 0, t: 0, r: vp.width, b: vp.height };
    const btn = await box('#big-btn'), lab = await box('#bb-label'), who = await box('.who'), tools = await box('#pad-tools'), hint = await box('#pad-hint');
    const tag = `${vp.width}x${vp.height}`;
    assert(inside(btn, scr), `${tag}: big button off screen ${JSON.stringify(btn)}`);
    assert(inside(lab, btn, 2), `${tag}: label spills out of the button`);
    for (const [n, b] of [['name', who], ['tools', tools], ['hint', hint]]) {
      assert(inside(b, scr), `${tag}: ${n} off screen`);
      assert(!hit(b, btn), `${tag}: ${n} overlaps the button`);
      for (const c of ['#cyc-l', '#cyc-r']) assert(!hit(b, await box(c)), `${tag}: ${n} overlaps an arrow`);
    }
  }
  await ctx.close();
});

await browser.close();
await srv.close();
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
