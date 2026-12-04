// Android TV launcher banner (320x180, drawable-xhdpi), drawn from SVG at build time: the 4 chefs and the
// "מטבח בלגן" logo on the cream background. No external assets: the chefs come from the game's own art and the
// font is the game's Rubik (the npm package ships WOFF; it is unpacked to TTF here for the SVG renderer).
//   node scripts/make-banner.mjs [out.png]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { Resvg } from '@resvg/resvg-js';
import { chefSVG } from '../src/common/chefs.js';

const OUT = resolve(process.argv[2] || 'android/app/src/main/res/drawable-xhdpi/banner.png');

// WOFF 1.0 -> TrueType: same tables, each one zlib-compressed (or stored) inside the WOFF
function woffToTtf(buf) {
  if (buf.toString('ascii', 0, 4) !== 'wOFF') throw new Error('not a WOFF file');
  const flavor = buf.readUInt32BE(4), n = buf.readUInt16BE(12);
  const tables = [];
  for (let i = 0; i < n; i++) {
    const o = 44 + i * 20;
    const tag = buf.toString('ascii', o, o + 4), off = buf.readUInt32BE(o + 4), comp = buf.readUInt32BE(o + 8), orig = buf.readUInt32BE(o + 12), sum = buf.readUInt32BE(o + 16);
    const raw = buf.subarray(off, off + comp);
    tables.push({ tag, sum, data: comp < orig ? inflateSync(raw) : raw });
  }
  let pow = 1, log = 0; while (pow * 2 <= n) { pow *= 2; log++; }
  const head = Buffer.alloc(12 + 16 * n);
  head.writeUInt32BE(flavor, 0); head.writeUInt16BE(n, 4); head.writeUInt16BE(pow * 16, 6); head.writeUInt16BE(log, 8); head.writeUInt16BE(n * 16 - pow * 16, 10);
  let off = head.length; const parts = [head];
  tables.forEach((t, i) => {
    const e = 12 + i * 16;
    head.write(t.tag, e, 'ascii'); head.writeUInt32BE(t.sum, e + 4); head.writeUInt32BE(off, e + 8); head.writeUInt32BE(t.data.length, e + 12);
    const pad = (4 - (t.data.length % 4)) % 4;
    parts.push(t.data, Buffer.alloc(pad)); off += t.data.length + pad;
  });
  return Buffer.concat(parts);
}

const fontDir = resolve('node_modules/@fontsource/rubik/files');
const fonts = ['rubik-hebrew-900-normal.woff', 'rubik-latin-900-normal.woff'].map((f, i) => {
  const p = resolve(tmpdir(), `mb-banner-font-${i}.ttf`);
  writeFileSync(p, woffToTtf(readFileSync(resolve(fontDir, f))));
  return p;
});

const W = 320, H = 180, OL = '#3b2416';
const chef = (id, x, y, h, pose) => chefSVG(id, { pose, shadow: true }).replace('<svg class="chef "', `<svg x="${x}" y="${y}" width="${(h * 220) / 262}" height="${h}"`);
// logo: two words, like the title screen (RTL: "מטבח" on the right, "בלגן" on the left)
const word = (txt, x, y, fill, rot) => `<g transform="rotate(${rot} ${x} ${y})">
  <text x="${x}" y="${y + 5}" text-anchor="middle" font-family="Rubik" font-weight="900" font-size="54" fill="${OL}">${txt}</text>
  <text x="${x}" y="${y}" text-anchor="middle" font-family="Rubik" font-weight="900" font-size="54" fill="${fill}" stroke="${OL}" stroke-width="9" paint-order="stroke" stroke-linejoin="round">${txt}</text></g>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><radialGradient id="g" cx="50%" cy="40%" r="70%"><stop offset="0" stop-color="#fff8ea"/><stop offset=".7" stop-color="#fbe8c8"/><stop offset="1" stop-color="#f5d6a8"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <circle cx="160" cy="62" r="110" fill="#fff" opacity=".35"/>
  ${word('מטבח', 228, 62, '#3dbb7b', -4)}
  ${word('בלגן', 90, 66, '#e8483b', 3)}
  ${chef(0, 18, 82, 98, 'up')}${chef(1, 94, 88, 92, 'wave')}${chef(2, 160, 88, 92, 'wave')}${chef(3, 228, 82, 98, 'up')}
  <rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="10" fill="none" stroke="${OL}" stroke-width="4"/>
</svg>`;

const png = new Resvg(svg, { font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: 'Rubik' }, fitTo: { mode: 'width', value: W } }).render().asPng();
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, png);
if (process.env.BANNER_SVG) writeFileSync(process.env.BANNER_SVG, svg);
console.log(`banner ${W}x${H} -> ${OUT} (${png.length} bytes)`);
