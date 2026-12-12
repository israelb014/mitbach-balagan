import '../common/common.css';
import './host.css';
import QRCode from 'qrcode';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Engine, starsFor } from '../game/engine.js';
import { LEVELS, CHEFS, ACTIONS, RECIPES } from '../game/data.js';
import { chefSVG, chefFaceSVG } from '../common/chefs.js';
import { FOOD, UI, ICONS, STATIONS, ORDER_SPRITE, PART_SPRITE, mapBG, mapPathSVG, MAP_POINTS, svgURL } from '../common/art.js';
import { artURL, artImg, faceURL, chefURL, foodURL } from '../common/artimg.js';
import { initAudio, sfx, setSound, setMusic, startMusic, setMusicMode } from '../common/audio.js';
import { controllerURL, isNativeShell } from '../common/net.js';
import { initUpdater, APP_VERSION, showModal as showUpdatePrompt } from '../common/updater.js';
import { Renderer } from './render.js';
import { loadSprites } from './sprites.js';
import { HostNet } from './net-host.js';
import { Focus } from './tvfocus.js';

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
  document.documentElement.style.setProperty('--ui-scale', s); // keeps the focus ring the same size on any screen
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
$$('.hp-arrows .ar').forEach((n) => (n.innerHTML = UI.arrowL + UI.arrowR));
$('.ic-sound').innerHTML = UI.sound;
$('.ic-music').innerHTML = UI.music;
$('.sp-star').innerHTML = UI.star();
$('#version').textContent = 'v' + APP_VERSION;
// painted kitchens behind the menus (absolute URLs so they resolve the same in every build and app shell)
$$('.paint-bg[data-bg]').forEach((n) => (n.style.backgroundImage = `url("${new URL(artURL('backgrounds/' + n.dataset.bg + '.jpg'), location.href).href}")`));
// the painted village, with the path between the level stops drawn in code on top
$('#map-bg').innerHTML = `${artImg(artURL('backgrounds/map_village.jpg'), mapBG(), 'map-pic')}${mapPathSVG()}`;
$('#local-hint').innerHTML = `
  <b class="lh-lead">מצטרפים:</b>
  <span>${UI.phone} סורקים עם הטלפון</span>
  <span>${UI.keyboard} <kbd>Space</kbd><kbd>Enter</kbd><kbd>A</kbd><kbd>L</kbd></span>
  <span>${UI.gamepad} כל כפתור בשלט</span>
  <span>${UI.hand} נגיעה במסך</span>`;

// ------------------------------------------------------------ players
// Every player is bound to exactly ONE device for the whole game (p.src):
//   key0..key3 = the Space / Enter / A / L keys, pad<i> = gamepad i, touch = the on-screen button
//   (and mouse / taps on the kitchen), phone:<id> = a phone controller, remote = the TV box remote (its OK key).
// player: { chef, name, src, cid?, ready, connected, down, holdStart, holdFired, holdK, ui, awaySince, benched }
let players = [];
let screen = 'lobby';
let engine = null;
let gamePlayers = [];
let paused = false;
let countdown = 0;
let selLevel = Math.min(save.level || 0, 7);
let completeChoice = 'next';
let lastResult = null;

const KEY_NAME = { key0: 'רווח', key1: 'Enter', key2: 'A', key3: 'L' };
// each keyboard player has their own pair of keys to change chef
const KEY_LR = { key0: ['ArrowLeft', 'ArrowRight'], key1: ['BracketLeft', 'BracketRight'], key2: ['KeyQ', 'KeyW'], key3: ['KeyK', 'Semicolon'] };
const LR_NAME = { key0: ['←', '→'], key1: ['[', ']'], key2: ['Q', 'W'], key3: ['K', ';'] };
const AWAY_LIMIT = 10000; // a device that is gone this long frees its slot (menus) or its stations (in a level)

function devKind(src) { return src.startsWith('phone') ? 'phone' : src.startsWith('pad') ? 'pad' : src === 'touch' ? 'touch' : src === 'remote' ? 'remote' : 'key'; }
function devIcon(src) { return { phone: UI.phone, pad: UI.gamepad, touch: UI.hand, key: UI.keyboard, remote: UI.remote }[devKind(src)]; }
function devLabel(src) {
  const k = devKind(src);
  if (k === 'key') return KEY_NAME[src];
  if (k === 'pad') return String(Number(src.slice(3)) + 1);
  if (k === 'touch') return COARSE ? 'מגע' : 'עכבר';
  if (k === 'remote') return 'שלט TV';
  return 'טלפון';
}

function freeChef(pref) {
  const used = new Set(players.map((p) => p.chef));
  if (pref != null && pref >= 0 && pref < 4 && !used.has(pref)) return pref;
  for (let i = 0; i < 4; i++) if (!used.has(i)) return i;
  return -1;
}
function nextFreeChef(from, dir) {
  const used = new Set(players.map((p) => p.chef));
  for (let k = 1; k < 4; k++) { const c = (((from + dir * k) % 4) + 4) % 4; if (!used.has(c)) return c; }
  return from;
}

function addPlayer(src, chef, name, cid) {
  if (players.length >= 4 || playerBySrc(src)) return null;
  const c = freeChef(chef);
  if (c < 0) return null;
  const p = { chef: c, name: (name || '').trim().slice(0, 12) || CHEFS[c].name, customName: !!(name && name.trim() && name.trim() !== CHEFS[chef]?.name), src, cid, ready: false, connected: true, down: false, holdStart: 0, holdFired: false, holdK: 0, ui: '', awaySince: 0, benched: false };
  players.push(p);
  sfx.join();
  tvLog('join ' + src);
  refreshPlayers();
  return p;
}

function removePlayer(p) {
  if (!players.includes(p)) return;
  players = players.filter((x) => x !== p);
  if (p.cid) net.send(p.cid, { t: 'kicked' });
  // leaving in the middle of a level: the stations pass to the others
  const gi = gamePlayers.indexOf(p);
  if (screen === 'game' && engine && gi >= 0) engine.setActive(gi, false);
  refreshPlayers();
  if (screen === 'select') checkAllReady();
}

function cycleChef(p, dir) {
  if (!p || (screen !== 'select' && screen !== 'lobby')) return;
  const c = nextFreeChef(p.chef, dir);
  if (c === p.chef) { sfx.miss(); return; }
  if (!p.customName) p.name = CHEFS[c].name;
  p.chef = c;
  if (p.cid) net.send(p.cid, { t: 'welcome', chef: p.chef, name: p.name });
  sfx.pop();
  refreshPlayers();
  const ped = $$('#pedestals .ped')[players.indexOf(p)];
  if (ped) { ped.classList.remove('swap', 'swap-l', 'swap-r'); void ped.offsetWidth; ped.classList.add('swap', dir < 0 ? 'swap-l' : 'swap-r'); }
}

function playerBySrc(src) { return players.find((p) => p.src === src); }

function refreshPlayers() {
  renderSlots();
  renderPedestals();
  broadcastInfo();
}

// a device went away (phone lost its connection, gamepad unplugged)
function markAway(p) {
  if (!p.connected) return;
  p.connected = false; p.down = false; p.awaySince = performance.now();
  refreshPlayers();
}
function markBack(p) {
  p.connected = true; p.awaySince = 0;
  const gi = gamePlayers.indexOf(p);
  if (p.benched && screen === 'game' && engine && gi >= 0) engine.setActive(gi, true);
  p.benched = false;
  refreshPlayers();
}
function checkAway() {
  const now = performance.now();
  for (const p of [...players]) {
    if (p.connected || now - p.awaySince < AWAY_LIMIT) continue;
    const gi = gamePlayers.indexOf(p);
    if (screen === 'game' && engine && gi >= 0) {
      if (!p.benched) { p.benched = true; engine.setActive(gi, false); }
    } else if (screen !== 'game') removePlayer(p);
  }
}

// ------------------------------------------------------------ networking (phones)
const net = new HostNet({
  onCode(code) {
    $('#room-code').textContent = code;
    $('#sel-code').textContent = code;
    const url = controllerURL(code);
    QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#3b2416', light: '#ffffff' } }).then((svg) => { $('#qr').innerHTML = svg; $('#sel-qr').innerHTML = svg; });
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
      if (!p.connected) markBack(p);
      if (screen !== 'game' && msg.chef != null && msg.chef !== p.chef && freeChef(msg.chef) === msg.chef) p.chef = msg.chef;
      if (msg.name) p.name = String(msg.name).slice(0, 12);
    } else {
      // a phone that joins during a level waits for the next one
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
    } else net.send(cid, { t: 'welcome', chef: p.chef, name: p.name });
  },
  onCycle(cid, dir) { cycleChef(players.find((x) => x.cid === cid), dir < 0 ? -1 : 1); },
  onName(cid, name) {
    const p = players.find((x) => x.cid === cid);
    if (p && name) { p.name = String(name).slice(0, 12); p.customName = true; refreshPlayers(); }
  },
  onQuit(cid) {
    const p = players.find((x) => x.cid === cid);
    if (p) removePlayer(p);
  },
  onLeave(cid) {
    const p = players.find((x) => x.cid === cid);
    if (p) markAway(p);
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
  if (screen === 'lobby') return { label: 'מתחילים', icon: 'play', active: true, hint: 'לחיצה – לבחירת שף' };
  if (screen === 'select') return { label: p.ready ? 'מוכן!' : 'מוכן?', icon: 'check', active: !p.ready, hint: p.ready ? 'מחכים לכולם' : 'לחיצה – מוכן · ארוכה – יציאה', arrows: true, hold: Math.round((p.holdK || 0) * 10) / 10 };
  if (screen === 'map') return { label: 'מתחילים', icon: 'play', active: true, hint: 'לחיצה – שלב אחר · ארוכה – מתחילים' };
  if (screen === 'complete') return { label: completeChoice === 'next' ? (lastResult && lastResult.level >= LEVELS.length - 1 ? 'למפה' : 'שלב הבא') : 'שוב', icon: completeChoice === 'next' ? 'next' : 'retry', active: true, hint: 'לחיצה – להחליף · ארוכה – לבחור' };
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
const HOLD_TIME = 0.9;   // map / level complete: long press = choose
const REMOVE_TIME = 1.5; // character select: long press = leave the game

function inputDown(src) {
  initAudio();
  let p = playerBySrc(src);
  if (!p) {
    // a new device joins on the title or character-select screen and gets the next free slot
    if (src.startsWith('phone:') || (screen !== 'lobby' && screen !== 'select')) return;
    p = addPlayer(src);
    if (!p) { sfx.miss(); return; }
    if (screen === 'lobby') go('select');
    p.down = true; p.holdStart = performance.now(); p.holdFired = true; // this press only joins
    bumpPed(p);
    return;
  }
  // in a level every press counts, even if a key-up got lost (tab switch, focus change...)
  if (p.down && screen !== 'game') return;
  p.down = true;
  p.holdStart = performance.now();
  p.holdFired = false;
  switch (screen) {
    case 'game':
      if (paused) { setPaused(false); p.holdFired = true; return; }
      if (engine && countdown <= 0) {
        const gi = gamePlayers.indexOf(p);
        if (gi >= 0) {
          const ok = engine.press(gi);
          if (tut) tutPress(ok);
          pressFx(p);
        }
      }
      break;
    case 'lobby': p.holdFired = true; go('select'); p.down = true; break;
  }
}

function inputUp(src) {
  const p = playerBySrc(src);
  if (!p || !p.down) return;
  p.down = false;
  p.holdK = 0;
  if (p.holdFired) return;
  if (screen === 'select') {
    p.ready = !p.ready;
    p.ready ? sfx.ready2() : sfx.click();
    renderPedestals();
    checkAllReady();
  }
  if (screen === 'map') { cycleLevel(1); }
  if (screen === 'complete') { completeChoice = completeChoice === 'next' ? 'retry' : 'next'; renderCompleteChoice(); sfx.click(); }
}

function updateHolds() {
  const now = performance.now();
  let best = 0;
  for (const p of [...players]) {
    if (!p.down || p.holdFired) { p.holdK = 0; continue; }
    const sec = (now - p.holdStart) / 1000;
    if (screen === 'select') {
      // the ring fills up after a short moment, so a normal press never shows it
      p.holdK = Math.min(1, Math.max(0, (sec - 0.3) / (REMOVE_TIME - 0.3)));
      if (sec >= REMOVE_TIME) { p.holdFired = true; p.holdK = 0; sfx.whoosh(); removePlayer(p); }
    } else if (screen === 'map' || screen === 'complete') {
      const k = sec / HOLD_TIME;
      best = Math.max(best, Math.min(1, k));
      if (k >= 1) { p.holdFired = true; primaryAction(); }
    }
  }
  $$('.screen:not(.hidden) .hold').forEach((b) => {
    const isTarget = screen !== 'complete' || b.dataset.act === completeChoice;
    b.style.setProperty('--hold', isTarget ? best : 0);
  });
  if (screen === 'select') $$('#pedestals .ped').forEach((el, i) => el.style.setProperty('--rm', players[i] ? players[i].holdK || 0 : 0));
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
// keyboard arrows move the menu focus where they have no game meaning (popups, title, level complete)
function kbdNav(code) {
  if (topOverlay() || screen === 'complete') return true;
  if (screen === 'lobby') return code === 'ArrowUp' || code === 'ArrowDown' || !playerBySrc('key0');
  return false;
}
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (e.code.startsWith('Arrow') && kbdNav(e.code)) {
    e.preventDefault();
    if (!e.repeat) { const was = navOn; setNav(true); if (was) focus.move(e.code.slice(5).toLowerCase()); }
    return;
  }
  // once the arrows are in use, Space / Enter press the highlighted button in menus and popups
  if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && navOn && (topOverlay() || screen === 'complete' || screen === 'lobby')) {
    e.preventDefault();
    if (!e.repeat) activateFocused();
    return;
  }
  if (e.code === 'Escape' && !$('#ovl-exit').classList.contains('hidden')) { act('exitNo'); return; }
  const src = KEYS[e.code];
  if (src) { e.preventDefault(); if (!e.repeat) inputDown(src); return; }
  for (const k in KEY_LR) {
    const i = KEY_LR[k].indexOf(e.code);
    if (i < 0) continue;
    if (e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    const dir = i === 0 ? -1 : 1;
    if (screen === 'select' || screen === 'lobby') cycleChef(playerBySrc(k), dir); // only this player's own chef
    else if (screen === 'map') cycleLevel(-dir);
    return;
  }
  if (e.code === 'Escape') {
    if (!$('#ovl-settings').classList.contains('hidden')) act('closeSettings');
    else if (screen === 'game') setPaused(!paused);
    else if (screen === 'map' || screen === 'select') act('back');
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
  for (const p of players) if (p.down && !p.src.startsWith('phone:')) { p.down = false; p.holdFired = true; p.holdK = 0; }
}
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    releaseAll();
    if (screen === 'game' && engine && !engine.finished && countdown <= 0) setPaused(true);
  }
});

// ------------------------------------------------------------ TV remote + menu focus
// The Android TV box remote arrives as window "tvremote" events ({ key: up|down|left|right|ok|back, action: down|up })
// sent by MainActivity, never as keyboard keys, so its OK can never act for the keyboard "Enter" player.
// In menus the remote moves a focus highlight; in a level its OK is the remote player's one action button.
let tvMode = URLP.has('tv'); // ?tv = TV mode in a browser (tests); the Android app turns it on when it runs on a TV
let navOn = false;           // highlight visible (remote / arrows in use); always on in TV mode
let remoteActing = false;    // the current action came from the remote

const focus = new Focus({
  layer: topLayer,
  defaultFor: defaultFocus,
  onMove(el) {
    // map: the level under the focus is the selected one; level complete: the focused button is the choice
    if (screen === 'map' && el.classList.contains('bubble')) { const i = Number(el.dataset.level); if (i !== selLevel) { selLevel = i; sfx.pop(); renderMap(); } }
    if (screen === 'complete' && (el.dataset.act === 'retry' || el.dataset.act === 'next') && !topOverlay()) { completeChoice = el.dataset.act; renderCompleteChoice(); }
    tvLog('focus ' + Focus.keyOf(el));
  },
});

function topOverlay() {
  const ex = $('#ovl-exit');
  if (ex && !ex.classList.contains('hidden')) return ex;
  const upd = document.querySelector('.upd-modal');
  if (upd) return upd;
  for (const id of ['#ovl-settings', '#ovl-pause', '#ovl-phone']) { const o = $(id); if (!o.classList.contains('hidden')) return o; }
  return null;
}
function topLayer() {
  const o = topOverlay();
  if (o) return o;
  if (screen === 'game') return null; // in a level the arrows do nothing
  return $('#scr-' + screen);
}
function defaultFocus(layer) {
  if (layer.id === 'ovl-exit') return $('#exit-no');
  if (layer.classList.contains('upd-modal')) return layer.querySelector('.yes');
  if (layer.id === 'ovl-pause') return layer.querySelector('[data-act="resume"]');
  if (layer.id === 'ovl-settings') return layer.querySelector('#seg-diff button.on');
  if (layer.id === 'ovl-phone') return layer.querySelector('[data-act="closePhone"]');
  if (layer.id === 'scr-lobby') return $('#btn-start');
  if (layer.id === 'scr-select') return pedFor(playerBySrc('remote')) || $$('#pedestals .ped.empty')[0] || $('#scr-select [data-act="toMap"]');
  if (layer.id === 'scr-map') return layer.querySelector('.bubble.sel');
  if (layer.id === 'scr-complete') return $(completeChoice === 'next' ? '#btn-next' : '#btn-retry');
  return null;
}
function pedFor(p) { const i = players.indexOf(p); return i >= 0 ? $$('#pedestals .ped')[i] : null; }

function setNav(v) {
  navOn = v || tvMode;
  document.body.classList.toggle('navon', navOn);
  if (navOn) focus.resolve();
}
const TvRemote = registerPlugin('TvRemote');
// progress lines in TV mode; on Android they go to logcat (tag MitbachTV), read by the Android TV emulator test
function tvLog(msg) {
  if (!tvMode) return;
  console.info('[tv] ' + msg);
  if (Capacitor.isNativePlatform()) TvRemote.log({ msg }).catch(() => {});
}

// OK / Enter on the focused element
function activateFocused() {
  const el = focus.resolve();
  if (!el) return;
  remoteActing = true;
  try {
    if (el.dataset.act && el.disabled) { sfx.click(); act(el.dataset.act, el); } // e.g. "מתחילים!" with nobody ready: explains why
    else el.click();
  } finally { remoteActing = false; }
  setTimeout(() => focus.resolve(), 0);
}

// Back: one screen back; never leaves the app by itself
function goBack() {
  const o = topOverlay();
  if (o) {
    if (o.id === 'ovl-exit') act('exitNo');
    else if (o.classList.contains('upd-modal')) { const no = o.querySelector('.no'); if (no) no.click(); }
    else if (o.id === 'ovl-settings') act('closeSettings');
    else if (o.id === 'ovl-pause') setPaused(false);
    else if (o.id === 'ovl-phone') act('closePhone');
  } else if (screen === 'game') setPaused(true);
  else if (screen === 'lobby') showExit();
  else if (screen === 'complete') go('map');
  else act('back'); // select -> title, map -> character select
  sfx.click();
  setTimeout(() => focus.resolve(), 0);
}
function showExit() {
  focus.forget('ovl-exit');
  $('#ovl-exit').classList.remove('hidden');
  tvLog('exit-confirm');
  focus.resolve();
}

function enterTvMode() {
  tvMode = true;
  document.body.classList.add('tv');
  $('#local-hint').innerHTML = `
  <b class="lh-lead">מצטרפים:</b>
  <span>${UI.remote} OK בשלט הטלוויזיה</span>
  <span>${UI.gamepad} כל כפתור בשלט משחק</span>
  <span>${UI.phone} סורקים עם הטלפון</span>`;
  updateActBtn();
  setNav(true);
  tvLog('tv mode, screen ' + screen);
}
async function exitApp() {
  if (Capacitor.isNativePlatform()) { try { const { App } = await import('@capacitor/app'); await App.exitApp(); return; } catch {} }
  if (window.mbNative && window.mbNative.quit) { window.mbNative.quit(); return; }
  window.close();
}

function onRemote(e) {
  const key = e.key, down = e.action !== 'up';
  if (!tvMode) enterTvMode();
  setNav(true);
  initAudio();
  const remote = playerBySrc('remote');
  const overlay = topOverlay();
  // in a level (no popup open) OK is the remote player's action button; arrows do nothing; Back pauses
  if (screen === 'game' && !overlay) {
    if (key === 'ok') { if (down) { if (!e.repeat && remote) inputDown('remote'); } else if (remote) inputUp('remote'); }
    else if (key === 'back' && down && !e.repeat) goBack();
    return;
  }
  // character select: OK on a slot = the remote's own button (join / ready / long press = leave)
  if (screen === 'select' && !overlay) {
    const el = focus.resolve();
    const onPed = el && el.classList.contains('ped');
    if (key === 'ok') {
      if (onPed) {
        if (down) { if (!e.repeat) { inputDown('remote'); setTimeout(() => { const pe = pedFor(playerBySrc('remote')); if (pe) focus.set(pe); }, 0); } }
        else inputUp('remote');
        return;
      }
      if (down && !e.repeat) activateFocused();
      return;
    }
    if (!down) return;
    if ((key === 'left' || key === 'right') && onPed && remote && el === pedFor(remote)) {
      // RTL row of slots: left / right change the remote player's own chef (taken chefs are skipped)
      cycleChef(remote, key === 'left' ? -1 : 1);
      setTimeout(() => { const pe = pedFor(remote); if (pe) focus.set(pe); }, 0);
      return;
    }
    if (key === 'down' && onPed) { focus.set($('#scr-select [data-act="toMap"]')); tvLog('focus start'); return; }
    if (key === 'up' && !onPed) { const pe = pedFor(remote) || defaultFocus($('#scr-select')); if (pe) { focus.set(pe); tvLog('focus slot'); } return; }
    if (key === 'back') { if (!e.repeat) goBack(); return; }
    focus.move(key);
    return;
  }
  if (!down) return;
  if (key === 'back') { if (!e.repeat) goBack(); return; }
  if (key === 'ok') { if (!e.repeat) activateFocused(); return; }
  focus.move(key);
}
addEventListener('tvremote', onRemote);

// mouse / touch hide the highlight again (keyboard arrows and the remote show it)
addEventListener('pointerdown', () => { if (navOn && !tvMode) setNav(false); }, true);

// gamepads (PS5 DualSense / Xbox / generic, standard mapping): each pad is its own player
const padState = {};
function pollPads() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const seen = new Set();
  for (const gp of pads) {
    if (!gp || gp.connected === false) continue;
    seen.add(gp.index);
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
    const dir = left && !st.left ? -1 : right && !st.right ? 1 : 0;
    if (dir) {
      if (screen === 'select' || screen === 'lobby') cycleChef(playerBySrc('pad' + gp.index), dir);
      else if (screen === 'map') cycleLevel(-dir);
    }
    st.left = left; st.right = right;
  }
  // an unplugged pad: its player is away (slot / stations are freed after 10 seconds)
  for (const p of players) {
    if (!p.src.startsWith('pad')) continue;
    const on = seen.has(Number(p.src.slice(3)));
    if (!on && p.connected) markAway(p);
    else if (on && !p.connected) markBack(p);
  }
}

// mouse / touch on the host screen
document.addEventListener('click', (e) => {
  initAudio();
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) { sfx.click(); act(b.dataset.act, b); }
  // never leave focus on a button: Space/Enter belong to the players
  const f = document.activeElement;
  if (f && f !== document.body && f.tagName !== 'INPUT' && f.blur) f.blur();
});

// The touch player: the on-screen button (and mouse clicks / taps on the kitchen) is ONE device.
function hostPlayer() {
  return gamePlayers.find((p) => p.src === 'touch') || null;
}
const actBtn = $('#act-btn');
let swipe = null;
actBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  try { actBtn.setPointerCapture(e.pointerId); } catch {}
  actBtn.classList.add('down');
  swipe = { x: e.clientX, done: false };
  inputDown('touch');
});
actBtn.addEventListener('pointermove', (e) => {
  // swipe left / right on the button = change chef (character select)
  if (!swipe || swipe.done || screen !== 'select') return;
  const r = stage.getBoundingClientRect();
  const dx = ((e.clientX - swipe.x) / r.width) * 1920;
  const p = playerBySrc('touch');
  if (p && Math.abs(dx) > 25) p.holdFired = true; // a drag is never a "ready" press
  if (Math.abs(dx) > 40) {
    swipe.done = true;
    if (p) cycleChef(p, dx < 0 ? -1 : 1);
  }
});
const actBtnUp = (e) => { actBtn.classList.remove('down'); swipe = null; if (e) e.stopPropagation(); inputUp('touch'); };
actBtn.addEventListener('pointerup', actBtnUp);
actBtn.addEventListener('pointercancel', actBtnUp);
actBtn.addEventListener('contextmenu', (e) => e.preventDefault());
const canvasEl = $('#game');
canvasEl.addEventListener('pointerdown', (e) => {
  if (screen !== 'game' || e.button > 0 || !hostPlayer()) return;
  e.preventDefault();
  initAudio();
  inputDown('touch');
});
canvasEl.addEventListener('pointerup', () => { if (screen === 'game' && hostPlayer()) inputUp('touch'); });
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
  const k = devKind(p.src);
  if (k === 'key') return KEY_NAME[p.src];
  if (k === 'pad') return 'שלט ' + devLabel(p.src);
  if (k === 'touch') return COARSE ? 'נגיעה' : 'עכבר';
  if (k === 'remote') return 'OK';
  return 'טלפון';
}
renderer.hintFor = (gi) => hintFor(gamePlayers[gi]);

function pressFx(p) {
  if (p.src === 'touch') { actBtn.classList.remove('hit'); void actBtn.offsetWidth; actBtn.classList.add('hit'); }
}

let lastBtnKey = '';
function updateActBtn() {
  let show = false, u = null, p = null;
  if (tvMode && !playerBySrc('touch')) { actBtn.classList.add('hidden'); lastBtnKey = ''; return; } // a TV has no touch screen
  if (screen === 'game') {
    p = hostPlayer();
    if (p) { show = true; u = uiFor(p); }
  } else if (screen === 'select') {
    p = playerBySrc('touch');
    show = true;
    u = p ? uiFor(p) : { label: 'הצטרפות', icon: 'wave', active: players.length < 4 };
  }
  actBtn.classList.toggle('hidden', !show);
  if (!show) { lastBtnKey = ''; return; }
  actBtn.style.setProperty('--rm', p && screen === 'select' ? p.holdK || 0 : 0);
  const key = [screen, u.icon, u.label, u.active, p ? p.chef : -1, paused].join('|');
  if (key === lastBtnKey) return;
  lastBtnKey = key;
  actBtn.style.setProperty('--chef', p ? CHEFS[p.chef].color : '#9a8f80');
  actBtn.classList.toggle('active', !!u.active);
  actBtn.classList.toggle('joined', !!p);
  actBtn.querySelector('.ab-icon').innerHTML = ICONS[u.icon] || ICONS.wave;
  actBtn.querySelector('.ab-word').textContent = u.label;
  actBtn.querySelector('.ab-key').innerHTML = `${UI.hand}${COARSE ? 'מגע' : 'עכבר'}`;
}

// ------------------------------------------------------------ level 1 tutorial (3 steps, waits for the first real press)
let tut = null;
function tutStart() {
  tut = save.tut || URLP.has('notut') ? null : { step: 0, t: 0 };
}
function tutShow(step) {
  tut.step = step; tut.t = 0;
  const el = $('#tut');
  const tomato = artImg(foodURL('tomato'), FOOD.tomato);
  const arrow = `<svg class="tut-arrow" viewBox="0 0 100 60"><path d="M92,30 H22 M40,10 L18,30 L40,50" fill="none" stroke="#3b2416" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const board = artImg(artURL('sprites/st_board.png'), STATIONS.board);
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
      // nobody joined yet: whoever clicked / tapped becomes player 1 (the touch player)
      if (!players.length && !remoteActing && !tvMode) addPlayer('touch');
      go('select');
      break;
    case 'back':
      if (screen === 'map') go('select'); else go('lobby');
      break;
    case 'toMap':
      if (players.some((p) => p.ready)) go('map');
      else { sfx.miss(); const h = $('#sel-hint'); h.classList.remove('shake'); void h.offsetWidth; h.classList.add('shake'); }
      break;
    case 'play': if (unlocked(selLevel)) startLevel(selLevel); break;
    case 'retry': $('#ovl-pause').classList.add('hidden'); paused = false; startLevel(screen === 'game' && engine ? engine.levelIndex : lastResult ? lastResult.level : selLevel); break;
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
    case 'exitNo': $('#ovl-exit').classList.add('hidden'); break;
    case 'exitYes': $('#ovl-exit').classList.add('hidden'); exitApp(); break;
    case 'closePhone': $('#ovl-phone').classList.add('hidden'); break;
    case 'kick': {
      const p = players[Number(el.dataset.i)];
      if (p) { sfx.whoosh(); removePlayer(p); }
      break;
    }
    case 'chefPrev': cycleChef(players[Number(el.dataset.i)], -1); break;
    case 'chefNext': cycleChef(players[Number(el.dataset.i)], 1); break;
    case 'joinTouch':
      // tapping an empty slot = the touch device asks to join
      if (!playerBySrc('touch')) { inputDown('touch'); inputUp('touch'); }
      break;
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
  if (s === 'select') { pedKey = ''; renderPedestals(); }
  if (s === 'map') {
    // land on the newest open level (the first unlocked one without stars), so a new level is never one press away
    const fresh = LEVELS.findIndex((_, i) => unlocked(i) && !(save.stars[i] > 0));
    if (fresh >= 0) selLevel = fresh;
    renderMap();
  }
  players.forEach((p) => { p.down = false; p.holdK = 0; });
  lastBtnKey = '';
  updateActBtn();
  broadcastInfo();
  focus.reset();
  tvLog('screen ' + s);
}

function bumpPed(p) {
  const i = players.indexOf(p);
  for (const sel of ['#slots .slot', '#pedestals .ped']) {
    const n = $$(sel)[i];
    if (n) { n.classList.remove('wave'); void n.offsetWidth; n.classList.add('wave'); }
  }
}

function renderSlots() {
  const wrap = $('#slots');
  let h = '';
  for (let i = 0; i < 4; i++) {
    const p = players[i];
    if (p) {
      h += `<div class="slot on ${p.connected ? '' : 'away'}" style="--c:${CHEFS[p.chef].light}"><div class="ring">${artImg(faceURL(p.chef), chefFaceSVG(p.chef), 'face')}</div><div class="nm">${esc(p.name)}</div><div class="src">${devIcon(p.src)}</div><button class="kick" data-act="kick" data-i="${i}" aria-label="הסרה">${UI.close}</button></div>`;
    } else {
      h += `<div class="slot empty"><div class="ring"><div class="silhouette">${artImg(faceURL(i), chefFaceSVG(i, { bg: false }), 'face')}</div></div><div class="nm"></div></div>`;
    }
  }
  wrap.innerHTML = h;
}

// device chip: icon + which key / pad number
function devChip(p) {
  const k = devKind(p.src);
  const keys = k === 'key' ? `<span class="lr"><kbd>${LR_NAME[p.src][0]}</kbd><kbd>${LR_NAME[p.src][1]}</kbd></span>` : '';
  return `<div class="dev dev-${k}"><span class="dev-ic">${devIcon(p.src)}</span><b dir="auto">${esc(devLabel(p.src))}</b>${keys}</div>`;
}

let pedKey = '';
function renderPedestals() {
  const wrap = $('#pedestals');
  const key = JSON.stringify(players.map((p) => [p.chef, p.name, p.ready, p.src, p.connected]));
  if (key !== pedKey || !wrap.children.length) {
    pedKey = key;
    let h = '';
    for (let i = 0; i < 4; i++) {
      const p = players[i];
      if (p) {
        const ch = CHEFS[p.chef];
        h += `<div class="ped joined ${p.ready ? 'ready' : ''} ${p.connected ? '' : 'away'}" style="--c:${ch.color}" data-slot="${i}" data-focus data-fk="ped${i}">
          <div class="tag" style="background:${ch.color}">${esc(p.name)}</div>
          <button class="ped-x" data-act="kick" data-i="${i}" aria-label="הסרה">${UI.close}</button>
          <div class="ped-chef">
            <button class="arrow l" data-act="chefPrev" data-i="${i}" aria-label="שף קודם">${UI.arrowL}</button>
            ${artImg(chefURL(p.chef, p.ready ? 'cheer' : 'idle'), chefSVG(p.chef, { pose: p.ready ? 'up' : 'wave', shadow: false }), 'chef')}
            <button class="arrow r" data-act="chefNext" data-i="${i}" aria-label="שף הבא">${UI.arrowR}</button>
          </div>
          <div class="ready-badge">${ICONS.check.replace('<svg ', '<svg width="54" height="54" ')}מוכן!</div>
          <div class="ready-ask">מוכן? <span class="ra-key">${devKind(p.src) === 'key' ? `<kbd>${KEY_NAME[p.src]}</kbd>` : devIcon(p.src)}</span></div>
          <div class="cyl"><div class="body"></div><div class="top"></div></div>
          ${devChip(p)}
          <svg class="rm-ring" viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="44"/></svg>
          <div class="rm-label">יוצאים...</div>
          ${p.connected ? '' : '<div class="away-tag">מתחבר...</div>'}
        </div>`;
      } else {
        h += `<div class="ped empty" data-act="joinTouch" data-focus data-fk="ped${i}">
          <div class="join-plus">+</div>
          <div class="join-txt">לוחצים<br>כדי להצטרף</div>
          <div class="join-devs">${UI.keyboard}${UI.gamepad}${UI.hand}${UI.phone}</div>
          <div class="cyl"><div class="body"></div><div class="top"></div></div>
        </div>`;
      }
    }
    wrap.innerHTML = h;
  }
  const anyReady = players.some((p) => p.ready);
  const startBtn = $('#scr-select [data-act="toMap"]');
  startBtn.disabled = !anyReady;
  startBtn.classList.toggle('disabled', !anyReady);
}

let readyTimer = null;
function checkAllReady() {
  clearTimeout(readyTimer);
  if (players.length && players.every((p) => p.ready)) readyTimer = setTimeout(() => { if (screen === 'select' && players.length && players.every((p) => p.ready)) go('map'); }, 900);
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
  h += `<div class="map-chef" style="left:${cx}px;top:${cy}px">${artImg(chefURL(lead, 'cheer'), chefSVG(lead, { pose: 'wave' }), 'chef')}</div>`;
  wrap.innerHTML = h;
  $('#map-hint').innerHTML = tvMode ? 'חיצים – לבחור שלב · OK – מתחילים' : `לחיצה – לבחור שלב · לחיצה ארוכה – מתחילים`;
  if (screen === 'map' && (!focus.key || focus.key.startsWith('DIV:'))) focus.set($('#map-bubbles .bubble.sel'));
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
  focus.forget('ovl-settings');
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
  if (v && !paused) focus.forget('ovl-pause');
  paused = v;
  lastBtnKey = '';
  $('#ovl-pause').classList.toggle('hidden', !v);
  tvLog(v ? 'paused' : 'resumed');
  focus.resolve();
}
$('#btn-pause').addEventListener('click', () => setPaused(true));

// ------------------------------------------------------------ game
function startLevel(i) {
  selLevel = i;
  save.level = i; persist();
  if (!players.length) addPlayer('touch');
  gamePlayers = [...players];
  lastSeed = URLP.has('seed') ? Number(URLP.get('seed')) >>> 0 : (Math.random() * 1e9) >>> 0;
  engine = new Engine({ levelIndex: i, players: gamePlayers.length, easy: save.easy, seed: lastSeed });
  // a device that has been gone a while does not get stations
  gamePlayers.forEach((p, gi) => { p.benched = false; if (!p.connected && performance.now() - p.awaySince >= AWAY_LIMIT) { p.benched = true; engine.setActive(gi, false); } });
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
  tvLog('screen game');
  updateActBtn(); // show the on-screen button right away (not one frame later): a touch player must see it the moment the level opens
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
      const parts = RECIPES[o.recipe].ingredients.map((g) => `<span data-type="${g.type}">${artImg(foodURL(PART_SPRITE[g.type]), FOOD[PART_SPRITE[g.type]])}</span>`).join('');
      el.innerHTML = `${artImg(foodURL(ORDER_SPRITE[o.recipe]), FOOD[ORDER_SPRITE[o.recipe]], 'dish')}<div class="parts">${parts}</div>`;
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
  const last = r.level >= LEVELS.length - 1;
  completeChoice = 'next';
  $('#btn-next').disabled = false;
  // after the last level there is no next level: celebrate the whole game and offer the map instead
  $('#btn-next').lastChild.textContent = last ? 'למפה' : 'שלב הבא';
  $('#scr-complete .bravo').textContent = last && r.stars > 0 ? 'סיימתם את כל השלבים!' : 'כל הכבוד!';
  $('#scr-complete .bravo').classList.toggle('long', last && r.stars > 0);
  const starsEl = $('#big-stars');
  starsEl.innerHTML = [0, 1, 2].map(() => `<div class="st">${UI.star('#e6dccb')}</div>`).join('');
  [0, 1, 2].forEach((k) => {
    setTimeout(() => {
      const s = starsEl.children[k];
      if (k < r.stars) { s.innerHTML = UI.star('#ffd23f'); s.classList.add('on'); sfx.star(k); burstConfetti(); }
      else s.classList.add('off');
    }, 500 + k * 550);
  });
  $('#celebrate').innerHTML = (gamePlayers.length ? gamePlayers : players).map((p, i) => `<div class="cel-chef" style="--i:${i};--c:${CHEFS[p.chef].color}">${artImg(chefURL(p.chef, 'cheer'), chefSVG(p.chef, { pose: 'up' }), 'chef')}<b>${esc(p.name || CHEFS[p.chef].name)}</b></div>`).join('');
  $('#served-line').innerHTML = `<div>הגשתם ${r.served} מנות</div>`;
  // keyboard / gamepad / phone players choose with short + long presses: say so (touch just taps the buttons)
  $('#complete-hint').classList.toggle('hidden', !gamePlayers.some((p) => p.src !== 'touch' && p.src !== 'remote')); // the remote uses the highlight + OK
  renderCompleteChoice();
  setTimeout(() => sfx.fanfare(), 300);
  burstConfetti();
}
function renderCompleteChoice() {
  $('#btn-next').classList.toggle('sel', completeChoice === 'next');
  $('#btn-retry').classList.toggle('sel', completeChoice === 'retry');
  if (screen === 'complete' && !topOverlay()) focus.set($(completeChoice === 'next' ? '#btn-next' : '#btn-retry')); // the highlight is the choice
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
let testHold = false; // automated tests only: freeze the game clock between a tester's steps
function loop(now) {
  const dt = testHold ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  pollPads();
  updateHolds();
  checkAway();
  if (screen === 'game' && engine) {
    if (countdown > 0) countdown -= dt;
    else if (!paused && !tutFrozen()) engine.update(dt);
    tutUpdate(paused ? 0 : dt);
    handleEvents();
    renderer.draw(paused ? 0 : dt);
    updateTimer();
  }
  if (screen === 'complete') drawConfetti(dt);
  updateActBtn();
  syncPhones();
  if (navOn) focus.resolve();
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
  const kick = () => { initAudio(); setSound(save.sound); setMusic(save.music); startMusic('menu'); removeEventListener('pointerdown', kick); removeEventListener('keydown', kick); removeEventListener('tvremote', kick); };
  addEventListener('pointerdown', kick);
  addEventListener('keydown', kick);
  addEventListener('tvremote', kick);
  addEventListener('gamepadconnected', kick);
  if (Capacitor.isNativePlatform()) {
    try { const { ScreenOrientation } = await import('@capacitor/screen-orientation'); await ScreenOrientation.lock({ orientation: 'landscape' }); } catch {}
    // Android TV: the remote drives everything; Back (also the phone's back gesture) never exits by itself
    try { const r = await TvRemote.getInfo(); if (r && r.tv) tvMode = true; } catch {}
    try { const { App } = await import('@capacitor/app'); App.addListener('backButton', () => goBack()); } catch {}
  } else if (matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 560) {
    $('#ovl-phone').classList.remove('hidden');
  }
  if (tvMode) enterTvMode();
  initUpdater();
  // expose for automated tests
  window.__mb = {
    get engine() { return engine; }, get players() { return players; }, get gamePlayers() { return gamePlayers; }, get screen() { return screen; },
    get paused() { return paused; }, get countdown() { return countdown; }, get seed() { return lastSeed; }, get tut() { return tut; }, get selLevel() { return selLevel; },
    renderer, inputDown, inputUp, act, startLevel, setPaused, go,
    setHold(v) { testHold = !!v; },
    get tvMode() { return tvMode; }, get navOn() { return navOn; }, get focusKey() { return focus.key; }, get focusEl() { return focus.resolve(); }, goBack,
    showUpdatePrompt(v) { showUpdatePrompt(v, () => {}); focus.resolve(); },
  };
}
boot();
