import '../common/common.css';
import './controller.css';
import Peer from 'peerjs';
import { Capacitor } from '@capacitor/core';
import { CHEFS } from '../game/data.js';
import { chefFaceSVG } from '../common/chefs.js';
import { artImg, faceURL } from '../common/artimg.js';
import { ICONS, UI } from '../common/art.js';
import { PEER_PREFIX, PEER_OPTS } from '../common/net.js';
import { initAudio, sfx } from '../common/audio.js';
import { initUpdater } from '../common/updater.js';

const $ = (s) => document.querySelector(s);
const KEY = 'mb-ctrl-v1';
const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
const st = {
  cid: saved.cid || (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()),
  room: '',
  chef: saved.chef ?? 0,
  name: saved.name || '',
  customName: !!saved.customName,
  joined: false,
  wantJoin: false,
  taken: [],
  ui: null,
};
const persist = () => localStorage.setItem(KEY, JSON.stringify({ cid: st.cid, chef: st.chef, name: st.name, customName: st.customName, room: st.room, joined: st.joined }));

const urlRoom = new URLSearchParams(location.search).get('room');
st.room = (urlRoom || saved.room || '').replace(/\D/g, '').slice(0, 4);
if (!st.name) st.name = CHEFS[st.chef].name;

// ------------------------------------------------------------ join view
const roomInput = $('#room');
const nameInput = $('#name');
roomInput.value = st.room;
nameInput.value = st.name;

function renderPick() {
  $('#chef-pick').innerHTML = CHEFS.map((c) => {
    const taken = st.taken.includes(c.id) && !(st.joined && c.id === st.chef);
    return `<button class="pick ${c.id === st.chef ? 'sel' : ''} ${taken ? 'taken' : ''}" data-chef="${c.id}" aria-label="${c.name}" style="--c:${c.color}">${artImg(faceURL(c.id), chefFaceSVG(c.id), 'face')}<b>${c.name}</b></button>`;
  }).join('');
  $('#btn-join').textContent = st.joined ? 'חזרה לשלט' : 'הצטרפות';
}

$('#chef-pick').addEventListener('click', (e) => {
  const b = e.target.closest('.pick');
  if (!b || b.classList.contains('taken')) return;
  initAudio(); sfx.pop();
  st.chef = Number(b.dataset.chef);
  if (!st.customName) { st.name = CHEFS[st.chef].name; nameInput.value = st.name; }
  if (st.joined) send({ t: 'chef', chef: st.chef });
  persist();
  renderPick();
});
nameInput.addEventListener('input', () => {
  st.name = nameInput.value.trim().slice(0, 12);
  st.customName = !!st.name && st.name !== CHEFS[st.chef].name;
  persist();
});
roomInput.addEventListener('input', () => {
  roomInput.value = roomInput.value.replace(/\D/g, '').slice(0, 4);
  if (roomInput.value.length === 4 && roomInput.value !== st.room) { st.room = roomInput.value; st.joined = false; persist(); connect(); }
});
$('#btn-join').addEventListener('click', () => {
  initAudio(); sfx.pop();
  if (st.joined) {
    if (st.name) send({ t: 'name', name: st.name });
    showPad();
    return;
  }
  if (roomInput.value.length !== 4) { status('הקלידו קוד בן 4 ספרות', true); roomInput.focus(); return; }
  if (!st.name) { st.name = CHEFS[st.chef].name; nameInput.value = st.name; }
  st.room = roomInput.value;
  st.wantJoin = true;
  persist();
  if (conn && conn.open) sendHello();
  else connect();
  status('מצטרף...');
  requestWakeLock();
  goFullscreen();
});

function status(text, bad) {
  const n = $('#room-status');
  n.textContent = text || '';
  n.classList.toggle('bad', !!bad);
}

// ------------------------------------------------------------ connection
let peer = null, conn = null, lastMsg = 0, retryTimer = null, backoff = 1200;

function ensurePeer() {
  if (peer && !peer.destroyed) return Promise.resolve(peer);
  return new Promise((resolve) => {
    peer = new Peer(PEER_OPTS);
    peer.on('open', () => resolve(peer));
    peer.on('disconnected', () => { setTimeout(() => { if (peer && !peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch {} }, 1000); });
    peer.on('error', (err) => {
      const t = err && err.type;
      if (t === 'peer-unavailable') {
        status('לא מצאנו את החדר. בדקו את הקוד במסך', true);
        scheduleRetry(3000);
      } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(t)) {
        try { peer.destroy(); } catch {}
        peer = null;
        scheduleRetry(2500);
      }
    });
  });
}

async function connect() {
  clearTimeout(retryTimer);
  if (st.room.length !== 4) return;
  if (!st.joined) status('מתחבר לחדר...');
  const p = await ensurePeer();
  if (conn) { try { conn.close(); } catch {} }
  const c = p.connect(PEER_PREFIX + st.room, { reliable: true, serialization: 'json' });
  conn = c;
  c.on('open', () => {
    if (conn !== c) return;
    backoff = 1200;
    lastMsg = Date.now();
    showReconnect(false);
    if (st.joined || st.wantJoin) sendHello();
    else { send({ t: 'peek' }); status('מחובר! בחרו שף ולחצו הצטרפות'); }
  });
  c.on('data', (m) => { if (conn === c) onMessage(m); });
  const lost = () => {
    if (conn !== c) return;
    conn = null;
    if (st.joined) showReconnect(true);
    scheduleRetry(backoff);
    backoff = Math.min(5000, backoff * 1.5);
  };
  c.on('close', lost);
  c.on('error', lost);
}

function scheduleRetry(ms) {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(connect, ms);
}

function send(m) { if (conn && conn.open) { try { conn.send(m); } catch {} } }
function sendHello() { send({ t: 'hello', cid: st.cid, chef: st.chef, name: st.name, v: 1 }); }

function onMessage(m) {
  lastMsg = Date.now();
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'info':
      st.taken = m.taken || [];
      if (!st.joined && st.taken.includes(st.chef)) {
        const free = [0, 1, 2, 3].find((i) => !st.taken.includes(i));
        if (free != null) { st.chef = free; if (!st.customName) { st.name = CHEFS[free].name; nameInput.value = st.name; } }
      }
      renderPick();
      break;
    case 'welcome':
      st.chef = m.chef; st.name = m.name;
      nameInput.value = st.name;
      const first = !st.joined;
      st.joined = true; st.wantJoin = false;
      persist();
      renderPick();
      if (first) { sfx.join(); showPad(); vibrate([30, 40, 30]); }
      renderWho();
      break;
    case 'ui':
      st.ui = m;
      renderButton();
      break;
    case 'full':
      st.wantJoin = false;
      status('החדר מלא – כבר יש 4 שפים', true);
      break;
    case 'kicked':
      st.joined = false; persist();
      showJoin();
      status('הוצאתם מהמשחק. אפשר להצטרף שוב');
      break;
  }
}

setInterval(() => {
  if (!conn || !conn.open) return;
  send({ t: 'ping' });
  if (Date.now() - lastMsg > 7000) {
    // silent connection: start over
    try { conn.close(); } catch {}
    conn = null;
    if (st.joined) showReconnect(true);
    scheduleRetry(300);
  }
}, 2000);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    requestWakeLock();
    if (!conn || !conn.open) { scheduleRetry(50); }
  }
});

function showReconnect(on) {
  $('#reconnect').classList.toggle('hidden', !on);
  $('#dot').classList.toggle('off', on);
}

// ------------------------------------------------------------ pad view
function showPad() {
  $('#join').classList.add('hidden');
  $('#pad').classList.remove('hidden');
  renderWho();
  renderButton();
  sizeFx();
}
function showJoin() {
  $('#pad').classList.add('hidden');
  $('#join').classList.remove('hidden');
  renderPick();
}
function renderWho() {
  const c = CHEFS[st.chef];
  $('#who-face').innerHTML = artImg(faceURL(st.chef), chefFaceSVG(st.chef), 'face');
  $('#who-name').textContent = st.name;
  document.body.style.setProperty('--chef', c.color);
  document.body.style.setProperty('--chef-dark', c.dark);
}
function renderButton() {
  const u = st.ui || { label: 'שלום!', icon: 'wave', active: true, hint: '' };
  const icon = ICONS[u.icon] || ICONS.wave;
  const ic = $('#bb-icon');
  if (ic.dataset.icon !== u.icon) {
    ic.dataset.icon = u.icon;
    ic.innerHTML = icon;
    ic.classList.remove('swap'); void ic.offsetWidth; ic.classList.add('swap');
  }
  $('#bb-label').textContent = u.label;
  $('#big-btn').classList.toggle('idle', !u.active);
  $('#pad-hint').textContent = u.hint || '';
  $('#pad-tools').classList.toggle('hidden', u.screen === 'game');
  // character select: arrows (and a swipe on the big button) change the chef
  $('.pad-wrap').classList.toggle('arrows', !!u.arrows);
  $('#cyc-l').classList.toggle('hidden', !u.arrows);
  $('#cyc-r').classList.toggle('hidden', !u.arrows);
  $('#hold-arc').style.setProperty('--h', u.hold || 0);
}
$('#cyc-l').innerHTML = UI.arrowL;
$('#cyc-r').innerHTML = UI.arrowR;
function cycle(dir) { initAudio(); sfx.pop(); vibrate(15); send({ t: 'cycle', dir }); }
$('#cyc-l').addEventListener('click', () => cycle(-1));
$('#cyc-r').addEventListener('click', () => cycle(1));

const bigBtn = $('#big-btn');
let isDown = false, swipeX = 0, swiped = false;
bigBtn.addEventListener('pointermove', (e) => {
  if (!isDown || swiped || !(st.ui && st.ui.arrows)) return;
  const dx = e.clientX - swipeX;
  if (Math.abs(dx) > 50) { swiped = true; cycle(dx < 0 ? -1 : 1); }
});
bigBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  initAudio();
  if (isDown) return;
  isDown = true;
  swipeX = e.clientX; swiped = false;
  try { bigBtn.setPointerCapture(e.pointerId); } catch {}
  send({ t: 'down' });
  bigBtn.classList.add('down');
  bigBtn.classList.remove('boing'); void bigBtn.offsetWidth; bigBtn.classList.add('boing');
  vibrate(st.ui && st.ui.active ? 35 : 15);
  sfx.pop();
  burst();
});
const release = () => {
  if (!isDown) return;
  isDown = false;
  send({ t: 'up' });
  bigBtn.classList.remove('down');
};
bigBtn.addEventListener('pointerup', release);
bigBtn.addEventListener('pointercancel', release);
bigBtn.addEventListener('lostpointercapture', release);
bigBtn.addEventListener('contextmenu', (e) => e.preventDefault());

$('#btn-change').addEventListener('click', () => showJoin());
$('#btn-leave').addEventListener('click', () => {
  send({ t: 'leave' });
  st.joined = false; persist();
  showJoin();
  status('יצאתם מהמשחק');
});

function vibrate(p) { try { navigator.vibrate && navigator.vibrate(p); } catch {} }

// particles on the phone
const fx = $('#fx');
const fctx = fx.getContext('2d');
let parts = [];
function sizeFx() {
  const r = fx.getBoundingClientRect();
  const d = Math.min(2, devicePixelRatio || 1);
  fx.width = r.width * d; fx.height = r.height * d;
  fctx.setTransform(d, 0, 0, d, 0, 0);
}
addEventListener('resize', sizeFx);
function burst() {
  const r = fx.getBoundingClientRect();
  const b = bigBtn.getBoundingClientRect();
  const cx = b.left - r.left + b.width / 2, cy = b.top - r.top + b.height / 2;
  const cols = ['#ffd23f', '#fff', CHEFS[st.chef].color, '#3dbb7b'];
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, sp = 300 + Math.random() * 400;
    const rr = b.width * 0.42;
    parts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6, t: 0, s: 6 + Math.random() * 8, c: cols[i % 4], rot: Math.random() * 6 });
  }
}
let lt = performance.now();
function fxLoop(now) {
  const dt = Math.min(0.05, (now - lt) / 1000); lt = now;
  const r = fx.getBoundingClientRect();
  fctx.clearRect(0, 0, r.width, r.height);
  parts = parts.filter((p) => (p.t += dt) < p.life);
  for (const p of parts) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; p.rot += dt * 8;
    fctx.save(); fctx.globalAlpha = 1 - p.t / p.life; fctx.translate(p.x, p.y); fctx.rotate(p.rot);
    fctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? p.s * 0.45 : p.s; fctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    fctx.closePath(); fctx.fillStyle = p.c; fctx.fill(); fctx.lineWidth = 2; fctx.strokeStyle = '#3b2416'; fctx.stroke();
    fctx.restore();
  }
  requestAnimationFrame(fxLoop);
}
requestAnimationFrame(fxLoop);

// keep the screen awake while playing
let wakeLock = null;
async function requestWakeLock() {
  try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); } catch {}
}
function goFullscreen() {
  if (Capacitor.isNativePlatform()) return;
  const d = document.documentElement;
  if (!document.fullscreenElement && d.requestFullscreen && matchMedia('(pointer: coarse)').matches) d.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}

// ------------------------------------------------------------ boot
renderPick();
if (Capacitor.isNativePlatform()) {
  import('@capacitor/screen-orientation').then(({ ScreenOrientation }) => ScreenOrientation.lock({ orientation: 'portrait' })).catch(() => {});
}
if (st.room.length === 4) {
  // came back to the same room (page reload): rejoin straight away
  if (saved.joined && saved.room === st.room) { st.wantJoin = true; st.joined = true; showPad(); showReconnect(true); }
  connect();
}
initUpdater();
