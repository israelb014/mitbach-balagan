// Monkey test: random input + smart bots + a watchdog, for MINUTES of wall-clock time.
//   MINUTES=40 OUT=monkey-out SEED=123 node scripts/monkey.mjs      (needs: npm run build)
// Each failure saves a screenshot, the console log and the scenario + seed to reproduce it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { serveDist, launch } from './lib/pw.mjs';

const MINUTES = Number(process.env.MINUTES || 40);
const OUT = process.env.OUT || 'monkey-out';
const MASTER = Number(process.env.SEED || Date.now() % 1e9);
const ONLY = process.env.ONLY || ''; // e.g. "bot" or "random"
const PHONES = process.env.PHONES !== '0';
mkdirSync(OUT, { recursive: true });

function rng(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const R = rng(MASTER);
const pick = (r, a) => a[Math.floor(r() * a.length)];
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const IGNORE_NET = /peerjs|0\.peerjs\.com|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|WebSocket|net::|Failed to load resource|Lost connection to server|Could not connect to peer|socket|ice|negotiat/i;

const DESKTOP = { width: 1920, height: 1080 };
const PHONE = { width: 390, height: 844 };
const PHONE_LAND = { width: 844, height: 390 };

// injected before any page script: fake gamepads + an FPS meter
const INIT = () => {
  window.__pads = [null, null, null, null];
  navigator.getGamepads = () => window.__pads;
  window.__fps = 60; let n = 0, t0 = performance.now();
  const tick = (t) => { n++; if (t - t0 >= 1000) { window.__fps = (n * 1000) / (t - t0); n = 0; t0 = t; } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
};
const fakePad = (i) => ({ index: i, id: 'Monkey pad ' + i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });

const failures = [];
const stats = { cycles: 0, scenarios: {}, served: 0, presses: 0, levels: new Set() };
const t0 = Date.now();
const timeLeft = () => MINUTES * 60000 - (Date.now() - t0);

const srv = await serveDist(4190);
let browser = await launch();
console.log(`monkey: ${MINUTES} min, master seed ${MASTER}, ${srv.url}`);

async function newHost(viewport, query, touch = false) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch && viewport.width < 900 });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  const log = [];
  page.on('console', (m) => log.push(`[${((Date.now() - t0) / 1000).toFixed(1)}] ${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => log.push(`[${((Date.now() - t0) / 1000).toFixed(1)}] pageerror: ${e.message}`));
  await page.goto(srv.url + query);
  await page.waitForFunction(() => window.__mb && window.__mb.screen === 'lobby', null, { timeout: 30000 });
  await page.evaluate(() => document.querySelector('#ovl-phone').classList.add('hidden'));
  return { ctx, page, log };
}
const hardErrors = (log) => log.filter((l) => /pageerror|error:/.test(l) && !IGNORE_NET.test(l));

async function fail(kind, detail, host, scen) {
  const id = String(failures.length + 1).padStart(2, '0');
  const base = `${OUT}/fail-${id}-${kind}`;
  try { await host.page.screenshot({ path: base + '.png' }); } catch {}
  const state = await host.page.evaluate(() => { try { const m = window.__mb, e = m.engine; return { screen: m.screen, paused: m.paused, seed: m.seed, tut: m.tut, t: e && e.t, served: e && e.served, stations: e && e.stations.map((s) => ({ type: s.type, owner: s.owner, item: s.item && { type: s.item.type, state: s.item.state, need: s.item.steps[s.item.si] }, wait: !!s.wait, phase: s.phase, work: s.work })), players: m.players.map((p) => ({ src: p.src, down: p.down, connected: p.connected })) }; } catch (err) { return String(err); } }).catch((e) => String(e));
  writeFileSync(base + '.json', JSON.stringify({ kind, detail, scenario: scen, masterSeed: MASTER, state }, null, 2));
  writeFileSync(base + '.log', host.log.join('\n'));
  failures.push({ kind, detail, scen, file: base });
  console.log(`  !! FAIL ${kind}: ${detail}  -> ${base}.*`);
}

// --------------------------------------------------------------------------- watchdog
// Runs every second while a level is on screen.
// strict (bots keep pressing): the kitchen itself must change; otherwise only the game clock must run.
function makeWatchdog(host, scen, strict = true) {
  let lastSig = null, sameFor = 0, lowFps = 0, errCount = 0;
  return async () => {
    const s = await host.page.evaluate((strict) => {
      const m = window.__mb, e = m.engine;
      const sig = e && !strict ? String(Math.floor(e.t)) : e ? JSON.stringify([e.served, e.rotIndex, e.items.map((i) => [i.id, i.state, Math.round(i.s || 0), i.si]), e.stations.map((x) => [x.work, x.phase, Math.round(x.heat * 2)])]) : '';
      return { screen: m.screen, paused: m.paused, frozen: !!(m.tut && m.tut.step === 1), cd: m.countdown, finished: e && e.finished, sig, fps: window.__fps, hidden: document.hidden };
    }, strict).catch(() => null);
    if (!s) return;
    const errs = hardErrors(host.log);
    if (errs.length > errCount) { await fail('console-error', errs.slice(errCount).join(' | ').slice(0, 400), host, scen); errCount = errs.length; }
    if (s.screen !== 'game' || s.paused || s.frozen || s.cd > 0 || s.finished) { sameFor = 0; lastSig = null; lowFps = 0; return; }
    if (s.sig === lastSig) sameFor++; else { sameFor = 0; lastSig = s.sig; }
    if (sameFor === 15) await fail('frozen-15s', 'no state change for 15 seconds during a level', host, scen);
    if (!s.hidden && s.fps < 30) lowFps++; else lowFps = 0;
    if (lowFps === 3) await fail('low-fps', `fps ${s.fps.toFixed(1)} for 3 seconds`, host, scen);
  };
}

// --------------------------------------------------------------------------- phone controllers
async function addPhone(host, code) {
  const ctx = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const log = [];
  page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') log.push('error: ' + m.text()); });
  await page.goto(`${srv.url}controller.html?room=${code}`);
  await page.waitForFunction(() => document.querySelectorAll('.pick').length === 4, null, { timeout: 15000 });
  await sleep(1500);
  const free = await page.$$eval('.pick', (bs) => bs.findIndex((b) => !b.classList.contains('taken')));
  if (free >= 0) await page.locator('.pick').nth(free).click();
  await page.click('#btn-join');
  await page.waitForSelector('#pad:not(.hidden)', { timeout: 20000 });
  return { ctx, page, log };
}
async function phonePress(ph) {
  const b = await ph.page.locator('#big-btn').boundingBox();
  if (!b) return;
  await ph.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}

// --------------------------------------------------------------------------- smart bot scenario
async function botScenario(r) {
  const level = Math.floor(r() * 8);
  const P = 1 + Math.floor(r() * 4);
  const easy = r() < 0.5;
  const viewport = r() < 0.75 ? DESKTOP : PHONE_LAND;
  const modes = ['button', 'key', 'pad', 'phone'];
  // player 0 often uses the host's on-screen button (the reported bug), the rest mix
  const inputs = Array.from({ length: P }, (_, i) => (i === 0 && r() < 0.5 ? 'button' : pick(r, PHONES ? modes.slice(1) : ['key', 'pad'])));
  const seed = Math.floor(r() * 1e9);
  const playFor = 25000 + Math.floor(r() * 35000);
  const scen = { type: 'bot', level: level + 1, P, easy, viewport, inputs, seed, playFor };
  console.log(`  bot   L${level + 1} P${P} ${easy ? 'קל' : 'רגיל'} ${viewport.width}x${viewport.height} [${inputs.join(',')}] seed=${seed}`);
  const host = await newHost(viewport, `?seed=${seed}${level === 0 && r() < 0.5 ? '' : '&notut'}`, viewport !== DESKTOP);
  const phones = [];
  try {
    await host.page.evaluate((easy) => { const s = JSON.parse(localStorage.getItem('mb-save-v1') || '{}'); s.easy = easy; s.stars = [3, 3, 3, 3, 3, 3, 3, 3]; localStorage.setItem('mb-save-v1', JSON.stringify(s)); }, easy);
    await host.page.reload();
    await host.page.waitForFunction(() => window.__mb && window.__mb.screen === 'lobby');
    await host.page.evaluate(() => document.querySelector('#ovl-phone').classList.add('hidden'));
    // join players in order, each with its own input
    const srcs = [];
    let keyN = 0, padN = 0;
    for (let i = 0; i < P; i++) {
      const m = inputs[i];
      if (m === 'phone') {
        const online = await host.page.waitForFunction(() => document.querySelector('#net-status').classList.contains('online'), null, { timeout: 15000 }).then(() => true).catch(() => false);
        const code = (await host.page.textContent('#room-code')).trim();
        const ph = online ? await addPhone(host, code).catch((e) => { console.log('    phone join failed:', e.message.split('\n')[0]); return null; }) : null;
        if (ph) { phones.push(ph); srcs.push({ mode: 'phone', ph }); continue; }
        inputs[i] = 'key';
      }
      if (inputs[i] === 'pad') {
        const idx = padN++;
        await host.page.evaluate((idx) => { window.__pads[idx] = { index: idx, id: 'Monkey pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; }, idx);
        await padTap(host, idx);
        srcs.push({ mode: 'pad', idx });
      } else if (inputs[i] === 'button') {
        // nobody joined yet: the real "start" button creates player 1 on the host (key0)
        await host.page.click('#btn-start');
        await host.page.evaluate(() => window.__mb.go('lobby'));
        keyN = Math.max(keyN, 1);
        srcs.push({ mode: 'button', src: 'key0' });
      } else {
        const KEYC = ['Space', 'Enter', 'KeyA', 'KeyL'];
        const code = KEYC[keyN];
        await host.page.keyboard.press(code);
        srcs.push({ mode: 'key', code, src: 'key' + keyN });
        keyN++;
      }
      await sleep(200);
    }
    const nPlayers = await host.page.evaluate(() => window.__mb.players.length);
    if (nPlayers !== P) console.log(`    note: ${nPlayers} players joined (wanted ${P})`);
    await host.page.evaluate((lv) => window.__mb.startLevel(lv), level);
    stats.levels.add(`L${level + 1}P${nPlayers}${easy ? 'E' : 'N'}`);
    const order = await host.page.evaluate(() => window.__mb.gamePlayers.map((p) => p.src));
    // players keep their join order, so srcs[i] drives gamePlayers[i] (phones have no fixed src here)
    const bySrc = (src) => srcs.find((s) => (s.src || (s.mode === 'pad' ? 'pad' + s.idx : null)) === src) || (src.startsWith('phone:') ? srcs[order.indexOf(src)] : null);
    const wd = makeWatchdog(host, scen);
    const waiting = order.map(() => ({ sig: null, since: 0, presses: 0, reported: false }));
    const start = Date.now();
    let nextWd = Date.now() + 1000, didDisconnect = false;
    while (Date.now() - start < playFor && timeLeft() > 0) {
      const st = await host.page.evaluate(() => {
        const m = window.__mb, e = m.engine;
        if (!e || m.screen !== 'game') return null;
        return { cd: m.countdown, paused: m.paused, finished: e.finished, served: e.served, t: e.t, tg: m.gamePlayers.map((_, p) => { const t = e.targetFor(p); return t ? { prio: t.prio, st: t.station.i, sig: [t.station.i, t.station.item && t.station.item.id, t.station.work, t.station.phase, t.station.item && t.station.item.si].join(':') } : null; }), phonesConnected: m.gamePlayers.map((p) => p.connected) };
      }).catch(() => null);
      if (!st) break;
      if (st.finished) break;
      if (st.cd <= 0 && !st.paused) {
        for (let gi = 0; gi < order.length; gi++) {
          const tg = st.tg[gi];
          const w = waiting[gi];
          const s = bySrc(order[gi]);
          if (!s) continue;
          if (!tg || tg.prio < 1) { w.sig = null; continue; }
          if (tg.sig !== w.sig) { w.sig = tg.sig; w.since = Date.now(); w.presses = 0; w.reported = false; }
          // phones: skip while the phone is reconnecting
          if (s.mode === 'phone' && !st.phonesConnected[gi]) { w.since = Date.now(); continue; }
          if (r() < 0.55) { await press(host, s); w.presses++; stats.presses++; }
          if (!w.reported && w.presses >= 3 && Date.now() - w.since > 5000) {
            w.reported = true;
            await fail('stuck-item', `player ${gi} (${s.mode}) pressed ${w.presses}x over 5s but station ${tg.st} did not change (${tg.sig})`, host, scen);
          }
        }
      }
      // phone disconnect / reconnect mid-level
      if (!didDisconnect && phones.length && Date.now() - start > playFor / 3) {
        didDisconnect = true;
        const ph = pick(r, phones);
        if (r() < 0.5) { console.log('    phone goes offline for 6s'); await ph.ctx.setOffline(true); await sleep(6000); await ph.ctx.setOffline(false); }
        else { console.log('    phone page reloads'); await ph.page.reload(); await ph.page.waitForSelector('#pad:not(.hidden)', { timeout: 25000 }).catch(async () => { await ph.page.click('#btn-join').catch(() => {}); }); }
      }
      if (Date.now() >= nextWd) { nextWd += 1000; await wd(); }
      await sleep(60 + r() * 120);
    }
    const served = await host.page.evaluate(() => (window.__mb.engine ? window.__mb.engine.served : 0)).catch(() => 0);
    stats.served += served;
    console.log(`    served ${served}`);
    // phone-side errors
    for (const ph of phones) { const errs = ph.log.filter((l) => !IGNORE_NET.test(l)); if (errs.length) await fail('phone-error', errs.join(' | ').slice(0, 400), host, scen); }
    const errs = hardErrors(host.log);
    if (errs.length) console.log('    errors:', errs.length);
  } catch (err) {
    await fail('exception', String(err.message || err).split('\n')[0], host, scen);
  } finally {
    for (const ph of phones) await ph.ctx.close().catch(() => {});
    await host.ctx.close().catch(() => {});
  }
}
async function padTap(host, idx) {
  await host.page.evaluate((idx) => { window.__pads[idx].buttons[0].pressed = true; }, idx);
  await sleep(70);
  await host.page.evaluate((idx) => { window.__pads[idx].buttons[0].pressed = false; }, idx);
  await sleep(40);
}
async function press(host, s) {
  if (s.mode === 'button') {
    const b = await host.page.locator('#act-btn').boundingBox();
    if (b) await host.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  } else if (s.mode === 'key') await host.page.keyboard.press(s.code);
  else if (s.mode === 'pad') await padTap(host, s.idx);
  else if (s.mode === 'phone') await phonePress(s.ph);
}

// --------------------------------------------------------------------------- random monkey scenario
async function randomScenario(r) {
  const viewport = pick(r, [DESKTOP, PHONE, PHONE_LAND, { width: 1280, height: 720 }]);
  const seed = Math.floor(r() * 1e9);
  const dur = 30000 + Math.floor(r() * 30000);
  const scen = { type: 'random', viewport, seed, dur };
  console.log(`  random ${viewport.width}x${viewport.height} seed=${seed} ${Math.round(dur / 1000)}s`);
  const host = await newHost(viewport, `?seed=${seed}`, viewport.width < 900);
  const wd = makeWatchdog(host, scen, false);
  const keys = ['Space', 'Enter', 'KeyA', 'KeyL', 'ArrowLeft', 'ArrowRight', 'Escape', 'Space', 'Space'];
  try {
    await host.page.evaluate(() => { const s = JSON.parse(localStorage.getItem('mb-save-v1') || '{}'); s.stars = [1, 2, 3, 1, 0, 0, 0, 0]; localStorage.setItem('mb-save-v1', JSON.stringify(s)); });
    const start = Date.now();
    let nextWd = Date.now() + 1000;
    while (Date.now() - start < dur && timeLeft() > 0) {
      const a = r();
      const vw = host.page.viewportSize();
      try {
      const x = Math.floor(r() * vw.width), y = Math.floor(r() * vw.height);
      if (a < 0.28) await host.page.mouse.click(x, y);
      else if (a < 0.36 && viewport.width < 900) await host.page.touchscreen.tap(x, y);
      else if (a < 0.58) await host.page.keyboard.press(pick(r, keys));
      else if (a < 0.62) { const k = pick(r, keys); await host.page.keyboard.down(k); await sleep(400 + r() * 1600); await host.page.keyboard.up(k); }
      else if (a < 0.65) { for (let i = 0; i < 25; i++) await host.page.keyboard.press('Space'); }
      else if (a < 0.67) { await host.page.mouse.move(x, y); await host.page.mouse.down(); await sleep(1200); await host.page.mouse.up(); }
      else if (a < 0.69) await host.page.setViewportSize(pick(r, [DESKTOP, PHONE, PHONE_LAND, { width: 1024, height: 768 }, { width: 700, height: 1000 }]));
      else if (a < 0.72) await host.page.evaluate(() => { window.dispatchEvent(new Event('blur')); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
      else if (a < 0.74) await host.page.evaluate(() => history.back());
      else if (a < 0.80) {
        // click a random visible button
        const btns = await host.page.$$('button:visible, [data-act]:visible, .bubble:visible, .ped:visible');
        if (btns.length) await pick(r, btns).click({ timeout: 1000 }).catch(() => {});
      } else if (a < 0.84) {
        // jump into a level, sometimes mid-menu
        await host.page.evaluate((lv) => window.__mb.startLevel(lv), Math.floor(r() * 4));
      } else if (a < 0.86) {
        await host.page.evaluate(() => { if (window.__mb.screen === 'game') window.__mb.setPaused(true); });
        await sleep(300);
        const b = await host.page.$$('#ovl-pause button:visible');
        if (b.length) await pick(r, b).click().catch(() => {});
      } else if (a < 0.90) {
        const idx = Math.floor(r() * 2);
        await host.page.evaluate((idx) => { if (!window.__pads[idx]) window.__pads[idx] = { index: idx, id: 'Monkey pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; const b = window.__pads[idx].buttons; const k = [0, 1, 2, 3, 9, 14, 15][Math.floor(Math.random() * 7)]; b[k].pressed = !b[k].pressed; }, idx);
      } else await sleep(200 + r() * 600);
      } catch (err) {
        // leaving the page (download link, back button) is allowed: we come back below
        if (!/context was destroyed|navigation|Target closed|detached/i.test(String(err.message))) throw err;
      }
      if (Date.now() >= nextWd) { nextWd += 1000; await wd().catch(() => {}); }
      // the page itself must stay alive
      if (!(await host.page.evaluate(() => !!window.__mb && location.pathname.indexOf('download') < 0).catch(() => false))) {
        await host.page.goto(srv.url + `?seed=${seed}`).catch(() => {});
        await host.page.waitForFunction(() => window.__mb && window.__mb.screen, null, { timeout: 20000 }).catch(async () => { await fail('page-dead', 'host page did not come back after navigation', host, scen); });
      }
      await sleep(20 + r() * 80);
    }
    // after the storm the game must still be playable: go to level 1 and press
    await host.page.setViewportSize(DESKTOP);
    await host.page.evaluate(() => { document.querySelectorAll('.overlay').forEach((o) => o.classList.add('hidden')); window.__mb.setPaused(false); window.__mb.startLevel(0); });
    await host.page.waitForFunction(() => { const m = window.__mb, e = m.engine; return m.countdown <= 0 && e && ((m.tut && m.tut.step === 1) || m.gamePlayers.some((_, gi) => { const t = e.targetFor(gi); return t && t.prio >= 1; })); }, null, { timeout: 30000 });
    // press as the player who owns what is waiting: the host button if that is the host's chef
    const owner = await host.page.evaluate(() => {
      const m = window.__mb, e = m.engine;
      if (m.tut && m.tut.step === 1) return m.tut.who;
      return m.gamePlayers.findIndex((_, gi) => { const t = e.targetFor(gi); return t && t.prio >= 1; });
    });
    const before = await host.page.evaluate(() => window.__mb.engine.events.length + window.__mb.engine.stations.reduce((a, s) => a + s.lastAct, 0));
    const isHost = await host.page.evaluate((gi) => { const m = window.__mb; const hp = m.gamePlayers.find((p) => p.src === 'key0') || m.gamePlayers[0]; return m.gamePlayers[gi] === hp; }, owner);
    if (isHost) {
      const b = await host.page.locator('#act-btn').boundingBox();
      await host.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    } else {
      await host.page.evaluate((gi) => { const src = window.__mb.gamePlayers[gi].src; window.__mb.inputDown(src); window.__mb.inputUp(src); }, owner);
    }
    await sleep(150);
    const after = await host.page.evaluate(() => window.__mb.engine.events.length + window.__mb.engine.stations.reduce((a, s) => a + s.lastAct, 0));
    if (after === before) await fail('unplayable-after-monkey', 'on-screen button press did nothing after random input', host, scen);
    const errs = hardErrors(host.log);
    if (errs.length) console.log('    errors:', errs.length);
  } catch (err) {
    await fail('exception', String(err.message || err).split('\n')[0], host, scen);
  } finally {
    await host.ctx.close().catch(() => {});
  }
}

// --------------------------------------------------------------------------- layout audit (overlaps that swallow clicks, text overflow)
async function layoutScenario() {
  for (const viewport of [DESKTOP, PHONE, PHONE_LAND]) {
    const host = await newHost(viewport, '?seed=1&notut', viewport !== DESKTOP);
    const scen = { type: 'layout', viewport };
    const audit = async (where) => {
      const issues = await host.page.evaluate(() => {
        const out = [];
        const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('.hidden'); };
        // with a modal open, only what is inside it has to be clickable
        const ovl = [...document.querySelectorAll('.overlay')].find((o) => !o.classList.contains('hidden'));
        const root = ovl || document;
        for (const el of root.querySelectorAll('button, [data-act], .bubble, .ped, #act-btn')) {
          if (!vis(el)) continue;
          const r = el.getBoundingClientRect();
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) { out.push(`off-screen: ${el.id || el.className || el.textContent.trim().slice(0, 20)}`); continue; }
          const hit = document.elementFromPoint(x, y);
          if (hit && !el.contains(hit) && !hit.contains(el)) out.push(`covered: "${(el.id || el.dataset.act || el.className || '').toString().slice(0, 30)}" by "${(hit.id || hit.className || hit.tagName).toString().slice(0, 30)}"`);
        }
        for (const el of document.querySelectorAll('.btn, .hint-pill, .tut-word, .ab-word, .nm, .tag, .scan, .room-label, .served-line div, .bravo, h2, .set-label')) {
          if (!vis(el)) continue;
          if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible') out.push(`text overflow: "${el.textContent.trim().slice(0, 24)}"`);
          const r = el.getBoundingClientRect();
          const st = document.querySelector('#stage').getBoundingClientRect();
          if (r.right > st.right + 2 || r.left < st.left - 2) out.push(`outside stage: "${el.textContent.trim().slice(0, 24)}"`);
        }
        return out;
      });
      if (issues.length) await fail('layout', `${viewport.width}x${viewport.height} ${where}: ${[...new Set(issues)].join('; ')}`, host, scen);
      await host.page.screenshot({ path: `${OUT}/layout-${viewport.width}x${viewport.height}-${where}.png` });
    };
    try {
      await audit('lobby');
      await host.page.click('#btn-start'); await sleep(700); await audit('select');
      await host.page.evaluate(() => window.__mb.act('toMap')); await sleep(700); await audit('map');
      await host.page.evaluate(() => window.__mb.act('settings')); await sleep(400); await audit('settings');
      await host.page.evaluate(() => window.__mb.act('closeSettings'));
      for (const lv of [0, 2, 5]) {
        await host.page.evaluate((lv) => window.__mb.startLevel(lv), lv);
        await host.page.waitForFunction(() => window.__mb.countdown <= 0, null, { timeout: 10000 });
        await sleep(3000); await audit('level' + (lv + 1));
      }
      await host.page.evaluate(() => window.__mb.setPaused(true)); await sleep(300); await audit('pause');
    } catch (err) {
      await fail('exception', String(err.message || err).split('\n')[0], host, scen);
    } finally { await host.ctx.close().catch(() => {}); }
  }
}

// --------------------------------------------------------------------------- main loop
if (!ONLY || ONLY === 'layout') { console.log('cycle 0: layout audit'); await layoutScenario(); }
while (timeLeft() > 20000) {
  stats.cycles++;
  const r = rng(Math.floor(R() * 1e9));
  const kind = ONLY && ONLY !== 'layout' ? ONLY : (R() < 0.65 ? 'bot' : 'random');
  stats.scenarios[kind] = (stats.scenarios[kind] || 0) + 1;
  const mins = ((Date.now() - t0) / 60000).toFixed(1);
  console.log(`cycle ${stats.cycles} (${mins} min)`);
  try {
    if (kind === 'bot') await botScenario(r); else await randomScenario(r);
  } catch (err) {
    console.log('  scenario crashed:', err.message);
    try { await browser.close(); } catch {}
    browser = await launch();
  }
}
await browser.close().catch(() => {});
await srv.close();
const summary = { masterSeed: MASTER, minutes: ((Date.now() - t0) / 60000).toFixed(1), cycles: stats.cycles, scenarios: stats.scenarios, combos: [...stats.levels].sort(), presses: stats.presses, served: stats.served, failures: failures.map((f) => ({ kind: f.kind, detail: f.detail, file: f.file })) };
writeFileSync(`${OUT}/summary.json`, JSON.stringify(summary, null, 2));
console.log('\nsummary', JSON.stringify({ ...summary, combos: summary.combos.length }, null, 1));
process.exit(failures.length ? 1 : 0);
