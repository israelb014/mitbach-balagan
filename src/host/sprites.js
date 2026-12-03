// Rasterises the SVG art into canvases once, for fast 60fps drawing.
import { FOOD, STATIONS, ICONS, svgURL } from '../common/art.js';
import { chefPartSVG } from '../common/chefs.js';

export const sprites = {};

function loadSVG(svg, w, h) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      resolve(c);
    };
    img.onerror = () => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      resolve(c);
    };
    img.src = svgURL(svg);
  });
}

const withSize = (svg, w, h) => svg.replace('<svg ', `<svg width="${w}" height="${h}" `);

export async function loadSprites() {
  const jobs = [];
  for (const k in FOOD) jobs.push(loadSVG(withSize(FOOD[k], 200, 200), 200, 200).then((c) => (sprites[k] = c)));
  for (const k in STATIONS) jobs.push(loadSVG(withSize(STATIONS[k], 480, 460), 480, 460).then((c) => (sprites['st_' + k] = c)));
  for (const k in ICONS) jobs.push(loadSVG(withSize(ICONS[k], 128, 128), 128, 128).then((c) => (sprites['ic_' + k] = c)));
  for (let i = 0; i < 4; i++) {
    jobs.push(loadSVG(chefPartSVG(i, 'body'), 440, 524).then((c) => (sprites['body' + i] = c)));
    jobs.push(loadSVG(chefPartSVG(i, 'head'), 440, 524).then((c) => (sprites['head' + i] = c)));
  }
  await Promise.all(jobs);
}

export async function rasterBG(svg, w, h) {
  return loadSVG(svg.replace(/width="1920" height="1080"/, `width="${w}" height="${h}"`), w, h);
}
