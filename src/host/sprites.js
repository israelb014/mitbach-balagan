// Loads the painted art (public/art) into canvases once, for fast 60fps drawing.
// Every sprite keeps the size and anchor of the old code-drawn SVG version (food 100x100, stations 240x230,
// icons 64x64 in world units; canvases are twice that), so everything lands where it always did.
// If a picture fails to load, the old SVG drawing is used instead.
import { FOOD, STATIONS, ICONS, svgURL } from '../common/art.js';
import { chefPartSVG } from '../common/chefs.js';
import { CHEFS } from '../game/data.js';
import { artURL, loadImage } from '../common/artimg.js';

export const sprites = {};
// world-space layout of each station picture: where the item sits (y from the top of the 240x230 box)
export const STATION_SURFACE = {};
// full-body chef pictures: { idle, work, cheer } per chef id, each { img, w, h } in world units
export const chefArt = [];

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  return [c, g];
}

function loadSVG(svg, w, h) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { const [c, g] = canvas(w, h); g.drawImage(img, 0, 0, w, h); resolve(c); };
    img.onerror = () => resolve(canvas(w, h)[0]);
    img.src = svgURL(svg);
  });
}

const withSize = (svg, w, h) => svg.replace('<svg ', `<svg width="${w}" height="${h}" `);

// Food: one world unit = 0.8 picture pixel for every item, so a tomato stays smaller than a plate.
const FOOD_K = 0.8;
function foodCanvas(img) {
  const [c, g] = canvas(200, 200);
  const w = img.width * FOOD_K * 2, h = img.height * FOOD_K * 2;
  const bottom = 178;
  g.save();
  g.fillStyle = 'rgba(40,20,10,.16)';
  g.beginPath(); g.ellipse(100, bottom - 4, w * 0.42, 10, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  g.drawImage(img, 100 - w / 2, bottom - h, w, h);
  return c;
}

// Stations: one scale for all of them, standing on the bottom of the 240x230 box.
const ST_K = 1.42, ST_BOTTOM = 214;
// where the work surface is on each picture (picture pixels from its top)
const ST_TOP_PX = { board: 30, stove: 26, assembly: 24, oven: 22, window: 37, sink: 50, pantry: 22 };
function stationCanvas(type, img) {
  const [c, g] = canvas(480, 460);
  const w = img.width * ST_K * 2, h = img.height * ST_K * 2;
  g.fillStyle = 'rgba(40,20,10,.18)';
  g.beginPath(); g.ellipse(240, ST_BOTTOM * 2 - 2, w * 0.48, 16, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(img, 240 - w / 2, ST_BOTTOM * 2 - h, w, h);
  STATION_SURFACE[type] = ST_BOTTOM - (img.height - (ST_TOP_PX[type] ?? 24)) * ST_K;
  return c;
}

export async function loadSprites() {
  const jobs = [];
  for (const k in FOOD) {
    jobs.push(loadImage(artURL('sprites/' + k + '.png'))
      .then((img) => (sprites[k] = foodCanvas(img)))
      .catch(() => loadSVG(withSize(FOOD[k], 200, 200), 200, 200).then((c) => (sprites[k] = c))));
  }
  for (const k in STATIONS) {
    jobs.push(loadImage(artURL('sprites/st_' + k + '.png'))
      .then((img) => (sprites['st_' + k] = stationCanvas(k, img)))
      .catch(() => loadSVG(withSize(STATIONS[k], 480, 460), 480, 460).then((c) => { sprites['st_' + k] = c; STATION_SURFACE[k] = 104; })));
  }
  for (const k in ICONS) jobs.push(loadSVG(withSize(ICONS[k], 128, 128), 128, 128).then((c) => (sprites['ic_' + k] = c)));
  for (let i = 0; i < 4; i++) {
    const kind = CHEFS[i].kind;
    chefArt[i] = {};
    for (const pose of ['idle', 'work', 'cheer']) {
      jobs.push(loadImage(artURL(`sprites/chef_${kind}_${pose}.png`)).then((img) => {
        // pictures are ~210px tall; a chef is 240 world units tall like the old drawing
        const k = 240 / 211;
        const [c, g] = canvas(img.width * 2, img.height * 2);
        g.drawImage(img, 0, 0, c.width, c.height);
        chefArt[i][pose] = { img: c, w: img.width * k, h: img.height * k };
      }).catch(() => {}));
    }
    // the old two-part drawing stays as the fallback
    jobs.push(loadSVG(chefPartSVG(i, 'body'), 440, 524).then((c) => (sprites['body' + i] = c)));
    jobs.push(loadSVG(chefPartSVG(i, 'head'), 440, 524).then((c) => (sprites['head' + i] = c)));
  }
  await Promise.all(jobs);
}

export async function rasterBG(svg, w, h) {
  return loadSVG(svg.replace(/width="1920" height="1080"/, `width="${w}" height="${h}"`), w, h);
}

// A painted background scaled to cover w x h. view = { x, y, w } is the part of the 1344x756 picture
// (in picture pixels) that should fill the screen; it keeps the 16:9 shape.
export async function paintedBG(name, w, h, view) {
  const img = await loadImage(artURL('backgrounds/' + name + '.jpg'));
  const [c, g] = canvas(w, h);
  const v = view || { x: 0, y: 0, w: img.width };
  const k = w / v.w;
  g.drawImage(img, -v.x * k, -v.y * k, img.width * k, img.height * k);
  // when the view goes past the bottom of the picture, the floor continues as its mirror image
  const yb = (img.height - v.y) * k;
  if (yb < h) {
    const rows = Math.ceil((h - yb) / k) + 2;
    g.save();
    g.translate(0, yb * 2);
    g.scale(1, -1);
    g.drawImage(img, 0, img.height - rows, img.width, rows, -v.x * k, yb - rows * k, img.width * k, rows * k);
    g.restore();
  }
  return c;
}
