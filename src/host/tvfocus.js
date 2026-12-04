// Spatial focus for the TV remote (and keyboard arrows in menus).
// One element of the top-most open layer (popup, overlay or screen) is "focused": it carries the class .tvf.
// Arrows move to the nearest focusable element in that direction; focus is never lost: when the focused element
// disappears (re-render, popup closed) it is found again by its key, or the layer's default element is used.
const SEL = 'button, a[href], [data-focus], .bubble:not(.locked)';
const SKIP = '.ped-x, .arrow, .kick, [data-nofocus], .hidden, [hidden]';

export class Focus {
  // layer(): the element whose children can be focused right now (or null: nothing to focus, e.g. during a level)
  // defaultFor(layer): the element to focus when a layer opens
  constructor({ layer, defaultFor, onMove }) {
    this.layer = layer;
    this.defaultFor = defaultFor || (() => null);
    this.onMove = onMove || (() => {});
    this.key = null;
    this.layerEl = null;
    this.memory = new Map(); // overlay id -> last key, so closing a popup returns focus where it was
    this.el = null;
  }

  static keyOf(el) {
    if (!el) return null;
    const d = el.dataset || {};
    if (d.fk) return d.fk;
    if (el.id) return '#' + el.id;
    const parts = [el.tagName, d.act, d.i, d.level, d.slot, d.diff].filter((x) => x != null);
    return parts.length > 1 ? parts.join(':') : el.tagName + ':' + (el.textContent || '').trim().slice(0, 24);
  }

  items(layer = this.layer()) {
    if (!layer) return [];
    return [...layer.querySelectorAll(SEL)].filter((el) => {
      if (el.closest(SKIP)) return false;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
    });
  }

  // find the focused element again (after re-renders); fall back to the layer's default
  resolve() {
    const layer = this.layer();
    if (layer !== this.layerEl) {
      if (this.layerEl && this.layerEl.id && this.key) this.memory.set(this.layerEl.id, this.key);
      this.layerEl = layer;
      this.key = layer && layer.id && this.memory.has(layer.id) && !layer.classList.contains('screen') ? this.memory.get(layer.id) : null;
    }
    const items = this.items(layer);
    let el = this.key ? items.find((x) => Focus.keyOf(x) === this.key) : null;
    if (!el && layer) {
      const d = this.defaultFor(layer);
      el = d && items.includes(d) ? d : items[0] || null;
      this.key = Focus.keyOf(el);
    }
    this.apply(el);
    return el;
  }

  apply(el) {
    if (this.el === el) return;
    if (this.el) this.el.classList.remove('tvf');
    this.el = el;
    if (el) el.classList.add('tvf');
  }

  set(el) { if (!el) return; this.key = Focus.keyOf(el); this.apply(el); }
  reset() { this.key = null; this.layerEl = null; this.resolve(); }
  forget(layerId) { this.memory.delete(layerId); }

  // move to the nearest element in a direction ('up' | 'down' | 'left' | 'right'); stays put if there is none
  move(dir) {
    const cur = this.resolve();
    if (!cur) return null;
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of this.items()) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const bx = b.left + b.width / 2, by = b.top + b.height / 2;
      let main, side, overlap;
      if (dir === 'left' || dir === 'right') {
        main = dir === 'right' ? bx - ax : ax - bx;
        overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        side = overlap > 0 ? 0 : Math.abs(by - ay);
      } else {
        main = dir === 'down' ? by - ay : ay - by;
        overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        side = overlap > 0 ? 0 : Math.abs(bx - ax);
      }
      if (main <= 2) continue; // not in that direction
      const score = main + side * 2.2;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) { this.set(best); this.onMove(best, dir); }
    return best;
  }
}
