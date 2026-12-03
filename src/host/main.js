import '../common/common.css';
import './host.css';
import QRCode from 'qrcode';
import { Capacitor } from '@capacitor/core';
import { Engine, starsFor } from '../game/engine.js';
import { LEVELS, CHEFS, ACTIONS, RECIPES } from '../game/data.js';
import { chefSVG, chefFaceSVG } from '../common/chefs.js';
import { FOOD, UI, ICONS, STATIONS, ORDER_SPRITE, PART_SPRITE, mapBG, MAP_POINTS, svgURL } from '../common/art.js';
import { initAudio, sfx, setSound, setMusic, startMusic, setMusicMode } from '../common/audio.js';
import { controllerURL, isNativeShell } from '../common/net.js';
import { initUpdater, APP_VERSION } from '../common/updater.js';
import { Renderer } from './render.js';
import { loadSprites } from './sprites.js';
import { HostNet } from './net-host.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// ------------------------------------------------------------ save data
const SAVE_KEY = 'mb-save-v1';
const save = Object.assign({ stars: [0, 0, 0, 0, 0, 0, 0, 0], easy: true, sound: true, music: true, level: 0, tut: false }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
const persist = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));
const unlocked = (i) => i === 0 || save.stars[i - 1] > 0;
const URLP = new URLSearchParams(location.search);
const COARSE = matchMedia('(pointer: coarse)').matches;

// ------------------------------------------------------------ stage scaling
const stage = $('#stage');
const renderer = new Renderer($('#game'));
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transformOrigin = '50% 50%';
  stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  renderer.resize(innerWidth, innerHeight);
}
addEventListener('resize', fit);

// ------------------------------------------------------------ static icons
$$('[data-act="settings"]').forEach((b) => (b.innerHTML = b.classList.contains('icon-btn') ? UI.gear : b.innerHTML));
$$('.icon-btn[data-act="back"]').forEach((b) => (b.innerHTML = UI.home));
$$('[data-act="fullscreen"]').forEach((b) => (b.innerHTML = `<svg viewBox="0 0 100 100"><path d="M16,38 V16 H38 M62,16 H84 V38 M84,62 V84 H62 M38,84 H16 V62" fill="none" stroke="#3b2416" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>`));
$('#btn-pause').innerHTML = UI.menu;
$('.ic-dl').innerHTML = UI.download;
if (isNativeShell()) $('#dl-link').remove(); // the installed apps update themselves
$$('[data-act="closeSettings"]').forEach((b) => (b.innerHTML = UI.close));
$$('.ic-home').forEach((n) => (n.innerHTML = UI.home));
$$('.ic-play').forEach((n) => (n.innerHTML = UI.play));
$('.ic-sound').innerHTML = UI.sound;
$('.ic-music').innerHTML = UI.music;
$('.sp-star').innerHTML = UI.star();
$('#version').textContent = 'v' + APP_VERSION;
$('#map-bg').innerHTML = `<img alt="" src="${svgURL(mapBG())}">`;
$('#local-hint').innerHTML = `
  <span>${UI.phone} סורקים עם הטלפון</span>
  <span>${UI.keyboard} <kbd>Space</kbd><kbd>Enter</kbd><kbd>A</kbd><kbd>L</kbd></span>
  <span>${UI.gamepad} כל כפתור בשלט</span>`;

// ------------------------------------------------------------ players
// player: { chef, name, src, cid?, ready, connected, down, holdStart, holdFired, ui }
let players = [];
let screen = 'lobby';
let engine = null;
let gamePlayers = [];
let paused = false;
let countdown = 0;
let selLevel = Math.min(save.level || 0, 7);
let completeChoice = 'next';
let lastResult = null;

function freeChef(pref) {
  const used = new Set(players.map((p) => p.chef));
  if (pref != null && pref >= 0 && pref < 4 && !used.has(pref)) return pref;
  for (let i = 0; i < 4; i++) if (!used.has(i)) return i;
  return -1;
}

function addPlayer(src, chef, name, cid) {
  if (players.length >= 4) return null;
  const c = freeChef(chef);
  if (c < 0) return null;
  const p = { chef: c, name: (name || '').trim().slice(0, 12) || CHEFS[c].name, customName: !!(name && name.trim() && name.trim() !== CHEFS[chef]?.name), src, cid, ready: false, connected: true, down: false, holdStart: 0, holdFired: false, ui: '' };
  players.push(p);
  sfx.join();
  refreshPlayers();
  return p;
}

function removePlayer(p) {
  players = players.filter((x) => x !== p);
  if (p.cid) net.send(p.cid, { t: 'kicked' });
  refreshPlayers();
}

function playerBySrc(src) { return players.find((p) => p.src === src); }

function refreshPlayers() {
  renderSlots();
  renderPedestals();
  broadcastInfo();
}

// ------------------------------------------------------------ networking (phones)
const net = new HostNet({
  onCode(code) {
    $('#room-code').textContent = code;
    const url = controllerURL(code);
    QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#3b2416', light: '#ffffff' } }).then((svg) => ($('#qr').innerHTML = svg));
  },
  onStatus(s) {
    const n = $('#net-status');
    n.classList.toggle('online', s === 'online');
    n.querySelector('span').textContent = s === 'online' ? 'מוכן לשלטים' : 'מתחבר...';
  },
  onPeek(conn) { net.sendConn(conn, infoMsg()); },
  onHello(cid, msg) {
    let p = players.find((x) => x.cid === cid);
    if (p) {
      p.connected = true;
      if (screen !== 'game' && msg.chef != null && msg.chef !== p.chef && freeChef(msg.chef) === msg.chef) p.chef = msg.chef;
      if (msg.name) p.name = String(msg.name).slice(0, 12);
    } else {
      if (screen === 'game' || screen === 'complete') {
        // late joiners wait for the next level
      }
      p = addPlayer('phone:' + cid, msg.chef, msg.name, cid);
      if (!p) { net.send(cid, { t: 'full' }); return; }
    }
    net.send(cid, { t: 'welcome', chef: p.chef, name: p.name });
    p.ui = '';
    refreshPlayers();
  },
  onDown(cid) { inputDown('phone:' + cid); },
  onUp(cid) { inputUp('phone:' + cid); },
  onChef(cid, chef) {
    const p = players.find((x) => x.cid === cid);
    if (!p || screen === 'game') return;
    if (freeChef(chef) === chef) {
      const wasDefault = !p.customName;
      p.chef = chef;
      if (wasDefault) p.name = CHEFS[chef].name;
      net.send(cid, { t: 'welcome', chef: p.chef, name: p.name });
      sfx.pop();
      refreshPlayers();
    }
  },
  onName(cid, name) {
    const p = players.find((x) => x.cid === cid);
    if (p && name) { p.name = String(name).slice(0, 12); p.customName = true; refreshPlayers(); }
  },
  onQuit(cid) {
    const p = players.find((x) => x.cid === cid);
    if (p && screen !== 'game') removePlayer(p);
  },
  onLeave(cid) {
    const p = players.find((x) => x.cid === cid);
    if (!p) return;
    p.connected = false;
    p.down = false;
    refreshPlayers();
    // phones that never come back are removed while in the menus
    setTimeout(() => {
      if (!p.connected && screen !== 'game' && players.includes(p)) removePlayer(p);
    }, 25000);
  },
});

function infoMsg() {
  return { t: 'info', taken: players.map((p) => p.chef), screen };
}
function broadcastInfo() { net.broadcast(infoMsg()); }

// what each phone shows right now
function uiFor(p) {
  if (screen === 'game') {
    const gi = gamePlayers.indexOf(p);
    if (gi < 0) return { label: 'מחכים לשלב הבא', icon: 'wave', active: false, hint: '' };
    if (paused) return { label: 'ממשיכים', icon: 'play', active: true, hint: 'הפסקה' };
    if (!engine || countdown > 0) return { label: 'מוכנים?', icon: 'wave', active: false, hint: '' };
    const u = engine.uiFor(gi);
    return { label: ACTIONS[u.action].word, icon: ACTIONS[u.action].icon, active: u.active, hint: '' };
  }
  if (screen === 'lobby') return { label: 'שלום!', icon: 'wave', active: true, hint: 'לחיצה ארוכה – מתחילים' };
  if (screen === 'select') return { label: p.ready ? 'מוכן!' : 'מוכן?', icon: 'check', active: !p.ready, hint: p.ready ? 'מחכים לכולם' : 'לוחצים כשמוכנים' };
  if (screen === 'map') return { label: 'מתחילים', icon: 'play', active: true, hint: 'לחיצה – שלב אחר · ארוכה – מתחילים' };
  if (screen === 'complete') return { label: completeChoice === 'next' ? 'שלב הבא' : 'שוב', icon: completeChoice === 'next' ? 'next' : 'retry', active: true, hint: 'לחיצה – להחליף · ארוכה – לבחור' };
  return { label: '', icon: 'wave', active: false, hint: '' };
}

function syncPhones() {
  for (const p of players) {
    if (!p.cid) continue;
    const u = uiFor(p);
    u.screen = screen;
    const key = JSON.stringify(u);
    if (key !== p.ui) {
      p.ui = key;
      net.send(p.cid, { t: 'ui', ...u });
    }
  }
}

// ------------------------------------------------------------ input
const HOLD_TIME = 0.9;

function inputDown(src) {
  initAudio();
  let p = playerBySrc(src);
  if (!p) {
    if (src.startsWith('phone:')) return;
    if (screen === 'lobby' || screen === 'select' || screen === 'map') {
      p = addPlayer(src);
      if (p) waveSlot(p);
    }
    return;
  }
  // in a level every press counts, even if a key-up got lost (tab switch, focus change...)
  if (p.down && screen !== 'game') return;
  p.down = true;
  p.holdStart = performance.now();
  p.holdFired = false;
  switch (screen) {
    case 'game':
      if (paused) { setPaused(false); return; }
      if (engine && countdown <= 0) {
        const gi = gamePlayers.indexOf(p);
        if (gi >= 0) {
          const ok = engine.press(gi);
          if (tut) tutPress(ok);
          pressFx(p);
        }
      }
      break;
    case 'lobby': waveSlot(p); sfx.wave(); break;
    case 'select':
      p.ready = !p.ready;
      p.ready ? sfx.ready2() : sfx.click();
      renderPedestals();
      checkAllReady();
      break;
  }
}

function inputUp(src) {
  const p = playerBySrc(src);
  if (!p || !p.down) return;
  p.down = false;
  if (p.holdFired) return;
  if (screen === 'map') { cycleLevel(1); }
  if (screen === 'complete') { completeChoice = completeChoice === 'next' ? 'retry' : 'next'; renderCompleteChoice(); sfx.click(); }
}

function updateHolds() {
  const now = performance.now();
  let best = 0;
  for (const p of players) {
    if (!p.down || p.holdFired) continue;
    const k = (now - p.holdStart) / 1000 / HOLD_TIME;
    if (screen === 'lobby' || screen === 'map' || screen === 'complete') {
      best = Math.max(best, Math.min(1, k));
      if (k >= 1) { p.holdFired = true; primaryAction(); }
    }
  }
  $$('.screen:not(.hidden) .hold').forEach((b) => {
    const isTarget = screen !== 'complete' || b.dataset.act === completeChoice;
    b.style.setProperty('--hold', isTarget ? best : 0);
  });
}

function primaryAction() {
  if (screen === 'lobby') act('start');
  else if (screen === 'select') act('toMap');
  else if (screen === 'map') act('play');
  else if (screen === 'complete') act(completeChoice);
  else if (screen === 'game') setPaused(!paused);
}

// keyboard
const KEYS = { Space: 'key0', Enter: 'key1', NumpadEnter: 'key1', KeyA: 'key2', KeyL: 'key3' };
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  const src = KEYS[e.code];
  if (src) { e.preventDefault(); if (!e.repeat) inputDown(src); return; }
  if (e.code === 'Escape') {
    if (!$('#ovl-settings').classList.contains('hidden')) act('closeSettings');
    else if (screen === 'game') setPaused(!paused);
    else if (screen === 'map' || screen === 'select') act('back');
  }
  if (screen === 'map') {
    if (e.code === 'ArrowLeft') cycleLevel(1);
    if (e.code === 'ArrowRight') cycleLevel(-1);
  }
  if (e.code === 'KeyF' && !e.repeat) toggleFullscreen();
});
addEventListener('keyup', (e) => {
  const src = KEYS[e.code];
  if (!src || (e.target && e.target.tagName === 'INPUT')) return;
  e.preventDefault(); // a focused button must never be "clicked" by the space bar
  inputUp(src);
});
// keys released while the window had no focus never send keyup: forget them
function releaseAll() {
  for (const p of players) if (p.down && !p.src.startsWith('phone:')) { p.down = false; p.holdFired = true; }
}
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    releaseAll();
    if (screen === 'game' && engine && !engine.finished && countdown <= 0) setPaused(true);
  }
});

// gamepads (PS5 DualSense / Xbox / generic, standard mapping)
const padState = {};
function pollPads() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    const st = padState[gp.index] || (padState[gp.index] = { face: false, start: false, left: false, right: false });
    const face = [0, 1, 2, 3].some((i) => gp.buttons[i] && gp.buttons[i].pressed);
    if (face && !st.face) inputDown('pad' + gp.index);
    if (!face && st.face) inputUp('pad' + gp.index);
    st.face = face;
    const start = !!(gp.buttons[9] && gp.buttons[9].pressed);
    if (start && !st.start) { initAudio(); primaryAction(); }
    st.start = start;
    const left = !!(gp.buttons[14] && gp.buttons[14].pressed) || gp.axes[0] < -0.6;
    const right = !!(gp.buttons[15] && gp.buttons[15].pressed) || gp.axes[0] > 0.6;
    if (screen === 'map') { if (left && !st.left) cycleLevel(1); if (right && !st.right) cycleLevel(-1); }
    st.left = left; st.right = right;
  }
}

// mouse / touch on the host screen
document.addEventListener('click', (e) => {
  initAudio();
  const b = e.target.closest('[data-act]');
  if (b) { sfx.click(); act(b.dataset.act, b); }
  // never leave focus on a button: Space/Enter belong to the players
  const f = document.activeElement;
  if (f && f !== document.body && f.tagName !== 'INPUT' && f.blur) f.blur();
});

// the host screen is always playable without a phone: on-screen button + click/tap on the kitchen
function hostPlayer() {
  return gamePlayers.find((p) => p.src === 'key0') || gamePlayers[0] || null;
}
function hostDown() {
  if (screen !== 'game') return;
  const p = hostPlayer();
  if (p) inputDown(p.src);
}
function hostUp() {
  const p = hostPlayer();
  if (p) inputUp(p.src);
}
const actBtn = $('#act-btn');
actBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  try { actBtn.setPointerCapture(e.pointerId); } catch {}
  actBtn.classList.add('down');
  hostDown();
});
const actBtnUp = (e) => { actBtn.classList.remove('down'); if (e) e.stopPropagation(); hostUp(); };
actBtn.addEventListener('pointerup', actBtnUp);
actBtn.addEventListener('pointercancel', actBtnUp);
actBtn.addEventListener('contextmenu', (e) => e.preventDefault());
const canvasEl = $('#game');
canvasEl.addEventListener('pointerdown', (e) => {
  if (screen !== 'game' || e.button > 0) return;
  e.preventDefault();
  initAudio();
  hostDown();
});
canvasEl.addEventListener('pointerup', () => { if (screen === 'game') hostUp(); });
canvasEl.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const r = stage.getBoundingClientRect();
  renderer.mouse = { x: ((e.clientX - r.left) / r.width) * 1920, y: ((e.clientY - r.top) / r.height) * 1080 };
});
canvasEl.addEventListener('pointerleave', () => (renderer.mouse = null));
canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());

// which key / button each player presses (shown in the action bubbles)
function hintFor(p) {
  if (!p) return '';
  if (p.src === 'key0') return COARSE ? 'נגיעה' : 'רווח';
  if (p.src === 'key1') return 'Enter';
  if (p.src === 'key2') return 'A';
  if (p.src === 'key3') return 'L';
  return 'כפתור';
}
renderer.hintFor = (gi) => hintFor(gamePlayers[gi]);

function pressFx(p) {
  if (p === hostPlayer()) { actBtn.classList.remove('hit'); void actBtn.offsetWidth; actBtn.classList.add('hit'); }
}

let lastBtnKey = '';
function updateActBtn() {
  const p = hostPlayer();
  if (screen !== 'game' || !p) return;
  const u = uiFor(p);
  const key = [u.icon, u.label, u.active, p.chef, paused].join('|');
  if (key === lastBtnKey) return;
  lastBtnKey = key;
  actBtn.style.setProperty('--chef', CHEFS[p.chef].color);
  actBtn.classList.toggle('active', !!u.active);
  actBtn.querySelector('.ab-icon').innerHTML = ICONS[u.icon] || ICONS.wave;
  actBtn.querySelector('.ab-word').textContent = u.label;
  actBtn.querySelector('.ab-key').textContent = p.src === 'key0' && !COARSE ? 'רווח' : '';
}

// ------------------------------------------------------------ level 1 tutorial (3 steps, waits for the first real press)
let tut = null;
function tutStart() {
  tut = save.tut || URLP.has('notut') ? null : { step: 0, t: 0 };
}
function tutShow(step) {
  tut.step = step; tut.t = 0;
  const el = $('#tut');
  const tomato = `<img alt="" src="${svgURL(FOOD.tomato)}">`;
  const arrow = `<svg class="tut-arrow" viewBox="0 0 100 60"><path d="M92,30 H22 M40,10 L18,30 L40,50" fill="none" stroke="#3b2416" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const board = `<img alt="" src="${svgURL(STATIONS.board)}">`;
  // the player the tutorial talks to: whoever has something waiting (any player, not only the host)
  const p = (tut.who != null && gamePlayers[tut.who]) || hostPlayer();
  const col = p ? CHEFS[p.chef].color : '#e8483b';
  const btn = `<div class="tut-btn" style="--chef:${col}">${ICONS.knife}</div>`;
  const hand = `<svg class="tut-hand" viewBox="0 0 100 100"><path d="M40,92 L40,40 Q40,30 48,30 Q56,30 56,40 L56,58 L72,60 Q84,62 82,74 L78,92 Z" fill="#ffd9b0" stroke="#3b2416" stroke-width="6" stroke-linejoin="round"/><path d="M48,8 V20 M28,16 L34,26 M68,16 L62,26" stroke="#3b2416" stroke-width="6" stroke-linecap="round"/></svg>`;
  const star = UI.star('#ffd23f');
  const hint = hintFor(p);
  const keyHint = hint && !(p.src === 'key0' && COARSE) ? `<kbd>${esc(hint)}</kbd>` : '';
  const steps = [
    { pics: `${tomato}${arrow}${board}`, word: 'מחכים...' },
    { pics: `<div class="tut-press">${btn}${hand}</div>${keyHint}`, word: 'לוחצים!' },
    { pics: `<div class="tut-star">${star}</div>`, word: 'מעולה!' },
  ];
  const sdef = steps[step];
  el.innerHTML = `<div class="tut-dots">${[0, 1, 2].map((k) => `<i class="${k <= step ? 'on' : ''}"></i>`).join('')}</div><div class="tut-pics">${sdef.pics}</div><div class="tut-word">${sdef.word}</div>`;
  el.className = 'tut step' + step;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  actBtn.classList.toggle('pulse', step === 1);
}
function tutUpdate(dt) {
  if (!tut || screen !== 'game' || countdown > 0) return;
  tut.t += dt;
  if (tut.step === 0 && !$('#tut').classList.contains('step0')) tutShow(0);
  if (tut.step === 0) {
    const host = gamePlayers.indexOf(hostPlayer());
    const order = [host, ...gamePlayers.map((_, i) => i).filter((i) => i !== host)];
    const who = order.find((gi) => { const tg = gi >= 0 && engine.targetFor(gi); return tg && tg.prio >= 1; });
    if (who != null) { tut.who = who; tutShow(1); }
  } else if (tut.step === 2 && tut.t > 1.8) {
    tutEnd(true);
  }
}
function tutPress(ok) {
  if (tut && tut.step === 1 && ok) { tutShow(2); sfx.ready2(); }
}
function tutEnd(done) {
  if (done) { save.tut = true; persist(); }
  tut = null;
  $('#tut').className = 'tut hidden';
  actBtn.classList.remove('pulse');
}
const tutFrozen = () => !!(tut && tut.step === 1);

function act(a, el) {
  switch (a) {
    case 'start':
      if (!players.length) addPlayer('key0');
      go('select');
      break;
    case 'back':
      if (screen === 'map') go('select'); else go('lobby');
      break;
    case 'toMap': go('map'); break;
    case 'play': if (unlocked(selLevel)) startLevel(selLevel); break;
    case 'retry': $('#ovl-pause').classList.add('hidden'); paused = false; startLevel(lastResult ? lastResult.level : selLevel); break;
    case 'next': {
      const nxt = (lastResult ? lastResult.level : selLevel) + 1;
      if (nxt < LEVELS.length) { selLevel = nxt; startLevel(nxt); } else { go('map'); }
      break;
    }
    case 'toMapFromGame': $('#ovl-pause').classList.add('hidden'); paused = false; go('map'); break;
    case 'resume': setPaused(false); break;
    case 'settings': openSettings(); break;
    case 'closeSettings': $('#ovl-settings').classList.add('hidden'); break;
    case 'fullscreen': toggleFullscreen(); break;
    case 'closePhone': $('#ovl-phone').classList.add('hidden'); break;
    case 'kick': {
      const p = players[Number(el.dataset.i)];
      if (p) removePlayer(p);
      break;
    }
  }
}

function toggleFullscreen() {
  if (window.mbNative && window.mbNative.toggleFullscreen) return window.mbNative.toggleFullscreen();
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
}

// ------------------------------------------------------------ screens
function go(s) {
  screen = s;
  $$('.screen').forEach((n) => n.classList.add('hidden'));
  $('#hud').classList.add('hidden');
  $('#countdown').classList.add('hidden');
  if (s !== 'game') { engine = null; setMusicMode('menu'); if (tut) tutEnd(false); }
  if (s === 'select') players.forEach((p) => (p.ready = false));
  const el = $('#scr-' + s);
  if (el) { el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  if (s === 'lobby') renderSlots();
  if (s === 'select') renderPedestals();
  if (s === 'map') renderMap();
  players.forEach((p) => { p.down = false; });
  broadcastInfo();
}

function waveSlot(p) {
  const i = players.indexOf(p);
  const slot = $$('#slots .slot')[i];
  if (slot) { slot.classList.remove('wave'); void slot.offsetWidth; slot.classList.add('wave'); }
}

const SRC_ICON = (src) => (src.startsWith('phone') ? UI.phone : src.startsWith('pad') ? UI.gamepad : UI.keyboard);

function renderSlots() {
  const wrap = $('#slots');
  let h = '';
  for (let i = 0; i < 4; i++) {
    const p = players[i];
    if (p) {
      h += `<div class="slot on"><div class="ring">${chefFaceSVG(p.chef)}</div><div class="nm">${esc(p.name)}</div><div class="src">${SRC_ICON(p.src)}</div><button class="kick" data-act="kick" data-i="${i}" aria-label="הסרה">${UI.close}</button></div>`;
    } else {
      h += `<div class="slot empty"><div class="ring"><div class="silhouette">${chefFaceSVG(i, { bg: false })}</div></div><div class="nm"></div></div>`;
    }
  }
  wrap.innerHTML = h;
}

function renderPedestals() {
  const wrap = $('#pedestals');
  let h = '';
  for (let c = 0; c < 4; c++) {
    const p = players.find((x) => x.chef === c);
    const ch = CHEFS[c];
    h += `<div class="ped ${p ? '' : 'free'} ${p && p.ready ? 'ready' : ''}" style="--c:${ch.color}" data-chef="${c}">
      <div class="tag" style="background:${ch.color}">${esc(p ? p.name : ch.name)}</div>
      ${chefSVG(c, { pose: p && p.ready ? 'up' : 'wave', shadow: false })}
      <div class="ready-badge">${ICONS.check.replace('<svg ', '<svg width="54" height="54" ')}מוכן!</div>
      <div class="cyl"><div class="body"></div><div class="top"></div></div>
    </div>`;
  }
  wrap.innerHTML = h;
}

$('#pedestals').addEventListener('click', (e) => {
  const ped = e.target.closest('.ped');
  if (!ped) return;
  const c = Number(ped.dataset.chef);
  const p = players.find((x) => x.chef === c);
  if (p) {
    // cycle this player's chef to the next free one
    for (let k = 1; k < 4; k++) {
      const n = (c + k) % 4;
      if (!players.some((x) => x.chef === n)) {
        if (!p.customName) p.name = CHEFS[n].name;
        p.chef = n;
        if (p.cid) net.send(p.cid, { t: 'welcome', chef: p.chef, name: p.name });
        break;
      }
    }
    sfx.pop();
    refreshPlayers();
  } else if (players.length < 4) {
    const np = addPlayer('key' + players.length, c);
    if (np) np.chef = c;
    refreshPlayers();
  }
});

let readyTimer = null;
function checkAllReady() {
  clearTimeout(readyTimer);
  if (players.length && players.every((p) => p.ready)) readyTimer = setTimeout(() => { if (screen === 'select' && players.every((p) => p.ready)) go('map'); }, 900);
}

function renderMap() {
  const wrap = $('#map-bubbles');
  let h = '';
  LEVELS.forEach((lv, i) => {
    const [x, y] = MAP_POINTS[i];
    const lock = !unlocked(i);
    const stars = save.stars[i];
    h += `<div class="bubble ${lv.kind === 'carousel' ? 'carousel' : ''} ${stars ? 'done' : ''} ${lock ? 'locked' : ''} ${i === selLevel ? 'sel' : ''}" style="left:${x}px;top:${y}px" data-level="${i}">
      ${lock ? `<div class="lock">${UI.lock}</div>` : i + 1}
      ${stars ? `<div class="stars">${[0, 1, 2].map((k) => UI.star(k < stars ? '#ffd23f' : '#e6dccb')).join('')}</div>` : ''}
    </div>`;
  });
  const lead = players[0] ? players[0].chef : 0;
  const [cx, cy] = MAP_POINTS[selLevel];
  h += `<div class="map-chef" style="left:${cx}px;top:${cy}px">${chefSVG(lead, { pose: 'wave' })}</div>`;
  wrap.innerHTML = h;
  $('#map-hint').innerHTML = `לחיצה – לבחור שלב · לחיצה ארוכה – מתחילים`;
}

$('#map-bubbles').addEventListener('click', (e) => {
  const b = e.target.closest('.bubble');
  if (!b) return;
  const i = Number(b.dataset.level);
  if (!unlocked(i)) { sfx.miss(); return; }
  if (i === selLevel) { startLevel(i); return; }
  selLevel = i; sfx.pop(); renderMap();
});

function cycleLevel(d) {
  let i = selLevel;
  for (let k = 0; k < 8; k++) {
    i = (i + d + 8) % 8;
    if (unlocked(i)) break;
  }
  selLevel = i;
  sfx.pop();
  renderMap();
}

// ------------------------------------------------------------ settings & pause
function openSettings() {
  $('#ovl-settings').classList.remove('hidden');
  renderSettings();
}
function renderSettings() {
  $$('#seg-diff button').forEach((b) => b.classList.toggle('on', (b.dataset.diff === 'easy') === save.easy));
  $('#tg-sound').classList.toggle('on', save.sound);
  $('#tg-music').classList.toggle('on', save.music);
}
$('#seg-diff').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  save.easy = b.dataset.diff === 'easy'; persist(); renderSettings();
});
$('#tg-sound').addEventListener('click', () => { save.sound = !save.sound; setSound(save.sound); persist(); renderSettings(); });
$('#tg-music').addEventListener('click', () => { save.music = !save.music; setMusic(save.music); persist(); renderSettings(); });

function setPaused(v) {
  if (screen !== 'game') return;
  paused = v;
  lastBtnKey = '';
  $('#ovl-pause').classList.toggle('hidden', !v);
}
$('#btn-pause').addEventListener('click', () => setPaused(true));

// ------------------------------------------------------------ game
function startLevel(i) {
  selLevel = i;
  save.level = i; persist();
  if (!players.length) addPlayer('key0');
  gamePlayers = [...players];
  lastSeed = URLP.has('seed') ? Number(URLP.get('seed')) >>> 0 : (Math.random() * 1e9) >>> 0;
  engine = new Engine({ levelIndex: i, players: gamePlayers.length, easy: save.easy, seed: lastSeed });
  lastBtnKey = '';
  if (tut) tutEnd(false);
  if (i === 0) tutStart();
  renderer.setGame(engine, gamePlayers);
  paused = false;
  screen = 'game';
  $$('.screen').forEach((n) => n.classList.add('hidden'));
  $('#ovl-pause').classList.add('hidden');
  $('#hud').classList.remove('hidden');
  $('#banner').classList.add('hidden');
  $('#orders').innerHTML = '';
  orderEls.clear();
  updateScore(true);
  setMusicMode('game');
  startCountdown();
  broadcastInfo();
}

function startCountdown() {
  countdown = 3.2;
  const cd = $('#countdown');
  cd.classList.remove('hidden');
  let shown = null;
  const step = () => {
    if (screen !== 'game') return;
    const n = Math.ceil(countdown - 0.8);
    const label = n >= 1 ? String(n) : 'בשלו!';
    if (label !== shown) {
      shown = label;
      cd.innerHTML = `<span>${label}</span>`;
      n >= 1 ? sfx.count() : sfx.dish();
    }
    if (countdown > 0) requestAnimationFrame(step);
    else cd.classList.add('hidden');
  };
  step();
}

let lastSeed = 0;
const orderEls = new Map();
function renderOrders() {
  const wrap = $('#orders');
  const ids = new Set(engine.orders.map((o) => o.id));
  for (const [id, el] of orderEls) {
    if (!ids.has(id)) {
      el.classList.add('out');
      setTimeout(() => el.remove(), 500);
      orderEls.delete(id);
    }
  }
  for (const o of engine.orders) {
    let el = orderEls.get(o.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'order';
      const parts = RECIPES[o.recipe].ingredients.map((g) => `<span data-type="${g.type}"><img alt="" src="${svgURL(FOOD[PART_SPRITE[g.type]])}"></span>`).join('');
      el.innerHTML = `<img class="dish" alt="" src="${svgURL(FOOD[ORDER_SPRITE[o.recipe]])}"><div class="parts">${parts}</div>`;
      wrap.appendChild(el);
      orderEls.set(o.id, el);
    }
    const got = [...o.parts];
    el.querySelectorAll('.parts span').forEach((s) => {
      const k = got.indexOf(s.dataset.type);
      if (k >= 0 || o.state === 'travel') { s.classList.add('ok'); if (k >= 0) got.splice(k, 1); } else s.classList.remove('ok');
    });
    el.classList.toggle('travel', o.state === 'travel');
  }
}

function updateScore(reset) {
  const lv = engine.level;
  $('#score').textContent = engine.served;
  $('#mini-stars').innerHTML = lv.stars.map((th) => UI.star(engine.served >= th ? '#ffd23f' : '#e6dccb')).join('');
  if (!reset) { const sp = $('.score-pill'); sp.classList.remove('bump'); void sp.offsetWidth; sp.classList.add('bump'); }
}

let lastTimerText = '';
function updateTimer() {
  const left = Math.max(0, engine.duration - engine.t);
  const frac = left / engine.duration;
  $('#timer-ring').style.strokeDashoffset = String(314.16 * (1 - frac));
  const txt = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  if (txt !== lastTimerText) { $('#timer-text').textContent = txt; lastTimerText = txt; }
  $('#timer').classList.toggle('low', left <= 10);
}

function handleEvents() {
  let ordersDirty = false;
  for (const ev of engine.events) {
    renderer.onEvent(ev);
    switch (ev.type) {
      case 'press':
        if (ev.action === 'cut') sfx.chop();
        else if (ev.action === 'wash') sfx.bubble();
        else if (ev.action === 'cook' || ev.action === 'bake') ev.stir ? sfx.stir() : ev.progress >= 1 ? sfx.pop() : sfx.sizzle();
        else if (ev.action === 'assemble') sfx.assemble();
        break;
      case 'served': sfx.serve(); updateScore(); ordersDirty = true; break;
      case 'order': ordersDirty = true; sfx.pop(); break;
      case 'assembled': ordersDirty = true; break;
      case 'dishReady': sfx.dish(); ordersDirty = true; break;
      case 'ready': sfx.ready(); break;
      case 'burnt': sfx.burnt(); ordersDirty = true; break;
      case 'miss': sfx.miss(); break;
      case 'noPlate': sfx.miss(); break;
      case 'spawn': sfx.spawn(); break;
      case 'dock': sfx.dock(); break;
      case 'rotateStart': sfx.whoosh(); break;
      case 'rotateCount': sfx.tick(); break;
      case 'timerTick': if (ev.sec <= 5) sfx.tick(); break;
      case 'end': finishLevel(ev); break;
    }
  }
  engine.events.length = 0;
  if (ordersDirty) renderOrders();
}

function finishLevel(ev) {
  const li = engine.levelIndex;
  const stars = starsFor(engine.level, engine.served);
  save.stars[li] = Math.max(save.stars[li], stars);
  persist();
  lastResult = { level: li, stars, served: engine.served };
  sfx.timeUp();
  const b = $('#banner');
  b.textContent = 'נגמר הזמן!';
  b.classList.remove('hidden');
  setTimeout(() => { if (screen === 'game' && engine && engine.finished) showComplete(); }, 1900);
}

// ------------------------------------------------------------ level complete
let confettiParts = [];
function showComplete() {
  go('complete');
  const r = lastResult;
  completeChoice = r.level < LEVELS.length - 1 ? 'next' : 'retry';
  $('#btn-next').disabled = false;
  const starsEl = $('#big-stars');
  starsEl.innerHTML = [0, 1, 2].map(() => `<div class="st">${UI.star('#e6dccb')}</div>`).join('');
  [0, 1, 2].forEach((k) => {
    setTimeout(() => {
      const s = starsEl.children[k];
      if (k < r.stars) { s.innerHTML = UI.star('#ffd23f'); s.classList.add('on'); sfx.star(k); burstConfetti(); }
      else s.classList.add('off');
    }, 500 + k * 550);
  });
  $('#celebrate').innerHTML = (gamePlayers.length ? gamePlayers : players).map((p) => chefSVG(p.chef, { pose: 'up' })).join('');
  $('#served-line').innerHTML = `<div>הגשתם ${r.served} מנות</div>`;
  renderCompleteChoice();
  setTimeout(() => sfx.fanfare(), 300);
  burstConfetti();
}
function renderCompleteChoice() {
  $('#btn-next').classList.toggle('sel', completeChoice === 'next');
  $('#btn-retry').classList.toggle('sel', completeChoice === 'retry');
}
function burstConfetti() {
  const cols = ['#e8483b', '#f2b318', '#3dbb7b', '#3c94dd', '#fff'];
  for (let i = 0; i < 120; i++) {
    confettiParts.push({ x: 960 + (Math.random() - 0.5) * 400, y: 300, vx: (Math.random() - 0.5) * 1600, vy: -400 - Math.random() * 900, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, c: cols[i % cols.length], w: 14 + Math.random() * 12, h: 8 + Math.random() * 8, life: 0 });
  }
}
const cctx = $('#confetti').getContext('2d');
$('#confetti').width = 1920; $('#confetti').height = 1080;
function drawConfetti(dt) {
  cctx.clearRect(0, 0, 1920, 1080);
  confettiParts = confettiParts.filter((p) => (p.life += dt) < 4 && p.y < 1200);
  for (const p of confettiParts) {
    p.vy += 900 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    cctx.save(); cctx.translate(p.x, p.y); cctx.rotate(p.r); cctx.scale(1, Math.cos(p.r * 2));
    cctx.fillStyle = p.c; cctx.strokeStyle = '#3b2416'; cctx.lineWidth = 2.5;
    cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); cctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
    cctx.restore();
  }
}

// ------------------------------------------------------------ main loop
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  pollPads();
  updateHolds();
  if (screen === 'game' && engine) {
    if (countdown > 0) countdown -= dt;
    else if (!paused && !tutFrozen()) engine.update(dt);
    tutUpdate(paused ? 0 : dt);
    updateActBtn();
    handleEvents();
    renderer.draw(paused ? 0 : dt);
    updateTimer();
  }
  if (screen === 'complete') drawConfetti(dt);
  syncPhones();
  requestAnimationFrame(loop);
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ------------------------------------------------------------ boot
async function boot() {
  setSound(save.sound); setMusic(save.music);
  fit();
  await loadSprites();
  await renderer.resize(innerWidth, innerHeight);
  go('lobby');
  net.start();
  requestAnimationFrame(loop);
  // start audio & music on the first interaction
  const kick = () => { initAudio(); setSound(save.sound); setMusic(save.music); startMusic('menu'); removeEventListener('pointerdown', kick); removeEventListener('keydown', kick); };
  addEventListener('pointerdown', kick);
  addEventListener('keydown', kick);
  addEventListener('gamepadconnected', kick);
  if (Capacitor.isNativePlatform()) {
    try { const { ScreenOrientation } = await import('@capacitor/screen-orientation'); await ScreenOrientation.lock({ orientation: 'landscape' }); } catch {}
  } else if (matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 560) {
    $('#ovl-phone').classList.remove('hidden');
  }
  initUpdater();
  // expose for automated tests
  window.__mb = {
    get engine() { return engine; }, get players() { return players; }, get gamePlayers() { return gamePlayers; }, get screen() { return screen; },
    get paused() { return paused; }, get countdown() { return countdown; }, get seed() { return lastSeed; }, get tut() { return tut; },
    renderer, inputDown, inputUp, act, startLevel, setPaused, go,
  };
}
boot();
