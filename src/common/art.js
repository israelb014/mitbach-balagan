// Hand-drawn picture-book art as SVG strings: food, stations, icons, backgrounds.
import { OL } from './chefs.js';

const S = (vb, inner, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${w ? ` width="${w}" height="${h}"` : ''}>${inner}</svg>`;
const st = (w = 4) => `stroke="${OL}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

// ---------------------------------------------------------------- FOOD (100x100)
const shadow = (cx = 50, cy = 86, rx = 30) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="6" fill="#000" opacity=".15"/>`;
const plate = (cy = 66, rx = 44, ry = 18) => `
  <ellipse cx="50" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fffdf8" ${st(4)}/>
  <ellipse cx="50" cy="${cy - 2}" rx="${rx - 12}" ry="${ry - 6}" fill="#f1ebe0"/>`;
const bowl = (fill) => `
  <path d="M14,52 Q16,88 50,88 Q84,88 86,52 Z" fill="${fill}" ${st(4)}/>
  <path d="M22,62 Q30,80 48,82" stroke="#fff" stroke-opacity=".45" stroke-width="5" fill="none" stroke-linecap="round"/>`;

const tomatoSlice = (x, y, r) => `
  <circle cx="${x}" cy="${y}" r="${r}" fill="#e8483b" ${st(3.5)}/>
  <circle cx="${x}" cy="${y}" r="${r - 5}" fill="#ff8a76"/>
  <path d="M${x},${y - r + 6} L${x},${y + r - 6} M${x - r + 6},${y} L${x + r - 6},${y}" stroke="#e8483b" stroke-width="3"/>
  <circle cx="${x - 5}" cy="${y - 5}" r="2" fill="#ffe08a"/><circle cx="${x + 5}" cy="${y + 5}" r="2" fill="#ffe08a"/><circle cx="${x + 5}" cy="${y - 5}" r="2" fill="#ffe08a"/><circle cx="${x - 5}" cy="${y + 5}" r="2" fill="#ffe08a"/>`;

const leaf = (x, y, rot, s = 1, c = '#7fd36b') => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
  <path d="M0,-16 C14,-14 16,4 8,14 C4,18 -4,18 -8,14 C-16,4 -14,-14 0,-16 Z" fill="${c}" ${st(3.5)}/>
  <path d="M0,-12 L0,12" stroke="#4fa64a" stroke-width="2.5" stroke-linecap="round"/></g>`;

const sesame = `<ellipse cx="38" cy="40" rx="3" ry="1.8" fill="#fff6d8"/><ellipse cx="52" cy="34" rx="3" ry="1.8" fill="#fff6d8"/><ellipse cx="64" cy="42" rx="3" ry="1.8" fill="#fff6d8"/><ellipse cx="46" cy="46" rx="3" ry="1.8" fill="#fff6d8"/>`;

const burgerStack = (y = 0) => `<g transform="translate(0 ${y})">
  <path d="M18,66 Q18,78 50,78 Q82,78 82,66 Z" fill="#f2b45c" ${st(4)}/>
  <path d="M16,62 Q50,54 84,62 Q86,68 80,68 L20,68 Q14,68 16,62 Z" fill="#7a3f1f" ${st(4)}/>
  <path d="M14,56 Q22,50 30,56 Q38,50 46,56 Q54,50 62,56 Q70,50 78,56 Q86,52 86,58 Q50,64 14,58 Z" fill="#7fd36b" ${st(3.5)}/>
  <path d="M16,52 Q16,22 50,22 Q84,22 84,52 Z" fill="#f2b45c" ${st(4)}/>
  <path d="M26,40 Q30,30 42,27" stroke="#fff" stroke-opacity=".5" stroke-width="5" fill="none" stroke-linecap="round"/>
  ${sesame}</g>`;

const pizzaTop = (baked) => `
  <ellipse cx="50" cy="56" rx="40" ry="28" fill="${baked ? '#e9a54b' : '#f7e2b8'}" ${st(4)}/>
  <ellipse cx="50" cy="55" rx="33" ry="22" fill="${baked ? '#d8452f' : '#e8604a'}"/>
  <path d="M24,52 Q30,40 42,44 Q50,36 60,42 Q72,38 76,50 Q80,62 68,66 Q58,74 46,70 Q30,72 26,62 Z" fill="${baked ? '#ffd95a' : '#fff3c4'}"/>
  ${baked ? `<circle cx="38" cy="54" r="5" fill="#b8311f" ${st(2.5)}/><circle cx="60" cy="50" r="5" fill="#b8311f" ${st(2.5)}/><circle cx="54" cy="64" r="5" fill="#b8311f" ${st(2.5)}/>
  <path d="M50,30 L50,82 M14,56 L86,56" stroke="#a8651f" stroke-width="2.5" opacity=".6"/>` : `<circle cx="40" cy="52" r="3" fill="#fff"/><circle cx="58" cy="60" r="3" fill="#fff"/>`}`;

export const FOOD = {
  tomato: S('0 0 100 100', `${shadow()}
    <circle cx="50" cy="56" r="30" fill="#e8483b" ${st(4.5)}/>
    <path d="M70,40 C80,56 76,74 58,84 C70,70 72,56 70,40 Z" fill="#000" opacity=".12"/>
    <ellipse cx="38" cy="46" rx="8" ry="5" fill="#fff" opacity=".55" transform="rotate(-30 38 46)"/>
    <path d="M50,30 L44,22 M50,30 L58,22 M50,30 L38,32 M50,30 L62,32" stroke="${OL}" stroke-width="9" stroke-linecap="round"/>
    <path d="M50,30 L44,22 M50,30 L58,22 M50,30 L38,32 M50,30 L62,32" stroke="#3dbb7b" stroke-width="5" stroke-linecap="round"/>`),
  tomatoCut: S('0 0 100 100', `${shadow()}${tomatoSlice(34, 60, 20)}${tomatoSlice(64, 52, 20)}`),
  lettuce: S('0 0 100 100', `${shadow()}
    <path d="M50,24 C62,18 74,26 74,34 C86,36 90,50 82,58 C88,70 78,82 66,80 C60,90 40,90 34,80 C22,82 12,70 18,58 C10,50 14,36 26,34 C26,26 38,18 50,24 Z" fill="#7fd36b" ${st(4.5)}/>
    <path d="M50,30 C56,40 56,62 50,82 M50,50 L36,40 M50,62 L66,50 M50,70 L36,62" stroke="#4fa64a" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M28,46 Q30,38 38,36" stroke="#fff" stroke-opacity=".5" stroke-width="4" fill="none" stroke-linecap="round"/>`),
  lettuceCut: S('0 0 100 100', `${shadow()}${leaf(32, 62, -40)}${leaf(52, 52, 10)}${leaf(68, 66, 60)}${leaf(46, 70, 100, .8, '#9ae086')}`),
  pattyRaw: S('0 0 100 100', `${shadow()}
    <ellipse cx="50" cy="58" rx="34" ry="22" fill="#f08a8a" ${st(4.5)}/>
    <ellipse cx="50" cy="54" rx="26" ry="14" fill="#f6a5a5"/>
    <circle cx="40" cy="54" r="2.5" fill="#fff"/><circle cx="58" cy="50" r="2.5" fill="#fff"/><circle cx="54" cy="62" r="2.5" fill="#fff"/>`),
  pattyCooked: S('0 0 100 100', `${shadow()}
    <ellipse cx="50" cy="58" rx="34" ry="22" fill="#8a4b2a" ${st(4.5)}/>
    <path d="M28,52 L44,46 M30,62 L56,50 M40,70 L70,56 M58,70 L74,62" stroke="#5e2d14" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="40" cy="50" rx="8" ry="3" fill="#fff" opacity=".25"/>`),
  bun: S('0 0 100 100', `${shadow()}
    <path d="M20,64 Q20,76 50,76 Q80,76 80,64 Z" fill="#f2b45c" ${st(4)}/>
    <path d="M16,58 Q16,26 50,26 Q84,26 84,58 Q50,64 16,58 Z" fill="#f2b45c" ${st(4.5)}/>
    <path d="M28,42 Q32,32 44,30" stroke="#fff" stroke-opacity=".5" stroke-width="5" fill="none" stroke-linecap="round"/>${sesame}`),
  dough: S('0 0 100 100', `${shadow()}
    <path d="M16,60 C14,44 30,36 50,38 C72,36 88,46 84,62 C82,76 64,80 50,78 C32,80 18,74 16,60 Z" fill="#f7e2b8" ${st(4.5)}/>
    <path d="M28,52 Q36,44 50,46" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>
    <circle cx="62" cy="58" r="2" fill="#e2c48c"/><circle cx="40" cy="64" r="2" fill="#e2c48c"/><circle cx="54" cy="68" r="2" fill="#e2c48c"/>`),
  sauce: S('0 0 100 100', `${shadow()}
    <path d="M18,50 Q18,84 50,84 Q82,84 82,50 Z" fill="#f4e3c4" ${st(4.5)}/>
    <ellipse cx="50" cy="50" rx="32" ry="12" fill="#d8452f" ${st(4)}/>
    <ellipse cx="42" cy="48" rx="9" ry="3" fill="#ff8a76"/>
    <path d="M60,46 L80,18" stroke="${OL}" stroke-width="11" stroke-linecap="round"/><path d="M60,46 L80,18" stroke="#c98b55" stroke-width="6" stroke-linecap="round"/>`),
  cheese: S('0 0 100 100', `${shadow()}
    <path d="M14,70 L80,40 L86,48 L86,74 Q86,80 80,80 L20,80 Q14,80 14,74 Z" fill="#ffd23f" ${st(4.5)}/>
    <path d="M14,70 L80,40 L86,48 L22,74 Z" fill="#ffe680" ${st(3.5)}/>
    <circle cx="40" cy="74" r="4" fill="#e8b400"/><circle cx="64" cy="66" r="5" fill="#e8b400"/><circle cx="76" cy="74" r="3" fill="#e8b400"/>`),
  soupPot: S('0 0 100 100', `${shadow()}
    <path d="M6,48 L18,48 M82,48 L94,48" stroke="${OL}" stroke-width="10" stroke-linecap="round"/>
    <path d="M18,44 L82,44 L78,78 Q76,86 66,86 L34,86 Q24,86 22,78 Z" fill="#9aa6b8" ${st(4.5)}/>
    <ellipse cx="50" cy="44" rx="32" ry="10" fill="#d8452f" ${st(4)}/>
    <circle cx="40" cy="44" r="3" fill="#ff8a76"/><circle cx="58" cy="42" r="2.5" fill="#ff8a76"/>
    <path d="M28,60 L28,76" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>`),
  plate: S('0 0 100 100', `${shadow(50, 80, 38)}${plate(64)}`),
  plateDirty: S('0 0 100 100', `${shadow(50, 80, 38)}${plate(64)}
    <path d="M30,62 Q36,56 44,62 Q40,68 30,62 Z M56,58 Q64,54 70,60 Q64,66 56,58 Z" fill="#a8743f" opacity=".75"/>
    <circle cx="52" cy="68" r="3" fill="#a8743f" opacity=".7"/>
    <path d="M70,40 q4,-6 8,0 q4,-6 8,0" stroke="${OL}" stroke-width="2.5" fill="none" opacity=".5"/>`),
  burnt: S('0 0 100 100', `${shadow()}
    <path d="M20,62 C16,48 30,40 40,44 C46,34 62,36 66,44 C80,42 88,56 80,66 C78,78 30,80 20,62 Z" fill="#2b2420" ${st(4)}/>
    <path d="M40,30 Q34,20 42,12 M58,30 Q64,20 56,10" stroke="#8a8a8a" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/>`),
  dish_salad: S('0 0 100 100', `${shadow(50, 90, 36)}${bowl('#7fd6b0')}
    ${leaf(30, 46, -50, .9)}${leaf(50, 40, 0, 1)}${leaf(70, 46, 50, .9)}${tomatoSlice(40, 50, 11)}${tomatoSlice(62, 52, 11)}
    <path d="M14,52 Q50,60 86,52" stroke="${OL}" stroke-width="4" fill="none"/>`),
  dish_soup: S('0 0 100 100', `${shadow(50, 90, 36)}${bowl('#ffd23f')}
    <ellipse cx="50" cy="52" rx="36" ry="10" fill="#d8452f" ${st(4)}/>
    <ellipse cx="40" cy="50" rx="8" ry="3" fill="#ff8a76"/><circle cx="62" cy="52" r="3" fill="#7fd36b"/><circle cx="54" cy="49" r="2.5" fill="#7fd36b"/>
    <path d="M36,36 Q30,28 36,20 M52,34 Q58,26 52,16 M66,36 Q60,28 66,22" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".9"/>`),
  dish_burger: S('0 0 100 100', `${shadow(50, 90, 38)}${plate(78, 44, 13)}${burgerStack(-2)}`),
  pizzaRaw: S('0 0 100 100', `${shadow(50, 88, 38)}${pizzaTop(false)}`),
  dish_pizza: S('0 0 100 100', `${shadow(50, 88, 38)}${pizzaTop(true)}`),
};

// Which sprite an item shows right now.
export function itemSpriteKey(it) {
  if (it.type === 'dish') {
    if (it.recipe === 'pizza') return it.done.includes('bake') ? 'dish_pizza' : 'pizzaRaw';
    return 'dish_' + it.recipe;
  }
  if (it.type === 'plate') return 'plateDirty';
  if (it.type === 'tomato') return it.done.includes('cook') ? 'soupPot' : it.done.includes('cut') ? 'tomatoCut' : 'tomato';
  if (it.type === 'lettuce') return it.done.includes('cut') ? 'lettuceCut' : 'lettuce';
  if (it.type === 'patty') return it.done.includes('cook') ? 'pattyCooked' : 'pattyRaw';
  return it.type;
}

export const ORDER_SPRITE = { salad: 'dish_salad', soup: 'dish_soup', burger: 'dish_burger', pizza: 'dish_pizza' };
export const ORDER_PARTS = {
  salad: ['tomatoCut', 'lettuceCut'],
  soup: ['tomato', 'soupPot'],
  burger: ['bun', 'pattyCooked', 'lettuceCut'],
  pizza: ['dough', 'sauce', 'cheese'],
};
// what each ingredient looks like once it has been assembled onto the plate
export const PART_SPRITE = { tomato: 'tomatoCut', lettuce: 'lettuceCut', patty: 'pattyCooked', bun: 'bun', dough: 'dough', sauce: 'sauce', cheese: 'cheese' };

// ---------------------------------------------------------------- STATIONS (240x230)
const counter = (top, front, extra = '') => `
  <ellipse cx="120" cy="214" rx="112" ry="12" fill="#000" opacity=".16"/>
  <path d="M12,128 L228,128 L228,198 Q228,210 216,210 L24,210 Q12,210 12,198 Z" fill="${front}" ${st(5)}/>
  <path d="M28,142 L212,142 L212,194 Q212,198 208,198 L32,198 Q28,198 28,194 Z" fill="#fff" opacity=".14"/>
  <path d="M12,128 L228,128" stroke="#000" stroke-opacity=".18" stroke-width="10"/>
  ${extra}
  <path d="M10,90 Q10,74 26,74 L214,74 Q230,74 230,90 L230,128 L10,128 Z" fill="${top}" ${st(5)}/>
  <path d="M22,86 L218,86" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round"/>`;

export const STATIONS = {
  board: S('0 0 240 230', `${counter('#fbe7c6', '#d98c4a', '<circle cx="120" cy="172" r="7" fill="#7a4520"/>')}
    <rect x="44" y="80" width="152" height="44" rx="14" fill="#e3a866" ${st(4.5)}/>
    <path d="M58,92 Q90,88 120,94 M70,108 Q110,104 150,110 M130,98 Q160,96 182,100" stroke="#b97a3c" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="180" cy="102" r="5" fill="${OL}"/>`),
  stove: S('0 0 240 230', `${counter('#5a6275', '#97a3b8', `
    <circle cx="70" cy="166" r="11" fill="#dfe5ee" ${st(4)}/><path d="M70,166 L70,158" ${st(4)}/>
    <circle cx="120" cy="166" r="11" fill="#dfe5ee" ${st(4)}/><path d="M120,166 L127,160" ${st(4)}/>
    <circle cx="170" cy="166" r="11" fill="#dfe5ee" ${st(4)}/><path d="M170,166 L163,160" ${st(4)}/>`)}
    <ellipse cx="120" cy="104" rx="62" ry="18" fill="none" stroke="#2c313c" stroke-width="7"/>
    <ellipse cx="120" cy="104" rx="40" ry="11" fill="none" stroke="#2c313c" stroke-width="5"/>`),
  assembly: S('0 0 240 230', `${counter('#fff4df', '#3dbb7b', '<path d="M100,170 L140,170" stroke="#1f7e4e" stroke-width="8" stroke-linecap="round"/>')}
    <rect x="40" y="82" width="160" height="40" rx="12" fill="#bfeedd" ${st(4)}/>
    <path d="M52,90 L188,90 M52,102 L188,102 M52,114 L188,114" stroke="#8fd9be" stroke-width="3"/>
    <ellipse cx="120" cy="102" rx="44" ry="15" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="10 8"/>`),
  oven: S('0 0 240 230', `${counter('#e3e8ef', '#e8483b', `
    <rect x="58" y="140" width="124" height="20" rx="8" fill="#c7cdd8" ${st(4)}/>
    <rect x="52" y="164" width="136" height="38" rx="10" fill="#3a2a2a" ${st(4.5)}/>
    <path d="M64,172 L92,172" stroke="#fff" stroke-opacity=".3" stroke-width="5" stroke-linecap="round"/>`)}
    <rect x="58" y="84" width="124" height="34" rx="10" fill="#c9ced8" ${st(4)}/>
    <circle cx="74" cy="101" r="6" fill="#e8483b" ${st(3)}/><circle cx="96" cy="101" r="6" fill="#f2b318" ${st(3)}/>`),
  window: S('0 0 240 230', `
    <path d="M24,10 L216,10 L230,46 L10,46 Z" fill="#fff" ${st(5)}/>
    <path d="M48,10 L40,46 M88,10 L86,46 M128,10 L132,46 M168,10 L178,46 M206,10 L222,46" stroke="none"/>
    <path d="M24,10 L48,10 L40,46 L10,46 Z M72,10 L96,10 L92,46 L64,46 Z M120,10 L144,10 L144,46 L116,46 Z M168,10 L192,10 L196,46 L168,46 Z" fill="#3c94dd"/>
    <path d="M24,10 L216,10 L230,46 L10,46 Z" fill="none" ${st(5)}/>
    <path d="M10,46 Q23,62 36,46 Q49,62 62,46 Q75,62 88,46 Q101,62 114,46 Q127,62 140,46 Q153,62 166,46 Q179,62 192,46 Q205,62 218,46 Q224,56 230,46" fill="#3c94dd" ${st(4)}/>
    <path d="M20,50 L20,76 M220,50 L220,76" ${st(6)}/>
    ${counter('#fff4df', '#3c94dd', '<path d="M60,170 L180,170" stroke="#1f5e99" stroke-width="6" stroke-linecap="round" opacity=".6"/>')}
    <ellipse cx="190" cy="112" rx="18" ry="5" fill="#8b6b3d" ${st(3.5)}/>
    <path d="M174,110 Q174,90 190,90 Q206,90 206,110 Z" fill="#ffd23f" ${st(4)}/>
    <circle cx="190" cy="86" r="4" fill="#ffd23f" ${st(3)}/>
    <path d="M180,102 Q182,96 188,94" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>`),
  sink: S('0 0 240 230', `
    <path d="M120,80 L120,40 Q120,26 136,26 L150,26" fill="none" stroke="${OL}" stroke-width="16" stroke-linecap="round"/>
    <path d="M120,80 L120,40 Q120,26 136,26 L150,26" fill="none" stroke="#cfd8e3" stroke-width="8" stroke-linecap="round"/>
    <circle cx="104" cy="70" r="7" fill="#e8483b" ${st(3.5)}/><circle cx="136" cy="70" r="7" fill="#3c94dd" ${st(3.5)}/>
    ${counter('#e4ebf2', '#9fb3c8', '<rect x="96" y="150" width="48" height="10" rx="5" fill="#6f8399"/>')}
    <ellipse cx="120" cy="104" rx="72" ry="20" fill="#7d93ab" ${st(4.5)}/>
    <ellipse cx="120" cy="107" rx="62" ry="14" fill="#9fd4f5"/>
    <circle cx="96" cy="104" r="5" fill="#fff" opacity=".9"/><circle cx="106" cy="100" r="3.5" fill="#fff" opacity=".9"/><circle cx="146" cy="108" r="4" fill="#fff" opacity=".9"/>`),
  pantry: S('0 0 240 230', `
    <ellipse cx="120" cy="212" rx="104" ry="12" fill="#000" opacity=".16"/>
    <g transform="translate(42 66)">${''}</g>
    <circle cx="80" cy="96" r="30" fill="#e8483b" ${st(4.5)}/><ellipse cx="70" cy="86" rx="8" ry="5" fill="#fff" opacity=".5"/>
    <path d="M122,72 C134,64 150,72 150,82 C166,84 170,100 160,108 L104,108 C96,98 102,84 112,82 C112,76 116,72 122,72 Z" fill="#7fd36b" ${st(4.5)}/>
    <path d="M150,104 Q150,70 184,70 Q214,74 212,104 Z" fill="#f2b45c" ${st(4.5)}/>
    <path d="M24,104 L216,104 L206,200 Q205,208 196,208 L44,208 Q35,208 34,200 Z" fill="#d08a4c" ${st(5)}/>
    <path d="M30,136 L212,136 M32,168 L208,168" stroke="${OL}" stroke-width="4"/>
    <path d="M40,112 L200,112" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>
    <circle cx="48" cy="120" r="3.5" fill="${OL}"/><circle cx="192" cy="120" r="3.5" fill="${OL}"/><circle cx="50" cy="190" r="3.5" fill="${OL}"/><circle cx="190" cy="190" r="3.5" fill="${OL}"/>`),
};

// ---------------------------------------------------------------- ICONS (100x100)
// Bold white glyphs with dark outline: readable on any colored button.
const ic = (inner) => S('0 0 100 100', inner);
const W = '#fff';
export const ICONS = {
  knife: ic(`<path d="M18,70 L64,24 Q74,16 80,22 Q86,28 78,38 L40,76 Z" fill="${W}" ${st(6)}/>
    <path d="M40,76 L58,58" stroke="#c8d2de" stroke-width="5" stroke-linecap="round"/>
    <path d="M14,74 L30,90 Q34,94 38,90 L44,84 L24,64 L18,70 Q10,70 14,74 Z" fill="#8b5a2b" ${st(6)}/>`),
  pot: ic(`<path d="M10,46 L22,46 M78,46 L90,46" stroke="${OL}" stroke-width="12" stroke-linecap="round"/>
    <path d="M20,42 L80,42 L76,80 Q74,88 64,88 L36,88 Q26,88 24,80 Z" fill="${W}" ${st(6)}/>
    <rect x="16" y="34" width="68" height="10" rx="5" fill="${W}" ${st(6)}/>
    <path d="M36,24 Q30,16 36,8 M52,24 Q58,16 52,6 M66,24 Q60,16 66,10" stroke="${OL}" stroke-width="5" fill="none" stroke-linecap="round"/>`),
  hands: ic(`<path d="M18,76 Q18,86 50,86 Q82,86 82,76 Z" fill="${W}" ${st(6)}/>
    <rect x="14" y="62" width="72" height="12" rx="6" fill="${W}" ${st(6)}/>
    <path d="M16,56 Q16,22 50,22 Q84,22 84,56 Z" fill="${W}" ${st(6)}/>
    <path d="M38,38 L40,40 M52,32 L54,34 M62,42 L64,44" stroke="${OL}" stroke-width="5" stroke-linecap="round"/>`),
  oven: ic(`<rect x="14" y="16" width="72" height="72" rx="12" fill="${W}" ${st(6)}/>
    <rect x="24" y="40" width="52" height="36" rx="7" fill="#ffd9a8" ${st(5)}/>
    <path d="M50,70 Q38,62 46,50 Q48,58 54,56 Q50,48 56,44 Q64,58 56,68 Z" fill="#ff8a3d" ${st(3.5)}/>
    <circle cx="28" cy="28" r="4" fill="${OL}"/><circle cx="42" cy="28" r="4" fill="${OL}"/>`),
  bell: ic(`<path d="M14,78 L86,78" stroke="${OL}" stroke-width="12" stroke-linecap="round"/><path d="M14,78 L86,78" stroke="${W}" stroke-width="4" stroke-linecap="round"/>
    <path d="M20,72 Q20,34 50,34 Q80,34 80,72 Z" fill="${W}" ${st(6)}/>
    <rect x="44" y="20" width="12" height="12" rx="4" fill="${W}" ${st(5)}/>
    <path d="M32,60 Q34,46 46,42" stroke="${OL}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".4"/>`),
  sponge: ic(`<rect x="16" y="44" width="68" height="40" rx="10" fill="${W}" ${st(6)}/>
    <circle cx="34" cy="60" r="4" fill="${OL}" opacity=".4"/><circle cx="54" cy="70" r="4" fill="${OL}" opacity=".4"/><circle cx="68" cy="58" r="3" fill="${OL}" opacity=".4"/>
    <circle cx="30" cy="28" r="9" fill="${W}" ${st(4.5)}/><circle cx="54" cy="20" r="7" fill="${W}" ${st(4.5)}/><circle cx="72" cy="32" r="6" fill="${W}" ${st(4.5)}/>`),
  check: ic(`<path d="M16,52 L40,76 L86,26" fill="none" stroke="${OL}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M16,52 L40,76 L86,26" fill="none" stroke="${W}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`),
  play: ic(`<path d="M30,16 L84,50 L30,84 Z" fill="${W}" ${st(7)}/>`),
  wave: ic(`<path d="M36,86 Q18,76 18,56 L18,40 Q18,32 25,32 Q32,32 32,40 L32,24 Q32,16 39,16 Q46,16 46,24 L46,18 Q46,10 53,10 Q60,10 60,18 L60,26 Q60,18 67,18 Q74,18 74,26 L74,62 Q74,86 50,88 Z" fill="${W}" ${st(6)}/>
    <path d="M82,22 Q90,30 88,42 M88,12 Q100,26 96,46" stroke="${OL}" stroke-width="5" fill="none" stroke-linecap="round"/>`),
  next: ic(`<path d="M70,50 L36,16 M70,50 L36,84" fill="none" stroke="${OL}" stroke-width="22" stroke-linecap="round"/><path d="M70,50 L36,16 M70,50 L36,84" fill="none" stroke="${W}" stroke-width="10" stroke-linecap="round"/>`),
  star: ic(`<path d="M50,8 L62,36 L92,38 L68,58 L76,88 L50,72 L24,88 L32,58 L8,38 L38,36 Z" fill="#ffd23f" ${st(6)}/>`),
};

// Small UI glyphs used inline in HTML (currentColor based)
export const UI = {
  star: (fill = '#ffd23f', s = OL) => `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50,8 L62,36 L92,38 L68,58 L76,88 L50,72 L24,88 L32,58 L8,38 L38,36 Z" fill="${fill}" stroke="${s}" stroke-width="7" stroke-linejoin="round"/><path d="M40,34 L46,22" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".6"/></svg>`,
  lock: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M30,46 L30,32 Q30,12 50,12 Q70,12 70,32 L70,46" fill="none" stroke="${OL}" stroke-width="18" stroke-linecap="round"/><path d="M30,46 L30,32 Q30,12 50,12 Q70,12 70,32 L70,46" fill="none" stroke="#cfd6df" stroke-width="8" stroke-linecap="round"/><rect x="18" y="42" width="64" height="48" rx="12" fill="#f2b318" stroke="${OL}" stroke-width="6"/><circle cx="50" cy="62" r="7" fill="${OL}"/><path d="M50,64 L50,76" stroke="${OL}" stroke-width="7" stroke-linecap="round"/></svg>`,
  gear: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M43,8 L57,8 L60,20 L70,25 L81,19 L91,29 L85,40 L89,50 L100,50 L100,0" fill="none"/><path d="M42,10 h16 l3,12 a30,30 0 0 1 8,4.5 l11.5,-4 8,13.8 -9,8.2 a30,30 0 0 1 0,9 l9,8.2 -8,13.8 -11.5,-4 a30,30 0 0 1 -8,4.5 l-3,12 h-16 l-3,-12 a30,30 0 0 1 -8,-4.5 l-11.5,4 -8,-13.8 9,-8.2 a30,30 0 0 1 0,-9 l-9,-8.2 8,-13.8 11.5,4 a30,30 0 0 1 8,-4.5 z" fill="currentColor" stroke="${OL}" stroke-width="6" stroke-linejoin="round"/><circle cx="50" cy="50" r="13" fill="#fff8ec" stroke="${OL}" stroke-width="6"/></svg>`,
  menu: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M22,30 H78 M22,50 H78 M22,70 H78" stroke="${OL}" stroke-width="12" stroke-linecap="round"/></svg>`,
  sound: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M16,38 L34,38 L56,18 L56,82 L34,62 L16,62 Z" fill="currentColor" stroke="${OL}" stroke-width="6" stroke-linejoin="round"/><path d="M68,36 Q78,50 68,64 M78,26 Q94,50 78,74" fill="none" stroke="${OL}" stroke-width="7" stroke-linecap="round"/></svg>`,
  music: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M38,72 L38,22 L82,12 L82,62" fill="none" stroke="${OL}" stroke-width="8" stroke-linejoin="round"/><ellipse cx="28" cy="74" rx="13" ry="10" fill="currentColor" stroke="${OL}" stroke-width="6"/><ellipse cx="72" cy="64" rx="13" ry="10" fill="currentColor" stroke="${OL}" stroke-width="6"/></svg>`,
  close: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M28,28 L72,72 M72,28 L28,72" stroke="${OL}" stroke-width="13" stroke-linecap="round"/></svg>`,
  home: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14,50 L50,18 L86,50 L76,50 L76,84 L58,84 L58,62 L42,62 L42,84 L24,84 L24,50 Z" fill="currentColor" stroke="${OL}" stroke-width="7" stroke-linejoin="round"/></svg>`,
  retry: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M74,34 A30,30 0 1 0 80,58" fill="none" stroke="${OL}" stroke-width="13" stroke-linecap="round"/><path d="M74,34 A30,30 0 1 0 80,58" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M60,32 L80,34 L78,12" fill="none" stroke="${OL}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  play: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M30,16 L84,50 L30,84 Z" fill="currentColor" stroke="${OL}" stroke-width="7" stroke-linejoin="round"/></svg>`,
  phone: `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="28" y="8" width="44" height="84" rx="10" fill="currentColor" stroke="${OL}" stroke-width="6"/><rect x="35" y="18" width="30" height="56" rx="4" fill="#fff"/><circle cx="50" cy="83" r="4" fill="${OL}"/></svg>`,
  // TV remote: body, D-pad ring with OK in the middle, two small buttons
  remote: `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="28" y="6" width="44" height="88" rx="20" fill="currentColor" stroke="${OL}" stroke-width="6"/><circle cx="50" cy="36" r="15" fill="#fff8ec" stroke="${OL}" stroke-width="5"/><circle cx="50" cy="36" r="6" fill="${OL}"/><circle cx="41" cy="64" r="5" fill="${OL}"/><circle cx="59" cy="64" r="5" fill="${OL}"/><rect x="42" y="76" width="16" height="6" rx="3" fill="${OL}"/></svg>`,
  tv: `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="8" y="16" width="84" height="56" rx="8" fill="currentColor" stroke="${OL}" stroke-width="6"/><rect x="17" y="25" width="66" height="38" rx="4" fill="#fff8ec" stroke="${OL}" stroke-width="4"/><path d="M36,86 L64,86 M50,72 L50,86" stroke="${OL}" stroke-width="6" stroke-linecap="round"/></svg>`,
  hand: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M36,92 L34,46 Q34,36 42,36 Q50,36 50,46 L50,22 Q50,12 58,12 Q66,12 66,22 L66,50 L78,52 Q90,54 88,68 L84,92 Z" fill="currentColor" stroke="${OL}" stroke-width="6" stroke-linejoin="round"/><path d="M50,46 L50,58 M66,50 L66,60" stroke="${OL}" stroke-width="5" stroke-linecap="round"/></svg>`,
  arrowL: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M64,14 L26,50 L64,86" fill="none" stroke="${OL}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  arrowR: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M36,14 L74,50 L36,86" fill="none" stroke="${OL}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  keyboard: `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="6" y="26" width="88" height="50" rx="10" fill="currentColor" stroke="${OL}" stroke-width="6"/><path d="M20,42 h6 M36,42 h6 M52,42 h6 M68,42 h12 M20,58 h8 M30,62 h40 M74,58 h6" stroke="${OL}" stroke-width="6" stroke-linecap="round"/></svg>`,
  gamepad: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M26,30 L74,30 Q92,30 94,54 Q96,78 82,78 Q74,78 68,66 L32,66 Q26,78 18,78 Q4,78 6,54 Q8,30 26,30 Z" fill="currentColor" stroke="${OL}" stroke-width="6" stroke-linejoin="round"/><path d="M26,42 L26,56 M19,49 L33,49" stroke="${OL}" stroke-width="6" stroke-linecap="round"/><circle cx="70" cy="44" r="5" fill="${OL}"/><circle cx="80" cy="54" r="5" fill="${OL}"/></svg>`,
  download: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50,12 L50,62 M30,44 L50,64 L70,44" fill="none" stroke="${OL}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M16,70 L16,84 L84,84 L84,70" fill="none" stroke="${OL}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

// ---------------------------------------------------------------- BACKGROUNDS
function utensil(x, kind) {
  const y = 64;
  const line = `<path d="M${x},${y} L${x},${y + 30}" stroke="${OL}" stroke-width="4"/>`;
  if (kind === 'ladle') return `${line}<path d="M${x},${y + 26} L${x},${y + 110}" stroke="${OL}" stroke-width="12" stroke-linecap="round"/><path d="M${x},${y + 26} L${x},${y + 110}" stroke="#d98c4a" stroke-width="6" stroke-linecap="round"/><path d="M${x - 22},${y + 110} Q${x - 22},${y + 140} ${x},${y + 140} Q${x + 22},${y + 140} ${x + 22},${y + 110} Z" fill="#b9c3cf" ${st(5)}/>`;
  if (kind === 'spatula') return `${line}<path d="M${x},${y + 26} L${x},${y + 100}" stroke="${OL}" stroke-width="12" stroke-linecap="round"/><path d="M${x},${y + 26} L${x},${y + 100}" stroke="#e8483b" stroke-width="6" stroke-linecap="round"/><rect x="${x - 18}" y="${y + 98}" width="36" height="44" rx="8" fill="#b9c3cf" ${st(5)}/><path d="M${x - 6},${y + 108} L${x - 6},${y + 132} M${x + 6},${y + 108} L${x + 6},${y + 132}" stroke="${OL}" stroke-width="3.5"/>`;
  if (kind === 'whisk') return `${line}<path d="M${x},${y + 26} L${x},${y + 80}" stroke="${OL}" stroke-width="12" stroke-linecap="round"/><path d="M${x},${y + 26} L${x},${y + 80}" stroke="#3dbb7b" stroke-width="6" stroke-linecap="round"/><path d="M${x},${y + 80} Q${x - 26},${y + 120} ${x},${y + 146} Q${x + 26},${y + 120} ${x},${y + 80} M${x},${y + 80} Q${x - 10},${y + 120} ${x},${y + 146} Q${x + 10},${y + 120} ${x},${y + 80}" fill="none" ${st(4)}/>`;
  return `${line}<circle cx="${x}" cy="${y + 64}" r="34" fill="#e8483b" ${st(5)}/><circle cx="${x}" cy="${y + 64}" r="22" fill="#2d2a30"/><path d="M${x},${y + 30} L${x},${y + 20}" ${st(6)}/>`;
}

function jar(x, y, w, h, lid, fill) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#fff" fill-opacity=".7" ${st(4.5)}/>
  <rect x="${x + 5}" y="${y + h * 0.35}" width="${w - 10}" height="${h * 0.6}" rx="7" fill="${fill}"/>
  <rect x="${x - 3}" y="${y - 12}" width="${w + 6}" height="14" rx="5" fill="${lid}" ${st(4)}/>`;
}

export function kitchenBG(kind = 'belt') {
  const floorTop = kind === 'belt' ? 520 : 470;
  const tiles = [];
  for (let x = 0; x < 1920; x += 80) tiles.push(`<path d="M${x},300 L${x},${floorTop - 40}" stroke="#ead2ad" stroke-width="3"/>`);
  for (let y = 300; y < floorTop - 40; y += 60) tiles.push(`<path d="M0,${y} L1920,${y}" stroke="#ead2ad" stroke-width="3"/>`);
  return S('0 0 1920 1080', `
  <defs>
    <radialGradient id="glow" cx="50%" cy="45%" r="65%"><stop offset="0" stop-color="#fff8e8" stop-opacity=".9"/><stop offset=".55" stop-color="#fff2d8" stop-opacity=".2"/><stop offset="1" stop-color="#d9a066" stop-opacity=".35"/></radialGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd3ff"/><stop offset="1" stop-color="#d8f1ff"/></linearGradient>
    <pattern id="floor" width="160" height="160" patternUnits="userSpaceOnUse"><rect width="160" height="160" fill="#f3d6a8"/><rect width="80" height="80" fill="#ecc592"/><rect x="80" y="80" width="80" height="80" fill="#ecc592"/></pattern>
  </defs>
  <rect width="1920" height="1080" fill="#fbe9cc"/>
  <rect y="300" width="1920" height="${floorTop - 340}" fill="#fff6e6"/>
  ${tiles.join('')}
  <rect y="${floorTop - 40}" width="1920" height="40" fill="#d98c4a" stroke="${OL}" stroke-width="5"/>
  <rect y="${floorTop}" width="1920" height="${1080 - floorTop}" fill="url(#floor)"/>
  <rect y="${floorTop}" width="1920" height="26" fill="#000" opacity=".08"/>
  <!-- window -->
  <rect x="800" y="40" width="320" height="230" rx="18" fill="url(#sky)" ${st(7)}/>
  <circle cx="1040" cy="100" r="30" fill="#ffd23f" ${st(4)}/>
  <path d="M850,170 q20,-30 50,-10 q20,-24 46,0 q26,0 22,22 l-118,0 q-16,-6 0,-12 Z" fill="#fff" ${st(4)}/>
  <path d="M960,40 L960,270 M800,155 L1120,155" stroke="${OL}" stroke-width="7"/>
  <path d="M780,30 Q800,150 770,280 L840,280 Q830,150 860,30 Z" fill="#e8483b" ${st(5)}/>
  <path d="M1140,30 Q1120,150 1150,280 L1080,280 Q1090,150 1060,30 Z" fill="#e8483b" ${st(5)}/>
  <path d="M790,70 h60 M786,120 h58 M784,170 h56 M782,220 h56 M1076,70 h60 M1080,120 h58 M1084,170 h56 M1088,220 h56" stroke="#fff" stroke-opacity=".5" stroke-width="6"/>
  <rect x="760" y="20" width="400" height="16" rx="8" fill="#d98c4a" ${st(5)}/>
  <!-- shelf (right) -->
  <rect x="1290" y="230" width="460" height="20" rx="6" fill="#d98c4a" ${st(5)}/>
  <path d="M1320,250 l0,26 l22,-26 M1720,250 l0,26 l-22,-26" fill="#d98c4a" ${st(4)}/>
  ${jar(1320, 170, 56, 60, '#f2b318', '#7fd36b')}${jar(1400, 148, 60, 82, '#e8483b', '#f2b45c')}
  <path d="M1490,230 L1500,170 L1580,170 L1590,230 Z" fill="#7fd6b0" ${st(5)}/><circle cx="1540" cy="200" r="12" fill="#fff" opacity=".7"/>
  ${jar(1620, 160, 60, 70, '#3c94dd', '#e8483b')}
  <path d="M1460,90 Q1460,40 1510,40 L1530,40 Q1580,40 1580,90 Q1580,130 1520,130 Q1460,130 1460,90 Z" fill="#fff" ${st(5)}/>
  <circle cx="1520" cy="86" r="34" fill="#fffaf2" ${st(4)}/><path d="M1520,86 L1520,64 M1520,86 L1536,94" ${st(5)}/>
  <!-- utensil rail (left) -->
  <rect x="200" y="56" width="480" height="12" rx="6" fill="#9aa6b8" ${st(4)}/>
  ${utensil(260, 'pan')}${utensil(370, 'whisk')}${utensil(470, 'ladle')}${utensil(570, 'spatula')}
  <!-- plants -->
  <path d="M90,${floorTop - 40} L80,${floorTop - 120} L140,${floorTop - 120} L130,${floorTop - 40} Z" fill="#e8483b" ${st(5)}/>
  ${leaf(96, floorTop - 150, -30, 1.8, '#3dbb7b')}${leaf(124, floorTop - 160, 25, 1.9, '#3dbb7b')}${leaf(110, floorTop - 180, 0, 1.6, '#7fd36b')}
  <path d="M1790,${floorTop - 40} L1780,${floorTop - 120} L1840,${floorTop - 120} L1830,${floorTop - 40} Z" fill="#3c94dd" ${st(5)}/>
  ${leaf(1796, floorTop - 150, -30, 1.8, '#3dbb7b')}${leaf(1824, floorTop - 160, 25, 1.9, '#3dbb7b')}${leaf(1810, floorTop - 180, 0, 1.6, '#7fd36b')}
  <rect width="1920" height="1080" fill="url(#glow)"/>
  `, 1920, 1080);
}

// Level-map points (in the 1920x1080 stage)
// Every stop sits on open grass of the painted village (map_village.jpg), away from the houses and the river.
export const MAP_POINTS = [
  [1370, 730], [1080, 770], [1290, 510], [990, 440], [740, 630], [470, 560], [720, 330], [1060, 230],
];

function house(x, y, roof, wall = '#fff4df', s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
  <ellipse cx="0" cy="54" rx="64" ry="10" fill="#000" opacity=".12"/>
  <rect x="-44" y="-6" width="88" height="60" rx="6" fill="${wall}" ${st(5)}/>
  <path d="M-58,0 L0,-50 L58,0 Z" fill="${roof}" ${st(5)}/>
  <rect x="-12" y="22" width="24" height="32" rx="5" fill="#d98c4a" ${st(4)}/>
  <rect x="-36" y="10" width="18" height="16" rx="3" fill="#8fd3ff" ${st(3.5)}/><rect x="18" y="10" width="18" height="16" rx="3" fill="#8fd3ff" ${st(3.5)}/></g>`;
}
function tree(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="40" rx="34" ry="8" fill="#000" opacity=".12"/>
  <rect x="-7" y="6" width="14" height="34" rx="5" fill="#a0612f" ${st(4)}/>
  <circle cx="0" cy="-10" r="32" fill="#4fbf6a" ${st(5)}/><circle cx="-10" cy="-20" r="9" fill="#7fd88a"/></g>`;
}

// A smooth path through the stops (Catmull-Rom turned into cubic curves), starting off the bottom of the screen.
function mapPathD() {
  const pts = MAP_POINTS;
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const t = 0.18;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1]}`;
  }
  return d;
}

// Only the path, to lay over the painted village.
export function mapPathSVG() {
  const d = mapPathD();
  return S('0 0 1920 1080', `
  <path d="${d}" fill="none" stroke="#000" stroke-opacity=".14" stroke-width="66" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 8)"/>
  <path d="${d}" fill="none" stroke="#7a5233" stroke-width="62" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#f3d9a6" stroke-width="50" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#fff6df" stroke-width="6" stroke-dasharray="18 24" stroke-linecap="round" opacity=".9"/>`, 1920, 1080).replace('<svg ', '<svg class="map-path" ');
}

export function mapBG() {
  const d = mapPathD();
  return S('0 0 1920 1080', `
  <defs><radialGradient id="mg" cx="50%" cy="50%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#2e7d4a" stop-opacity=".25"/></radialGradient></defs>
  <rect width="1920" height="1080" fill="#9be08f"/>
  <path d="M0,160 Q300,60 640,140 T1300,110 T1920,170 L1920,0 L0,0 Z" fill="#c7efff"/>
  <path d="M0,200 Q260,120 520,190 T1100,170 T1920,210 L1920,160 Q1500,90 1260,130 Q900,70 600,150 Q300,80 0,170 Z" fill="#7fcf74"/>
  <path d="M1920,330 C1700,380 1660,520 1800,640 C1880,720 1840,900 1920,960 Z" fill="#8fd3ff" ${st(5)}/>
  <path d="M1880,450 q-30,40 0,80 M1860,700 q-20,40 10,70" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".7"/>
  ${house(240, 820, '#e8483b')}${house(1720, 230, '#3c94dd', '#fff4df', .85)}${house(980, 260, '#f2b318', '#fff4df', .8)}${house(220, 470, '#3dbb7b', '#fff4df', .8)}${house(1640, 980, '#e8483b', '#fff4df', .7)}
  ${tree(120, 640)}${tree(600, 900, .9)}${tree(900, 960, 1.1)}${tree(1300, 980, .8)}${tree(1000, 420, .9)}${tree(1600, 420, 1)}${tree(560, 240, .9)}${tree(1240, 300, .8)}${tree(160, 300, .8)}${tree(850, 770, .7)}
  <path d="${d}" fill="none" stroke="${OL}" stroke-width="64" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#f7dfb2" stroke-width="52" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="20 26" stroke-linecap="round" opacity=".8"/>
  <rect width="1920" height="1080" fill="url(#mg)"/>`, 1920, 1080);
}

export function svgURL(svg) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
