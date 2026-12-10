// Musique du site, composée en code avec la Web Audio API (aucun fichier audio).
// Morceau lo-fi en la mineur, 84 BPM : nappe, basse, arpège, batterie douce.
// Coupée par défaut. Le choix du visiteur est mémorisé (localStorage 'music').
//
// Plus tard, ce morceau pourra être remplacé par une composition faite sous Ableton.

const BPM = 84;
const BEAT = 60 / BPM;
const STEP = BEAT / 4; // double-croche

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Progression : Am7 – Fmaj7 – Cmaj7 – G6  (une mesure chacun)
const CHORDS = [
  { bass: 45, pad: [57, 60, 64, 67] },
  { bass: 41, pad: [57, 60, 64, 65] },
  { bass: 48, pad: [55, 59, 60, 64] },
  { bass: 43, pad: [55, 59, 62, 64] },
];
// Gamme pentatonique de la mineur, pour les pads jouables par le visiteur
export const SCALE = [57, 60, 62, 64, 67, 69, 72, 74];

let ctx, master, bus, delay, analyser, noise;
let playing = false, timer = null, nextTime = 0, step = 0;
const listeners = new Set();

function setup() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.ratio.value = 3;
  analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.8;
  master.connect(comp).connect(analyser).connect(ctx.destination);

  bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
  // Écho rythmique (3 double-croches)
  delay = ctx.createDelay(1); delay.delayTime.value = STEP * 3;
  const fb = ctx.createGain(); fb.gain.value = 0.32;
  const wet = ctx.createGain(); wet.gain.value = 0.28;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2600;
  delay.connect(tone).connect(fb).connect(delay);
  tone.connect(wet).connect(master);

  // Bruit blanc pour la batterie
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

/* ---------- Instruments ---------- */
function pad(notes, t, dur) {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
  f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1400, t + dur * 0.5); f.frequency.linearRampToValueAtTime(800, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.8); g.gain.setValueAtTime(0.07, t + dur - 0.6); g.gain.linearRampToValueAtTime(0, t + dur + 0.4);
  f.connect(g).connect(bus);
  notes.forEach((n) => [-6, 6].forEach((det) => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det;
    o.connect(f); o.start(t); o.stop(t + dur + 0.5);
  }));
}

function bass(n, t, dur) {
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(n - 12);
  const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = mtof(n);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); o2.connect(g); g.connect(bus);
  o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
}

export function pluck(n, t = ctx.currentTime, vel = 0.12) {
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(n);
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = mtof(n + 12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
  const g2 = ctx.createGain(); g2.gain.value = 0.25;
  o.connect(g); o2.connect(g2).connect(g);
  g.connect(bus); g.connect(delay);
  o.start(t); o2.start(t); o.stop(t + 1); o2.stop(t + 1);
}

function kick(t) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  o.connect(g).connect(bus); o.start(t); o.stop(t + 0.4);
}

function hat(t, vel = 0.035) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
  const g = ctx.createGain(); g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  s.connect(f).connect(g).connect(bus); s.start(t); s.stop(t + 0.08);
}

function snare(t) {
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  s.connect(f).connect(g).connect(bus); s.start(t); s.stop(t + 0.2);
}

/* ---------- Séquenceur ---------- */
const ARP = [0, 2, 1, 3, 2, 1, 3, 0]; // ordre des notes de l'accord (croches)

function schedule(s, t) {
  const bar = Math.floor(s / 16) % CHORDS.length;
  const pos = s % 16;
  const ch = CHORDS[bar];
  const section = Math.floor(s / 64) % 4; // évolue toutes les 4 mesures

  if (pos === 0) pad(ch.pad, t, BEAT * 4);
  if (pos === 0 || pos === 10) bass(ch.bass, t, BEAT * 1.4);
  if (pos === 8 && section > 0) bass(ch.bass + 7, t, BEAT * 0.8);
  if (section > 0 && pos % 2 === 0) {
    const i = ARP[(pos / 2) % ARP.length];
    pluck(ch.pad[i] + 12, t, 0.07 + (pos === 0 ? 0.03 : 0));
  }
  if (pos === 0 || pos === 7 || pos === 10) kick(t);
  if (pos === 4 || pos === 12) snare(t);
  if (pos % 2 === 0) hat(t + (pos % 4 === 2 ? STEP * 0.12 : 0), pos % 4 === 2 ? 0.04 : 0.02);
}

function tick() {
  while (nextTime < ctx.currentTime + 0.15) {
    schedule(step, nextTime);
    nextTime += STEP;
    step++;
  }
}

/* ---------- API ---------- */
export function isPlaying() { return playing; }
export function getAnalyser() { return analyser; }
export function onChange(fn) { listeners.add(fn); }

export async function start() {
  setup();
  await ctx.resume();
  if (playing) return;
  playing = true;
  step = 0; nextTime = ctx.currentTime + 0.1;
  timer = setInterval(tick, 40);
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.6, ctx.currentTime + 2);
  listeners.forEach((f) => f(true));
}

export function stop() {
  if (!ctx || !playing) return;
  playing = false;
  clearInterval(timer);
  master.gain.cancelScheduledValues(ctx.currentTime);
  master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
  listeners.forEach((f) => f(false));
}

// Note jouée par le visiteur (fonctionne même musique coupée)
export async function playNote(n) {
  setup();
  await ctx.resume();
  if (!playing) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0.6, ctx.currentTime); }
  pluck(n, ctx.currentTime, 0.16);
}

/* ---------- Bouton volume ---------- */
export function initMusic() {
  const btn = document.getElementById('music-toggle');
  if (!btn) return;
  const render = (on) => {
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('on', on);
  };
  onChange(render);
  btn.addEventListener('click', () => {
    if (playing) { stop(); localStorage.setItem('music', 'off'); }
    else { start(); localStorage.setItem('music', 'on'); }
  });
  // Si le visiteur avait laissé la musique allumée, elle reprend à sa première action
  // (les navigateurs interdisent le son avant une interaction).
  if (localStorage.getItem('music') === 'on') {
    render(true);
    const resume = (e) => {
      if (e.target.closest?.('#music-toggle')) return;
      start();
    };
    addEventListener('pointerdown', resume, { once: true });
    addEventListener('keydown', resume, { once: true });
  }
  window.__music = { start, stop, playNote, isPlaying, getAnalyser, onChange, SCALE };
}
