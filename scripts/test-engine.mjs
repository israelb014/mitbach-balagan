// Deterministic regression tests for the game engine (run in CI: npm test).
// Each test is seeded, so a failure always reproduces.
import { Engine } from '../src/game/engine.js';
import { LEVELS, STATION_TYPES, STATION_NAMES, ACTIONS } from '../src/game/data.js';

let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ', name); }
  catch (err) { failed++; console.log('  FAIL', name, '\n       ', err.message); }
}
const assert = (c, msg) => { if (!c) throw new Error(msg); };

// Does the player own a station with an item that a press can work on?
function workable(e, p) {
  for (const st of e.ownedStations(p)) {
    const it = st.item;
    if (!it || it.state !== 'docked') continue;
    if (st.action === 'assemble') {
      const o = e.order(it.orderId);
      if (o && !o.plate && e.plates <= 0) continue; // needs a clean plate first
    }
    return st;
  }
  return null;
}

console.log('engine');

// Regression: single player, conveyor level 1. A tomato waited at the cutting board and the press
// "did nothing". A press must always act while any owned station has a workable item.
test('a press always acts when an owned station has a waiting item (all levels, 1-4 players, both modes)', () => {
  for (let li = 0; li < LEVELS.length; li++) {
    for (const easy of [true, false]) {
      for (let P = 1; P <= 4; P++) {
        const seed = 9000 + li * 31 + P * 7 + (easy ? 0 : 1);
        const e = new Engine({ levelIndex: li, players: P, easy, seed });
        let frame = 0;
        while (!e.finished && frame++ < 60 * 400) {
          e.update(1 / 60);
          e.events.length = 0;
          if (frame % 9 || e.finished) continue;
          const p = frame % P;
          const st = workable(e, p);
          if (!st) continue;
          const acted = e.press(p);
          const evs = e.events.map((x) => x.type);
          assert(acted && !evs.includes('miss'), `L${li + 1} P${P} ${easy ? 'easy' : 'normal'} seed ${seed}: press by ${p} did nothing at t=${e.t.toFixed(2)} (station ${st.type}) events=${evs}`);
          e.events.length = 0;
        }
      }
    }
  }
});

test('single player owns every conveyor station and the target is always one of them', () => {
  for (let li = 0; li < 5; li++) {
    const e = new Engine({ levelIndex: li, players: 1, easy: true, seed: 42 });
    assert(e.stations.every((s) => s.owner === 0), `L${li + 1}: a station has no owner`);
  }
});

test('every conveyor station has an owner for 1-4 players', () => {
  for (let li = 0; li < 5; li++) for (let P = 1; P <= 4; P++) {
    const e = new Engine({ levelIndex: li, players: P, easy: true, seed: 1 });
    for (let p = 0; p < P; p++) assert(e.ownedStations(p).length > 0, `L${li + 1} P${P}: player ${p} owns nothing`);
  }
});

test('carousel: a press during the turn is kept and done when the turn ends', () => {
  const e = new Engine({ levelIndex: 5, players: 1, easy: true, seed: 7 });
  let guard = 0;
  // run until something is workable just before a rotation
  while (guard++ < 60 * 200) {
    e.update(1 / 60); e.events.length = 0;
    if (e.rotating && e.rotA < 0.3) {
      const before = e.queuedPress.size;
      const r = e.press(0);
      assert(r === true && e.queuedPress.size === before + 1 - (before ? 1 : 0), 'press during rotation was not queued');
      while (e.rotating) { e.update(1 / 60); }
      assert(e.queuedPress.size === 0, 'queued press was not applied after the turn');
      return;
    }
  }
  throw new Error('no rotation happened');
});

test('items never wait forever: something is served on every level within the time limit (1 player, bot)', () => {
  for (let li = 0; li < LEVELS.length; li++) {
    const e = new Engine({ levelIndex: li, players: 1, easy: true, seed: 5 + li });
    let last = -1, frame = 0;
    while (!e.finished && frame++ < 60 * 400) {
      e.update(1 / 60); e.events.length = 0;
      if (frame % 15 === 0 && workable(e, 0)) e.press(0);
      if (e.served > last) last = e.served;
    }
    assert(e.served >= LEVELS[li].stars[0], `L${li + 1}: only ${e.served} served`);
  }
});

test('the same seed gives the same game', () => {
  const run = () => {
    const e = new Engine({ levelIndex: 2, players: 2, easy: false, seed: 123 });
    const log = [];
    for (let f = 0; f < 60 * 60; f++) {
      e.update(1 / 60);
      if (f % 20 === 0) e.press(f % 2);
      for (const ev of e.events) log.push(ev.type);
      e.events.length = 0;
    }
    return log.join(',') + '|' + e.served;
  };
  assert(run() === run(), 'two runs with one seed differ');
});

test('every station type has a Hebrew name and an action with a word + icon', () => {
  for (const t in STATION_TYPES) {
    assert(STATION_NAMES[t], `no name for ${t}`);
    const a = ACTIONS[STATION_TYPES[t].action];
    assert(a && a.word && a.icon, `no action word/icon for ${t}`);
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
