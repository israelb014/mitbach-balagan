// Headless playtest: bots play every level with 1-4 players to make sure all levels
// are completable and the star thresholds are reachable.
import { Engine, starsFor } from '../src/game/engine.js';
import { LEVELS } from '../src/game/data.js';

const rate = Number(process.env.RATE || 2.5);      // presses per second per player
const reaction = Number(process.env.REACT || 0.5); // seconds before reacting
let ok = true;
for (let li = 0; li < LEVELS.length; li++) {
  const row = [];
  for (const easy of [true, false]) {
    for (let P = 1; P <= 4; P++) {
      const e = new Engine({ levelIndex: li, players: P, easy, seed: 1234 + li * 7 + P });
      const bots = Array.from({ length: P }, () => ({ seen: null, since: 0, last: -9 }));
      let guard = 0, burnt = 0;
      while (!e.finished && guard++ < 60 * 400) {
        e.update(1 / 60);
        for (const ev of e.events) if (ev.type === 'burnt') burnt++;
        e.events.length = 0;
        bots.forEach((b, p) => {
          const tg = e.targetFor(p);
          const key = tg && tg.prio >= 1 ? tg.station.i + ':' + (tg.station.item && tg.station.item.id) : null;
          if (key !== b.seen) { b.seen = key; b.since = e.t; }
          if (key && e.t - b.since >= reaction && e.t - b.last >= 1 / rate) { e.press(p); b.last = e.t; }
        });
      }
      const stars = starsFor(LEVELS[li], e.served);
      row.push(`${easy ? 'E' : 'N'}${P}:${e.served}${burnt ? '(b' + burnt + ')' : ''}`);
      if (e.served < LEVELS[li].stars[0]) ok = false;
    }
  }
  console.log(`L${li + 1}`, row.join(' '));
}
console.log(ok ? 'ALL LEVELS PLAYABLE' : 'SOME LEVEL TOO HARD');
process.exit(ok ? 0 : 1);
