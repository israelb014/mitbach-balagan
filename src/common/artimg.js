// Paths and helpers for the painted art in public/art (sprites/*.png, backgrounds/*.jpg).
import { CHEFS } from '../game/data.js';

// pages in a sub-folder (download/, tv/) reach the art one level up
const ROOT = typeof location !== 'undefined' && /\/(download|tv)\/[^/]*$/.test(location.pathname) ? '../' : './';
export const artURL = (p) => ROOT + 'art/' + p;

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('art: ' + src));
    img.src = src;
  });
}

const kind = (id) => CHEFS[id].kind;
export const faceURL = (id) => artURL(`sprites/face_${kind(id)}.png`);
export const chefURL = (id, pose = 'idle') => artURL(`sprites/chef_${kind(id)}_${pose}.png`);
export const foodURL = (key) => artURL(`sprites/${key}.png`);

// <img> markup with the code-drawn SVG as a fallback if the picture cannot load
export function artImg(src, fallbackSVG, cls = '') {
  const fb = fallbackSVG ? ` data-fb="${encodeURIComponent(fallbackSVG)}" onerror="this.onerror=null;this.outerHTML=decodeURIComponent(this.dataset.fb)"` : '';
  return `<img class="art ${cls}" alt="" draggable="false" src="${src}"${fb}>`;
}
