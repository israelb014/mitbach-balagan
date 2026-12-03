// All sound effects and the music loop, synthesised with the Web Audio API.
let ctx = null;
let master, sfxBus, musicBus;
let noiseBuf = null;
const state = { sound: true, music: true };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = state.sound ? 1 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = state.music ? 0.32 : 0; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

export function setSound(on) { state.sound = on; if (sfxBus) sfxBus.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05); }
export function setMusic(on) {
  state.music = on;
  if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ctx.currentTime, 0.1);
}

function tone({ f = 440, f2 = null, type = 'sine', dur = 0.15, vol = 0.3, at = 0, attack = 0.005, bus = sfxBus, detune = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise({ dur = 0.1, vol = 0.3, at = 0, type = 'bandpass', f = 2000, q = 1, f2 = null, bus = sfxBus }) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const filt = ctx.createBiquadFilter();
  filt.type = type; filt.frequency.setValueAtTime(f, t); filt.Q.value = q;
  if (f2) filt.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filt); filt.connect(g); g.connect(bus);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}

export const sfx = {
  pop() { tone({ f: 520, f2: 900, type: 'sine', dur: 0.12, vol: 0.35 }); },
  click() { tone({ f: 900, f2: 600, type: 'triangle', dur: 0.06, vol: 0.25 }); },
  chop() {
    noise({ dur: 0.07, vol: 0.5, f: 3200, q: 0.8 });
    tone({ f: 180, f2: 90, type: 'triangle', dur: 0.09, vol: 0.45 });
  },
  sizzle() { noise({ dur: 0.5, vol: 0.18, type: 'highpass', f: 4000, q: 0.5 }); tone({ f: 300, f2: 500, type: 'sine', dur: 0.1, vol: 0.2 }); },
  stir() { for (let i = 0; i < 3; i++) tone({ f: 600 + Math.random() * 500, type: 'sine', dur: 0.06, vol: 0.18, at: i * 0.06 }); },
  bubble() { for (let i = 0; i < 4; i++) tone({ f: 500 + i * 160, f2: 900 + i * 200, type: 'sine', dur: 0.07, vol: 0.2, at: i * 0.05 }); },
  assemble() { [523, 659, 784].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.14, vol: 0.28, at: i * 0.06 })); },
  dish() { [659, 784, 988, 1319].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.16, vol: 0.25, at: i * 0.07 })); },
  serve() {
    [2093, 2637, 3136].forEach((f) => tone({ f, type: 'sine', dur: 1.1, vol: 0.18 }));
    tone({ f: 1046, type: 'triangle', dur: 0.5, vol: 0.18 });
    [784, 988, 1175, 1568].forEach((f, i) => tone({ f, type: 'square', dur: 0.12, vol: 0.06, at: 0.1 + i * 0.07 }));
  },
  ready() { tone({ f: 1318, type: 'sine', dur: 0.25, vol: 0.25 }); tone({ f: 1760, type: 'sine', dur: 0.35, vol: 0.2, at: 0.12 }); },
  burnt() { tone({ f: 200, f2: 120, type: 'sawtooth', dur: 0.4, vol: 0.15 }); noise({ dur: 0.6, vol: 0.12, type: 'lowpass', f: 800 }); },
  spawn() { tone({ f: 330, f2: 440, type: 'sine', dur: 0.08, vol: 0.12 }); },
  dock() { tone({ f: 260, f2: 200, type: 'triangle', dur: 0.06, vol: 0.15 }); },
  miss() { tone({ f: 220, f2: 180, type: 'triangle', dur: 0.1, vol: 0.14 }); },
  join() { [523, 784, 1046].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.2, vol: 0.25, at: i * 0.08 })); },
  ready2() { [784, 1046].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.18, vol: 0.25, at: i * 0.08 })); },
  tick() { tone({ f: 1200, type: 'square', dur: 0.04, vol: 0.08 }); },
  count() { tone({ f: 880, type: 'triangle', dur: 0.15, vol: 0.25 }); },
  whoosh() { noise({ dur: 0.8, vol: 0.25, type: 'bandpass', f: 400, f2: 2400, q: 1.2 }); tone({ f: 200, f2: 400, type: 'sine', dur: 0.8, vol: 0.12 }); },
  star(i = 0) { const base = [784, 988, 1175][i] || 1175; tone({ f: base, type: 'triangle', dur: 0.3, vol: 0.3 }); tone({ f: base * 2, type: 'sine', dur: 0.5, vol: 0.15, at: 0.05 }); },
  fanfare() {
    const seq = [[523, 0], [659, 0.12], [784, 0.24], [1046, 0.4], [784, 0.56], [1046, 0.68]];
    seq.forEach(([f, at]) => { tone({ f, type: 'square', dur: 0.2, vol: 0.08, at }); tone({ f, type: 'triangle', dur: 0.25, vol: 0.2, at }); });
    tone({ f: 1046, type: 'triangle', dur: 0.9, vol: 0.2, at: 0.8 });
    tone({ f: 1318, type: 'triangle', dur: 0.9, vol: 0.15, at: 0.8 });
  },
  timeUp() { [1046, 784, 523].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.25, vol: 0.25, at: i * 0.15 })); },
  wave() { tone({ f: 660, f2: 990, type: 'sine', dur: 0.18, vol: 0.25 }); },
};

// ---------------------------------------------------------------- music
// A cheerful 8-bar loop (C - Am - F - G progression) at 112 bpm.
const BPM = 112;
const STEP = 60 / BPM / 4; // 16th notes
const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50], [48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]];
// melody per bar: 8 eighth notes (MIDI, 0 = rest)
const MELODY = [
  [72, 0, 76, 79, 76, 0, 74, 72],
  [69, 0, 72, 76, 74, 72, 69, 0],
  [65, 69, 72, 0, 74, 72, 69, 65],
  [67, 0, 71, 74, 79, 77, 74, 71],
  [72, 76, 79, 84, 79, 76, 72, 0],
  [69, 72, 76, 72, 81, 79, 76, 72],
  [77, 76, 74, 72, 69, 72, 74, 77],
  [79, 0, 77, 74, 71, 74, 67, 0],
];
let musicTimer = null, nextTime = 0, step = 0, musicMode = 'menu';

function scheduleStep(s, t) {
  const bar = Math.floor(s / 16) % 8;
  const inBar = s % 16;
  const ch = CHORDS[bar];
  const vol = 1;
  // bass on beats
  if (inBar % 4 === 0) tone({ f: N(ch[0] - 12 + (inBar === 8 ? 7 : 0)), type: 'triangle', dur: STEP * 3.2, vol: 0.35 * vol, at: t - ctx.currentTime, bus: musicBus });
  // marimba-like chord stabs on off-beats
  if (inBar % 4 === 2) ch.forEach((n) => tone({ f: N(n + 12), type: 'sine', dur: STEP * 1.6, vol: 0.09 * vol, at: t - ctx.currentTime, bus: musicBus }));
  // melody on 8ths
  if (inBar % 2 === 0) {
    const m = MELODY[bar][inBar / 2];
    if (m && (musicMode === 'game' || inBar % 4 === 0 || bar % 2 === 0)) {
      tone({ f: N(m), type: 'triangle', dur: STEP * 1.8, vol: 0.16 * vol, at: t - ctx.currentTime, bus: musicBus });
      tone({ f: N(m + 12), type: 'sine', dur: STEP * 1.2, vol: 0.04 * vol, at: t - ctx.currentTime, bus: musicBus });
    }
  }
  // light percussion
  if (musicMode === 'game') {
    if (inBar % 4 === 0) noise({ dur: 0.05, vol: 0.14, type: 'lowpass', f: 180, at: t - ctx.currentTime, bus: musicBus });
    if (inBar % 2 === 1) noise({ dur: 0.03, vol: 0.06, type: 'highpass', f: 7000, at: t - ctx.currentTime, bus: musicBus });
    if (inBar === 4 || inBar === 12) noise({ dur: 0.09, vol: 0.12, type: 'bandpass', f: 1800, q: 0.7, at: t - ctx.currentTime, bus: musicBus });
  } else if (inBar === 0 || inBar === 8) {
    noise({ dur: 0.03, vol: 0.05, type: 'highpass', f: 6000, at: t - ctx.currentTime, bus: musicBus });
  }
}

export function startMusic(mode = 'menu') {
  if (!ctx) return;
  musicMode = mode;
  if (musicTimer) return;
  nextTime = ctx.currentTime + 0.1;
  step = 0;
  musicTimer = setInterval(() => {
    if (!ctx) return;
    while (nextTime < ctx.currentTime + 0.25) {
      scheduleStep(step, nextTime);
      nextTime += STEP;
      step++;
    }
  }, 50);
}
export function setMusicMode(mode) { musicMode = mode; }
export function stopMusic() { clearInterval(musicTimer); musicTimer = null; }
