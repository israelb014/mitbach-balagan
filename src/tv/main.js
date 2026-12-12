// /tv/ – the short address typed in the TV box's Downloader app: starts the APK download by itself,
// and has one big, already-focused "הורדה" button (OK on the remote) in case the automatic start is blocked.
import '../common/common.css';
import './tv.css';
import { chefSVG } from '../common/chefs.js';
import { artImg, chefURL, artURL } from '../common/artimg.js';
import { REPO } from '../common/net.js';

const APK = `https://github.com/${REPO}/releases/latest/download/mitbach-balagan.apk`;
const $ = (s) => document.querySelector(s);
const OL = '#3b2416';

$('#chefs').innerHTML = [0, 1, 2, 3].map((i) => `<div class="chef-wrap" style="--d:${i * 0.12}s">${artImg(chefURL(i, i % 2 ? 'idle' : 'cheer'), chefSVG(i, { pose: i % 2 ? 'wave' : 'up' }), 'chef')}</div>`).join('');
// the painted kitchen behind the page
document.querySelector('.bg-glow').style.setProperty('--paint', `url("${new URL(artURL('backgrounds/kitchen_belt.jpg'), location.href).href}")`);
$('#dl-ic').innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50,10 L50,60 M28,40 L50,62 L72,40" fill="none" stroke="${OL}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M14,68 L14,86 L86,86 L86,68" fill="none" stroke="${OL}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const dl = $('#dl');
dl.href = APK;
dl.focus();
// D-pad: there is only one thing to press, keep the focus on it
addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) { e.preventDefault(); dl.focus(); } });

const start = () => { $('#status').textContent = 'ההורדה התחילה. אם לא – לוחצים OK על "הורדה".'; location.href = APK; };
if (!/[?&]nodl\b/.test(location.search)) setTimeout(start, 1200);
