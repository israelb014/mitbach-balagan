// Full coverage matrix: levels 1-8 x 1-4 players x easy/normal = 64 runs, each played to the end
// by human-like bots through the real UI (title -> character select -> map -> level -> end screen).
//
//   WORKERS=3 OUT=matrix-out ONLY="L1P1E,L3P2N" node scripts/matrix.mjs     (needs: npm run build)
//
// The bots only use what a person sees: the action bubbles drawn on the screen (their chef's colour,
// the word, where it is), the glow and label of the on-screen button, and the phone's big button.
// They never read the game state. Input is real: keyboard events, a mocked Gamepad API, touch / mouse
// on the on-screen button, and real phone controller pages connected over PeerJS.
// Human timing: 400-1200 ms reaction, ~10% wrong presses, some slow players, and a 4-year-old profile
// that presses at random about half the time.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { serveDist, launch } from './lib/pw.mjs';

const OUT = process.env.OUT || 'matrix-out';
const WORKERS = Number(process.env.WORKERS || 3);
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const SEED = Number(process.env.SEED || 777);
mkdirSync(OUT, { recursive: true });

function rng(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IGNORE_NET = /peerjs|0\.peerjs\.com|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|WebSocket|net::|Failed to load resource|Lost connection to server|Could not connect to peer|socket|ice|negotiat/i;
const TYPES = ['key', 'pad', 'touch', 'phone'];
const KEYC = ['Space', 'Enter', 'KeyA', 'KeyL'];
const CHEF_COLORS = ['#e8483b', '#f2b318', '#3dbb7b', '#3c94dd'];

// ---------------------------------------------------------------- the 64 runs
const runs = [];
let idx = 0;
for (let P = 1; P <= 4; P++) {
  for (let level = 1; level <= 8; level++) {
    for (const easy of [true, false]) {
      const r = idx++;
      // rotate input types so every type appears in every player count
      const inputs = Array.from({ length: P }, (_, i) => TYPES[(r + i) % 4]);
      // profiles: mostly normal people, sometimes a slow one, and a 4-year-old in some multiplayer games
      const profiles = inputs.map((_, i) => (P > 1 && i === P - 1 && r % 3 === 0 ? 'kid4' : (r + i) % 5 === 2 ? 'slow' : 'normal'));
      runs.push({ id: `L${level}P${P}${easy ? 'E' : 'N'}`, level, P, easy, inputs, profiles, seed: SEED + r * 101 });
    }
  }
}
const todo = ONLY.length ? runs.filter((r) => ONLY.includes(r.id)) : runs;

const srv = await serveDist(4200);
const browser = await launch();
const t0 = Date.now();
console.log(`matrix: ${todo.length} runs, ${WORKERS} at a time, ${srv.url}`);

const INIT = () => {
  window.__pads = [null, null, null, null];
  navigator.getGamepads = () => window.__pads;
  window.__fps = 60; let n = 0, t0 = performance.now();
  const tick = (t) => { n++; if (t - t0 >= 1000) { window.__fps = (n * 1000) / (t - t0); n = 0; t0 = t; } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
};

async function addPhone(code, log) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => log.push('phone pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !IGNORE_NET.test(m.text())) log.push('phone error: ' + m.text()); });
  await page.goto(`${srv.url}controller.html?room=${code}`);
  await page.waitForFunction(() => document.querySelectorAll('.pick').length === 4, null, { timeout: 15000 });
  await page.waitForFunction(() => /מחובר/.test(document.querySelector('#room-status').textContent), null, { timeout: 25000 }).catch(() => {});
  const free = await page.$$eval('.pick', (bs) => bs.findIndex((b) => !b.classList.contains('taken')));
  if (free >= 0) await page.locator('.pick').nth(free).click();
  await page.click('#btn-join');
  await page.waitForSelector('#pad:not(.hidden)', { timeout: 25000 });
  return { ctx, page };
}

async function runOne(run) {
  const r = rng(run.seed);
  const log = [];
  const res = { ...run, completed: false, stars: 0, served: 0, seconds: 0, bugs: [], presses: 0, wrong: 0, minFps: 99 };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.on('console', (m) => log.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));
  const phones = [];
  const start = Date.now();
  try {
    // all levels unlocked, difficulty as planned, no tutorial (tested on its own)
    await page.goto(srv.url + `?seed=${run.seed}&notut`);
    await page.evaluate((easy) => localStorage.setItem('mb-save-v1', JSON.stringify({ stars: [1, 1, 1, 1, 1, 1, 1, 1], easy, sound: false, music: false, level: 0, tut: true })), run.easy);
    await page.reload();
    await page.waitForFunction(() => window.__mb && window.__mb.screen === 'lobby', null, { timeout: 20000 });
    // ---- join, in order, each with its own device (title -> character select on the first press)
    const players = [];
    let keyN = 0, padN = 0;
    for (const type of run.inputs) {
      if (type === 'phone') {
        await page.waitForFunction(() => document.querySelector('#net-status').classList.contains('online'), null, { timeout: 25000 });
        const code = (await page.textContent('#room-code')).trim();
        const ph = await addPhone(code, log);
        phones.push(ph);
        players.push({ type, ph });
        if ((await page.evaluate(() => window.__mb.screen)) === 'lobby') await page.click('#btn-start');
      } else if (type === 'key') {
        const code = KEYC[keyN++];
        await page.keyboard.press(code);
        players.push({ type, code });
      } else if (type === 'pad') {
        const i = padN++;
        await page.evaluate((i) => { window.__pads[i] = { index: i, id: 'bot pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; }, i);
        await sleep(100);
        players.push({ type, i });
        await padPress(page, i);
      } else {
        if ((await page.evaluate(() => window.__mb.screen)) === 'lobby') await page.click('#btn-start'); // a click = the touch device joins
        else await page.click('#act-btn');
        players.push({ type });
      }
      await page.waitForFunction((n) => window.__mb.players.length === n, players.length, { timeout: 15000 });
      await sleep(200);
    }
    // what each player sees as "my chef": read from their slot on the character-select screen
    const chefs = await page.evaluate(() => window.__mb.players.map((p) => p.chef));
    players.forEach((p, i) => { p.color = CHEF_COLORS[chefs[i]]; p.profile = run.profiles[i]; p.next = 0; p.seen = null; });
    // ---- everybody presses "ready" (the map opens when all are ready)
    for (const p of players) { await press(page, p); await sleep(150 + r() * 300); }
    await page.waitForFunction(() => window.__mb.screen === 'map', null, { timeout: 8000 });
    // ---- pick the level on the map with the mouse: tap the bubble to select it, tap again to start
    await page.click(`.bubble[data-level="${run.level - 1}"]`);
    await sleep(300);
    if ((await page.evaluate(() => window.__mb.screen)) === 'map') await page.click(`.bubble[data-level="${run.level - 1}"]`);
    await page.waitForFunction(() => window.__mb.screen === 'game', null, { timeout: 8000 });
    const order = await page.evaluate(() => window.__mb.gamePlayers.map((p) => p.src));
    if (order.length !== run.P) res.bugs.push(`only ${order.length} players in the level`);
    // ---- play the whole level like people
    let lastWd = 0, frozenSince = Date.now(), lastSig = '', lowFps = 0;
    while (true) {
      const view = await page.evaluate(() => {
        const m = window.__mb, rd = m.renderer;
        const b = document.querySelector('#act-btn');
        return {
          screen: m.screen, cd: m.countdown, paused: m.paused,
          bubbles: m.screen === 'game' && rd.drawn ? rd.drawn.bubbles : [],
          touchBtn: b && !b.classList.contains('hidden') ? { active: b.classList.contains('active'), word: b.querySelector('.ab-word').textContent } : null,
          banner: !document.querySelector('#banner').classList.contains('hidden'),
          fps: window.__fps,
        };
      });
      if (view.screen === 'complete') break;
      if (view.screen !== 'game') { res.bugs.push('left the level unexpectedly: ' + view.screen); break; }
      if (Date.now() - start > 8 * 60000) { res.bugs.push('level did not end within 8 minutes'); break; }
      const now = Date.now();
      if (view.cd <= 0 && !view.paused && !view.banner) {
        for (const p of players) {
          if (now < p.next) continue;
          // what this person sees: a bubble in their colour (or their phone / the touch button lighting up)
          let mine = view.bubbles.find((b) => b.color === p.color);
          if (p.type === 'phone') {
            const ph = await p.ph.page.evaluate(() => { const b = document.querySelector('#big-btn'); return { active: !b.classList.contains('idle'), word: document.querySelector('#bb-label').textContent }; }).catch(() => null);
            mine = ph && ph.active ? { word: ph.word, x: 0 } : (mine ? mine : null);
          } else if (p.type === 'touch' && view.touchBtn) {
            mine = view.touchBtn.active ? { word: view.touchBtn.word, x: mine ? mine.x : 0 } : null;
          }
          const sig = mine ? mine.word + '@' + mine.x : null;
          const fresh = sig !== p.seen;
          p.seen = sig;
          const prof = p.profile;
          if (prof === 'kid4' && r() < 0.5) {
            // presses at random, whatever is on the screen
            await press(page, p); res.presses++; if (!mine) res.wrong++;
            p.next = now + 200 + r() * 900;
            continue;
          }
          const react = prof === 'slow' ? [1100, 2600] : [400, 1200];
          if (mine) {
            if (fresh) { p.next = now + react[0] + r() * (react[1] - react[0]); continue; } // just noticed it
            await press(page, p); res.presses++;
            p.next = now + (prof === 'slow' ? 450 : 180) + r() * 320; // pressing again while it is still there
          } else {
            if (r() < 0.012) { await press(page, p); res.presses++; res.wrong++; } // an occasional wrong press
            p.next = now + 150 + r() * 250;
          }
        }
      }
      // watchdog (reads the game only to detect bugs, the bots never use it)
      if (now - lastWd > 1000) {
        lastWd = now;
        const wd = await page.evaluate(() => { const e = window.__mb.engine; return e ? { sig: JSON.stringify([e.served, e.rotIndex, e.items.map((i) => [i.id, i.state, Math.round(i.s || 0), i.si])]), t: e.t } : null; });
        if (wd) {
          if (wd.sig !== lastSig) { lastSig = wd.sig; frozenSince = now; }
          else if (now - frozenSince > 20000 && !res.bugs.some((b) => b.startsWith('frozen'))) res.bugs.push(`frozen: nothing moved for 20 s at t=${wd.t.toFixed(0)}`);
        }
        res.minFps = Math.min(res.minFps, Math.round(view.fps));
        if (view.fps < 30) lowFps++; else lowFps = 0;
        if (lowFps === 3) res.bugs.push(`fps under 30 for 3 s (${view.fps.toFixed(0)})`);
      }
      await sleep(40);
    }
    // ---- end screen
    if ((await page.evaluate(() => window.__mb.screen)) === 'complete') {
      await sleep(2400); // stars pop in one by one
      res.completed = true;
      res.stars = await page.$$eval('#big-stars .st.on', (n) => n.length);
      const line = await page.textContent('#served-line');
      res.served = Number((line.match(/\d+/) || [0])[0]);
      const st = await page.evaluate(() => JSON.parse(localStorage.getItem('mb-save-v1')).stars);
      if (st[run.level - 1] < res.stars) res.bugs.push('stars not saved');
      if (res.stars < 1) res.bugs.push('no stars on the end screen');
      await page.screenshot({ path: `${OUT}/${run.id}-end.png` });
    }
  } catch (err) {
    res.bugs.push('exception: ' + String(err.message || err).split('\n')[0]);
    await page.screenshot({ path: `${OUT}/${run.id}-error.png` }).catch(() => {});
  }
  res.seconds = Math.round((Date.now() - start) / 1000);
  const errs = log.filter((l) => /pageerror|^error:|phone error/.test(l) && !IGNORE_NET.test(l));
  if (errs.length) res.bugs.push('console: ' + [...new Set(errs)].slice(0, 3).join(' | ').slice(0, 300));
  if (res.bugs.length) writeFileSync(`${OUT}/${run.id}.log`, log.join('\n'));
  for (const ph of phones) await ph.ctx.close().catch(() => {});
  await ctx.close().catch(() => {});
  return res;
}

async function padPress(page, i) {
  await page.evaluate((i) => { window.__pads[i].buttons[0].pressed = true; }, i);
  await sleep(70);
  await page.evaluate((i) => { window.__pads[i].buttons[0].pressed = false; }, i);
  await sleep(90); // a real thumb never presses again within a frame of letting go
}
async function press(page, p) {
  if (p.type === 'key') await page.keyboard.press(p.code);
  else if (p.type === 'pad') await padPress(page, p.i);
  else if (p.type === 'touch') {
    const b = await page.locator('#act-btn').boundingBox();
    if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  } else {
    const b = await p.ph.page.locator('#big-btn').boundingBox();
    if (b) await p.ph.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  }
}

// ---------------------------------------------------------------- run them
const resultsFile = `${OUT}/results.json`;
const results = existsSync(resultsFile) && process.env.RESUME ? JSON.parse(readFileSync(resultsFile, 'utf8')) : [];
const queue = todo.filter((r) => !results.some((x) => x.id === r.id && x.completed && !x.bugs.length));
async function worker(w) {
  while (queue.length) {
    const run = queue.shift();
    console.log(`[w${w}] start ${run.id} [${run.inputs.join(',')}] ${run.profiles.join(',')}`);
    let res = await runOne(run);
    // a phone that could not reach the signalling server is the network, not the game: retry once
    if (!res.completed && res.bugs.some((b) => /peerjs|net-status|#pad|room-status|btn-join|\.pick/.test(b))) { console.log(`[w${w}] retry ${run.id} (network)`); res = await runOne(run); }
    const i = results.findIndex((x) => x.id === res.id);
    if (i >= 0) results[i] = res; else results.push(res);
    writeFileSync(resultsFile, JSON.stringify(results, null, 1));
    console.log(`[w${w}] done  ${res.id} ${res.completed ? 'OK' : 'NOT COMPLETED'} stars=${res.stars} served=${res.served} ${res.seconds}s presses=${res.presses} wrong=${res.wrong} fps>=${res.minFps} ${res.bugs.length ? 'BUGS: ' + res.bugs.join(' ; ') : ''}  (${results.length}/${runs.length}, ${((Date.now() - t0) / 60000).toFixed(1)} min)`);
  }
}
await Promise.all(Array.from({ length: WORKERS }, (_, w) => worker(w + 1)));
await browser.close();
await srv.close();
const bad = results.filter((x) => !x.completed || x.bugs.length);
console.log(`\nmatrix finished: ${results.length} runs, ${results.length - bad.length} green, ${bad.length} with problems`);
process.exit(bad.length ? 1 : 0);
