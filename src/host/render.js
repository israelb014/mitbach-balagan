// Canvas renderer for the two kitchens.
import { BELT, CAROUSEL, CAROUSEL_POS_SLOTS, beltPoint, carouselPoint, slotAngle, WORLD_W, WORLD_H } from '../game/engine.js';
import { CHEFS, WORK, RECIPES, ACTIONS, STATION_NAMES } from '../game/data.js';
import { FUR, EYES, SHOULDERS, OL } from '../common/chefs.js';
import { itemSpriteKey, PART_SPRITE, kitchenBG } from '../common/art.js';
import { sprites, rasterBG, paintedBG, chefArt, STATION_SURFACE } from './sprites.js';

// Which part of each painted kitchen (1344x756 picture pixels) fills the 16:9 screen.
// Belt: the wall/floor line lands just above the counters' feet. Carousel: the round rug sits centred under the carousel.
export const KITCHEN_VIEW = {
  belt: { name: 'kitchen_belt', x: 0, y: 186, w: 1344 },
  carousel: { name: 'kitchen_carousel', x: 124, y: 271, w: 1097 },
};

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

const ACTION_COLOR = { cut: '#e8483b', cook: '#f28c28', assemble: '#3dbb7b', bake: '#b8572b', serve: '#f2b318', wash: '#3c94dd' };

const PARTICLE_COLORS = {
  cut: ['#e8483b', '#7fd36b', '#ffe08a', '#fff'],
  wash: ['#bfe8ff', '#ffffff', '#8fd3ff'],
  cook: ['#ffb347', '#ffd23f', '#fff'],
  bake: ['#ffb347', '#ff7a3d', '#ffd23f'],
  assemble: ['#ffd23f', '#3dbb7b', '#fff', '#3c94dd'],
  serve: ['#ffd23f', '#fff6a8', '#ffffff'],
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.flyers = [];
    this.chefAnim = [];
    this.bg = {};
    this.time = 0;
    this.beltOffset = 0;
    this.pixelScale = 1;
    this.shake = 0;
    this.mouse = null; // world coords of the mouse, for station labels on hover
    this.hintFor = () => '';
  }

  async resize(cssW, cssH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(cssW / WORLD_W, cssH / WORLD_H) * dpr;
    this.pixelScale = Math.max(0.5, scale);
    this.canvas.width = Math.round(WORLD_W * this.pixelScale);
    this.canvas.height = Math.round(WORLD_H * this.pixelScale);
    const w = this.canvas.width, h = this.canvas.height;
    const bg = (kind) => paintedBG(KITCHEN_VIEW[kind].name, w, h, KITCHEN_VIEW[kind]).catch(() => rasterBG(kitchenBG(kind), w, h));
    const [a, b] = await Promise.all([bg('belt'), bg('carousel')]);
    this.bg = { belt: a, carousel: b };
  }

  setGame(engine, players) {
    this.e = engine;
    this.players = players; // [{chef, name}]
    this.particles = [];
    this.flyers = [];
    this.chefAnim = players.map(() => ({ act: null, actT: 1, cheer: 0, blink: 2 + Math.random() * 3, beam: null, phase: Math.random() * 6 }));
    this.helpers = new Map(); // order id -> players who worked on it (they cheer when it is served)
    this.squash = new Map(); // item id -> time of its last pickup / drop
    this.chefGoal = players.map(() => null);
    this.chefHop = players.map(() => null);
    this.chefCur = players.map((_, p) => this.homeSpot(p));
    this.levelT = -3.2; // the countdown runs first
    this.bubblePop = players.map(() => 0);
  }

  // ---------- positions ----------
  stationScale() {
    if (this.e.kind === 'belt') return Math.min(1, BELT.S / this.e.stations.length / 250);
    return 0.72;
  }

  stationAnchor(st) {
    // bottom-centre of the station sprite & where an item sits on it
    const sc = this.stationScale();
    if (this.e.kind === 'belt') {
      const bottom = BELT.top - 46;
      const top = bottom - 230 * sc;
      return { x: st.x, bottom, top, sc, itemY: top + this.surface(st) * sc };
    }
    const p = this.e.stationPos(st);
    const bottom = p.y + 52;
    const top = bottom - 230 * sc;
    return { x: p.x, bottom, top, sc, itemY: top + this.surface(st) * sc };
  }

  // where an item rests on a station picture (y inside its 240x230 box): on the work surface
  surface(st) {
    const y = STATION_SURFACE[st.type];
    return y == null ? 104 : y - 16;
  }

  // Where a chef stands when nothing is waiting for them.
  homeSpot(p) {
    const e = this.e;
    if (e.kind === 'belt') {
      const own = e.stations.filter((s) => s.owner === p);
      const sc = this.stationScale();
      const mid = own.reduce((a, s) => a + s.x, 0) / Math.max(1, own.length);
      // stand right behind the owned counter closest to the middle of the group
      const x = own.reduce((b, s) => (Math.abs(s.x - mid) < Math.abs(b - mid) ? s.x : b), own[0] ? own[0].x : mid);
      const top = BELT.top - 46 - 230 * sc;
      return { x, y: top + 112 * sc, sc: 0.95 };
    }
    return this.posSpot(Math.max(0, e.posOwner.indexOf(p)));
  }

  posSpot(q) {
    const ang = slotAngle(CAROUSEL_POS_SLOTS[q]);
    const pt = carouselPoint(ang, q >= 2 ? 1.04 : 1.1);
    return { x: pt.x, y: pt.y + (q >= 2 ? 30 : 60), sc: 0.9, q };
  }

  // Where a chef must stand to work on a station.
  stationSpot(p, st) {
    const e = this.e;
    if (e.kind === 'belt') {
      const sc = this.stationScale();
      const top = BELT.top - 46 - 230 * sc;
      return { x: st.x, y: top + 112 * sc, sc: 0.95 };
    }
    for (let q = 0; q < CAROUSEL_POS_SLOTS.length; q++) {
      if (e.posOwner[q] === p && e.stationAtPos(q) === st) return this.posSpot(q);
    }
    return null;
  }

  // The chef hops to the station whose item is waiting, so it is always clear where the button acts.
  updateChefs(dt) {
    const e = this.e;
    this.players.forEach((_, p) => {
      const tg = e.finished ? null : e.targetFor(p);
      let goal = tg && tg.prio >= 0 ? this.stationSpot(p, tg.station) : null;
      if (!goal) goal = this.chefGoal[p] || this.homeSpot(p);
      const prev = this.chefGoal[p];
      if (!prev || Math.hypot(prev.x - goal.x, prev.y - goal.y) > 4) {
        const from = { ...(this.chefCur[p] || goal) };
        const d = Math.hypot(from.x - goal.x, from.y - goal.y);
        this.chefHop[p] = d > 4 ? { from, t: 0, dur: Math.min(0.42, 0.2 + d / 4000) } : null;
        this.chefGoal[p] = goal;
      }
      const hop = this.chefHop[p];
      if (hop) {
        hop.t += dt / hop.dur;
        const k = clamp01(hop.t), ke = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        this.chefCur[p] = {
          x: lerp(hop.from.x, goal.x, ke), y: lerp(hop.from.y, goal.y, ke) - Math.sin(Math.PI * k) * 70,
          sc: lerp(hop.from.sc, goal.sc, ke), q: goal.q, hopping: k < 1,
        };
        if (k >= 1) this.chefHop[p] = null;
      } else {
        this.chefCur[p] = { ...goal };
      }
    });
  }

  chefSpot(p) {
    return (this.chefCur && this.chefCur[p]) || this.homeSpot(p);
  }

  // ---------- events -> effects ----------
  onEvent(ev) {
    const e = this.e;
    if (!e) return;
    const st = ev.station != null ? e.stations[ev.station] : null;
    const an = st ? this.stationAnchor(st) : null;
    switch (ev.type) {
      case 'press': {
        if (st && st.item && st.item.orderId != null) this.helped(st.item.orderId, ev.player);
        const ca = this.chefAnim[ev.player];
        if (ca) {
          ca.act = ev.action; ca.actT = 0;
          this.bubblePop[ev.player] = 1;
          const spot = this.chefSpot(ev.player);
          if (Math.abs(spot.x - an.x) > 60 || e.kind !== 'belt') ca.beam = { x: an.x, y: an.itemY, t: 0 };
        }
        const cols = PARTICLE_COLORS[ev.action] || PARTICLE_COLORS.serve;
        const n = ev.action === 'cut' ? 10 : 14;
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
          const sp = 220 + Math.random() * 380;
          this.particles.push({
            x: an.x + (Math.random() - 0.5) * 30, y: an.itemY,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: ev.action === 'wash' ? -60 : 900,
            life: 0.7 + Math.random() * 0.4, t: 0, size: 6 + Math.random() * 9,
            color: cols[i % cols.length], shape: ev.action === 'wash' ? 'bubble' : i % 3 === 0 ? 'star' : 'chunk', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
          });
        }
        this.particles.push({ x: an.x, y: an.itemY, life: 0.4, t: 0, shape: 'ring', size: 30, color: '#fff' });
        break;
      }
      case 'assembled':
        if (ev.order) this.helped(ev.order.id, ev.player);
        break;
      case 'dock': case 'spawn':
        if (ev.item) this.squash.set(ev.item.id, this.time);
        break;
      case 'stepDone':
        if (ev.item) this.squash.set(ev.item.id, this.time);
        break;
      case 'served': {
        const key = ev.recipe === 'pizza' ? 'dish_pizza' : 'dish_' + ev.recipe;
        this.flyers.push({ key, x0: an.x, y0: an.itemY, x1: 1720, y1: 70, t: 0, dur: 0.9, sparkle: true });
        this.sparkles(an.x, an.itemY, 14, 110);
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * TAU, sp = 200 + Math.random() * 500;
          this.particles.push({ x: an.x, y: an.itemY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 200, g: 700, life: 1.1, t: 0, size: 10 + Math.random() * 10, color: ['#ffd23f', '#e8483b', '#3dbb7b', '#3c94dd'][i % 4], shape: 'star', rot: 0, vr: 6 });
        }
        // the chefs who helped with this dish cheer (and whoever served it)
        const who = new Set(ev.order ? this.helpers.get(ev.order.id) || [] : []);
        if (ev.player != null) who.add(ev.player);
        who.forEach((p) => { const c = this.chefAnim[p]; if (c) c.cheer = Math.max(c.cheer, 1.1); });
        if (ev.order) this.helpers.delete(ev.order.id);
        break;
      }
      case 'burnt': {
        for (let i = 0; i < 12; i++) this.particles.push({ x: an.x + (Math.random() - 0.5) * 40, y: an.itemY, vx: (Math.random() - 0.5) * 60, vy: -80 - Math.random() * 80, g: -30, life: 1.6, t: 0, size: 18 + Math.random() * 16, color: '#6b6b6b', shape: 'smoke' });
        break;
      }
      case 'ready': {
        this.particles.push({ x: an.x, y: an.itemY, life: 0.6, t: 0, shape: 'ring', size: 50, color: '#fff6a8' });
        break;
      }
      case 'noPlate': {
        this.particles.push({ x: an.x, y: an.itemY - 60, life: 1.2, t: 0, shape: 'noplate', size: 1 });
        break;
      }
      case 'miss': {
        const ca = this.chefAnim[ev.player];
        if (ca && ca.actT >= 1) { ca.act = 'shrug'; ca.actT = 0; }
        break;
      }
      case 'rotateStart':
        this.shake = 0.25;
        break;
    }
  }

  helped(orderId, p) {
    if (p == null) return;
    let set = this.helpers.get(orderId);
    if (!set) this.helpers.set(orderId, (set = new Set()));
    set.add(p);
  }

  // twinkling four-point sparkles
  sparkles(x, y, n, spread) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, d = Math.random() * spread;
      this.particles.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7 - 20, vx: Math.cos(a) * 40, vy: -40 - Math.random() * 60, g: 0, life: 0.6 + Math.random() * 0.6, t: 0, size: 10 + Math.random() * 14, color: i % 3 ? '#fff6c8' : '#ffd23f', shape: 'sparkle', rot: Math.random(), vr: 2 });
    }
  }

  // ---------- main draw ----------
  draw(dt) {
    const e = this.e;
    const ctx = this.ctx;
    this.time += dt;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const bg = this.bg[e.kind];
    if (bg) ctx.drawImage(bg, 0, 0, this.canvas.width, this.canvas.height);
    else { ctx.fillStyle = '#fbe9cc'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    const k = this.pixelScale;
    let sx = 0, sy = 0;
    if (this.shake > 0) { this.shake -= dt; sx = (Math.random() - 0.5) * 6; sy = (Math.random() - 0.5) * 4; }
    ctx.setTransform(k, 0, 0, k, sx * k, sy * k);

    this.levelT += dt;
    // what is visible on screen this frame (read by the human-like test bots, never by the game)
    this.drawn = { bubbles: [] };
    this.updateChefs(dt);
    this.hover = this.hoverStation();
    for (const ca of this.chefAnim) {
      ca.actT = Math.min(1, ca.actT + dt / 0.32);
      ca.cheer = Math.max(0, ca.cheer - dt * 0.8);
      ca.blink -= dt;
      if (ca.blink < -0.13) ca.blink = 2 + Math.random() * 3.5;
      if (ca.beam) { ca.beam.t += dt / 0.35; if (ca.beam.t >= 1) ca.beam = null; }
    }

    if (e.kind === 'belt') this.drawBeltScene(dt);
    else this.drawCarouselScene(dt);

    this.drawArrows();
    this.drawBubbles();
    this.drawLabels();
    this.drawParticles(dt);
    this.drawFlyers(dt);
  }

  // ---------- belt ----------
  drawBeltScene(dt) {
    const e = this.e, ctx = this.ctx;
    if (!e.finished) this.beltOffset += 150 * dt;
    // pantry crate
    this.drawSprite('st_pantry', 1800, 1000, 0.9, 'bottom');
    // chefs behind counters
    this.players.forEach((pl, p) => { const s = this.chefSpot(p); this.drawChef(p, s.x, s.y, s.sc); });
    // stations + their items
    for (const st of e.stations) this.drawStation(st);
    // conveyor
    this.drawBelt();
    for (const it of e.items) {
      if (it.state === 'belt') {
        const p = beltPoint(it.s);
        const pop = it.anim < 1 ? 0.6 + 0.4 * easeOutBack(it.anim) : 1;
        this.drawItem(it, p.x, p.y - 6, 0.92 * pop);
      } else if (it.state === 'release') {
        this.drawItem(it, it.rx, it.ry, 0.92, 0.6 + 0.4 * Math.sin(this.time * 8));
      } else if (it.state === 'waiting') {
        const st = e.stations[it.station];
        const a = this.stationAnchor(st);
        this.drawItem(it, a.x + 78 * a.sc, BELT.top - 18, 0.62);
      }
    }
    this.drawIsland();
  }

  drawBelt() {
    const ctx = this.ctx;
    const { left, right, top, bottom, r, cxL, cxR, cy } = BELT;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(cxR, top);
      ctx.lineTo(cxL, top);
      ctx.arc(cxL, cy, r, -Math.PI / 2, Math.PI / 2, true);
      ctx.lineTo(cxR, bottom);
      ctx.arc(cxR, cy, r, Math.PI / 2, -Math.PI / 2, true);
      ctx.closePath();
    };
    ctx.save();
    ctx.lineJoin = 'round';
    // side / depth
    ctx.translate(0, 18);
    path(); ctx.strokeStyle = OL; ctx.lineWidth = 132; ctx.stroke();
    path(); ctx.strokeStyle = '#7b8496'; ctx.lineWidth = 120; ctx.stroke();
    ctx.translate(0, -18);
    path(); ctx.strokeStyle = OL; ctx.lineWidth = 132; ctx.stroke();
    path(); ctx.strokeStyle = '#cfd6e0'; ctx.lineWidth = 122; ctx.stroke();
    path(); ctx.strokeStyle = OL; ctx.lineWidth = 102; ctx.stroke();
    path(); ctx.strokeStyle = '#596173'; ctx.lineWidth = 96; ctx.stroke();
    // moving slats
    path();
    ctx.setLineDash([6, 30]);
    ctx.lineDashOffset = -this.beltOffset;
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 92; ctx.stroke();
    ctx.setLineDash([]);
    // rail highlight
    ctx.beginPath(); ctx.moveTo(cxR, top - 56); ctx.lineTo(cxL, top - 56);
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 4; ctx.stroke();
    // little direction chevrons on the top straight
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    const off = this.beltOffset % 160;
    for (let x = cxR - off; x > cxL; x -= 160) {
      ctx.beginPath(); ctx.moveTo(x - 14, top); ctx.lineTo(x + 6, top - 14); ctx.lineTo(x + 6, top + 14); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  drawIsland() {
    const e = this.e, ctx = this.ctx;
    const { cxL, cxR, top, bottom } = BELT;
    const y0 = top + 74, y1 = bottom - 74, h = y1 - y0;
    ctx.save();
    roundRect(ctx, cxL - 20, y0, cxR - cxL + 40, h, 40);
    ctx.fillStyle = '#fff4df'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
    roundRect(ctx, cxL, y0 + 14, cxR - cxL, h - 28, 28);
    ctx.fillStyle = '#f6e3c3'; ctx.fill();
    // serving mat for the dishes in progress
    roundRect(ctx, 960 - 420, y0 + 26, 840, h - 52, 30);
    ctx.fillStyle = '#bfeedd'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
    ctx.setLineDash([14, 12]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.9)';
    roundRect(ctx, 960 - 404, y0 + 40, 808, h - 80, 22); ctx.stroke(); ctx.setLineDash([]);
    // tablecloth checks at both ends
    for (const [x0, w] of [[cxL + 10, 300], [cxR - 310, 300]]) {
      roundRect(ctx, x0, y0 + 26, w, h - 52, 26); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
      ctx.save(); roundRect(ctx, x0, y0 + 26, w, h - 52, 26); ctx.clip();
      ctx.fillStyle = 'rgba(232,72,59,.55)';
      for (let i = 0; i < w; i += 40) ctx.fillRect(x0 + i, y0 + 26, 20, h);
      for (let j = 0; j < h; j += 40) ctx.fillRect(x0, y0 + 26 + j, w, 20);
      ctx.restore();
    }
    ctx.restore();
    const midY = (y0 + y1) / 2 + 8;
    this.drawDishes(960, midY, cxR - cxL - 320);
    this.drawPlateStack(cxR - 160, midY + 10);
  }

  drawDishes(cx, cy, width) {
    const e = this.e;
    const open = e.orders.filter((o) => o.state === 'open' && (o.plate || o.parts.length));
    const n = open.length;
    const gap = Math.min(220, width / Math.max(1, n));
    open.forEach((o, i) => {
      const x = cx + (i - (n - 1) / 2) * gap;
      this.drawSprite('plate', x, cy, 1.25);
      const parts = o.parts;
      parts.forEach((pt, j) => {
        const a = (j / Math.max(1, RECIPES[o.recipe].ingredients.length)) * TAU - Math.PI / 2;
        const px = x + Math.cos(a) * 22 * (parts.length > 1 ? 1 : 0);
        const py = cy - 12 + Math.sin(a) * 8 * (parts.length > 1 ? 1 : 0);
        this.drawSprite(PART_SPRITE[pt], px, py, 0.62);
      });
      // ghost of missing parts count
      const missing = o.needed - parts.length;
      for (let m = 0; m < missing; m++) {
        this.ctx.beginPath();
        this.ctx.arc(x - 18 + m * 18, cy + 34, 6, 0, TAU);
        this.ctx.fillStyle = 'rgba(59,36,22,.25)';
        this.ctx.fill();
      }
    });
  }

  drawPlateStack(x, y) {
    const e = this.e;
    if (!e.hasSink) return;
    const n = Math.max(0, Math.min(6, e.plates));
    for (let i = 0; i < n; i++) this.drawSprite('plate', x, y - i * 9, 0.95);
    if (n === 0) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.time * 6);
      ctx.beginPath(); ctx.ellipse(x, y + 4, 40, 16, 0, 0, TAU);
      ctx.setLineDash([8, 6]); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- carousel ----------
  drawCarouselScene() {
    const e = this.e, ctx = this.ctx;
    const { cx, cy, rx, ry } = CAROUSEL;
    const rot = e.rotationFloat();
    const ang = (Math.PI / 4) * rot;
    // chefs at the back (top positions) are drawn before the disk
    const spots = this.players.map((_, p) => this.chefSpot(p));
    // extra positions owned by a player (fewer than 4 players) get a coloured mat
    CAROUSEL_POS_SLOTS.forEach((slot, q) => {
      const pt = carouselPoint(slotAngle(slot), q >= 2 ? 1.04 : 1.1);
      const owner = e.posOwner[q];
      const pl = this.players[owner];
      if (!pl) return;
      ctx.save();
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y + (q >= 2 ? 30 : 60), 80, 26, 0, 0, TAU);
      ctx.fillStyle = CHEFS[pl.chef].color; ctx.globalAlpha = 0.85; ctx.fill();
      ctx.globalAlpha = 1; ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
      ctx.restore();
    });
    spots.forEach((s, p) => { if (s.y < cy) this.drawChef(p, s.x, s.y, s.sc); });

    // disk body
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, cy + 44, rx + 6, ry + 6, 0, 0, TAU); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, cy + 36, rx, ry, 0, 0, Math.PI); ctx.lineTo(cx - rx, cy); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0, true); ctx.closePath();
    ctx.fillStyle = '#b86f38'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = OL; ctx.stroke();
    // side bolts moving with rotation
    for (let i = 0; i < 16; i++) {
      const a = ang + (i / 16) * TAU;
      if (Math.sin(a) < 0.05) continue;
      ctx.beginPath(); ctx.arc(cx + rx * Math.cos(a), cy + 18 + ry * Math.sin(a), 6, 0, TAU);
      ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.lineWidth = 3; ctx.stroke();
    }
    // top
    ctx.translate(cx, cy); ctx.scale(1, ry / rx);
    ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fillStyle = '#f0c48a'; ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a0 = ang + (i / 8) * TAU - Math.PI / 8 + Math.PI / 8;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, rx, a0, a0 + TAU / 8); ctx.closePath();
      ctx.fillStyle = i % 2 ? '#f3cf9b' : '#e9b878'; ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, rx - 26, 0, TAU); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.lineWidth = 7 * (rx / ry) * 0.6; ctx.strokeStyle = OL; ctx.stroke();
    ctx.restore();

    // highlight the spots in front of chefs
    CAROUSEL_POS_SLOTS.forEach((slot, q) => {
      const pt = carouselPoint(slotAngle(slot), CAROUSEL.stationR);
      const pl = this.players[e.posOwner[q]];
      ctx.save();
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 36, 118, 50, 0, 0, TAU);
      ctx.globalAlpha = e.rotating ? 0.25 : 0.55;
      ctx.fillStyle = pl ? CHEFS[pl.chef].color : '#fff'; ctx.fill();
      ctx.globalAlpha = 1; ctx.setLineDash([12, 10]); ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.restore();
    });

    // stations sorted back to front
    const order = [...e.stations].sort((a, b) => e.stationPos(a).y - e.stationPos(b).y);
    const hubDrawn = { v: false };
    for (const st of order) {
      if (!hubDrawn.v && e.stationPos(st).y > cy) { this.drawHub(); hubDrawn.v = true; }
      this.drawStation(st);
    }
    if (!hubDrawn.v) this.drawHub();
    // hopping items
    for (const it of e.items) {
      if (it.state !== 'hop') continue;
      const st = e.stations[it.station];
      const a = this.stationAnchor(st);
      const t = clamp01(it.hopT);
      const x = lerp(it.from.x, a.x, t);
      const y = lerp(it.from.y, a.itemY, t) - Math.sin(Math.PI * t) * 140;
      this.drawItem(it, x, y, 0.8);
    }
    spots.forEach((s, p) => { if (s.y >= cy) this.drawChef(p, s.x, s.y, s.sc); });
  }

  drawHub() {
    const e = this.e, ctx = this.ctx;
    const { cx, cy } = CAROUSEL;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx, cy + 22, 190, 92, 0, 0, TAU); ctx.fillStyle = '#d98c4a'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, cy, 190, 92, 0, 0, TAU); ctx.fillStyle = '#fff4df'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, cy, 160, 72, 0, 0, TAU); ctx.fillStyle = '#f6e3c3'; ctx.fill();
    ctx.restore();
    // plates & dishes
    this.drawPlateStack(cx - 130, cy + 6);
    this.drawDishes(cx + 10, cy + 30, 220);
    // items waiting on the tray
    const tray = e.items.filter((i) => i.state === 'tray');
    tray.forEach((it, i) => {
      it.trayPos = { x: cx + 120 + (i % 2) * 40, y: cy - 10 + Math.floor(i / 2) * 26 };
      this.drawItem(it, it.trayPos.x, it.trayPos.y, 0.55);
    });
    // rotation countdown sign
    const sx = cx, sy = cy - 120;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(sx, sy + 60); ctx.lineTo(sx, cy - 6); ctx.lineWidth = 14; ctx.strokeStyle = OL; ctx.stroke();
    ctx.lineWidth = 7; ctx.strokeStyle = '#9aa6b8'; ctx.stroke();
    const left = e.rotateEvery - e.rotT;
    const frac = e.rotating ? 1 : clamp01(e.rotT / e.rotateEvery);
    const urgent = !e.rotating && left <= 3;
    const pulse = urgent ? 1 + 0.08 * Math.sin(this.time * 18) : 1;
    ctx.translate(sx, sy); ctx.scale(pulse, pulse);
    ctx.beginPath(); ctx.arc(0, 0, 66, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = OL; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 50, 0, TAU); ctx.lineWidth = 18; ctx.strokeStyle = '#efe4d2'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 50, -Math.PI / 2, -Math.PI / 2 + frac * TAU); ctx.strokeStyle = urgent || e.rotating ? '#e8483b' : '#3dbb7b'; ctx.lineCap = 'round'; ctx.stroke();
    if (urgent) {
      ctx.fillStyle = OL; ctx.font = '900 54px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.ceil(left)), 0, 4);
    } else {
      // circular arrows icon
      ctx.rotate(e.rotating ? this.time * 8 : 0);
      ctx.lineWidth = 8; ctx.strokeStyle = OL; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, 22, -0.3, Math.PI - 0.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 22, Math.PI - 0.3, TAU - 0.6); ctx.stroke();
      for (const a of [Math.PI - 0.6, TAU - 0.6]) {
        const x = Math.cos(a) * 22, y = Math.sin(a) * 22;
        ctx.beginPath(); ctx.moveTo(x - 9, y - 4); ctx.lineTo(x, y); ctx.lineTo(x + 2, y - 11); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---------- stations & items ----------
  drawStation(st) {
    const e = this.e, ctx = this.ctx;
    const a = this.stationAnchor(st);
    const bump = 1 + 0.06 * st.pulse;
    // light pulse under stations that need a press
    this.drawSprite('st_' + st.type, a.x, a.bottom, a.sc * bump, 'bottom');
    // action badge on the front: what this station does, at a glance
    {
      const r = 30 * a.sc * bump, bx = a.x, by = a.bottom - (e.kind === 'belt' ? 50 : 46) * a.sc;
      ctx.beginPath(); ctx.arc(bx, by + 4 * a.sc, r + 5 * a.sc, 0, TAU); ctx.fillStyle = OL; ctx.fill();
      ctx.beginPath(); ctx.arc(bx, by, r + 2 * a.sc, 0, TAU); ctx.fillStyle = ACTION_COLOR[st.action]; ctx.fill();
      ctx.lineWidth = 4 * a.sc; ctx.strokeStyle = OL; ctx.stroke();
      const ic = sprites['ic_' + ACTIONS[st.action].icon];
      if (ic) ctx.drawImage(ic, bx - r * 0.82, by - r * 0.82, r * 1.64, r * 1.64);
    }
    const it = st.item;
    // heat glow
    if ((st.action === 'cook' || st.action === 'bake') && it && it.state === 'docked' && st.phase) {
      if (st.action === 'cook') {
        for (let i = 0; i < 5; i++) {
          const fx = a.x + (i - 2) * 18 * a.sc;
          const fh = (16 + 10 * Math.sin(this.time * 20 + i * 2)) * a.sc;
          ctx.beginPath(); ctx.moveTo(fx - 8 * a.sc, a.itemY + 22 * a.sc); ctx.quadraticCurveTo(fx, a.itemY + 22 * a.sc - fh * 2, fx + 8 * a.sc, a.itemY + 22 * a.sc);
          ctx.fillStyle = i % 2 ? '#ffb347' : '#ff7a3d'; ctx.fill();
        }
      } else {
        ctx.save();
        ctx.globalAlpha = 0.6 + 0.3 * Math.sin(this.time * 10);
        roundRect(ctx, a.x - 64 * a.sc, a.top + 140 * a.sc, 128 * a.sc, 50 * a.sc, 10 * a.sc);
        ctx.fillStyle = '#ff9a3d'; ctx.fill();
        ctx.restore();
      }
    }
    if (it && it.state === 'docked') {
      let y = a.itemY;
      let s = 0.95 * a.sc / (e.kind === 'belt' ? 1 : 0.85);
      const pop = it.anim < 1 ? easeOutBack(it.anim) : 1;
      y -= (1 - pop) * 40;
      if (st.action === 'cut' && st.work > 0) s *= 1 - 0.08 * st.pulse;
      if (st.action === 'bake' && st.phase === 'heat') {
        this.drawItem(it, a.x, a.top + 160 * a.sc, 0.55 * a.sc);
      } else {
        const wob = st.phase === 'heat' ? Math.sin(this.time * 14) * 2 : 0;
        this.drawItem(it, a.x + wob, y, s);
      }
      // steam
      if (st.phase === 'heat' && Math.random() < 0.25) this.particles.push({ x: a.x + (Math.random() - 0.5) * 40, y: y - 20, vx: (Math.random() - 0.5) * 20, vy: -60, g: -20, life: 1, t: 0, size: 10 + Math.random() * 8, color: '#ffffff', shape: 'smoke' });
      // progress ring
      let prog = null, col = '#3dbb7b';
      if (st.action === 'cut') prog = st.work / WORK.cut;
      else if (st.action === 'wash') prog = st.work / WORK.wash;
      else if (st.phase === 'heat') { prog = st.heat / e.heatNeed(st); col = '#ff9a3d'; }
      else if (st.phase === 'ready') { prog = 1; col = '#3dbb7b'; }
      if (prog !== null && (prog > 0 || st.phase)) this.drawRing(a.x + 70 * a.sc, y - 50 * a.sc, 26, prog, col, st.phase === 'ready');
      if (st.phase === 'ready' && !e.easy) {
        const left = 1 - st.readyT / WORK.burnAfter;
        if (left < 0.6) {
          ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.time * 20);
          this.drawRing(a.x + 70 * a.sc, y - 50 * a.sc, 34, left, '#e8483b', false, true);
          ctx.restore();
        }
      }
      // need-a-plate hint
      if (st.action === 'assemble') {
        const o = e.order(it.orderId);
        if (o && !o.plate && e.plates <= 0) {
          ctx.save(); ctx.globalAlpha = 0.6 + 0.4 * Math.sin(this.time * 6);
          this.drawSprite('plate', a.x + 60 * a.sc, y - 60, 0.55);
          ctx.lineWidth = 6; ctx.strokeStyle = '#e8483b';
          ctx.beginPath(); ctx.moveTo(a.x + 40 * a.sc, y - 80); ctx.lineTo(a.x + 80 * a.sc, y - 40); ctx.stroke();
          ctx.restore();
        }
      }
    }
    if (e.kind !== 'belt' && st.wait && st.wait.state === 'waiting') {
      this.drawItem(st.wait, a.x + 64 * a.sc, a.itemY + 20 * a.sc, 0.5);
    }
  }

  drawItem(it, x, y, s = 1, alpha = 1) {
    const key = itemSpriteKey(it);
    const ctx = this.ctx;
    if (alpha !== 1) { ctx.save(); ctx.globalAlpha = alpha; }
    // a small squash when it is picked up or put down
    let qx = 1, qy = 1;
    const t0 = this.squash && this.squash.get(it.id);
    if (t0 != null) {
      const k = (this.time - t0) / 0.32;
      if (k >= 1 || k < 0) this.squash.delete(it.id);
      else { const q = Math.sin(k * Math.PI * 2.2) * (1 - k) * 0.2; qx = 1 + q; qy = 1 - q; }
    }
    this.drawSprite(key, x, y + (1 - qy) * 30 * s, s, 'center', qx, qy);
    if (alpha !== 1) ctx.restore();
  }

  drawSprite(key, x, y, s = 1, anchor = 'center', qx = 1, qy = 1) {
    const img = sprites[key];
    if (!img) return;
    const w = img.width / 2, h = img.height / 2;
    const sx = s * qx, syy = s * qy;
    if (anchor === 'bottom') this.ctx.drawImage(img, x - (w * sx) / 2, y - h * syy, w * sx, h * syy);
    else this.ctx.drawImage(img, x - (w * sx) / 2, y - (h * syy) / 2, w * sx, h * syy);
  }

  drawRing(x, y, r, frac, color, done, thin) {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    if (!thin) {
      ctx.beginPath(); ctx.arc(x, y, r + 8, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r - 2, 0, TAU); ctx.lineWidth = 10; ctx.strokeStyle = '#efe4d2'; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x, y, r - 2, -Math.PI / 2, -Math.PI / 2 + clamp01(frac) * TAU);
    ctx.lineWidth = thin ? 6 : 10; ctx.strokeStyle = color; ctx.stroke();
    if (done) {
      ctx.lineWidth = 7; ctx.strokeStyle = '#3dbb7b';
      ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x - 2, y + 8); ctx.lineTo(x + 11, y - 8); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- chefs ----------
  drawChef(p, x, y, sc) {
    const ctx = this.ctx;
    const pl = this.players[p];
    if (!pl || (this.e && this.e.active && !this.e.active[p])) return; // left the level
    const id = pl.chef;
    const ca = this.chefAnim[p];
    const f = FUR[CHEFS[id].kind];
    const t = this.time + ca.phase;
    const at = ca.actT;
    const acting = at < 1;
    const s01 = acting ? Math.sin(Math.PI * at) : 0;
    let squashY = 1 + 0.025 * Math.sin(t * 3.2) - (acting ? 0.13 * s01 : 0);
    let squashX = 1 - 0.015 * Math.sin(t * 3.2) + (acting ? 0.09 * s01 : 0);
    let jump = 0;
    if (ca.cheer > 0) jump = Math.abs(Math.sin(t * 9)) * 26 * Math.min(1, ca.cheer * 2);
    if (this.e && this.e.finished) jump = Math.abs(Math.sin(t * 7)) * 30;
    const dim = pl.connected === false;

    const art = chefArt[id];
    let headTop = 272; // height of the name tag above the feet
    if (art && art.idle) {
      headTop = this.drawPaintedChef(ctx, p, art, x, y, sc, jump, t, dim, at, acting, ca);
    } else {
      this.drawVectorChef(ctx, id, f, ca, x, y, sc, jump, t, at, acting, squashX, squashY, dim);
    }

    // magic beam to a station that isn't right in front of the chef
    if (ca.beam) {
      const b = ca.beam, k = clamp01(b.t);
      const hx = x + 60 * sc, hy = y - 120 * sc;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i++) {
        const u = clamp01(k * 1.4 - i * 0.06);
        const px = lerp(hx, b.x, u), py = lerp(hy, b.y, u) - Math.sin(Math.PI * u) * 80;
        ctx.beginPath(); ctx.arc(px, py, 10 - i, 0, TAU);
        ctx.fillStyle = CHEFS[id].color; ctx.globalAlpha = (1 - k) * 0.9; ctx.fill();
      }
      ctx.restore();
    }
    // name tag
    ctx.save();
    ctx.font = '800 26px Rubik, sans-serif';
    const name = pl.name || CHEFS[id].name;
    const tw = ctx.measureText(name).width + 28;
    const ty = y - headTop * sc - jump * sc - 10;
    roundRect(ctx, x - tw / 2, ty - 20, tw, 38, 19);
    ctx.fillStyle = CHEFS[id].color; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    ctx.fillText(name, x, ty + 1);
    if (dim) {
      ctx.fillStyle = OL; ctx.font = '700 20px Rubik, sans-serif';
      ctx.fillText('מתחבר...', x, ty + 40);
    }
    ctx.restore();
  }

  // The painted chef: idle (breathing + sway), work for a moment after each press (with a squash),
  // cheer when a dish they helped with is served and when the level is done. Returns the height for the name tag.
  drawPaintedChef(ctx, p, art, x, y, sc, jump, t, dim, at, acting, ca) {
    const e = this.e;
    const cheering = (e && e.finished) || ca.cheer > 0;
    const working = !cheering && acting && ca.act && ca.act !== 'shrug';
    const pose = cheering && art.cheer ? 'cheer' : working && art.work ? 'work' : 'idle';
    const s01 = acting ? Math.sin(Math.PI * at) : 0;
    // breathing + a slow sway; a quick squash on every press
    let qy = 1 + 0.018 * Math.sin(t * 2.6);
    let qx = 1 - 0.012 * Math.sin(t * 2.6);
    if (acting) { qy -= 0.12 * s01; qx += 0.08 * s01; }
    let rot = Math.sin(t * 1.3) * 0.035;
    if (ca.act === 'shrug' && acting) rot += Math.sin(at * Math.PI * 4) * 0.08;
    if (cheering) rot = Math.sin(t * 8) * 0.06;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.beginPath(); ctx.ellipse(0, 0, 62, 14, 0, 0, TAU);
    ctx.fillStyle = 'rgba(40,20,10,.22)'; ctx.fill();
    if (dim) ctx.globalAlpha = 0.45;
    ctx.translate(0, -jump);
    ctx.rotate(rot);
    ctx.scale(qx, qy);
    const idle = art.idle;
    if (pose === 'work') {
      const w = art.work;
      const kind = CHEFS[this.players[p].chef].kind;
      if (kind === 'chick') {
        // the chick's work picture is a whole body: stand it on the feet
        ctx.drawImage(w.img, -w.w / 2, -w.h, w.w, w.h);
      } else {
        // leaning over the counter: the head stays where it was, the legs come from the idle picture
        const lean = 10 * s01;
        const legTop = w.h - 6;
        ctx.save();
        ctx.beginPath(); ctx.rect(-idle.w / 2 - 4, -idle.h + legTop, idle.w + 8, idle.h - legTop + 2); ctx.clip();
        ctx.drawImage(idle.img, -idle.w / 2, -idle.h, idle.w, idle.h);
        ctx.restore();
        ctx.drawImage(w.img, -w.w / 2, -idle.h + lean, w.w, w.h);
      }
    } else {
      const im = art[pose] || idle;
      ctx.drawImage(im.img, -im.w / 2, -im.h, im.w, im.h);
    }
    ctx.restore();
    return idle.h + 18;
  }

  // The old code-drawn chef (only used if the pictures could not be loaded).
  drawVectorChef(ctx, id, f, ca, x, y, sc, jump, t, at, acting, squashX, squashY, dim) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.beginPath(); ctx.ellipse(0, 0, 70, 16, 0, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fill();
    ctx.translate(-110, -252 - jump);
    if (dim) ctx.globalAlpha = 0.45;
    ctx.save();
    ctx.translate(110, 252); ctx.scale(squashX, squashY); ctx.translate(-110, -252);
    ctx.drawImage(sprites['body' + id], 0, 0, 220, 262);
    const headDy = (1 - squashY) * 150 + Math.sin(t * 3.2 + 1) * 1.5;
    ctx.save();
    ctx.translate(0, headDy * 0.6);
    const tilt = acting ? Math.sin(at * Math.PI * 2) * 0.05 : Math.sin(t * 1.3) * 0.025;
    ctx.translate(110, 150); ctx.rotate(tilt); ctx.translate(-110, -150);
    ctx.drawImage(sprites['head' + id], 0, 0, 220, 262);
    if (ca.blink < 0) {
      for (const [ex, ey] of EYES[CHEFS[id].kind]) {
        const frog = CHEFS[id].kind === 'frog';
        ctx.beginPath(); ctx.ellipse(ex, ey, frog ? 15 : 9, frog ? 15 : 11, 0, 0, TAU); ctx.fillStyle = f.fur; ctx.fill();
        ctx.beginPath(); ctx.moveTo(ex - 8, ey + 1); ctx.quadraticCurveTo(ex, ey + 6, ex + 8, ey + 1); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke();
      }
    }
    ctx.restore();
    const pose = this.armPose(ca, t);
    this.drawArm(0, pose[0], f, null);
    this.drawArm(1, pose[1], f, acting ? ca.act : null);
    ctx.restore();
    ctx.restore();
  }

  armPose(ca, t) {
    const idle = 0.28 + 0.05 * Math.sin(t * 3.2);
    let l = idle, r = idle;
    const at = ca.actT;
    if (at < 1) {
      switch (ca.act) {
        case 'cut': r = at < 0.35 ? lerp(idle, 2.5, at / 0.35) : lerp(2.5, 0.5, Math.min(1, (at - 0.35) / 0.25)); l = 0.9; break;
        case 'cook': case 'bake': r = 1.1 + 0.5 * Math.sin(at * TAU * 2); l = 0.6; break;
        case 'assemble': r = l = 0.4 + 1.0 * Math.sin(Math.PI * at); break;
        case 'serve': r = idle + 2.4 * Math.sin(Math.PI * at); break;
        case 'wash': r = 0.9 + 0.45 * Math.sin(at * TAU * 3); l = 0.7 + 0.3 * Math.sin(at * TAU * 3 + 1); break;
        case 'shrug': r = l = idle + 0.9 * Math.sin(Math.PI * at); break;
      }
    }
    if (ca.cheer > 0 || (this.e && this.e.finished)) { const w = 2.5 + 0.25 * Math.sin(t * 10); l = Math.max(l, w); r = Math.max(r, w); }
    return [l, r];
  }

  drawArm(side, a, f, tool) {
    const ctx = this.ctx;
    const [sx, sy] = SHOULDERS[side];
    const dir = side === 0 ? -1 : 1;
    const len = 44;
    const hx = sx + Math.sin(a) * len * dir, hy = sy + Math.cos(a) * len;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx, hy); ctx.lineWidth = 25; ctx.strokeStyle = OL; ctx.stroke();
    ctx.lineWidth = 15; ctx.strokeStyle = '#fffaf2'; ctx.stroke();
    if (tool) this.drawTool(tool, hx, hy, a * dir);
    ctx.beginPath(); ctx.arc(hx, hy, 12, 0, TAU); ctx.fillStyle = f.paw; ctx.fill(); ctx.lineWidth = 4.5; ctx.strokeStyle = OL; ctx.stroke();
  }

  drawTool(tool, x, y, a) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-a + Math.PI);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4; ctx.strokeStyle = OL;
    if (tool === 'cut') {
      ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(-6, -56); ctx.quadraticCurveTo(14, -40, 8, -4); ctx.closePath();
      ctx.fillStyle = '#e6edf5'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.rect(-7, -4, 14, 22); ctx.fillStyle = '#8b5a2b'; ctx.fill(); ctx.stroke();
    } else if (tool === 'cook' || tool === 'bake') {
      ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, -50); ctx.lineWidth = 12; ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#d98c4a'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -56, 12, 9, 0, 0, TAU); ctx.fillStyle = '#d98c4a'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
    } else if (tool === 'wash') {
      roundRect(ctx, -16, -30, 32, 22, 6); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- arrows ----------
  drawArrows() {
    const e = this.e, ctx = this.ctx;
    if (e.finished) return;
    const seen = new Set();
    this.players.forEach((pl, p) => {
      const tg = e.targetFor(p);
      if (!tg || tg.prio < 1) return;
      const st = tg.station;
      const a = this.stationAnchor(st);
      if (seen.has(st.i)) return;
      seen.add(st.i);
      const col = CHEFS[pl.chef].color;
      // light pulse
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pr = (this.time * 1.6) % 1;
      const g = ctx.createRadialGradient(a.x, a.itemY, 10, a.x, a.itemY, 130 * a.sc + 30);
      g.addColorStop(0, hexA(col, 0.55)); g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(a.x, a.itemY, 150 * a.sc + 20, 90 * a.sc + 14, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1 - pr;
      ctx.beginPath(); ctx.ellipse(a.x, a.itemY + 10, (60 + 90 * pr) * a.sc, (26 + 40 * pr) * a.sc, 0, 0, TAU);
      ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.restore();
    });
  }

  // ---------- action bubbles ----------
  // A big bubble per waiting station: action icon + Hebrew word + which key/button to press.
  drawBubbles() {
    const e = this.e, ctx = this.ctx;
    if (e.finished) return;
    const nBub = this.players.filter((_, p) => { const t = e.targetFor(p); return t && t.prio >= 1; }).length;
    this.players.forEach((pl, p) => {
      this.bubblePop[p] = Math.max(0, (this.bubblePop[p] || 0) - 0.06);
      const tg = e.targetFor(p);
      if (!tg || tg.prio < 1) return;
      const st = tg.station;
      const a = this.stationAnchor(st);
      const col = CHEFS[pl.chef].color;
      const act = ACTIONS[st.action];
      const hint = this.hintFor(p) || '';
      // layout (RTL): [icon] [word] [key chip]
      // bubbles shrink to one station's width only when several players have one (so they never overlap)
      const maxW = e.kind !== 'belt' ? 360 : nBub > 1 ? Math.max(200, BELT.S / e.stations.length - 14) : 520;
      let fs = 50;
      ctx.save();
      ctx.direction = 'rtl';
      const measure = () => {
        ctx.font = `900 ${fs}px Rubik, sans-serif`;
        const ww = ctx.measureText(act.word).width;
        ctx.font = `800 ${Math.round(fs * 0.56)}px Rubik, sans-serif`;
        const cw = hint ? ctx.measureText(hint).width + fs * 0.7 : 0;
        return { ww, cw, w: 20 + fs * 1.6 + 14 + ww + (hint ? 16 + cw : 0) + 22 };
      };
      let m = measure();
      while (m.w > maxW && fs > 28) { fs -= 2; m = measure(); }
      const h = fs * 2.05;
      let cx, cy, tail;
      if (e.kind === 'belt') {
        cx = a.x; cy = BELT.top + 150;
        tail = { x: a.x, y: a.bottom - 8 };
      } else {
        const sp = this.chefSpot(p);
        const side = sp.x < CAROUSEL.cx ? -1 : 1;
        cx = sp.x + side * (120 * sp.sc + m.w / 2);
        cy = sp.y - 210 * sp.sc;
        tail = { x: sp.x + side * 60 * sp.sc, y: sp.y - 170 * sp.sc };
      }
      const cxFree = cx;
      cx = Math.max(m.w / 2 + 12, Math.min(WORLD_W - m.w / 2 - 12, cx));
      if (e.kind !== 'belt' && Math.abs(cx - cxFree) > 20) {
        // pushed back by the screen edge: lift it above the chef's name tag so it never covers it
        const sp = this.chefSpot(p);
        const art = chefArt[pl.chef];
        const tagTop = sp.y - ((art && art.idle ? art.idle.h + 18 : 272) * sp.sc) - 32;
        cy = Math.min(cy, tagTop - h / 2 - 14);
      }
      cy = Math.max(250, cy);
      this.drawn.bubbles.push({ color: col, word: act.word, hint, x: Math.round(cx), y: Math.round(cy) });
      const bob = Math.sin(this.time * 6 + p) * 5;
      const pop = 1 + 0.12 * Math.sin(Math.PI * (this.bubblePop[p] || 0)) + 0.03 * Math.sin(this.time * 9);
      ctx.translate(cx, cy + bob);
      ctx.scale(pop, pop);
      const x0 = -m.w / 2, y0 = -h / 2;
      // tail toward the station / chef
      const tx = (tail.x - cx) / pop, ty = (tail.y - cy - bob) / pop;
      const bw = Math.min(34, m.w / 6);
      const tailPath = () => { ctx.beginPath(); ctx.moveTo(-bw, ty > 0 ? h / 2 - 6 : -h / 2 + 6); ctx.lineTo(tx, ty); ctx.lineTo(bw, ty > 0 ? h / 2 - 6 : -h / 2 + 6); ctx.closePath(); };
      ctx.lineJoin = 'round';
      tailPath(); ctx.lineWidth = 14; ctx.strokeStyle = OL; ctx.stroke();
      tailPath(); ctx.fillStyle = col; ctx.fill();
      // body
      roundRect(ctx, x0, y0 + 8, m.w, h, h / 2); ctx.fillStyle = OL; ctx.fill();
      ctx.shadowColor = col; ctx.shadowBlur = 26;
      roundRect(ctx, x0, y0, m.w, h, h / 2); ctx.fillStyle = '#fffaf2'; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 7; ctx.strokeStyle = col; ctx.stroke();
      roundRect(ctx, x0 - 3.5, y0 - 3.5, m.w + 7, h + 7, h / 2 + 3.5); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
      // icon disk (right side, RTL start)
      const ir = fs * 0.8, ix = m.w / 2 - 20 - ir;
      ctx.beginPath(); ctx.arc(ix, 0, ir, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
      const ic = sprites['ic_' + act.icon];
      if (ic) ctx.drawImage(ic, ix - ir * 0.8, -ir * 0.8, ir * 1.6, ir * 1.6);
      // word
      ctx.fillStyle = OL; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
      ctx.font = `900 ${fs}px Rubik, sans-serif`;
      const wx = ix - ir - 14;
      ctx.fillText(act.word, wx, fs * 0.05);
      // key chip
      if (hint) {
        const cxr = wx - m.ww - 16, cw = m.cw, chh = fs * 0.9;
        roundRect(ctx, cxr - cw, -chh / 2 + 4, cw, chh, 14); ctx.fillStyle = OL; ctx.fill();
        roundRect(ctx, cxr - cw, -chh / 2, cw, chh, 14); ctx.fillStyle = '#f3ead9'; ctx.fill();
        ctx.lineWidth = 3.5; ctx.strokeStyle = OL; ctx.stroke();
        ctx.fillStyle = OL; ctx.textAlign = 'center';
        ctx.font = `800 ${Math.round(fs * 0.56)}px Rubik, sans-serif`;
        ctx.fillText(hint, cxr - cw / 2, 1);
      }
      ctx.restore();
    });
  }

  // ---------- station names (first seconds of a level, and on hover) ----------
  hoverStation() {
    const m = this.mouse, e = this.e;
    if (!m || !e) return -1;
    for (const st of e.stations) {
      const a = this.stationAnchor(st);
      if (Math.abs(m.x - a.x) < 120 * a.sc && m.y > a.top && m.y < a.bottom + 10) return st.i;
    }
    return -1;
  }

  drawLabels() {
    const e = this.e, ctx = this.ctx;
    const intro = this.levelT < 7 ? clamp01((7 - this.levelT) / 0.6) : 0;
    for (const st of e.stations) {
      const al = st.i === this.hover ? 1 : intro;
      if (al <= 0) continue;
      const a = this.stationAnchor(st);
      const name = STATION_NAMES[st.type];
      const fs = Math.round(30 * Math.max(0.8, a.sc));
      ctx.save();
      ctx.globalAlpha = al;
      ctx.font = `800 ${fs}px Rubik, sans-serif`;
      ctx.direction = 'rtl';
      const w = ctx.measureText(name).width + fs * 1.1, h = fs * 1.5;
      const y = a.bottom + (e.kind === 'belt' ? 4 : 2);
      roundRect(ctx, a.x - w / 2, y + 4, w, h, h / 2); ctx.fillStyle = OL; ctx.fill();
      roundRect(ctx, a.x - w / 2, y, w, h, h / 2); ctx.fillStyle = ACTION_COLOR[st.action]; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 6; ctx.strokeStyle = OL; ctx.strokeText(name, a.x, y + h / 2 + 1);
      ctx.fillText(name, a.x, y + h / 2 + 1);
      ctx.restore();
    }
  }

  // ---------- particles ----------
  drawParticles(dt) {
    const ctx = this.ctx;
    this.particles = this.particles.filter((p) => (p.t += dt) < p.life);
    if (this.particles.length > 500) this.particles.splice(0, this.particles.length - 500);
    for (const p of this.particles) {
      const k = p.t / p.life;
      if (p.vx !== undefined) {
        p.vy += (p.g || 0) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 0.985;
      }
      if (p.vr) p.rot += p.vr * dt;
      ctx.save();
      ctx.globalAlpha = 1 - k * k;
      ctx.translate(p.x, p.y);
      switch (p.shape) {
        case 'chunk':
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color; ctx.strokeStyle = OL; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.rect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); ctx.fill(); ctx.stroke();
          break;
        case 'star':
          ctx.rotate(p.rot);
          starPath(ctx, p.size);
          ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke();
          break;
        case 'sparkle': {
          const tw = Math.sin(k * Math.PI);
          ctx.rotate(p.rot);
          ctx.scale(tw, tw);
          ctx.beginPath();
          const r = p.size, r2 = p.size * 0.22;
          for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; const rr = i % 2 ? r2 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
          ctx.closePath();
          ctx.shadowColor = '#fff2a0'; ctx.shadowBlur = 12;
          ctx.fillStyle = p.color; ctx.fill();
          break;
        }
        case 'bubble':
          ctx.beginPath(); ctx.arc(0, 0, p.size * (0.6 + k * 0.6), 0, TAU);
          ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#7fb6d9'; ctx.stroke();
          break;
        case 'smoke':
          ctx.globalAlpha = (1 - k) * (p.color === '#ffffff' ? 0.5 : 0.75);
          ctx.beginPath(); ctx.arc(0, 0, p.size * (0.6 + k), 0, TAU); ctx.fillStyle = p.color; ctx.fill();
          break;
        case 'ring':
          ctx.beginPath(); ctx.ellipse(0, 0, p.size + k * 90, (p.size + k * 90) * 0.55, 0, 0, TAU);
          ctx.lineWidth = 8 * (1 - k); ctx.strokeStyle = p.color; ctx.stroke();
          break;
        case 'noplate':
          ctx.translate(0, -k * 30);
          this.drawSprite('plate', 0, 0, 0.7);
          ctx.lineWidth = 7; ctx.strokeStyle = '#e8483b'; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-28, -24); ctx.lineTo(28, 24); ctx.stroke();
          break;
      }
      ctx.restore();
    }
  }

  drawFlyers(dt) {
    this.flyers = this.flyers.filter((f) => (f.t += dt / f.dur) < 1);
    for (const f of this.flyers) {
      const k = easeInOut(f.t);
      const x = lerp(f.x0, f.x1, k), y = lerp(f.y0, f.y1, k) - Math.sin(Math.PI * k) * 220;
      this.drawSprite(f.key, x, y, 1.2 - 0.6 * k);
      if (f.sparkle && Math.random() < 0.5) this.sparkles(x, y, 1, 30);
      if (f.sparkle && f.t + dt / f.dur >= 1) this.sparkles(f.x1, f.y1 + 40, 10, 60);
    }
  }
}

function easeOutBack(x) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
function easeInOut(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function starPath(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
