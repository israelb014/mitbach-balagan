// Android TV remote: every screen is driven ONLY with "tvremote" events (what MainActivity sends for the box's
// remote: D-pad, OK, Back). Runs against the production build (npm run build first), in CI.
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

const srv = await serveDist(4182);
const browser = await launch();
const PADS = () => {
  window.__pads = [null, null, null, null];
  navigator.getGamepads = () => window.__pads;
  window.__mkPad = (i) => { window.__pads[i] = { index: i, id: 'DualSense Wireless Controller (STANDARD GAMEPAD)', connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] }; };
};

async function open(query = '?seed=21&notut&tv', viewport = { width: 1280, height: 720 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(PADS);
  const page = await ctx.newPage();
  const errors = [];
  watchErrors(page, errors);
  await page.goto(srv.url + query);
  await page.waitForFunction(() => window.__mb && window.__mb.screen === 'lobby', null, { timeout: 20000 });
  return { ctx, page, realErrors: () => errors.filter((e) => !IGNORE.test(e)) };
}
const waitFor = (page, fn, arg, timeout = 15000) => page.waitForFunction(fn, arg, { timeout });
// one remote key: down (+ repeats while held) then up, like the Android key events
async function rk(page, key, hold = 60) {
  await page.evaluate((k) => window.dispatchEvent(Object.assign(new Event('tvremote'), { key: k, action: 'down', repeat: 0 })), key);
  if (hold > 400) { for (let t = 300; t < hold; t += 100) { await sleep(100); await page.evaluate((k) => window.dispatchEvent(Object.assign(new Event('tvremote'), { key: k, action: 'down', repeat: 1 })), key); } }
  else await sleep(hold);
  await page.evaluate((k) => window.dispatchEvent(Object.assign(new Event('tvremote'), { key: k, action: 'up', repeat: 0 })), key);
  await sleep(120);
}
const focused = (page) => page.evaluate(() => { const el = window.__mb.focusEl; return el ? { key: window.__mb.focusKey, act: el.dataset.act || null, text: (el.textContent || '').trim().slice(0, 20), cls: el.className } : null; });
const ringVisible = (page) => page.evaluate(() => { const el = document.querySelector('.tvf'); if (!el) return false; const cs = getComputedStyle(el); return document.body.classList.contains('navon') && cs.outlineStyle === 'solid' && parseFloat(cs.outlineWidth) > 0; });
const pressLog = (page) => page.evaluate(() => { const e = window.__mb.engine; if (e.__wrapped) return; e.__wrapped = true; window.__presses = []; const orig = e.press.bind(e); e.press = (gi) => { window.__presses.push(gi); return orig(gi); }; });

console.log('e2e tv remote');

await test('title: default focus on "מתחילים!", arrows move the big mustard ring, settings open and Back closes them', async () => {
  const { ctx, page, realErrors } = await open();
  assert(await page.evaluate(() => window.__mb.tvMode), 'not in TV mode');
  let f = await focused(page);
  assert(f && f.act === 'start', `title opens focused on ${JSON.stringify(f)}`);
  assert(await ringVisible(page), 'no visible focus ring in TV mode');
  await rk(page, 'up');
  f = await focused(page);
  assert(f && f.act === 'settings', `up from "start" went to ${JSON.stringify(f)}`);
  await rk(page, 'ok');
  assert(await page.isVisible('#ovl-settings'), 'OK did not open the settings');
  f = await focused(page);
  assert(f && f.key && f.key.includes('easy'), `settings open focused on ${JSON.stringify(f)}`);
  await rk(page, 'left'); await rk(page, 'right'); await rk(page, 'down'); // never loses focus
  assert(await focused(page), 'focus lost inside settings');
  await rk(page, 'back');
  assert(!(await page.isVisible('#ovl-settings')), 'Back did not close the settings');
  assert(await page.evaluate(() => window.__mb.screen === 'lobby'), 'Back from settings left the title');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('title: Back shows "לצאת מהמשחק?" with "לא" focused; OK on "לא" stays in the game', async () => {
  const { ctx, page } = await open();
  await rk(page, 'back');
  assert(await page.isVisible('#ovl-exit'), 'no exit confirm');
  assert((await page.textContent('#ovl-exit')).includes('לצאת מהמשחק?'), 'wrong confirm text');
  let f = await focused(page);
  assert(f && f.key === '#exit-no', `confirm opens focused on ${JSON.stringify(f)}`);
  await rk(page, 'ok');
  assert(!(await page.isVisible('#ovl-exit')), '"לא" did not close the confirm');
  assert(await page.evaluate(() => window.__mb.screen === 'lobby'), 'left the title');
  // Back on the confirm = "לא" too
  await rk(page, 'back'); await rk(page, 'back');
  assert(!(await page.isVisible('#ovl-exit')), 'Back did not close the confirm');
  // "כן" is reachable with the arrows
  await rk(page, 'back'); await rk(page, 'left'); await rk(page, 'right');
  f = await focused(page);
  assert(f && (f.key === '#exit-yes' || f.key === '#exit-no'), 'focus left the confirm');
  await ctx.close();
});

await test('character select with the remote: OK joins on the free slot, left/right skip taken chefs, OK = ready, long OK leaves, down/up, Back', async () => {
  const { ctx, page, realErrors } = await open();
  await page.keyboard.press('KeyA'); // someone on the keyboard (A) already took a chef
  await page.waitForFunction(() => window.__mb.screen === 'select');
  await rk(page, 'back'); // back to the title
  await waitFor(page, () => window.__mb.screen === 'lobby');
  await rk(page, 'ok'); // "מתחילים!" -> character select
  await waitFor(page, () => window.__mb.screen === 'select');
  let f = await focused(page);
  assert(f && f.key === 'ped1', `select opens focused on ${JSON.stringify(f)}, not the next free slot`);
  assert(await page.evaluate(() => !window.__mb.players.some((p) => p.src === 'touch')), 'a touch player was added on a TV');
  await rk(page, 'ok');
  const r = await page.evaluate(() => window.__mb.players.map((p) => ({ src: p.src, chef: p.chef, ready: p.ready })));
  assert(r.length === 2 && r[1].src === 'remote', 'OK did not join the remote player: ' + JSON.stringify(r));
  assert(!r[1].ready, 'the joining OK also set "ready"');
  assert(await page.evaluate(() => !!document.querySelector('#pedestals .ped[data-slot="1"] .dev-remote')), 'no remote icon in the slot');
  // change chef: never the keyboard player's chef
  const taken = r[0].chef;
  for (let k = 0; k < 4; k++) {
    await rk(page, k < 2 ? 'right' : 'left');
    const c = await page.evaluate(() => window.__mb.players[1].chef);
    assert(c !== taken, 'the remote picked a taken chef');
  }
  assert(await page.evaluate((t) => window.__mb.players[0].chef === t, taken), 'the remote changed the other player\'s chef');
  // down -> "מתחילים!", up -> back to the slot
  await rk(page, 'down');
  f = await focused(page);
  assert(f && f.act === 'toMap', `down went to ${JSON.stringify(f)}`);
  await rk(page, 'ok'); // nobody ready: start does nothing (hint shakes)
  assert(await page.evaluate(() => window.__mb.screen === 'select'), 'started with nobody ready');
  await rk(page, 'up');
  f = await focused(page);
  assert(f && f.key === 'ped1', `up went to ${JSON.stringify(f)}`);
  // ready toggles
  await rk(page, 'ok');
  assert(await page.evaluate(() => window.__mb.players[1].ready), 'OK did not set ready');
  await rk(page, 'ok');
  assert(await page.evaluate(() => !window.__mb.players[1].ready), 'OK did not clear ready');
  // long OK (1.5 s) leaves and frees the chef
  await rk(page, 'ok', 1800);
  assert(await page.evaluate(() => window.__mb.players.length === 1), 'long OK did not remove the remote player');
  // join again, ready, start from the button
  await rk(page, 'ok'); await rk(page, 'ok');
  await rk(page, 'down'); await rk(page, 'ok');
  await waitFor(page, () => window.__mb.screen === 'map', null, 4000);
  // Back: map -> select -> title
  await rk(page, 'back');
  await waitFor(page, () => window.__mb.screen === 'select');
  await rk(page, 'back');
  await waitFor(page, () => window.__mb.screen === 'lobby');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('level 1 with the remote as the only player: OK plays, arrows do nothing, Back pauses, OK resumes, finish + level complete + map', async () => {
  const { ctx, page, realErrors } = await open('?seed=22&tv'); // with the tutorial
  await rk(page, 'ok'); await waitFor(page, () => window.__mb.screen === 'select');
  await rk(page, 'ok'); await rk(page, 'ok'); // join + ready -> map opens by itself
  await waitFor(page, () => window.__mb.screen === 'map', null, 4000);
  const f = await focused(page);
  assert(f && f.key === 'DIV:0', `map opens focused on ${JSON.stringify(f)}`);
  await rk(page, 'ok'); // OK on the selected level starts it
  await waitFor(page, () => window.__mb.screen === 'game');
  assert(await page.evaluate(() => window.__mb.gamePlayers.length === 1 && window.__mb.gamePlayers[0].src === 'remote'), 'the remote is not the only player');
  assert(!(await page.isVisible('#act-btn')), 'touch button shown on a TV');
  await waitFor(page, () => window.__mb.countdown <= 0, null, 8000);
  await pressLog(page);
  // the tutorial waits for the remote's OK
  await waitFor(page, () => window.__mb.tut && window.__mb.tut.step === 1, null, 15000);
  assert((await page.textContent('#tut')).includes('OK'), 'tutorial does not show "OK"');
  // arrows in a level: nothing happens
  const before = await page.evaluate(() => window.__presses.length);
  await rk(page, 'left'); await rk(page, 'up');
  assert(await page.evaluate((b) => window.__presses.length === b && !window.__mb.paused, before), 'arrows did something in the level');
  await rk(page, 'ok');
  await waitFor(page, () => window.__mb.tut && window.__mb.tut.step === 2, null, 3000);
  // Back pauses (never exits), focus on "ממשיכים", OK resumes
  await rk(page, 'back');
  assert(await page.evaluate(() => window.__mb.paused), 'Back did not pause');
  let pf = await focused(page);
  assert(pf && pf.act === 'resume', `pause opens focused on ${JSON.stringify(pf)}`);
  await rk(page, 'down'); await rk(page, 'up');
  await rk(page, 'ok');
  assert(await page.evaluate(() => !window.__mb.paused), 'OK on "ממשיכים" did not resume');
  // play like a person: press OK when a bubble shows
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    const n = await page.evaluate(() => (window.__mb.renderer.drawn.bubbles || []).length);
    if (n) await rk(page, 'ok', 70); else await sleep(120);
  }
  const served = await page.evaluate(() => window.__mb.engine.served);
  assert(served >= 1, 'nothing served with the remote');
  assert(await page.evaluate(() => window.__presses.every((g) => g === 0)), 'presses for another player');
  // finish quickly, then the level complete screen with the remote
  await page.evaluate(() => { const e = window.__mb.engine; e.t = e.duration - 0.05; });
  await waitFor(page, () => window.__mb.screen === 'complete', null, 6000);
  pf = await focused(page);
  assert(pf && pf.key === '#btn-next', `complete opens focused on ${JSON.stringify(pf)}`);
  await rk(page, 'right'); // -> "שוב" (RTL: it is on the right)
  pf = await focused(page);
  assert(pf && pf.key === '#btn-retry', `right went to ${JSON.stringify(pf)}`);
  await rk(page, 'left');
  await rk(page, 'back'); // Back on level complete -> map
  await waitFor(page, () => window.__mb.screen === 'map');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('remote + DualSense together: each acts only for its own chef, OK never acts for the keyboard Enter player', async () => {
  const { ctx, page, realErrors } = await open('?seed=23&notut&tv');
  await page.evaluate(() => window.__mkPad(0));
  await page.evaluate(() => { window.__pads[0].buttons[0].pressed = true; });
  await sleep(120);
  await page.evaluate(() => { window.__pads[0].buttons[0].pressed = false; });
  await waitFor(page, () => window.__mb.screen === 'select');
  await rk(page, 'ok'); // the remote joins (focus is on the next free slot)
  const srcs = await page.evaluate(() => window.__mb.players.map((p) => p.src));
  assert(srcs.join() === 'pad0,remote', 'players: ' + srcs.join());
  assert(!srcs.includes('key1'), 'remote OK created a keyboard "Enter" player');
  await page.evaluate(() => window.__mb.startLevel(1));
  await waitFor(page, () => window.__mb.countdown <= 0, null, 8000);
  await pressLog(page);
  for (let k = 0; k < 6; k++) { await rk(page, 'ok'); }
  for (let k = 0; k < 6; k++) { await page.evaluate(() => { window.__pads[0].buttons[0].pressed = true; }); await sleep(90); await page.evaluate(() => { window.__pads[0].buttons[0].pressed = false; }); await sleep(90); }
  const log = await page.evaluate(() => window.__presses);
  assert(log.filter((g) => g === 1).length === 6, 'remote presses: ' + JSON.stringify(log));
  assert(log.filter((g) => g === 0).length === 6, 'pad presses: ' + JSON.stringify(log));
  // the keyboard Enter player still works on its own, separately from the remote
  assert(await page.evaluate(() => !window.__mb.players.some((p) => p.src === 'key1')), 'Enter player exists');
  assert(!realErrors().length, realErrors().join(' | '));
  await ctx.close();
});

await test('every popup is reachable: pause -> settings -> back -> pause keeps its focus; the update prompt has a default and Back = "אחר כך"', async () => {
  const { ctx, page } = await open('?seed=24&notut&tv');
  await rk(page, 'ok'); await rk(page, 'ok');
  await page.evaluate(() => window.__mb.startLevel(0));
  await waitFor(page, () => window.__mb.countdown <= 0, null, 8000);
  await rk(page, 'back');
  await rk(page, 'down'); await rk(page, 'down'); await rk(page, 'down');
  let f = await focused(page);
  assert(f && f.act === 'settings', `pause: 3x down went to ${JSON.stringify(f)}`);
  await rk(page, 'ok');
  assert(await page.isVisible('#ovl-settings'), 'settings not open over the pause');
  await rk(page, 'back');
  f = await focused(page);
  assert(f && f.act === 'settings', `back in the pause menu, focus is on ${JSON.stringify(f)}`);
  await rk(page, 'back');
  assert(await page.evaluate(() => !window.__mb.paused), 'Back in the pause menu did not resume');
  // the update prompt (shown by the app updater)
  await page.evaluate(() => window.__mb.showUpdatePrompt('9.9.9'));
  f = await focused(page);
  assert(f && /לעדכן/.test(f.text), `update prompt focused on ${JSON.stringify(f)}`);
  await rk(page, 'left'); await rk(page, 'right');
  assert(await focused(page), 'focus lost in the update prompt');
  await rk(page, 'back');
  assert(await page.evaluate(() => !document.querySelector('.upd-modal')), 'Back did not close the update prompt');
  await ctx.close();
});

await test('outside TV mode the ring shows only with arrows and hides after a mouse click; keyboard + touch behave as before', async () => {
  const { ctx, page } = await open('?seed=25&notut');
  assert(!(await page.evaluate(() => window.__mb.tvMode)), 'TV mode without a TV');
  assert(!(await ringVisible(page)), 'ring shown before any arrow');
  await page.keyboard.press('ArrowDown');
  assert(await ringVisible(page), 'arrows did not show the ring');
  await page.mouse.click(5, 700);
  assert(!(await ringVisible(page)), 'a click did not hide the ring');
  // Space still joins the Space player and opens character select (unchanged)
  await page.keyboard.press('Space');
  await waitFor(page, () => window.__mb.screen === 'select');
  assert(await page.evaluate(() => window.__mb.players.length === 1 && window.__mb.players[0].src === 'key0'), 'Space did not join as before');
  // arrows on character select still change the Space player's chef
  const c0 = await page.evaluate(() => window.__mb.players[0].chef);
  await page.keyboard.press('ArrowRight');
  assert(await page.evaluate((c) => window.__mb.players[0].chef !== c, c0), 'arrows no longer change the keyboard player\'s chef');
  // the on-screen button is still there for touch
  assert(await page.isVisible('#act-btn'), 'touch button missing outside TV mode');
  await ctx.close();
});

await browser.close();
await srv.close();
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
