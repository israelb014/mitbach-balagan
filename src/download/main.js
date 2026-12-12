import '../common/common.css';
import './download.css';
import QRCode from 'qrcode';
import { chefSVG } from '../common/chefs.js';
import { artImg, chefURL, artURL } from '../common/artimg.js';
import { REPO, PAGES_URL } from '../common/net.js';

const $ = (s) => document.querySelector(s);
const OL = '#3b2416';
const DL = `https://github.com/${REPO}/releases/latest/download/`;
const PAGE_URL = PAGES_URL + 'download/';

// ------------------------------------------------------------ icons (inline SVG)
const ICON = {
  play: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M30,16 L84,50 L30,84 Z" fill="currentColor" stroke="${OL}" stroke-width="8" stroke-linejoin="round"/></svg>`,
  download: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50,12 L50,60 M30,42 L50,62 L70,42" fill="none" stroke="${OL}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M16,68 L16,84 L84,84 L84,68" fill="none" stroke="${OL}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  wrench: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M62,14 A22,22 0 0 0 44,44 L14,74 A8,8 0 0 0 26,86 L56,56 A22,22 0 0 0 86,38 L72,46 L58,42 L54,28 Z" fill="currentColor" stroke="${OL}" stroke-width="7" stroke-linejoin="round"/></svg>`,
  list: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M36,28 H82 M36,50 H82 M36,72 H82" stroke="${OL}" stroke-width="10" stroke-linecap="round"/><circle cx="18" cy="28" r="7" fill="${OL}"/><circle cx="18" cy="50" r="7" fill="${OL}"/><circle cx="18" cy="72" r="7" fill="${OL}"/></svg>`,
  star: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50,8 L62,36 L92,38 L68,58 L76,88 L50,72 L24,88 L32,58 L8,38 L38,36 Z" fill="#ffd23f" stroke="${OL}" stroke-width="8" stroke-linejoin="round"/></svg>`,
  android: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M30,24 L22,12 M70,24 L78,12" stroke="${OL}" stroke-width="6" stroke-linecap="round"/>
    <path d="M18,48 Q18,20 50,20 Q82,20 82,48 Z" fill="#7fd36b" stroke="${OL}" stroke-width="6" stroke-linejoin="round"/>
    <circle cx="36" cy="36" r="5" fill="${OL}"/><circle cx="64" cy="36" r="5" fill="${OL}"/>
    <rect x="18" y="52" width="64" height="34" rx="9" fill="#7fd36b" stroke="${OL}" stroke-width="6"/></svg>`,
  windows: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M12,20 L46,15 L46,47 L12,47 Z" fill="#3c94dd" stroke="${OL}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M54,14 L88,9 L88,47 L54,47 Z" fill="#7fd36b" stroke="${OL}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M12,55 L46,55 L46,86 L12,81 Z" fill="#ffd23f" stroke="${OL}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M54,55 L88,55 L88,92 L54,87 Z" fill="#e8483b" stroke="${OL}" stroke-width="6" stroke-linejoin="round"/></svg>`,
  linux: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M50,8 C32,8 28,26 28,40 C28,52 16,62 16,76 C16,90 34,94 50,94 C66,94 84,90 84,76 C84,62 72,52 72,40 C72,26 68,8 50,8 Z" fill="#3b3a44" stroke="${OL}" stroke-width="6"/>
    <path d="M50,40 C38,40 32,54 32,68 C32,82 40,88 50,88 C60,88 68,82 68,68 C68,54 62,40 50,40 Z" fill="#fff"/>
    <circle cx="42" cy="26" r="6" fill="#fff"/><circle cx="58" cy="26" r="6" fill="#fff"/><circle cx="43" cy="27" r="3" fill="${OL}"/><circle cx="57" cy="27" r="3" fill="${OL}"/>
    <path d="M42,36 Q50,30 58,36 Q50,44 42,36 Z" fill="#f2b318" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>
    <ellipse cx="34" cy="92" rx="13" ry="6" fill="#f2b318" stroke="${OL}" stroke-width="4"/><ellipse cx="66" cy="92" rx="13" ry="6" fill="#f2b318" stroke="${OL}" stroke-width="4"/></svg>`,
  tv: `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="8" y="16" width="84" height="56" rx="8" fill="#3c94dd" stroke="${OL}" stroke-width="6"/><rect x="17" y="25" width="66" height="38" rx="4" fill="#fff8ec" stroke="${OL}" stroke-width="4"/><path d="M40,36 L62,44 L40,52 Z" fill="#e8483b" stroke="${OL}" stroke-width="4" stroke-linejoin="round"/><path d="M34,86 L66,86 M50,72 L50,86" stroke="${OL}" stroke-width="7" stroke-linecap="round"/></svg>`,
  shield: `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50,8 L84,20 L84,48 C84,70 68,86 50,92 C32,86 16,70 16,48 L16,20 Z" fill="currentColor" stroke="${OL}" stroke-width="7" stroke-linejoin="round"/><path d="M34,50 L46,62 L68,38" fill="none" stroke="${OL}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

document.querySelectorAll('[data-icon]').forEach((n) => (n.innerHTML = ICON[n.dataset.icon] || ''));

// ------------------------------------------------------------ chefs
$('#chefs').innerHTML = [0, 1, 2, 3].map((i) => `<div class="chef-wrap" style="--d:${i * 0.12}s">${artImg(chefURL(i, i % 2 ? 'idle' : 'cheer'), chefSVG(i, { pose: i % 2 ? 'wave' : 'up' }), 'chef')}</div>`).join('');
// the painted kitchen behind the page
document.querySelector('.bg-glow').style.setProperty('--paint', `url("${new URL(artURL('backgrounds/kitchen_belt.jpg'), location.href).href}")`);

// ------------------------------------------------------------ platforms
const PLATFORMS = [
  {
    id: 'android', name: 'אנדרואיד', sub: 'טלפון או טאבלט · APK', file: 'mitbach-balagan.apk', color: '#3dbb7b',
    steps: [
      'מורידים את קובץ ה-APK ופותחים אותו מההתראה או מתיקיית ההורדות.',
      'אם מופיעה הודעה, מאשרים לדפדפן "להתקין אפליקציות ממקורות לא ידועים".',
      'לוחצים "התקנה". בפעם הבאה האפליקציה תציע לעדכן לבד.',
    ],
  },
  {
    id: 'windows', name: 'ווינדוס', sub: 'מחשב או טלוויזיה · EXE', file: 'mitbach-balagan-setup.exe', color: '#3c94dd',
    steps: [
      'מורידים ומריצים את קובץ ההתקנה.',
      'אם מופיע מסך כחול של SmartScreen לוחצים "מידע נוסף" ואז "הפעל בכל זאת".',
      'המשחק נפתח במסך מלא. F11 יוצא ממסך מלא.',
    ],
  },
  {
    id: 'linux', name: 'לינוקס', sub: 'כל הפצה · AppImage', file: 'mitbach-balagan.AppImage', color: '#f2b318',
    steps: [
      'מורידים את קובץ ה-AppImage.',
      'נותנים לו הרשאת הרצה: קליק ימני ← מאפיינים ← "לאפשר הרצה", או בטרמינל:',
      'לחיצה כפולה על הקובץ ומשחקים.',
    ],
    code: 'chmod +x mitbach-balagan.AppImage',
  },
];

function detectOS() {
  const ua = navigator.userAgent || '';
  const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(plat) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Win/i.test(plat) || /Windows/i.test(ua)) return 'windows';
  if (/Mac/i.test(plat)) return 'mac';
  if (/Linux|X11|CrOS/i.test(plat + ua)) return 'linux';
  return null;
}
const os = detectOS();
const ordered = [...PLATFORMS].sort((a, b) => (b.id === os) - (a.id === os));

function renderCards(sizes = {}) {
  $('#cards').innerHTML = ordered.map((p, i) => `
    <article class="card ${p.id === os ? 'rec' : ''}" style="--c:${p.color};--pc:${p.color};--d:${0.15 + i * 0.1}s">
      ${p.id === os ? `<div class="ribbon">${ICON.star}מומלץ למכשיר שלך</div>` : ''}
      <div class="card-top">
        <div class="pf-icon">${ICON[p.id]}</div>
        <div class="pf-text"><h3>${p.name}</h3><div class="sub">${p.sub}</div></div>
      </div>
      <div class="size" ${sizes[p.file] ? '' : 'hidden'}>גודל: <b dir="ltr">${sizes[p.file] || ''}</b></div>
      <a class="btn dl-btn" href="${DL + p.file}" download>${ICON.download}<span>הורדה ל${p.name}</span></a>
    </article>`).join('');
}
renderCards();

$('#howto').innerHTML = ordered.map((p, i) => `
  <article class="how" style="--c:${p.color};--d:${0.2 + i * 0.1}s">
    <h3><span class="mini">${ICON[p.id]}</span>${p.name}</h3>
    <ol>${p.steps.map((s, k) => `<li>${s}${p.code && k === 1 ? `<code dir="ltr">${p.code}</code>` : ''}</li>`).join('')}</ol>
  </article>`).join('');

if (os === 'ios' || os === 'mac') {
  const n = $('#os-note');
  n.hidden = false;
  n.textContent = os === 'ios' ? 'באייפון ובאייפד משחקים בדפדפן – וגם אפשר להשתמש בטלפון כשלט.' : 'במק משחקים בדפדפן, בחינם וללא התקנה.';
  $('#play').classList.add('rec-play');
}

// ------------------------------------------------------------ latest release (silent fallback to static links)
function fmtSize(bytes) {
  const mb = bytes / (1024 * 1024);
  return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} MB`;
}
(async () => {
  try {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 8000);
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal });
    clearTimeout(to);
    if (!res.ok) return;
    const rel = await res.json();
    const sizes = {};
    for (const a of rel.assets || []) sizes[a.name] = fmtSize(a.size);
    renderCards(sizes);
    const v = String(rel.tag_name || '').replace(/^v/, '');
    const date = rel.published_at ? new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(rel.published_at)) : '';
    if (v) {
      const el = $('#version');
      el.innerHTML = `<i></i>גרסה <b dir="ltr">${v}</b>${date ? ` · ${date}` : ''}`;
      el.hidden = false;
    }
  } catch (e) { /* offline or rate-limited: keep the static links */ }
})();

// ------------------------------------------------------------ QR of this page
$('#page-url').href = PAGE_URL;
$('#page-url').textContent = PAGE_URL.replace('https://', '');
QRCode.toString(PAGE_URL, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: OL, light: '#ffffff' } }).then((svg) => ($('#qr').innerHTML = svg));
