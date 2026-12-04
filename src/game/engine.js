// Pure game simulation. No DOM. Runs in the browser and in Node (scripts/sim.mjs).
import { LEVELS, RECIPES, STATION_TYPES, WORK } from './data.js';

export const WORLD_W = 1920;
export const WORLD_H = 1080;

// Conveyor (stadium-shaped loop). Items flow right -> left along the top straight.
export const BELT = { left: 150, right: 1770, top: 650, bottom: 960 };
BELT.r = (BELT.bottom - BELT.top) / 2;
BELT.S = BELT.right - BELT.left - 2 * BELT.r;
BELT.L = 2 * BELT.S + 2 * Math.PI * BELT.r;
BELT.cy = BELT.top + BELT.r;
BELT.cxL = BELT.left + BELT.r;
BELT.cxR = BELT.right - BELT.r;
BELT.spawnS = 2 * BELT.S + Math.PI * BELT.r + 0.35 * Math.PI * BELT.r;

export function beltPoint(s) {
  const { S, r, L, cy, cxL, cxR, top, bottom } = BELT;
  s = ((s % L) + L) % L;
  if (s < S) return { x: cxR - s, y: top, dir: Math.PI };
  s -= S;
  if (s < Math.PI * r) {
    const th = -Math.PI / 2 - s / r;
    return { x: cxL + r * Math.cos(th), y: cy + r * Math.sin(th), dir: th - Math.PI / 2 };
  }
  s -= Math.PI * r;
  if (s < S) return { x: cxL + s, y: bottom, dir: 0 };
  s -= S;
  const th = Math.PI / 2 - s / r;
  return { x: cxR + r * Math.cos(th), y: cy + r * Math.sin(th), dir: th - Math.PI / 2 };
}

// Carousel (round rotating kitchen), drawn as an ellipse in 3/4 view.
export const CAROUSEL = { cx: 960, cy: 640, rx: 560, ry: 290, K: 8, stationR: 0.74, chefR: 1.16 };
export const CAROUSEL_POS_SLOTS = [0, 3, 5, 6]; // right, left, top-left, top-right
export function slotAngle(f) {
  return (Math.PI / 8) + (Math.PI / 4) * f;
}
export function carouselPoint(angle, radius) {
  const { cx, cy, rx, ry } = CAROUSEL;
  return { x: cx + rx * radius * Math.cos(angle), y: cy + ry * radius * Math.sin(angle) };
}

const ROTATE_TIME = 0.9;
const BELT_SPEED = 150;
const GAP = 112;
const HOP_TIME = 0.55;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

export function starsFor(level, served) {
  let s = 0;
  for (const th of level.stars) if (served >= th) s++;
  return Math.max(1, s); // kids never "lose": at least one star
}

export class Engine {
  constructor({ levelIndex, players = 1, easy = true, seed = Date.now() }) {
    this.level = LEVELS[levelIndex];
    this.levelIndex = levelIndex;
    this.kind = this.level.kind;
    this.P = Math.max(1, Math.min(4, players));
    this.easy = easy;
    this.rand = mulberry32(seed >>> 0);
    this.t = 0;
    this.duration = this.level.duration * (easy ? 1.5 : 1);
    this.finished = false;
    this.served = 0;
    this.items = [];
    this.orders = [];
    this.spawnQ = [];
    this.pendingRelease = [];
    this.plateReturns = [];
    this.events = [];
    this.nextId = 1;
    this.nextOrderAt = 0.6;
    this.nextSpawn = 0.8;
    this.recipeBag = [];
    this.hasSink = this.level.stations.includes('sink');
    this.plates = this.hasSink ? 3 : Infinity;
    this.rotIndex = 0;
    this.rotT = 0;
    this.rotating = false;
    this.rotA = 0;
    this.rotateEvery = (this.level.rotateEvery || 6) * (easy ? 1.5 : 1);
    this.lastTick = -1;
    this.queuedPress = new Set();
    this.active = Array.from({ length: this.P }, () => true); // a player who left owns nothing
    this.buildStations();
  }

  // ---------- setup ----------
  buildStations() {
    let types = [...this.level.stations];
    if (this.kind === 'belt') {
      const dupOrder = ['board', 'assembly', 'stove', 'window'];
      let d = 0;
      while (types.length < this.P) {
        const ty = dupOrder[d++ % dupOrder.length];
        const at = types.indexOf(ty);
        if (at >= 0) types.splice(at + 1, 0, ty);
      }
    }
    this.stations = types.map((type, i) => ({
      i, type, action: STATION_TYPES[type].action,
      item: null, wait: null, work: 0, phase: null, heat: 0, readyT: 0, releasing: false,
      owner: 0, pulse: 0, lastAct: -10,
    }));
    const n = this.stations.length;
    if (this.kind === 'belt') {
      this.stations.forEach((st, i) => {
        st.s = ((i + 0.5) * BELT.S) / n;
        const p = beltPoint(st.s);
        st.x = p.x; st.y = BELT.top;
      });
    }
    this.assignOwners();
  }

  // Split the stations (belt) or chef positions (carousel) between the players still playing.
  assignOwners() {
    const act = this.active.map((on, p) => (on ? p : -1)).filter((p) => p >= 0);
    const A = Math.max(1, act.length);
    if (!act.length) act.push(0);
    if (this.kind === 'belt') {
      const n = this.stations.length;
      for (let g = 0; g < A; g++) {
        const a = Math.floor((g * n) / A), b = Math.floor(((g + 1) * n) / A);
        for (let i = a; i < b; i++) this.stations[i].owner = act[g];
      }
    } else {
      this.posOwner = CAROUSEL_POS_SLOTS.map((_, q) => act[q % A]);
    }
  }

  // A player leaves (or comes back) in the middle of a level: their stations pass to the others.
  setActive(p, on) {
    if (p < 0 || p >= this.P || this.active[p] === !!on) return;
    this.active[p] = !!on;
    if (!this.active.some(Boolean)) this.active[p] = true; // somebody must keep cooking
    this.queuedPress.delete(p);
    this.assignOwners();
    this.emit('owners', { player: p, active: this.active[p] });
  }

  // Which stations a player can act on right now.
  ownedStations(p) {
    if (!this.active[p]) return [];
    if (this.kind === 'belt') return this.stations.filter((s) => s.owner === p);
    if (this.rotating) return [];
    const K = this.stations.length;
    const out = [];
    CAROUSEL_POS_SLOTS.forEach((slot, q) => {
      if (this.posOwner[q] !== p) return;
      out.push(this.stations[(((slot - this.rotIndex) % K) + K) % K]);
    });
    return out;
  }

  // Station currently in front of carousel position q.
  stationAtPos(q) {
    const K = this.stations.length;
    return this.stations[(((CAROUSEL_POS_SLOTS[q] - this.rotIndex) % K) + K) % K];
  }

  inFront(st) {
    if (this.kind === 'belt') return true;
    if (this.rotating) return false;
    const K = this.stations.length;
    return CAROUSEL_POS_SLOTS.includes((st.i + this.rotIndex) % K);
  }

  rotationFloat() {
    return this.rotIndex + (this.rotating ? easeInOut(this.rotA) : 0);
  }

  stationPos(st) {
    if (this.kind === 'belt') return { x: st.x, y: st.y };
    return carouselPoint(slotAngle(st.i + this.rotationFloat()), CAROUSEL.stationR);
  }

  // ---------- helpers ----------
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  need(item) { return item.steps[item.si]; }
  order(id) { return this.orders.find((o) => o.id === id); }

  pickRecipe() {
    if (!this.recipeBag.length) {
      const bag = [...this.level.recipes, ...this.level.recipes];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rand() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      this.recipeBag = bag;
    }
    return this.recipeBag.pop();
  }

  newOrder() {
    const recipe = this.orders.length === 0 && this.served === 0 ? this.level.recipes[0] : this.pickRecipe();
    const def = RECIPES[recipe];
    const o = { id: this.nextId++, recipe, parts: [], plate: false, needed: def.ingredients.length, state: 'open', born: this.t };
    this.orders.push(o);
    for (const ing of def.ingredients) this.spawnQ.push(this.makeItem(ing.type, ing.steps, o.id));
    this.emit('order', { order: o });
  }

  makeItem(type, steps, orderId, recipe) {
    return { id: this.nextId++, type, steps: [...steps], si: 0, done: [], orderId, recipe, state: 'queue', s: 0, station: null, waitSince: 0, anim: 0, born: this.t };
  }

  // ---------- input ----------
  targetFor(p) {
    let best = null, bestPrio = -Infinity, bestTs = Infinity;
    for (const st of this.ownedStations(p)) {
      const it = st.item;
      if (!it || it.state !== 'docked' || st.releasing) continue;
      let prio = 2, ts = it.waitSince;
      if (st.action === 'cook' || st.action === 'bake') {
        if (st.phase === 'ready') { prio = 3; ts = it.waitSince - 1000; }
        else if (st.phase === 'heat') prio = 0;
      } else if (st.action === 'assemble') {
        const o = this.order(it.orderId);
        if (o && !o.plate && this.plates <= 0) prio = -1;
      }
      if (prio > bestPrio || (prio === bestPrio && ts < bestTs)) { best = st; bestPrio = prio; bestTs = ts; }
    }
    return best ? { station: best, prio: bestPrio } : null;
  }

  uiFor(p) {
    const tg = this.targetFor(p);
    if (tg && tg.prio >= 0) return { action: tg.station.action, active: tg.prio >= 1, station: tg.station.i };
    const own = this.ownedStations(p);
    const st = (tg && tg.station) || own[0];
    return { action: st ? st.action : 'cut', active: false, station: st ? st.i : -1 };
  }

  press(p) {
    if (this.finished) return false;
    // the carousel is mid-turn: remember the press and do it the moment it stops
    if (this.kind === 'carousel' && this.rotating) {
      this.queuedPress.add(p);
      return true;
    }
    const tg = this.targetFor(p);
    if (!tg || tg.prio < 0) {
      this.emit('miss', { player: p });
      return false;
    }
    return this.act(tg.station, p);
  }

  act(st, p) {
    const it = st.item;
    st.lastAct = this.t;
    st.pulse = 1;
    const ev = { player: p, station: st.i, action: st.action };
    switch (st.action) {
      case 'cut':
      case 'wash': {
        st.work++;
        const need = st.action === 'cut' ? WORK.cut : WORK.wash;
        this.emit('press', { ...ev, progress: st.work / need });
        if (st.work >= need) this.completeStep(st);
        return true;
      }
      case 'assemble': {
        const o = this.order(it.orderId);
        if (!o) { this.discard(st); return true; }
        if (!o.plate) {
          if (this.plates <= 0) { this.emit('noPlate', ev); return false; }
          this.plates--; o.plate = true;
        }
        o.parts.push(it.type);
        this.removeItem(it);
        this.clearStation(st);
        this.emit('press', { ...ev, progress: 1 });
        this.emit('assembled', { ...ev, order: o });
        if (o.parts.length >= o.needed) {
          o.state = 'travel';
          const dish = this.makeItem('dish', RECIPES[o.recipe].after, o.id, o.recipe);
          this.emit('dishReady', { ...ev, order: o });
          this.release(dish, st);
        }
        return true;
      }
      case 'serve': {
        const o = this.order(it.orderId);
        this.removeItem(it);
        this.clearStation(st);
        this.served++;
        if (o) this.orders = this.orders.filter((x) => x !== o);
        this.nextOrderAt = Math.max(this.nextOrderAt, this.t + 1.4);
        if (this.hasSink) this.plateReturns.push({ at: this.t + 2.2, station: st.i });
        this.emit('press', { ...ev, progress: 1 });
        this.emit('served', { ...ev, order: o, recipe: o ? o.recipe : it.recipe, total: this.served });
        return true;
      }
      case 'cook':
      case 'bake': {
        if (!st.phase) {
          st.phase = 'heat'; st.heat = 0;
          this.emit('press', { ...ev, progress: 0 });
          this.emit('heatStart', ev);
        } else if (st.phase === 'heat') {
          st.heat += WORK.stirBoost;
          this.emit('press', { ...ev, progress: st.heat / this.heatNeed(st), stir: true });
        } else if (st.phase === 'ready') {
          this.emit('press', { ...ev, progress: 1 });
          this.completeStep(st);
        }
        return true;
      }
    }
    return false;
  }

  heatNeed(st) { return st.action === 'bake' ? WORK.bakeTime : WORK.cookTime; }

  completeStep(st) {
    const it = st.item;
    it.done.push(st.action);
    it.si++;
    st.work = 0;
    this.emit('stepDone', { station: st.i, action: st.action, item: it });
    if (st.action === 'wash') {
      this.removeItem(it);
      this.clearStation(st);
      this.plates++;
      this.emit('washed', { station: st.i });
      return;
    }
    this.clearStation(st);
    this.release(it, st);
  }

  discard(st) {
    if (st.item) this.removeItem(st.item);
    this.clearStation(st);
  }

  // Empty a station's active slot and move the waiting item (if any) up.
  clearStation(st) {
    st.item = null; st.work = 0; st.phase = null; st.heat = 0; st.readyT = 0;
    if (st.wait) {
      const w = st.wait;
      st.wait = null;
      if (w.state === 'waiting') {
        st.item = w; w.state = 'docked'; w.waitSince = this.t; w.anim = 0;
      } else {
        st.item = w; // still hopping in; becomes docked on arrival
      }
    }
  }

  removeItem(it) {
    it.state = 'gone';
    this.items = this.items.filter((x) => x !== it);
  }

  // Put an item back into circulation from a station.
  release(it, st) {
    if (!this.items.includes(it)) this.items.push(it);
    if (this.kind === 'belt') {
      it.state = 'release';
      it.s = st.s;
      const p = beltPoint(st.s);
      it.rx = p.x; it.ry = BELT.top - 40;
      this.pendingRelease.push(it);
    } else {
      it.state = 'tray';
      it.fromStation = st.i;
      this.routeCarousel(it, st);
    }
  }

  // ---------- simulation ----------
  update(dt) {
    if (this.finished) return;
    dt = Math.min(dt, 0.1);
    this.t += dt;
    if (this.t >= this.duration) {
      this.finished = true;
      this.emit('end', { served: this.served, stars: starsFor(this.level, this.served) });
      return;
    }
    const left = this.duration - this.t;
    const sec = Math.ceil(left);
    if (sec !== this.lastTick && sec <= 10) this.emit('timerTick', { sec });
    this.lastTick = sec;

    // orders
    if (this.orders.length < this.level.maxOrders && this.t >= this.nextOrderAt) {
      this.newOrder();
      this.nextOrderAt = this.t + 3.5;
    }

    // heat / burning
    for (const st of this.stations) {
      st.pulse = Math.max(0, st.pulse - dt * 3);
      if (!st.item || st.item.state !== 'docked') continue;
      if (st.phase === 'heat') {
        st.heat += dt;
        if (st.heat >= this.heatNeed(st)) {
          st.phase = 'ready'; st.readyT = 0;
          st.item.waitSince = this.t;
          this.emit('ready', { station: st.i });
        }
      } else if (st.phase === 'ready') {
        if (this.kind === 'belt' || this.inFront(st)) st.readyT += dt;
        if (!this.easy && st.readyT > WORK.burnAfter) this.burn(st);
      }
    }

    // dirty plates coming back
    for (const pr of [...this.plateReturns]) {
      if (this.t >= pr.at) {
        this.plateReturns.splice(this.plateReturns.indexOf(pr), 1);
        const plate = this.makeItem('plate', ['wash']);
        this.release(plate, this.stations[pr.station]);
      }
    }

    if (this.kind === 'belt') this.updateBelt(dt);
    else this.updateCarousel(dt);

    for (const it of this.items) it.anim = Math.min(1, it.anim + dt * 4);
  }

  burn(st) {
    const it = st.item;
    this.emit('burnt', { station: st.i, item: it });
    this.removeItem(it);
    this.clearStation(st);
    const o = this.order(it.orderId);
    if (!o) return;
    if (it.type === 'dish') {
      // a burnt pizza: start this order over
      o.parts = []; o.state = 'open';
      if (o.plate) { o.plate = false; if (this.hasSink) this.plateReturns.push({ at: this.t + 1, station: st.i }); }
      for (const ing of RECIPES[o.recipe].ingredients) this.spawnQ.push(this.makeItem(ing.type, ing.steps, o.id));
    } else {
      const ing = RECIPES[o.recipe].ingredients.find((g) => g.type === it.type);
      this.spawnQ.push(this.makeItem(it.type, ing.steps, o.id));
    }
  }

  beltFree(s, gap = GAP) {
    for (const it of this.items) {
      if (it.state !== 'belt') continue;
      const d = Math.abs(((it.s - s + BELT.L / 2) % BELT.L + BELT.L) % BELT.L - BELT.L / 2);
      if (d < gap) return false;
    }
    return true;
  }

  updateBelt(dt) {
    const L = BELT.L;
    // releases waiting for a gap
    for (const it of [...this.pendingRelease]) {
      if (this.beltFree(it.s, GAP * 0.9)) {
        this.pendingRelease.splice(this.pendingRelease.indexOf(it), 1);
        it.state = 'belt';
        it.anim = 0;
      }
    }
    // spawn from the pantry
    if (this.spawnQ.length && this.t >= this.nextSpawn && this.beltFree(BELT.spawnS)) {
      const it = this.spawnQ.shift();
      it.state = 'belt'; it.s = BELT.spawnS; it.anim = 0;
      this.items.push(it);
      this.nextSpawn = this.t + 1.1;
      this.emit('spawn', { item: it });
    }
    const onBelt = this.items.filter((i) => i.state === 'belt').sort((a, b) => a.s - b.s);
    const n = onBelt.length;
    const moves = onBelt.map((it, k) => {
      let mv = BELT_SPEED * dt;
      if (n > 1) {
        const ahead = onBelt[(k + 1) % n];
        const dist = (((ahead.s - it.s) % L) + L) % L;
        mv = Math.min(mv, Math.max(0, dist - GAP));
      }
      return mv;
    });
    onBelt.forEach((it, k) => {
      const s0 = it.s, s1 = s0 + moves[k];
      it.s = s1 % L;
      // dock at a station that wants this item
      for (const st of this.stations) {
        if (st.item && st.wait) continue;
        if (st.action !== this.need(it)) continue;
        let ss = st.s;
        if (ss <= s0) ss += L;
        if (ss > s0 && ss <= s1) {
          it.station = st.i; it.s = st.s; it.anim = 0;
          if (!st.item) {
            it.state = 'docked'; it.waitSince = this.t;
            st.item = it; st.work = 0; st.phase = null;
          } else {
            it.state = 'waiting'; st.wait = it;
          }
          this.emit('dock', { station: st.i, item: it });
          break;
        }
      }
    });
  }

  updateCarousel(dt) {
    // rotation
    if (this.rotating) {
      this.rotA += dt / ROTATE_TIME;
      if (this.rotA >= 1) {
        this.rotating = false; this.rotA = 0;
        this.rotIndex = (this.rotIndex + 1) % this.stations.length;
        this.rotT = 0;
        this.emit('rotateEnd');
        const q = [...this.queuedPress];
        this.queuedPress.clear();
        for (const p of q) this.press(p);
      }
    } else {
      this.rotT += dt;
      const left = this.rotateEvery - this.rotT;
      const c = Math.ceil(left);
      if (c !== this.lastRotCount && c <= 3 && c >= 1) this.emit('rotateCount', { n: c });
      this.lastRotCount = c;
      if (this.rotT >= this.rotateEvery) {
        this.rotating = true; this.rotA = 0;
        this.emit('rotateStart');
      }
    }
    // spawn from the pantry in the hub
    if (this.spawnQ.length && this.t >= this.nextSpawn) {
      const it = this.spawnQ[0];
      if (this.routeCarousel(it, null)) {
        this.spawnQ.shift();
        this.items.push(it);
        this.nextSpawn = this.t + 0.7;
        this.emit('spawn', { item: it });
      }
    }
    // retry items waiting on the hub tray
    for (const it of this.items) if (it.state === 'tray') this.routeCarousel(it, it.fromStation != null ? this.stations[it.fromStation] : null);
    // hops
    for (const it of this.items) {
      if (it.state !== 'hop') continue;
      it.hopT += dt / HOP_TIME;
      if (it.hopT >= 1) {
        const st = this.stations[it.station];
        it.state = st.item === it ? 'docked' : 'waiting';
        it.waitSince = this.t; it.anim = 0;
        this.emit('dock', { station: it.station, item: it });
      }
    }
  }

  // Send an item to a free carousel station that can do its next step.
  routeCarousel(it, fromSt) {
    const need = this.need(it);
    const K = this.stations.length;
    let best = null, bestD = Infinity;
    for (const st of this.stations) {
      if ((st.item && st.wait) || st.action !== need) continue;
      // steps until this station reaches any chef position
      let d = st.item ? 4 : 0;
      const slot = (st.i + this.rotIndex) % K;
      let dd = Infinity;
      for (const q of CAROUSEL_POS_SLOTS) dd = Math.min(dd, (((q - slot) % K) + K) % K);
      d += dd;
      if (d < bestD) { bestD = d; best = st; }
    }
    if (!best) {
      it.state = 'tray';
      return false;
    }
    const from = fromSt ? this.stationPos(fromSt) : { x: CAROUSEL.cx, y: CAROUSEL.cy - 30 };
    if (it.state === 'tray' && it.trayPos) Object.assign(from, it.trayPos);
    it.state = 'hop'; it.hopT = 0; it.station = best.i;
    it.from = from;
    if (!best.item) { best.item = it; best.work = 0; best.phase = null; }
    else best.wait = it;
    return true;
  }
}
