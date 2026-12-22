// Moteur musical de Music Contest : gammes, instruments synthétisés (Web Audio, sans échantillon),
// et traduction d'un dessin en notes. Tout est calculé dans le navigateur.

export const NOTE_NAMES = {
  fr: ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'],
  en: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'],
};
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  penta: [0, 3, 5, 7, 10], // pentatonique mineure : sonne bien quoi qu'on dessine
};
export const UNIVERSAL = { root: 9, mode: 'penta' }; // La pentatonique

export function keyName(key, lang = 'fr') {
  const n = NOTE_NAMES[lang] || NOTE_NAMES.fr;
  const m = { fr: { major: 'majeur', minor: 'mineur', penta: 'pentatonique' }, en: { major: 'major', minor: 'minor', penta: 'pentatonic' } }[lang] || {};
  return `${n[key.root]} ${m[key.mode] || key.mode}`;
}

// Le tableau couvre 3 octaves de la gamme (plus la tonique du haut), du bas vers le haut.
export const rowsOf = (key) => SCALES[key.mode].length * 3 + 1;
export function rowMidi(key, row) {
  const s = SCALES[key.mode], n = s.length;
  return 48 + key.root + 12 * Math.floor(row / n) + s[row % n];
}
// Les 8 touches du clavier de jam : la gamme sur une octave et demie, à partir de la tonique.
export function jamMidis(key) {
  const n = SCALES[key.mode].length;
  return Array.from({ length: 8 }, (_, i) => rowMidi(key, n + i));
}

export const INSTRUMENTS = [
  { id: 'bass', color: '#7c3aed' },
  { id: 'pad', color: '#b9a3f5' },
  { id: 'melody', color: '#16a34a' },
  { id: 'strings', color: '#e0a100' },
  { id: 'pluck', color: '#0891b2' },
  { id: 'drums', color: '#ef476f' },
];
export const instById = Object.fromEntries(INSTRUMENTS.map((i, n) => [i.id, { ...i, n }]));

/* ---------- Batterie ---------- */
// Rythme d'une musique sur une mesure de 16 pas : force (0 à 9) de la grosse caisse (k), de la caisse claire (s)
// et du charleston (h) à chaque pas. Celui-ci (un rythme pop de base) sert quand la musique n'a pas été écoutée.
export const DEFAULT_GROOVE = {
  k: [9, 0, 0, 0, 0, 0, 0, 2, 8, 0, 5, 0, 0, 0, 0, 0],
  s: [0, 0, 0, 0, 9, 0, 0, 0, 0, 0, 0, 0, 9, 0, 0, 3],
  h: [8, 2, 6, 2, 8, 2, 6, 2, 8, 2, 6, 2, 8, 2, 6, 2],
};
const okGroove = (g) => g && ['k', 's', 'h'].every((x) => Array.isArray(g[x]) && g[x].length === 16);
// Les pas d'une pièce, du plus important au moins important : d'abord ceux qu'impose `must`,
// puis ceux que la musique frappe fort, à égalité les temps avant les contretemps.
function ranked(force, must) {
  return Array.from({ length: 16 }, (_, i) => i)
    .map((i) => [i, (must.includes(i) ? 100 - must.indexOf(i) : 0) + force[i] + (i % 4 === 0 ? 0.6 : i % 2 === 0 ? 0.3 : 0)])
    .sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}
const cache = new WeakMap();
function plan(groove) {
  const g = okGroove(groove) ? groove : DEFAULT_GROOVE;
  if (cache.has(g)) return cache.get(g);
  const strong = (arr, i) => arr[i] >= 4;
  const p = { k: ranked(g.k, [0, 8]), s: ranked(g.s, [4, 12]), h: ranked(g.h, [0, 4, 8, 12, 2, 6, 10, 14]), g };
  // nombre de coups de chaque pièce pour les 5 niveaux de densité (du bas vers le haut du tableau)
  const songK = p.k.filter((i) => i !== 0 && i !== 8 && strong(g.k, i)).length, songS = p.s.filter((i) => i !== 4 && i !== 12 && strong(g.s, i)).length;
  p.n = [
    { k: 2, s: 0, h: 0 },
    { k: 2, s: 2, h: 0 },
    { k: 2 + Math.min(1, songK), s: 2, h: 4 },
    { k: 2 + Math.min(3, songK), s: 2 + Math.min(1, songS), h: 8 },
    { k: 2 + Math.min(4, songK), s: 2 + Math.min(3, songS), h: 16 },
  ];
  cache.set(g, p);
  return p;
}
// Les coups d'un pas `c` (sur toute la boucle) pour une densité `d` de 0 (bas) à 1 (haut).
export function drumStep(c, d, groove) {
  const p = plan(groove), lv = Math.max(0, Math.min(4, Math.floor(d * 5))), n = p.n[lv], i = c % 16, out = [];
  if (p.k.slice(0, n.k).includes(i)) out.push(['kick', 1]);
  if (p.s.slice(0, n.s).includes(i)) out.push(['snare', i === 4 || i === 12 ? 1 : 0.55]);
  // tout en haut : petit roulement de caisse claire à la fin de chaque deuxième mesure
  if (lv === 4 && Math.floor(c / 16) % 2 === 1 && i >= 13 && !out.some((x) => x[0] === 'snare')) out.push(['snare', 0.45 + (i - 13) * 0.15]);
  if (p.h.slice(0, n.h).includes(i)) out.push(['hat', i % 4 === 0 ? 1 : i % 2 === 0 ? 0.75 : 0.5]);
  return out;
}

/* ---------- Dessin → notes ---------- */
// Un dessin : { strokes: [{ i: id d'instrument, p: [x0, y0, x1, y1, …] }] }, x et y de 0 à 1000
// (x = temps, y = hauteur, 0 en haut). La grille fait 16 pas par mesure.
// Paquets de rangées voisines → leur milieu (au plus `max` notes, du bas vers le haut)
function chordOf(set, max) {
  const rs = [...set].sort((a, b) => a - b), out = [];
  for (let i = 0; i < rs.length && out.length < max;) { let j = i; while (j + 1 < rs.length && rs[j + 1] === rs[j] + 1) j++; out.push(Math.round((rs[i] + rs[j]) / 2)); i = j + 1; }
  return out;
}

export function drawingToEvents(drawing, key, bars, groove = null) {
  const steps = bars * 16, rows = rowsOf(key), ev = [];
  const drumAt = new Map(); // pas → densité de batterie (0 à 1)
  const rowOf = (y) => Math.max(0, Math.min(rows - 1, Math.round((1 - y / 1000) * (rows - 1))));
  for (const st of drawing?.strokes || []) {
    const p = st.p || [];
    if (p.length < 2) continue;
    // Pour chaque pas de temps, toutes les hauteurs que le trait touche (un trait vertical touche plusieurs notes)
    const cols = new Map(); // pas → Set de rangées
    const colOf = (x) => Math.max(0, Math.min(steps - 1, Math.floor((x / 1000) * steps)));
    const touch = (c, y) => { if (!cols.has(c)) cols.set(c, new Set()); cols.get(c).add(rowOf(y)); };
    if (p.length === 2) touch(colOf(p[0]), p[1]);
    for (let k = 2; k < p.length; k += 2) {
      const x0 = p[k - 2], y0 = p[k - 1], x1 = p[k], y1 = p[k + 1];
      const c0 = colOf(Math.min(x0, x1)), c1 = colOf(Math.max(x0, x1));
      for (let c = c0; c <= c1; c++) {
        const cx = ((c + 0.5) / steps) * 1000;
        const f = x1 === x0 ? 1 : Math.max(0, Math.min(1, (cx - x0) / (x1 - x0)));
        if (c0 === c1) { // segment vertical dans un même pas : il couvre toutes les rangées entre ses deux bouts
          const r0 = rowOf(y0), r1 = rowOf(y1);
          for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) { if (!cols.has(c)) cols.set(c, new Set()); cols.get(c).add(r); }
        } else touch(c, y0 + (y1 - y0) * f);
      }
    }
    const list = [...cols.entries()].sort((a, b) => a[0] - b[0]);
    if (st.i === 'drums') {
      // Batterie : le trait règle seulement la densité (en haut = très fournie, en bas = un coup tous les 2 temps).
      // Les coups eux-mêmes viennent du rythme de la musique choisie (voir drumStep).
      for (const [c, set] of list) { const d = Math.max(...set) / (rows - 1); drumAt.set(c, Math.max(drumAt.get(c) ?? 0, d)); }
      // un simple toucher fait tout le temps où il tombe
      if (list.length === 1) { const c0 = list[0][0] - (list[0][0] % 4), d = drumAt.get(list[0][0]); for (let c = c0; c < c0 + 4; c++) drumAt.set(c, Math.max(drumAt.get(c) ?? 0, d)); }
      continue;
    }
    // Comme sur un instrument à dessiner : à chaque instant, chaque paquet de rangées voisines touchées
    // donne une seule note (son milieu). Un gribouillis ne fait donc jamais un amas de notes collées,
    // et un trait qui repasse plus haut ou plus bas au même instant (zigzag, boucle) fait un accord de 3 notes au plus.
    const open = new Map(); // rangée → note en cours
    for (const [c, set] of list) {
      const now = chordOf(set, st.i === 'pad' ? 1 : 3);
      for (const row of now) {
        const cur = open.get(row);
        if (cur && c === cur.t + cur.len) { cur.len++; continue; }
        const e = { i: st.i, row, midi: rowMidi(key, row), t: c, len: 1 };
        ev.push(e); open.set(row, e);
      }
    }
  }
  for (const [c, d] of [...drumAt.entries()].sort((a, b) => a[0] - b[0])) if (c < steps) for (const [kind, v] of drumStep(c, d, groove)) ev.push({ i: 'drums', d: kind, t: c, len: 1, v });
  // Une note isolée d'un seul pas sonne comme un clic : on lui donne au moins une croche.
  for (const e of ev) if (e.i !== 'drums' && e.len < 2) e.len = 2;
  // Nappe : un accord de la gamme (tonique, tierce, quinte) plutôt qu'une note seule
  for (const e of ev) if (e.i === 'pad') e.chord = [0, 2, 4].map((d) => rowMidi(key, Math.min(e.row + d, rows + 6)));
  return ev;
}

/* ---------- Instruments ---------- */
const SILENT = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
let silentTrack = null;
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) silentTrack?.pause(); });
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

export class Engine {
  constructor() { this.ctx = null; }
  ensure() {
    // iPhone : le bouton silencieux coupe le son Web Audio. Un son muet joué en boucle par un <audio>
    // fait passer la page sur la sortie « lecture », comme une vidéo, et le jeu s'entend quand même.
    if (!silentTrack && typeof Audio !== 'undefined') { silentTrack = new Audio(SILENT); silentTrack.loop = true; silentTrack.setAttribute('playsinline', ''); }
    if (silentTrack?.paused && !document.hidden) silentTrack.play().catch(() => {});
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; }
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }));
    this.out = ctx.createDynamicsCompressor();
    this.out.threshold.value = -16; this.out.ratio.value = 4;
    this.master = ctx.createGain(); this.master.gain.value = 0.8;
    this.out.connect(this.master).connect(ctx.destination);
    // Réverbe générée (bruit qui décroît) : pas de fichier à charger
    this.verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; }
    this.verb.buffer = ir;
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.32;
    this.verbIn.connect(this.verb).connect(this.out);
    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  get now() { return this.ensure().currentTime; }
  // Petits sons de l'écran du PC (minuteur, changement d'étape) : courts et doux, à côté de la musique.
  sfx(kind) {
    const ctx = this.ensure(), t = ctx.currentTime + 0.01;
    const tone = (m, at, dur, vol, type = 'triangle', wet = 0) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(mtof(m), at);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(this.out);
      if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(this.verbIn); }
      o.start(at); o.stop(at + dur + 0.03);
    };
    const arp = (ms, gap, dur, vol) => ms.forEach((m, i) => tone(m, t + i * gap, dur, vol, 'triangle', 0.6));
    switch (kind) {
      case 'tick': return tone(98, t, 0.03, 0.045); // tic-tac discret, chaque seconde
      case 'tock': return tone(93, t, 0.03, 0.045);
      case 'hurry': return tone(88, t, 0.08, 0.11, 'sine'); // les 10 dernières secondes
      case 'last': return tone(96, t, 0.12, 0.14, 'sine'); // les 3 dernières
      case 'listen': return arp([67, 71, 74], 0.09, 0.5, 0.09);
      case 'draw': return arp([72, 76, 79, 84], 0.08, 0.55, 0.09);
      case 'between': return arp([79, 74, 67], 0.1, 0.5, 0.08);
      case 'pick': return arp([64, 67, 71], 0.1, 0.5, 0.08);
      case 'reveal': arp([60, 64, 67, 72], 0.12, 0.7, 0.1); return [60, 64, 67, 72].forEach((m) => tone(m, t + 0.55, 1.4, 0.05, 'triangle', 0.8));
      case 'end': return arp([72, 76, 79, 84, 88], 0.09, 0.8, 0.09);
      default:
    }
  }

  // Bus d'une lecture : on peut la couper d'un coup.
  bus(gain = 1) {
    const ctx = this.ensure(), g = ctx.createGain();
    g.gain.value = gain; g.connect(this.out);
    const s = ctx.createGain(); s.gain.value = 1; s.connect(this.verbIn);
    return { dry: g, wet: s };
  }

  voice(bus, type, midi, t, dur, vel = 1) {
    const ctx = this.ensure();
    if (type === 'drums') return this.drum(bus, midi, t, vel);
    const env = ctx.createGain(); env.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.connect(env); env.connect(bus.dry);
    const send = ctx.createGain(); env.connect(send); send.connect(bus.wet);
    const oscs = [];
    const osc = (wave, m, detune = 0, g = 1) => {
      const o = ctx.createOscillator(); o.type = wave; o.frequency.value = mtof(m); o.detune.value = detune;
      const og = ctx.createGain(); og.gain.value = g; o.connect(og).connect(lp); oscs.push(o); return o;
    };
    const vib = (rate, depth, from) => {
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rate; lg.gain.value = 0;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(depth, t + from);
      l.connect(lg); oscs.forEach((o) => lg.connect(o.detune)); oscs.push(l);
    };
    const notes = Array.isArray(midi) ? midi : [midi];
    let a = 0.01, r = 0.12, peak = 0.3, sus = 0.8;
    switch (type) {
      case 'bass':
        for (const m of notes) { osc('sawtooth', m - 12, 0, 0.6); osc('square', m - 24, 0, 0.45); }
        lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(320, t + 0.25); lp.Q.value = 3;
        a = 0.005; r = 0.08; peak = 0.42; sus = 0.75; send.gain.value = 0.05; break;
      case 'pad':
        for (const m of notes) { osc('sawtooth', m, -9, 0.33); osc('sawtooth', m, 9, 0.33); osc('triangle', m - 12, 0, 0.3); }
        lp.frequency.value = 1300; a = 0.28; r = 0.7; peak = 0.16; sus = 1; send.gain.value = 0.9; break;
      case 'melody':
        for (const m of notes) { osc('square', m + 12, 0, 0.35); osc('triangle', m + 12, 4, 0.6); }
        lp.frequency.value = 3200; vib(5.5, 18, 0.25); a = 0.012; r = 0.14; peak = 0.26; sus = 0.8; send.gain.value = 0.35; break;
      case 'strings':
        for (const m of notes) [-12, -4, 4, 12].forEach((d) => osc('sawtooth', m, d, 0.22));
        lp.frequency.value = 2300; lp.Q.value = 0.7; vib(5, 14, 0.35); a = 0.2; r = 0.45; peak = 0.22; sus = 0.95; send.gain.value = 0.6; break;
      case 'pluck':
        for (const m of notes) { osc('triangle', m + 12, 0, 0.7); osc('sawtooth', m + 12, 6, 0.25); }
        lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.3);
        a = 0.003; r = 0.25; peak = 0.32; sus = 0.18; send.gain.value = 0.45; break;
      default: osc('sine', notes[0]);
    }
    const end = t + Math.max(dur, a + 0.02);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak * vel, t + a);
    env.gain.setTargetAtTime(peak * vel * sus, t + a, type === 'pluck' ? 0.12 : 0.2);
    env.gain.setValueAtTime(peak * vel * sus, end);
    env.gain.linearRampToValueAtTime(0, end + r);
    oscs.forEach((o) => { o.start(t); o.stop(end + r + 0.05); });
    oscs[0].onended = () => { try { env.disconnect(); send.disconnect(); } catch { /* déjà débranché */ } };
  }

  drum(bus, kind, t, vel = 1) {
    const ctx = this.ensure();
    const g = ctx.createGain(); g.connect(bus.dry);
    if (kind === 'kick') {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.32);
      g.gain.setValueAtTime(0.9 * vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      o.connect(g); o.start(t); o.stop(t + 0.42); return;
    }
    const n = ctx.createBufferSource(); n.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = kind === 'hat' ? 7000 : 1400;
    n.connect(f).connect(g);
    const len = kind === 'hat' ? 0.05 : 0.18;
    g.gain.setValueAtTime((kind === 'hat' ? 0.22 : 0.5) * vel, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    n.start(t, Math.random() * 0.5); n.stop(t + len + 0.02);
    if (kind === 'snare') {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = 190;
      og.gain.setValueAtTime(0.35 * vel, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      o.connect(og).connect(bus.dry); o.start(t); o.stop(t + 0.12);
    }
  }

  // Note jouée tout de suite (aperçu pendant le dessin, clavier de jam)
  hit(type, midi, dur = 0.35, vel = 1) {
    if (!this.live) this.live = this.bus(1);
    const t = this.now + 0.01;
    if (type === 'drums') this.drum(this.live, midi, t, vel);
    else this.voice(this.live, type, midi, t, dur, vel);
  }

  // Joue un dessin. Renvoie { stop(), start, duration } ; start est l'heure de départ (horloge audio).
  play(events, bpm, bars, { loop = false, onEnd } = {}) {
    const ctx = this.ensure(), step = 60 / bpm / 4, total = bars * 16 * step;
    const bus = this.bus(1);
    let start = ctx.currentTime + 0.08, timer = null, stopped = false;
    const schedule = (t0) => {
      for (const e of events) {
        const t = t0 + e.t * step;
        if (e.i === 'drums') this.drum(bus, e.d, t, e.v ?? 1);
        else this.voice(bus, e.i, e.chord || e.midi, t, e.len * step * 0.96);
      }
    };
    schedule(start);
    const h = { start, duration: total, bpm, stop };
    const tick = () => {
      if (stopped) return;
      if (loop) { start += total; h.start = start; schedule(start); timer = setTimeout(tick, total * 1000); }
      else { onEnd?.(); }
    };
    timer = setTimeout(tick, (start - ctx.currentTime + total - (loop ? 0.25 : -0.4)) * 1000);
    function stop() {
      if (stopped) return; stopped = true; clearTimeout(timer);
      const t = ctx.currentTime;
      [bus.dry, bus.wet].forEach((g) => { g.gain.setTargetAtTime(0, t, 0.04); setTimeout(() => g.disconnect(), 400); });
    }
    return h;
  }

  // Boucle « vivante » : les notes sont relues à chaque pas, juste avant d'être jouées.
  // Ce qu'on dessine pendant la lecture s'entend dès que la tête de lecture passe dessus.
  // getEvents() renvoie la liste à jour (elle n'est recalculée que quand le dessin change).
  playLive(getEvents, bpm, bars) {
    const ctx = this.ensure(), step = 60 / bpm / 4, steps = bars * 16, total = steps * step;
    const bus = this.bus(1);
    const start = ctx.currentTime + 0.06;
    let next = 0, stopped = false; // prochain pas à programmer (compté depuis le départ)
    const pump = () => {
      if (stopped) return;
      const until = ctx.currentTime + 0.15;
      while (start + next * step < until) {
        const t = start + next * step, s = next % steps, ev = getEvents();
        for (const e of ev) {
          if (e.t !== s) continue;
          if (e.i === 'drums') this.drum(bus, e.d, t, e.v ?? 1);
          else this.voice(bus, e.i, e.chord || e.midi, t, Math.min(e.len, steps - s) * step * 0.96);
        }
        next++;
      }
    };
    pump();
    const timer = setInterval(pump, 30);
    const h = {
      start, duration: total, bpm, live: true,
      // position de ce qu'on ENTEND (le son sort un peu après l'horloge audio)
      pos: () => { const t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - start; return t < 0 ? null : (t % total) / total; },
      stop() {
        if (stopped) return; stopped = true; clearInterval(timer);
        const t = ctx.currentTime;
        [bus.dry, bus.wet].forEach((g) => { g.gain.setTargetAtTime(0, t, 0.04); setTimeout(() => g.disconnect(), 400); });
      },
    };
    return h;
  }

  // Gamme jouée en arpège, pour choisir la tonalité à l'oreille
  scale(key) {
    const b = this.bus(1), t = this.now + 0.05, n = SCALES[key.mode].length;
    for (let i = 0; i <= n; i++) this.voice(b, 'pluck', rowMidi(key, n + i), t + i * 0.16, 0.2);
    this.voice(b, 'pad', [0, 2, 4].map((d) => rowMidi(key, n + d)), t + (n + 1) * 0.16, 0.9);
  }
}
