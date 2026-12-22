// « Oreille » des bots : relève dans un extrait audio une ligne de basse, une mélodie et la batterie,
// pour en faire un dessin du jeu (pas de 16e de temps, notes ramenées dans la gamme).
// Ce n'est pas une vraie séparation des pistes : à chaque pas, on garde la note qui domine
// dans le grave (basse) et dans le médium (mélodie), puis on lisse.
import { fft } from './analyze.js';
import { rowsOf, rowMidi, SCALES } from './music.js';

const N = 8192;
const midiOf = (f) => 69 + 12 * Math.log2(f / 440);
const fOf = (m) => 440 * 2 ** ((m - 69) / 12);

function monoOf(buffer) {
  const len = buffer.length, mono = new Float32Array(len);
  for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < len; i++) mono[i] += d[i] / buffer.numberOfChannels; }
  return mono;
}

// Énergie de bandes par trames de 10 ms (pour caler la grille et trouver la batterie)
function bands(mono, sr) {
  const hop = Math.round(sr * 0.01), n = Math.floor(mono.length / hop);
  // filtres simples : passe-bas (grave), passe-haut (aigu)
  const low = new Float32Array(n), mid = new Float32Array(n), high = new Float32Array(n);
  let lp = 0, lp2 = 0, hp = 0, prev = 0;
  const aL = 1 - Math.exp((-2 * Math.PI * 150) / sr), aM = 1 - Math.exp((-2 * Math.PI * 2500) / sr), aH = Math.exp((-2 * Math.PI * 7000) / sr);
  for (let f = 0; f < n; f++) {
    let eL = 0, eM = 0, eH = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) {
      const x = mono[i];
      lp += aL * (x - lp); lp2 += aM * (x - lp2);
      hp = aH * (hp + x - prev); prev = x;
      eL += lp * lp; eM += (lp2 - lp) ** 2; eH += hp * hp;
    }
    low[f] = Math.sqrt(eL / hop); mid[f] = Math.sqrt(eM / hop); high[f] = Math.sqrt(eH / hop);
  }
  const flux = (a) => a.map((v, i) => (i ? Math.max(0, v - a[i - 1]) : 0));
  return { rate: 100, low, mid, high, fl: flux(low), fm: flux(mid), fh: flux(high) };
}

// Saillance d'une hauteur : somme pondérée des harmoniques dans le spectre
function salience(mag, sr, m, harm, fmax) {
  let s = 0;
  for (let h = 1; h <= harm; h++) {
    const f = fOf(m) * h;
    if (f > fmax) break;
    const k = (f * N) / sr, k0 = Math.floor(k);
    let best = 0;
    for (let j = k0 - 1; j <= k0 + 2; j++) if (mag[j] > best) best = mag[j];
    s += best * 0.8 ** (h - 1);
  }
  return s;
}

const median3 = (a) => a.map((v, i) => { if (v == null || i === 0 || i === a.length - 1) return v; const t = [a[i - 1], v, a[i + 1]].filter((x) => x != null).sort((x, y) => x - y); return t.length === 3 ? t[1] : v; });

export function transcribe(buffer, key, bpm, bars, instruments) {
  const sr = buffer.sampleRate, mono = monoOf(buffer), B = bands(mono, sr);
  const beat = 60 / bpm, stepDur = beat / 4, steps = bars * 16, segDur = steps * stepDur;
  const total = mono.length / sr;
  if (total < segDur + 1) return null;
  // 1. Passage à relever : celui qui revient le plus dans l'extrait (le motif accrocheur, souvent le refrain),
  //    départagé par l'énergie. On compare les notes entendues temps par temps (chroma).
  const W = new Float32Array(N); for (let i = 0; i < N; i++) W[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const R = new Float32Array(N), I = new Float32Array(N);
  const nb = Math.floor((total - 0.2) / beat), chroma = [];
  for (let b = 0; b < nb; b++) {
    const c = Math.round((b + 0.5) * beat * sr) - N / 2, v = new Float32Array(12);
    for (let i = 0; i < N; i++) { R[i] = (mono[c + i] || 0) * W[i]; I[i] = 0; }
    fft(R, I);
    for (let k = Math.ceil((60 * N) / sr); k < (2000 * N) / sr; k++) v[(((Math.round(midiOf((k * sr) / N)) % 12) + 12) % 12)] += Math.hypot(R[k], I[k]);
    const n = Math.hypot(...v) || 1; chroma.push(v.map((x) => x / n));
  }
  const L = bars * 4, cos = (a, b) => { let s2 = 0; for (let i = 0; i < 12; i++) s2 += a[i] * b[i]; return s2; };
  const energy = (t) => { let e = 0; for (let f = Math.floor(t * 100); f < (t + segDur) * 100; f++) e += (B.low[f] || 0) + (B.mid[f] || 0); return e; };
  const cand = [];
  for (let i = 0; i + L <= nb; i++) {
    let rep = 0;
    for (let j = 0; j + L <= nb; j++) {
      if (Math.abs(j - i) < L / 2) continue;
      let m = 0; for (let k = 0; k < L; k++) m += cos(chroma[i + k], chroma[j + k]);
      rep = Math.max(rep, m / L);
    }
    cand.push({ t: i * beat, rep, e: energy(i * beat) });
  }
  const eMax = Math.max(...cand.map((c) => c.e), 1e-9);
  let bestT = 0, bestS = -1;
  for (const c of cand) { const sc = c.rep + 0.35 * (c.e / eMax); if (sc > bestS) { bestS = sc; bestT = c.t; } }
  // 2. Calage de la grille : décalage (dans un temps) qui met le plus d'attaques de grave sur les temps
  let off = 0, bestO = -1;
  for (let o = 0; o < beat; o += 0.01) {
    let s = 0; for (let b = 0; b < bars * 4; b++) { const f = Math.round((bestT + o + b * beat) * 100); s += (B.fl[f] || 0) + 0.5 * (B.fm[f] || 0); }
    if (s > bestO) { bestO = s; off = o; }
  }
  const t0 = bestT + off;

  // 3. Hauteurs à chaque pas
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const re = new Float32Array(N), im = new Float32Array(N), mag = new Float32Array(N / 2);
  // On ne cherche que les notes de la gamme : une note entre deux est ramenée à la plus probable.
  const inKey = new Set(SCALES[key.mode].map((d) => (key.root + d) % 12));
  const cands = (lo, hi) => { const a = []; for (let m = lo; m <= hi; m++) if (inKey.has(m % 12)) a.push(m); return a; };
  const bassC = cands(28, 55), melC = cands(57, 88);
  const spectrum = (t) => {
    const c = Math.round(t * sr) - N / 2;
    for (let i = 0; i < N; i++) { re[i] = (mono[c + i] || 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < N / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
  };
  const best = (C, harm, fmax) => { let bm = null, bs = 0; for (const m of C) { const v = salience(mag, sr, m, harm, fmax); if (v > bs) { bs = v; bm = m; } } return [bm, bs]; };
  // Basse à la croche (plus stable), mélodie à la double croche
  const bassM = [], bassS = [], melM = [], melS = [];
  for (let e = 0; e < steps / 2; e++) { spectrum(t0 + (e * 2 + 1) * stepDur); const [m, v] = best(bassC, 4, 600); bassM.push(m, m); bassS.push(v, v); }
  for (let s = 0; s < steps; s++) { spectrum(t0 + (s + 0.5) * stepDur); const [m, v] = best(melC, 5, 4500); melM.push(m); melS.push(v); }
  const q = (arr, p) => { const a = [...arr].sort((x, y) => x - y); return a[Math.floor(p * (a.length - 1))] || 0; };
  const keep = (M, Sv, p) => { const th = q(Sv, p); return M.map((m, i) => (Sv[i] >= th ? m : null)); };
  const bass = keep(bassM, bassS, 0.12), mel = median3(keep(melM, melS, 0.45));

  // 4. Hauteurs → lignes de la grille (le jeu joue la basse une octave plus bas, la mélodie une octave plus haut)
  const rows = rowsOf(key), rowMidis = Array.from({ length: rows }, (_, r) => rowMidi(key, r));
  const toRow = (m, shift, lo, hi) => {
    let t = m + shift;
    while (t < rowMidis[lo]) t += 12;
    while (t > rowMidis[hi]) t -= 12;
    let best = lo; for (let r = lo; r <= hi; r++) if (Math.abs(rowMidis[r] - t) < Math.abs(rowMidis[best] - t)) best = r;
    return best;
  };
  const y = (r) => Math.round((1 - r / (rows - 1)) * 1000), x = (s) => Math.round((s / steps) * 1000);
  const strokes = [];
  const lines = (seq, inst, shift, lo, hi) => {
    let s = 0;
    while (s < steps) {
      if (seq[s] == null) { s++; continue; }
      const r = toRow(seq[s], shift, lo, hi);
      let e = s + 1; while (e < steps && seq[e] != null && toRow(seq[e], shift, lo, hi) === r && e - s < 8) e++;
      strokes.push({ i: inst, p: [x(s) + 4, y(r), Math.max(x(s) + 8, x(e) - 4), y(r)] });
      s = e;
    }
  };
  const has = (i) => instruments.includes(i);
  const n7 = rows - 1, third = Math.floor(rows / 3);
  if (has('bass')) lines(bass, 'bass', 12, 0, Math.min(n7, third + 3));
  const melInst = ['melody', 'pluck', 'strings', 'pad'].find(has);
  if (melInst) lines(mel, melInst, -12, third, n7);
  if (has('drums')) {
    const at = (arr, s) => { const f = Math.round((t0 + s * stepDur) * 100); return Math.max(arr[f - 1] || 0, arr[f] || 0, arr[f + 1] || 0); };
    const kick = Array.from({ length: steps }, (_, s) => at(B.fl, s)), snare = Array.from({ length: steps }, (_, s) => at(B.fm, s)), hat = Array.from({ length: steps }, (_, s) => at(B.fh, s));
    const hits = (arr, p) => { const th = q(arr, p); return arr.map((v, s) => v >= th && v > 0 && (s === 0 || v >= arr[s - 1])); };
    const K = hits(kick, 0.75), Sn = hits(snare, 0.8), H = hits(hat, 0.6);
    for (let s = 0; s < steps; s++) {
      if (K[s]) strokes.push({ i: 'drums', p: [x(s) + 4, 940] });
      else if (Sn[s] && s % 2 === 0) strokes.push({ i: 'drums', p: [x(s) + 4, 500] });
      if (H[s] && s % 2 === 0) strokes.push({ i: 'drums', p: [x(s) + 4, 80] });
    }
  }
  return { strokes: strokes.slice(0, 400), from: t0 };
}
